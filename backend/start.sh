#!/usr/bin/env bash
set -euo pipefail

cd /app

echo "[DjoKhouse] Clearing stale caches..."
php artisan config:clear || true
php artisan route:clear || true
php artisan view:clear || true

echo "[DjoKhouse] Running database migrations..."
php artisan migrate --force

echo "[DjoKhouse] Running idempotent seeders..."
php artisan db:seed --force

echo "[DjoKhouse] Caching config/routes/views..."
php artisan config:cache
php artisan route:cache
php artisan view:cache

PORT="${PORT:-8080}"
echo "[DjoKhouse] Starting HTTP server on 0.0.0.0:${PORT}..."
exec php artisan serve --host=0.0.0.0 --port="${PORT}" --no-reload
