-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Hôte : 127.0.0.1
-- Généré le : sam. 12 déc. 2026 à 06:27
-- Version du serveur : 10.4.32-MariaDB
-- Version de PHP : 8.2.12
CREATE DATABASE IF NOT EXISTS `gestion_de_conge` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE `gestion_de_conge`;


SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Base de données : `gestion_de_conge`
--

-- --------------------------------------------------------

--
-- Structure de la table `demande_conger`
--

CREATE TABLE `demande_conger` (
  `id_demande` int(11) NOT NULL,
  `date_debut` date NOT NULL,
  `date_fin` date NOT NULL,
  `motif` varchar(255) DEFAULT NULL,
  `statut` varchar(30) NOT NULL DEFAULT 'En attente',
  `id_personnel` int(11) NOT NULL,
  `id_type_conge` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Déchargement des données de la table `demande_conger`
--

INSERT INTO `demande_conger` (`id_demande`, `date_debut`, `date_fin`, `motif`, `statut`, `id_personnel`, `id_type_conge`) VALUES
(1, '2025-07-30', '2025-08-07', 'Congé', 'Approuvé', 1, 2),
(2, '2026-12-11', '2026-12-16', 'congé', 'Approuvé', 1, 1);

-- --------------------------------------------------------

--
-- Structure de la table `jour_ferie`
--

CREATE TABLE `jour_ferie` (
  `date_ferie` date NOT NULL,
  `libelle` varchar(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Déchargement des données de la table `jour_ferie`
--

INSERT INTO `jour_ferie` (`date_ferie`, `libelle`) VALUES
('2026-01-01', 'Jour de l\'An'),
('2026-03-29', 'Commémoration des événements de 1947'),
('2026-04-06', 'Lundi de Pâques'),
('2026-05-01', 'Fête du Travail'),
('2026-05-14', 'Ascension'),
('2026-05-25', 'Lundi de Pentecôte'),
('2026-06-26', 'Fête de l\'Indépendance'),
('2026-08-15', 'Assomption'),
('2026-11-01', 'Toussaint'),
('2026-12-25', 'Noël'),
('2027-01-01', 'Jour de l\'An'),
('2027-03-29', 'Commémoration de 1947 et Lundi de Pâques'),
('2027-05-01', 'Fête du Travail'),
('2027-05-06', 'Ascension'),
('2027-05-17', 'Lundi de Pentecôte'),
('2027-06-26', 'Fête de l\'Indépendance'),
('2027-08-15', 'Assomption'),
('2027-11-01', 'Toussaint'),
('2027-12-25', 'Noël');

-- --------------------------------------------------------

--
-- Structure de la table `personnel`
--

CREATE TABLE `personnel` (
  `id_personnel` int(11) NOT NULL,
  `matricule` varchar(50) NOT NULL,
  `nom` varchar(100) NOT NULL,
  `prenom` varchar(100) NOT NULL,
  `date_naissance` date DEFAULT NULL,
  `sexe` varchar(10) DEFAULT NULL,
  `adresse` varchar(255) DEFAULT NULL,
  `telephone` varchar(10) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `date_embauche` date NOT NULL,
  `id_service` int(11) NOT NULL,
  `id_poste` int(11) NOT NULL,
  `statut` varchar(30) NOT NULL,
  `jours_conge_annuel` int(11) NOT NULL DEFAULT 30
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Déchargement des données de la table `personnel`
--

INSERT INTO `personnel` (`id_personnel`, `matricule`, `nom`, `prenom`, `date_naissance`, `sexe`, `adresse`, `telephone`, `email`, `date_embauche`, `id_service`, `id_poste`, `statut`, `jours_conge_annuel`) VALUES
(1, 'MAT_001', 'RABEZA', 'Valiha', '2000-12-14', 'Féminin', 'Sabotsy Namehana', '0489653245', 'valiha@gmail.com', '2024-05-01', 2, 2, 'Actif', 30),
(2, 'MAT_002', 'RADONA', 'Rija', '1999-10-12', 'Masculin', 'Analamahints', '0324569875', 'rija@gmail.com', '2026-08-12', 3, 3, 'Actif', 30),
(3, 'MAT-003', 'RAVAO', 'Jean Marie', '2002-12-12', 'Féminin', 'Analakely', '0378965423', 'marie@gmail.com', '2026-12-10', 3, 3, 'Actif', 30);

-- --------------------------------------------------------

--
-- Structure de la table `poste`
--

CREATE TABLE `poste` (
  `id_poste` int(11) NOT NULL,
  `libelle_poste` varchar(100) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Déchargement des données de la table `poste`
--

INSERT INTO `poste` (`id_poste`, `libelle_poste`, `description`) VALUES
(1, 'Directeur', 'Exemple à remplacer'),
(2, 'Responsable RH', 'Exemple à remplacer'),
(3, 'Comptable', 'Exemple à remplacer'),
(4, 'Secrétaire', 'Exemple à remplacer');

-- --------------------------------------------------------

--
-- Structure de la table `service`
--

CREATE TABLE `service` (
  `id_service` int(11) NOT NULL,
  `nom_service` varchar(100) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Déchargement des données de la table `service`
--

INSERT INTO `service` (`id_service`, `nom_service`, `description`) VALUES
(1, 'Direction', 'Exemple à remplacer'),
(2, 'Ressources humaines', 'Exemple à remplacer'),
(3, 'Comptabilité', 'Exemple à remplacer');

-- --------------------------------------------------------

--
-- Structure de la table `type_conge`
--

CREATE TABLE `type_conge` (
  `id_type_conge` int(11) NOT NULL,
  `libelle` varchar(100) NOT NULL,
  `decompte_solde` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Déchargement des données de la table `type_conge`
--

INSERT INTO `type_conge` (`id_type_conge`, `libelle`, `decompte_solde`) VALUES
(1, 'Congé annuel', 1),
(2, 'Congé maladie', 0),
(3, 'Congé de maternité', 0);

-- --------------------------------------------------------

--
-- Structure de la table `utilisateur`
--

CREATE TABLE `utilisateur` (
  `id_utilisateur` int(11) NOT NULL,
  `identifiant` varchar(50) NOT NULL,
  `mot_de_passe` varchar(255) NOT NULL,
  `fonction` varchar(50) NOT NULL DEFAULT 'Gestionnaire',
  `id_personnel` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Déchargement des données de la table `utilisateur`
--

INSERT INTO `utilisateur` (`id_utilisateur`, `identifiant`, `mot_de_passe`, `fonction`, `id_personnel`) VALUES
(1, 'admin', '$2b$10$mTf26TkleAGiJpR9hrtvkONcTMdHcmjTqHkvIh/6DyFEqoDy81bwq', 'Administrateur', NULL),
(2, 'valiha', '$2b$10$PCNncIInHwj893EePeimquIJug4w8dAtiPV.lD8beHUleOmZZg4r6', 'Gestionnaire', 1),
(3, 'Rija', '$2b$10$UJJtRW0FUHG.o2IsRUP48u35ecElv/JSIi5i5axradUMzYcZYqd4K', 'Gestionnaire', 2),
(4, 'Marie', '$2b$10$1XVvLm.m4IZX4U2Zc53fK.xxCWTsOgDwGKgVCLyfnUErn3WpO85nC', 'Personnel', 3);

--
-- Index pour les tables déchargées
--

--
-- Index pour la table `demande_conger`
--
ALTER TABLE `demande_conger`
  ADD PRIMARY KEY (`id_demande`),
  ADD KEY `fk_demande_personnel` (`id_personnel`),
  ADD KEY `fk_demande_type` (`id_type_conge`);

--
-- Index pour la table `jour_ferie`
--
ALTER TABLE `jour_ferie`
  ADD PRIMARY KEY (`date_ferie`);

--
-- Index pour la table `personnel`
--
ALTER TABLE `personnel`
  ADD PRIMARY KEY (`id_personnel`),
  ADD KEY `fk_personnel_service` (`id_service`),
  ADD KEY `fk_personnel_poste` (`id_poste`);

--
-- Index pour la table `poste`
--
ALTER TABLE `poste`
  ADD PRIMARY KEY (`id_poste`);

--
-- Index pour la table `service`
--
ALTER TABLE `service`
  ADD PRIMARY KEY (`id_service`);

--
-- Index pour la table `type_conge`
--
ALTER TABLE `type_conge`
  ADD PRIMARY KEY (`id_type_conge`);

--
-- Index pour la table `utilisateur`
--
ALTER TABLE `utilisateur`
  ADD PRIMARY KEY (`id_utilisateur`),
  ADD UNIQUE KEY `uq_utilisateur_identifiant` (`identifiant`),
  ADD KEY `fk_utilisateur_personnel` (`id_personnel`);

--
-- AUTO_INCREMENT pour les tables déchargées
--

--
-- AUTO_INCREMENT pour la table `demande_conger`
--
ALTER TABLE `demande_conger`
  MODIFY `id_demande` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT pour la table `personnel`
--
ALTER TABLE `personnel`
  MODIFY `id_personnel` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT pour la table `poste`
--
ALTER TABLE `poste`
  MODIFY `id_poste` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT pour la table `service`
--
ALTER TABLE `service`
  MODIFY `id_service` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT pour la table `type_conge`
--
ALTER TABLE `type_conge`
  MODIFY `id_type_conge` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT pour la table `utilisateur`
--
ALTER TABLE `utilisateur`
  MODIFY `id_utilisateur` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- Contraintes pour les tables déchargées
--

--
-- Contraintes pour la table `demande_conger`
--
ALTER TABLE `demande_conger`
  ADD CONSTRAINT `fk_demande_personnel` FOREIGN KEY (`id_personnel`) REFERENCES `personnel` (`id_personnel`),
  ADD CONSTRAINT `fk_demande_type` FOREIGN KEY (`id_type_conge`) REFERENCES `type_conge` (`id_type_conge`);

--
-- Contraintes pour la table `personnel`
--
ALTER TABLE `personnel`
  ADD CONSTRAINT `fk_personnel_poste` FOREIGN KEY (`id_poste`) REFERENCES `poste` (`id_poste`),
  ADD CONSTRAINT `fk_personnel_service` FOREIGN KEY (`id_service`) REFERENCES `service` (`id_service`);

--
-- Contraintes pour la table `utilisateur`
--
ALTER TABLE `utilisateur`
  ADD CONSTRAINT `fk_utilisateur_personnel` FOREIGN KEY (`id_personnel`) REFERENCES `personnel` (`id_personnel`) ON DELETE SET NULL;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
