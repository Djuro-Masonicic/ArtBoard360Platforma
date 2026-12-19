-- Disposable database only. Never run against TEST/PROD.
CREATE ROLE artboard_app LOGIN PASSWORD 'fixture-password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE DATABASE artboard OWNER artboard_app;
