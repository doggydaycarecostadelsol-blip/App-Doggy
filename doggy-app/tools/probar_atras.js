/* Prueba del botón atrás (public/atras.js) con un historial y unas pantallas simulados. */
const fs = require('fs'), vm = require('vm'), assert = require('assert');

function crear() {
  const els = {}, listeners = {};
  const el = (id, abierto) => (els[id] = { id, abierto: !!abierto, hidden: false, classList: { add() {}, remove() {} }, removeAttribute() {}, setAttribute() {},
    getClientRects() { return this.abierto ? [1] : []; }, querySelector() { return this.hijo || null; }, onclick: null, click() { this.onclick && this.onclick(); } });
  const entradas = [{ state: null }]; let pos = 0, salio = false;
  const win = {
    listeners,
    addEventListener(n, f) { (listeners[n] = listeners[n] || []).push(f); },
    scrollTo() {}, location: { href: 'http://x/' }, Event: class { constructor(t, o) { this.type = t; this.cancelable = !!(o && o.cancelable); this.defaultPrevented = false; } },
  };
  const hist = {
    get state() { return entradas[pos].state; },
    pushState(s) { entradas.splice(pos + 1); entradas.push({ state: s }); pos++; },
    back() { if (pos === 0) { salio = true; return; } pos--; (listeners.popstate || []).forEach(f => f({ state: entradas[pos].state })); },
  };
  const doc = {
    getElementById: id => els[id] || null,
    querySelector: sel => (sel === 'main.contenido' ? els.main : sel === '.rg-volver' ? null : sel.includes('gestion') ? els.gestion : null),
    querySelectorAll: sel => (sel === 'dialog[open]' ? [] : []),
    addEventListener(n, f) { (listeners['doc_' + n] = listeners['doc_' + n] || []).push(f); },
  };
  const ctx = { document: doc, history: hist, navigator: {}, console, window: win, location: win.location, Event: win.Event };
  Object.assign(win, ctx); ctx.window = win;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../public/atras.js', 'utf8'), ctx);
  return { els, el, win, hist, entradas, tocar: () => (listeners.doc_click || []).forEach(f => f()), atras: () => hist.back(), salio: () => salio, pos: () => pos };
}

// 1) Historial -> ficha -> atrás -> atrás -> atrás (sale)
let t = crear();
const hist = t.el('vistaHistorialApp', true), ficha = t.el('fichaHistorialApp', true), volver = t.el('volverListaHistorialApp', true);
t.el('main', false);
volver.onclick = () => { ficha.abierto = false; };
t.ctx = null;
t.win.mostrarInicioDesdeHistorialApp = () => { hist.abierto = false; t.els.main.abierto = true; };
t.tocar();                                   // primer toque: se crea el centinela
assert.equal(t.entradas.length, 2);
t.atras();                                   // 1.ª atrás: cierra la ficha
assert.equal(ficha.abierto, false); assert.equal(hist.abierto, true); assert.equal(t.salio(), false); assert.equal(t.entradas.length, 2);
t.atras();                                   // 2.ª atrás: vuelve al inicio
assert.equal(hist.abierto, false); assert.equal(t.els.main.abierto, true); assert.equal(t.salio(), false);
t.atras();                                   // 3.ª atrás: ya en inicio -> sale de la app
assert.equal(t.salio(), true);

// 2) Capas superpuestas: panel de eventos (formulario) encima de la lista de perros
t = crear();
const pa = t.el('panelAsistencia', true), cpa = t.el('cerrarPanelAsistencia', true);
const pe = t.el('panelEventosApp', true), fe = t.el('formularioEventoApp', true), ve = t.el('volverListaEventosApp', true), ce = t.el('cerrarPanelEventosApp', true);
ve.onclick = () => { fe.abierto = false; }; ce.onclick = () => { pe.abierto = false; }; cpa.onclick = () => { pa.abierto = false; };
t.tocar();
t.atras(); assert.equal(fe.abierto, false); assert.equal(pe.abierto, true);   // formulario -> lista
t.atras(); assert.equal(pe.abierto, false); assert.equal(pa.abierto, true);   // lista -> cerrado, queda Perros de hoy
t.atras(); assert.equal(pa.abierto, false); assert.equal(t.salio(), false);   // cierra Perros de hoy
t.atras(); assert.equal(t.salio(), true);                                     // inicio -> salir

// 3) Sin ningún toque previo no hay centinela: atrás en el inicio sale directamente
t = crear(); t.atras(); assert.equal(t.salio(), true);

// 4) Taller (app aparte dentro de un marco): formulario -> repuestos -> lista -> inicio.
//    El marco le dice a atras.js si ha retrocedido (true) o si ya está en su primera pantalla (false).
t = crear();
const vt = t.el('vistaTallerApp', true), gestion = t.el('gestion', true), principal = t.el('main', false);
gestion.onclick = () => { vt.abierto = false; principal.abierto = true; };
let paso = 'form';
vt.hijo = { contentWindow: { DoggyTaller: { atras() {
  if (paso === 'form') { paso = 'repuestos'; return true; }
  if (paso === 'repuestos') { paso = 'lista'; return true; }
  return false; } } } };
t.tocar();
t.atras(); assert.equal(paso, 'repuestos'); assert.equal(vt.abierto, true); assert.equal(t.salio(), false);
t.atras(); assert.equal(paso, 'lista'); assert.equal(vt.abierto, true); assert.equal(t.salio(), false);
t.atras(); assert.equal(vt.abierto, false); assert.equal(principal.abierto, true); assert.equal(t.salio(), false);   // lista -> inicio
t.atras(); assert.equal(t.salio(), true);                                                                              // inicio -> salir

// 5) Taller de otro dominio (el marco no se deja consultar): atrás vuelve directamente al inicio
t = crear();
const vt2 = t.el('vistaTallerApp', true), gestion2 = t.el('gestion', true), principal2 = t.el('main', false);
gestion2.onclick = () => { vt2.abierto = false; principal2.abierto = true; };
vt2.hijo = { get contentWindow() { throw new Error('SecurityError'); } };
t.tocar(); t.atras();
assert.equal(vt2.abierto, false); assert.equal(principal2.abierto, true); assert.equal(t.salio(), false);
console.log('Botón atrás OK');
