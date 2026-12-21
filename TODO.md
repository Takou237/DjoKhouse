# TODO.md — Plan de réalisation complet : Plateforme DjoKhouse

> **Source de référence :** [cahier_des_charges_djokhouse.pdf](file:///C:/Users/KEN%20DANIEL/Desktop/projet%20takou/document%20takou/cahier_des_charges_djokhouse.pdf) (v1.0 — 22 pages, 20 décembre 2026)  
> **Maître d'ouvrage :** DjoKhouse SARL (*« Un Camerounais, un terrain »*) — Cameroun  
> **Périmètre :** Plateforme web interne mono-entreprise, responsive, bilingue (**FR / EN**)  
> **Stack cible :** Next.js (App Router, React, TypeScript, Tailwind CSS) • Laravel 11/12 (PHP 8.3+, API REST) • PostgreSQL 16+ • Redis • S3/MinIO  
> **Horloge & devise :** Stockage UTC / affichage `Africa/Douala (UTC+1)` • **FCFA (XAF)** en entiers (`BIGINT`, sans décimales)

---

## Sommaire du plan

1. [Vue d'ensemble & feuille de route](#1-vue-densemble--feuille-de-route)
2. [Prérequis client & points à clarifier](#2-prérequis-client--points-à-clarifier)
3. [Architecture & conventions transversales](#3-architecture--conventions-transversales)
4. [Phase 0 — Cadrage technique & fondations (Semaine 0–1)](#4-phase-0--cadrage-technique--fondations-semaine-01)
5. [Phase 1 — MVP : Socle opérationnel (Semaines 1–10)](#5-phase-1--mvp--socle-opérationnel-semaines-110)
6. [Phase 2 — Automatisation locative, validation & fiscalité (Semaines 11–18)](#6-phase-2--automatisation-locative-validation--fiscalité-semaines-1118)
7. [Phase 3 — CRM commercial, projets avancés & SAV (Semaines 19–24)](#7-phase-3--crm-commercial-projets-avancés--sav-semaines-1924)
8. [Transverse — Tests, sécurité, sauvegardes, UAT & déploiement](#8-transverse--tests-sécurité-sauvegardes-uat--déploiement)
9. [Phase 4 — Évolutions futures (optionnelles)](#9-phase-4--évolutions-futures-optionnelles)
10. [Annexes opérationnelles (arborescence, numérotation, variables PDF)](#10-annexes-opérationnelles-arborescence-numérotation-variables-pdf)

---

## 1. Vue d'ensemble & feuille de route

| Phase | Objectif | Période indicative | Livrable |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Setup repo, Docker, CI/CD, conventions, UX kit | Semaine 0–1 | Environnement dev prêt + squelettes API & Web |
| **Phase 1** | **MVP — Socle opérationnel** (auth/2FA/RBAC/audit, biens, tiers, projets base, contrats PDF, trésorerie multi-comptes, dashboard essentiel) | Semaines 1–10 | **V1.0** en production interne |
| **Phase 2** | **Automatisation locative, validation & fiscalité** (mandants/CRG, échéances/quittances/cautions/impayés, éditeur templates & versioning, double validation, EDL photos, TVA/précompte, clôtures, alertes e-mail, tous rapports) | Semaines 11–18 | **V2.0** opérationnelle |
| **Phase 3** | **CRM commercial, projets avancés & SAV** (pipeline Kanban & visites, Kanban/Gantt projets, appels de fonds par tranches, Maintenance/SAV complet, optimisation mobile terrain & durcissement) | Semaines 19–24 | **V3.0** (100 % des 5 activités) |
| **Phase 4** | **Options futures** (portails externes, API Mobile Money, signature élec. certifiée, app mobile native, SYSCOHADA complet) | À planifier | Chiffrage dédié |

> **Rappel délais :** 24 semaines indicatives (Phases 1 à 3) pour 1–2 développeurs full-stack.

### Les 5 activités métier couvertes
- [ ] 1. Gestion locative (longue durée & saisonnière)
- [ ] 2. Achat / Vente / Intermédiation
- [ ] 3. Promotion / Construction / Lotissement
- [ ] 4. Rénovation / Maîtrise d'œuvre
- [ ] 5. Syndic de copropriété (parties communes, charges, tickets de maintenance)

### Règles de gestion non négociables (RG-01 à RG-07)
- [ ] **RG-01 — Numérotation séquentielle unique immuable** par type d'entité et année (`DJK-XXX-2026-0001`).
- [ ] **RG-02 — Montants entiers FCFA (`BIGINT`)**, zéro flottant, aucun arrondi imprécis.
- [ ] **RG-03 — Fuseau horaire :** stockage UTC en base, affichage `Africa/Douala (UTC+1)`.
- [ ] **RG-04 — Suppression physique interdite :** *Soft Delete* (`deleted_at`) + motif obligatoire + restauration réservée à la Direction.
- [ ] **RG-05 — Immutabilité après validation/clôture :** contrat validé non modifiable (passer par un *avenant*) ; écriture en période clôturée verrouillée.
- [ ] **RG-06 — Double écriture atomique sur virement interne** (sortie source + entrée destination dans une transaction SQL unique).
- [ ] **RG-07 — Pièces justificatives** obligatoires de manière paramétrable par catégorie financière.

---

## 2. Prérequis client & points à clarifier

### 2.1 Éléments à fournir par DjoKhouse SARL (Annexe B)
- [ ] Informations légales complètes (raison sociale exacte, siège, RCCM, NIU, téléphone, e-mail officiel, nom et qualité du représentant légal).
- [ ] Logo vectoriel / HD + scan du **cachet et de la signature** (PNG sur fond transparent).
- [ ] Exemples actuels (Word/PDF) des contrats : bail habitation, bail commercial, mandat de gestion, mandat de vente, réservation/vente, marché de travaux.
- [ ] Grille des seuils de double validation (ex. seuil dépenses = 250 000 FCFA) + liste nominative des premiers utilisateurs et leurs rôles.
- [ ] Liste des comptes/caisses actifs au démarrage (caisses espèces, banques, Mobile Money) et soldes initiaux.
- [ ] Règles exactes : honoraires de gestion (% ou forfait), pénalités de retard, délai de grâce et délais de relance.
- [ ] Choix d'infrastructure : nom de domaine, hébergeur VPS/Cloud, fournisseur SMTP transactionnel, stockage S3 (MinIO auto-hébergé vs S3 externe).

### 2.2 Points à clarifier / arbitrer avant le code
- [ ] **Validation formelle du CDC :** le document v1.0 affiche encore le badge de statut `//` en page de garde et un tableau de validation non signé — confirmer la version finale figée.
- [ ] **Permissions de l'Administrateur Système :** décrit en section 2.1 mais absent comme colonne dans la matrice RBAC (`Table 1`). Définir s'il a un rôle séparé du DG/Super-Admin (notamment visibilité financière optionnelle).
- [ ] **Comptes bancaires/caisses & fonds mandants :** trancher si les fonds mandants sont suivis *uniquement* via des sous-comptes virtuels (balance par propriétaire) dans des comptes communs, ou aussi via des comptes bancaires dédiés.
- [ ] **Cautions dans le solde de trésorerie :** la caution est encaissée sur un compte financier mais ne doit **pas** être comptabilisée en revenu (CA). Prévoir une catégorie/flag `is_deposit` exclu des calculs de revenus/marge.
- [ ] **Choix technique Auth Next.js ↔ Laravel :** valider Sanctum **SPA Cookie** (même domaine/sous-domaine, recommandé sécurité CSRF) vs **Bearer token**.
- [ ] **Moteur PDF :** choisir entre **Browsershot (Chromium)** (meilleur rendu CSS/mise en page contrats complexes, plus lourd en RAM/Docker) et **DomPDF** (plus léger mais support CSS limité).
- [ ] **Version Laravel :** figer Laravel 11 ou Laravel 12 selon compatibilité des packages (`spatie/laravel-permission`, `spatie/laravel-activitylog`, `maatwebsite/excel`, 2FA TOTP).
- [ ] **Séparation juridique bail habitation / commercial :** confirmer l'application par défaut de la TVA (19,25 %) et du précompte (10 %) selon le type de bail et le statut personne physique/morale du bailleur et du locataire.
- [ ] **Syndic de copropriété :** préciser en Phase 2/3 le niveau de détail attendu (simple répartition de charges par immeuble/lot + tickets, sans AG ni comptabilité syndic complexe).
- [ ] **Chiffrement des pièces sensibles :** préciser le chiffrement applicatif (at-rest Laravel `Crypt` pour secrets 2FA / chiffrement SSE-S3 pour pièces d'identité CNI/passeport).
- [ ] **Préfixes `RG-01` complémentaires :** valider les préfixes à ajouter pour devis (`DJK-DEV`), EDL (`DJK-EDL`), avenants (`DJK-AVN`), appels de fonds (`DJK-ADF`), virements internes (`DJK-VIR`).

---

## 3. Architecture & conventions transversales

### 3.1 Charte graphique (issue du CDC / logo DjoKhouse)
- Noir architectural : `#14181F`
- Vert principal DjoK : `#007A33` (fond doux : `#EAF5EE`)
- Rouge accent : `#C8102E` (fond doux : `#FCEEEF`)
- Or accent : `#C99A00` (fond doux : `#FFF9E6`)
- Gris secondaire : `#4B5563` / fond alterné : `#F3F4F6` / bordures : `#D1D5DB`

### 3.2 Standards de développement & qualité
- [ ] Backend : **PSR-12** (Laravel Pint), analyse statique (**PHPStan / Larastan**), API versionnée `/api/v1/...`, `FormRequest` pour toute validation, `API Resources` pour la sérialisation, `Policies` sur chaque ressource, transactions DB (`DB::transaction`) pour toute écriture financière ou génération de séquence.
- [ ] Frontend : **ESLint + Prettier**, **TypeScript strict**, validation **Zod + React Hook Form**, gestion cache/mutations **TanStack Query**, tableaux serveur **TanStack Table**, composants **shadcn/ui**, graphiques **Recharts**, i18n **`next-intl`** (aucun texte en dur).
- [ ] Contrats d'API : documentation **OpenAPI / Swagger** (ex. Scramble ou L5-Swagger) maintenue à jour.
- [ ] Réponses API normalisées (données, méta pagination, erreurs structurées i18n, codes HTTP stricts `401`, `403`, `404`, `422`).
- [ ] Sobriété réseau Cameroun : compression auto des images uploadées (WebP/JPEG optimisé), lazy loading, pagination serveur systématique, cache HTTP léger.

---

## 4. Phase 0 — Cadrage technique & fondations (Semaine 0–1)

### 4.1 Dépôt & environnement Docker
- [x] Initialiser le dépôt Git (monorepo `backend/`, `frontend/`, `docker/`, `docs/` — ou deux dépôts séparés selon préférence) + stratégie de branches (`main`, `develop`, `feat/*`).
- [x] Créer `docker-compose.yml` pour le dev local :
  - [x] Service `php` (PHP 8.3-FPM + extensions `pdo_pgsql`, `redis`, `gd`/`imagick`, `intl`, `zip`, `bcmath`, `exif` + Chromium si Browsershot).
  - [x] Service `nginx` (reverse proxy local HTTPS optionnel).
  - [x] Service `postgres` (PostgreSQL 16+).
  - [x] Service `redis` (cache, queues, locks).
  - [x] Service `worker` (Laravel Queue worker) & `scheduler` (`schedule:work`).
  - [x] Service `minio` (stockage objet S3 privé compatible prod).
  - [x] Service `mailpit` (capture SMTP locale).
  - [x] Service `frontend` (Next.js dev server).
- [x] Préparer les fichiers `.env.example` documentés (dev, staging, prod) sans secrets commités.

### 4.2 Conception BDD & documentation initiale
- [x] Raffiner et transcrire en schéma SQL/ERD détaillé la **Figure 4** (schéma relationnel synthétique p. 16) et la **Table 4** (entités PostgreSQL + tables pivots, `settings`, `tax_rates` historisés par date d'effet, `number_sequences`, `attachments`, `notes`).
- [x] Rédiger l'**ADR (Architecture Decision Records)** : auth Sanctum SPA vs token, moteur PDF (Browsershot vs DomPDF), stockage S3/MinIO + URLs signées, stratégie Soft Delete + unicité des colonnes (partial unique indexes PostgreSQL `WHERE deleted_at IS NULL`).
- [ ] Préparer les maquettes/wireframes haute priorité (Login + 2FA, Dashboard, Biens, Tiers, Projet, Contrat + éditeur, Trésorerie, CRG) pour validation DG avant dev UI intensif.

### 4.3 Socle Backend (Laravel)
- [x] Installer Laravel 12 + `laravel/sanctum` *(restent à ajouter en Phase 1.1 : `spatie/laravel-permission`, `spatie/laravel-activitylog`, `maatwebsite/excel`, 2FA TOTP, moteur PDF et `intervention/image`)*.
- [x] Configurer `config/app.php` & `config/djokhouse.php` (timezone stockage UTC, affichage `Africa/Douala`, locale `fr`/`en`, préfixes `RG-01`).
- [x] Configurer helper/formatter monétaire `XAF` (`App\Support\MoneyXaf` en entiers `BIGINT` + BCMath + test unité exemple CDC) et `App\Support\DoualaTime` *(convertisseur montant en lettres FR/EN à ajouter pour factures/devis/quittances)*.
- [ ] Mettre en place la gestion d'erreurs JSON centralisée et la corrélation de logs (`request_id`).

### 4.4 Socle Frontend (Next.js)
- [x] Initialiser Next.js (App Router) + TypeScript strict + Tailwind CSS + thème DjoKhouse (couleurs & typographie).
- [x] Installer et configurer `lucide-react`, `TanStack Query`, `TanStack Table`, `React Hook Form`, `Zod`, `Recharts`, `next-intl` (locales `fr` et `en`) + `clsx` / `tailwind-merge`.
- [x] Construire le layout principal responsive (`AppShell` : sidebar desktop, drawer mobile 375px+, topbar avec sélecteur langue FR/EN, profil/déconnexion — recherche rapide & notifications à ajouter en Phase 2).
- [x] Mettre en place le client HTTP API typé (`src/lib/api.ts`, credentials Sanctum SPA cookies, `ApiError`, `/health`).
- [ ] Créer des composants réutilisables clés : `DataTable` serveur (filtres, tri, pagination, export), `MoneyDisplay` / `MoneyInput` (FCFA entier), `DateDisplay` (`Africa/Douala`), `FileUploader` privé (progression + preview), `ConfirmArchiveModal` (motif obligatoire Soft Delete), `StatusBadge`.

### 4.5 CI/CD & qualité dès le jour 1
- [x] Configurer GitHub Actions :
  - [x] Job backend : Pint (lint), PHPStan/Larastan (optionnel tant que non installé), PHPUnit avec service PostgreSQL & Redis.
  - [x] Job frontend : ESLint, `tsc --noEmit`, `next build`.
- [ ] Installer outil de tests E2E (Playwright) prêt à recevoir les parcours critiques.
- [ ] Mettre en place l'environnement **Préproduction (Staging)** dès que possible pour démonstrations continues.

---

## 5. Phase 1 — MVP : Socle opérationnel (Semaines 1–10)

> **Jalon Phase 1 :** Mise en production interne **V1.0** utilisable au quotidien.

### 5.1 Authentification, 2FA, RBAC, Audit & Socle métier (Semaines 1–2)
**Backend**
- [x] Migrations `users` (langue `fr/en`, statut actif, `two_factor_secret` chiffré, `two_factor_recovery_codes` chiffrés, `two_factor_confirmed_at`, `last_login_at`, `locked_until`, soft delete), `roles`, `permissions` (Spatie v8.6).
- [x] Seeder des **7 rôles** internes (`dg_super_admin`, `admin_systeme`, `comptable`, `gestionnaire_immo`, `chef_projet`, `commercial`, `assistant_admin`) et de toutes les permissions atomiques conformes à la **Table 1** (p. 7).
- [x] Auth complète : login/logout, politique complexité mot de passe (`min 10`, maj/min/chiffre/symbole), *rate limiting* & verrouillage temporaire après 5 échecs (`423`). *(Reset mot de passe par e-mail à raccorder au SMTP en Phase 2.)*
- [x] **2FA TOTP** complet : génération secret + QR code SVG, vérification/activation, 8 codes de secours à usage unique (SHA-256), obligation forcée via middleware `EnsureTwoFactorVerified` pour `dg_super_admin`, `admin_systeme`, `comptable` (et optionnel activable pour tous).
- [x] **Journal d'audit immuable (append-only)** :
  - [x] Configurer `audit_logs` via Spatie Activitylog v4.12 (avant/après JSON, auteur, rôle, IP, user-agent, horodatage UTC, action via `tap()` — zéro `UPDATE`).
  - [x] Logger automatiquement : connexions, échecs, blocages, déconnexions, 2FA, créations/modifications/archivages/restaurations utilisateurs et rôles. *(Logs téléchargements pièces sensibles à brancher sur les modules métier.)*
  - [x] Bloquer strictement `UPDATE` et `DELETE` sur `audit_logs` (modèle Eloquent + trigger PostgreSQL `trg_audit_logs_immutable`).
- [x] **Soft Delete global (`RG-04`)** : trait `Archivable` imposant `archive_reason`, `archived_by`, `deleted_at`, interdiction de `forceDelete`, endpoint de restauration réservé à la DG.
- [x] **Service de numérotation séquentielle (`RG-01`)** : table `number_sequences` avec verrouillage pessimiste (`lockForUpdate`) (`DJK-BIEN-2026-0001`, etc.).
- [x] **Service stockage documentaire privé** : `PrivateStorage` (validation MIME réelle, taille max, UUID, URL signée temporaire S3/MinIO ou route signée locale). *(Compression auto images WebP/JPEG via `intervention/image` à brancher en Phase 1.3.)*
- [x] CRUD Utilisateurs, Rôles & Permissions + endpoint `/api/v1/audit-logs` en lecture seule avec filtres avancés.
- [x] Tests : 2FA obligatoire, verrouillage 5 échecs, `403` sur permissions refusées, immutabilité audit, archivage/restauration, unicité séquences (`15/15` tests, `74` assertions).

**Frontend**
- [x] Écrans : Connexion, Challenge 2FA, Enrollment 2FA obligatoire (QR SVG + clé + 8 codes secours), Dashboard authentifié. *(Mot de passe oublié & Profil utilisateur complet à ajouter avec SMTP.)*
- [x] Écrans Admin : Gestion utilisateurs (création, rôles, reset 2FA, archivage logique motif obligatoire, restauration), Rôles & Permissions (aperçu matrice), Consultation Audit Log (filtres + modal JSON).
- [x] Garde de navigation & masquage conditionnel UI selon permissions (`useAuth().hasPermission`).

### 5.2 Paramétrage DjoKhouse & Bilinguisme FR/EN (Semaine 2–3)
**Backend**
- [x] Table `settings` (typée / JSONB) : raison sociale, slogan, adresse, RCCM, NIU, téléphone, e-mail, représentant légal, logo HD, cachet/signature PNG transparent, coordonnées bancaires & Mobile Money.
- [x] Paramètres métier : seuils double validation, délais d'alertes/relances, durée préavis par défaut, formats de numérotation `RG-01`.
- [x] **Table dédiée `tax_rates` (Paramétrabilité fiscale — encadré p. 6)** : taux de TVA (défaut `19,25 %`), taux de précompte sur loyer (défaut `10 %`) et règles d'exigibilité **avec date d'effet (`effective_from` / `effective_to`)** et historique — jamais figés en dur, permettant d'appliquer toute évolution de la loi de finances camerounaise sans redéploiement.
- [x] API lecture/mise à jour paramètres + upload logo/cachet (accès écriture réservé DG / Admin Système, audit complet).
- [x] Fichiers de traduction backend `lang/fr` et `lang/en` (erreurs validation, statuts, libellés PDF, e-mails).

**Frontend**
- [x] Écran Paramètres généraux (onglets : Identité & visuels, Fiscalité & historique des taux par date d'effet, Règles métier, Workflows & seuils, Numérotation, Banques & MoMo). *(Test E-mail/SMTP à raccorder en Phase 2.)*
- [x] Sélecteur de langue FR/EN persistant (API + cookie), dictionnaires `messages/fr.json` et `messages/en.json` complétés au fil des modules.

### 5.3 Module Patrimoine & Biens Immobiliers (Semaines 3–4)
**Backend**
- [x] Migrations `properties` (`reference`, `parent_id` auto-référencé multi-niveaux Site/Immeuble → Bâtiment/Étage → Lot/Parcelle, `ownership_type` propre/mandat, `owner_id`, `property_type` terrain/maison/immeuble/appartement/local commercial/entrepôt/parking, `status` parmi les 8 statuts, ville, quartier, repère local, lat/lng GPS, superficie m², pièces/chambres/salles d'eau, étage, équipements JSON ENEO prépayé/postpayé, eau CAMWATER, forage, groupe électrogène, parking, sécurité, climatisation, meublé, valeurs de référence en `BIGINT` XAF, soft delete), `property_media` (catégorie : photo, plan, titre foncier, attestation, certificat urbanisme, diagnostic).
- [x] `PropertyPolicy` conforme à la matrice RBAC (DG complet, Gestion. Immo. L/C/M/A, Comptable L, Chef de Projet L*, Commercial/Assistant L/C).
- [x] Endpoints CRUD, arborescence hiérarchique (`/properties/{id}/tree`), changement statut historisé, upload/ordonnancement médias & documents privés, endpoint timeline consolidée (contrats, locataires, maintenance, travaux, finances).
- [x] Filtres avancés & recherche (type, statut, ville/quartier, propriétaire, propre/mandat, prix/loyer, superficie, disponibilité).
- [x] Tests RBAC + hiérarchie + filtres + archivage.

**Frontend**
- [x] Liste biens (vues Tableau, Cartes & Arborescence) avec filtres multi-critères et indicateurs rapides.
- [x] Vue arborescente (Immeuble/Lotissement → Lots/Parcelles) avec création d'enfant directe.
- [x] Formulaire création/édition complet *(coordonnées GPS lat/lng intégrées — carte interactive Leaflet/OSM optionnelle à ajouter)*.
- [x] Fiche détail bien : synthèse, sous-lots, galerie photos & documents privés, équipements, valeurs de référence, timeline d'historique.

### 5.4 Module Base de Données Clients / Tiers — CRM base (Semaines 4–5)
**Backend**
- [x] Migrations `clients` (référence `DJK-CLI`, `is_company`, multi-étiquettes JSON : locataire, propriétaire, acheteur, prospect, garant, fournisseur/prestataire, partenaire/notaire ; champs personne physique : civilité, nom, prénoms, naissance, nationalité, profession, employeur, revenus `BIGINT` ; champs personne morale : raison sociale, forme juridique, `RCCM`, `NIU`, siège, représentant légal ; spécialité/conditions paiement/note fournisseur), `client_contacts` (contacts multiples, fonction, téléphones, e-mails, **RIB / coordonnées Mobile Money**), `client_guarantors` (liens garant ↔ locataire), `client_documents` (CNI, passeport, justificatif domicile, fiches paie, statuts, attestation fiscale, RIB / Mobile Money, `expires_at`), `client_notes` (notes internes horodatées & journal appels/e-mails/RDV).
- [x] `ClientPolicy` conforme RBAC (Chef de Projet L* restreint aux tiers liés à ses projets).
- [x] Endpoints CRUD, gestion multi-étiquettes, upload pièces privées, suivi expirations, notes/échanges, export filtré CSV (soumis aux droits).
- [x] Tests (validation RCCM/NIU pour morale, RBAC, export, archivage).

**Frontend**
- [x] Liste tiers filtrable par catégorie/type (physique vs morale) + export CSV.
- [x] Formulaire adaptatif personne physique / personne morale / fournisseur.
- [x] Fiche tiers 360° : infos légales, contacts, garants, pièces justificatives (alerte visuelle expiration), notes & journal des échanges.

### 5.5 Module Gestion de Projets — socle (Semaines 5–6)
**Backend**
- [x] Migrations `projects` (référence `DJK-PRJ`, code, intitulé, type : promotion/lotissement/rénovation/mandat structuré/sur mesure, localisation, `project_manager_id`, dates prév./réelles, **7 statuts** stricts avec table `project_status_histories`, budget prévisionnel `BIGINT`, recettes prévues `BIGINT`, soft delete), `project_users` (assignation équipe), `project_clients`, `project_properties`, `project_budget_lines` (poste/catégorie), `project_milestones`, `project_tasks` (assigné, priorité, échéance, dépendance simple, % avancement), `project_reports` (rapports datés + photos chantier avant/pendant/après), `project_documents` (GED projet).
- [x] **Cloisonnement strict (`CA-01`)** : Policy imposant qu'un `chef_projet` ne puisse voir, lister ou modifier que les projets présents dans `project_users` (test API direct par ID → `403`).
- [x] Validation stricte des transitions de la machine à états des 7 statuts (**Figure 2**, p. 9).
- [x] Calcul automatique du réalisé budgétaire (entrées/sorties affectées au projet), écart et marge.
- [x] Endpoints CRUD projets, équipe, jalons, tâches (vue liste), budget, photos/rapports chantier, GED projet.
- [x] Tests cloisonnement chef de projet, transitions de statuts interdites, calcul budget.

**Frontend**
- [x] Liste projets filtrable par statut/type/chef de projet + compteurs par statut.
- [x] Formulaire création/édition projet + affectation équipe/clients/biens.
- [x] Fiche projet avec onglets : Résumé & statuts, Équipe & parties, Budget vs Réalisé, Jalons & Tâches (vue Liste MVP), Photos chantier & Rapports terrain, GED projet.

### 5.6 Module Contrats & Génération PDF brandée — MVP (Semaines 6–8)
**Backend**
- [x] Migrations `contract_templates` (type, nom, langue `fr/en`, corps structuré articles/clauses HTML, actif, version), `contracts` (référence `DJK-CTR`, template, langue document, type, bien/lot, client principal, propriétaire/mandant, garant, projet, dates début/fin, préavis, loyer/montant `BIGINT`, caution `BIGINT`, taux commission mandant, statut `draft` / `in_review` / `validated` / `active` / `expired` / `terminated`, métadonnées DGI d'enregistrement bail, chemin PDF officiel, chemin scan signé, soft delete).
- [x] Seeders de **modèles préchargés FR et EN** : bail habitation meublé, bail habitation non meublé, bail commercial/professionnel (clauses **OHADA / AUDCG**), location saisonnière, mandat de gestion locative, mandat de vente, promesse/compromis/vente, marché de travaux/prestation.
- [x] Service de rendu des **variables dynamiques** conformes à la **Table 2** du CDC (`{{contract.reference}}`, `{{company.name}}`, `{{company.rccm}}`, `{{client.full_name}}`, `{{client.id_num}}`, `{{property.address}}`, `{{property.title_no}}`, `{{lease.rent_amount_xaf}}`, `{{lease.deposit_amount}}`, `{{lease.start_date}}`, `{{lease.end_date}}`, `{{tax.vat_rate}}`, `{{tax.withholding}}`), échappées proprement contre XSS/injection HTML.
- [x] Service **génération PDF brandée** (`barryvdh/laravel-dompdf`) : logo DjoKhouse, en-tête officiel, pied légal (RCCM, NIU, adresse, contacts), filigrane `BROUILLON / DRAFT` si non validé, **cachet & signature numérisée apposés uniquement après validation DG (`CA-04`)**, espace signatures manuscrites.
- [x] `ContractPolicy` strict : **Comptable en lecture seule (`403` sur C/M/D/A — `CA-01`)**, Commercial/Assistant création brouillon uniquement.
- [x] Upload du **scan signé** + archivage sécurisé privé.
- [x] Tests : rendu PDF FR & EN, échappement XSS, absence cachet en brouillon, présence cachet si validé, blocage `403` Comptable.

**Frontend**
- [x] Liste contrats filtrable (type, statut, archivés) + badges.
- [x] Modale de création contrat (choix modèle FR/EN → liaison bien/client/mandant/garant/projet → montants/clauses → enregistrement brouillon → génération PDF filigrané).
- [x] Fiche contrat : aperçu HTML rendu, téléchargement PDF via URL signée, soumission/validation DG, upload scan signé, suivi enregistrement DGI.

### 5.7 Module Comptabilité de trésorerie simplifiée — MVP (Semaines 8–9)
**Backend**
- [x] Migrations `financial_accounts` (nom, type `cash`/`bank`/`mobile_money`, banque/opérateur, numéro masqué/IBAN, solde initial `BIGINT`, devise XAF, actif), `financial_categories` (arborescence `parent_id`, type `income`/`expense`, `requires_receipt`, `is_deposit`, actif), `transactions` (référence `DJK-ECR`, type `income`/`expense`/`transfer_out`/`transfer_in`, `transfer_group_id`, `account_id`, `category_id`, `scope` : `own` / `mandant`, `owner_id`, `project_id`, `property_id`, `client_id`, `contract_id`, `payment_method`, `payment_reference`, montant entier `BIGINT`, date opération, libellé, pièce justificative obligatoire selon catégorie `RG-07`, statut validation, soft delete).
- [x] Seeder **Annexe A** : comptes par défaut + catégories et sous-catégories de démarrage (entrées & sorties).
- [x] Calcul temps réel et fiable du solde par compte (`initial + entrées - sorties`) + contrôle d'intégrité.
- [x] Service **virement interne atomique (`RG-06`)** créant en `DB::transaction` les deux écritures liées (`transfer_out` + `transfer_in`), exclues des totaux CA et charges (`CA-05`).
- [x] Contrôle RBAC strict selon la **Table 1** (Gestion. Immo. saisie loyer uniquement en `pending`, Chef projet / Assistant demande dépense uniquement).
- [x] Endpoint export **Bilan par catégorie** (JSON + CSV).
- [x] Tests : exactitude soldes `BIGINT`, virement interne sans impact CA/charges, blocage justificatif manquant `RG-07`, RBAC.

**Frontend**
- [x] Gestion Comptes / Caisses (cartes soldes en temps réel par type : espèces, banques, Mobile Money).
- [x] Journal des écritures (filtres type, compte) + saisie Entrée / Sortie / Virement interne avec upload justificatif.
- [x] Onglet & Export Bilan par catégorie (CSV).

### 5.8 Dashboard essentiel & Mise en production V1.0 (Semaine 10)
**Backend**
- [x] Endpoints KPIs adaptés dynamiquement au rôle connecté (filtrés par période, projet, compte) : solde total & par compte (propre vs mandant), entrées vs sorties mensuel/annuel, répartition par catégories, taux d'occupation des biens, projets en cours vs terminés, contrats arrivant à échéance (30/60/90j).
- [x] Optimisations index SQL + mise en cache légère Redis sur référentiels/KPIs (`< 400 ms`).

**Frontend**
- [x] Tableau de bord par rôle avec graphiques Recharts (barres entrées/sorties, secteurs catégories, cartes KPIs, tableaux échéances proches) + filtres période/compte/projet.
- [x] Vérification responsive desktop (`1280px+`), tablette & mobile (`375px+`).
- [x] Vérification traduction intégrale FR/EN des écrans Phase 1.

**Lancement V1.0**
- [x] Seeding initial des données de démarrage DjoKhouse (paramètres légaux, utilisateurs, comptes & soldes initiaux, catégories).
- [ ] Recette interne MVP (UAT Phase 1) & correction anomalies.
- [ ] Déploiement **Production V1.0** + sauvegarde initiale testée + formation prise en main rapide.

---

## 6. Phase 2 — Automatisation locative, validation & fiscalité (Semaines 11–18)

> **Jalon Phase 2 :** Version **V2.0** — automatisation complète et gouvernance financière.

### 6.1 Séparation fonds propres / fonds mandants & CRG propriétaires (Semaines 11–12)
**Backend**
- [x] Compte de gestion virtuel (balance mandant) par propriétaire : agrégation des loyers encaissés (scope `mandant`), honoraires de gestion (taux % ou forfait paramétrable par mandat), dépenses/travaux imputés au propriétaire, retenues éventuelles et calcul exact :
  `Net à reverser = Loyers encaissés - Honoraires - Dépenses imputées - Retenues`.
- [x] Migration `owner_statements` (CRG — référence `DJK-CRG`, propriétaire, période mensuelle/trimestrielle, lignes détaillées JSON/table dédiée, totaux `BIGINT`, statut `draft`/`validated`/`paid`, PDF archivé).
- [x] Génération automatique des écritures liées lors de la validation du CRG (commission → recette fonds propres DjoKhouse ; reversement net → sortie flux mandant).
- [x] Template PDF **Compte Rendu de Gérance (CRG)** brandé DjoKhouse (FR/EN) avec détail par lot, impayés, dépenses déduites et justificatifs.
- [x] Tests d'exactitude comptable (`CA-05`).

**Frontend**
- [x] Vue « Fonds mandants & Balances propriétaires » (solde à reverser par bailleur).
- [x] Générateur & historique des CRG (aperçu calcul → soumission validation DG → PDF → enregistrement paiement reversement).

### 6.2 Loyers automatiques, paiements partiels, reçus, quittances, cautions & impayés (Semaines 12–14)
**Backend**
- [ ] Migration `payment_schedules` (échéances mensuelles/trimestrielles/annuelles liées aux baux actifs, montant dû HT/TVA/précompte/TTC `BIGINT`, montant payé, reste à payer, date échéance, pénalités calculées, statut `pending`/`partial`/`paid`/`overdue`/`cancelled`).
- [ ] Job planifié (Laravel Scheduler quotidien) de génération automatique des échéances à partir des baux actifs (idempotent — zéro doublon).
- [ ] Enregistrement des **paiements manuels** (complets ou **partiels**), liaison avec `transactions` :
  - [ ] Paiement partiel → émission automatique d'un **Reçu de paiement** (`DJK-REC`).
  - [ ] Échéance soldée à 100 % → émission automatique d'une **Quittance de loyer** numérotée (`DJK-QUIT`).
- [ ] Avis d'échéance PDF générable avant date limite.
- [ ] Migration `deposits` (cautions / dépôts de garantie) : encaissement distinct (exclu des revenus), retenues justifiées en fin de bail (dégradations, impayés), restitution et solde restant.
- [ ] Gestion des **pénalités de retard** (paramétrables après délai de grâce) + requête **balance âgée des impayés** (`0–30j`, `31–60j`, `61–90j`, `+90j`) + envoi d'avis de relance par e-mail.
- [ ] Tests : non-duplication génération échéances, paiement partiel → reçu puis solde → quittance, calcul pénalités, retenues sur caution.

**Frontend**
- [ ] Écran Échéances & Encaissements (filtres statut/locataire/bien/période, bouton « Encaisser » complet/partiel, téléchargement reçu/quittance/avis).
- [ ] Tableau Impayés par ancienneté (`0–30j`, `31–60j`, `61–90j`, `+90j`) + action relance e-mail.
- [ ] Onglet / Écran Cautions (dépôts, retenues, remboursements).

### 6.3 Éditeur complet de modèles dynamiques, versioning & avenants (Semaines 14–15)
**Backend**
- [ ] Migration `contract_versions` (snapshot immuable de chaque version d'un contrat : contenu HTML/JSON, variables figées, PDF archivé, auteur, date, motif).
- [ ] CRUD complet des modèles dynamiques (`contract_templates`) : duplication, activation/désactivation, versioning, clauses **obligatoires** vs **optionnelles**, versions FR et EN liées.
- [ ] Gestion des **avenants**, **renouvellements** (avec calcul assisté de révision annuelle de loyer) et **résiliations/préavis/congés**.
- [ ] Verrouillage strict `RG-05` : blocage de toute modification directe d'un contrat validé (obligation de créer un avenant / nouvelle version).
- [ ] Recherche plein texte PostgreSQL (`tsvector`) sur les contrats et archives.
- [ ] Tests immutabilité contrat validé & conservation intégrale des versions.

**Frontend**
- [ ] Éditeur web de modèles (éditeur texte riche structuré par articles/clauses : TipTap/ProseMirror, palette de variables dynamiques cliquables, case obligatoire/optionnelle, onglets FR/EN, prévisualisation PDF).
- [ ] Gestion des avenants, renouvellements et historique comparatif des versions d'un contrat.

### 6.4 Workflows génériques de double validation (Semaine 15)
**Backend**
- [ ] Migration `approval_requests` (relation polymorphique `approvable`, niveau 1 / niveau 2, valideur assigné, statut `pending`/`approved`/`rejected`, motif obligatoire si rejet, dates, historique).
- [ ] Service générique branché sur :
  - [ ] Dépenses / sorties de caisse `> seuil` paramétré (ex. 250 000 FCFA).
  - [ ] Contrats / avenants / résiliations (`Brouillon → Relecture → Validé DG`).
  - [ ] Reversements propriétaires (CRG).
  - [ ] Clôtures de projet & clôtures comptables.
- [ ] Blocage de l'action finale (décaissement / PDF officiel avec cachet / virement CRG / verrouillage) tant que la validation requise n'est pas approuvée.
- [ ] Tests de chaque circuit (approbation, rejet avec motif → retour brouillon, contournement API interdit).

**Frontend**
- [ ] Centre « Mes validations en attente » (compteur badge dans la topbar, filtres par type, approbation/rejet rapide adapté mobile pour la DG).
- [ ] Timeline de validation visible sur chaque dépense, contrat, CRG et clôture.

### 6.5 États des lieux (EDL) d'entrée & de sortie (Semaines 15–16)
**Backend**
- [ ] Migrations `inspections` (type `entry`/`exit`, lien contrat & bien, `paired_inspection_id` pour comparatif sortie vs entrée, relevés compteurs eau CAMWATER / électricité ENEO, clés remises, observations générales, statut, PDF archivé), `inspection_items` (pièce, élément, état, quantité inventaire meublé, commentaire, photos horodatées compressées).
- [ ] Génération PDF brandée EDL (entrée, sortie et **comparatif entrée/sortie**).
- [ ] Lien direct possible vers une retenue sur caution ou un ticket de maintenance.

**Frontend**
- [ ] Interface **mobile-first** de saisie EDL pièce par pièce (prise/upload photo directe terrain, sélecteur d'état rapide, compteurs, inventaire meublé).
- [ ] Vue comparative côte à côte Entrée vs Sortie + génération PDF.

### 6.6 Fiscalité camerounaise, devis/factures & clôtures comptables (Semaines 16–17)
**Backend**
- [ ] Support **TVA paramétrable (`19,25 %`)** et **précompte loyer (`10 %` sur HT)** résolus dynamiquement depuis `tax_rates` selon la **date d'effet** de l'opération/facture (jamais figés dans le code) : stockage séparé `amount_ht`, `vat_rate`, `vat_amount`, `withholding_rate`, `withholding_amount`, `amount_ttc`, `net_payable` en `BIGINT` (`CA-06`).
- [ ] Suivi des attestations de précompte reçues (pièce jointe) et du suivi d'enregistrement fiscal des baux auprès de la DGI (date, référence, coût).
- [ ] Génération PDF **Factures** (`DJK-FAC`) et **Devis** (`DJK-DEV`) avec HT, TVA, précompte, Net à payer et **montant en lettres (FR/EN)**.
- [ ] Migration `fiscal_periods` (exercices fiscaux, périodes mensuelles et annuelles, statut `open`/`closed`, `closed_by`, `closed_at`).
- [ ] Verrouillage strict `RG-05` : toute création, modification ou archivage d'écriture sur période clôturée est rejetée côté API (`422`/`403`) — réouverture exceptionnelle réservée au Super-Admin avec motif obligatoire consigné dans `audit_logs`.
- [ ] Tests unitaires sur l'exemple de référence du CDC (`500 000 HT → +96 250 TVA → 596 250 TTC → -50 000 précompte → 546 250 net`) et sur le blocage en mois clôturé (`CA-06`).

**Frontend**
- [ ] Formulaire de facturation/devis et saisie fiscale avec calcul temps réel HT/TVA/Précompte/Net.
- [ ] Écran Exercices & Clôtures mensuelles/annuelles (contrôle pré-clôture, verrouillage, procédure réouverture exceptionnelle Super-Admin avec motif).

### 6.7 Notifications in-app, e-mails & alertes automatiques (Semaine 17)
**Backend**
- [ ] Tables `notifications` (in-app) + jobs asynchrones SMTP (Redis Queues) bilingues selon la langue de chaque destinataire.
- [ ] Implémenter les **9 déclencheurs de la Table 3** (p. 14 — Laravel Scheduler quotidien + Events immédiats) :
  - [ ] Échéance loyer / impayé (`J-5, J, J+5, J+15`) → Gestionnaire Immo., Comptable.
  - [ ] Fin de bail / préavis / renouvellement (`J-90, J-60, J-30, J-7`) → Gestionnaire Immo., DG.
  - [ ] Révision annuelle de loyer (`J-30`) → Gestionnaire Immo.
  - [ ] Demande de validation (immédiat) → Valideur désigné (Niv. 1 / DG).
  - [ ] Décision de validation (immédiat) → Demandeur.
  - [ ] Tâche projet en retard (échéance dépassée) → Chef de projet concerné.
  - [ ] Dépassement budgétaire projet (`80 %` et `100 %`) → Chef de projet, Comptable, DG.
  - [ ] Ticket maintenance urgent (immédiat — câblage Phase 3) → Gestionnaire Immo., DG.
  - [ ] Pièce justificative expirée CNI/assurance (`J-30`) → Gestionnaire / Commercial.
- [ ] Mécanisme d'idempotence (éviter de renvoyer la même alerte deux fois le même jour).
- [ ] Tests d'envoi (Mail facade fake) et de ciblage RBAC des destinataires.

**Frontend**
- [ ] Centre de notifications in-app (cloche + compteur non-lus, marquer lu / tout lire, lien direct vers la ressource).
- [ ] Préférences de notifications utilisateur (si applicable sans couper les alertes critiques).

### 6.8 Rapports complets & Mise en production V2.0 (Semaine 18)
- [ ] Rapport 1 : **Bilan par catégorie** (PDF/XLSX/CSV) avec ventilation fonds propres / mandants.
- [ ] Rapport 2 : **Rapport exécutif de projet** (PDF/XLSX : avancement, jalons, photos sélectionnées, budget vs réalisé, marge, contrats, échéanciers).
- [ ] Rapport 3 : **Relevé client** (PDF/XLSX : contrats, échéances, paiements, solde dû, cautions).
- [ ] Rapport 4 : **CRG propriétaire mensuel/trimestriel** (PDF/XLSX).
- [ ] KPI impayés ajouté au tableau de bord (total échu, nb locataires, ancienneté).
- [ ] Recette UAT Phase 2 (`CA-04`, `CA-05`, `CA-06`, `CA-07`) + déploiement **Production V2.0** + formation Comptable & Gestionnaire Immo.

---

## 7. Phase 3 — CRM commercial, projets avancés & SAV (Semaines 19–24)

> **Jalon Phase 3 :** Version **V3.0** — couverture à 100 % des 5 activités métier.

### 7.1 Pipeline CRM Prospects & calendrier de visites (Semaines 19–20)
**Backend**
- [ ] Migrations `leads` (opportunités liées à un prospect/client et un ou plusieurs biens, agent commercial assigné, valeur estimée `BIGINT`, 7 étapes : `new`, `qualified`, `visit_scheduled`, `visit_done`, `negotiation`, `converted`, `lost` + `lost_reason`, lien vers contrat créé lors de la conversion) et `property_visits` (prospect, bien, agent, date/heure, statut, compte rendu post-visite).
- [ ] Endpoints CRUD, drag-and-drop changement d'étape Kanban, action « Convertir en brouillon de contrat », calendrier visites & détection conflits d'horaire.
- [ ] Tests RBAC (Commercial) + transition conversion.

**Frontend**
- [ ] Vue **Kanban** + vue **Liste** du pipeline commercial (glisser-déposer `@dnd-kit`).
- [ ] Calendrier des visites (vue mois/semaine/jour) + formulaire compte rendu post-visite responsive.
- [ ] Widgets CRM sur le dashboard Commercial & DG.

### 7.2 Vues projets avancées (Kanban, Gantt) & rapports terrain (Semaines 20–21)
**Backend**
- [ ] Enrichissement `project_tasks` : gestion des dépendances simples (`depends_on_task_id` sans cycle), ordre Kanban, calcul du **% global d'avancement** (mode manuel validé ou pondéré automatiquement par tâches).
- [ ] Structuration avancée des rapports terrain (météo/effectif/avancement/blocages/photos géolocalisées) + export PDF rapport chantier.
- [ ] Alertes dépassement budget (`80 %` et `100 %`) raccordées au module Notifications.
- [ ] Validation finale du calcul de rentabilité par projet sur le dashboard (`budget prév. / recettes encaissées / dépenses réelles / marge %`).

**Frontend**
- [ ] Vue **Kanban** des tâches projet (colonnes statuts, filtres assigné/priorité/jalon).
- [ ] Vue **diagramme de Gantt** interactif (jalons, tâches, dépendances, barre d'avancement, surbrillance retards).
- [ ] Vue mobile terrain simplifiée pour saisie rapide avancement + photos chantier.

### 7.3 Appels de fonds / Paiements par tranches (Semaine 22)
**Backend**
- [ ] Extension de `payment_schedules` (ou table liée `project_payment_plans`) pour ventes sur plan (VEFA), lotissements et projets clients : définition d'un échéancier par pourcentages (ex. 20 % réservation, 30 % fondations, 25 % gros œuvre, 25 % livraison), liaison à un `project_milestone_id`.
- [ ] Déclenchement automatique de la génération des appels de fonds / factures lorsque le jalon est marqué atteint (après validation si configuré).
- [ ] Suivi temps réel du payé / restant par acquéreur et consolidé projet.

**Frontend**
- [ ] Configuration des plans de paiement par tranches sur un projet/lot/vente.
- [ ] Tableau de suivi des appels de fonds par acquéreur + génération PDF appel de fonds / facture / reçu.

### 7.4 Module Maintenance, Incidents & SAV complet (Semaines 22–23)
**Backend**
- [ ] Migrations `maintenance_tickets` (référence `DJK-TKT`, bien/lot, projet, bail, catégorie : plomberie/électricité/serrurerie/toiture/climatisation/espace commun/autre, priorité : basse/normale/haute/urgente, prestataire assigné, devis/factures joints, imputation financière : `owner`/`tenant`/`djokhouse`, photos avant/après, note clôture, date effective d'intervention) et historique des 7 statuts (`open` → `diagnostic` → `validated` → `in_progress` → `resolved` → `closed` / `cancelled`).
- [ ] Création directe de la **dépense associée** dans le module financier (respectant double validation si `> seuil` et imputation sur balance mandant si `charge propriétaire`).
- [ ] Alerte immédiate (in-app + e-mail) pour tout ticket de priorité **Urgente**.
- [ ] Prise en charge des tickets sur parties communes (activité **Syndic de copropriété**) et répartition simple des charges communes par immeuble/lot si activée.

**Frontend**
- [ ] Liste & fiche ticket maintenance (filtres statut/priorité/catégorie/bien/prestataire, upload devis/factures et photos avant/après, bouton « Créer la dépense »).
- [ ] Interface mobile rapide création ticket + prise de photo.

### 7.5 Optimisation mobile, audit performance & Mise en production V3.0 (Semaine 24)
- [ ] Optimisation mobile terrain (vérification `375px+` sans scroll horizontal — `CA-08`), sobriété réseau 3G/4G (taille bundles JS, compression images, cache API/statique).
- [ ] Tests de charge (API courante `< 400 ms`, PDF `< 5 s`, pages `< 2 s`).
- [ ] Audit sécurité final (OWASP Top 10, dépendances `composer audit` & `npm audit`, headers HTTP CSP/HSTS/X-Frame-Options).
- [ ] Recette UAT Phase 3 & déploiement **Production V3.0**.

---

## 8. Transverse — Tests, sécurité, sauvegardes, UAT & déploiement

### 8.1 Critères d'acceptation mesurables (Matrice de recette)
- [ ] **CA-01 — RBAC & cloisonnement :** *Comptable* reçoit `403` sur modification contrat ; *Chef de projet* ne voit que ses projets assignés (même via URL/ID direct).
- [ ] **CA-02 — Sécurité & 2FA :** connexion impossible pour DG/Comptable/Admin Système sans 2FA TOTP ; aucun fichier privé accessible sans auth valide + URL signée.
- [ ] **CA-03 — Audit & Soft Delete :** toute création/modification/archivage apparaît dans `audit_logs` (auteur, date, avant/après) ; zéro suppression physique en base.
- [ ] **CA-04 — Contrats PDF :** rendu FR/EN fidèle (logo, en-tête, pied de page, variables dynamiques) ; cachet/signature présents **uniquement** après validation.
- [ ] **CA-05 — Trésorerie & mandants :** virement interne ne modifie ni total entrées ni total sorties ; CRG sépare exactement fonds propres, commission et net à reverser.
- [ ] **CA-06 — Fiscalité & clôture :** calcul exact TVA (`19,25 %`) et précompte (`10 %`) en FCFA entier ; ajout/édition impossible dans un mois clôturé.
- [ ] **CA-07 — Bilinguisme :** bascule FR ↔ EN traduit **100 %** des menus, formulaires, notifications et libellés de rapport sans erreur d'affichage.
- [ ] **CA-08 — Performance & Mobile :** pages principales affichées en `< 2 s` ; toutes les fonctionnalités critiques utilisables sans scroll horizontal sur `375px+`.

### 8.2 Tests automatisés & manuels
- [ ] **Unitaires & Intégration (Pest/PHPUnit)** : soldes, virements internes, TVA/précompte, net mandant/CRG, pénalités, clôtures, RBAC, 2FA, audit trail, séquences `RG-01`.
- [ ] **E2E (Playwright)** : scénario bout en bout complet (`Bien → Client → Contrat PDF → Validation DG → Échéance → Paiement partiel (reçu) → Solde (quittance) → CRG`).
- [ ] **Ergonomie & i18n** : vérifications Desktop / Tablette / Smartphone en FR et en EN.
- [ ] **Sécurité** : contrôle accès API (IDOR), MIME/upload malveillant, XSS/CSRF/SQLi, immutabilité `audit_logs`.

### 8.3 Sauvegardes (règle 3-2-1) & Exploitation
- [ ] Configurer HTTPS/TLS 1.3 forcé (Nginx + Let's Encrypt) + pare-feu serveur + fail2ban.
- [ ] Mettre en place la **sauvegarde quotidienne automatique chiffrée** : dump PostgreSQL (`pg_dump`) + sync stockage documentaire S3/MinIO vers bucket distant chiffré.
- [ ] Politique de rétention : **30 jours** quotidiens, **12 mois** mensuels, **5 ans** annuels.
- [ ] Cibles : **RPO ≤ 24 h** (optionnellement `≤ 1 h` via WAL archiving), **RTO ≤ 4 h**.
- [ ] Monitoring & alerting disponibilité (objectif **99,5 %** heures ouvrées) : uptime check, espace disque, échecs jobs Redis (`failed_jobs`), logs d'erreurs.
- [ ] Planifier un **test de restauration trimestriel** documenté sur environnement de préproduction.

### 8.4 Documentation, formation & garantie
- [ ] Guide utilisateur illustré **FR / EN** (par rôle).
- [ ] Documentation technique d'exploitation (architecture, runbook déploiement, rollback, restauration sauvegardes, rotation secrets).
- [ ] Sessions de formation par rôle : DG, Comptable, Gestionnaire Immo., Chefs de projet, Commercial, Assistant Admin.
- [ ] Suivi période de garantie **3 mois** post-MEP (correction anomalies bloquantes) puis contrat de maintenance optionnel.

---

## 9. Phase 4 — Évolutions futures (optionnelles)

*(Hors périmètre initial — à étudier et chiffrer après retour terrain V3.0)*
- [ ] Portails externes (locataires, propriétaires, acheteurs, prestataires).
- [ ] Intégration API Mobile Money (MTN MoMo, Orange Money) et passerelles bancaires.
- [ ] Signature électronique certifiée à valeur probante.
- [ ] Application mobile native (iOS / Android) ou PWA hors-ligne avancée.
- [ ] Extension vers comptabilité générale en partie double normée **SYSCOHADA**.
- [ ] Messagerie instantanée interne (chat) & notifications SMS / WhatsApp.
- [ ] Import automatisé de données historiques (Excel/anciens logiciels).

---

## 10. Annexes opérationnelles (arborescence, numérotation, variables PDF)

### 10.1 Arborescence de dépôt recommandée
```text
DjoKhouse/
├── backend/                  # API REST Laravel 11/12 (PHP 8.3+)
│   ├── app/
│   │   ├── Domains/          # Organisation modulaire (ou Models/Services/Policies standards)
│   │   │   ├── Auth/
│   │   │   ├── Settings/
│   │   │   ├── Properties/
│   │   │   ├── Clients/
│   │   │   ├── Projects/
│   │   │   ├── Contracts/
│   │   │   ├── Finance/
│   │   │   ├── Maintenance/
│   │   │   └── Notifications/
│   │   └── Support/          # Money XAF, Sequences RG-01, SoftDelete RG-04, Storage signé
│   ├── database/
│   │   ├── migrations/
│   │   └── seeders/          # Rôles/permissions, Annexe A catégories, modèles contrats FR/EN
│   ├── lang/{fr,en}/
│   ├── resources/views/pdf/  # Templates Blade PDF brandés (contrats, quittances, reçus, factures, CRG, EDL)
│   └── tests/{Unit,Feature}/
├── frontend/                 # Web Next.js (App Router, React, TS, Tailwind)
│   ├── src/
│   │   ├── app/[locale]/     # Routes FR / EN (auth, dashboard, properties, clients, projects, contracts, finance, maintenance, admin)
│   │   ├── components/       # UI shadcn + DataTable, MoneyInput, FileUploader, StatusBadge...
│   │   ├── features/         # Hooks TanStack Query, schémas Zod, types par module
│   │   └── lib/              # Client API, formatters XAF & Africa/Douala, permissions helper
│   └── messages/{fr,en}.json
├── docker/                   # Dockerfiles, config Nginx, init PostgreSQL, scripts backup
├── docs/                     # CDC source, ERD, ADR, OpenAPI, runbook exploitation, guides FR/EN
└── TODO.md                   # Ce plan de suivi
```

### 10.2 Table de référence des préfixes de numérotation (`RG-01`)
| Entité | Format par défaut | Remarque |
| :--- | :--- | :--- |
| Bien / Lot | `DJK-BIEN-YYYY-0001` | CDC |
| Client / Tiers | `DJK-CLI-YYYY-0001` | CDC |
| Projet | `DJK-PRJ-YYYY-0001` | CDC |
| Contrat | `DJK-CTR-YYYY-0001` | CDC |
| Quittance de loyer | `DJK-QUIT-YYYY-0001` | CDC |
| Reçu de paiement | `DJK-REC-YYYY-0001` | CDC |
| Facture | `DJK-FAC-YYYY-0001` | CDC |
| Écriture financière | `DJK-ECR-YYYY-0001` | CDC |
| CRG propriétaire | `DJK-CRG-YYYY-0001` | CDC |
| Ticket maintenance | `DJK-TKT-YYYY-0001` | CDC |
| Devis *(proposé)* | `DJK-DEV-YYYY-0001` | À valider |
| Avenant *(proposé)* | `DJK-AVN-YYYY-0001` | À valider |
| État des lieux *(proposé)* | `DJK-EDL-YYYY-0001` | À valider |
| Appel de fonds *(proposé)* | `DJK-ADF-YYYY-0001` | À valider |

### 10.3 Variables dynamiques de contrats (Table 2 & extensions)

**Variables officielles définies dans la Table 2 du CDC (p. 11) :**
| Variable | Donnée injectée automatiquement | Source |
| :--- | :--- | :--- |
| `{{contract.reference}}` | Numéro unique séquentiel du contrat | Module Contrats |
| `{{company.name}}`, `{{company.rccm}}` | Raison sociale, RCCM, NIU, siège, représentant | Paramètres DjoKhouse |
| `{{client.full_name}}`, `{{client.id_num}}` | Nom/raison sociale, CNI/passeport ou RCCM/NIU | Base Tiers (CRM) |
| `{{property.address}}`, `{{property.title_no}}` | Désignation, adresse, superficie, n° titre foncier | Module Patrimoine |
| `{{lease.rent_amount_xaf}}` | Loyer en chiffres et en toutes lettres (FCFA) | Fiche Contrat |
| `{{lease.deposit_amount}}` | Montant de la caution / dépôt de garantie | Fiche Contrat |
| `{{lease.start_date}}`, `{{lease.end_date}}` | Dates de prise d'effet, durée, fin et préavis | Fiche Contrat |
| `{{tax.vat_rate}}`, `{{tax.withholding}}` | Taux TVA (ex. 19,25 %) et précompte (ex. 10 %) | Paramètres Fiscaux (`tax_rates`) |

**Extensions complémentaires recommandées (à exposer dans la palette de l'éditeur) :**
- **Société :** `{{company.slogan}}`, `{{company.address}}`, `{{company.niu}}`, `{{company.phone}}`, `{{company.email}}`, `{{company.representative_name}}`, `{{company.representative_title}}`
- **Bien / Lot :** `{{property.reference}}`, `{{property.title}}`, `{{property.type}}`, `{{property.city}}`, `{{property.quarter}}`, `{{property.area_sqm}}`, `{{property.rooms}}`, `{{property.parent_name}}`
- **Client / Tiers :** `{{client.reference}}`, `{{client.company_name}}`, `{{client.rccm}}`, `{{client.niu}}`, `{{client.id_type}}`, `{{client.address}}`, `{{client.phone}}`, `{{client.email}}`, `{{client.representative}}`
- **Propriétaire / Mandant :** `{{owner.full_name}}`, `{{owner.address}}`, `{{owner.id_num}}`, `{{owner.rccm}}`, `{{owner.niu}}`, `{{owner.phone}}`, `{{owner.email}}`
- **Garant :** `{{guarantor.full_name}}`, `{{guarantor.id_num}}`, `{{guarantor.address}}`, `{{guarantor.phone}}`
- **Projet :** `{{project.reference}}`, `{{project.name}}`, `{{project.location}}`, `{{project.start_date}}`, `{{project.end_date}}`
- **Contrat & Finances :** `{{lease.duration}}`, `{{lease.notice_period}}`, `{{lease.charges_amount}}`, `{{lease.payment_day}}`, `{{contract.sale_price}}`, `{{contract.commission_rate}}`, `{{contract.signature_date}}`, `{{contract.signature_city}}`

---

## 11. Évolutions & Extensions Métier (Demandes complémentaires)

> Ajouts intégrés à la feuille de route pour couvrir l’animation commerciale terrain, la prospection, la cartographie foncière, le reporting, la gestion des présences, la facturation avancée (modèle PEKEGNO) et les bonnes pratiques des sociétés foncières.

### 11.1 Événements, Commerciaux & Zones de déploiement
**Backend**
- [x] Migrations `commercial_zones` (nom, ville, quartier(s), polygone/coordonnées GPS optionnelles, description, actif), `commercial_zone_assignments` (liaison commercial ↔ zone, période, objectif mensuel de prospects/ventes).
- [x] Migrations `events` (référence `DJK-EVT-YYYY-0001`, titre, description, type : salon / journée portes ouvertes / descente terrain / webinaire / visite groupée, statut : **`upcoming`** (à venir) / **`in_progress`** (en cours) / **`completed`** (terminé) / **`cancelled`** (annulé), date/heure début & fin, lieu + adresse/repère + lat/lng GPS, zone rattachée, budget prévu/réel `BIGINT` XAF, objectifs & bilan) et `event_team_members` (équipe constituée : utilisateur, rôle sur l'événement, présence).
- [x] Suivi des performances par commercial et par zone (nb prospects collectés, visites réalisées, conversions, commissions).
- [x] API CRUD + filtres par statut (`à venir`, `en cours`, `terminé`), période, zone, commercial ; gestion de l'équipe affectée.

**Frontend**
- [x] Menu **Événements & Commerciaux** (onglets : Événements à venir / en cours / terminés, Commerciaux & performances, Zones de déploiement).
- [x] Formulaire création/édition événement avec sélection du lieu (coordonnées GPS) et composition de l'équipe terrain.
- [x] Affectation visuelle des commerciaux aux zones de déploiement + tableau de suivi des résultats par zone.

### 11.2 Menu Prospects dédié & Conversion en Client
**Backend**
- [x] Endpoint / vue dédiée **Prospects** (`clients` étiquetés `prospect` ou table dédiée `leads` liée) avec pipeline commercial (nouveau, contacté, qualifié, visite planifiée, négociation, **converti**, perdu + motif), origine (événement, zone, réseau social, recommandation), commercial assigné, bien(s) d'intérêt et budget estimé `BIGINT` XAF.
- [x] Action métier **« Convertir en client »** (automatique ou en 1 clic lors de la validation d'une vente ou d'un bail) : bascule vers `tenant` / `buyer`, conservation de tout l'historique d'échanges/notes/visites/événements d'origine, liaison au contrat créé.
- [x] Tests RBAC (chaque commercial voit ses prospects / sa zone ; DG & Responsable Commercial voient tout).

**Frontend**
- [x] Entrée dédiée **Prospects** dans le menu principal (en plus de **Clients / Tiers**).
- [x] Vues **Liste** et **Kanban** filtrables par commercial, zone, événement d'origine, statut et bien d'intérêt.
- [x] Bouton **« Convertir en client »** (vente ou location) ouvrant directement le brouillon de contrat pré-rempli.

### 11.3 Cartographie Google Maps (Terrains, Biens & Services)
**Backend**
- [x] Extension géospatiale des données : vérification/complétion `latitude`, `longitude` (et polygone GeoJSON optionnel pour délimiter les parcelles/lotissements) sur `properties`, ainsi que `service_locations` (siège social, agences, points de vente, bureaux commerciaux, zones de déploiement).
- [x] Endpoint léger `GET /api/v1/map/markers` retournant en une requête les marqueurs filtrés (type : terrain, maison, immeuble, appartement, local commercial, entrepôt, bureau/service DjoKhouse ; statut ; ville/quartier ; propre/mandat ; disponibilité).

**Frontend**
- [x] Menu **Cartographie** intégré avec **Google Maps** (`@react-google-maps/api` ou Google Maps JavaScript API, clé `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`).
- [x] Marqueurs différenciés par couleur/icône (terrains disponibles, réservés, vendus, loués, en chantier, agences/services de l'entreprise) + affichage des limites de parcelles (polygones) quand disponibles.
- [x] Filtres dynamiques (type, statut, ville, service), recherche par quartier/titre foncier, info-bulle au clic avec photo, superficie, prix/loyer et lien direct vers la fiche détail / itinéraire Google Maps.

### 11.4 Menu Rapports (Dépôt, Suivi & Exports)
**Backend**
- [x] Migration `reports` (référence `DJK-RPT-YYYY-0001`, titre, catégorie : terrain / commercial / événement / chantier / financier / foncier / hebdomadaire / mensuel / autre, auteur, période couverte, description/synthèse, lien optionnel vers un projet / bien / événement / zone, statut : brouillon / soumis / validé / archivé, fichier privé joint PDF/DOCX/XLSX/images, soft delete `RG-04`).
- [x] API CRUD + upload/téléchargement via URL signée privée, filtres par catégorie/auteur/période/statut, validation DG + commentaires de relecture.
- [x] Génération de rapports automatiques exportables (PDF/CSV/XLSX) en complément des rapports déposés manuellement.

**Frontend**
- [x] Entrée dédiée **Rapports** dans le menu principal.
- [x] Deux onglets clairs : **Rapports déposés** (formulaire dépôt rapide mobile/desktop, filtres, aperçu/téléchargement, validation DG) et **Rapports automatiques** (bilan financier, commercial, occupation, foncier).

### 11.5 Gestion des Utilisateurs & Contrôle d'Accès (Renforcement)
- [x] Rappel/consolidation de l'existant (`Paramètres → Utilisateurs` et `Rôles & permissions`, déjà livré en Phase 1.1–1.3) : ajouter les permissions granulaires pour les nouveaux modules (`events.*`, `zones.*`, `prospects.*`, `map.view`, `reports.*`, `attendance.*`, `invoices.*`, `quotes.*`, `land_registry.*`).
- [x] Permettre une gestion fine **par utilisateur** (surcharges optionnelles de permissions, rattachement à une zone commerciale / agence / projet) en plus du rôle principal.
- [x] Journaliser chaque changement de rôle, de permission ou de zone dans `audit_logs`.

### 11.6 Menu Pointage quotidien du personnel (Arrivée / Départ)
**Backend**
- [x] Migration `attendance_records` (utilisateur, date `work_date`, heure d'arrivée `check_in_at`, heure de départ `check_out_at`, durée travaillée calculée en minutes, statut : présent / retard / absent / congé / mission terrain / télétravail, lieu/mode : bureau ou terrain avec GPS optionnel + IP, note/justification, validé par RH/DG, `updated_by` pour correction auditée).
- [x] Endpoints : `POST /attendance/check-in`, `POST /attendance/check-out`, `GET /attendance/me` (historique personnel), `GET /attendance` (vue RH/DG filtrable par employé/date/statut/mois), correction manuelle auditée réservée DG/Admin, export CSV/PDF mensuel des feuilles de présence.
- [x] Règle anti-doublon (1 pointage principal par jour et par employé, sauf sessions multiples si activé en paramètre) + horaires de référence configurables dans `settings` (ex. 08:00–17:00, tolérance retard).

**Frontend**
- [x] Entrée dédiée **Pointage** dans le menu principal + widget rapide **« Pointer mon arrivée / départ »** accessible depuis le tableau de bord.
- [x] Vue **Mon pointage** (compteur temps écoulé en direct, calendrier/historique mensuel) et vue **Suivi équipe** (pour DG/RH : tableau du jour, retards, absences, cumul d'heures mensuel, export feuille de présence).

### 11.7 Factures & Devis (modèle inspiré de PEKEGNO)
**Backend**
- [x] Migrations `quotes` (Devis — `DJK-DEV-YYYY-0001`), `invoices` (Factures — `DJK-FAC-YYYY-0001`), `invoice_items` (lignes : bien/service, libellé, description, période début/fin optionnelle, prix unitaire `BIGINT`, quantité, total ligne `BIGINT`), `invoice_payments` (règlements complets/partiels, avance déclarée, moyen de paiement / caisse, référence Mobile Money, date de réception `received_at`, numéro de reçu imprimable `DJK-REC`), `invoice_payment_proofs` (justificatifs privés stockés sur `invoice_payments`).
- [x] Reprendre exactement le workflow éprouvé de **PEKEGNO** :
  - Statuts facture : `unpaid` (impayée) / `partial` (partielle) / `paid` (payée) / `cancelled` (annulée).
  - Workflow de validation : `pending` (en attente) / `validated` (validée) / `rejected` (rejetée avec `rejection_reason` obligatoire, `validated_by`, `validated_at`).
  - Origine (`source`) : `in_person` (bureau) / `commercial_online` (commercial terrain) / `client_self` ; rattachement commercial + calcul commission.
  - Calculs entiers `BIGINT` XAF : sous-total HT, remise (`discount`), **TVA paramétrable (`19,25 %`)** et **précompte (`10 %`)** résolus par date d'effet (`tax_rates`), Total TTC, Net à payer, reste dû (`balance_due`).
  - Verrouillage anti-doublon & verrouillage de date en période clôturée (`RG-05`). *(Contrôle période fiscale à brancher en § 6.6.)*
- [x] Conversion **Devis → Facture** en 1 clic avec conservation des lignes et du client/prospect.
- [x] Rendu **PDF imprimable brandé DjoKhouse (FR/EN)** façon `InvoicePrint` de PEKEGNO : en-tête légal (RCCM/NIU), bloc client, tableau lignes, récapitulatif taxes, comptes bancaires & Mobile Money de paiement, cachet + signature (uniquement après validation), montant en toutes lettres.
- [x] Génération automatique des écritures en **Trésorerie** lors de la validation d'un paiement.

**Frontend**
- [x] Entrée **Factures & Devis** (onglets : Devis, Factures, En attente de validation).
- [x] Formulaire multi-lignes dynamique inspiré de `InvoiceFormPage` (PEKEGNO) : choix client/prospect, ajout/suppression lignes, remise, calcul temps réel HT / TVA / Précompte / TTC / Net, commercial référent, avance éventuelle + preuve de paiement.
- [x] Fiche détail inspirée de `InvoiceDetailPage` (PEKEGNO) : badges statut & validation, historique des paiements partiels, ajout de règlement (génération reçu `DJK-REC`), actions Valider / Rejeter (avec motif) / Annuler / Imprimer PDF.

### 11.8 Modèle de gestion foncière (inspiration sociétés immobilières)
> **Principes clés à modéliser pour un opérateur foncier / promoteur (type DjoKhouse SARL) :**
- [ ] **Dossier foncier complet par terrain / lotissement** : n° de titre foncier (TF), numéro de lot/îlot, contenance exacte (m² / ha), bornage & coordonnées GPS/polygone des bornes, statut juridique (`TF établi`, `morcellement en cours`, `immatriculation en cours`, `attestation d'abandon`, `convention de vente`), conservation foncière, charges/servitudes éventuelles.
- [ ] **Cycle de vie d'un lotissement** : Acquisition foncière → Études & plans de morcellement → Bornage & VRD (voirie, eau, électricité) → Commercialisation des lots (`disponible` / `option` / `réservé` / `vendu` / `payé intégralement` / `TF livré`) → Signature acte notarié & remise de titre.
- [ ] **Plan de lotissement interactif** : liaison entre la liste des lots (`properties` hiérarchique), leurs statuts commerciaux et leur position sur la carte Google Maps (§ 11.3).
- [ ] **Suivi des dossiers notariaux & mutations** : notaire partenaire assigné, étapes administratives (dossier technique, certificat d'urbanisme, acte de vente, enregistrement DGI, mutation/morcellement TF, retrait titre définitif) avec pièces jointes et délais.
- [ ] **Échéanciers d'acquisition foncière & appels de fonds** : réservation/acompte, paiements échelonnés par tranches (§ 7.3), pénalités de retard, génération reçus (`DJK-REC`) et attestation de fin de paiement.
- [x] **Modèle de référence retenu : Odoo Real Estate / ERPNext Real Estate** *(choix validé)* — intégration tout-en-un : lots, morcellement, CRM prospects, devis/factures, contrats, trésorerie et RH/pointage dans un seul ERP.
- [ ] *Autres inspirations secondaires étudiées :*
  - *Buildium / AppFolio / Yardi Breeze* (gestion locative, mandants, baux, maintenance, comptabilité).
  - *Salesforce Propertybase / HubSpot* (pipeline prospects, zones & équipes commerciales, événements terrain).
  - *ArcGIS / QGIS + Google Maps* (parcellaire foncier, bornes, polygones, disponibilité visuelle).
