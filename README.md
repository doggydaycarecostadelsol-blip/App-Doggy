# Doggy Day Care

La misma pantalla que la app de Apps Script, ahora con **Supabase** (datos), **GitHub** (código) y **Vercel** (web).

## Qué funciona

| Pantalla | Estado |
|---|---|
| Dashboard (hoy, semana, mes, año) y detalle de gastos por categoría | ✅ |
| Perros de hoy: confirmar, añadir, cancelar, deshacer, rutas | ✅ |
| Pagos: crear, editar, borrar, listado por tramos de 15 días | ✅ |
| Gastos: crear, editar, borrar, listado | ✅ |
| Gastos vinculados con Facturas y Taller, también después de guardarlos | ✅ |
| Cajas personales (Jorge y Rodri): fondos y cierre de caja | ✅ |
| Eventos y cumpleaños anuales automáticos desde Registro | ✅ |
| Historial por cliente con saldos, apuntes editables y precio por fechas (`public/historial.js`, `public/precios.js`) | ✅ |
| Programar varias asistencias, cambio de servicio, transporte/hotel habitual | ⏳ pendiente |
| Datos en Excel: **Exportar a Excel** e **Importar desde Excel** (sustituyen a las copias de Drive) | ✅ |
| Instalar como app (botón «⬇️ Instalar» en la cabecera) | ✅ |

## Puesta en marcha

1. **Supabase** > SQL Editor: ejecuta por este orden `db/schema.sql`, `db/seed_1_base.sql`, `db/seed_2_caja.sql`, `db/seed_3_cargos_periodos.sql` y `db/seed_4_asistencia_1.sql` … `_6.sql`.
2. **Usuarios**: Authentication > Users > Add user > Create new user (marca *Auto Confirm User*). Uno por persona. Después, Authentication > Sign In / Providers: desactiva *Allow new users to sign up*.
3. **Claves**: Project Settings > API (o Data API): copia *Project URL* y la clave *anon/public* en `public/config.js`.
4. **GitHub**: repositorio **privado**; sube todo menos los `db/seed_*.sql` (contienen datos de clientes).
5. **Vercel**: Add New > Project > importa el repositorio y pulsa Deploy (`vercel.json` ya apunta a `public`).

## Pruebas

`node tools/probar_todo.js` comprueba dashboard, pagos, gastos, cajas y eventos con una base de datos simulada.
`node tools/probar_historial.js` comprueba el Historial (lista por clientes, apuntes y precio por fechas).
`node tools/probar_fechas_futuras.js` comprueba rutas y asistencias en 2027 y años posteriores.
`node tools/probar_excel.js` comprueba la exportación e importación de Excel.
`python tools/volcar_excel_json.py Excel.xlsx /tmp/excel.json` y luego `node tools/probar_original.js /tmp/excel.json` prueban el lector del Excel original con datos reales.

## Excel

- **Exportar**: descarga `DoggyDayCare_AAAA-MM-DD.xlsx`, una hoja por tabla.
- **Importar** detecta el formato solo:
  - **Excel original de producción** (hojas JULIO…DICIEMBRE, DB_CLIENTES, PAGOS…): transitorio, para actualizar la app mientras se sigue usando el Excel. Requiere ejecutar antes `db/funcion_importar_original.sql` en Supabase. **Sustituye** asistencia, cargos, pagos, gastos, cierres y cajas, y **actualiza** clientes, perros, servicios, hotel y eventos. Descarga antes una copia en Excel de los datos actuales. Es mejor hacerlo desde un ordenador.
  - **Excel exportado por la app**: Añade o actualiza filas por su `id` y **nunca borra**. Una fila sin `id` se crea nueva. Antes de importar muestra un resumen y pide confirmar.
- Las copias de seguridad automáticas de la base las ofrece Supabase (Database > Backups, según el plan).

## Registro y Facturas (cabecera)
- La cabecera lleva el logo **Gestión** (vuelve al inicio) y tres accesos con logo: **Registro**, **Facturas** y **Taller**.
  Los cuatro logos tienen la misma carita y el mismo tamaño, cada uno con su insignia y su color (Gestión azul, Registro verde, Facturas ámbar, Taller rojo con llave roja).
- Taller → Repuestos: al pulsar un repuesto se abre solo para ver; para cambiar algo hay que pulsar **✏️ Editar** y luego **Guardar repuesto** (o **Cancelar edición**). La foto se abre en grande al pulsarla, también en modo lectura.
- Inicio: en **Efectivo personal**, Jorge, Rodrigo e Historial van cada uno en su fila, a la misma altura que los eventos. El bloque "Datos en Excel" ya no se ve en el inicio (el código sigue ahí; para volver a mostrarlo, borra la regla `#seccionBackupDoggy{display:none!important;}` de `public/index.html`).
- **Registro** (`public/registro.js`) sustituye a la app de Apps Script: lista de perros y clientes con búsqueda, alta
  (cliente nuevo o existente, varios perros, días, ruta y posición de recogida, pantalla de revisión), ficha editable y baja/reactivar.
  Usa las tablas `clientes` y `perros` que ya existen: **no hace falta ejecutar ningún SQL nuevo**.
