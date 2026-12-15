// Charger les variables du fichier .env
require("dotenv").config();

const express = require("express");
const cors = require("cors");

const congeRoutes = require("./routes/conge.routes");
const userRoutes = require("./routes/user.routes");

// Connexion MySQL
const db = require("./config/database");

const app = express();

app.use(cors());
app.use(express.json());

// Routes des congés
app.use("/api/conges", congeRoutes);

// Routes des utilisateurs / connexion
app.use("/api/users", userRoutes);

// Route d'accueil
app.get("/", (req, res) => {
    res.send("Bienvenue dans gestion des congés du personnel !");
});

// Tester la connexion à la base de données
app.get("/test-db", (req, res) => {
    db.query("SELECT 1", (err, results) => {
        if (err) {
            console.error(err);

            return res.status(500).json({
                message: "Erreur de connexion à la base de données"
            });
        }

        res.send("Test de la route test-db fonctionne !");
    });
});

// Démarrer le serveur
const PORT = 3000;

app.listen(PORT, () => {
    console.log(`Serveur démarré sur http://localhost:${PORT}`);
});