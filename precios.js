/* Doggy Day Care · PRECIO DE GUARDERÍA DESDE UNA FECHA.
 * Permite subir (o bajar) el precio por día de un perro a partir de un día concreto, por ejemplo
 * «Sultán: 13 € hasta noviembre y 15 € desde el 01/12/2026».
 *
 * Qué hace «cambiar precio desde una fecha»:
 *   1. Guarda el cambio en la tabla perro_precios (ver db/migracion_precio_desde_fecha.sql).
 *   2. Corrige las guarderías YA registradas de ese perro desde esa fecha (hasta el siguiente cambio de
 *      precio, si lo hay). No toca días anteriores, ni las guarderías de cortesía, ni otros servicios.
 *   3. Si la fecha ya ha llegado, actualiza también el «Precio interno» de la ficha. Si es futura, los
 *      días nuevos usarán el precio nuevo automáticamente al llegar esa fecha (lo resuelve supabase-shim.js).
 * Expone window.DoggyPrecios.
 */
(function () {
  "use strict";
  var C = window.DoggyCore;
  var sb = C.sb, norm = C.norm, comprobar = C.comprobar, deIso = C.deIso;

  function redondear(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function hoyIso() { return C.aIso(new Date()); }
  function fechaValida(f) {   // aaaa-mm-dd real (rechaza 2026-13-40 o 2026-02-31)
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(f || "")) ? deIso(f) : null;
    return !!d && C.aIso(d) === f;
  }
  function esTablaInexistente(e) {
    var t = String(e && (e.message || e.code) || "");
    return /perro_precios|does not exist|42P01|PGRST205|schema cache/i.test(t);
  }
  function avisoMigracion() {
    return new Error("Falta crear la tabla de precios. Ejecuta una vez db/migracion_precio_desde_fecha.sql en Supabase > SQL Editor.");
  }

  /* Cambios de precio de un perro, del más antiguo al más nuevo. */
  function listar(perroId) {
    return C.asegurarSesion().then(function () {
      return sb.from("perro_precios").select("id,desde,precio").eq("perro_id", perroId);
    }).then(function (r) {
      if (r.error) { if (esTablaInexistente(r.error)) throw avisoMigracion(); throw new Error(r.error.message); }
      return (r.data || []).map(function (x) { return { id: x.id, desde: String(x.desde), precio: Number(x.precio) }; })
        .sort(function (a, b) { return a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0; });
    });
  }

  /* Guarderías ya registradas que cambiarían: desde «desde» hasta el siguiente cambio (sin incluirlo). */
  function cargosAfectados(perroId, desde, cambios) {
    var siguiente = cambios.filter(function (c) { return c.desde > desde; })[0];
    return sb.from("cargos").select("id,fecha,servicio,cargo").eq("perro_id", perroId).gte("fecha", desde).then(function (r) {
      var filas = comprobar(r) || [];
      return filas.filter(function (x) {
        return norm(x.servicio) === "guarderia" && (!siguiente || String(x.fecha) < siguiente.desde);
      });
    });
  }

  /* Vista previa: cuántas guarderías ya registradas se corregirían. */
  function vistaPrevia(perroId, desde, precio) {
    if (!fechaValida(desde)) return Promise.reject(new Error("La fecha no es válida."));
    return listar(perroId).then(function (cambios) {
      var todos = cambios.filter(function (c) { return c.desde !== desde; }).concat([{ desde: desde, precio: precio }])
        .sort(function (a, b) { return a.desde < b.desde ? -1 : 1; });
      return cargosAfectados(perroId, desde, todos);
    }).then(function (filas) {
      return { dias: filas.length, distintos: filas.filter(function (x) { return redondear(x.cargo) !== redondear(precio); }).length };
    });
  }

  function cambiar(perroId, desde, precio) {
    precio = redondear(Number(String(precio).replace(",", ".")));
    if (!perroId) return Promise.reject(new Error("No se ha indicado el perro."));
    if (!fechaValida(desde)) return Promise.reject(new Error("La fecha no es válida."));
    if (!isFinite(precio) || precio < 0) return Promise.reject(new Error("El precio no es válido."));
    var hoy = hoyIso(), corregidos = 0, vigente = null;
    return listar(perroId).then(function (cambios) {
      var existente = cambios.filter(function (c) { return c.desde === desde; })[0];
      var guardar = existente
        ? sb.from("perro_precios").update({ precio: precio }).eq("id", existente.id)
        : sb.from("perro_precios").insert({ perro_id: perroId, desde: desde, precio: precio });
      return guardar.then(function (r) {
        if (r.error) { if (esTablaInexistente(r.error)) throw avisoMigracion(); throw new Error(r.error.message); }
        return listar(perroId);
      });
    }).then(function (cambios) {
      return cargosAfectados(perroId, desde, cambios).then(function (filas) {
        var ids = filas.filter(function (x) { return redondear(x.cargo) !== precio; }).map(function (x) { return x.id; });
        var cadena = Promise.resolve();
        for (var i = 0; i < ids.length; i += 100) (function (trozo) {
          cadena = cadena.then(function () {
            return sb.from("cargos").update({ cargo: precio }).in("id", trozo).then(comprobar);
          });
        })(ids.slice(i, i + 100));
        return cadena.then(function () { corregidos = ids.length; return cambios; });
      });
    }).then(function (cambios) {
      // precio que vale hoy: el último cambio con fecha <= hoy
      var hasta = cambios.filter(function (c) { return c.desde <= hoy; });
      if (!hasta.length) return null;
      vigente = hasta[hasta.length - 1].precio;
      return sb.from("perros").update({ precio_interno: vigente, actualizado_en: new Date().toISOString() })
        .eq("id", perroId).then(comprobar);
    }).then(function () {
      return { correcto: true, corregidos: corregidos, precioVigente: vigente, cambioFuturo: desde > hoy };
    });
  }

  /* Si el perro ya usa cambios de precio y alguien edita su «Precio interno» en la ficha, el nuevo precio
   * se anota como cambio desde HOY (sin tocar guarderías pasadas) para que no lo tape un cambio anterior. */
  function alinearHoy(perroId, precio) {
    precio = redondear(Number(precio));
    return listar(perroId).then(function (cambios) {
      if (!cambios.length || !isFinite(precio)) return false;
      var hoy = hoyIso(), existente = cambios.filter(function (c) { return c.desde === hoy; })[0];
      var q = existente ? sb.from("perro_precios").update({ precio: precio }).eq("id", existente.id)
        : sb.from("perro_precios").insert({ perro_id: perroId, desde: hoy, precio: precio });
      return q.then(function (r) { comprobar(r); return true; });
    }).catch(function () { return false; });
  }

  window.DoggyPrecios = { listar: listar, vistaPrevia: vistaPrevia, cambiar: cambiar, alinearHoy: alinearHoy };
})();
