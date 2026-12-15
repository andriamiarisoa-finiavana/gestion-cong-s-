
const db = require("../config/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ==========================================
// INSCRIPTION D'UN PERSONNEL
// ==========================================

const register = (req, res) => {
    const matricule = String(req.body.matricule || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const identifiant = String(req.body.identifiant || "").trim();
    const motDePasse = String(req.body.mot_de_passe || "");

    if (!matricule || !email || !identifiant || !motDePasse) {
        return res.status(400).json({
            error: "Veuillez remplir tous les champs."
        });
    }

    if (!/^[A-Za-z0-9._-]{3,50}$/.test(identifiant)) {
        return res.status(400).json({
            error: "Identifiant invalide."
        });
    }

    if (
        motDePasse.length < 6 ||
        Buffer.byteLength(motDePasse, "utf8") > 72
    ) {
        return res.status(400).json({
            error: "Le mot de passe doit contenir au moins 6 caractères et ne pas dépasser 72 octets."
        });
    }

    const sqlPersonnel = `
        SELECT id_personnel
        FROM personnel
        WHERE UPPER(TRIM(matricule)) = UPPER(?)
          AND LOWER(TRIM(email)) = LOWER(?)
          AND statut = 'Actif'
        LIMIT 1
    `;

    db.query(sqlPersonnel, [matricule, email], (err, personnes) => {
        if (err) {
            console.error("Erreur personnel :", err);
            return res.status(500).json({
                error: "Erreur lors de la vérification du personnel."
            });
        }

        if (personnes.length === 0) {
            return res.status(404).json({
                error: "Personnel actif introuvable."
            });
        }

        const idPersonnel = personnes[0].id_personnel;

        const sqlCompte = `
            SELECT id_utilisateur
            FROM utilisateur
            WHERE id_personnel = ? OR identifiant = ?
            LIMIT 1
        `;

        db.query(sqlCompte, [idPersonnel, identifiant], (err2, comptes) => {
            if (err2) {
                console.error("Erreur compte :", err2);
                return res.status(500).json({
                    error: "Erreur lors de la vérification du compte."
                });
            }

            if (comptes.length > 0) {
                return res.status(409).json({
                    error: "Ce personnel possède déjà un compte ou cet identifiant est déjà utilisé."
                });
            }

            bcrypt.hash(motDePasse, 10, (err3, hash) => {
                if (err3) {
                    console.error(err3);
                    return res.status(500).json({
                        error: "Erreur lors de la sécurisation du mot de passe."
                    });
                }

                const sqlInsert = `
                    INSERT INTO utilisateur
                    (identifiant, mot_de_passe, fonction, id_personnel)
                    VALUES (?, ?, 'Personnel', ?)
                `;

                db.query(
                    sqlInsert,
                    [identifiant, hash, idPersonnel],
                    (err4, resultat) => {
                        if (err4) {
                            console.error(err4);
                            return res.status(500).json({
                                error: "Erreur lors de la création du compte."
                            });
                        }

                        return res.status(201).json({
                            message: "Compte créé avec succès.",
                            id_utilisateur: resultat.insertId,
                            identifiant
                        });
                    }
                );
            });
        });
    });
};


// ==========================================
// CONNEXION
// ==========================================

const login = (req, res) => {
    const identifiant = String(req.body.identifiant || "").trim();
    const motDePasse = String(req.body.mot_de_passe || "");

    if (!identifiant || !motDePasse) {
        return res.status(400).json({
            error: "Identifiant et mot de passe sont obligatoires."
        });
    }

    if (!process.env.JWT_SECRET) {
        return res.status(500).json({
            error: "JWT_SECRET n'est pas configuré."
        });
    }

    const sql = `
        SELECT id_utilisateur, identifiant, mot_de_passe,
               fonction, id_personnel
        FROM utilisateur
        WHERE identifiant = ?
        LIMIT 1
    `;

    db.query(sql, [identifiant], async (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).json({
                error: "Erreur lors de la connexion."
            });
        }

        if (results.length === 0) {
            return res.status(401).json({
                error: "Identifiant ou mot de passe incorrect."
            });
        }

        const utilisateur = results[0];

        try {
            const correct = await bcrypt.compare(
                motDePasse,
                utilisateur.mot_de_passe
            );

            if (!correct) {
                return res.status(401).json({
                    error: "Identifiant ou mot de passe incorrect."
                });
            }

            const token = jwt.sign(
                {
                    id_utilisateur: utilisateur.id_utilisateur,
                    identifiant: utilisateur.identifiant,
                    fonction: utilisateur.fonction
                },
                process.env.JWT_SECRET,
                { expiresIn: "2h" }
            );

            return res.json({
                message: "Connexion réussie",
                token,
                utilisateur: {
                    id_utilisateur: utilisateur.id_utilisateur,
                    identifiant: utilisateur.identifiant,
                    fonction: utilisateur.fonction,
                    id_personnel: utilisateur.id_personnel
                }
            });

        } catch (erreur) {
            console.error(erreur);
            return res.status(500).json({
                error: "Erreur lors de la vérification du mot de passe."
            });
        }
    });
};


// ==========================================
// AFFICHER LES COMPTES
// ==========================================

const getComptes = (req, res) => {
    const sql = `
        SELECT id_utilisateur, identifiant, fonction
        FROM utilisateur
        ORDER BY id_utilisateur DESC
    `;

    db.query(sql, (err, resultats) => {
        if (err) {
            console.error("Erreur SQL comptes :", err);
            return res.status(500).json({
                error: "Erreur lors du chargement des comptes."
            });
        }

        return res.status(200).json(resultats);
    });
};


// ==========================================
// MODIFIER LE MOT DE PASSE
// ==========================================

const modifierMotDePasse = (req, res) => {
    const idUtilisateur = Number(req.params.id);
    const nouveauMotDePasse = String(req.body.mot_de_passe || "");

    if (!Number.isInteger(idUtilisateur) || idUtilisateur <= 0) {
        return res.status(400).json({
            error: "Identifiant utilisateur invalide."
        });
    }

    if (
        nouveauMotDePasse.length < 6 ||
        Buffer.byteLength(nouveauMotDePasse, "utf8") > 72
    ) {
        return res.status(400).json({
            error: "Le mot de passe doit contenir au moins 6 caractères et ne pas dépasser 72 octets."
        });
    }

    bcrypt.hash(nouveauMotDePasse, 10, (err, hash) => {
        if (err) {
            console.error(err);
            return res.status(500).json({
                error: "Erreur lors du chiffrement du mot de passe."
            });
        }

        const sql = `
            UPDATE utilisateur
            SET mot_de_passe = ?
            WHERE id_utilisateur = ?
        `;

        db.query(sql, [hash, idUtilisateur], (err2, resultat) => {
            if (err2) {
                console.error(err2);
                return res.status(500).json({
                    error: "Erreur lors de la modification du mot de passe."
                });
            }

            if (resultat.affectedRows === 0) {
                return res.status(404).json({
                    error: "Utilisateur introuvable."
                });
            }

            return res.json({
                message: "Mot de passe modifié avec succès."
            });
        });
    });
};


// ==========================================
// EXPORTATION
// ==========================================

module.exports = {
    login,
    register,
    getComptes,
    modifierMotDePasse
};
