const db = require("../config/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ============================================================
// UTILISATEURS : lecture du jeton (token) et droits d'accès
// ============================================================

// Fonctions possibles pour un compte
const FONCTIONS_UTILISATEUR = ["Administrateur", "Gestionnaire"];

// Texte reçu, nettoyé (sans espaces autour)
const nettoyerTexte = (valeur) =>
    valeur === undefined || valeur === null ? "" : String(valeur).trim();

// ============================================================
// OUTILS : dates et mise en forme des textes
// ============================================================

// Format attendu pour les dates : "AAAA-MM-JJ"
const FORMAT_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Date au format "AAAA-MM-JJ" (heure du serveur)
const dateISO = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
        2,
        "0"
    )}-${String(date.getDate()).padStart(2, "0")}`;

// Date de naissance maximale : aujourd'hui moins 18 ans
const dateNaissanceMax = () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return dateISO(d);
};

// Première lettre en majuscule (adresse)
const premiereMajuscule = (texte) =>
    texte.charAt(0).toUpperCase() + texte.slice(1);

// Début de chaque mot en majuscule (prénom) : "jean-pierre" -> "Jean-Pierre"
const capitaliserMots = (texte) =>
    texte
        .toLowerCase()
        .replace(
            /(^|[\s'’-])(\p{L})/gu,
            (_, separateur, lettre) => separateur + lettre.toUpperCase()
        );

// Utilisateur connecté, lu dans le jeton envoyé par le front
const utilisateurConnecte = (req) => {
    const entete = req.headers.authorization || "";
    const token = entete.startsWith("Bearer ") ? entete.slice(7) : null;

    if (!token) {
        return null;
    }

    try {
        return jwt.verify(token, process.env.JWT_SECRET);
    } catch (erreur) {
        return null;
    }
};

// Réserve une action aux administrateurs.
// Renvoie l'utilisateur connecté, ou null (la réponse d'erreur est alors
// déjà envoyée : il suffit de faire "return").
const exigerAdministrateur = (req, res) => {
    const connecte = utilisateurConnecte(req);

    if (
        !connecte ||
        String(connecte.fonction || "").toLowerCase() !== "administrateur"
    ) {
        res.status(403).json({
            error: "Action réservée aux administrateurs."
        });

        return null;
    }

    return connecte;
};

// ============================================================
// ESPACE PERSONNEL (compte "Gestionnaire")
// Un gestionnaire ne voit et ne modifie que ses propres données.
// Son compte doit être lié à un membre du personnel.
// ============================================================

const estAdmin = (connecte) =>
    String(connecte?.fonction || "").toLowerCase() === "administrateur";

// Retrouve le membre du personnel lié au compte connecté
const personnelDuCompte = (req, res, callback) => {
    const connecte = utilisateurConnecte(req);

    if (!connecte) {
        return res.status(401).json({
            error: "Session expirée"
        });
    }

    db.query(
        "SELECT id_personnel FROM utilisateur WHERE id_utilisateur = ?",
        [connecte.id_utilisateur],
        (err, lignes) => {
            if (err) {
                console.error("Erreur SQL :", err);

                return res.status(500).json({
                    error: "Erreur lors de la lecture du compte"
                });
            }

            if (lignes.length === 0 || !lignes[0].id_personnel) {
                return res.status(403).json({
                    error: "Votre compte n'est lié à aucun personnel. Contactez l'administrateur."
                });
            }

            callback(connecte, Number(lignes[0].id_personnel));
        }
    );
};

// Portée des données : null = administrateur (tout voir),
// sinon l'id du personnel du propriétaire du compte.
const portee = (req, res, callback) => {
    const connecte = utilisateurConnecte(req);

    if (connecte && estAdmin(connecte)) {
        return callback(null);
    }

    personnelDuCompte(req, res, (c, idPersonnel) => callback(idPersonnel));
};

// Un gestionnaire ne peut modifier ou supprimer que SES demandes
// qui sont encore en attente.
const verifierDemandeModifiable = (req, res, idDemande, callback) => {
    portee(req, res, (idPerso) => {
        if (idPerso === null) {
            return callback(null);
        }

        db.query(
            "SELECT id_personnel, statut FROM demande_conger WHERE id_demande = ?",
            [idDemande],
            (err, lignes) => {
                if (err) {
                    console.error("Erreur SQL :", err);

                    return res.status(500).json({
                        error: "Erreur lors de la vérification de la demande"
                    });
                }

                if (lignes.length === 0) {
                    return res.status(404).json({
                        error: "Demande de congé non trouvée"
                    });
                }

                if (Number(lignes[0].id_personnel) !== idPerso) {
                    return res.status(403).json({
                        error: "Vous ne pouvez gérer que vos propres demandes."
                    });
                }

                const statut = String(lignes[0].statut || "").toLowerCase();

                if (statut.includes("approuv") || statut.includes("refus")) {
                    return res.status(403).json({
                        error: "Seules les demandes en attente peuvent être modifiées ou supprimées."
                    });
                }

                callback(idPerso);
            }
        );
    });
};

// ============================================================
// CALCUL DES JOURS OUVRÉS
// (samedi, dimanche et jours fériés exclus)
// ============================================================

// Convertit une date (objet Date ou texte "AAAA-MM-JJ") en nombre
// comparable, sans décalage de fuseau horaire.
const versDateUTC = (valeur) => {
    if (valeur instanceof Date) {
        return Date.UTC(
            valeur.getFullYear(),
            valeur.getMonth(),
            valeur.getDate()
        );
    }

    const [annee, mois, jour] = String(valeur)
        .slice(0, 10)
        .split("-")
        .map(Number);

    return Date.UTC(annee, mois - 1, jour);
};

// Compte les jours du début à la fin (inclus), sans samedi, dimanche
// ni jour férié. "feries" est un ensemble de dates "AAAA-MM-JJ".
const compterJoursOuvres = (debut, fin, feries = new Set()) => {
    let courant = versDateUTC(debut);
    const dernier = versDateUTC(fin);

    let total = 0;

    while (courant <= dernier) {
        const jourSemaine = new Date(courant).getUTCDay(); // 0 = dimanche, 6 = samedi
        const cle = new Date(courant).toISOString().slice(0, 10);

        if (jourSemaine !== 0 && jourSemaine !== 6 && !feries.has(cle)) {
            total++;
        }

        courant += 24 * 60 * 60 * 1000;
    }

    return total;
};

// Charge les jours fériés depuis la table jour_ferie.
// Si la table n'existe pas encore, on continue sans jours fériés
// (l'application ne plante pas).
const chargerJoursFeries = (callback) => {
    const sql = `
        SELECT DATE_FORMAT(date_ferie, '%Y-%m-%d') AS date_ferie
        FROM jour_ferie
    `;

    db.query(sql, (err, lignes) => {
        if (err) {
            console.error("Erreur SQL (jours fériés) :", err.message);

            return callback(new Set());
        }

        callback(new Set(lignes.map((ligne) => ligne.date_ferie)));
    });
};

// ============================================================
// CALCUL DU SOLDE
// solde = jours autorisés - jours des demandes approuvées
// (seulement les types de congé qui réduisent le solde)
// ============================================================
const calculerSolde = (idPersonnel, annee, exclure, callback) => {
    const sqlPersonnel =
        "SELECT jours_conge_annuel FROM personnel WHERE id_personnel = ?";

    db.query(sqlPersonnel, [idPersonnel], (err, personnes) => {
        if (err) {
            return callback(err);
        }

        // Employé introuvable
        if (personnes.length === 0) {
            return callback(null, null);
        }

        const joursAutorises = personnes[0].jours_conge_annuel;

        const sqlDemandes = `
            SELECT d.date_debut, d.date_fin
            FROM demande_conger d
            JOIN type_conge t ON d.id_type_conge = t.id_type_conge
            WHERE d.id_personnel = ?
              AND YEAR(d.date_debut) = ?
              AND LOWER(d.statut) LIKE 'approuv%'
              AND d.id_demande <> ?
              AND t.decompte_solde = 1
        `;

        db.query(
            sqlDemandes,
            [idPersonnel, annee, exclure],
            (err2, demandes) => {
                if (err2) {
                    return callback(err2);
                }

                chargerJoursFeries((feries) => {
                    const joursPris = demandes.reduce(
                        (total, demande) =>
                            total +
                            compterJoursOuvres(
                                demande.date_debut,
                                demande.date_fin,
                                feries
                            ),
                        0
                    );

                    callback(null, {
                        id_personnel: idPersonnel,
                        annee: annee,
                        jours_autorises: joursAutorises,
                        jours_pris: joursPris,
                        solde: joursAutorises - joursPris
                    });
                });
            }
        );
    });
};


// Récupérer toutes les demandes de congé
const getAllConges = (req, res) => portee(req, res, (idPerso) => {
    // Le statut renvoyé est celui de la DEMANDE (pas celui de l'employé).
    // Les dates sont au format AAAA-MM-JJ pour éviter les décalages de fuseau horaire.
    const sql = `
        SELECT d.id_demande,
               DATE_FORMAT(d.date_debut, '%Y-%m-%d') AS date_debut,
               DATE_FORMAT(d.date_fin, '%Y-%m-%d') AS date_fin,
               d.motif,
               d.statut,
               d.id_personnel,
               d.id_type_conge,
               CONCAT(p.nom, ' ', p.prenom) AS nom_personnel,
               p.matricule,
               t.libelle AS libelle_type_conge
        FROM demande_conger d
        LEFT JOIN personnel p ON d.id_personnel = p.id_personnel
        LEFT JOIN type_conge t ON d.id_type_conge = t.id_type_conge
        ${idPerso === null ? "" : "WHERE d.id_personnel = ?"}
        ORDER BY d.id_demande DESC
    `;

    db.query(sql, idPerso === null ? [] : [idPerso], (err, results) => {
        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération des demandes de congé"
            });
        }

        chargerJoursFeries((feries) => {
            // Ajouter le nombre de jours ouvrés de chaque demande
            const demandes = results.map((demande) => ({
                ...demande,
                nb_jours: compterJoursOuvres(
                    demande.date_debut,
                    demande.date_fin,
                    feries
                )
            }));

            res.json(demandes);
        });
    });
});


// Créer une demande de congé
const createConge = (req, res) => portee(req, res, (idPerso) => {
    const { date_debut, date_fin, motif, id_type_conge } = req.body;

    // Un gestionnaire ne peut créer une demande que pour lui-même
    const id_personnel = idPerso !== null ? idPerso : req.body.id_personnel;

    const sql = `
        INSERT INTO demande_conger
        (date_debut, date_fin, motif, id_personnel, id_type_conge)
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [date_debut, date_fin, motif, id_personnel, id_type_conge],
        (err, result) => {

            if (err) {
                console.error("Erreur SQL :", err);

                return res.status(500).json({
                    error: "Erreur lors de la création de la demande de congé"
                });
            }

            res.status(201).json({
                message: "Demande de congé créée avec succès",
                id_demande: result.insertId
            });
        }
    );
});


