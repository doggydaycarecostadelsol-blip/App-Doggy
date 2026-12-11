-- Doggy Day Care · esquema inicial para Supabase (Postgres)
-- Pega este archivo en Supabase > SQL Editor y ejecútalo.

create extension if not exists "pgcrypto";

-- Borra las tablas de esta app si ya existían (solo las nuestras).
drop table if exists auditoria, cambios_plan, hotel_clientes, cumpleanos_perros, eventos,
  cajas_personas_movimientos, gastos, pagos, cierres_caja, asistencia,
  servicios, perros, clientes, cargos, periodos, categorias_gasto cascade;

-- ============ CLIENTES Y PERROS ============
create table clientes (
  id uuid primary key default gen_random_uuid(),
  estado text not null default 'ACTIVO',
  origen text,
  fecha_alta timestamptz default now(),
  nombre_completo text not null,
  tipo_documento text,
  numero_documento text,
  telefono_whatsapp text,
  telefono_alternativo text,
  email text,
  direccion text,
  codigo_postal text,
  localidad text,
  idioma text,
  contacto_emergencia_nombre text,
  contacto_emergencia_telefono text,
  contacto_emergencia_relacion text,
  metodo_recogida text,
  instrucciones_recogida text,
  nombre_config text,                 -- ej. "Adela (Alpha)", usado en el historial
  creado_en timestamptz default now(),
  actualizado_en timestamptz default now()
);

create table perros (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id) on delete cascade,
  estado text not null default 'ACTIVO',
  fecha_alta timestamptz default now(),
  nombre text not null,
  nombre_config text,                 -- nombre operativo, ej. "Ami Felicia"
  identificador text,
  sexo text,
  raza text,
  fecha_nacimiento date,
  microchip text,
  esterilizado text,
  peso_kg numeric,
  veterinario text,
  telefono_veterinario text,
  alergias_intolerancias text,
  enfermedades_lesiones text,
  medicacion text,
  miedos_reacciones text,
  tendencia_escape text,
  comportamiento text,
  celo_estado text,
  celo_fecha_inicio date,
  foto_url text,
  precio_interno numeric,             -- precio por día de guardería
  dias_contratados text[],            -- {'L','X','V'}
  tipo_planificacion text,            -- FIJO / OCASIONAL
  ruta int,                           -- recorrido 1, 2...
  orden_ruta int,
  colocacion_hojas text not null default 'hermanos' check (colocacion_hojas in ('hermanos','alfabetico','debajo')),
  pasaporte_url text,                 -- enlace al archivo en Google Drive
  pasaporte_actualizado timestamptz,
  colocacion_hojas_ref uuid,          -- perro bajo el que va en las hojas mensuales (si colocacion_hojas = 'debajo')
  temporal boolean default false,
  fecha_inicio_servicio date,
  fecha_baja_servicio date,
  observaciones text,
  creado_en timestamptz default now(),
  actualizado_en timestamptz default now()
);
create index on perros (cliente_id);

-- ============ CATÁLOGO DE SERVICIOS Y PRECIOS ============
create table servicios (
  nombre text primary key,            -- 'Guarderia', 'Hotel 15', 'Transporte 40'...
  precio numeric not null,
  activo boolean default true
);

-- Los precios de servicios se cargan en seed_1_base.sql

-- ============ ASISTENCIA DIARIA ============
-- Una fila por perro y día (sustituye a las hojas JULIO..DICIEMBRE).
-- Los movimientos de hotel/transporte sin perro propio usan nombre_libre.
create table asistencia (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  perro_id uuid references perros(id) on delete set null,
  nombre_libre text,
  servicio text references servicios(nombre),
  ok boolean default false,           -- asistió (checkbox OK)
  anadido boolean default false,
  cancelado boolean default false,
  previsto boolean default false,     -- perro previsto ese día (celda verde en el Excel)
  movimiento text check (movimiento in ('I','V')),  -- hotel: I = ida (casa → hotel), V = vuelta (hotel → casa)
  creado_en timestamptz default now(),
  actualizado_en timestamptz default now(),
  check (perro_id is not null or nombre_libre is not null)
);
create unique index asistencia_unica on asistencia (fecha, coalesce(perro_id::text, nombre_libre));
create index on asistencia (fecha);
create index on asistencia (perro_id, fecha);

