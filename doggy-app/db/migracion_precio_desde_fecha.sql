-- Doggy Day Care · PRECIO DE GUARDERÍA POR FECHA
-- Ejecutar UNA vez en Supabase > SQL Editor. Es seguro repetirlo: no borra datos.
--
-- Guarda los cambios de precio de cada perro: «desde esta fecha, este precio por día».
-- El precio que vale un día es el del último cambio con fecha <= ese día; si el perro no tiene
-- cambios, vale su «Precio interno» de siempre (perros.precio_interno).

create table if not exists perro_precios (
  id uuid primary key default gen_random_uuid(),
  perro_id uuid not null references perros(id) on delete cascade,
  desde date not null,
  precio numeric not null check (precio >= 0),
  creado_en timestamptz default now(),
  unique (perro_id, desde)
);
create index if not exists perro_precios_perro on perro_precios (perro_id, desde);

alter table perro_precios enable row level security;
drop policy if exists "autenticados" on perro_precios;
create policy "autenticados" on perro_precios for all to authenticated using (true) with check (true);
