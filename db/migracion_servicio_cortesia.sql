-- "Guardería de cortesía" aparece en los desplegables pero no existía en la tabla servicios,
-- y asistencia.servicio tiene clave foránea a servicios(nombre). Sin esta fila, elegirla da error.
-- Ejecutar una vez en Supabase > SQL Editor. (Precio 0: la app ya cobra 0 a los servicios "cortesía".)
insert into servicios (nombre, precio, activo)
values ('Guardería de cortesía', 0, true)
on conflict (nombre) do update set activo = true;
