-- Colocación de cada perro en las hojas mensuales.
--   hermanos   -> junto a sus hermanos (mismo cliente); si no tiene, por orden alfabético
--   alfabetico -> por orden alfabético
--   debajo     -> justo debajo de otro perro (colocacion_hojas_ref)
-- Ejecutar una vez en Supabase > SQL Editor. Es seguro repetirlo.
alter table perros add column if not exists colocacion_hojas text not null default 'hermanos';
alter table perros add column if not exists colocacion_hojas_ref uuid references perros(id) on delete set null;
do $$ begin
  alter table perros add constraint perros_colocacion_hojas_chk check (colocacion_hojas in ('hermanos','alfabetico','debajo'));
exception when duplicate_object then null; end $$;
