-- Extensions utiles PostgreSQL 16 pour DjoKhouse
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- Fuseau horaire de stockage imposé en UTC (RG-03)
ALTER DATABASE djokhouse SET timezone TO 'UTC';
