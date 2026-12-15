const express = require("express");


const router = express.Router();

const congeController = require("../controllers/conge.controller");

const {
verifierToken,
verifierAdmin
} = require("../middleware/auth");

// Vérification du middleware
if (typeof verifierToken !== "function") {
throw new Error(
"Erreur : verifierToken n'est pas correctement exporté dans middleware/auth.js"
);
}

if (typeof verifierAdmin !== "function") {
throw new Error(
"Erreur : verifierAdmin n'est pas correctement exporté dans middleware/auth.js"
);
}

// Toutes les routes nécessitent une authentification
router.use(verifierToken);

// ============================================================
// ESPACE PERSONNEL
// ============================================================

router.get("/mon-espace", congeController.getMonEspace);

// ============================================================
// GESTION DU PERSONNEL
// ============================================================

// Liste du personnel
router.get("/personnel", congeController.getPersonnel);

// Ajouter un membre du personnel : administrateur
router.post(
"/personnel",
verifierAdmin,
congeController.createPersonnel
);

// ============================================================
// MENUS DÉROULANTS
// ============================================================

router.get("/types", congeController.getTypesConge);
router.get("/jours-feries", congeController.getJoursFeries);
router.get("/services", congeController.getServices);
router.get("/postes", congeController.getPostes);

// ============================================================
// GESTION DES SOLDES
// ============================================================

// Soldes de tous les employés : administrateur
router.get(
"/soldes",
verifierAdmin,
congeController.getSoldes
);

// Solde d'un employé
router.get(
"/solde/:id_personnel",
congeController.getSolde
);

// ============================================================
// GESTION DES UTILISATEURS
// Réservée aux administrateurs
// ============================================================

router.get(
"/utilisateurs",
verifierAdmin,
congeController.getUtilisateurs
);

router.post(
"/utilisateurs",
verifierAdmin,
congeController.createUtilisateur
);

router.put(
"/utilisateurs/:id/mot-de-passe",
verifierAdmin,
congeController.updateMotDePasse
);

router.delete(
"/utilisateurs/:id",
verifierAdmin,
congeController.deleteUtilisateur
);

// ============================================================
// GESTION DES DEMANDES DE CONGÉ
// ============================================================

// Récupérer toutes les demandes
router.get("/", congeController.getAllConges);

// Récupérer une demande par ID
router.get("/:id", congeController.getCongeById);

// Créer une demande
router.post("/", congeController.createConge);

// Modifier une demande
router.put("/:id", congeController.updateConge);

// Approuver ou refuser une demande : administrateur
router.patch(
"/:id/statut",
verifierAdmin,
congeController.updateStatut
);

// Supprimer une demande
router.delete("/:id", congeController.deleteConge);

module.exports = router;