// Récupérer une demande de congé par son ID
const getCongeById = (req, res) => portee(req, res, (idPerso) => {

    // Récupérer l'ID depuis l'URL
    const id = Number(req.params.id);

    // Vérifier que l'ID est bien un nombre
    if (isNaN(id)) {
        return res.status(400).json({
            error: "ID invalide"
        });
    }

    // Requête SQL
    const sql = "SELECT * FROM demande_conger WHERE id_demande = ?";

    // Exécuter la requête
    db.query(sql, [id], (err, results) => {

        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération de la demande de congé"
            });
        }

        if (results.length === 0) {
            return res.status(404).json({
                error: "Demande de congé non trouvée"
            });
        }

        // Un gestionnaire ne peut lire que ses propres demandes
        if (idPerso !== null && Number(results[0].id_personnel) !== idPerso) {
            return res.status(403).json({
                error: "Accès refusé."
            });
        }

        res.json(results[0]);
    });
});


// Modifier une demande de congé
const updateConge = (req, res) => {

    // Récupérer l'ID depuis l'URL
    const id = Number(req.params.id);

    // Vérifier que l'ID est bien un nombre
    if (isNaN(id)) {
        return res.status(400).json({
            error: "ID invalide"
        });
    }

    verifierDemandeModifiable(req, res, id, (idPerso) => {

    const { date_debut, date_fin, motif, id_type_conge } = req.body;

    // Un gestionnaire ne peut pas changer le personnel concerné
    const id_personnel = idPerso !== null ? idPerso : req.body.id_personnel;

    const sql = `
        UPDATE demande_conger
        SET date_debut = ?,
            date_fin = ?,
            motif = ?,
            id_personnel = ?,
            id_type_conge = ?
        WHERE id_demande = ?
    `;

    db.query(
        sql,
        [
            date_debut,
            date_fin,
            motif,
            id_personnel,
            id_type_conge,
            id
        ],
        (err, result) => {

            if (err) {
                console.error("Erreur SQL :", err);

                return res.status(500).json({
                    error: "Erreur lors de la modification de la demande de congé"
                });
            }

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    error: "Demande de congé non trouvée"
                });
            }

            res.json({
                message: "Demande de congé modifiée avec succès"
            });
        }
    );
    });
};


