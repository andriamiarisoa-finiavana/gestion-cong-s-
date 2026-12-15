create database if not exists
gestion_de_conge
character set utf8mb4
collate utf8mb4_unicode_ci;

use gestion_de_conge;

create table service (
    id_service INT AUTO_INCREMENT PRIMARY KEY,
    nom_service VARCHAR (100) NOT NULL,
);

create table poste(
    id_poste INT AUTO_INCREMENT PRIMARY KEY,
    libelle_poste VARCHAR (100) NOT NULL,
);

create table personnel (
    id_personnel INT AUTO_INCREMENT PRIMARY KEY,
    matricule VARCHAR (50) NOT NULL,
    nom VARCHAR (100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    date_naissance DATE,
    sexe VARCHAR (10),
    adresse VARCHAR (255),
    telephone VARCHAR (10),
    email VARCHAR (150),
    date_embauche DATE NOT NULL,
    id_service INT NOT NULL,
    id_poste INT NOT NULL,
    statut VARCHAR (30) NOT NULL,

    FOREIGN KEY (id_service)
    REFERENCES service (id_service),
    FOREIGN KEY (id_poste)
    REFERENCES poste (id_poste)
);

create table type_conge(
    id_type_conge INT AUTO_INCREMENT PRIMARY KEY,
    libelle VARCHAR (100) NOT NULL
);

create table demande_conger(
    id_demande INT AUTO_INCREMENT PRIMARY KEY,
    date_debut DATE NOT NULL,
    date_fin DATE NOT NULL,
    motif VARCHAR(255),
    statut VARCHAR(30) NOT NULL default 'En attente',
    id_personnel INT NOT NULL,
    id_type_conge INT NOT NULL,
     

    FOREIGN KEY (id_personnel)
    REFERENCES personnel (id_personnel),

    FOREIGN KEY (id_type_conge)
    REFERENCES type_conge (id_type_conge)
);

create table solde_conger(
    id_solde INT AUTO_INCREMENT PRIMARY KEY,
    annee year NOT NULL,
    jours_acquis decimal(5,2) NOT NULL default 0,
    jour_pris decimal(5,2) NOT NULL default 0,
    id_personnel INT NOT NULL,
    id_type_conge INT NOT NULL,

    unique (annee, id_personnel, id_type_conge),

    FOREIGN KEY (id_personnel)
    REFERENCES personnel(id_personnel),

    FOREIGN KEY (id_type_conge)
    REFERENCES type_conge(id_type_conge)
);

create table validation_conge(
    id_validation INT AUTO_INCREMENT PRIMARY KEY,
    date_validation DATE NOT NULL,
    decision VARCHAR(30) NOT NULL,
    commentaire VARCHAR(255) NOT NULL,
    id_demande INT NOT NULL,
    id_personnel INT NOT NULL,

    FOREIGN KEY (id_demande)
    REFERENCES demande_conger(id_demande),

    FOREIGN KEY (id_personnel)
    REFERENCES personnel(id_personnel)
);

create table utilisateur(
    id_utilisateur INT AUTO_INCREMENT PRIMARY KEY,
    identifiant VARCHAR(100) NOT NULL unique,
    mot_de_passe VARCHAR(255) NOT NULL,
    fonction VARCHAR(30) NOT NULL default 'personnel',
    id_personnel INT NOT NULL unique,

    FOREIGN KEY (id_personnel)
    REFERENCES personnel(id_personnel)
);