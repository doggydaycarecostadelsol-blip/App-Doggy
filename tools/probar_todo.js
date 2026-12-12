// Prueba de dashboard, pagos, gastos, cajas y eventos con una base de datos simulada.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const raiz = path.join(__dirname, '..', 'public');
let n = 0; const uid = () => 'id' + (++n);
const T = {
  perros: [{ id: 'p1', nombre: 'Alpha', nombre_config: 'Alpha', estado: 'ACTIVO', ruta: 2, orden_ruta: 38, temporal: false, precio_interno: 20 },
           { id: 'p2', nombre: 'Ami', nombre_config: 'Ami', estado: 'ACTIVO', ruta: 1, orden_ruta: 12, temporal: false, precio_interno: 15 }],
  asistencia: [{ id: 'a1', fecha: '2026-11-02', perro_id: 'p1', nombre_libre: null, servicio: 'Guarderia', ok: false, anadido: false, cancelado: false, previsto: true }],
  hotel_clientes: [], servicios: [{ nombre: 'Guarderia', precio: 20, activo: true }, { nombre: 'Hotel 15', precio: 15, activo: true }],
  cargos: [
    { id: 'c1', fecha: '2026-11-02', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 },
    { id: 'c2', fecha: '2026-11-02', nombre_perro: 'Kahu', servicio: 'Hotel 15', cargo: 15 },
    { id: 'c3', fecha: '2026-11-03', nombre_perro: 'Ami', servicio: 'Guarderia', cargo: 15 },
    { id: 'c4', fecha: '2026-10-06', nombre_perro: 'Ami', servicio: 'Guarderia', cargo: 15 }],
  periodos: [{ nombre: 'Octubre', indice: 9, inicio: '2026-10-05', fin: '2026-11-01' }, { nombre: 'Noviembre', indice: 10, inicio: '2026-11-02', fin: '2026-11-29' }],
  pagos: [{ id: 'g1', fecha: '2026-11-02', nombre_perro: 'Alpha', perro_id: 'p1', importe: 20, caja: 'Jorge', cierre_id: null },
          { id: 'g2', fecha: '2026-11-03', nombre_perro: 'Ami', perro_id: 'p2', importe: 30, caja: 'Banco', cierre_id: null },
          { id: 'g3', fecha: '2026-10-06', nombre_perro: 'Ami', perro_id: 'p2', importe: 15, caja: 'Rodri', cierre_id: 'CA-0001' }],
  gastos: [{ id: 'x1', fecha: '2026-11-02', concepto: 'Gasolina furgo', categoria: '⛽ Gasolina', importe: 40, iva: false, metodo: 'Jorge', notas: '', cierre_id: null },
           { id: 'x2', fecha: '2026-11-04', concepto: 'Seguro', categoria: '🛡️ Seguros', importe: 60, iva: true, metodo: 'Banco', notas: '', cierre_id: null }],
  categorias_gasto: [{ nombre: '⛽ Gasolina', orden: 1 }, { nombre: '🛡️ Seguros', orden: 2 }],
  cierres_caja: [{ id: 'CA-0001', persona: 'Rodri', fecha: '2026-10-07', total: 15 }],
  cajas_personas_movimientos: [
    { id: 'm1', num: 1, fecha_hora: '2026-11-01T00:00:00Z', persona: 'Jorge', tipo: 'INICIO', importe: 0, notas: '', id_solicitud: null },
    { id: 'm2', num: 2, fecha_hora: '2026-11-01T00:00:00Z', persona: 'Rodri', tipo: 'INICIO', importe: 0, notas: '', id_solicitud: null }],
  eventos: [], cumpleanos_perros: [], perro_precios: []
};
function fake() { return { auth: { onAuthStateChange: () => {}, getSession: async () => ({ data: { session: {} } }) }, from(t) {
  let f = [], modo = 'select', pl = null, lim = null, ord = null, devolver = false, uno = false;
  const op = { eq: (a, b) => r => r[a] === b, is: (a, b) => r => b === null ? r[a] == null : r[a] === b, gte: (a, b) => r => r[a] >= b, lte: (a, b) => r => r[a] <= b, lt: (a, b) => r => r[a] < b,
    in: (a, b) => r => b.includes(r[a]), like: (a, b) => r => String(r[a]).startsWith(b.replace('%', '')),
    not: (a, o, b) => r => r[a] !== null && r[a] !== undefined };
  const b = { select(){ devolver = true; return b; }, single(){ uno = true; return b; }, order(c){ ord = c; return b; }, range(){ return b; }, limit(x){ lim = x; return b; },
    update(p){ modo = 'update'; pl = p; return b; }, insert(p){ modo = 'insert'; pl = p; return b; }, delete(){ modo = 'delete'; return b; } };
  for (const k of Object.keys(op)) b[k] = (...a) => { f.push(op[k](...a)); return b; };
  b.then = (res, rej) => { const m = T[t].filter(r => f.every(x => x(r))); let out;
    if (modo === 'select') { let d = m.map(r => ({ ...r })); if (ord) d.sort((x, y) => x[ord] > y[ord] ? 1 : -1); out = { data: lim ? d.slice(0, lim) : d, error: null }; }
    else if (modo === 'update') { m.forEach(r => Object.assign(r, pl)); out = { data: devolver ? m.map(r => ({ ...r })) : null, error: null }; }
    else if (modo === 'delete') { T[t] = T[t].filter(r => !m.includes(r)); out = { data: devolver ? m.map(r => ({ ...r })) : null, error: null }; }
    else { const nuevo = { id: uid(), ...(t === 'cajas_personas_movimientos' ? { num: T[t].length + 1, fecha_hora: new Date().toISOString() } : {}), ...pl }; T[t].push(nuevo); out = { data: devolver ? [{ ...nuevo }] : null, error: null }; }
    if (uno && out && Array.isArray(out.data)) out.data = out.data[0] || null;
    return Promise.resolve(out).then(res, rej); };
  return b; } }; }
