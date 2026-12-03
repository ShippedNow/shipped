-- Local development: an ordinary role and database for the app, so row-level security applies
-- the way it does on Fly. The compose superuser (shipped) skips RLS; tests use it only to create
-- their own databases. Safe to run again.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'shipped_app') THEN
    CREATE ROLE shipped_app LOGIN PASSWORD 'shipped_app' NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
SELECT 'CREATE DATABASE shipped_app OWNER shipped_app'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'shipped_app')\gexec
