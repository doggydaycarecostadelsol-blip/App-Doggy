-- Enlace al pasaporte del perro (archivo guardado en Google Drive).
-- Ejecutar una vez en Supabase > SQL Editor. Es seguro repetirlo.
alter table perros add column if not exists pasaporte_url text;
alter table perros add column if not exists pasaporte_actualizado timestamptz;