const win = { DOGGY_CONFIG: {}, supabase: { createClient: fake } };
const ctx = { window: win, document: {}, console, Proxy, Promise, Object, Date, Array, String, Number, Error, Math, JSON, parseInt, isFinite };
vm.createContext(ctx);
for (const f of ['supabase-shim.js', 'backend-extra.js']) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx);
const B = win.DoggyBackend;
const falla = (p, re) => p.then(() => assert.fail('debía fallar'), e => assert(re.test(e.message), e.message));
(async () => {
  // ---- dashboard ----
  let d = await B.obtenerDatosDashboard('hoy', '2026-11-02');
  assert.equal(d.generado.total, 35); assert.equal(d.perros.hotel, 1); assert.equal(d.cobrado.efectivo, 20); assert.equal(d.gastado.efectivo, 40);
  assert.equal(d.detalles.generado.length, 2); assert.equal(d.titulo, 'Lunes, 2 de noviembre de 2026');
  d = await B.obtenerDatosDashboard('semana', '2026-11-04');
  assert.equal(d.titulo, 'Semana del 2 al 6 de noviembre'); assert.equal(d.generado.total, 50); assert.equal(d.desglose.length, 5);
  d = await B.obtenerDatosDashboard('mes', '2026-11-10');
  assert.equal(d.titulo, 'Noviembre · 02/11 - 29/11'); assert.equal(d.desglose[0].nombre, 'Semana 1'); assert.equal(d.gastado.total, 100);
  d = await B.obtenerDatosDashboard('anio', '2026-11-10');
  assert.equal(d.desglose[0].nombre, 'Noviembre'); assert.equal(d.generado.total, 65); assert.equal(d.titulo, 'Año 2026');
  let cat = await B.obtenerDetalleGastosCategoriaDashboard('mes', '2026-11-10', '🛡️ Seguros'); assert.equal(cat.total, 60);
  // ---- asistencia mantiene cargos ----
  await B.guardarAsistenciaApp({ accion: 'confirmar', fechaIso: '2026-11-05', perro: 'Ami', servicio: 'Guarderia' });
  assert.equal(T.cargos.find(c => c.fecha === '2026-11-05').cargo, 15, 'usa el precio del perro');
  await B.guardarAsistenciaApp({ accion: 'cancelar', fechaIso: '2026-11-05', perro: 'Ami' }); assert(!T.cargos.some(c => c.fecha === '2026-11-05'));
  // ---- lote de asistencia ----
  const lote = [{ accion: 'confirmar', fechaIso: '2026-11-06', perro: 'Alpha', servicio: 'Guarderia' }, { accion: 'confirmar', fechaIso: '2026-11-06', perro: 'Ami', servicio: 'Guarderia' },
                { accion: 'cancelar', fechaIso: '2026-11-06', perro: 'Ami' }, { accion: 'confirmar', fechaIso: '2026-11-06', perro: 'Ami', servicio: 'Guarderia' }];
  const rl = await B.guardarAsistenciasLoteApp(lote); assert.equal(rl.total, 4);
  assert(T.asistencia.find(a => a.fecha === '2026-11-06' && a.perro_id === 'p2').ok === true, 'el último cambio manda');
  assert.deepEqual(T.cargos.filter(c => c.fecha === '2026-11-06').map(c => c.nombre_perro).sort(), ['Alpha', 'Ami']);
  await falla(B.guardarAsistenciasLoteApp([]), /No hay cambios/); await falla(B.guardarAsistenciasLoteApp(Array(101).fill(lote[0])), /demasiados/);
  await falla(B.guardarAsistenciasLoteApp([lote[0], { ...lote[1], fechaIso: '2026-11-07' }]), /mismo día/);
  await falla(B.guardarAsistenciasLoteApp([{ ...lote[0], accion: 'borrar' }]), /acciones no es válida/);
  // ---- tramos ----
  let tr = await B.obtenerOperacionesTramoDoggy({ tipo: 'pago', finIso: '2026-11-10' });
  assert.equal(tr.registros.length, 2); assert.equal(tr.hayMas, true); assert.equal(tr.inicioIso, '2026-10-27');
  tr = await B.obtenerOperacionesTramoDoggy({ tipo: 'gasto', finIso: '2026-11-10' }); assert.equal(tr.registros[0].concepto, 'Seguro');
  // ---- pagos ----
  let r = await B.guardarPagoApp({ fechaIso: '2026-11-04', perro: 'Alpha', importe: '20,5', caja: 'Banco' }); assert(r.correcto);
  await falla(B.guardarPagoApp({ fechaIso: '2026-11-04', perro: 'Alpha', importe: 10, caja: 'Banco' }), /ya tiene un pago/);
  await B.guardarPagoApp({ fechaOriginal: '2026-11-04', perroOriginal: 'Alpha', importeOriginal: 20.5, fechaIso: '2026-11-04', perro: 'Alpha', importe: 25, caja: 'Jorge' });
  assert.equal(T.pagos.filter(p => p.fecha === '2026-11-04')[0].importe, 25);
  // Decisión del negocio (cierreBloquea): un cobro que ya está en un cierre de caja SÍ se puede modificar.
  await B.guardarPagoApp({ fechaOriginal: '2026-10-06', perroOriginal: 'Ami', importeOriginal: 15, fechaIso: '2026-10-06', perro: 'Ami', importe: 15, caja: 'Rodri' });
  await falla(B.guardarPagoApp({ fechaIso: '2026-11-04', perro: 'Desconocido', importe: 5, caja: 'Banco' }), /No se encuentra/);
  await B.borrarPagoApp({ fechaIso: '2026-11-04', perro: 'Alpha', importe: 25 }); assert(!T.pagos.some(p => p.fecha === '2026-11-04'));
  // ---- gastos ----
  const o = await B.obtenerOpcionesGastoApp(); assert.equal(o.categorias.length, 2);
  await B.guardarGastoApp({ fechaIso: '2026-11-05', concepto: 'Peaje', categoria: '⛽ Gasolina', importe: 12, iva: true, metodo: 'Rodri', notas: '' });
  const nuevo = T.gastos.find(g => g.concepto === 'Peaje'); assert(nuevo && nuevo.iva === true);
  await B.guardarGastoApp({ fila: nuevo.id, fechaOriginal: '2026-11-05', importeOriginal: 12, fechaIso: '2026-11-05', concepto: 'Peaje', categoria: '⛽ Gasolina', importe: 14, metodo: 'Rodri' });
  assert.equal(nuevo.importe, 14);
  await falla(B.guardarGastoApp({ fechaIso: '2026-11-05', concepto: 'x', categoria: 'Inventada', importe: 1, metodo: 'Banco' }), /categoría válida/);
  // ---- cajas ----
  let cj = await B.obtenerCajasPersonalesApp(); const jorge = () => cj.personas.find(p => p.persona === 'Jorge');
  assert.equal(jorge().saldo, 20 - 40); assert.equal(cj.personas.find(p => p.persona === 'Rodri').saldo, -14);
  cj = await B.registrarFondoCajaPersonaApp({ persona: 'Jorge', importe: 100, notas: 'cambio', idSolicitud: 'F1' });
  cj = await B.registrarFondoCajaPersonaApp({ persona: 'Jorge', importe: 100, notas: 'cambio', idSolicitud: 'F1' }); // idempotente
  assert.equal(jorge().saldo, 80);
  const fondo = jorge().dias.flatMap(x => x.movimientos).find(m => m.tipo === 'fondo'); assert(fondo.filaControl >= 2);
  cj = await B.actualizarFondoCajaPersonaApp({ persona: 'Jorge', fila: fondo.filaControl, idSolicitud: 'F1', importe: 50, notas: 'x' }); assert.equal(jorge().saldo, 30);
  cj = await B.cerrarCajaPersonaApp({ persona: 'Jorge', idSolicitud: 'C1' });
  assert.equal(jorge().saldo, 0); assert.equal(T.pagos.find(p => p.id === 'g1').cierre_id, 'CA-0002');
  assert.equal(T.cierres_caja.find(c => c.id === 'CA-0002').total, 30);
  // ---- eventos ----
  const ev = await B.guardarEventoApp({ tipo: 'Cumpleaños', titulo: 'Alpha', fecha: '2020-12-01', persona: 'Alpha' }); assert(ev.ok);
  let lista = await B.obtenerEventosApp(); assert.equal(lista.length, 1); assert(/años$/.test(lista[0].tituloMostrar));
  await B.eliminarEventoApp(ev.id); lista = await B.obtenerEventosApp(); assert.equal(lista.length, 0);
  T.perros[0].fecha_nacimiento = '2016-08-12'; T.perros[0].clientes = { nombre_completo: 'Alejandra' }; T.perros[0].pasaporte_url = 'https://drive.test/alpha';
  T.cumpleanos_perros.push({ id: 'ant1', nombre: 'Mac', fecha_nacimiento: '2021-11-05', propietario: null, estado: 'ANTIGUO', felicitacion_activa: true });
  lista = await B.obtenerEventosApp(); assert.equal(lista.length, 2);
  const cumpleRegistro = lista.find(x => x.persona === 'Alpha'); assert(cumpleRegistro.automatico); assert.equal(cumpleRegistro.propietario, 'Alejandra'); assert.equal(cumpleRegistro.documentosUrl, 'https://drive.test/alpha');
  const cumpleAntiguo = lista.find(x => x.persona === 'Mac'); assert.equal(cumpleAntiguo.estado, 'ANTIGUO'); assert.equal(cumpleAntiguo.propietario, 'Propietario pendiente');
  console.log('TODAS LAS PRUEBAS OK');
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
