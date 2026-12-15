
const jwt = require("jsonwebtoken");

const verifierToken = (req, res, next) => {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "Authentification nécessaire."
        });
    }

    const token = authorization.split(" ")[1];

    try {
        const utilisateur = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        req.utilisateur = utilisateur;
        next();

    } catch (err) {
        return res.status(401).json({
            error: "Token invalide ou expiré."
        });
    }
};

const verifierAdmin = (req, res, next) => {
    if (req.utilisateur.fonction !== "Administrateur") {
        return res.status(403).json({
            error: "Accès réservé à l'administrateur."
        });
    }

    next();
};

module.exports = {
    verifierToken,
    verifierAdmin
};
