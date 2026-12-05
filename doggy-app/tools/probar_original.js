// Prueba del lector del Excel original. Uso: node tools/probar_original.js /ruta/excel.json
// (el JSON se genera con tools/volcar_excel_json.py)
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const ruta = process.argv[2] || '/tmp/excel.json';
if (!fs.existsSync(ruta)) { console.log('Sin JSON de Excel (' + ruta + '): se omite la prueba con datos reales.'); process.exit(0); }
const datos = JSON.parse(fs.readFileSync(ruta, 'utf8'));
const dec = v => (v && typeof v === 'object' && v.$d) ? new Date(v.$d) : v;
function libro() {
  return { getWorksheet(n) {
    const h = datos[n]; if (!h) return undefined;
    return { rowCount: h.rowCount, columnCount: h.columnCount,
      getRow: r => ({ getCell: c => { const x = h.celdas[r + ',' + c]; return x ? { value: dec(x[0]), fill: x[1] ? { type: 'pattern', fgColor: { argb: x[1] } } : undefined } : { value: null }; } }) };
  } };
}
const win = {}; vm.createContext({ window: win, console, Math, Date, Object, Array, String, Number, JSON, Set, parseInt, isFinite, isNaN });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'excel-original.js'), 'utf8'), Object.assign(win, {}) && vm.createContext(Object.assign({ window: win, console, Math, Date, Object, Array, String, Number, JSON, Set, parseInt, isFinite, isNaN })));
const t0 = Date.now(); const r = win.DoggyExcelOriginal.parsear(libro()); const P = r.payload;
console.log('resumen:', JSON.stringify(r.resumen)); console.log('avisos:', r.avisos.map(a => a.slice(0, 110)).join(' | ')); console.log('ms:', Date.now() - t0);
// --- mismos totales que el importador de Python ---
assert.equal(r.resumen.clientes, 74); assert.equal(r.resumen.perros, 91); assert.equal(r.resumen.pagos, 472);
assert.equal(r.resumen.gastos, 211); assert.equal(r.resumen.cierres_caja, 35); assert.equal(r.resumen.cargos, 2046);
assert.equal(r.resumen.periodos, 6);
assert.deepEqual(P.periodos.map(p => [p.nombre, p.inicio, p.fin]), [['Julio', '2026-06-29', '2026-08-02'], ['Agosto', '2026-08-03', '2026-08-30'], ['Septiembre', '2026-08-31', '2026-10-04'], ['Octubre', '2026-10-05', '2026-11-01'], ['Noviembre', '2026-11-02', '2026-11-29'], ['Diciembre', '2026-11-30', '2027-01-01']]);
// --- previstos por día (los de la app antigua) ---
const previstos = d => P.asistencia.filter(a => a.fecha === d && !a.cancelado && (a.previsto || a.ok || a.anadido) && !/^hotel/i.test(a.nombre_libre || '')).length;
assert.equal(previstos('2026-11-04'), 14, 'previstos 04/11'); assert.equal(previstos('2026-11-23'), 23, 'previstos 23/11');
assert.equal(previstos('2026-11-09'), 13); assert.equal(previstos('2026-11-13'), 25); assert.equal(previstos('2026-11-19'), 28); assert.equal(previstos('2026-11-20'), 18);
// --- integridad ---
const ids = new Set(P.perros.map(p => p.id)); assert(P.asistencia.every(a => !a.perro_id || ids.has(a.perro_id)), 'perro_id existe');
assert(P.pagos.every(p => !p.perro_id || ids.has(p.perro_id))); const cierres = new Set(P.cierres_caja.map(c => c.id));
assert(P.pagos.every(p => !p.cierre_id || cierres.has(p.cierre_id)) && P.gastos.every(g => !g.cierre_id || cierres.has(g.cierre_id)), 'cierres existen');
const claves = new Set(); P.asistencia.forEach(a => { const k = a.fecha + '|' + (a.perro_id || a.nombre_libre); assert(!claves.has(k), 'duplicado ' + k); claves.add(k); });
const ks = o => Object.keys(o).sort().join(); ['perros', 'clientes', 'pagos', 'gastos', 'cargos', 'asistencia'].forEach(t => assert(P[t].every(x => ks(x) === ks(P[t][0])), 'claves uniformes en ' + t));
const alpha = P.perros.find(p => p.nombre_config === 'Alpha'); assert.equal(alpha.ruta, 2); assert.equal(alpha.orden_ruta, 38); assert(Array.isArray(alpha.dias_contratados));
assert(P.servicios.some(s => s.nombre === 'Guarderia' && s.precio === 20));
// --- casos sueltos de celdas ---
const L = win.DoggyExcelOriginal._test;
assert.equal(L.esVerde({ fill: { type: 'pattern', fgColor: { argb: 'FF6AA84F' } } }), true); assert.equal(L.esVerde({ fill: { type: 'pattern', fgColor: { argb: 'FFFFFFFF' } } }), false); assert.equal(L.esVerde({ fill: { type: 'pattern', fgColor: { theme: 6 } } }), false);
assert.equal(L.desenvolver({ formula: 'A1', result: 5 }), 5); assert.equal(L.desenvolver({ richText: [{ text: 'Hola ' }, { text: 'mundo' }] }), 'Hola mundo'); assert.equal(L.desenvolver({ error: '#N/A' }), null);
assert.equal(L.metodo('🏦 Banco'), 'Banco'); assert.equal(L.clave('Ami (V)'), 'ami');
console.log('TODAS LAS PRUEBAS OK');
