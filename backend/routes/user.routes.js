
const express = require("express");
const router = express.Router();

const userController = require("../controllers/user.controller");

const { verifierToken, verifierAdmin } = require("../middleware/auth");

// Connexion
router.post("/login", userController.login);

// Inscription du personnel
router.post("/register", userController.register);

// Liste des comptes
router.get("/comptes", userController.getComptes);

// Modification du mot de passe par l'administrateur
router.put(
    "/:id/mot-de-passe",
    verifierToken,
    verifierAdmin,
    userController.modifierMotDePasse
);

module.exports = router;
