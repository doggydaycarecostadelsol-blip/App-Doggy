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
