/* Doggy Day Care · TALLER
 * Vehículos (con matrícula), reparaciones/mantenimiento por vehículo y repuestos con enlaces de compra.
 * Tablas: vehiculos, taller_visitas, taller_trabajos, repuestos (ver db/migracion_taller.sql).
 *
 * Es una APP APARTE: vive en taller-app.html (se puede instalar sola) y la app principal la muestra dentro de un
 * marco desde el acceso «Taller» de la cabecera, igual que Facturas. Al cargar taller-app.html se abre sola.
 * Expone window.DoggyTaller { abrir, cerrar, atras, abierto }. atras() devuelve true si ha retrocedido un paso
 * dentro del Taller y false si ya está en la primera pantalla (entonces decide quien lo contiene).
 */
(function () {
  "use strict";

  var C = window.DoggyCore;
  var sb = C && C.sb;
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var CANTIDADES = ["1 unidad", "2 unidades", "4 unidades", "1 juego", "1 L", "5 L", "6 L"];
  var PARAMETROS_GASTO = new URL(window.location.href).searchParams;
  var INTEGRACION_GASTO = PARAMETROS_GASTO.get("modo") === "gasto";

  var E = {
    pantalla: "lista",        // lista | repuestos | ficha | repuestoForm
    vehiculos: [],
    vehiculoId: null,
    visitas: [],
    talleres: [],
    orden: "desc",
    abierta: null,            // visita desplegada en el historial
    form: null,               // formulario de visita
    editandoVisita: null,
    editVeh: false,
    repuestos: [],
    cargadoRep: false,
    filtroVeh: "todos",
    busqueda: "",
    rep: null,                // formulario de repuesto
    repLectura: false,        // true = ficha del repuesto solo para ver (hay que pulsar Editar)
    visorFoto: "",            // foto abierta a pantalla completa
    repEditId: null,
    cargando: false,
    error: ""
  };

  function $(id) { return document.getElementById(id); }
  function esc(t) {
    return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function hoyIso() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /* ---------- números e importes ---------- */
  function num(v) {
    var s = String(v == null ? "" : v).replace(/[€\s]/g, "");
    if (!s) return null;
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : null;
  }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmt(n) {
    return r2(n).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  }
  function fmtIn(n) { return r2(n).toFixed(2).replace(".", ","); }
  function fmtKm(n) { return n == null || n === "" ? "" : Number(n).toLocaleString("es-ES") + " km"; }
  function fechaCorta(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? m[3] + " " + MESES[+m[2] - 1] + " " + m[1] : "";
  }
  function tituloVeh(v) { return v ? v.nombre + (v.anio ? " · " + v.anio : "") : ""; }
  function vehiculo(id) { return E.vehiculos.filter(function (v) { return v.id === id; })[0] || null; }

  /* total de una línea de trabajo: suma pieza + mano de obra salvo que se haya escrito el total a mano */
  function recalcularLinea(t) {
    if (t.manual) return;
    var p = num(t.pieza), m = num(t.mano);
    t.total = p == null && m == null ? "" : fmtIn((p || 0) + (m || 0));
  }
  function totales(trabajos) {
    var p = 0, m = 0, t = 0;
    trabajos.forEach(function (x) { p += num(x.pieza) || 0; m += num(x.mano) || 0; t += num(x.total) || 0; });
    return { piezas: r2(p), mano: r2(m), total: r2(t) };
  }
  function lineaVacia() { return { desc: "", pieza: "", mano: "", total: "", manual: false }; }
  function formVacio() {
    var linea = lineaVacia();
    if (INTEGRACION_GASTO) {
      linea.desc = PARAMETROS_GASTO.get("concepto") || "";
      var total = num(PARAMETROS_GASTO.get("total"));
      if (total != null) { linea.total = fmtIn(total); linea.manual = true; }
    }
    return { fecha: PARAMETROS_GASTO.get("fecha") || hoyIso(), km: "", taller: "", trabajos: [linea] };
  }
  function repVacio(vehId) {
    return { vehiculo_id: vehId || "", nombre: "", marca: "", referencia: "", especificacion: "",
      cantidad: "", precio: "", enlace: "", observaciones: "", foto: "" };
  }

  /* ---------- datos ---------- */
  function chk(res) {
    if (res && res.error) throw new Error(res.error.message || "Error de base de datos.");
    return res ? res.data : null;
  }
  function mensajeError(e) {
    var t = String(e && e.message || e || "");
    if (/does not exist|schema cache|Could not find|relation/i.test(t)) {
      return "Faltan las tablas del Taller en la base de datos. Ejecuta una vez db/migracion_taller.sql en Supabase > SQL Editor.";
    }
    return t || "No se pudo completar la operación.";
  }
  async function cargarVehiculos() {
    E.cargando = true; E.error = ""; pintar();
    try {
      await C.asegurarSesion();
      E.vehiculos = chk(await sb.from("vehiculos").select("*").order("orden")) || [];
      var visitaId = PARAMETROS_GASTO.get("visita_id");
      if (INTEGRACION_GASTO && visitaId) {
        var anteriores = chk(await sb.from("taller_visitas").select("*").eq("id", visitaId).limit(1)) || [];
        if (anteriores[0]) {
          E.vehiculoId = anteriores[0].vehiculo_id;
          E.pantalla = "ficha";
          E.cargando = false;
          await cargarVisitas();
          editarVisita(visitaId);
          return;
        }
      }
    } catch (e) { E.error = mensajeError(e); }
    E.cargando = false; pintar();
  }
  async function cargarVisitas() {
    E.cargando = true; E.error = ""; pintar();
    try {
      await C.asegurarSesion();
      var visitas = chk(await sb.from("taller_visitas").select("*").eq("vehiculo_id", E.vehiculoId)
        .order("fecha", { ascending: false })) || [];
      var ids = visitas.map(function (v) { return v.id; });
      var trabajos = ids.length ? (chk(await sb.from("taller_trabajos").select("*").in("visita_id", ids).order("orden")) || []) : [];
      visitas.forEach(function (v) {
        v.trabajos = trabajos.filter(function (t) { return t.visita_id === v.id; });
      });
      E.visitas = visitas;
      var todas = chk(await sb.from("taller_visitas").select("taller").limit(500)) || [];
      var vistos = {};
      E.talleres = todas.map(function (x) { return String(x.taller || "").trim(); }).filter(function (t) {
        if (!t || vistos[t.toLowerCase()]) return false;
        vistos[t.toLowerCase()] = true; return true;
      });
    } catch (e) { E.error = mensajeError(e); }
    E.cargando = false; pintar();
  }
  async function cargarRepuestos() {
    E.cargando = true; E.error = ""; pintar();
    try {
      await C.asegurarSesion();
      E.repuestos = chk(await sb.from("repuestos").select("*").order("creado", { ascending: false })) || [];
      E.cargadoRep = true;
    } catch (e) { E.error = mensajeError(e); }
    E.cargando = false; pintar();
  }

  /* ---------- avisos ---------- */
  var tAviso = null;
  function aviso(texto) {
    var el = $("tlAviso");
    if (!el) return;
    el.textContent = texto; el.hidden = false;
    clearTimeout(tAviso);
    tAviso = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ---------- pintado ---------- */
  function titulo() {
    if (E.pantalla === "ficha") return tituloVeh(vehiculo(E.vehiculoId));
    if (E.pantalla === "repuestoForm") return !E.repEditId ? "Nuevo repuesto" : (E.repLectura ? "Repuesto" : "Editar repuesto");
    return "Taller 🔧";
  }
  function pintar() {
    var cont = $("tlContenido");
    if (!cont) return;
    $("tlTitulo").textContent = titulo();
    $("tlAtras").hidden = E.pantalla === "lista";
    var html = "";
    if (E.error) {
      html = '<div class="tl-error">' + esc(E.error) + '<button type="button" data-acc="reintentar">Reintentar</button></div>';
    } else if (E.cargando && !E.vehiculos.length) {
      html = '<p class="tl-vacio">Cargando…</p>';
    } else if (E.pantalla === "lista") html = htmlLista();
    else if (E.pantalla === "repuestos") html = htmlRepuestos();
    else if (E.pantalla === "ficha") html = htmlFicha();
    else if (E.pantalla === "repuestoForm") html = htmlRepuestoForm();
    cont.innerHTML = html;
  }
  function htmlTabs() {
    return '<div class="tl-tabs" role="tablist">' +
      '<button type="button" role="tab" data-acc="tab" data-v="lista" class="' + (E.pantalla === "lista" ? "on" : "") + '">🚗 Vehículos</button>' +
      '<button type="button" role="tab" data-acc="tab" data-v="repuestos" class="' + (E.pantalla === "repuestos" ? "on" : "") + '">📦 Repuestos</button></div>';
  }
  function imgVeh(v, clase) {
    return '<img class="' + clase + '" src="taller/' + esc(v.id) + '.jpg" alt="' + esc(v.nombre) + '" onerror="this.style.visibility=\'hidden\'">';
  }

  function htmlLista() {
    var h = htmlTabs() + '<h2 class="tl-h2">Selecciona un vehículo</h2>';
    if (!E.vehiculos.length) return h + '<p class="tl-vacio">No hay vehículos.</p>';
    E.vehiculos.forEach(function (v) {
      h += '<button type="button" class="tl-veh" data-acc="veh" data-id="' + esc(v.id) + '">' + imgVeh(v, "tl-veh-img") +
        '<span class="tl-veh-info"><strong>' + esc(tituloVeh(v)) + '</strong>' +
        '<span class="tl-matricula">' + esc(v.matricula || "Sin matrícula") + '</span>' +
        '<small>Ver mantenimiento e historial</small></span><span class="tl-flecha" aria-hidden="true">›</span></button>';
    });
    return h;
  }

  /* ----- ficha del vehículo ----- */
  function htmlLinea(t, i) {
    return '<div class="tl-linea" data-i="' + i + '">' +
      '<div class="tl-linea-desc"><input type="text" data-r="' + i + '" data-f="desc" placeholder="Trabajo realizado" value="' + esc(t.desc) + '" autocomplete="off">' +
      '<button type="button" class="tl-borrar" data-acc="quitarTrabajo" data-i="' + i + '" aria-label="Quitar trabajo">🗑</button></div>' +
      '<div class="tl-linea-imp">' +
      '<label>Pieza<input type="text" inputmode="decimal" data-r="' + i + '" data-f="pieza" placeholder="0,00" value="' + esc(t.pieza) + '"></label>' +
      '<label>Mano de obra<input type="text" inputmode="decimal" data-r="' + i + '" data-f="mano" placeholder="0,00" value="' + esc(t.mano) + '"></label>' +
      '<span class="tl-igual">=</span>' +
      '<label class="tl-lin-total">Total<input type="text" inputmode="decimal" data-r="' + i + '" data-f="total" placeholder="0,00" value="' + esc(t.total) + '"></label>' +
      '</div></div>';
  }
  function htmlTotales(f) {
    var t = totales(f.trabajos);
    return '<div class="tl-tot-caja"><div><span>Total piezas</span><b id="tlTotPiezas">' + fmt(t.piezas) + '</b></div>' +
      '<span class="tl-mas">+</span><div><span>Total mano de obra</span><b id="tlTotMano">' + fmt(t.mano) + '</b></div>' +
      '<span class="tl-igual">=</span><div class="tl-gran"><span>TOTAL</span><b id="tlTotal">' + fmt(t.total) + '</b></div></div>';
  }
  function htmlFicha() {
    var v = vehiculo(E.vehiculoId);
    if (!v) return '<p class="tl-vacio">Vehículo no encontrado.</p>';
    var f = E.form || (E.form = formVacio());
    var edit = !!E.editandoVisita;
    var h = '<div class="tl-cab-veh">' + imgVeh(v, "tl-cab-img") +
      '<span class="tl-matricula tl-matricula-grande">' + esc(v.matricula || "Sin matrícula") + '</span>' +
      (v.detalle ? '<span class="tl-chip-amarillo">' + esc(v.detalle) + '</span>' : "") + '</div>';
    h += '<button type="button" class="tl-enlace" data-acc="editarVeh">✏️ Editar matrícula y datos</button>';
    if (E.editVeh) {
      h += '<div class="tl-tarjeta tl-veh-form" id="tlVehForm">' +
        '<label>Matrícula<input type="text" data-v="matricula" value="' + esc(v.matricula || "") + '" autocapitalize="characters"></label>' +
        '<label>Versión / detalle<input type="text" data-v="detalle" value="' + esc(v.detalle || "") + '" placeholder="Ej. L2H2"></label>' +
        '<label>Año<input type="text" inputmode="numeric" data-v="anio" value="' + esc(v.anio || "") + '"></label>' +
        '<button type="button" class="tl-boton" data-acc="guardarVeh">Guardar datos</button></div>';
    }
    h += '<div class="tl-tarjeta" id="tlFormVisita"><h3>' + (edit ? "Editar visita al taller" : "Añadir reparación o mantenimiento") + '</h3>' +
      '<label class="tl-fila"><span>📅 Fecha</span><input type="date" data-k="fecha" value="' + esc(f.fecha) + '"></label>' +
      '<label class="tl-fila"><span>🏁 Kilómetros</span><input type="text" inputmode="numeric" data-k="km" placeholder="Ej. 148520" value="' + esc(f.km) + '"></label>' +
      '<label class="tl-fila"><span>🔧 Taller o mecánico</span><input type="text" data-k="taller" list="tlTalleres" placeholder="Escribe o elige" value="' + esc(f.taller) + '" autocomplete="off"></label>' +
      '<datalist id="tlTalleres">' + E.talleres.map(function (t) { return '<option value="' + esc(t) + '">'; }).join("") + '</datalist>' +
      '<h3 class="tl-sub">Trabajos realizados</h3><div id="tlLineas">' + f.trabajos.map(htmlLinea).join("") + '</div>' +
      '<button type="button" class="tl-boton-claro" data-acc="masTrabajo">＋ Añadir otro trabajo</button>' +
      '<div id="tlTotales">' + htmlTotales(f) + '</div>' +
      '<p class="tl-nota">Puedes escribir pieza y mano de obra (el total se suma solo) o escribir directamente el total.</p>' +
      '<button type="button" class="tl-boton" data-acc="guardarVisita">💾 ' + (edit ? "Guardar cambios" : "Guardar visita al taller") + '</button>' +
      (edit ? '<button type="button" class="tl-boton-claro" data-acc="cancelarEdicion">Cancelar edición</button>' : "") + '</div>';
    h += '<div class="tl-hist-cab"><h2 class="tl-h2">Historial</h2><select data-acc="orden" aria-label="Orden">' +
      '<option value="desc"' + (E.orden === "desc" ? " selected" : "") + '>Más reciente</option>' +
      '<option value="asc"' + (E.orden === "asc" ? " selected" : "") + '>Más antigua</option></select></div>';
    var lista = E.visitas.slice().sort(function (a, b) {
      return (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0) * (E.orden === "asc" ? 1 : -1);
    });
    if (!lista.length) h += '<p class="tl-vacio">Todavía no hay visitas guardadas.</p>';
    lista.forEach(function (vi) {
      var abierta = E.abierta === vi.id;
      var resumen = vi.trabajos.map(function (t) { return t.descripcion; }).filter(Boolean).join(", ");
      h += '<div class="tl-visita' + (abierta ? " abierta" : "") + '"><button type="button" class="tl-visita-cab" data-acc="verVisita" data-id="' + esc(vi.id) + '">' +
        '<span class="tl-visita-txt"><strong>📅 ' + esc(fechaCorta(vi.fecha)) + (vi.km != null ? " · " + esc(fmtKm(vi.km)) : "") + '</strong>' +
        (vi.taller ? '<small>🔧 ' + esc(vi.taller) + '</small>' : "") +
        (!abierta && resumen ? '<small class="tl-resumen">' + esc(resumen) + '</small>' : "") + '</span>' +
        '<span class="tl-chip-amarillo">' + fmt(vi.total) + '</span><span class="tl-flecha-v">' + (abierta ? "⌃" : "⌄") + '</span></button>';
      if (abierta) {
        h += '<ul class="tl-visita-lista">' + vi.trabajos.map(function (t) {
          return '<li><span>' + esc(t.descripcion || "Trabajo") + '</span><span>' + fmt(t.total) + '</span></li>';
        }).join("") + '</ul><div class="tl-visita-acc">' +
          '<button type="button" class="tl-boton-claro" data-acc="editarVisita" data-id="' + esc(vi.id) + '">✏️ Editar</button>' +
          '<button type="button" class="tl-boton-borrar" data-acc="borrarVisita" data-id="' + esc(vi.id) + '">🗑 Borrar</button></div>';
      }
      h += '</div>';
    });
    return h;
  }

  /* ----- repuestos ----- */
  function repuestosFiltrados() {
    var q = String(E.busqueda || "").toLowerCase().trim();
    return E.repuestos.filter(function (r) {
      if (E.filtroVeh !== "todos" && r.vehiculo_id !== E.filtroVeh) return false;
      if (!q) return true;
      return [r.nombre, r.marca, r.referencia, r.especificacion].join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }
  function urlSegura(u) {
    var t = String(u || "").trim();
    if (!t) return "";
    return /^https?:\/\//i.test(t) ? t : "https://" + t;
  }
  function htmlRepuestos() {
    var h = htmlTabs() + '<h2 class="tl-h2">Repuestos guardados</h2>' +
      '<input type="search" class="tl-buscar" id="tlBuscar" placeholder="🔍 Buscar pieza o referencia" value="' + esc(E.busqueda) + '" autocomplete="off">' +
      '<div class="tl-chips"><button type="button" data-acc="filtro" data-id="todos" class="' + (E.filtroVeh === "todos" ? "on" : "") + '">Todos</button>' +
      E.vehiculos.map(function (v) {
        return '<button type="button" data-acc="filtro" data-id="' + esc(v.id) + '" class="' + (E.filtroVeh === v.id ? "on" : "") + '">' + esc(v.corto || v.nombre) + '</button>';
      }).join("") + '</div>' +
      '<button type="button" class="tl-boton" data-acc="nuevoRep">＋ Añadir repuesto</button>';
    var lista = repuestosFiltrados();
    if (!lista.length) h += '<p class="tl-vacio">' + (E.repuestos.length ? "No hay repuestos con ese filtro." : "Todavía no hay repuestos guardados.") + '</p>';
    lista.forEach(function (r) {
      var v = vehiculo(r.vehiculo_id);
      var sub = [r.marca ? "Marca: " + r.marca : "", r.referencia ? "Referencia: " + r.referencia : "", r.especificacion].filter(Boolean);
      h += '<div class="tl-rep" data-id="' + esc(r.id) + '"><button type="button" class="tl-rep-main" data-acc="editarRep" data-id="' + esc(r.id) + '">' +
        (r.foto ? '<img class="tl-rep-foto" src="' + esc(r.foto) + '" alt="">' : '<span class="tl-rep-foto tl-rep-sin">🔩</span>') +
        '<span class="tl-rep-txt"><span class="tl-chip-veh">🚗 ' + esc(v ? tituloVeh(v) : "Vehículo") + '</span>' +
        '<strong>' + esc(r.nombre) + '</strong>' +
        sub.map(function (s) { return '<small>' + esc(s) + '</small>'; }).join("") +
        (r.cantidad ? '<small>Cantidad: ' + esc(r.cantidad) + '</small>' : "") +
        (r.precio != null ? '<small>Última compra: ' + fmt(r.precio) + '</small>' : "") +
        (r.marca ? '<span class="tl-chip-amarillo tl-chip-marca">🏷 Marca guardada</span>' : "") + '</span></button>' +
        '<div class="tl-rep-acc">' +
        (r.referencia ? '<button type="button" class="tl-boton-borde" data-acc="copiarRef" data-id="' + esc(r.id) + '">📋 Copiar referencia</button>' : "") +
        (urlSegura(r.enlace) ? '<a class="tl-boton-borde" href="' + esc(urlSegura(r.enlace)) + '" target="_blank" rel="noopener noreferrer">↗ Abrir enlace</a>' : "") +
        '</div></div>';
    });
    return h;
  }
  function htmlRepuestoForm() {
    var r = E.rep || (E.rep = repVacio());
    var lec = !!(E.repEditId && E.repLectura);          // solo lectura hasta pulsar Editar
    var enlace = urlSegura(r.enlace);
    var h = '<div class="tl-tarjeta tl-rep-form' + (lec ? ' tl-rep-lectura' : '') + '" id="tlFormRepuesto">';
    if (lec) h += '<button type="button" class="tl-boton" data-acc="editarRepAhora">✏️ Editar</button>';
    h += '<fieldset class="tl-campos"' + (lec ? ' disabled' : '') + '>' +
      '<label>Vehículo compatible<select data-k="vehiculo_id">' +
      '<option value="">Elige un vehículo</option>' + E.vehiculos.map(function (v) {
        return '<option value="' + esc(v.id) + '"' + (r.vehiculo_id === v.id ? " selected" : "") + '>' + esc(tituloVeh(v)) + '</option>';
      }).join("") + '</select></label>' +
      '<label>Nombre de la pieza<input type="text" data-k="nombre" placeholder="Ej. Pastillas de freno delanteras" value="' + esc(r.nombre) + '"></label>' +
      '<div class="tl-dos"><label>Marca<input type="text" data-k="marca" value="' + esc(r.marca) + '"></label>' +
      '<label>Referencia<input type="text" data-k="referencia" value="' + esc(r.referencia) + '" autocapitalize="characters"></label></div>' +
      '<label>Especificación o medida<input type="text" data-k="especificacion" placeholder="Ej. Eje delantero" value="' + esc(r.especificacion) + '"></label>' +
      '<div class="tl-dos"><label>Cantidad necesaria<input type="text" data-k="cantidad" list="tlCantidades" placeholder="Ej. 1 juego" value="' + esc(r.cantidad) + '" autocomplete="off"></label>' +
      '<label>Precio última compra<input type="text" inputmode="decimal" data-k="precio" placeholder="0,00 €" value="' + esc(r.precio) + '"></label></div>' +
      '<datalist id="tlCantidades">' + CANTIDADES.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + '</datalist>' +
      '<label>Enlace de compra<input type="url" data-k="enlace" placeholder="https://..." value="' + esc(r.enlace) + '" autocapitalize="none"></label>' +
      '<label>Observaciones<textarea data-k="observaciones" rows="3" placeholder="Ej. Comprobar compatibilidad por bastidor antes de pedir">' + esc(r.observaciones) + '</textarea></label>' +
      '</fieldset>';
    if (lec && enlace) h += '<a class="tl-boton-borde" href="' + esc(enlace) + '" target="_blank" rel="noopener noreferrer">↗ Abrir enlace</a>';
    // la foto va fuera del bloque de campos para poder abrirla también en modo lectura
    if (r.foto) {
      h += '<div class="tl-foto-prev"><button type="button" class="tl-foto-abrir" data-acc="verFoto" aria-label="Ver la foto en grande">' +
        '<img src="' + esc(r.foto) + '" alt="Foto del repuesto"><span class="tl-foto-lupa" aria-hidden="true">🔍 Ver</span></button>' +
        (lec ? "" : '<button type="button" class="tl-boton-borde" data-acc="quitarFoto">Quitar foto</button>') + '</div>';
    }
    if (!lec) {
      h += '<label class="tl-boton-claro tl-foto-btn">📷 ' + (r.foto ? "Cambiar foto" : "Añadir foto") + '<input type="file" id="tlFoto" accept="image/*" hidden></label>' +
        '<button type="button" class="tl-boton" data-acc="guardarRep"' + (r.procesandoFoto ? ' disabled>Cargando foto…' : '>Guardar repuesto') + '</button>' +
        (E.repEditId ? '<button type="button" class="tl-boton-claro" data-acc="cancelarRep">Cancelar edición</button>' : "") +
        (E.repEditId ? '<button type="button" class="tl-boton-borrar" data-acc="borrarRep">🗑 Eliminar repuesto</button>' : "");
    }
    return h + '<p class="tl-aviso-nota">⚠️ Guarda siempre la referencia. Los enlaces de compra pueden cambiar o desaparecer.</p></div>';
  }

  /* visor de foto a pantalla completa */
  function abrirVisor(src) {
    cerrarVisor();
    var v = document.createElement("div");
    v.id = "tlVisor"; v.className = "tl-visor"; v.setAttribute("data-acc", "cerrarFoto"); v.setAttribute("role", "dialog");
    v.innerHTML = '<button type="button" class="tl-visor-x" data-acc="cerrarFoto" aria-label="Cerrar">×</button><img alt="Foto del repuesto">';
    v.querySelector("img").src = src;
    $("tlVista").appendChild(v);
    E.visorFoto = src;
  }
  function cerrarVisor() {
    var v = $("tlVisor");
    if (v) v.remove();
    E.visorFoto = "";
  }

  /* ---------- acciones ---------- */
  function actualizarLineaDom(i) {
    var f = E.form, t = f.trabajos[i];
    var fila = document.querySelector('#tlLineas .tl-linea[data-i="' + i + '"] input[data-f="total"]');
    if (fila && document.activeElement !== fila) fila.value = t.total;
    var caja = $("tlTotales");
    if (caja) caja.innerHTML = htmlTotales(f);
  }
  function alEscribir(e) {
    var el = e.target;
    if (!el || !el.dataset) return;
    if (el.id === "tlBuscar") { E.busqueda = el.value; refrescarListaRepuestos(); return; }
    if (el.dataset.r !== undefined && E.form) {            // línea de trabajo
      var i = +el.dataset.r, t = E.form.trabajos[i], campo = el.dataset.f;
      if (!t) return;
      if (campo === "desc") { t.desc = el.value; return; }
      if (campo === "total") {
        t.total = el.value;
        t.manual = el.value.trim() !== "";
        if (!t.manual) recalcularLinea(t);
      } else {
        t[campo] = el.value;
        t.manual = false;
        recalcularLinea(t);
      }
      actualizarLineaDom(i);
      return;
    }
    var cont = el.closest ? el.closest("#tlFormVisita, #tlFormRepuesto") : null;
    if (!cont || !el.dataset.k) return;
    if (cont.id === "tlFormVisita") E.form[el.dataset.k] = el.value;
    else E.rep[el.dataset.k] = el.value;
  }
  function refrescarListaRepuestos() {
    // solo repinta si estamos en la lista y conserva el foco del buscador
    var enfocado = document.activeElement && document.activeElement.id === "tlBuscar";
    var pos = enfocado ? document.activeElement.selectionStart : 0;
    pintar();
    if (enfocado && $("tlBuscar")) { $("tlBuscar").focus(); try { $("tlBuscar").setSelectionRange(pos, pos); } catch (x) { /* sin soporte */ } }
  }

  async function guardarVisita() {
    var f = E.form;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha || "")) { aviso("Elige la fecha."); return; }
    var filas = f.trabajos.filter(function (t) { return t.desc.trim() || num(t.total) || num(t.pieza) || num(t.mano); });
    if (!filas.length) { aviso("Añade al menos un trabajo."); return; }
    var kmN = String(f.km || "").replace(/\D/g, "");
    var total = 0;
    var trabajos = filas.map(function (t, i) {
      var tt = r2(num(t.total) || 0); total += tt;
      return { descripcion: t.desc.trim(), pieza: num(t.pieza) == null ? null : r2(num(t.pieza)),
        mano_obra: num(t.mano) == null ? null : r2(num(t.mano)), total: tt, orden: i };
    });
    var fila = { vehiculo_id: E.vehiculoId, fecha: f.fecha, km: kmN ? parseInt(kmN, 10) : null,
      taller: f.taller.trim() || null, total: r2(total) };
    try {
      await C.asegurarSesion();
      var id = E.editandoVisita;
      if (id) {
        chk(await sb.from("taller_visitas").update(fila).eq("id", id));
        chk(await sb.from("taller_trabajos").delete().eq("visita_id", id));
      } else {
        var creada = chk(await sb.from("taller_visitas").insert(fila).select().single());
        id = creada.id;
      }
      trabajos.forEach(function (t) { t.visita_id = id; });
      chk(await sb.from("taller_trabajos").insert(trabajos));
      aviso(E.editandoVisita ? "Cambios guardados" : "Visita guardada");
      if (new URL(window.location.href).searchParams.get("modo") === "gasto" && window.parent !== window) {
        window.parent.postMessage({ tipo: "doggy-taller-guardado", visitaId: id, vehiculoId: E.vehiculoId, total: r2(total) }, window.location.origin);
      }
      E.editandoVisita = null; E.form = formVacio(); E.abierta = id;
      await cargarVisitas();
    } catch (e) { aviso("Error: " + mensajeError(e)); }
  }
  function editarVisita(id) {
    var vi = E.visitas.filter(function (x) { return x.id === id; })[0];
    if (!vi) return;
    E.editandoVisita = id;
    E.form = { fecha: vi.fecha, km: vi.km == null ? "" : String(vi.km), taller: vi.taller || "",
      trabajos: vi.trabajos.map(function (t) {
        var p = t.pieza, m = t.mano_obra;
        var auto = (p != null || m != null) && Math.abs((Number(p) || 0) + (Number(m) || 0) - Number(t.total)) < 0.005;
        return { desc: t.descripcion || "", pieza: p == null ? "" : fmtIn(p), mano: m == null ? "" : fmtIn(m),
          total: fmtIn(t.total), manual: !auto };
      }) };
    if (!E.form.trabajos.length) E.form.trabajos.push(lineaVacia());
    pintar();
    var cab = $("tlFormVisita");
    if (cab) cab.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function borrarVisita(id) {
    if (!window.confirm("¿Borrar esta visita al taller?")) return;
    try {
      await C.asegurarSesion();
      chk(await sb.from("taller_visitas").delete().eq("id", id));
      if (E.editandoVisita === id) { E.editandoVisita = null; E.form = formVacio(); }
      aviso("Visita borrada");
      await cargarVisitas();
    } catch (e) { aviso("Error: " + mensajeError(e)); }
  }
  async function guardarVehiculo() {
    var cont = $("tlVehForm");
    if (!cont) return;
    var val = function (k) { return cont.querySelector('[data-v="' + k + '"]').value.trim(); };
    var anio = val("anio").replace(/\D/g, "");
    var datos = { matricula: val("matricula").toUpperCase() || null, detalle: val("detalle") || null,
      anio: anio ? parseInt(anio, 10) : null };
    try {
      await C.asegurarSesion();
      chk(await sb.from("vehiculos").update(datos).eq("id", E.vehiculoId));
      var v = vehiculo(E.vehiculoId);
      Object.keys(datos).forEach(function (k) { v[k] = datos[k]; });
      E.editVeh = false; aviso("Datos guardados"); pintar();
    } catch (e) { aviso("Error: " + mensajeError(e)); }
  }

  /* repuestos */
  async function guardarRepuesto() {
    var r = E.rep;
    if (!r || r.procesandoFoto) return;
    if (!r.vehiculo_id) { aviso("Elige el vehículo."); return; }
    if (!String(r.nombre || "").trim()) { aviso("Escribe el nombre de la pieza."); return; }
    var precio = num(r.precio);
    var fila = {
      vehiculo_id: r.vehiculo_id, nombre: r.nombre.trim(), marca: String(r.marca || "").trim() || null,
      referencia: String(r.referencia || "").trim() || null, especificacion: String(r.especificacion || "").trim() || null,
      cantidad: String(r.cantidad || "").trim() || null, precio: precio == null ? null : r2(precio),
      enlace: String(r.enlace || "").trim() || null, observaciones: String(r.observaciones || "").trim() || null,
      foto: r.foto || null
    };
    try {
      await C.asegurarSesion();
      if (E.repEditId) chk(await sb.from("repuestos").update(fila).eq("id", E.repEditId));
      else chk(await sb.from("repuestos").insert(fila));
      aviso("Repuesto guardado");
      E.rep = null; E.repEditId = null; E.pantalla = "repuestos";
      await cargarRepuestos();
    } catch (e) { aviso("Error: " + mensajeError(e)); }
  }
  async function borrarRepuesto() {
    if (!E.repEditId || !window.confirm("¿Eliminar este repuesto?")) return;
    try {
      await C.asegurarSesion();
      chk(await sb.from("repuestos").delete().eq("id", E.repEditId));
      aviso("Repuesto eliminado");
      E.rep = null; E.repEditId = null; E.pantalla = "repuestos";
      await cargarRepuestos();
    } catch (e) { aviso("Error: " + mensajeError(e)); }
  }
  function copiarReferencia(id) {
    var r = E.repuestos.filter(function (x) { return x.id === id; })[0];
    if (!r || !r.referencia) return;
    var listo = function () { aviso("Referencia copiada: " + r.referencia); };
    var respaldo = function () {
      var t = document.createElement("textarea");
      t.value = r.referencia; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); listo(); } catch (x) { aviso("No se pudo copiar."); }
      t.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.referencia).then(listo, respaldo);
    else respaldo();
  }
  /* Convierte a JPEG con fondo blanco para conservar la visibilidad de las imágenes transparentes. */
  async function reducirFoto(archivo) {
    var url = URL.createObjectURL(archivo);
    try {
      var img = new Image();
      await new Promise(function (ok, ko) {
        img.onload = ok;
        img.onerror = function () { ko(new Error("No se pudo abrir la foto. Prueba con un archivo JPG o PNG.")); };
        img.src = url;
      });
      var ancho = img.naturalWidth, alto = img.naturalHeight;
      if (!ancho || !alto) throw new Error("La foto está vacía.");
      var k = Math.min(1, 768 / Math.max(ancho, alto));
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(ancho * k));
      canvas.height = Math.max(1, Math.round(alto * k));
      var ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No se pudo preparar la foto. Prueba con otro navegador.");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      var foto = canvas.toDataURL("image/jpeg", 0.82);
      if (!foto.startsWith("data:image/jpeg;base64,")) throw new Error("No se pudo guardar la foto.");
      return foto;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function alElegirFoto(e) {
    var archivo = e.target.files && e.target.files[0], repuesto = E.rep;
    if (!archivo || !repuesto) return;
    var operacion = Symbol();
    repuesto.procesandoFoto = operacion;
    var guardar = $("tlFormRepuesto").querySelector('[data-acc="guardarRep"]');
    guardar.disabled = true;
    guardar.textContent = "Cargando foto…";
    try {
      var foto = await reducirFoto(archivo);
      if (E.rep === repuesto && repuesto.procesandoFoto === operacion) repuesto.foto = foto;
    } catch (x) {
      if (E.rep === repuesto && repuesto.procesandoFoto === operacion) aviso(x.message);
    } finally {
      if (E.rep === repuesto && repuesto.procesandoFoto === operacion) {
        repuesto.procesandoFoto = null;
        pintar();
      }
    }
  }

  function abrirVehiculo(id) {
    E.vehiculoId = id; E.pantalla = "ficha"; E.visitas = []; E.abierta = null;
    E.form = formVacio(); E.editandoVisita = null; E.editVeh = false;
    window.scrollTo({ top: 0 });
    cargarVisitas();
  }
  function abrirFormRepuesto(id) {
    var r = id ? E.repuestos.filter(function (x) { return x.id === id; })[0] : null;
    E.repEditId = r ? r.id : null;
    E.rep = r ? { vehiculo_id: r.vehiculo_id, nombre: r.nombre || "", marca: r.marca || "", referencia: r.referencia || "",
      especificacion: r.especificacion || "", cantidad: r.cantidad || "", precio: r.precio == null ? "" : fmtIn(r.precio),
      enlace: r.enlace || "", observaciones: r.observaciones || "", foto: r.foto || "" }
      : repVacio(E.filtroVeh !== "todos" ? E.filtroVeh : "");
    E.repLectura = !!r;           // un repuesto ya guardado se abre solo para ver
    E.pantalla = "repuestoForm";
    window.scrollTo({ top: 0 });
    pintar();
  }

  function alPulsar(e) {
    var b = e.target.closest ? e.target.closest("[data-acc]") : null;
    if (!b || b.tagName === "SELECT") return;
    var acc = b.dataset.acc, id = b.dataset.id;
    switch (acc) {
      case "reintentar":
        if (E.pantalla === "ficha") cargarVisitas(); else if (E.pantalla === "repuestos") cargarRepuestos(); else cargarVehiculos();
        break;
      case "tab":
        E.pantalla = b.dataset.v; E.error = "";
        if (E.pantalla === "repuestos" && !E.cargadoRep) cargarRepuestos(); else pintar();
        break;
      case "veh": abrirVehiculo(id); break;
      case "editarVeh": E.editVeh = !E.editVeh; pintar(); break;
      case "guardarVeh": guardarVehiculo(); break;
      case "masTrabajo": E.form.trabajos.push(lineaVacia()); pintar(); break;
      case "quitarTrabajo":
        E.form.trabajos.splice(+b.dataset.i, 1);
        if (!E.form.trabajos.length) E.form.trabajos.push(lineaVacia());
        pintar(); break;
      case "guardarVisita": guardarVisita(); break;
      case "cancelarEdicion": E.editandoVisita = null; E.form = formVacio(); pintar(); break;
      case "verVisita": E.abierta = E.abierta === id ? null : id; pintar(); break;
      case "editarVisita": editarVisita(id); break;
      case "borrarVisita": borrarVisita(id); break;
      case "filtro": E.filtroVeh = id; pintar(); break;
      case "nuevoRep": abrirFormRepuesto(null); break;
      case "editarRep": abrirFormRepuesto(id); break;
      case "copiarRef": copiarReferencia(id); break;
      case "editarRepAhora": E.repLectura = false; pintar(); break;
      case "cancelarRep": abrirFormRepuesto(E.repEditId); break;
      case "verFoto": if (E.rep && E.rep.foto) abrirVisor(E.rep.foto); break;
      case "cerrarFoto": cerrarVisor(); break;
      case "quitarFoto": E.rep.procesandoFoto = null; E.rep.foto = ""; pintar(); break;
      case "guardarRep": guardarRepuesto(); break;
      case "borrarRep": borrarRepuesto(); break;
    }
  }
  function alCambiar(e) {
    var el = e.target;
    if (el && el.dataset && el.dataset.acc === "orden") { E.orden = el.value; pintar(); return; }
    if (el && el.id === "tlFoto") alElegirFoto(e);
    if (el && el.dataset && el.dataset.k && el.closest && el.closest("#tlFormRepuesto") && el.tagName === "SELECT") E.rep[el.dataset.k] = el.value;
  }

  /* ---------- navegación ---------- */
  function abierto() { var v = $("tlVista"); return !!v && !v.hidden; }
  function abrir() {
    montar();
    $("tlVista").hidden = false;
    E.pantalla = "lista"; E.error = "";
    window.scrollTo({ top: 0 });
    cargarVehiculos();
  }
  function cerrar() {
    var v = $("tlVista");
    if (v) v.hidden = true;
  }
  /* Un paso atrás dentro del Taller. true = ha retrocedido; false = ya está en la primera pantalla. */
  function atras() {
    if (!abierto()) return false;
    if ($("tlVisor")) { cerrarVisor(); return true; }
    if (E.pantalla === "repuestoForm") { E.pantalla = "repuestos"; E.rep = null; E.repEditId = null; E.repLectura = false; pintar(); window.scrollTo({ top: 0 }); return true; }
    if (E.pantalla === "ficha") { E.pantalla = "lista"; E.editandoVisita = null; pintar(); window.scrollTo({ top: 0 }); return true; }
    if (E.pantalla === "repuestos") { E.pantalla = "lista"; E.error = ""; pintar(); window.scrollTo({ top: 0 }); return true; }
    return false;
  }

  /* ---------- montaje ---------- */
  var CSS = [
    "html,body{margin:0;padding:0;background:#f1f4fa;font-family:system-ui,-apple-system,\"Segoe UI\",Roboto,Arial,sans-serif;}",
    ".tl-vista{background:#f1f4fa;color:#0e1b3d;min-height:100vh;min-height:100dvh;padding-bottom:48px;}",
    ".tl-atras[hidden]{visibility:hidden;display:block;}",
    ".tl-vista[hidden]{display:none!important;}",
    ".tl-barra{display:flex;align-items:center;gap:6px;padding:12px 10px;background:#10224f;color:#fff;}",
    ".tl-atras{flex:none;width:46px;height:46px;border:0;background:transparent;color:#fff;font-size:28px;line-height:1;cursor:pointer;}",
    ".tl-titulo{flex:1;margin:0 46px 0 0;text-align:center;font-size:20px;font-weight:800;color:#fff;}",
    "#tlContenido{padding:14px 12px;}",
    ".tl-vista h2,.tl-vista h3{color:#0e1b3d;}",
    ".tl-h2{margin:16px 0 10px;font-size:22px;font-weight:800;}",
    ".tl-tabs{display:grid;grid-template-columns:1fr 1fr;border:1px solid #cfd6e6;border-radius:14px;background:#fff;overflow:hidden;}",
    ".tl-tabs button{min-height:48px;border:0;background:transparent;color:#0e1b3d;font-size:16px;font-weight:800;cursor:pointer;}",
    ".tl-tabs button.on{background:#e8b84a;}",
    ".tl-veh{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 12px;padding:10px 12px;border:1px solid #e1e6f1;border-radius:18px;background:#fff;color:#0e1b3d;text-align:left;cursor:pointer;box-shadow:0 4px 14px -10px rgba(16,34,79,.5);}",
    ".tl-veh-img{flex:none;width:42%;max-width:190px;height:auto;mix-blend-mode:multiply;}",
    ".tl-veh-info{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:6px;}",
    ".tl-veh-info strong{font-size:18px;line-height:1.15;color:#0e1b3d;}",
    ".tl-veh-info small{font-size:13px;color:#42506e;}",
    ".tl-flecha{flex:none;font-size:30px;color:#0e1b3d;}",
    ".tl-matricula{display:inline-block;padding:5px 14px;border:1px solid #d3dae9;border-radius:10px;background:#f3f5fa;font-size:16px;font-weight:700;letter-spacing:.5px;color:#0e1b3d;}",
    ".tl-matricula-grande{font-size:20px;padding:8px 18px;}",
    ".tl-chip-amarillo{display:inline-block;padding:4px 12px;border-radius:10px;background:#f6dc8a;color:#3b2a00;font-size:15px;font-weight:800;white-space:nowrap;}",
    ".tl-cab-veh{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:4px 2px 10px;}",
    ".tl-cab-img{width:120px;height:auto;mix-blend-mode:multiply;}",
    ".tl-enlace{border:0;background:transparent;color:#1d4ed8;font-size:14px;font-weight:700;padding:6px 2px 10px;cursor:pointer;}",
    ".tl-tarjeta{margin:0 0 14px;padding:14px;border:1px solid #e1e6f1;border-radius:16px;background:#fff;}",
    ".tl-tarjeta h3{margin:0 0 10px;font-size:19px;font-weight:800;}",
    ".tl-tarjeta h3.tl-sub{margin:14px 0 8px;}",
    ".tl-vista label{display:block;font-size:13px;font-weight:700;color:#0e1b3d;}",
    ".tl-vista input,.tl-vista select,.tl-vista textarea{width:100%;min-height:44px;margin-top:4px;padding:8px 10px;border:1px solid #c9d1e3;border-radius:10px;background:#fff;color:#0e1b3d;font:inherit;font-size:15px;box-sizing:border-box;}",
    ".tl-vista textarea{min-height:76px;}",
    ".tl-veh-form label,.tl-rep-form label{margin:0 0 10px;}",
    ".tl-fila{display:grid;grid-template-columns:44% 1fr;align-items:center;gap:8px;margin:0 0 8px;}",
    ".tl-fila input{margin-top:0;}",
    ".tl-linea{margin:0 0 8px;padding:8px;border:1px solid #e1e6f1;border-radius:12px;background:#fafbfe;}",
    ".tl-linea-desc{display:flex;align-items:center;gap:6px;}",
    ".tl-linea-desc input{margin:0;font-weight:700;}",
    ".tl-borrar{flex:none;width:40px;height:40px;border:0;background:transparent;font-size:20px;cursor:pointer;}",
    ".tl-linea-imp{display:grid;grid-template-columns:1fr 1fr auto 1fr;align-items:end;gap:6px;margin-top:6px;}",
    ".tl-linea-imp label{font-size:11px;font-weight:600;color:#42506e;text-align:center;}",
    ".tl-linea-imp input{text-align:center;font-weight:700;padding:6px 4px;}",
    ".tl-lin-total input{background:#f6dc8a;border-color:#e8c45a;}",
    ".tl-igual,.tl-mas{font-size:22px;font-weight:800;color:#0e1b3d;text-align:center;padding-bottom:8px;}",
    ".tl-tot-caja{display:grid;grid-template-columns:1fr auto 1fr auto 1.1fr;align-items:center;gap:6px;margin:12px 0 4px;}",
    ".tl-tot-caja>div{padding:6px 4px;border:1px solid #d3dae9;border-radius:10px;background:#fff;text-align:center;}",
    ".tl-tot-caja span:not(.tl-igual):not(.tl-mas){display:block;font-size:11px;color:#42506e;}",
    ".tl-tot-caja b{display:block;font-size:15px;color:#0e1b3d;}",
    ".tl-tot-caja .tl-gran{background:#f6dc8a;border-color:#e8c45a;}",
    ".tl-tot-caja .tl-gran b{font-size:17px;}",
    ".tl-nota{margin:6px 2px 10px;font-size:12px;color:#5a6684;}",
    ".tl-boton,.tl-boton-claro,.tl-boton-borde,.tl-boton-borrar{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:48px;margin:8px 0 0;padding:8px 12px;border-radius:12px;font:inherit;font-size:16px;font-weight:800;text-align:center;text-decoration:none;cursor:pointer;box-sizing:border-box;}",
    ".tl-boton{border:0;background:#e8b84a;color:#2b2000;}",
    ".tl-boton-claro{border:1px solid #10224f;background:#fff;color:#10224f;}",
    ".tl-boton-borde{border:1px solid #e8b84a;background:#fff;color:#10224f;font-size:13px;min-height:40px;margin:0;}",
    ".tl-boton-borrar{border:1px solid #dc2626;background:#fff;color:#b91c1c;}",
    ".tl-hist-cab{display:flex;align-items:center;justify-content:space-between;gap:10px;}",
    ".tl-hist-cab select{width:auto;margin:0;}",
    ".tl-visita{margin:0 0 10px;border:1px solid #e1e6f1;border-radius:14px;background:#fff;overflow:hidden;}",
    ".tl-visita.abierta{border-color:#e8b84a;background:#fff9e3;}",
    ".tl-visita-cab{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:0;background:transparent;color:#0e1b3d;text-align:left;cursor:pointer;}",
    ".tl-visita-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}",
    ".tl-visita-txt strong{font-size:15px;}",
    ".tl-visita-txt small{font-size:13px;color:#42506e;}",
    ".tl-resumen{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".tl-flecha-v{flex:none;font-size:20px;}",
    ".tl-visita-lista{margin:0;padding:0 14px 6px;list-style:none;}",
    ".tl-visita-lista li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;font-size:14px;color:#0e1b3d;}",
    ".tl-visita-acc{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:4px 12px 12px;}",
    ".tl-visita-acc button{margin:0;min-height:42px;font-size:14px;}",
    ".tl-buscar{margin:0 0 10px!important;}",
    ".tl-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px;}",
    ".tl-chips button{min-height:40px;padding:6px 14px;border:1px solid #cfd6e6;border-radius:999px;background:#fff;color:#0e1b3d;font-size:14px;cursor:pointer;}",
    ".tl-chips button.on{background:#10224f;border-color:#10224f;color:#fff;}",
    ".tl-rep{margin:12px 0 0;padding:10px;border:1px solid #e1e6f1;border-radius:16px;background:#fff;}",
    ".tl-rep-main{display:flex;gap:12px;width:100%;padding:0;border:0;background:transparent;color:#0e1b3d;text-align:left;cursor:pointer;}",
    ".tl-rep-foto{flex:none;width:84px;height:84px;object-fit:contain;border-radius:10px;background:#f3f5fa;}",
    ".tl-rep-sin{display:flex;align-items:center;justify-content:center;font-size:34px;}",
    ".tl-rep-txt{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:3px;}",
    ".tl-rep-txt strong{font-size:17px;line-height:1.2;}",
    ".tl-rep-txt small{font-size:13px;color:#42506e;}",
    ".tl-chip-veh{padding:2px 10px;border-radius:8px;background:#eceff7;font-size:12px;font-weight:700;color:#0e1b3d;}",
    ".tl-chip-marca{font-size:12px;padding:2px 10px;}",
    ".tl-rep-acc{display:flex;justify-content:flex-end;gap:8px;margin-top:8px;}",
    ".tl-rep-acc .tl-boton-borde{width:auto;}",
    ".tl-dos{display:grid;grid-template-columns:1fr 1fr;gap:10px;}",
    ".tl-foto-prev{display:flex;align-items:center;gap:12px;margin:0 0 8px;}",
    ".tl-foto-prev img{width:90px;height:90px;object-fit:contain;border-radius:10px;background:#f3f5fa;}",
    ".tl-foto-prev .tl-boton-borde{width:auto;}",
    ".tl-foto-btn{position:relative;}",
    ".tl-campos{border:0;margin:0;padding:0;min-width:0;}",
    ".tl-rep-lectura .tl-campos input:disabled,.tl-rep-lectura .tl-campos select:disabled,.tl-rep-lectura .tl-campos textarea:disabled{opacity:1;-webkit-text-fill-color:#0e1b3d;color:#0e1b3d;background:#f3f5fa;border-color:#e1e6f2;}",
    ".tl-foto-abrir{position:relative;display:block;padding:0;border:0;background:none;cursor:zoom-in;border-radius:10px;}",
    ".tl-foto-abrir img{display:block;}",
    ".tl-foto-lupa{position:absolute;right:4px;bottom:4px;padding:2px 7px;border-radius:999px;background:rgba(14,27,61,.82);color:#fff;font-size:12px;font-weight:800;}",
    ".tl-visor{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(3,8,18,.94);padding:12px;box-sizing:border-box;}",
    ".tl-visor img{max-width:100%;max-height:100%;object-fit:contain;touch-action:pinch-zoom;}",
    ".tl-visor-x{position:absolute;top:max(10px,env(safe-area-inset-top));right:12px;width:46px;height:46px;border:0;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font-size:30px;line-height:1;cursor:pointer;}",
    ".tl-aviso-nota{margin:12px 0 0;padding:10px 12px;border-radius:10px;background:#fdf3d8;font-size:13px;color:#4a3a10;}",
    ".tl-vacio{margin:18px 0;text-align:center;color:#5a6684;}",
    ".tl-error{margin:14px 0;padding:14px;border-radius:12px;background:#fde8e8;color:#8a1c1c;font-size:14px;}",
    ".tl-error button{display:block;margin-top:10px;padding:8px 14px;border:1px solid #b91c1c;border-radius:10px;background:#fff;color:#b91c1c;font-weight:800;cursor:pointer;}",
    "#tlAviso{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:92vw;padding:12px 18px;border-radius:10px;background:#15803d;color:#fff;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.35);}",
    "#tlAviso[hidden]{display:none;}",
    "@media(min-width:700px){.tl-veh-img{width:30%;}.tl-vista{max-width:820px;margin:0 auto;}}"
  ].join("\n");

  function montar() {
    if ($("tlVista")) return;
    var estilo = document.createElement("style");
    estilo.id = "taller-estilos"; estilo.textContent = CSS;
    document.head.appendChild(estilo);
    var s = document.createElement("section");
    s.id = "tlVista"; s.className = "tl-vista"; s.hidden = true;
    s.innerHTML = '<div class="tl-barra"><button type="button" class="tl-atras" id="tlAtras" aria-label="Volver">←</button>' +
      '<h1 class="tl-titulo" id="tlTitulo">Taller 🔧</h1></div><div id="tlContenido"></div>' +
      '<div id="tlAviso" role="status" hidden></div>';
    document.body.appendChild(s);
    s.addEventListener("click", alPulsar);
    s.addEventListener("input", alEscribir);
    s.addEventListener("change", alCambiar);
    s.addEventListener("error", function (e) {
      var imagen = e.target;
      if (!imagen.matches(".tl-foto-prev img, img.tl-rep-foto")) return;
      var avisoFoto = document.createElement("span");
      avisoFoto.className = "tl-rep-foto tl-rep-sin";
      avisoFoto.textContent = "Foto no disponible";
      imagen.replaceWith(avisoFoto);
    }, true);
    $("tlAtras").addEventListener("click", function () { atras(); });
  }

  function iniciar() { abrir(); }
  window.DoggyTaller = { abrir: abrir, cerrar: cerrar, atras: atras, abierto: abierto };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
