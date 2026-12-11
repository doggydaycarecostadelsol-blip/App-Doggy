-- Vincula cada gasto con su factura y/o reparación sin duplicar el importe.
-- Ejecutar una sola vez en Supabase > SQL Editor. Es seguro repetirlo.
alter table public.gastos add column if not exists factura_id uuid;
alter table public.gastos add column if not exists taller_visita_id uuid;
create index if not exists gastos_factura_id on public.gastos (factura_id);
create index if not exists gastos_taller_visita_id on public.gastos (taller_visita_id);