- **Facturas** muestra la app de facturas (Apps Script) dentro de la propia app, en un iframe. Su dirección `/exec` va en `FACTURAS_URL` de `public/config.js`.
- Rutas: 1 = Ruta Marbella, 2 = Ruta Cancelada (se cambian en `RUTAS`, al principio de `registro.js`).
- Al guardar un alta con días fijos se generan los días previstos (los «días verdes») hasta el final del último periodo cargado; los posteriores, sin fecha final, se crean al consultar o programar cada día (`asegurarPrevistos`, en `public/supabase-shim.js`); al cambiar los días de un perro se regeneran desde hoy, y al darlo de baja se quitan los futuros.

## Cambios recientes
- **Detalle diario navegable:** al abrir Perros asistidos, Dinero generado, Dinero cobrado o Dinero gastado aparecen flechas y calendario para cambiar de fecha. En móvil también se puede deslizar horizontalmente: izquierda avanza un día y derecha vuelve al día anterior.
- **Nuevo Historial claro:** arriba muestra **Cierre anterior**, **Periodo actual** y **Total pendiente** de todos los clientes. Cada una de esas tres casillas tiene su propio botón **Ver clientes** para filtrar el listado, sin desplegables. Debajo, **Ver todos los clientes** quita el filtro e incluye también los que están a cero y los que tienen saldo a favor. Cada tarjeta separa esos mismos importes. La ficha del cliente abre siempre en **Movimientos** y muestra en una sola fila **Movimientos**, **Resumen**, **Pagos** y **Compartir**. Las listas van de la fecha más reciente a la más antigua y, cuando coinciden, el servicio aparece primero y el cobro justo debajo. Todos los apuntes siguen permitiendo modificar o eliminar; la cuenta se recalcula al guardar.
- **Gastos, Facturas y Taller:** la pantalla de Gastos conserva su diseño y solo muestra los selectores grises **Taller** y **Factura** dentro del formulario. Se marcan antes de guardar. Después de guardar, abre primero Factura con los datos del gasto preparados para adjuntar la foto/PDF y después Taller, si también estaba marcado. Cada gasto puede modificarse más adelante para añadir o editar sus vínculos. Factura y Taller no duplican el importe. Ejecutar una vez `db/migracion_gastos_facturas_taller.sql` en Supabase > SQL Editor.
- **Cumpleaños automáticos:** la fecha de nacimiento de la ficha de Registro crea por sí sola el evento anual. Al abrirlo se ve perro, nacimiento, edad que cumple, dueño, estado y enlace a su documentación. Los antiguos con fecha conocida viven en una tabla separada y nunca entran en rutas, asistencia ni cobros. **Ejecutar una vez `db/migracion_cumpleanos_automaticos.sql` en Supabase > SQL Editor.**
- **Registro:** la ficha del perro se abre en lectura, con **Editar** y **Dar de baja** arriba. La baja pide una fecha: se conservan todos los datos, y desde esa fecha se paran su ruta y sus días de salida y figura como INACTIVO.
- **Hotel (Programar asistencia):** la ida y la vuelta son opcionales y ya no se rellenan solas. En el listado de asistencia el perro lleva una marca **I** (ida) o **V** (vuelta).
- **Base de datos:** ejecutar una vez `db/migracion_movimiento_hotel.sql` en Supabase > SQL Editor.
- **Importe solo al recoger:** el dinero generado de un perro solo se crea al pulsar **Recogido**. Añadir/programar un día (hotel, transporte, otro día) ya no genera importe. Ejecutar una vez `db/migracion_limpiar_cargos_sin_recoger.sql` para limpiar importes antiguos de hoy en adelante.
- **Botón atrás del móvil:** `public/atras.js`. Dentro de la app, atrás cierra el panel/diálogo abierto o vuelve a la pantalla anterior (ficha → listado → inicio, Registro y Facturas → inicio, etc.). Solo estando en el inicio sale de la app.
- **Inicio:** tras Cobrado/Gastado, a la izquierda «Efectivo personal» (Jorge y Rodri en vertical) con el botón Historial debajo, y a la derecha «Eventos» (3 eventos en vertical y «Ver todo»). No hay barra inferior.
- **Eventos:** a 7 días o menos de su fecha el fondo es amarillo claro; a 3 días o menos (o el mismo día) es rojo (función `claseUrgenciaEventoApp`, public/index.html). Se aplica al inicio y a la lista completa.
- **Historial:** botón «← Volver al inicio» arriba (útil en ordenador).
- **Gastos:** orden Fecha · Categoría · Concepto · Importe · IVA · Método · Notas (2 por fila). IVA es un botón (verde y «SÍ» al pulsarlo). Si la categoría es Gasolina, Concepto muestra Vivaro/Boxer/Otros y aparece la Estación (Plenergy, Carrefour, Saladillo, Otros); si es Peaje, muestra San Pedro/Calahonda/Otros. Se guarda en el concepto como «Gasolina · Vivaro · Plenergy» o «Peaje · San Pedro». Las listas están en `REGLAS_CONCEPTO_GASTO` (public/index.html).
- **Alta de cliente (Registro):** la Localidad se elige con botones (Marbella, Puerto Banús, San Pedro, Guadalmina, Cancelada, Estepona, Otros) y rellena el código postal genérico, que sigue siendo editable. «Otros» permite escribir otra localidad. Los códigos están en la lista `ZONAS` de public/registro.js.
- **Método en cobros y gastos:** en las listas de cobros y gastos (recientes y detalle del dashboard) aparece junto al importe una etiqueta pequeña y difuminada: Banco azul claro, Jorge verde claro, Rodri amarillo claro (`crearInsigniaMetodoDoggy`, public/index.html; colores en el bloque `estilos-insignia-metodo`).
- **Taller (app aparte):** ya no hay botón «Taller» en el inicio. Es una app propia (`public/taller-app.html` + `public/taller.js`, fotos en `public/taller/`, instalable por sí sola con `manifest-taller.json`) y se abre desde el acceso **Taller** de la cabecera, junto a Gestión, Registro y Facturas, dentro de la propia app (en un marco, igual que Facturas). También se puede abrir suelta en `/taller-app` y usar «Instalar app» desde ahí. Comparte el inicio de sesión con la app principal (mismo dominio). Si algún día quieres publicarla como proyecto aparte en Vercel, pon su dirección en `TALLER_URL` de `public/config.js`. El botón atrás del móvil retrocede dentro del Taller (ficha → lista; formulario → repuestos → lista) y desde la lista vuelve al inicio. Lista de vehículos con matrícula (editable desde la ficha), reparaciones/mantenimiento con pieza + mano de obra (suma automática) o total directo, historial por vehículo y pestaña Repuestos (por vehículo, con referencia, enlace de compra y foto). **Antes de usarlo, ejecutar una vez `db/migracion_taller.sql` en Supabase > SQL Editor.** Las matrículas del SQL son de ejemplo (0000 AAA…): se cambian desde la app. Los datos del Taller no entran todavía en la exportación a Excel.