// ============================================================
// Changer le statut (Approuvé / Refusé / En attente)
// L'approbation est refusée si la demande dépasse le solde
// ============================================================
const updateStatut = (req, res) => {

    // Récupérer l'ID depuis l'URL
    const id = Number(req.params.id);

    // Vérifier que l'ID est bien un nombre
    if (isNaN(id)) {
        return res.status(400).json({
            error: "ID invalide"
        });
    }

    // Seul un administrateur peut valider ou refuser une demande
    if (!exigerAdministrateur(req, res)) {
        return;
    }

    // Récupérer le nouveau statut envoyé par le front
    const { statut } = req.body;

    // Vérifier que le statut est une valeur autorisée
    const statutsValides = ["En attente", "Approuvé", "Refusé"];

    if (!statutsValides.includes(statut)) {
        return res.status(400).json({
            error: "Statut invalide"
        });
    }

    // Enregistre réellement le nouveau statut
    const appliquer = () => {
        const sql =
            "UPDATE demande_conger SET statut = ? WHERE id_demande = ?";

        db.query(sql, [statut, id], (err, result) => {

            if (err) {
                console.error("Erreur SQL :", err);

                return res.status(500).json({
                    error: "Erreur lors du changement de statut"
                });
            }

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    error: "Demande de congé non trouvée"
                });
            }

            res.json({
                message: "Statut mis à jour avec succès"
            });
        });
    };

    // Refus ou remise en attente : aucune vérification de solde
    if (statut !== "Approuvé") {
        return appliquer();
    }

    // Approbation : on vérifie d'abord le solde de l'employé
    const sqlDemande = `
        SELECT d.id_personnel, d.date_debut, d.date_fin, t.decompte_solde
        FROM demande_conger d
        JOIN type_conge t ON d.id_type_conge = t.id_type_conge
        WHERE d.id_demande = ?
    `;

    db.query(sqlDemande, [id], (err, lignes) => {

        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la vérification de la demande"
            });
        }

        if (lignes.length === 0) {
            return res.status(404).json({
                error: "Demande de congé non trouvée"
            });
        }

        const demande = lignes[0];

        // Ce type de congé ne réduit pas le solde : on approuve directement
        if (!demande.decompte_solde) {
            return appliquer();
        }

        const annee = new Date(
            versDateUTC(demande.date_debut)
        ).getUTCFullYear();

        calculerSolde(demande.id_personnel, annee, id, (err2, solde) => {

            if (err2) {
                console.error("Erreur SQL :", err2);

                return res.status(500).json({
                    error: "Erreur lors du calcul du solde"
                });
            }

            if (!solde) {
                return res.status(404).json({
                    error: "Employé non trouvé"
                });
            }

            chargerJoursFeries((feries) => {
                const joursDemandes = compterJoursOuvres(
                    demande.date_debut,
                    demande.date_fin,
                    feries
                );

                if (joursDemandes > solde.solde) {
                    return res.status(400).json({
                        error:
                            `Solde insuffisant : ${joursDemandes} jour(s) demandé(s), ` +
                            `${solde.solde} jour(s) restant(s) en ${annee}.`
                    });
                }

                appliquer();
            });
        });
    });
};


