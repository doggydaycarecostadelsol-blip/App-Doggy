# Facturas Doggy Day Care

Aplicación independiente de facturas conectada al mismo proyecto Supabase que DOGGY.

## Publicación

Sube el contenido de esta carpeta al repositorio privado `doggy-facturas` y conecta el repositorio a Vercel.

La aplicación nueva gestiona consulta, búsqueda, totales, altas, edición y eliminación en Supabase. El botón **Correo y Drive** mantiene acceso a la aplicación anterior para la entrada desde Gmail, preparación de documentos, envío a gestoría y operaciones específicas de Google Drive mientras se completa su integración.

## Teclado del móvil

Al rellenar una factura con el teclado abierto, la pantalla deja un hueco debajo del formulario y sube la casilla que estás
escribiendo a la parte de arriba, así que se llega a todas las casillas (hasta Categoría, Foto o PDF y el botón Guardar) sin cerrar el teclado.
El código está en el segundo bloque `<script>` de `index.html` (estilo `#app-viewport.con-teclado`).

## Preparar trimestre para la gestoría

1. Abre **Preparar trimestre**, elige año y trimestre y añade, si quieres, los extractos u otros documentos.
2. Pulsa **Revisar trimestre**. Comprueba el número de facturas, la base imponible, el IVA y el total.
3. Pulsa **Preparar ZIP** y luego **Descargar ZIP**. Adjunta ese archivo en tu correo habitual.

La selección utiliza la fecha de factura. Cada fila del XLSX identifica exactamente un PDF de la carpeta `Facturas`.
Los demás documentos están en `Documentos adicionales` y no se incluyen en el recuento ni en los importes.
La descarga se genera en el navegador usando tu sesión y el Supabase actual. No necesita Apps Script, un proveedor de correo,
variables nuevas en Vercel ni SQL. El archivo completo admite hasta 120 MB. El límite de adjuntos depende del correo
que utilices.

### Incorporar un PDF antiguo

Si el trimestre muestra una factura pendiente, abre su enlace antiguo de Drive y descarga el PDF.
Selecciona ese archivo en la propia fila pendiente de **Preparar trimestre**. Se guarda en Supabase y se vincula a la
factura existente sin modificar su fecha ni sus importes. La copia de Drive permanece donde estaba.
Si el documento está disponible en otro sitio, también puedes seleccionar directamente el PDF desde tu ordenador.
Una vez incorporado podrás descargarlo en futuros trimestres desde esta app, con tu sesión habitual.

### Publicación

Sube el contenido de este ZIP a la raíz del repositorio de Facturas. Si llegaste a subir la edición anterior con envío
automático, elimina sus archivos `api/gestoria.js` y `google/GestoriaVercel.gs` del repositorio al publicar esta edición.
