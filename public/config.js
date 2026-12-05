// Rellena estos dos valores con los de tu proyecto de Supabase
// (Project Settings > API). La clave "anon" es pública por diseño:
// la seguridad real la dan las políticas de la base de datos y el inicio de sesión.
window.DOGGY_CONFIG = {
  SUPABASE_URL: "https://mupqpwvyxsrsrrqnxfge.supabase.co",
  // Dirección de la app nueva de Facturas (proyecto doggy-facturas en Vercel).
  // La app antigua de Google sigue accesible desde el botón "Correo y Drive" dentro de Facturas.
  FACTURAS_URL: "https://facturas-doggy.vercel.app/",
  // Facturas se abre en su propia pestaña. Para verla dentro de esta app (en un marco), pon FACTURAS_MODO: "dentro"
  FACTURAS_MODO: "pestana",
  // (Opcional) Dirección de la app de Taller. Si no lo pones, se usa la que va incluida en esta misma web (taller-app).
  // Solo hace falta si algún día publicas el Taller como un proyecto aparte en Vercel.
  // TALLER_URL: "https://tu-taller.vercel.app/",
  // Dirección /exec del script que guarda los pasaportes en Drive (ver tools/apps-script-pasaportes.gs)
  PASAPORTES_URL: "https://script.google.com/macros/s/AKfycbyYi-osR-Ow0h-sVhaMEZ2tA3xd45FuDA-rP2xPxTvSxSxh_vMwBfEHRFWbwPqc7cGo/exec",
  // Misma clave que pusiste en el script (evita que cualquiera con la dirección pueda subir archivos)
  PASAPORTES_TOKEN: "Doggy24112026",
  SUPABASE_ANON_KEY: "sb_publishable_8YB4gwe1Zv8q6ThjYryj9g_O9wSNMFa"
};