// ============================================================
// Solde de congés d'un employé pour une année
// ============================================================
const getSolde = (req, res) => {
    const idPersonnel = Number(req.params.id_personnel);

    // Année demandée (par défaut : l'année en cours)
    const annee = Number(req.query.annee) || new Date().getFullYear();

    // Demande à ne pas compter (utile quand on modifie une demande déjà approuvée)
    const exclure = Number(req.query.exclure) || 0;

    if (isNaN(idPersonnel)) {
        return res.status(400).json({
            error: "ID invalide"
        });
    }

    portee(req, res, (idPerso) => {
    // Un gestionnaire ne peut voir que son propre solde
    if (idPerso !== null && idPerso !== idPersonnel) {
        return res.status(403).json({
            error: "Accès refusé."
        });
    }

    calculerSolde(idPersonnel, annee, exclure, (err, solde) => {

        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors du calcul du solde"
            });
        }

        if (!solde) {
            return res.status(404).json({
                error: "Employé non trouvé"
            });
        }

        res.json(solde);
    });
    });
};


// ============================================================
// Liste du personnel (pour le menu déroulant)
// ============================================================
const getPersonnel = (req, res) => portee(req, res, (idPerso) => {
    const sql = `
        SELECT p.id_personnel,
               p.matricule,
               p.nom,
               p.prenom,
               p.sexe,
               p.telephone,
               p.email,
               p.adresse,
               DATE_FORMAT(p.date_naissance, '%Y-%m-%d') AS date_naissance,
               DATE_FORMAT(p.date_embauche, '%Y-%m-%d') AS date_embauche,
               p.id_service,
               p.id_poste,
               p.jours_conge_annuel,
               p.statut AS statut_personnel,
               s.nom_service,
               po.libelle_poste
        FROM personnel p
        LEFT JOIN service s ON p.id_service = s.id_service
        LEFT JOIN poste po ON p.id_poste = po.id_poste
        ${idPerso === null ? "" : "WHERE p.id_personnel = ?"}
        ORDER BY p.nom, p.prenom
    `;

    db.query(sql, idPerso === null ? [] : [idPerso], (err, results) => {
        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération du personnel"
            });
        }

        res.json(results);
    });
});