-- ============ CARGOS GENERADOS Y PERIODOS ============
-- Lo "generado": un cargo por perro, día y servicio confirmado (hoja BALANCE).
create table cargos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  perro_id uuid references perros(id) on delete set null,
  nombre_perro text not null,
  servicio text not null,
  cargo numeric not null default 0,
  creado_en timestamptz default now()
);
create index on cargos (fecha);

-- Periodos mensuales operativos (empiezan en lunes y terminan el día antes del siguiente).
create table periodos (
  nombre text primary key,
  indice int not null,
  inicio date not null,
  fin date not null
);

-- ============ CAJAS, PAGOS Y GASTOS ============
create table cierres_caja (
  id text primary key,                -- 'CA-0001'
  persona text not null,
  fecha date not null default current_date,
  total numeric
);

create table pagos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  perro_id uuid references perros(id) on delete set null,
  nombre_perro text,
  importe numeric not null,
  caja text,                          -- 'Jorge', 'Rodri', 'Banco'...
  cierre_id text references cierres_caja(id),
  notas text,
  creado_en timestamptz default now()
);
create index on pagos (fecha);
create index on pagos (perro_id);

create table gastos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  concepto text not null,
  categoria text,
  importe numeric not null,
  iva boolean default false,
  metodo text,
  notas text,
  cierre_id text references cierres_caja(id),
  factura_id uuid,
  taller_visita_id uuid,
  creado_en timestamptz default now()
);
create index on gastos (fecha);

create table cajas_personas_movimientos (
  id uuid primary key default gen_random_uuid(),
  num bigint generated always as identity,   -- número de línea (la app lo usa como "fila")
  fecha_hora timestamptz not null default now(),
  persona text not null,
  tipo text not null,                 -- INICIO / FONDO / CIERRE
  importe numeric not null default 0,
  notas text,
  id_solicitud text unique
);

create table categorias_gasto (
  nombre text primary key,
  orden int not null
);
insert into categorias_gasto (nombre, orden) values
  ('⛽ Gasolina',1),('🛣️ Peaje',2),('🌿 Mantenimiento terreno',3),('🔧 Mantenimiento vehículos',4),
  ('🧼 Limpieza',5),('📦 Material',6),('🛡️ Seguros',7),('🏢 Alquileres',8),('📞 Servicios',9),
  ('📋 Asesoria',10),('❓ Otros',11),('🏛️ Ayuntamiento',12),('Autonomo / Iva',13),('Mercadona',14),
  ('Rodrigo',15),('Jorge',16);

-- ============ EVENTOS, HOTEL Y PLANES ============
create table eventos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,                 -- ITV, Cumpleaños...
  fecha timestamptz not null,
  titulo text not null,
  perro_o_persona text,
  notas text,
  repeticion text,                    -- 'Cada año', ...
  creado_en timestamptz default now(),
  actualizado_en timestamptz default now()
);

-- Perros antiguos que ya no usan la guardería pero a los que se quiere felicitar.
-- Van separados de perros para que no entren en rutas, asistencia, cobros ni historial.
create table cumpleanos_perros (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  fecha_nacimiento date not null,
  propietario text,
  estado text not null default 'ANTIGUO',
  documentos_url text,
  notas text,
  felicitacion_activa boolean not null default true,
  creado_en timestamptz default now(),
  actualizado_en timestamptz default now(),
  unique (nombre, fecha_nacimiento)
);

create table hotel_clientes (
  perro text primary key,             -- 'Hotel Canela', 'Transporte 40 Pastores'...
  cliente text,
  telefono text,
  actualizado_en timestamptz default now()
);

create table cambios_plan (
  id uuid primary key default gen_random_uuid(),
  perro_id uuid references perros(id) on delete cascade,
  cliente_id uuid references clientes(id) on delete cascade,
  fecha_efecto date not null,
  tipo_anterior text,
  dias_anteriores text[],
  tipo_nuevo text,
  dias_nuevos text[],
  estado text default 'PENDIENTE',    -- PENDIENTE / APLICADO
  fecha_aplicacion timestamptz,
  usuario text,
  detalle jsonb,
  creado_en timestamptz default now()
);

create table auditoria (
  id uuid primary key default gen_random_uuid(),
  fecha_hora timestamptz default now(),
  usuario text,
  accion text not null,
  entidad text,
  entidad_id text,
  detalle_antes jsonb,
  detalle_despues jsonb,
  resultado text
);

