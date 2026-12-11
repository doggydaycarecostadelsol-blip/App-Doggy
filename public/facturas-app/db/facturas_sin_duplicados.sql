-- Ejecutar después de revisar los duplicados existentes. No borra filas.
-- Si existen duplicados, PostgreSQL cancela la creación del índice.
create unique index if not exists facturas_cif_numero_unicos
on public.facturas (
  upper(regexp_replace(coalesce(cif,''), '[[:space:].-]+', '', 'g')),
  upper(regexp_replace(coalesce(numero_factura,''), '[[:space:]]+', '', 'g'))
)
where regexp_replace(coalesce(cif,''), '[[:space:].-]+', '', 'g') <> ''
  and regexp_replace(coalesce(numero_factura,''), '[[:space:]]+', '', 'g') <> '';