- **Historial por clientes:** la lista es por cliente y muestra sus perros entre paréntesis: «Antonio (Lumi)», «Paula (Bruno-Twix)». Se puede buscar por cliente o por perro. Los clientes **Hotel …** no salen en la lista ni suman en «Pendiente de cobro». Los perros dados de baja (p. ej. Lily) no salen en el nombre, pero sus apuntes siguen en la cuenta del cliente.
- **Cuentas retiradas del Historial:** se ocultan **2 Setters / Hotel 2 Setter**, **Pastores Peluquería** y **Saray x2**. No se toca **Fuett (Rocío)**. Las cuentas ocultas tampoco suman en los totales del Historial.
- **Apuntes del Historial:** al entrar en un cliente se ven todos sus apuntes, del más nuevo al más antiguo, **de 100 en 100** (botón «Ver 100 más»). Al pulsar un apunte se abre una ventana para **modificar** (fecha, importe y, en pagos, método) o **eliminar** el apunte. Ya no hay resúmenes plegados por meses. Si un pago ya entró en un cierre de caja, la ventana lo avisa: el cierre no se recalcula.
- **Precio de guardería desde una fecha** (`public/precios.js`): en Registro > ficha del perro, panel «Precio de guardería por fechas» > «Cambiar precio desde una fecha». Se elige el nuevo precio y el día: se corrigen las guarderías ya registradas de ese perro desde ese día (hasta el siguiente cambio, si lo hay), sin tocar días anteriores, cortesías ni otros servicios. Si la fecha es futura, queda programado y los días nuevos usan el precio nuevo al llegar esa fecha. Repetir la misma fecha corrige el precio. **Antes de usarlo, ejecutar una vez `db/migracion_precio_desde_fecha.sql` en Supabase > SQL Editor.** Esta tabla no entra todavía en la exportación a Excel.
- **Historial:** al entrar en un cliente la pantalla sale siempre arriba del todo. Tras modificar o eliminar un apunte vuelve a la posición en que estaba.
- **Facturas:** se precarga en segundo plano a los 2,5 s de abrir la app, así que al pulsar «Facturas» se abre al instante.