// ============================================================
// Liste des types de congé (pour le menu déroulant)
// decompte_solde : 1 = réduit le solde, 0 = ne le réduit pas
// ============================================================
const getTypesConge = (req, res) => {
    const sql = `
        SELECT id_type_conge, libelle, decompte_solde
        FROM type_conge
        ORDER BY libelle
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération des types de congé"
            });
        }

        res.json(results);
    });
};


// ============================================================
// Liste des jours fériés (pour le calcul affiché dans le formulaire)
// ============================================================
const getJoursFeries = (req, res) => {
    const sql = `
        SELECT DATE_FORMAT(date_ferie, '%Y-%m-%d') AS date_ferie,
               libelle
        FROM jour_ferie
        ORDER BY date_ferie
    `;

    db.query(sql, (err, results) => {
        if (err) {
            // Table absente : on renvoie une liste vide au lieu de planter
            console.error("Erreur SQL (jours fériés) :", err.message);

            return res.json([]);
        }

        res.json(results);
    });
};


// ============================================================
// Ajouter un membre du personnel
// Règles :
//  - matricule et nom en MAJUSCULES
//  - prénom et adresse : début en majuscule
//  - personne majeure (18 ans minimum)
//  - date d'embauche pas après aujourd'hui
// ============================================================
const createPersonnel = (req, res) => {
    // Seul un administrateur peut ajouter du personnel
    if (!exigerAdministrateur(req, res)) {
        return;
    }

    // Nettoyer une valeur reçue (texte sans espaces autour)
    const nettoyer = (valeur) =>
        valeur === undefined || valeur === null ? "" : String(valeur).trim();

    const matricule = nettoyer(req.body.matricule).toUpperCase();
    const nom = nettoyer(req.body.nom).toUpperCase();
    const prenom = capitaliserMots(nettoyer(req.body.prenom));
    const sexe = nettoyer(req.body.sexe);
    const dateNaissance = nettoyer(req.body.date_naissance);
    const telephone = nettoyer(req.body.telephone);
    const email = nettoyer(req.body.email);
    const adresse = premiereMajuscule(nettoyer(req.body.adresse));
    const dateEmbauche = nettoyer(req.body.date_embauche);
    const statut = nettoyer(req.body.statut);

    const idService = Number(req.body.id_service);
    const idPoste = Number(req.body.id_poste);

    // Jours de congé par an : 30 si rien n'est envoyé
    const joursBrut = nettoyer(req.body.jours_conge_annuel);
    const jours = joursBrut === "" ? 30 : Number(joursBrut);

    // Champs obligatoires
    if (
        !matricule ||
        !nom ||
        !prenom ||
        !dateEmbauche ||
        !idService ||
        !idPoste ||
        !statut
    ) {
        return res.status(400).json({
            error: "Veuillez remplir tous les champs obligatoires."
        });
    }

    // Date de naissance : 18 ans minimum (les mineurs sont refusés)
    if (dateNaissance) {
        if (!FORMAT_DATE.test(dateNaissance)) {
            return res.status(400).json({
                error: "Date de naissance invalide."
            });
        }

        if (dateNaissance > dateNaissanceMax()) {
            return res.status(400).json({
                error: "La personne doit avoir au moins 18 ans : un mineur ne peut pas être ajouté."
            });
        }
    }

    // Date d'embauche : pas dans le futur
    if (!FORMAT_DATE.test(dateEmbauche)) {
        return res.status(400).json({
            error: "Date d'embauche invalide."
        });
    }

    if (dateEmbauche > dateISO(new Date())) {
        return res.status(400).json({
            error: "La date d'embauche ne peut pas être après la date d'aujourd'hui."
        });
    }

    if (!["Actif", "Inactif"].includes(statut)) {
        return res.status(400).json({
            error: "Statut invalide"
        });
    }

    if (sexe && !["Masculin", "Féminin"].includes(sexe)) {
        return res.status(400).json({
            error: "Sexe invalide"
        });
    }

    if (telephone && !/^\d{1,10}$/.test(telephone)) {
        return res.status(400).json({
            error: "Le téléphone doit contenir uniquement des chiffres (10 maximum)."
        });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
            error: "L'adresse e-mail n'est pas valide."
        });
    }

    if (!Number.isInteger(jours) || jours < 0 || jours > 365) {
        return res.status(400).json({
            error: "Les jours de congé par an doivent être un nombre entier entre 0 et 365."
        });
    }

    // Vérifier que le matricule n'existe pas déjà
    const sqlExiste = "SELECT id_personnel FROM personnel WHERE matricule = ?";

    db.query(sqlExiste, [matricule], (err, existants) => {

        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la vérification du matricule"
            });
        }

        if (existants.length > 0) {
            return res.status(409).json({
                error: "Ce matricule existe déjà."
            });
        }

        const sql = `
            INSERT INTO personnel
            (matricule, nom, prenom, date_naissance, sexe, adresse,
             telephone, email, date_embauche, id_service, id_poste,
             statut, jours_conge_annuel)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(
            sql,
            [
                matricule,
                nom,
                prenom,
                dateNaissance || null,
                sexe || null,
                adresse || null,
                telephone || null,
                email || null,
                dateEmbauche,
                idService,
                idPoste,
                statut,
                jours
            ],
            (err2, result) => {

                if (err2) {
                    console.error("Erreur SQL :", err2);

                    // Service ou poste qui n'existe pas
                    if (err2.code === "ER_NO_REFERENCED_ROW_2") {
                        return res.status(400).json({
                            error: "Service ou poste invalide."
                        });
                    }

                    return res.status(500).json({
                        error: "Erreur lors de l'ajout du personnel"
                    });
                }

                res.status(201).json({
                    message: "Personnel ajouté avec succès",
                    id_personnel: result.insertId
                });
            }
        );
    });
};


