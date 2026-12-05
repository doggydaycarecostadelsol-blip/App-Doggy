/* Recibe la foto/PDF del pasaporte desde la app y la guarda en una carpeta de Google Drive.
 *
 * INSTALACIÓN (una sola vez, con la cuenta de Google donde quieres los archivos):
 *  1. En Drive crea una carpeta (p. ej. "Pasaportes Doggy"). Abre la carpeta: el ID es lo que va
 *     al final de la dirección  drive.google.com/drive/folders/<ESTE_ID>
 *  2. Entra en script.google.com > Nuevo proyecto, pega este código y rellena CARPETA_ID y TOKEN.
 *  3. Implementar > Nueva implementación > tipo "Aplicación web":
 *       Ejecutar como: Yo      ·      Quién tiene acceso: Cualquier usuario
 *     Autoriza los permisos de Drive cuando los pida.
 *  4. Copia la dirección que termina en /exec y ponla en public/config.js como PASAPORTES_URL.
 *     Pon también en config.js el mismo TOKEN como PASAPORTES_TOKEN.
 *  (Versión con «borrar»: permite quitar un pasaporte desde la app y lo manda a la papelera de Drive.)
 *  Si cambias este código, hay que crear una "Nueva versión" de la implementación para que se aplique.
 */
const CARPETA_ID = "PON_AQUI_EL_ID_DE_LA_CARPETA";
const TOKEN = "PON_AQUI_UNA_CLAVE_LARGA_INVENTADA";

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.token !== TOKEN) return salida({ ok: false, error: "No autorizado" });
    if (d.accion === "borrar") return borrar(d.id);
    if (["image/jpeg", "application/pdf"].indexOf(d.mime) < 0 || !d.data) return salida({ ok: false, error: "Archivo no válido" });
    const hoy = Utilities.formatDate(new Date(), "Europe/Madrid", "yyyy-MM-dd");
    const limpio = function (t) { return String(t || "").replace(/[\\/:*?"<>|]/g, " ").trim(); };
    const ext = d.mime === "application/pdf" ? "pdf" : "jpg";
    const nombre = "Pasaporte - " + limpio(d.perro) + (d.cliente ? " (" + limpio(d.cliente) + ")" : "") + " - " + hoy + "." + ext;
    const blob = Utilities.newBlob(Utilities.base64Decode(d.data), d.mime, nombre);
    const archivo = DriveApp.getFolderById(CARPETA_ID).createFile(blob);
    return salida({ ok: true, url: archivo.getUrl(), id: archivo.getId() });
  } catch (err) {
    return salida({ ok: false, error: String(err) });
  }
}

/* Manda a la papelera un pasaporte. Solo si el archivo está dentro de la carpeta de pasaportes. */
function borrar(id) {
  if (!/^[\w-]+$/.test(String(id || ""))) return salida({ ok: false, error: "Id no válido" });
  const archivo = DriveApp.getFileById(id);
  const carpeta = DriveApp.getFolderById(CARPETA_ID);
  let dentro = false;
  const padres = archivo.getParents();
  while (padres.hasNext()) { if (padres.next().getId() === carpeta.getId()) { dentro = true; break; } }
  if (!dentro) return salida({ ok: false, error: "El archivo no está en la carpeta de pasaportes" });
  archivo.setTrashed(true);
  return salida({ ok: true });
}

function salida(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
