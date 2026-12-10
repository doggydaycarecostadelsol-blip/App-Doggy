-- Doggy · cumpleaños automáticos y perros antiguos
-- Ejecutar UNA sola vez en Supabase > SQL Editor.
-- No crea perros operativos: los antiguos quedan fuera de rutas, asistencia y cobros.

create table if not exists cumpleanos_perros (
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

alter table cumpleanos_perros enable row level security;
drop policy if exists "autenticados" on cumpleanos_perros;
create policy "autenticados" on cumpleanos_perros
  for all to authenticated using (true) with check (true);

-- Fechas verificadas en los pasaportes. Se conserva siempre el nombre de Registro.
-- Si ya había un enlace individual al pasaporte, no se sustituye.
with datos(nombre, fecha) as (values
  ('Doby','2016-08-12'::date), ('Selma','2024-01-01'::date),
  ('Behiker','2020-08-18'::date), ('Riha','2023-12-27'::date),
  ('Rio','2015-01-12'::date), ('Donny','2023-06-30'::date),
  ('Balu','2020-12-19'::date), ('Enzo','2022-03-23'::date),
  ('Twix','2018-09-26'::date), ('Vilas','2022-06-30'::date),
  ('Massimo','2021-04-18'::date), ('Tango','2021-07-28'::date),
  ('Oso','2020-02-26'::date), ('Kahu','2023-06-09'::date),
  ('Lily','2018-12-31'::date), ('Lumi','2024-02-19'::date),
  ('Eros','2020-01-03'::date), ('Blondie','2021-12-25'::date),
  ('Blue','2022-08-01'::date), ('Canela','2022-02-20'::date)
)
update perros p
set fecha_nacimiento = d.fecha,
    pasaporte_url = coalesce(p.pasaporte_url, 'https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO'),
    actualizado_en = now()
from datos d
where lower(trim(coalesce(p.nombre_config,p.nombre))) = lower(d.nombre);

-- Antiguos con fecha conocida: solo cumpleaños y felicitación anual.
insert into cumpleanos_perros (nombre, fecha_nacimiento, propietario, estado, documentos_url, notas)
values
  ('Chloe','2021-12-25',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Dex','2022-12-01',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Mateo','2018-02-01',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Malou','2022-10-15',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Pasaporte archivado como Lou.'),
  ('Ivy','2023-11-01',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Riley','2019-06-25',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Mac','2021-11-05',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dueño pendiente. Braco alemán de pelo corto, macho.'),
  ('Beso','2019-09-17',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dueño pendiente.'),
  ('Bruno / Monroe','2020-09-24',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','No es Bruno de Paula ni Bruno de calle Galicia. Dueño pendiente.'),
  ('Muriel','2023-05-04',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Rocky','2021-07-20',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Luna vecina de Enzo','2019-06-02',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','No coincide con las dos Luna de Registro.'),
  ('Manolo','2023-11-04',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Pita','2021-12-25',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Mimi','2020-06-03',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','Dejó de venir.'),
  ('Lucas Labrador','2019-12-25',null,'ANTIGUO','https://drive.google.com/drive/folders/1cnFoNw8YPIg2359ZcptvxKDG3wWyhCwO','No coincide con los Lucas de Registro.')
on conflict (nombre, fecha_nacimiento) do update set
  propietario = excluded.propietario,
  estado = excluded.estado,
  documentos_url = excluded.documentos_url,
  notas = excluded.notas,
  felicitacion_activa = true,
  actualizado_en = now();

-- Mojo, Dory y Jessy (fallecidos) se excluyen deliberadamente.
-- Oly, Binkie y Sira no se añaden porque no consta fecha de nacimiento.
