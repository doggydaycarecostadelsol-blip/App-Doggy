-- Doggy Day Care · TALLER (vehículos, reparaciones y repuestos)
-- Ejecutar UNA vez en Supabase > SQL Editor. Es seguro repetirlo: no borra datos.

create table if not exists vehiculos (
  id text primary key,
  nombre text not null,
  corto text,
  anio int,
  matricula text,
  detalle text,
  orden int not null default 0
);

-- Matrículas de ejemplo: cámbialas desde la app (ficha del vehículo > «Editar matrícula y datos»).
insert into vehiculos (id, nombre, corto, anio, matricula, detalle, orden) values
  ('vivaro',   'Opel Vivaro',    'Vivaro',   2005, '0000 AAA', null,   1),
  ('boxer',    'Peugeot Boxer',  'Boxer',    2021, '0000 BBB', 'L2H2', 2),
  ('leon',     'SEAT León ST',   'León ST',  2017, '0000 CCC', null,   3),
  ('sportage', 'Kia Sportage',   'Sportage', null, '0000 DDD', null,   4)
on conflict (id) do nothing;

create table if not exists taller_visitas (
  id uuid primary key default gen_random_uuid(),
  vehiculo_id text not null references vehiculos(id) on delete cascade,
  fecha date not null,
  km int,
  taller text,
  total numeric(10,2) not null default 0,
  creado timestamptz not null default now()
);
create index if not exists taller_visitas_vehiculo_fecha on taller_visitas (vehiculo_id, fecha desc);

create table if not exists taller_trabajos (
  id uuid primary key default gen_random_uuid(),
  visita_id uuid not null references taller_visitas(id) on delete cascade,
  descripcion text,
  pieza numeric(10,2),
  mano_obra numeric(10,2),
  total numeric(10,2) not null default 0,
  orden int not null default 0
);
create index if not exists taller_trabajos_visita on taller_trabajos (visita_id);

create table if not exists repuestos (
  id uuid primary key default gen_random_uuid(),
  vehiculo_id text not null references vehiculos(id) on delete cascade,
  nombre text not null,
  marca text,
  referencia text,
  especificacion text,
  cantidad text,
  precio numeric(10,2),
  enlace text,
  observaciones text,
  foto text,                       -- miniatura en base64 (se reduce en la app)
  creado timestamptz not null default now()
);
create index if not exists repuestos_vehiculo on repuestos (vehiculo_id);

-- Solo usuarios con sesión iniciada pueden leer y escribir (igual que el resto de tablas).
do $$
declare t text;
begin
  foreach t in array array['vehiculos','taller_visitas','taller_trabajos','repuestos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "autenticados" on %I', t);
    execute format('create policy "autenticados" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;
