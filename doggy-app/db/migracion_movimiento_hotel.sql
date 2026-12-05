-- Marca de ida (I) o vuelta (V) en la asistencia de Hotel, para verla en el listado.
-- Ejecutar una vez en Supabase > SQL Editor.
alter table asistencia add column if not exists movimiento text check (movimiento in ('I','V'));