// ============================================================
// Liste des services (menu déroulant)
// ============================================================
const getServices = (req, res) => {
    const sql = `
        SELECT id_service, nom_service
        FROM service
        ORDER BY nom_service
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération des services"
            });
        }

        res.json(results);
    });
};


// ============================================================
// Liste des postes (menu déroulant)
// ============================================================
const getPostes = (req, res) => {
    const sql = `
        SELECT id_poste, libelle_poste
        FROM poste
        ORDER BY libelle_poste
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération des postes"
            });
        }

        res.json(results);
    });
};


// ============================================================
// Soldes de congés de TOUS les employés pour une année
// (page Personnel > Solde de congés)
// ============================================================
const getSoldes = (req, res) => {
    // Seul un administrateur peut voir les soldes de tous les employés
    if (!exigerAdministrateur(req, res)) {
        return;
    }

    const annee = Number(req.query.annee) || new Date().getFullYear();

    const sqlPersonnel = `
        SELECT p.id_personnel,
               p.matricule,
               p.nom,
               p.prenom,
               p.jours_conge_annuel,
               p.statut AS statut_personnel,
               s.nom_service
        FROM personnel p
        LEFT JOIN service s ON p.id_service = s.id_service
        ORDER BY p.nom, p.prenom
    `;

    // Demandes de l'année qui comptent dans le solde
    // (types avec decompte_solde = 1) et qui ne sont pas refusées
    const sqlDemandes = `
        SELECT d.id_personnel,
               d.statut,
               DATE_FORMAT(d.date_debut, '%Y-%m-%d') AS date_debut,
               DATE_FORMAT(d.date_fin, '%Y-%m-%d') AS date_fin
        FROM demande_conger d
        JOIN type_conge t ON d.id_type_conge = t.id_type_conge
        WHERE YEAR(d.date_debut) = ?
          AND t.decompte_solde = 1
          AND LOWER(d.statut) NOT LIKE 'refus%'
    `;

    db.query(sqlPersonnel, (err, personnes) => {

        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération des soldes"
            });
        }

        db.query(sqlDemandes, [annee], (err2, demandes) => {

            if (err2) {
                console.error("Erreur SQL :", err2);

                return res.status(500).json({
                    error: "Erreur lors du calcul des soldes"
                });
            }

            chargerJoursFeries((feries) => {
                const resultat = personnes.map((personne) => {
                    let joursPris = 0;
                    let joursEnAttente = 0;

                    demandes
                        .filter((d) => d.id_personnel === personne.id_personnel)
                        .forEach((d) => {
                            const nb = compterJoursOuvres(
                                d.date_debut,
                                d.date_fin,
                                feries
                            );

                            // Approuvée : jours pris. Sinon : jours en attente.
                            if (String(d.statut).toLowerCase().startsWith("approuv")) {
                                joursPris += nb;
                            } else {
                                joursEnAttente += nb;
                            }
                        });

                    return {
                        ...personne,
                        annee: annee,
                        jours_pris: joursPris,
                        jours_en_attente: joursEnAttente,
                        solde: personne.jours_conge_annuel - joursPris
                    };
                });

                res.json(resultat);
            });
        });
    });
};


