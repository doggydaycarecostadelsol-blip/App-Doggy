// Prueba de exportar/importar Excel con librerías y base de datos simuladas.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const T = { clientes: [{ id: 'c1', nombre_completo: 'Ana' }], perros: [{ id: 'p1', cliente_id: 'c1', nombre: 'Alpha', dias_contratados: ['L', 'X'] }],
  servicios: [{ nombre: 'Guarderia', precio: 20 }], pagos: [{ id: 'g1', fecha: '2026-11-02', nombre_perro: 'Alpha', importe: 20, caja: 'Jorge' }] };
const subidas = []; let descargado = null, hojasLeidas = null;
const sb = { from: t => { const b = { select: () => b, order: () => b, range: () => b,
  then: (res, rej) => Promise.resolve({ data: (T[t] || []).map(r => ({ ...r })), error: null }).then(res, rej),
  upsert: (l, o) => { subidas.push({ t, modo: 'upsert', l, o }); return Promise.resolve({ error: null, data: null }); },
  insert: l => { subidas.push({ t, modo: 'insert', l }); return Promise.resolve({ error: null, data: null }); } }; return b; } };
const XLSX = { utils: { book_new: () => ({ hojas: {} }), json_to_sheet: f => f, book_append_sheet: (l, h, n) => { l.hojas[n] = h; }, sheet_to_json: h => h },
  writeFile: (l, n) => { descargado = { l, n }; }, read: () => ({ SheetNames: Object.keys(hojasLeidas), Sheets: hojasLeidas }) };
const els = {}; const el = id => els[id] || (els[id] = { id, textContent: '', disabled: false, listeners: {}, addEventListener(e, f) { this.listeners[e] = f; }, click() { this.listeners.click && this.listeners.click(); }, files: [], value: '' });
let confirmTexto = '', recargado = false, listeners = [];
const win = { XLSX, DoggyCore: { sb, comprobar: r => { if (r.error) throw new Error(r.error.message); return r.data; }, asegurarSesion: () => Promise.resolve() },
  confirm: t => { confirmTexto = t; return true; }, setTimeout: f => f(), location: { reload: () => { recargado = true; } } };
const ctx = { window: win, document: { getElementById: el, addEventListener: (e, f) => listeners.push(f) }, console, Promise, Object, Array, String, Number, Date, JSON, Math, setTimeout: f => f() };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'excel-io.js'), 'utf8'), ctx);
listeners.forEach(f => f());
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  // exportar
  el('doggyExportarExcel').click(); await tick(); await tick(); await tick();
  assert(descargado && /^DoggyDayCare_\d{4}-\d{2}-\d{2}\.xlsx$/.test(descargado.n), 'nombre de archivo');
  assert.deepEqual(Object.keys(descargado.l.hojas), ['clientes', 'perros', 'servicios', 'pagos']);
  assert.equal(descargado.l.hojas.perros[0].dias_contratados, 'L,X');
  assert.equal(els.doggyBackupEstado.textContent, 'Excel exportado');
  // importar (mismo libro, más una fila nueva sin id y un número de serie de fecha)
  hojasLeidas = { perros: [{ id: 'p1', cliente_id: 'c1', nombre: 'Alpha', dias_contratados: 'L,X,V', foto_url: '' }],
    pagos: [{ id: 'g1', fecha: 46328, nombre_perro: 'Alpha', importe: 25, caja: 'Jorge' }, { id: '', fecha: '2026-11-05', nombre_perro: 'Ami', importe: 15, caja: 'Banco' }],
    cajas_personas_movimientos: [{ id: 'm1', num: 7, persona: 'Jorge', tipo: 'FONDO', importe: 10 }], Hoja_rara: [{ a: 1 }] };
  el('doggyArchivoExcel').listeners.change.call(null); // sin archivo: no hace nada
  el('doggyArchivoExcel').files = [{ name: 'x.xlsx', arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) }];
  el('doggyArchivoExcel').listeners.change(); for (let i = 0; i < 12; i++) await tick();
  assert(/perros: 1 filas/.test(confirmTexto) && /pagos: 2 filas/.test(confirmTexto) && /Hoja_rara/.test(confirmTexto), confirmTexto);
  const perro = subidas.find(s => s.t === 'perros'); assert.deepEqual(perro.l[0].dias_contratados, ['L', 'X', 'V']); assert(!('foto_url' in perro.l[0]), 'columna vacía omitida');
  const pagosUp = subidas.find(s => s.t === 'pagos' && s.modo === 'upsert'); assert.equal(pagosUp.l[0].fecha, '2026-11-02', 'serial -> fecha'); assert.equal(pagosUp.o.onConflict, 'id');
  const pagosIns = subidas.find(s => s.t === 'pagos' && s.modo === 'insert'); assert(!('id' in pagosIns.l[0]), 'fila nueva sin id');
  const caja = subidas.find(s => s.t === 'cajas_personas_movimientos'); assert(!('num' in caja.l[0]), 'num ignorado');
  assert(recargado, 'recarga al terminar');
  console.log('TODAS LAS PRUEBAS OK');
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
