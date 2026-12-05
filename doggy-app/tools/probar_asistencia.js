// Prueba de cambio de servicio, programar asistencia y hotel/transporte con una base simulada.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const raiz = path.join(__dirname, '..', 'public');
let n = 0; const uid = () => 'id' + (++n);
const T = {
  periodos: [{ nombre: 'Noviembre', indice: 10, inicio: '2026-11-02', fin: '2026-11-29' }],
  perros: [{ id: 'p1', nombre: 'Alpha', nombre_config: 'Alpha', estado: 'ACTIVO' }, { id: 'p2', nombre: 'Noa', nombre_config: 'Noa', estado: 'ACTIVO' }],
  servicios: [['Guarderia', 20], ['Guarderia Promo Milo', 16.67], ['Guarderia Promo Tina', 10], ['Hotel 10', 10], ['Hotel 15', 15], ['Hotel 25', 25], ['Transporte 40', 40], ['Guardería de cortesía', 0]]
    .map(([nombre, precio]) => ({ nombre, precio, activo: true })),
  asistencia: [{ id: 'a1', fecha: '2026-11-24', perro_id: 'p2', servicio: 'Guarderia', ok: false, anadido: false, cancelado: false, previsto: true },
               { id: 'a2', fecha: '2026-11-24', perro_id: 'p1', servicio: 'Guarderia', ok: true, anadido: false, cancelado: false, previsto: true }],
  cargos: [{ id: 'k1', fecha: '2026-11-24', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 }],
  gastos: [], hotel_clientes: [], pagos: [{ id: 'g1', fecha: '2026-11-24', perro_id: null, nombre_perro: 'Nombre Antiguo', importe: 30, caja: 'Jorge', cierre_id: null },
    { id: 'g2', fecha: '2026-11-24', perro_id: 'p2', nombre_perro: 'Noa', importe: 10, caja: 'Banco', cierre_id: 'X1' }]
};
function fake() { return { auth: { onAuthStateChange: () => {}, getSession: async () => ({ data: { session: {} } }) }, from(t) {
  let f = [], modo = 'select', pl = null, lim = null, opt = null;
  const op = { eq: (a, b) => r => r[a] === b, not: (a, o, b) => r => r[a] !== null && r[a] !== undefined, gte: (a, b) => r => r[a] >= b, lte: (a, b) => r => r[a] <= b, lt: (a, b) => r => r[a] < b };
  const b = { select() { return b; }, order() { return b; }, range() { return b; }, limit(x) { lim = x; return b; },
    update(p) { modo = 'update'; pl = p; return b; }, insert(p) { modo = 'insert'; pl = p; return b; },
    upsert(p, o) { modo = 'upsert'; pl = p; opt = o; return b; }, delete() { modo = 'delete'; return b; } };
  for (const k of Object.keys(op)) b[k] = (...a) => { f.push(op[k](...a)); return b; };
  b.then = (res, rej) => { const m = T[t].filter(r => f.every(x => x(r))); let out;
    if (modo === 'select') { const d = m.map(r => ({ ...r })); out = { data: lim ? d.slice(0, lim) : d, error: null }; }
    else if (modo === 'update') { m.forEach(r => Object.assign(r, pl)); out = { data: null, error: null }; }
    else if (modo === 'delete') { T[t] = T[t].filter(r => !m.includes(r)); out = { data: null, error: null }; }
    else if (modo === 'upsert') { const ex = T[t].find(r => r[opt.onConflict] === pl[opt.onConflict]); if (ex) Object.assign(ex, pl); else T[t].push({ ...pl }); out = { data: null, error: null }; }
    else { if (t === 'asistencia' && pl.servicio && !T.servicios.some(s => s.nombre === pl.servicio)) out = { data: null, error: { message: 'FK servicio' } };
      else { T[t].push({ id: uid(), ...pl }); out = { data: null, error: null }; } }
    return Promise.resolve(out).then(res, rej); };
  return b; } }; }
