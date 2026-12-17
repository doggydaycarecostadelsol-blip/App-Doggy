/* Doggy Day Care · Historial por cliente con saldos.
 * Se carga después de backend-extra.js y añade a DoggyBackend:
 *   - obtenerListadoHistorialConSaldosApp()
 *   - obtenerDetalleHistorialApp(cliente, periodo, fechaIso)
 *
 * La cuenta es del CLIENTE (propietario): suma los cargos y pagos de todos sus perros.
 * El listado es por clientes y muestra los perros entre paréntesis: «Antonio (Lumi)», «Paula (Bruno-Twix)».
 * Los clientes «Hotel …» no salen en el listado ni cuentan en el pendiente de cobro.
 * Cada apunte (cargo o pago) se puede modificar o eliminar: modificarApunteHistorialApp / eliminarApunteHistorialApp.
 * Los cargos/pagos sin perro (hotel, transporte) se asignan al cliente de la tabla hotel_clientes.
 * Saldo = pagado − generado  (negativo = el cliente debe).
 */
(function () {
  "use strict";
  var C = window.DoggyCore, B = window.DoggyBackend;
  var sb = C.sb, norm = C.norm, sinSufijo = C.sinSufijo, comprobar = C.comprobar, deIso = C.deIso;
  var esNombreHotelOculto = C.esNombreHotelOculto || function (n) { return norm(n).indexOf("hotel") === 0; };
  function esCuentaRetiradaDelHistorial(c) {
    var nombres = [c.cliente, c.visible];
    Object.keys(c.perros || {}).forEach(function (id) { nombres.push(c.perros[id].nombre); });
    var texto = nombres.map(function (n) { return norm(n); }).join(" | ");
    return texto.indexOf("2 setters") >= 0 || texto.indexOf("2 setter") >= 0 ||
      texto.indexOf("2 seters") >= 0 || texto.indexOf("2 seter") >= 0 ||
      texto.indexOf("pastores peluqueria") >= 0 || texto.indexOf("saray x2") >= 0;
  }
  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
    "septiembre", "octubre", "noviembre", "diciembre"];

  function redondear(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function mayus(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function hoyIso() { return C.aIso(new Date()); }

  function todo(tabla, cols) {
    var out = [];
    function pagina(desde) {
      return sb.from(tabla).select(cols).order("id").range(desde, desde + 999).then(function (r) {
        var d = comprobar(r) || [];
        out = out.concat(d);
        return d.length === 1000 ? pagina(desde + 1000) : out;
      });
    }
    return pagina(0);
  }
  function sinId(tabla, cols, orden) {
    return sb.from(tabla).select(cols).order(orden).range(0, 999).then(function (r) { return comprobar(r) || []; });
  }

  /* ---------- carga y agrupación por cliente ---------- */
  var cache = null, cacheHora = 0;

  function cargar(forzar) {
    if (!forzar && cache && Date.now() - cacheHora < 60000) return Promise.resolve(cache);
    return C.asegurarSesion().then(function () {
      return Promise.all([
        todo("cargos", "id,fecha,perro_id,nombre_perro,servicio,cargo"),
        todo("pagos", "id,fecha,perro_id,nombre_perro,importe,caja,cierre_id,notas"),
        todo("perros", "id,cliente_id,nombre,nombre_config,estado,fecha_baja_servicio"),
        todo("clientes", "id,nombre_completo,nombre_config"),
        sinId("hotel_clientes", "perro,cliente", "perro"),
        sinId("periodos", "nombre,indice,inicio,fin", "indice")
      ]);
    }).then(function (r) {
      cache = montar(r[0], r[1], r[2], r[3], r[4], r[5]);
      cacheHora = Date.now();
      return cache;
    });
  }

  /* Nombre del cliente para mostrar: «Antonio». Si el nombre completo es genérico
   * («Propietario/a de Eros», «Dueña de Karl y Tina») se usa el nombre de la cuenta sin paréntesis. */
  function nombreVisible(c) {
    var base = String(c.nombre_completo || "").trim();
    if (!base || /^(propietari|duena|dueno)/.test(norm(base)))
      base = String(c.nombre_config || base).replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
    return base || "Sin nombre";
  }

  function montar(cargos, pagos, perros, clientes, hoteles, periodos) {
    var hoy = hoyIso();
    var etiquetaCliente = {}, visibleCliente = {};
    clientes.forEach(function (c) {
      etiquetaCliente[c.id] = c.nombre_config || c.nombre_completo || "Sin nombre";
      visibleCliente[c.id] = nombreVisible(c);
    });

    var perroPorId = {}, perroPorNombre = {}, ambiguos = {};
    perros.forEach(function (p) {
      var baja = p.fecha_baja_servicio && String(p.fecha_baja_servicio) <= hoy;
      var f = { id: p.id, cliente: etiquetaCliente[p.cliente_id] || "Sin cliente",
        clienteVisible: visibleCliente[p.cliente_id] || "Sin cliente",
        nombre: p.nombre || p.nombre_config, estado: (baja ? "inactivo" : norm(p.estado)) };
      perroPorId[p.id] = f;
      [p.nombre, p.nombre_config].forEach(function (n) {
        var k = norm(sinSufijo(n));
        if (!k) return;
        if (perroPorNombre[k] && perroPorNombre[k].id !== f.id) ambiguos[k] = true;
        else perroPorNombre[k] = f;
      });
    });
    var hotelPorNombre = {};
    hoteles.forEach(function (h) {
      if (h.perro && h.cliente) hotelPorNombre[norm(sinSufijo(h.perro))] = h.cliente;
    });

    // cuentas por cliente
    var cuentas = {};
    function cuenta(cliente, visible) {
      var c = cuentas[cliente] || (cuentas[cliente] = { cliente: cliente, visible: visible || cliente, perros: {}, movs: [] });
      if (visible && c.visible === c.cliente) c.visible = visible;
      return c;
    }
    function resolver(perroId, nombre) {
      var f = perroId ? perroPorId[perroId] : null;
      if (f) return { cliente: f.cliente, visible: f.clienteVisible, perro: f.nombre, ficha: f };
      var k = norm(sinSufijo(nombre));
      if (k && !ambiguos[k] && perroPorNombre[k])
        return { cliente: perroPorNombre[k].cliente, visible: perroPorNombre[k].clienteVisible, perro: perroPorNombre[k].nombre, ficha: perroPorNombre[k] };
      if (k && hotelPorNombre[k]) return { cliente: hotelPorNombre[k], visible: hotelPorNombre[k], perro: String(nombre || "").trim(), ficha: null };
      var t = sinSufijo(nombre) || "Sin asignar";
      return { cliente: t, visible: t, perro: String(nombre || "").trim(), ficha: null };
    }
    function anotarPerro(c, d) {
      if (d.ficha) c.perros[d.ficha.id] = d.ficha;
      else c.perros["libre:" + norm(d.perro)] = { nombre: d.perro, estado: "libre" };
    }

    cargos.forEach(function (x) {
      var d = resolver(x.perro_id, x.nombre_perro), c = cuenta(d.cliente, d.visible);
      var servicio = String(x.servicio || "");
      var concepto = norm(servicio).indexOf("cortesia") >= 0 ? "Guardería de cortesía"
        : servicio.replace(/^Guarderia/, "Guardería");
      c.movs.push({ id: x.id, tabla: "cargos", fecha: String(x.fecha), orden: 0, concepto: concepto || "Cargo", perro: d.perro,
        generado: redondear(x.cargo), cobrado: 0 });
      anotarPerro(c, d);
    });
    pagos.forEach(function (x) {
      var d = resolver(x.perro_id, x.nombre_perro), c = cuenta(d.cliente, d.visible);
      c.movs.push({ id: x.id, tabla: "pagos", fecha: String(x.fecha), orden: 1, concepto: x.caja ? "Pago · " + x.caja : "Pago", perro: d.perro,
        generado: 0, cobrado: redondear(x.importe), caja: x.caja || "", cierre: x.cierre_id || "", notas: x.notas || "" });
      anotarPerro(c, d);
    });
    // clientes con perros pero sin movimientos todavía
    perros.forEach(function (p) {
      var f = perroPorId[p.id];
      if (f.estado === "inactivo") return;
      cuenta(f.cliente, f.clienteVisible).perros[f.id] = f;
    });

    Object.keys(cuentas).forEach(function (k) {
      var c = cuentas[k];
      c.oculto = esNombreHotelOculto(c.cliente) || esNombreHotelOculto(c.visible) ||
        esCuentaRetiradaDelHistorial(c);   // cuentas que no deben aparecer en Historial
      c.movs.sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.orden - b.orden; });
      var acum = 0;
      c.movs.forEach(function (m) { acum = redondear(acum + m.generado - m.cobrado); m.saldo = acum; }); // saldo = deuda acumulada
      c.deuda = acum;

      // Reparte todo lo cobrado contra los servicios más antiguos. Esto permite separar
      // con precisión qué deuda pertenece a cierres anteriores y cuál al periodo actual.
      var credito = redondear(c.movs.reduce(function (s, m) { return s + m.cobrado; }, 0));
      c.cargosPendientes = c.movs.filter(function (m) { return m.generado > 0; }).map(function (m) {
        var aplicado = Math.min(credito, m.generado);
        credito = redondear(credito - aplicado);
        return { fecha: m.fecha, concepto: m.concepto, perro: m.perro,
          original: m.generado, pendiente: redondear(m.generado - aplicado) };
      });
      c.creditoFinal = redondear(Math.max(0, credito));
    });
    var hasta = (cargos || []).reduce(function (m, x) { return x.fecha > m ? x.fecha : m; }, hoyIso());
    return { cuentas: cuentas, periodos: C.completarPeriodos(periodos, hasta) };
  }

  /* ---------- periodos operativos (meses) ---------- */
  function mesDe(iso, periodos) {
    var p = periodos.filter(function (x) { return iso >= x.inicio && iso <= x.fin; })[0];
    if (p) return { clave: p.nombre + "|" + p.inicio, nombre: p.nombre + " " + (p.anio || p.fin.slice(0, 4)), inicio: p.inicio, fin: p.fin, indice: p.indice };
    var a = iso.slice(0, 4), m = +iso.slice(5, 7);
    return { clave: a + "-" + iso.slice(5, 7), nombre: mayus(MESES[m - 1]) + " " + a, inicio: iso.slice(0, 7) + "-01",
      fin: iso.slice(0, 7) + "-31", indice: -1 };
  }
  function periodoActual(periodos, hoy) {
    var p = periodos.filter(function (x) { return hoy >= x.inicio && hoy <= x.fin; })[0];
    if (p) return p;
    var pasados = periodos.filter(function (x) { return x.inicio <= hoy; });
    return pasados.length ? pasados[pasados.length - 1] : null;
  }
  function inicioPeriodo(periodo, periodos, hoy) {
    var act = periodoActual(periodos, hoy);
    var nMeses = { "Mes actual": 1, "2 meses": 2, "3 meses": 3 }[periodo];
    if (nMeses) {
      if (act) {
        var visibles = periodos.filter(function (p) { return p.indice <= act.indice; })
          .sort(function (a, b) { return b.indice - a.indice; });
        var p = visibles[Math.min(nMeses, visibles.length) - 1];
        return { inicio: p.inicio, texto: nMeses === 1 ? act.nombre : (nMeses === 2 ? "Mes actual y anterior" : "Últimos 3 meses") };
      }
      var d = deIso(hoy); d.setMonth(d.getMonth() - (nMeses - 1));
      return { inicio: C.aIso(new Date(d.getFullYear(), d.getMonth(), 1)),
        texto: nMeses === 1 ? "Mes actual" : (nMeses === 2 ? "Mes actual y anterior" : "Últimos 3 meses") };
    }
    if (periodo === "Año actual") return { inicio: hoy.slice(0, 4) + "-01-01", texto: "Año " + hoy.slice(0, 4) };
    return { inicio: "", texto: "Historial completo" };
  }

  /* ---------- listado (un elemento por CLIENTE) ---------- */
  /* Nombres de los perros del cliente: solo los activos; si no tiene ninguno activo, los que tengan. */
  function nombresPerros(c) {
    var todos = Object.keys(c.perros).map(function (i) { return c.perros[i]; });
    var activos = todos.filter(function (p) { return p.estado !== "inactivo"; });
    var lista = (activos.length ? activos : todos).map(function (p) { return String(p.nombre || "").trim(); })
      .filter(function (n, i, a) { return n && a.indexOf(n) === i; });
    lista.sort(function (a, b) { return a.localeCompare(b, "es", { sensitivity: "base" }); });
    return lista;
  }

  B.obtenerListadoHistorialConSaldosApp = function () {
    return cargar(true).then(function (datos) {
      var clientes = [], pendiente = 0, cierreAnteriorTotal = 0, periodoActualTotal = 0;
      var actual = periodoActual(datos.periodos, hoyIso());
      var inicioActual = actual ? actual.inicio : hoyIso().slice(0, 7) + "-01";
      Object.keys(datos.cuentas).forEach(function (k) {
        var c = datos.cuentas[k];
        if (c.oculto) return;                       // «Hotel …»: ni en la lista ni en el pendiente
        if (c.deuda > 0) pendiente += c.deuda;
        var anterior = 0, actualCliente = 0;
        (c.cargosPendientes || []).forEach(function (x) {
          if (x.fecha < inicioActual) anterior += x.pendiente;
          else actualCliente += x.pendiente;
        });
        anterior = redondear(anterior); actualCliente = redondear(actualCliente);
        cierreAnteriorTotal += anterior; periodoActualTotal += actualCliente;
        var perros = nombresPerros(c);
        var igual = perros.length === 1 && norm(perros[0]) === norm(c.visible);
        var texto = perros.length && !igual ? c.visible + " (" + perros.join("-") + ")" : c.visible;
        // «perro» lleva el texto que se ve en pantalla; «cliente» es la clave interna de la cuenta
        clientes.push({ perro: texto, cliente: c.cliente, saldoActual: redondear(-c.deuda),
          cierreAnterior: anterior, periodoActual: actualCliente, saldoFavor: c.creditoFinal || 0 });
      });
      clientes.sort(function (a, b) { return a.perro.localeCompare(b.perro, "es", { sensitivity: "base" }); });
      return { perros: clientes, pendienteCobroTotal: redondear(pendiente),
        cierreAnteriorTotal: redondear(cierreAnteriorTotal),
        periodoActualTotal: redondear(periodoActualTotal),
        totalPendiente: redondear(cierreAnteriorTotal + periodoActualTotal) };
    });
  };

  /* ---------- detalle de un cliente ---------- */
  function filaMov(m) {
    var d = deIso(m.fecha);
    return { id: m.id, tabla: m.tabla, concepto: m.concepto, fecha: m.fecha, fechaTexto: d ? C.textoFecha(d) : m.fecha, perro: m.perro,
      generado: m.generado, cobrado: m.cobrado, saldo: m.saldo,
      caja: m.caja || "", cierre: m.cierre || "", notas: m.notas || "" };
  }

  B.obtenerDetalleHistorialApp = function (cliente, periodo, fechaIso) {
    periodo = String(periodo || "Completo");
    return cargar(false).then(function (datos) {
      var c = datos.cuentas[cliente];
      if (!c) throw new Error("No se encuentra al cliente «" + cliente + "».");
      var hoy = hoyIso(), periodos = datos.periodos, texto, inicio = "", fin = "";

      if (periodo === "Deuda hasta fecha") {
        fin = /^\d{4}-\d{2}-\d{2}$/.test(fechaIso || "") ? fechaIso : hoy;
        var df = deIso(fin);
        texto = "Deuda hasta el " + C.textoFecha(df);
      } else {
        var r = inicioPeriodo(periodo, periodos, hoy);
        inicio = r.inicio; texto = r.texto;
      }
      var hasta = c.movs.filter(function (m) { return !fin || m.fecha <= fin; });
      var anteriores = hasta.filter(function (m) { return inicio && m.fecha < inicio; });
      var enPeriodo = hasta.filter(function (m) { return !inicio || m.fecha >= inicio; });
      var saldoAnterior = anteriores.length ? anteriores[anteriores.length - 1].saldo : 0;
      var generado = 0, cobrado = 0;
      enPeriodo.forEach(function (m) { generado += m.generado; cobrado += m.cobrado; });
      generado = redondear(generado); cobrado = redondear(cobrado);
      var pendiente = hasta.length ? hasta[hasta.length - 1].saldo : 0;

      // Lista plana: fecha más reciente primero. En el mismo día se muestra primero
      // el servicio y justo debajo el cobro, independientemente de la hora de registro.
      var movimientos = enPeriodo.slice().sort(function (a, b) {
        if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
        return a.orden - b.orden;
      }).map(filaMov);
      if (saldoAnterior !== 0) {
        movimientos.push({ concepto: "Saldo anterior", fechaTexto: "Antes de " + C.textoFecha(deIso(inicio)),
          generado: saldoAnterior > 0 ? saldoAnterior : 0, cobrado: saldoAnterior < 0 ? -saldoAnterior : 0,
          saldo: saldoAnterior });
      }

      var actual = periodoActual(periodos, hoy);
      var inicioActual = actual ? actual.inicio : hoy.slice(0, 7) + "-01";
      var cierreAnterior = 0, periodoEnCurso = 0;
      (c.cargosPendientes || []).forEach(function (x) {
        if (x.fecha < inicioActual) cierreAnterior += x.pendiente;
        else periodoEnCurso += x.pendiente;
      });
      var porMes = {};
      (c.cargosPendientes || []).forEach(function (x) {
        if (x.pendiente <= 0) return;
        var mes = mesDe(x.fecha, periodos);
        var f = porMes[mes.clave] || (porMes[mes.clave] = { nombre: mes.nombre, inicio: mes.inicio, pendiente: 0 });
        f.pendiente = redondear(f.pendiente + x.pendiente);
      });
      var detalleMeses = Object.keys(porMes).map(function (k) { return porMes[k]; })
        .sort(function (a, b) { return a.inicio < b.inicio ? 1 : -1; });

      return {
        cliente: cliente, periodo: texto,
        generado: generado, cobrado: cobrado,
        pendiente: pendiente > 0 ? redondear(pendiente) : 0,
        saldoFavor: pendiente < 0 ? redondear(-pendiente) : 0,
        cierreAnterior: redondear(cierreAnterior), periodoActual: redondear(periodoEnCurso),
        movimientos: movimientos, detalleMeses: detalleMeses
      };
    });
  };

  /* ---------- modificar / eliminar un apunte ---------- */
  function fechaValida(f) {   // aaaa-mm-dd real (rechaza 2026-13-40 o 2026-02-31)
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(f || "")) ? deIso(f) : null;
    return !!d && C.aIso(d) === f;
  }
  function tablaValida(t) {
    if (t !== "cargos" && t !== "pagos") throw new Error("Tipo de apunte no válido.");
    return t;
  }

  B.modificarApunteHistorialApp = function (s) {
    return Promise.resolve().then(function () { return modificarApunte(s || {}); });
  };
  function modificarApunte(s) {
    var tabla = tablaValida(s.tabla), id = String(s.id || "");
    if (!id) return Promise.reject(new Error("Falta el identificador del apunte."));
    if (!fechaValida(s.fecha)) return Promise.reject(new Error("La fecha no es válida."));
    var importe = Number(String(s.importe).replace(",", "."));
    if (!isFinite(importe) || importe < 0) return Promise.reject(new Error("El importe no es válido."));
    importe = redondear(importe);
    var cambios = tabla === "cargos" ? { fecha: s.fecha, cargo: importe }
      : { fecha: s.fecha, importe: importe, caja: String(s.caja || "").trim() || null };
    if (tabla === "pagos" && importe <= 0) return Promise.reject(new Error("El importe del pago debe ser mayor que 0."));
    return C.asegurarSesion().then(function () {
      return sb.from(tabla).update(cambios).eq("id", id).select();
    }).then(function (r) {
      var filas = comprobar(r) || [];
      if (!filas.length) throw new Error("No se encontró el apunte (puede que ya se haya borrado). Actualiza la pantalla.");
      cache = null;
      return { correcto: true, tabla: tabla, id: id };
    });
  }

  B.eliminarApunteHistorialApp = function (s) {
    return Promise.resolve().then(function () { return eliminarApunte(s || {}); });
  };
  function eliminarApunte(s) {
    var tabla = tablaValida(s.tabla), id = String(s.id || "");
    if (!id) return Promise.reject(new Error("Falta el identificador del apunte."));
    return C.asegurarSesion().then(function () {
      return sb.from(tabla).delete().eq("id", id).select();
    }).then(function (r) {
      var filas = comprobar(r) || [];
      if (!filas.length) throw new Error("No se encontró el apunte (puede que ya se haya borrado). Actualiza la pantalla.");
      cache = null;
      return { correcto: true, tabla: tabla, id: id };
    });
  }
})();
