# ADR-001 — Choix d'architecture techniques (DjoKhouse v1.0)

- **Statut :** Accepté (Phase 0)
- **Date :** 2026-12-21
- **Référence :** Cahier des charges v1.0 (22 pages, 20 décembre 2026)

## Décisions retenues

### 1. Structure du dépôt : Monorepo
`backend/` (API Laravel 12), `frontend/` (Next.js App Router), `docker/`, `docs/`, `.github/workflows/`.
- Simplifie la coordination API/UI, la CI et la traçabilité des commits pour une équipe de 1–2 développeurs full-stack.

### 2. Backend : Laravel 12 (PHP 8.3+) en API REST versionnée (`/api/v1`)
- API découplée JSON avec validation `FormRequest`, sérialisation `API Resources` et autorisation stricte par `Policies`.
- **Conventions critiques :**
  - `BIGINT` pour tous les montants en FCFA (XAF), zéro flottant (**RG-02**).
  - Stockage `UTC` en base, conversion `Africa/Douala (UTC+1)` côté présentation/PDF (**RG-03**).
  - `SoftDeletes` + colonnes `archive_reason` / `archived_by` sur toutes les entités métier (**RG-04**).
  - Table `number_sequences` avec verrouillage pessimiste (`lockForUpdate`) pour garantir des références séquentielles uniques (**RG-01**).
  - Table `tax_rates` historisée par date d'effet (`effective_from` / `effective_to`) — aucun taux fiscal figé en dur (encadré CDC p. 6).

### 3. Authentification : Laravel Sanctum (SPA Cookie + CSRF)
- En production (même domaine / sous-domaines `app.djokhouse.cm` et `api.djokhouse.cm`), Sanctum avec cookies `HttpOnly`, `Secure`, `SameSite=Lax` protège mieux contre le vol de token XSS que `localStorage`.
- **2FA TOTP** obligatoire pour `dg_super_admin`, `admin_systeme`, `comptable`, optionnelle pour les autres rôles, avec codes de secours à usage unique chiffrés.

### 4. Autorisations & Audit : Spatie Permission + Spatie Activitylog
- Rôles et permissions alignés sur la **Table 1** du CDC.
- **Cloisonnement serveur strict** (`project_users`) pour les chefs de projet (`403` sur accès direct par ID).
- Journal d'audit (`audit_logs`) **append-only** : `UPDATE` et `DELETE` bloqués au niveau Eloquent **et** par trigger PostgreSQL.

### 5. Génération PDF : Interface `PdfRenderer` découplée
- Driver configurable via `PDF_DRIVER` :
  - `dompdf` (défaut dev Windows / rapide, zéro dépendance navigateur).
  - `browsershot` (recommandé prod Docker Linux / Chromium pour rendu HTML/CSS fidèle des contrats multi-pages avec en-têtes, pieds de page et filigranes).

### 6. Stockage documentaire : S3 privé / MinIO + URLs signées
- Aucun fichier privé (contrats, CNI, passeports, justificatifs, RIB, plans) dans `public/`.
- Compression automatique des images (WebP/JPEG optimisé) pour sobriété réseau 3G/4G Cameroun.
- Téléchargement uniquement via endpoint API vérifiant RBAC + log audit + génération d'URL signée temporaire.

### 7. Frontend : Next.js (App Router) + TypeScript strict + `next-intl`
- Tailwind CSS + composants style `shadcn/ui`, charte graphique DjoKhouse (`#14181F`, `#007A33`, `#C8102E`, `#C99A00`).
- `TanStack Query` (cache & mutations serveur), `TanStack Table` (tableaux filtrables serveur), `React Hook Form` + `Zod`, `Recharts`.
- Routes préfixées par locale `/fr/...` et `/en/...`.
- Gestionnaire de paquets : **`npm`** (aligné avec l'environnement local Node 24 / npm 11).

### 8. Fonds mandants & cautions
- Les écritures portent un `scope` explicite (`own` vs `mandant`) et `owner_id` (si mandant).
- Les cautions utilisent un drapeau catégorie `is_deposit = true` afin d'apparaître dans les soldes de trésorerie réelle tout en étant exclues du chiffre d'affaires et des marges.