-- ============ SEGURIDAD ============
-- Solo usuarios con sesión iniciada pueden leer y escribir.
do $$
declare t text;
begin
  foreach t in array array[
    'clientes','perros','servicios','asistencia','cierres_caja','pagos',
    'gastos','cajas_personas_movimientos','eventos','cumpleanos_perros','hotel_clientes',
    'cambios_plan','auditoria','cargos','periodos','categorias_gasto'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "autenticados" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- ============ IMPORTAR DESDE EL EXCEL ORIGINAL ============
-- Importación desde el Excel original de producción.
-- Ejecútalo UNA vez en Supabase > SQL Editor (no borra ni toca tus tablas, solo crea dos funciones).
--
-- La app llama a importar_original() con todo el Excel convertido a JSON. Se ejecuta en UNA sola
-- transacción: o se importa todo, o no cambia nada.
--   · Se SUSTITUYEN: asistencia, cargos, pagos, gastos, cierres de caja y cajas personales.
--   · Se ACTUALIZAN (sin borrar): servicios, periodos, clientes, perros, hotel y eventos.

create or replace function _importar_filas(p_tabla text, p_filas jsonb, p_clave text default null)
returns int
language plpgsql
as $$
declare
  cols text;
  sets text;
  n int;
begin
  if p_filas is null or jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) = 0 then
    return 0;
  end if;

  select string_agg(quote_ident(k), ',') into cols
  from jsonb_object_keys(p_filas -> 0) as k;

  if p_clave is null then
    execute format(
      'insert into %I (%s) select %s from jsonb_populate_recordset(null::%I, $1)',
      p_tabla, cols, cols, p_tabla) using p_filas;
  else
    select string_agg(format('%I = excluded.%I', k, k), ',') into sets
    from jsonb_object_keys(p_filas -> 0) as k
    where k <> p_clave;
    execute format(
      'insert into %I (%s) select %s from jsonb_populate_recordset(null::%I, $1) on conflict (%I) do update set %s',
      p_tabla, cols, cols, p_tabla, p_clave, sets) using p_filas;
  end if;

  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function importar_original(p jsonb)
returns jsonb
language plpgsql
as $$
declare
  r jsonb := '{}'::jsonb;
begin
  -- 1) Vaciar lo que se sustituye (orden por relaciones)
  delete from asistencia where true;
  delete from cargos where true;
  delete from pagos where true;
  delete from gastos where true;
  delete from cajas_personas_movimientos where true;
  delete from cierres_caja where true;

  -- 2) Datos maestros: se actualizan por su clave
  r := r || jsonb_build_object('servicios',       _importar_filas('servicios',       p -> 'servicios',       'nombre'));
  r := r || jsonb_build_object('periodos',        _importar_filas('periodos',        p -> 'periodos',        'nombre'));
  r := r || jsonb_build_object('clientes',        _importar_filas('clientes',        p -> 'clientes',        'id'));
  r := r || jsonb_build_object('perros',          _importar_filas('perros',          p -> 'perros',          'id'));
  r := r || jsonb_build_object('hotel_clientes',  _importar_filas('hotel_clientes',  p -> 'hotel_clientes',  'perro'));
  r := r || jsonb_build_object('eventos',         _importar_filas('eventos',         p -> 'eventos',         'id'));

  -- 3) Datos de caja y asistencia: se cargan de nuevo
  r := r || jsonb_build_object('cierres_caja',    _importar_filas('cierres_caja',    p -> 'cierres_caja'));
  r := r || jsonb_build_object('pagos',           _importar_filas('pagos',           p -> 'pagos'));
  r := r || jsonb_build_object('gastos',          _importar_filas('gastos',          p -> 'gastos'));
  r := r || jsonb_build_object('cajas_personas_movimientos',
                                                  _importar_filas('cajas_personas_movimientos', p -> 'cajas_personas_movimientos'));
  r := r || jsonb_build_object('cargos',          _importar_filas('cargos',          p -> 'cargos'));
  r := r || jsonb_build_object('asistencia',      _importar_filas('asistencia',      p -> 'asistencia'));

  return r;
end;
$$;

-- Solo usuarios con sesión iniciada pueden ejecutarlas.
revoke all on function _importar_filas(text, jsonb, text) from public, anon;
revoke all on function importar_original(jsonb) from public, anon;
grant execute on function _importar_filas(text, jsonb, text) to authenticated;
grant execute on function importar_original(jsonb) to authenticated;
