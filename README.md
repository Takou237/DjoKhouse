# DjoKhouse — Plateforme Web Interne de Gestion Immobilière

Application web interne, responsive et bilingue (**FR / EN**) pour **DjoKhouse SARL** (*« Un Camerounais, un terrain »*).

- **Cahier des charges de référence :** `C:\Users\KEN DANIEL\Desktop\projet takou\document takou\cahier_des_charges_djokhouse.pdf` (v1.0 — 22 pages)
- **Plan de réalisation :** [TODO.md](TODO.md)
- **Architecture & décisions techniques :** [docs/ADR-001-architecture.md](docs/ADR-001-architecture.md)
- **Schéma relationnel (ERD) :** [docs/ERD.md](docs/ERD.md)

## Stack technique

| Couche | Technologies |
| :--- | :--- |
| **Frontend** | Next.js (App Router), React, TypeScript strict, Tailwind CSS, shadcn/ui, TanStack Query & Table, Recharts, `next-intl` (FR/EN) |
| **Backend** | Laravel 12 (PHP 8.3+), API REST `/api/v1`, Sanctum, Spatie Permission, Spatie Activitylog, 2FA TOTP, DomPDF / Browsershot, Laravel Excel |
| **Base de données** | PostgreSQL 16+ (`BIGINT` XAF, stockage UTC / affichage `Africa/Douala`) |
| **Cache / Files** | Redis, Laravel Queues & Scheduler |
| **Stockage privé** | MinIO (dev) / S3 privé (prod) avec URLs signées temporaires |
| **Outillage dev** | Docker Compose (Nginx, PHP 8.3, PostgreSQL 16, Redis, MinIO, Mailpit, Next.js) ou Laragon + Node |

## Structure du dépôt

```text
DjoKhouse/
├── backend/            # API REST Laravel 12
├── frontend/           # Application Web Next.js (FR / EN)
├── docker/             # Dockerfiles, Nginx, scripts init PostgreSQL & backup
├── docs/               # ADR, ERD, conventions d'API
├── .github/workflows/  # CI/CD (Lint, analyse statique, tests, build)
├── docker-compose.yml  # Environnement de développement complet
└── TODO.md             # Feuille de route et checklist Phases 0 à 4
```

## Démarrage rapide (Docker Compose)

```bash
# 1. Démarrer tous les services
docker compose up -d --build

# 2. Backend : installer dépendances, clé & migrations
docker compose exec php cp -n .env.example .env
docker compose exec php composer install
docker compose exec php php artisan key:generate
docker compose exec php php artisan migrate --seed

# 3. Frontend
docker compose exec frontend npm install
```

### Accès locaux (Docker)
- **Frontend Web :** http://localhost:3000
- **API Backend (via Nginx) :** http://localhost:8080/api/v1/health
- **Mailpit (emails dev) :** http://localhost:8025
- **Console MinIO (S3) :** http://localhost:9001 (`djokhouse` / `djokhouse_secret`)
- **PostgreSQL :** `localhost:5433` (`djokhouse` / `djokhouse` / `djokhouse_secret`)
- **Redis :** `localhost:6379`

> Sur Windows sans Docker lancé, le projet peut aussi tourner directement avec **Laragon** (PHP 8.3 + PostgreSQL 16) et **Node 24** (`php artisan serve` + `npm run dev`). Voir les `.env.example` dans `backend/` et `frontend/`.

## Commandes de qualité

```bash
# Backend
cd backend && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse && php artisan test

# Frontend
cd frontend && npm run lint && npm run typecheck && npm run build
```
