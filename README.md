# EduDrive — Plateforme de Gestion d'Auto-École

**EduDrive** est une application web full-stack complète conçue pour automatiser et moderniser la gestion administrative, pédagogique et financière d'une auto-école en Tunisie. Elle intègre strictement les règles réglementaires du permis de conduire tunisien (Permis B et A1), le suivi des heures de formation, la planification sans conflit des ressources et la gestion du parcours d'examen.

---

## Table des matières

1. [Fonctionnalités principales](#-fonctionnalités-principales)
2. [Règles métier & Conformité réglementaire](#-règles-métier--conformité-réglementaire)
3. [Architecture technique](#-architecture-technique)
4. [Structure du projet](#-structure-du-projet)
5. [Modèle de données (Base MySQL)](#-modèle-de-données-base-mysql)
6. [Documentation de l'API REST](#-documentation-de-lapi-rest)
7. [Installation & Démarrage rapide](#-installation--démarrage-rapide)
8. [Comptes de démonstration & Charte visuelle](#-comptes-de-démonstration--charte-visuelle)

---

##  Fonctionnalités principales

###  Espace Administrateur
* **Tableau de bord décisionnel** :
  * Indicateurs opérationnels : candidats inscrits, candidats sans forfait, moniteurs actifs, séances à confirmer, disponibilité de la flotte automobile, élèves prêts pour l'examen.
  * Indicateurs financiers : chiffre d'affaires généré par les forfaits (en DT), revenu moyen par candidat, répartition visuelle des ventes par formule.
  * Suivi des examens : taux de réussite global (%) et liste des prochains passages programmés.
* **Planification intelligente des séances** : calendrier interactif avec détection automatique des conflits horaires (moniteur, candidat, véhicule) et info-bulles détaillées au survol.
* **Gestion des examens** : programmation des épreuves (`CODE`, `CIRCULATION`, `MANOEUVRES`) et saisie des résultats avec mise à jour automatique du parcours candidat.
* **Gestion des ressources** : administration complète des candidats, moniteurs, véhicules (état disponible/entretien/panne) et forfaits (ajustement dynamique des heures restantes lors de la modification d'un forfait).

###  Espace Moniteur
* **Planning personnel** : consultation des séances assignées avec confirmation, refus ou clôture (`TERMINEE`) en un clic.
* **Suivi pédagogique des candidats** : accès au dossier complet de chaque élève (heures restantes, validité du code, compteur de tentatives par épreuve et historique des résultats).
* **Validation pré-examen** : possibilité de déclarer un candidat `PRET_EXAMEN` (ou d'annuler cette déclaration tant qu'aucun examen n'est en attente).

###  Espace Candidat
* **Tableau de bord de progression** : calcul en temps réel du pourcentage d'avancement (Code & Conduite), affichage de la prochaine séance à venir et feuille de route visuelle vers l'obtention du permis.
* **Souscription aux forfaits** : sélection autonome d'un forfait adapté au type de permis (`B` ou `A1`).
* **Mes séances & Mes examens** : consultation du calendrier, confirmation/annulation des séances et suivi des résultats d'examens.

---

##  Règles métier & Conformité réglementaire

L'application implémente les règles de gestion suivantes directement dans la couche Service du backend (`ExamenService`, `SeanceService`, `ForfaitService`) :

1. **Parcours séquentiel obligatoire (Permis B)** :
   * Le candidat doit impérativement obtenir l'épreuve du **Code** (`code_obtenu = true`) avant de pouvoir être inscrit à l'épreuve de **Circulation**.
   * L'épreuve de **Circulation** (`circulation_obtenue = true`) doit être validée avant de pouvoir passer l'épreuve des **Manœuvres**.
2. **Validité et quotas de tentatives** :
   * **Validité du Code** : 15 mois à compter de la date de réussite à l'examen du code. Au-delà de cette échéance, le code expire.
   * **Circulation** : limitée à **6 tentatives maximum**. En cas de 6 échecs consécutifs, le code est invalidé et doit être repassé.
   * **Manœuvres** : limitées à **2 tentatives maximum**. En cas de 2 échecs, le candidat doit repasser la circulation.
   * **Permis A1 (Moto légère)** : parcours limité uniquement à l'épreuve du **Code** (aucune séance ni épreuve de conduite/manœuvres requise).
3. **Gestion des heures & Forfaits** :
   * Décrémentation automatique du solde d'heures (`heures_code_restantes` ou `heures_conduite_restantes`) lorsqu'une séance passe au statut `TERMINEE`.
   * Ajustement différentiel (*delta*) automatique des heures restantes des candidats actifs lorsqu'un administrateur modifie le volume horaire d'un forfait existant.
4. **Intégrité du planning** :
   * Aucun chevauchement horaire autorisé pour un même candidat, un même moniteur ou un même véhicule sur un créneau donné.
   * Un véhicule est obligatoire pour toute séance de `CONDUITE` et interdit pour une séance de `CODE`.

---

##  Architecture technique

EduDrive repose sur une **architecture 3-tiers découplée** :

* **Backend (Java 17+ / Maven)** :
  * Serveur HTTP natif (`com.sun.net.httpserver.HttpServer`) écoutant sur le port **`8081`**.
  * Routage REST personnalisé (`Router.java`) avec gestion centralisée des exceptions et CORS.
  * Accès aux données via **JDBC pur** (requêtes préparées `PreparedStatement`, gestion des transactions, pattern DAO) sans ORM lourd.
  * Sérialisation JSON via **Gson**.
* **Base de données (MySQL 8.0+)** :
  * Schéma relationnel normalisé avec contraintes d'intégrité référentielle et indexation.
* **Frontend (React 18 / Vite)** :
  * Gestion d'état global persistante avec **Zustand** (`authStore`).
  * Gestion du cache serveur, des requêtes et mutations asynchrones avec **TanStack React Query**.
  * Validation de formulaires avec **React Hook Form** et notifications temps réel avec **Sonner**.
  * Interface responsive avec thème clair/sombre natif via variables CSS.

---

## 📁 Structure du projet

```text
EduDrive/
├── backend/
│   ├── pom.xml
│   └── src/main/java/tn/enicarthage/eduDrive/
│       ├── Main.java                  # Point d'entrée et démarrage du serveur HTTP (port 8081)
│       ├── config/
│       │   └── DatabaseConnection.java # Singleton de connexion JDBC MySQL
│       ├── controller/                # Contrôleurs REST (Auth, Candidat, Moniteur, Seance, Examen, Forfait, Vehicule)
│       ├── dao/                       # Couche d'accès aux données JDBC (requêtes SQL)
│       ├── dto/                       # Objets de transfert (Request / Response)
│       ├── exception/                 # Exceptions métier (ValidationException, NotFoundException, ConflictException)
│       ├── model/                     # Entités du domaine (Utilisateur, Candidat, Moniteur, Seance, Examen, Forfait, Vehicule)
│       ├── router/
│       │   └── Router.java            # Routeur HTTP et dispatching des endpoints
│       └── service/                   # Logique métier et règles réglementaires
│
└── frontend/
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── components/
        │   ├── layout/                # Header, Sidebar, DashboardLayout
        │   └── ui/                    # Calendar (avec info-bulles), Modal, Badge, Button, ProfileModal
        ├── pages/
        │   ├── admin/                 # AdminDashboard, AdminCandidats, AdminMoniteurs, AdminSeances, AdminExamens, AdminForfaits, AdminVehicules
        │   ├── moniteur/              # MoniteurDashboard, MoniteurSeances, MoniteurCandidats
        │   ├── candidat/              # CandidatDashboard, CandidatSeances, CandidatExamens
        │   └── public/                # HomePage, AuthPage
        ├── services/                  # Clients Axios (api.js, authService, dashboardService, examenService, etc.)
        ├── store/                     # Store Zustand (authStore.js)
        ├── styles/                    # Variables CSS, thèmes clair/sombre, composants et grilles
        └── utils/                     # Mapping des statuts et couleurs (status.js)
```

---

## 🗄️ Modèle de données (Base MySQL)

| Table | Rôle | Colonnes clés |
| :--- | :--- | :--- |
| **`utilisateur`** | Table mère d'authentification | `id`, `nom`, `prenom`, `email`, `mot_de_passe`, `telephone`, `role` (`ADMIN`, `MONITEUR`, `CANDIDAT`), `actif` |
| **`candidat`** | Profil et progression de l'élève | `utilisateur_id` (PK/FK), `date_naissance`, `type_permis` (`B`, `A1`), `forfait_id`, `heures_code_restantes`, `heures_conduite_restantes`, `date_validite_code`, `code_obtenu`, `circulation_obtenue`, `manoeuvres_obtenues`, `statut_formation` |
| **`moniteur`** | Spécialités des formateurs | `utilisateur_id` (PK/FK), `specialite` (`CODE`, `CONDUITE`, `CODE_CONDUITE`) |
| **`forfait`** | Catalogue des offres tarifaires | `id`, `nom`, `type_forfait`, `heures_code`, `heures_conduite`, `prix`, `actif` |
| **`vehicule`** | Flotte automobile de l'école | `id`, `immatriculation`, `marque`, `modele`, `etat` (`DISPONIBLE`, `ENTRETIEN`, `PANNE`) |
| **`seance`** | Planning des cours | `id`, `candidat_id`, `moniteur_id`, `vehicule_id`, `type_seance`, `date_seance`, `heure_debut`, `heure_fin`, `duree_heures`, `statut`, `motif_refus` |
| **`examen`** | Historique et résultats des épreuves | `id`, `candidat_id`, `type` (`CODE`, `CIRCULATION`, `MANOEUVRES`), `numero_tentative`, `date_examen`, `heure`, `resultat` (`EN_ATTENTE`, `REUSSI`, `ECHOUE`) |

---

## 🔌 Documentation de l'API REST

**URL de base :** `http://localhost:8081/api`

### Authentification
* `POST /auth/login` — Connexion utilisateur (retourne le profil et le rôle).
* `POST /auth/register` — Inscription d'un nouveau candidat.

### Candidats & Forfaits
* `GET /admin/candidats` — Liste complète des candidats.
* `GET /candidats/{id}` — Détails et progression d'un candidat.
* `PUT /admin/candidats/{id}` — Mise à jour du profil ou du statut (`EN_COURS` / `PRET_EXAMEN`).
* `POST /candidats/{id}/forfait` — Souscription d'un candidat à un forfait.
* `GET /forfaits` — Liste des forfaits disponibles.
* `POST /admin/forfaits` | `PUT /admin/forfaits/{id}` — Création et modification des forfaits (avec recalcul delta des heures).

### Séances & Planning
* `GET /admin/seances` | `GET /moniteurs/{id}/seances` | `GET /candidats/{id}/seances` — Récupération des plannings filtrés par rôle.
* `POST /admin/seances` — Planification d'une séance avec contrôle de disponibilité.
* `PUT /seances/{id}/confirmer/moniteur` | `PUT /seances/{id}/confirmer/candidat` — Validation de présence.
* `PUT /seances/{id}/refuser` — Refus ou annulation d'une séance.
* `PUT /seances/{id}/terminer` — Clôture de la séance et déduction des heures du forfait.

### Examens
* `GET /admin/examens` | `GET /admin/candidats/{id}/examens` — Consultation des examens.
* `POST /admin/examens` — Planification d'un examen (vérification de l'éligibilité réglementaire).
* `PUT /admin/examens/{id}/resultat` — Saisie du résultat (`REUSSI` ou `ECHOUE`) et mise à jour des drapeaux d'acquisition.

---

##  Installation & Démarrage rapide

### Prérequis
* **Java JDK 17** ou supérieur
* **Apache Maven 3.8+**
* **Node.js 18+** & **npm**
* **MySQL Server 8.0+**

### 1. Configuration de la base de données
1. Créez une base de données nommée `edudrive` sur votre serveur MySQL :
   ```sql
   CREATE DATABASE edudrive CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Importez le script SQL de création des tables (`schema.sql`).
3. Vérifiez les identifiants de connexion dans `backend/src/main/java/tn/enicarthage/eduDrive/config/DatabaseConnection.java` (URL, utilisateur et mot de passe MySQL).

### 2. Lancement du Backend (Port 8081)
```bash
cd backend
mvn clean compile exec:java -Dexec.mainClass="tn.enicarthage.eduDrive.Main"
```
> Le serveur API démarre sur `http://localhost:8081`.

### 3. Lancement du Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```
> L'interface web est accessible sur `http://localhost:5173`.

---
