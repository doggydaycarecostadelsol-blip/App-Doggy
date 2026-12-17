// Prueba rutas y asistencias en 2027 y años posteriores con una base de datos simulada.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const raiz = path.join(__dirname, '..', 'public');
let n = 0; const uid = () => 'id' + (++n);
const perro = (id, nombre, dias, ruta, orden, extra) => Object.assign({ id, nombre, nombre_config: nombre, estado: 'ACTIVO',
  dias_contratados: dias, tipo_planificacion: 'FIJO', ruta, orden_ruta: orden, precio_interno: 20 }, extra);
const T = {
  periodos: [{ nombre: 'Noviembre', indice: 10, inicio: '2026-11-02', fin: '2026-11-29' }, { nombre: 'Diciembre', indice: 11, inicio: '2026-11-30', fin: '2027-01-01' }],
  perros: [perro('a', 'Alpha', ['L', 'X', 'V'], 2, 1), perro('b', 'Ami', ['J'], 1, 2), perro('c', 'Bruno', ['L', 'M', 'X', 'J', 'V'], 1, 1),
    perro('o', 'Ocasional', ['L'], 1, 3, { tipo_planificacion: 'OCASIONAL' }),
    perro('z', 'Baja', ['L', 'M', 'X', 'J', 'V'], 1, 4, { fecha_baja_servicio: '2027-03-01' }),
    perro('n', 'Nuevo', ['L', 'M', 'X', 'J', 'V'], 1, 5, { fecha_inicio_servicio: '2028-01-01' })],
  servicios: [['Guarderia', 20], ['Hotel 15', 15]].map(([nombre, precio]) => ({ nombre, precio, activo: true })),
  asistencia: [], cargos: [], pagos: [], gastos: [], hotel_clientes: [], clientes: [], perro_precios: []
};
function fake() { return { auth: { onAuthStateChange: () => {}, getSession: async () => ({ data: { session: {} } }) }, from(t) {
  let f = [], modo = 'select', pl = null, lim = null;
  const b = { select() { return b; }, order() { return b; }, range() { return b; }, limit(x) { lim = x; return b; },
    update(p) { modo = 'update'; pl = p; return b; }, insert(p) { modo = 'insert'; pl = p; return b; }, delete() { modo = 'delete'; return b; },
    upsert(p) { modo = 'insert'; pl = p; return b; } };
  const op = { eq: (a, v) => r => r[a] === v, gte: (a, v) => r => r[a] >= v, lte: (a, v) => r => r[a] <= v, lt: (a, v) => r => r[a] < v,
    not: a => r => r[a] != null, in: (a, v) => r => v.includes(r[a]) };
  for (const k of Object.keys(op)) b[k] = (...a) => { f.push(op[k](...a)); return b; };
  b.then = (ok, ko) => { const m = (T[t] || []).filter(r => f.every(x => x(r))); let out = { data: null, error: null };
    if (modo === 'select') out.data = (lim ? m.slice(0, lim) : m).map(r => ({ ...r }));
    else if (modo === 'update') m.forEach(r => Object.assign(r, pl));
    else if (modo === 'delete') T[t] = T[t].filter(r => !m.includes(r));
    else { const filas = [].concat(pl);   // imita el índice único de asistencia
      const clave = r => r.fecha + '|' + (r.perro_id || r.nombre_libre);
      if (t === 'asistencia' && filas.some(x => T[t].some(r => clave(r) === clave(x)))) out.error = { code: '23505', message: 'duplicado' };
      else filas.forEach(x => T[t].push({ id: uid(), ...x })); }
    return Promise.resolve(out).then(ok, ko); };
  return b; } }; }
const win = { DOGGY_CONFIG: {}, supabase: { createClient: fake } };
const ctx = { window: win, document: {}, console, Proxy, Promise, Object, Date, Array, String, Number, Error, Math, JSON, parseInt, isFinite };
vm.createContext(ctx);
for (const f of ['supabase-shim.js', 'backend-extra.js', 'asistencia-extra.js']) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx);
const B = win.DoggyBackend, C = win.DoggyCore;
const dia = async f => (await B.obtenerListadoPerrosAsistenciaApp(f)).perros.filter(p => p.previsto).map(p => p.perro);

(async () => {
  // [fecha, perros previstos en orden de ruta]
  const casos = [
    ['2027-01-04', ['Bruno', 'Baja', 'Alpha']], ['2027-01-07', ['Bruno', 'Ami', 'Baja']], ['2027-02-17', ['Bruno', 'Baja', 'Alpha']],
    ['2027-03-01', ['Bruno', 'Alpha']], ['2027-06-24', ['Bruno', 'Ami']], ['2027-09-10', ['Bruno', 'Alpha']],
    ['2027-12-31', ['Bruno', 'Alpha']], ['2028-02-29', ['Bruno', 'Nuevo']], ['2035-07-02', ['Bruno', 'Nuevo', 'Alpha']],
    ['2027-01-09', []], ['2027-01-10', []]];
  for (const [f, esperado] of casos) {
    assert.deepEqual(await dia(f), esperado, f);
    const filas = T.asistencia.length;
    await dia(f); assert.equal(T.asistencia.length, filas, 'sin duplicados ' + f);
    console.log(f, esperado.join(', ') || '(fin de semana)');
  }
  // Cancelar, deshacer y recoger en 2027
  await B.guardarAsistenciaApp({ fechaIso: '2027-05-10', perroId: 'a', accion: 'cancelar' });
  assert(!(await dia('2027-05-10')).includes('Alpha'));
  await B.guardarAsistenciaApp({ fechaIso: '2027-05-10', perroId: 'a', accion: 'deshacer' });
  assert((await dia('2027-05-10')).includes('Alpha'));
  await B.guardarAsistenciaApp({ fechaIso: '2027-05-10', perroId: 'a', accion: 'confirmar', servicio: 'Guarderia' });
  assert.equal(T.cargos.find(c => c.fecha === '2027-05-10').cargo, 20);
  // Programar: un día que ya es fijo se detecta; uno libre se guarda
  let r = await B.programarAsistenciasMultiplesApp({ perro: 'Alpha', perroId: 'a', programaciones: [{ servicio: 'Guarderia', fechaIso: '2027-07-05' }] });
  assert.equal(r.correcto, false);
  r = await B.programarAsistenciasMultiplesApp({ perro: 'Alpha', perroId: 'a', programaciones: [
    { servicio: 'Guarderia', fechaIso: '2027-07-06' }, { servicio: 'Hotel 15', fechaIda: '2028-08-05', fechaVuelta: '2028-08-06' }] });
  assert.equal(r.correcto, true);
  for (const f of ['2027-07-06', '2028-08-05', '2028-08-06']) assert((await dia(f)).includes('Alpha'), 'programada ' + f);
  // Meses sin límite
  const ps = C.completarPeriodos(T.periodos, '2035-12-31');
  ps.slice(1).forEach((p, i) => { const d = C.deIso(ps[i].fin); d.setDate(d.getDate() + 1); assert.equal(p.inicio, C.aIso(d), 'sin huecos'); });
  let d = await B.obtenerDatosDashboard('mes', '2027-05-10');
  assert(d.titulo.startsWith('Mayo'), d.titulo); assert.equal(d.generado.total, 20);
  d = await B.obtenerDatosDashboard('anio', '2027-05-10');
  assert.equal(d.titulo, 'Año 2027'); assert.equal(d.desglose.length, 5); assert.equal(d.generado.total, 20);
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
