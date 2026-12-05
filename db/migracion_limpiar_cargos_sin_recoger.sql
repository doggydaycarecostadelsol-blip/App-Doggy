-- Ejecutar UNA vez en Supabase > SQL Editor.
-- Borra los importes (cargos) de hoy en adelante de perros que NO están marcados como recogidos.
delete from cargos c
where c.fecha >= current_date
  and not exists (
    select 1 from asistencia a
    where a.fecha = c.fecha and a.ok = true
      and ( (c.perro_id is not null and a.perro_id = c.perro_id)
         or (c.perro_id is null and a.nombre_libre = c.nombre_perro) )
  );