// ============================================================
// UTILISATEURS : liste (réservée aux administrateurs)
// Le mot de passe n'est JAMAIS renvoyé.
// ============================================================
const getUtilisateurs = (req, res) => {
    if (!exigerAdministrateur(req, res)) {
        return;
    }

    const sql = `
        SELECT u.id_utilisateur,
               u.identifiant,
               u.fonction,
               u.id_personnel,
               CONCAT(p.nom, ' ', p.prenom) AS nom_personnel,
               p.matricule
        FROM utilisateur u
        LEFT JOIN personnel p ON u.id_personnel = p.id_personnel
        ORDER BY u.identifiant
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la récupération des utilisateurs"
            });
        }

        res.json(results);
    });
};


// ============================================================
// UTILISATEURS : création d'un compte (administrateur)
// ============================================================
const createUtilisateur = (req, res) => {
    if (!exigerAdministrateur(req, res)) {
        return;
    }

    const identifiant = nettoyerTexte(req.body.identifiant);
    const motDePasse = String(req.body.mot_de_passe ?? "");
    const fonction = nettoyerTexte(req.body.fonction);

    const idPersonnel = req.body.id_personnel
        ? Number(req.body.id_personnel)
        : null;

    if (!/^[A-Za-z0-9._-]{3,50}$/.test(identifiant)) {
        return res.status(400).json({
            error: "L'identifiant doit contenir 3 à 50 caractères : lettres, chiffres, point, tiret ou underscore."
        });
    }

    if (motDePasse.length < 6) {
        return res.status(400).json({
            error: "Le mot de passe doit contenir au moins 6 caractères."
        });
    }

    // bcrypt ne tient compte que des 72 premiers octets
    if (Buffer.byteLength(motDePasse) > 72) {
        return res.status(400).json({
            error: "Le mot de passe est trop long (72 caractères au maximum)."
        });
    }

    if (!FONCTIONS_UTILISATEUR.includes(fonction)) {
        return res.status(400).json({
            error: "Fonction invalide."
        });
    }

    if (idPersonnel !== null && !Number.isInteger(idPersonnel)) {
        return res.status(400).json({
            error: "Personnel invalide."
        });
    }

    // Le mot de passe est chiffré avant d'être enregistré
    bcrypt
        .hash(motDePasse, 10)
        .then((motDePasseChiffre) => {
            const sql = `
                INSERT INTO utilisateur
                (identifiant, mot_de_passe, fonction, id_personnel)
                VALUES (?, ?, ?, ?)
            `;

            db.query(
                sql,
                [identifiant, motDePasseChiffre, fonction, idPersonnel],
                (err, result) => {
                    if (err) {
                        console.error("Erreur SQL :", err);

                        if (err.code === "ER_DUP_ENTRY") {
                            return res.status(409).json({
                                error: "Cet identifiant existe déjà."
                            });
                        }

                        if (err.code === "ER_NO_REFERENCED_ROW_2") {
                            return res.status(400).json({
                                error: "Personnel invalide."
                            });
                        }

                        return res.status(500).json({
                            error: "Erreur lors de la création du compte"
                        });
                    }

                    res.status(201).json({
                        message: "Compte créé avec succès",
                        id_utilisateur: result.insertId
                    });
                }
            );
        })
        .catch((erreur) => {
            console.error("Erreur de chiffrement :", erreur);

            res.status(500).json({
                error: "Erreur lors de la création du compte"
            });
        });
};


// ============================================================
// UTILISATEURS : changer un mot de passe (administrateur)
// ============================================================
const updateMotDePasse = (req, res) => {
    if (!exigerAdministrateur(req, res)) {
        return;
    }

    const id = Number(req.params.id);
    const motDePasse = String(req.body.mot_de_passe ?? "");

    if (isNaN(id)) {
        return res.status(400).json({
            error: "ID invalide"
        });
    }

    if (motDePasse.length < 6) {
        return res.status(400).json({
            error: "Le mot de passe doit contenir au moins 6 caractères."
        });
    }

    if (Buffer.byteLength(motDePasse) > 72) {
        return res.status(400).json({
            error: "Le mot de passe est trop long (72 caractères au maximum)."
        });
    }

    bcrypt
        .hash(motDePasse, 10)
        .then((motDePasseChiffre) => {
            const sql =
                "UPDATE utilisateur SET mot_de_passe = ? WHERE id_utilisateur = ?";

            db.query(sql, [motDePasseChiffre, id], (err, result) => {
                if (err) {
                    console.error("Erreur SQL :", err);

                    return res.status(500).json({
                        error: "Erreur lors du changement du mot de passe"
                    });
                }

                if (result.affectedRows === 0) {
                    return res.status(404).json({
                        error: "Utilisateur non trouvé"
                    });
                }

                res.json({
                    message: "Mot de passe modifié avec succès"
                });
            });
        })
        .catch((erreur) => {
            console.error("Erreur de chiffrement :", erreur);

            res.status(500).json({
                error: "Erreur lors du changement du mot de passe"
            });
        });
};


// ============================================================
// UTILISATEURS : suppression d'un compte (administrateur)
// On ne peut pas supprimer son propre compte : il reste donc
// toujours au moins un administrateur.
// ============================================================
const deleteUtilisateur = (req, res) => {
    const connecte = exigerAdministrateur(req, res);

    if (!connecte) {
        return;
    }

    const id = Number(req.params.id);

    if (isNaN(id)) {
        return res.status(400).json({
            error: "ID invalide"
        });
    }

    if (Number(connecte.id_utilisateur) === id) {
        return res.status(400).json({
            error: "Vous ne pouvez pas supprimer votre propre compte."
        });
    }

    const sql = "DELETE FROM utilisateur WHERE id_utilisateur = ?";

    db.query(sql, [id], (err, result) => {
        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la suppression du compte"
            });
        }

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "Utilisateur non trouvé"
            });
        }

        res.json({
            message: "Compte supprimé avec succès"
        });
    });
};


// ============================================================
// ESPACE PERSONNEL : infos et solde du propriétaire du compte
// ============================================================

const getMonEspace = (req, res) => {
    personnelDuCompte(req, res, (connecte, idPersonnel) => {

        const annee = Number(req.query.annee) || new Date().getFullYear();

        // Récupérer toutes les informations du personnel connecté
        const sql = `
            SELECT
                p.id_personnel,
                p.matricule,
                p.nom,
                p.prenom,
                p.sexe,
                DATE_FORMAT(p.date_naissance, '%Y-%m-%d') AS date_naissance,
                p.telephone,
                p.email,
                p.adresse,
                DATE_FORMAT(p.date_embauche, '%Y-%m-%d') AS date_embauche,
                p.statut,
                p.jours_conge_annuel,
                s.nom_service,
                po.libelle_poste
            FROM personnel p
            LEFT JOIN service s ON p.id_service = s.id_service
            LEFT JOIN poste po ON p.id_poste = po.id_poste
            WHERE p.id_personnel = ?
        `;

        db.query(sql, [idPersonnel], (err, lignes) => {

            if (err) {
                console.error("Erreur SQL :", err);

                return res.status(500).json({
                    error: "Erreur lors du chargement de votre espace"
                });
            }

            if (lignes.length === 0) {
                return res.status(404).json({
                    error: "Personnel introuvable."
                });
            }

            // Calculer le solde de congés du personnel
            calculerSolde(idPersonnel, annee, 0, (err2, solde) => {

                if (err2) {
                    console.error("Erreur SQL :", err2);

                    return res.status(500).json({
                        error: "Erreur lors du calcul du solde"
                    });
                }

                if (!solde) {
                    return res.status(404).json({
                        error: "Personnel introuvable."
                    });
                }

                // Envoyer les informations au frontend React
                res.json({
                    personnel: lignes[0],
                    annee: annee,
                    jours_autorises: solde.jours_autorises,
                    jours_pris: solde.jours_pris,
                    solde: solde.solde
                });

            });
        });
    });
};



// Supprimer une demande de congé
const deleteConge = (req, res) => {

    // Récupérer l'ID depuis l'URL
    const id = Number(req.params.id);

    // Vérifier que l'ID est bien un nombre
    if (isNaN(id)) {
        return res.status(400).json({
            error: "ID invalide"
        });
    }

    verifierDemandeModifiable(req, res, id, () => {

    // Requête SQL de suppression
    const sql = "DELETE FROM demande_conger WHERE id_demande = ?";

    // Exécuter la requête
    db.query(sql, [id], (err, result) => {

        if (err) {
            console.error("Erreur SQL :", err);

            return res.status(500).json({
                error: "Erreur lors de la suppression de la demande de congé"
            });
        }

        // Vérifier si une ligne a réellement été supprimée
        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: "Demande de congé non trouvée"
            });
        }

        // Réponse en cas de succès
        res.json({
            message: "Demande de congé supprimée avec succès"
        });
    });
    });
};


// Exporter les fonctions
module.exports = {
    getAllConges,
    getPersonnel,
    createPersonnel,
    getServices,
    getPostes,
    getTypesConge,
    getJoursFeries,
    getSolde,
    getSoldes,
    getMonEspace,
    getUtilisateurs,
    createUtilisateur,
    updateMotDePasse,
    deleteUtilisateur,
    createConge,
    getCongeById,
    updateConge,
    updateStatut,
    deleteConge
};