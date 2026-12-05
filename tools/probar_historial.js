// Prueba del Historial (listado con saldos y detalle por cliente) con una base de datos simulada.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const raiz = path.join(__dirname, '..', 'public');
let n = 0; const uid = () => 'id' + (++n);
const hoy = new Date(); const dd = x => x.toISOString().slice(0, 10);
const T = {
  clientes: [{ id: 'c1', nombre_completo: 'Adela', nombre_config: 'Adela (Alpha)' }, { id: 'c2', nombre_completo: 'Carol', nombre_config: null },
             { id: 'c3', nombre_completo: 'Antonio', nombre_config: 'Antonio (Lily/Lumi)' },
             { id: 'c4', nombre_completo: 'Propietario/a de Eros', nombre_config: 'Eros' }],
  perros: [{ id: 'p1', cliente_id: 'c1', nombre: 'Alpha', nombre_config: 'Alpha', estado: 'ACTIVO', precio_interno: 20 },
           { id: 'p2', cliente_id: 'c2', nombre: 'Ami', nombre_config: 'Ami Felicia', estado: 'ACTIVO' },
           { id: 'p3', cliente_id: 'c2', nombre: 'Felicia', nombre_config: 'Felicia', estado: 'ACTIVO' },
           { id: 'p4', cliente_id: 'c3', nombre: 'Lumi', nombre_config: 'Lily Lumi', estado: 'ACTIVO' },
           { id: 'p5', cliente_id: 'c3', nombre: 'Lily', nombre_config: 'Lily', estado: 'INACTIVO' },
           { id: 'p6', cliente_id: 'c4', nombre: 'Eros', nombre_config: 'Eros', estado: 'ACTIVO' }],
  hotel_clientes: [{ perro: 'Hotel Canela', cliente: 'Hotel Canela' }],
  servicios: [{ nombre: 'Guarderia', precio: 20, activo: true }],
  asistencia: [], perro_precios: [],
  periodos: [{ nombre: 'Octubre', indice: 9, inicio: '2026-10-05', fin: '2026-11-01' }, { nombre: 'Noviembre', indice: 10, inicio: '2026-11-02', fin: '2026-11-29' }],
  cargos: [
    { id: 'k1', fecha: '2026-10-06', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 },
    { id: 'k2', fecha: '2026-11-02', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 },
    { id: 'k3', fecha: '2026-11-03', perro_id: 'p2', nombre_perro: 'Ami', servicio: 'Guarderia', cargo: 15 },
    { id: 'k4', fecha: '2026-11-03', perro_id: null, nombre_perro: 'Felicia (I)', servicio: 'Guarderia', cargo: 15 },
    { id: 'k5', fecha: '2026-11-04', perro_id: null, nombre_perro: 'Hotel Canela', servicio: 'Hotel 15', cargo: 15 },
    { id: 'k6', fecha: '2026-11-05', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia Cortesia', cargo: 0 },
    { id: 'k7', fecha: '2026-11-30', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 },
    { id: 'k8', fecha: '2026-12-02', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 },
    { id: 'k9', fecha: '2026-12-20', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 },
    { id: 'k10', fecha: '2026-12-21', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia Cortesia', cargo: 0 },
    { id: 'k11', fecha: '2027-01-05', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 },
    { id: 'k12', fecha: '2026-11-06', perro_id: 'p5', nombre_perro: 'Lily', servicio: 'Guarderia', cargo: 20 },
    { id: 'k13', fecha: '2026-11-06', perro_id: 'p4', nombre_perro: 'Lumi', servicio: 'Guarderia', cargo: 20 }],
  pagos: [
    { id: 'g1', fecha: '2026-10-07', perro_id: 'p1', nombre_perro: 'Alpha', importe: 20, caja: 'Jorge' },
    { id: 'g2', fecha: '2026-11-10', perro_id: 'p2', nombre_perro: 'Ami', importe: 40, caja: 'Banco' }]
};
function fake() { return { auth: { onAuthStateChange: () => {}, getSession: async () => ({ data: { session: {} } }) }, from(t) {
  let f = [], modo = 'select', pl = null, lim = null, ord = null, devolver = false;
  const op = { eq: (a, b) => r => r[a] === b, gte: (a, b) => r => r[a] >= b, lte: (a, b) => r => r[a] <= b, lt: (a, b) => r => r[a] < b,
    in: (a, b) => r => b.includes(r[a]), like: (a, b) => r => String(r[a]).startsWith(b.replace('%', '')),
    not: (a, o, b) => r => r[a] !== null && r[a] !== undefined };
  const b = { select(){ devolver = true; return b; }, order(c){ ord = c; return b; }, range(){ return b; }, limit(x){ lim = x; return b; },
    update(p){ modo = 'update'; pl = p; return b; }, insert(p){ modo = 'insert'; pl = p; return b; }, delete(){ modo = 'delete'; return b; } };
  for (const k of Object.keys(op)) b[k] = (...a) => { f.push(op[k](...a)); return b; };
  b.then = (res, rej) => { const m = T[t].filter(r => f.every(x => x(r))); let out;
    if (modo === 'select') { let d = m.map(r => ({ ...r })); if (ord) d.sort((x, y) => x[ord] > y[ord] ? 1 : -1); out = { data: lim ? d.slice(0, lim) : d, error: null }; }
    else if (modo === 'update') { m.forEach(r => Object.assign(r, pl)); out = { data: devolver ? m.map(r => ({ ...r })) : null, error: null }; }
    else if (modo === 'delete') { T[t] = T[t].filter(r => !m.includes(r)); out = { data: devolver ? m.map(r => ({ ...r })) : null, error: null }; }
    else { const nuevo = { id: uid(), ...(t === 'cajas_personas_movimientos' ? { num: T[t].length + 1, fecha_hora: new Date().toISOString() } : {}), ...pl }; T[t].push(nuevo); out = { data: devolver ? [{ ...nuevo }] : null, error: null }; }
    return Promise.resolve(out).then(res, rej); };
  return b; } }; }
const win = { DOGGY_CONFIG: {}, supabase: { createClient: fake } };
const ctx = { window: win, document: {}, console, Proxy, Promise, Object, Date, Array, String, Number, Error, Math, JSON, parseInt, isFinite, RegExp };
vm.createContext(ctx);
for (const f of ['supabase-shim.js', 'backend-extra.js', 'historial.js', 'precios.js']) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx);
const B = win.DoggyBackend, P = win.DoggyPrecios;
const cargo = id => T.cargos.find(c => c.id === id).cargo;
(async () => {
  /* ---- listado por clientes ---- */
  const l = await B.obtenerListadoHistorialConSaldosApp();
  const por = Object.fromEntries(l.perros.map(p => [p.perro, p]));
  assert.deepEqual(l.perros.map(p => p.perro), ['Adela (Alpha)', 'Antonio (Lumi)', 'Carol (Ami-Felicia)', 'Eros']);
  assert(!l.perros.some(p => /hotel/i.test(p.perro + p.cliente)), 'los Hotel no salen');   // sin «Hotel Canela»
  assert(!l.perros.some(p => /lily/i.test(p.perro)), 'Lily no sale');                      // Lily (inactiva) fuera
  assert.equal(por['Adela (Alpha)'].cliente, 'Adela (Alpha)');
  assert.equal(por['Adela (Alpha)'].saldoActual, -100);     // 6 guarderías de 20 (2 de cortesía a 0) - pago de 20
  assert.equal(por['Carol (Ami-Felicia)'].saldoActual, 10);  // 15+15 generado, 40 pagado -> a favor 10
  assert.equal(por['Antonio (Lumi)'].saldoActual, -40);      // Lily + Lumi, 20 + 20
  assert.equal(l.pendienteCobroTotal, 100 + 40);             // Hotel Canela (15) NO cuenta
  const lumi = await B.obtenerDetalleHistorialApp('Antonio (Lily/Lumi)', 'Completo', '');
  assert.equal(lumi.movimientos.length, 2);                  // los apuntes de Lily siguen en la cuenta de Antonio

  /* ---- detalle: lista plana con id y tabla ---- */
  let d = await B.obtenerDetalleHistorialApp('Adela (Alpha)', 'Completo', '');
  assert.equal(d.generado, 120); assert.equal(d.cobrado, 20); assert.equal(d.pendiente, 100); assert.equal(d.saldoFavor, 0);
  assert.equal(d.movimientos.length, 9);                     // 8 cargos + 1 pago
  assert(d.movimientos.every(m => m.id && m.tabla), 'todos los apuntes llevan id');
  assert(d.movimientos[0].fecha >= d.movimientos[1].fecha, 'del más nuevo al más antiguo');
  assert(!d.movimientos.some(m => m.esResumen), 'ya no hay resúmenes por mes');
  assert(d.movimientos.some(m => m.concepto === 'Guardería de cortesía'));
  d = await B.obtenerDetalleHistorialApp('Adela (Alpha)', 'Deuda hasta fecha', '2026-10-31');
  assert.equal(d.pendiente, 0); assert.equal(d.generado, 20);
  d = await B.obtenerDetalleHistorialApp('Carol', 'Completo', '');
  assert.equal(d.saldoFavor, 10); assert.equal(d.pendiente, 0); assert.equal(d.generado, 30);
  await B.obtenerDetalleHistorialApp('Nadie', 'Completo', '').then(() => assert.fail('debía fallar'), e => assert(/No se encuentra/.test(e.message)));

  /* ---- modificar / eliminar apuntes ---- */
  await B.modificarApunteHistorialApp({ tabla: 'cargos', id: 'k1', fecha: '2026-10-08', importe: '22,5' });
  assert.equal(cargo('k1'), 22.5); assert.equal(T.cargos.find(c => c.id === 'k1').fecha, '2026-10-08');
  await B.modificarApunteHistorialApp({ tabla: 'pagos', id: 'g1', fecha: '2026-10-09', importe: 25, caja: 'Rodri' });
  assert.deepEqual([T.pagos[0].importe, T.pagos[0].caja, T.pagos[0].fecha], [25, 'Rodri', '2026-10-09']);
  d = await B.obtenerDetalleHistorialApp('Adela (Alpha)', 'Completo', '');   // la caché se ha invalidado
  assert.equal(d.generado, 122.5); assert.equal(d.cobrado, 25);
  for (const malo of [{ tabla: 'cargos', id: 'k1', fecha: '2026-13-40', importe: 1 }, { tabla: 'cargos', id: 'k1', fecha: '2026-10-08', importe: -3 },
                      { tabla: 'cargos', id: 'k1', fecha: '2026-10-08', importe: 'abc' }, { tabla: 'pagos', id: 'g1', fecha: '2026-10-08', importe: 0 },
                      { tabla: 'usuarios', id: 'x', fecha: '2026-10-08', importe: 1 }, { tabla: 'cargos', id: 'no-existe', fecha: '2026-10-08', importe: 1 }])
    await B.modificarApunteHistorialApp(malo).then(() => assert.fail('debía fallar ' + JSON.stringify(malo)), e => assert(e instanceof Error));
  await B.eliminarApunteHistorialApp({ tabla: 'cargos', id: 'k9' });
  assert(!T.cargos.some(c => c.id === 'k9'));
  await B.eliminarApunteHistorialApp({ tabla: 'cargos', id: 'k9' }).then(() => assert.fail('ya no existe'), e => assert(/No se encontr/.test(e.message)));
  await B.eliminarApunteHistorialApp({ tabla: 'perros', id: 'p1' }).then(() => assert.fail('tabla no permitida'), e => assert(e instanceof Error));
  assert(T.perros.some(p => p.id === 'p1'));
  T.cargos.push({ id: 'k9', fecha: '2026-12-20', perro_id: 'p1', nombre_perro: 'Alpha', servicio: 'Guarderia', cargo: 20 });  // se restaura para lo siguiente
  T.cargos.find(c => c.id === 'k1').cargo = 20;

  /* ---- precio de un perro desde una fecha ---- */
  const hoy = dd(new Date());
  let v = await P.vistaPrevia('p1', '2026-12-01', 15);
  assert.equal(v.dias, 3); assert.equal(v.distintos, 3);      // k8, k9 y k11 (sin tope hasta que haya otro cambio); la cortesía y noviembre no cuentan
  let r = await P.cambiar('p1', '2026-12-01', 15);
  assert.equal(r.corregidos, 3);
  assert.equal(cargo('k8'), 15); assert.equal(cargo('k9'), 15);
  assert.equal(cargo('k7'), 20); assert.equal(cargo('k2'), 20);  // antes de la fecha: sin tocar
  assert.equal(cargo('k10'), 0);                              // cortesía: sin tocar
  assert.equal(cargo('k11'), 15);                             // sin otro cambio posterior, el precio nuevo sigue valiendo
  assert.equal(T.perros[0].precio_interno, hoy >= '2026-12-01' ? 15 : 20);
  // un segundo cambio programado: acota al primero
  r = await P.cambiar('p1', '2027-01-01', '18,50');
  assert.equal(r.corregidos, 1); assert.equal(cargo('k11'), 18.5); assert.equal(cargo('k9'), 15);
  assert.equal(r.cambioFuturo, hoy < '2027-01-01');
  // repetir la misma fecha corrige el precio, no duplica
  await P.cambiar('p1', '2026-12-01', 16);
  assert.equal(T.perro_precios.length, 2); assert.equal(cargo('k8'), 16); assert.equal(cargo('k11'), 18.5);
  const lista = await P.listar('p1');
  assert.deepEqual(lista.map(x => [x.desde, x.precio]), [['2026-12-01', 16], ['2027-01-01', 18.5]]);
  await P.cambiar('p1', '2026-12-01x', 15).then(() => assert.fail(), e => assert(/fecha/.test(e.message)));
  await P.cambiar('p1', '2026-12-01', -1).then(() => assert.fail(), e => assert(/precio/.test(e.message)));

  // al marcar «Recogido» un día nuevo, manda el precio de esa fecha
  await B.guardarAsistenciaApp({ fechaIso: '2026-12-10', perroId: 'p1', accion: 'confirmar', servicio: 'Guarderia' });
  assert.equal(T.cargos.find(c => c.fecha === '2026-12-10' && c.perro_id === 'p1').cargo, 16);
  await B.guardarAsistenciaApp({ fechaIso: '2027-01-12', perroId: 'p1', accion: 'confirmar', servicio: 'Guarderia' });
  assert.equal(T.cargos.find(c => c.fecha === '2027-01-12' && c.perro_id === 'p1').cargo, 18.5);
  // un perro sin cambios de precio sigue usando su precio de siempre
  T.perros[3].precio_interno = 22;
  await B.guardarAsistenciaApp({ fechaIso: '2026-12-10', perroId: 'p4', accion: 'confirmar', servicio: 'Guarderia' });
  assert.equal(T.cargos.find(c => c.fecha === '2026-12-10' && c.perro_id === 'p4').cargo, 22);

  // editar el precio en la ficha cuando ya hay cambios: se anota desde hoy y no tapa el nuevo
  assert.equal(await P.alinearHoy('p1', 30), true);
  assert(T.perro_precios.some(x => x.desde === hoy && x.precio === 30));
  assert.equal(await P.alinearHoy('p4', 30), false);          // sin cambios previos: no hace nada
  console.log('Historial y precios OK');
})().catch(e => { console.error(e); process.exit(1); });
