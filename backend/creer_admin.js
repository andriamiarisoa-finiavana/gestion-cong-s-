require("dotenv").config();

const bcrypt = require("bcryptjs");
const db = require("./config/database");

const [identifiant, motDePasse, fonctionSaisie] = process.argv.slice(2);
const fonction = fonctionSaisie || "Administrateur";

if (!identifiant || !motDePasse) {
    console.log("Utilisation :");
    console.log("  node backend/creer_admin.js <identifiant> <mot_de_passe> [fonction]");
    process.exit(1);
}

if (motDePasse.length < 6) {
    console.log("Le mot de passe doit contenir au moins 6 caractères.");
    process.exit(1);
}

(async () => {
    const motDePasseChiffre = await bcrypt.hash(motDePasse, 10);

    const sql = `
        INSERT INTO utilisateur (identifiant, mot_de_passe, fonction)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE
            mot_de_passe = VALUES(mot_de_passe),
            fonction = VALUES(fonction)
    `;

    db.query(sql, [identifiant, motDePasseChiffre, fonction], (err, result) => {
        if (err) {
            console.error("Erreur SQL :", err.message);
            process.exit(1);
        }

        if (result.affectedRows === 1) {
            console.log(`Compte "${identifiant}" créé (fonction : ${fonction}).`);
        } else {
            console.log(`Compte "${identifiant}" mis à jour : nouveau mot de passe enregistré.`);
        }

        process.exit(0);
    });
})();