const win = { DOGGY_CONFIG: {}, supabase: { createClient: fake } };
const ctx = { window: win, document: {}, console, Proxy, Promise, Object, Date, Array, String, Number, Error, Math, JSON, parseInt, isFinite };
vm.createContext(ctx);
for (const f of ['supabase-shim.js', 'backend-extra.js', 'historial.js', 'asistencia-extra.js']) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx);
const B = win.DoggyBackend;
(async () => {
  // Cambio de servicio: perro solo previsto (sin cargo) y perro ya confirmado (cargo recalculado)
  await B.actualizarServicioAsistenciaDiaApp({ fechaIso: '2026-11-24', perro: 'Noa', servicio: 'Hotel 10' });
  assert.equal(T.asistencia.find(a => a.id === 'a1').servicio, 'Hotel 10');
  assert.equal(T.cargos.filter(c => c.perro_id === 'p2').length, 0);
  await B.actualizarServicioAsistenciaDiaApp({ fechaIso: '2026-11-24', perro: 'Alpha', servicio: 'Guardería de cortesía' });
  assert.equal(T.asistencia.find(a => a.id === 'a2').servicio, 'Guardería de cortesía');
  assert.deepEqual(T.cargos.filter(c => c.perro_id === 'p1').map(c => c.cargo), [0]);
  await assert.rejects(B.actualizarServicioAsistenciaDiaApp({ fechaIso: '2026-11-24', perro: 'Alpha', servicio: 'Inventado' }), /servicio válido/);

  // Programar asistencia: día suelto + hotel ida/vuelta
  let r = await B.programarAsistenciasMultiplesApp({ perro: 'Alpha', perroId: 'p1', programaciones: [
    { servicio: 'Guarderia', fechaIso: '2026-11-26' }, { servicio: 'Hotel 10', fechaIda: '2026-11-24', fechaVuelta: '2026-11-25' }] });
  // el 24 ya está en la lista -> no guarda nada
  assert.equal(r.correcto, false); assert(/24\/11\/2026/.test(r.errores[0].mensaje));
  assert.equal(T.asistencia.filter(a => a.perro_id === 'p1').length, 1);
  r = await B.programarAsistenciasMultiplesApp({ perro: 'Alpha', perroId: 'p1', programaciones: [
    { servicio: 'Guarderia', fechaIso: '2026-11-26' }, { servicio: 'Hotel 10', fechaIda: '2026-11-27', fechaVuelta: '2026-11-28' }] });
  assert.equal(r.correcto, true); assert.equal(r.total, 3);
  assert.equal(T.asistencia.filter(a => a.perro_id === 'p1' && a.anadido).length, 3);
  assert.equal(T.cargos.filter(c => c.perro_id === 'p1' && c.fecha === '2026-11-27').length, 0, 'sin recoger no hay importe');
  const c = await B.comprobarFechasProgramacionAsistenciaApp({ perro: 'Alpha', fechas: ['2026-11-26', '2026-12-30'] });
  assert.deepEqual(c.estados.map(e => e.incluido), [true, false]);

  // Hotel puntual (nombre libre) y transporte
  r = await B.guardarTransporteHotelApp({ perro: 'Hotel Rex', cliente: 'Hotel Rex', telefono: '', fechaIda: '2026-12-01', fechaVuelta: '2026-12-03', servicio: 'Hotel 15', ruta: 1, perroHabitual: false });
  assert.equal(r.ida.fechaTexto, '01/12/2026'); assert.equal(r.vuelta.fechaTexto, '03/12/2026');
  assert.equal(T.hotel_clientes[0].perro, 'Hotel Rex');
  assert.equal(T.asistencia.filter(a => a.nombre_libre === 'Hotel Rex').length, 2);
  r = await B.guardarTransporteHotelHabitualApp({ perro: 'Noa', servicio: 'Hotel 25', fechaIda: '2026-12-05', fechaVuelta: '', accion: 'confirmar' });
  assert.equal(r.ida.fechaIso, '2026-12-05'); assert.equal(r.vuelta, undefined);
  // Cobros: editar importe de un cobro cuyo nombre ya no está en el catálogo; cobro cerrado no se edita
  r = await B.guardarPagoApp({ fechaOriginal: '2026-11-24', perroOriginal: 'Nombre Antiguo', importeOriginal: 30, fechaIso: '2026-11-24', perro: 'Nombre Antiguo', importe: 45, caja: 'Jorge' });
  assert.equal(r.correcto, true); assert.equal(T.pagos[0].importe, 45); assert.equal(T.pagos.length, 2);
  r = await B.guardarPagoApp({ fechaOriginal: '2026-11-24', perroOriginal: 'Noa', importeOriginal: 10, fechaIso: '2026-11-24', perro: 'Noa', perroId: 'p2', importe: 12, caja: 'Banco' });
  assert.equal(T.pagos[1].importe, 12); assert.equal(T.pagos[1].cierre_id, 'X1');
  const l = await B.obtenerOperacionesTramoDoggy({ tipo: 'pago', finIso: '2026-11-24' });
  assert(l.registros.some(x => x.perroId === 'p2' && x.cierre === 'X1'));
  // Dashboard: desglose de generado y cobrado en el mes
  const dd = await B.obtenerDatosDashboard('mes', '2026-11-24');
  const gs = dd.resumenDetalle.generadoServicios;
  assert.equal(gs.map(x => x.nombre).join(), 'Guardería,Hotel,Transporte');
  assert.equal(Math.round(gs.reduce((s, x) => s + x.importe, 0) * 100), Math.round(dd.generado.total * 100));
  const cd = dd.resumenDetalle.cobradoDesglose;
  const cobrado = cd.filter(x => !x.sinSuma).reduce((s, x) => s + x.importe, 0);
  assert.equal(Math.round(cobrado * 100), Math.round(dd.cobrado.total * 100));
  assert(cd.some(x => /Falta por cobrar|Cobrado de más/.test(x.nombre)));
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
