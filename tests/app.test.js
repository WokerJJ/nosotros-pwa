// Pruebas de app.js sin navegador ni dependencias: un DOM mínimo dentro de `vm`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codigo = ['logica.js', 'iconos.js', 'media.js', 'recuerdos.js', 'sync.js', 'app.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));

function elemento() {
  let html = '', hijos = {};
  return {
    dataset: {}, attrs: {}, textContent: '', scrollLeft: 0, open: false, enfocado: 0,
    classList: { toggle() {} },
    get innerHTML() { return html; }, set innerHTML(v) { html = v; hijos = {}; this.hijosDOM = []; },
    querySelector(s) { return hijos[s] ||= elemento(); },
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    hijosDOM: [], append(x) { this.hijosDOM.push(x); }, insertAdjacentHTML() {}, play() { return Promise.resolve(); },
    showModal() { this.open = true; }, close() { this.open = false; this.onclose?.(); }, click() {}, focus() { this.enfocado++; }
  };
}

// IndexedDB en memoria: el código real de media.js corre contra un Map.
function baseFalsa(app) {
  const tienda = {
    put: (v, k) => { app.archivos.set(k, v); return {}; },
    get: k => ({ result: app.archivos.get(k) }),
    delete: k => { app.archivos.delete(k); return {}; }
  };
  const db = { transaction() { const t = { objectStore: () => tienda }; setImmediate(() => t.oncomplete()); return t; } };
  return { open() { const r = { result: db }; setImmediate(() => { if (app.sinBase) { r.error = new Error('sin base'); r.onerror(); } else r.onsuccess(); }); return r; } };
}
const esperar = () => new Promise(r => setTimeout(r, 20));

function montar({ datos, crudo, hoy = '2030-03-10', almacen = {}, navigator = {}, globales = {} } = {}) {
  if (datos) almacen['nosotros.v1'] = JSON.stringify(datos);
  if (crudo) almacen['nosotros.v1'] = crudo;
  const ids = {}, nav = ['planes', 'fechas', 'musica', 'presu', 'zona'].map(t => Object.assign(elemento(), { dataset: { t } }));
  const app = { controles: {}, almacen, hoy, lleno: false, respuesta: true, mensajes: [], descargas: [], oyentes: {}, archivos: new Map(), sinBase: false };
  const Reloj = class extends Date { constructor(...a) { super(...(a.length ? a : [app.hoy + 'T12:00:00'])); } };
  const $ = id => ids[id] ||= elemento();
  const ctx = vm.createContext({
    console, Date: Reloj, TextEncoder, scrollTo() {}, setTimeout() {}, navigator, indexedDB: baseFalsa(app),
    FileReader: class { readAsDataURL(b) { this.result = b.data; setImmediate(() => this.onload()); } },
    fetch: async d => ({ blob: async () => ({ data: d }) }),
    ...globales,
    confirm: m => { app.mensajes.push(m); return app.respuesta; }, alert: m => app.mensajes.push(m),
    Blob: class { constructor(p) { this.texto = p.join(''); } },
    URL: { createObjectURL: b => { app.descargas.push(b.texto); return 'blob:x'; }, revokeObjectURL() {} },
    addEventListener: (t, f) => { app.oyentes[t] = f; },
    document: { getElementById: $, querySelector: s => (app.controles[s] ||= elemento()), querySelectorAll: () => nav, createElement: elemento, activeElement: null, addEventListener: (t, f) => { app.oyentes[t] = f; } },
    localStorage: {
      getItem: k => k in almacen ? almacen[k] : null,
      setItem: (k, v) => { if (app.lleno) throw new Error('QuotaExceededError'); almacen[k] = String(v); },
      removeItem: k => { delete almacen[k]; },
      key: i => Object.keys(almacen)[i] ?? null,
      get length() { return Object.keys(almacen).length; }
    }
  });
  codigo.forEach(c => vm.runInContext(c, ctx));
  return Object.assign(app, {
    $, nav, ctx,
    ver: expr => vm.runInContext(expr, ctx),
    estado: () => JSON.parse(vm.runInContext('JSON.stringify(S)', ctx)),
    pulsar(dataset = {}, id = '') {
      const t = { dataset, id, closest: s => { const m = s.match(/^\[data-(\w+)\]$/); return m && m[1] in dataset ? t : null; } };
      $('app').onclick({ target: t });
    },
    ir: tab => $('nav').onclick({ target: { closest: () => nav.find(b => b.dataset.t === tab) } }),
    // Envía el diálogo abierto; devuelve true si se quedó abierto.
    enviar(valores) {
      const fm = $('dlg').querySelector('form');
      let retenido = false;
      fm.elements = new Proxy({}, { get: (_, k) => ({ value: valores[k] ?? '' }) });
      fm.onsubmit({ submitter: { value: 'ok' }, preventDefault() { retenido = true; } });
      if (!retenido) $('dlg').close();
      return retenido;
    }
  });
}

const datos = () => ({ nombre: 'Ana', pareja: 'Beto', planes: [], fechas: [], notas: [], presupuestos: [{ id: 'v', t: 'Viaje', tipo: 'Viaje', gastos: [], aportes: [] }] });
const enDetalle = d => { const a = montar({ datos: d || datos() }); a.ir('presu'); a.pulsar({ p: 'v' }); return a; };

test('un valor con decimales o signo deja el diálogo abierto con mensaje', () => {
  const a = enDetalle();
  for (const valor of ['12,5', '-500', '0', 'mil']) {
    a.pulsar({ n: 'gastos' });
    assert.strictEqual(a.enviar({ t: 'Bus', valor }), true, valor);
    assert.match(a.$('dlg').querySelector('form').querySelector('.error').textContent, /pesos/);
  }
  assert.deepStrictEqual(a.estado().presupuestos[0].gastos, []);
  assert.strictEqual(a.enviar({ t: 'Bus', valor: '50.000,00' }), false);
  assert.strictEqual(a.estado().presupuestos[0].gastos[0].valor, 50000);
});

test('una fecha imposible o fuera de rango no se guarda', () => {
  const a = montar({ datos: datos() });
  a.ir('fechas'); a.pulsar({}, 'x'); a.ver('edit("fechas")');
  assert.match(a.$('dlg').innerHTML, /type="date"[^>]*min="2000-01-01" max="2100-12-31"|min="2000-01-01" max="2100-12-31"[^>]*name="fecha"/);
  for (const fecha of ['2030-02-30', '0202-03-01', '20301-01-01']) assert.strictEqual(a.enviar({ t: 'Cena', fecha }), true, fecha);
  assert.deepStrictEqual(a.estado().fechas, []);
  assert.strictEqual(a.enviar({ t: 'Cena', fecha: '2030-03-20' }), false);
});

test('el aporte ofrece a las dos personas y conserva un nombre anterior al editar', () => {
  const d = { ...datos(), pareja: 'Caro' };
  d.presupuestos[0].aportes = [{ id: 'a1', quien: 'ana', valor: 5 }, { id: 'a2', quien: 'Antes', valor: 5 }];
  const a = enDetalle(d);
  const opciones = () => [...a.$('dlg').innerHTML.matchAll(/<option[^>]*>([^<]*)</g)].map(m => m[1]);
  a.pulsar({ x: 'a1', k: 'aportes' });
  assert.deepStrictEqual(opciones(), ['Ana', 'Caro']);
  assert.match(a.$('dlg').innerHTML, /<option selected>Ana</);
  a.pulsar({ x: 'a2', k: 'aportes' });
  assert.deepStrictEqual(opciones(), ['Ana', 'Caro', 'Antes']);
});

test('el primer uso pide los dos nombres y la primera salida es opcional', () => {
  const a = montar();
  assert.deepStrictEqual(a.estado().fechas.map(f => [f.id, f.fecha]), [['inicio', '']]);
  assert.match(a.$('dlg').innerHTML, /name="nombre"[\s\S]*name="pareja"[\s\S]*name="inicio"/);
  assert.strictEqual(a.enviar({ nombre: 'Ana', pareja: 'ana' }), true);
  assert.strictEqual(a.enviar({ nombre: 'Ana', pareja: 'Beto' }), false);
  assert.deepStrictEqual([a.estado().nombre, a.estado().pareja, a.$('dias').textContent, a.$('sub').textContent], ['Ana', 'Beto', '', '']);
  for (const tab of ['fechas', 'presu', 'zona', 'planes']) a.ir(tab);
});

test('desde Mi zona se editan los nombres y la primera salida, aunque la copia no la traiga', () => {
  const a = montar({ datos: datos() });
  a.ir('zona'); a.pulsar({}, 'nom');
  assert.strictEqual(a.enviar({ nombre: 'Ana', pareja: 'Caro', inicio: '2030-03-01' }), false);
  assert.strictEqual(a.estado().pareja, 'Caro');
  assert.deepStrictEqual(a.estado().fechas, [{ id: 'inicio', t: 'Primera salida', fecha: '2030-03-01' }]);
  assert.strictEqual(a.$('dias').textContent, '9 días');
});

test('con datos dañados avisa, deja descargar la copia y no pisa las anteriores', () => {
  const a = montar({ crudo: '{roto', almacen: { 'nosotros.v1.roto': 'vieja' } });
  assert.match(a.$('app').innerHTML, /No pudimos leer/);
  assert.strictEqual(a.$('dlg').open, false);
  a.pulsar({}, 'roto');
  assert.deepStrictEqual(a.descargas, ['{roto']);
  const copias = () => Object.keys(a.almacen).filter(k => k.startsWith('nosotros.v1.roto.'));
  assert.match(copias().join(), /^nosotros\.v1\.roto\.\d+$/);
  assert.strictEqual(a.almacen['nosotros.v1.roto'], 'vieja');
  montar({ almacen: a.almacen });
  assert.strictEqual(copias().length, 1, 'recargar no repite la copia');
  montar({ crudo: '{otro', almacen: a.almacen });
  assert.strictEqual(copias().length, 2);
});

const importar = async (a, copia) => {
  a.ir('zona');
  a.$('app').onchange({ target: { id: 'file', files: [{ text: async () => JSON.stringify(copia) }] } });
  await new Promise(r => setImmediate(r));
};

test('importar muestra los conteos, respalda antes y solo cambia si se pudo guardar', async () => {
  const a = montar({ datos: datos() });
  const copia = { nombre: 'Otra', planes: [{ id: 'p', t: 'x' }], fechas: [], notas: [] };
  a.lleno = true;
  await importar(a, copia);
  assert.strictEqual(a.estado().nombre, 'Ana');
  assert.match(a.mensajes[0], /Ahora: planes 0 .*presupuestos 1[\s\S]*Archivo: planes 1 .*presupuestos 0/);
  assert.match(a.mensajes[1], /No se cambió nada/);
  a.lleno = false;
  await importar(a, copia);
  assert.strictEqual(a.estado().nombre, 'Otra');
  a.ir('zona'); a.pulsar({}, 'resp');
  assert.strictEqual(JSON.parse(a.descargas[0]).nombre, 'Ana');
});

test('un cambio desde otra pestaña recarga, cierra el diálogo y redibuja', () => {
  const a = enDetalle();
  a.pulsar({ n: 'gastos' });
  a.almacen['nosotros.v1'] = JSON.stringify({ ...datos(), nombre: 'Nuevo' });
  a.oyentes.storage?.({ key: 'nosotros.v1' });
  assert.strictEqual(a.$('dlg').open, false);
  assert.strictEqual(a.estado().nombre, 'Nuevo');
  assert.match(a.$('h1').textContent, /Nuevo/);
});

test('al volver a la app en otro día se redibuja', () => {
  const a = montar({ datos: { ...datos(), fechas: [{ id: 'inicio', t: 'Primera salida', fecha: '2030-03-01' }] } });
  assert.strictEqual(a.$('dias').textContent, '9 días');
  a.hoy = '2030-03-11';
  a.oyentes.visibilitychange?.();
  assert.strictEqual(a.$('dias').textContent, '10 días');
  assert.strictEqual(a.ver('sel'), '2030-03-11');
});

test('en el detalle de un presupuesto el botón + agrega un aporte y no hay otro igual', () => {
  const a = enDetalle();
  assert.doesNotMatch(a.$('app').innerHTML, /data-n="aportes"/);
  assert.strictEqual(a.$('fab').attrs['aria-label'], 'Agregar aporte');
  a.$('fab').onclick();
  assert.match(a.$('dlg').innerHTML, /<h3[^>]*>Aporte</);
  a.ir('planes');
  assert.strictEqual(a.$('fab').attrs['aria-label'], 'Agregar');
});

test('redibujar devuelve el foco al control usado', () => {
  const a = montar({ datos: datos() });
  a.ctx.document.activeElement = { id: '', dataset: { f: 'Sueños por cumplir' } };
  a.pulsar({ f: 'Sueños por cumplir' });
  assert.strictEqual(a.controles['[data-f="Sueños por cumplir"]']?.enfocado, 1);
  a.ctx.document.activeElement = { id: 'fab', dataset: {} };
  a.ver('edit("notas")');
  a.ctx.document.activeElement = null;
  a.enviar({ t: 'Nota' });
  assert.strictEqual(a.controles['#fab']?.enfocado, 1);
});

test('las marcas del calendario tienen texto para lector de pantalla', () => {
  const a = montar({ datos: { ...datos(), fechas: [{ id: 'f', t: 'Cena', fecha: '2030-03-10' }] } });
  a.ir('fechas');
  const h = a.$('app').innerHTML;
  assert.match(h, /aria-hidden="true">●<\/span><span class="sr">Fecha<\/span>/);
  assert.match(h, /aria-label="10 de marzo, Fecha: Cena"/);
});

test('el diálogo se nombra con su título', () => {
  const a = montar({ datos: datos() });
  a.ver('edit("notas")');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /<dialog id="dlg" aria-labelledby="dlg-titulo">/);
  assert.match(a.$('dlg').innerHTML, /<h3 id="dlg-titulo">Nota</);
});

test('la pestaña activa se anuncia con aria-current', () => {
  const a = montar({ datos: datos() });
  a.ir('presu');
  assert.deepStrictEqual(a.nav.map(b => b.attrs['aria-current']), [undefined, undefined, undefined, 'page', undefined]);
});

test('agregar varios planes de una vez, en una categoría nueva', () => {
  const a = montar({ datos: datos() });
  a.ver('edit("planes")');
  a.enviar({ t: 'Ir a cine\n\n  Volar cometa ', cat: 'Citas románticas', nueva: 'Antojos' });
  assert.deepStrictEqual(a.estado().planes.map(p => [p.t, p.cat]), [['Ir a cine', 'Antojos'], ['Volar cometa', 'Antojos']]);
});

test('marcar un plan guarda el día en que se hizo y desmarcarlo lo conserva', () => {
  const a = montar({ datos: { ...datos(), planes: [{ id: 'p', t: 'Cena', cat: 'x' }] } });
  const marcar = checked => a.$('app').onclick({ target: { dataset: { c: 'p' }, id: '', checked, closest: () => null } });
  marcar(true);
  assert.strictEqual(a.estado().planes[0].hecho, '2030-03-10');
  marcar(false);
  assert.strictEqual(a.estado().planes[0].hecho, '2030-03-10');
  a.hoy = '2030-04-01';
  marcar(true);
  assert.strictEqual(a.estado().planes[0].hecho, '2030-03-10');
  marcar(false);
  assert.deepStrictEqual(a.ver('eventos(S, "2030-01-01", "2030-12-31")').length, 0, 'sin marcar, hecho no cuenta');
});

test('el calendario de otro mes no mezcla lo que viene desde hoy', () => {
  const a = montar({ datos: { ...datos(), fechas: [{ id: 'f', t: 'Grado', fecha: '2030-03-20' }] } });
  a.ir('fechas');
  assert.match(a.$('app').innerHTML, /Desde hoy[\s\S]*Grado/);
  a.pulsar({ m: '1' });
  assert.doesNotMatch(a.$('app').innerHTML, /Desde hoy|Grado/);
});

test('en una instalación nueva se puede abrir una categoría y un plan', () => {
  const a = montar();
  a.pulsar({ f: 'Citas románticas' });
  const plan = a.estado().planes[0];
  a.pulsar({ plan: plan.id });
  assert.match(a.$('app').innerHTML, /Fotos[\s\S]*Canciones/);
});

const conLista = () => ({ ...datos(), listas: [{ id: 'l', t: 'Nuestra', canciones: [{ id: 'c', t: 'Tema', pista: 'x1' }] }] });
const enLista = a => { a.ir('musica'); a.pulsar({ lista: 'l' }); return a; };

test('un doble toque en reproducir deja un solo audio', async () => {
  const a = enLista(montar({ datos: conLista() }));
  a.archivos.set('x1', { texto: 'audio' });
  a.pulsar({ play: 'c' }); a.pulsar({ play: 'c' });
  await esperar();
  assert.strictEqual(a.$('player').hijosDOM.length, 1);
});

test('borrar el plan abierto vuelve a la lista y muestra el botón +', () => {
  const a = montar({ datos: { ...datos(), planes: [{ id: 'p', t: 'Cena', cat: 'x' }] } });
  a.pulsar({ plan: 'p' });
  a.pulsar({ e: 'p', k: 'planes' });
  a.$('dlg').querySelector('#del').onclick();
  assert.strictEqual(a.ver('planAbierto'), null);
  assert.strictEqual(a.$('fab').hidden, false);
});

test('si la lista abierta desaparece, se limpia y vuelve el botón +', () => {
  const a = enLista(montar({ datos: conLista() }));
  a.almacen['nosotros.v1'] = JSON.stringify(datos());
  a.oyentes.storage({ key: 'nosotros.v1' });
  assert.strictEqual(a.ver('listaAbierta'), null);
  assert.strictEqual(a.$('fab').hidden, false);
});

const audio = { name: 'cancion.mp3', data: 'data:audio/mpeg;base64,AA==' };
const subirAudios = (a, files = [audio]) => a.$('app').onchange({ target: { id: 'audios', files } });

test('subir un audio lo guarda y lo anota en la lista', async () => {
  const a = enLista(montar({ datos: conLista() }));
  await subirAudios(a);
  const nueva = a.estado().listas[0].canciones[1];
  assert.strictEqual(nueva.t, 'cancion');
  assert.ok(a.archivos.has(nueva.pista));
});

test('si el estado se recarga durante la subida, el audio queda en la lista actual', async () => {
  const a = enLista(montar({ datos: conLista() }));
  const p = subirAudios(a);
  a.almacen['nosotros.v1'] = JSON.stringify(conLista());
  a.oyentes.storage({ key: 'nosotros.v1' });
  await p;
  assert.strictEqual(a.estado().listas[0].canciones.length, 2);
});

test('si la lista se borra durante la subida, se borra el archivo y se avisa', async () => {
  const a = enLista(montar({ datos: conLista() }));
  const p = subirAudios(a);
  a.almacen['nosotros.v1'] = JSON.stringify(datos());
  a.oyentes.storage({ key: 'nosotros.v1' });
  await p;
  assert.strictEqual(a.archivos.size, 0);
  assert.match(a.mensajes.join(), /ya no existe/);
});

const foto = 'data:image/jpeg;base64,AA==';
const conFotos = fotos => ({ ...datos(), planes: [{ id: 'p', t: 'Cena', cat: 'x', fotos }] });

test('exportar e importar conserva las fotos', async () => {
  const a = montar({ datos: conFotos(['f1']) });
  a.archivos.set('f1', { data: foto });
  await a.ver('exportar()');
  const copia = JSON.parse(a.descargas[0]);
  const b = montar({ datos: datos() });
  await importar(b, copia); await esperar();
  assert.deepStrictEqual(b.estado().planes[0].fotos, ['f1']);
  assert.strictEqual(b.archivos.get('f1').data, foto);
});

test('exportar avisa las fotos que faltan y cuando no se puede leer', async () => {
  const a = montar({ datos: conFotos(['perdida']) });
  await a.ver('exportar()');
  assert.match(a.mensajes.join(), /sin 1 foto/);
  a.sinBase = true; a.mensajes.length = 0;
  const b = montar({ datos: conFotos(['f1']) });
  b.sinBase = true;
  await b.ver('exportar()');
  assert.match(b.mensajes.join(), /No se pudo exportar/);
  assert.strictEqual(b.descargas.length, 0);
});

test('borrar un plan borra sus fotos guardadas', async () => {
  const a = montar({ datos: conFotos(['f1']) });
  a.archivos.set('f1', { data: foto });
  a.pulsar({ e: 'p', k: 'planes' });
  a.$('dlg').querySelector('#del').onclick();
  await esperar();
  assert.strictEqual(a.archivos.size, 0);
});

test('al guardar el primer archivo se pide almacenamiento persistente y se avisa si lo niegan', async () => {
  let pedidos = 0;
  const a = enLista(montar({ datos: conLista(), navigator: { storage: { persisted: async () => false, persist: async () => { pedidos++; return false; } } } }));
  await subirAudios(a, [audio, audio]); await subirAudios(a); await esperar();
  assert.strictEqual(pedidos, 1);
  assert.strictEqual(a.mensajes.filter(m => /puede borrar/.test(m)).length, 1);
});

test('los conteos al importar incluyen listas, fotos y canciones', async () => {
  const d = { ...conLista(), planes: [{ id: 'p', t: 'x', fotos: ['f1', 'f2'], canciones: [{ id: 'k', t: 'y', pista: 'x2' }] }] };
  const a = montar({ datos: d });
  a.respuesta = false;
  await importar(a, datos());
  assert.match(a.mensajes[0], /Ahora: .*listas 1 · fotos 2 · canciones 2/);
  assert.match(a.mensajes[0], /Archivo: .*listas 0 · fotos 0 · canciones 0/);
});

test('una foto dañada no impide restaurar las demás', async () => {
  const a = montar({ datos: datos(), globales: { fetch: async d => { if (d.endsWith('mala')) throw new Error('dañada'); return { blob: async () => ({ data: d }) }; } } });
  await importar(a, { ...conFotos(['f1', 'f2']), archivos: { f1: 'data:image/jpeg;base64,mala', f2: foto } });
  await esperar();
  assert.deepStrictEqual([...a.archivos.keys()], ['f2']);
  assert.match(a.mensajes.join(), /No se pudo restaurar 1 foto/);
});

test('importar conserva los audios que usa el respaldo descargable', async () => {
  const a = montar({ datos: conLista() });
  a.archivos.set('x1', { texto: 'audio' });
  await importar(a, datos()); await esperar();
  assert.ok(a.archivos.has('x1'));
});

test('si IndexedDB falla una vez, el siguiente intento vuelve a abrirla', async () => {
  const a = montar({ datos: datos() });
  a.sinBase = true;
  await assert.rejects(a.ver('leerArchivo("x")'), /sin base/);
  a.sinBase = false;
  a.archivos.set('x', 1);
  assert.strictEqual(await a.ver('leerArchivo("x")'), 1);
});

test('con el reproductor abierto el botón + sigue visible, sobre su altura', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'estilos.css'), 'utf8');
  assert.doesNotMatch(css, /#player:not\(\[hidden\]\)\) \.fab\{display:none\}/);
  assert.match(css, /#player:not\(\[hidden\]\)\) \.fab\{bottom:calc\([^}]*var\(--player/);
  let medir, alto;
  const a = montar({ datos: datos(), globales: { ResizeObserver: class { constructor(f) { medir = f; } observe() {} } } });
  a.ctx.document.documentElement = { style: { setProperty: (k, v) => { alto = [k, v]; } } };
  a.$('player').offsetHeight = 235;
  medir();
  assert.deepStrictEqual(alto, ['--player', '235px']);
});

test('los contadores de fotos y canciones se leen con texto', () => {
  const a = montar({ datos: { ...datos(), planes: [{ id: 'p', t: 'x', cat: 'c', fotos: ['f1', 'f2'], canciones: [{ id: 'k', t: 'y', pista: 'x2' }] }] } });
  a.pulsar({ f: 'c' });
  assert.match(a.$('app').innerHTML, /2<span class="sr"> fotos<\/span>[\s\S]*1<span class="sr"> canción<\/span>/);
});

test('la interfaz usa iconos en vez de emojis', () => {
  const a = montar({ datos: { ...datos(), notas: [{ id: 'n', t: 'a', vis: 'Compartida' }, { id: 'm', t: 'b' }], presupuestos: [{ id: 'v', t: 'V', tipo: 'Viaje', gastos: [{ id: 'g', t: 'g', valor: 1 }], aportes: [{ id: 'a', quien: 'Ana', valor: 1 }] }] } });
  const pantallas = [a.$('h1').textContent];
  for (const tab of ['presu', 'zona']) { a.ir(tab); pantallas.push(a.$('app').innerHTML); }
  pantallas.push(montar({ crudo: '{roto' }).$('app').innerHTML, fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'));
  for (const h of pantallas) assert.doesNotMatch(h, /\p{Emoji_Presentation}|\u26A0/u);
});

test('una categoría llamada "Todas" se puede abrir', () => {
  const a = montar({ datos: { ...datos(), planes: [{ id: 'p', t: 'Cena', cat: 'Todas' }] } });
  a.pulsar({ f: 'Todas' });
  assert.match(a.$('app').innerHTML, /data-plan="p"/);
  a.pulsar({ cats: '1' });
  assert.match(a.$('app').innerHTML, /class="cats"/);
});

test('conectar desde Mi zona sube lo compartido y deja fuera las notas privadas', async () => {
  const pedidos = [];
  const respuesta = (ok, v) => ({ ok, status: ok ? 200 : 400, text: async () => v === undefined ? '' : JSON.stringify(v) });
  const fetch = async (url, o) => {
    pedidos.push({ url, cuerpo: o.body && JSON.parse(o.body) });
    if (url.includes('grant_type=password')) return respuesta(true, { access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: 'u', email: 'a@prueba.test' } });
    if (url.includes('/miembros')) return respuesta(true, [{ pareja_id: 'pa' }]);
    return respuesta(true, o.body ? JSON.parse(o.body) : []);
  };
  const d = datos();
  d.notas = [{ id: 'n', t: 'Secreto', tag: 'De ti', txt: '', vis: 'Privada' }];
  const a = montar({ datos: d, globales: { fetch } });
  a.ir('zona');
  a.pulsar({}, 'entrar');
  a.enviar({ correo: 'a@prueba.test', clave: 'solo-de-prueba' });
  await esperar();
  const subida = pedidos.find(p => p.url.includes('on_conflict')).cuerpo;
  assert.deepStrictEqual(subida.map(f => f.id), ['v']);
  assert.match(a.$('app').innerHTML, /Sincronizado a las/);
  assert.ok(!('nosotros.sesion' in a.almacen) === false);
  assert.ok(!JSON.stringify(a.almacen).includes('solo-de-prueba'));
});

// Supabase de mentira: sesión, pareja y la tabla `elementos` en memoria.
function servidorFalso() {
  const srv = { filas: new Map(), deposito: new Map(), pedidos: [], pareja: 'pa', vencida: false, falla: null };
  const respuesta = (status, v) => ({ ok: status < 300, status, text: async () => v === undefined ? '' : JSON.stringify(v) });
  srv.fetch = async (url, o = {}) => {
    if (url.startsWith('data:')) return { blob: async () => ({ data: url }) };
    if (url.includes('/storage/')) return archivo(url.split('/object/')[1].replace(/^authenticated\//, ''), url, o);
    const cuerpo = o.body && JSON.parse(o.body);
    srv.pedidos.push({ url, cuerpo, cabeceras: o.headers });
    const fallo = srv.falla?.(url, cuerpo);
    if (fallo) return respuesta(fallo);
    if (url.includes('/auth/v1/token')) return srv.vencida ? respuesta(400) : respuesta(200, { access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: 'u', email: 'a@prueba.test' } });
    if (url.includes('/auth/v1/logout')) return respuesta(204);
    if (url.includes('/miembros')) return respuesta(200, [{ pareja_id: srv.pareja }]);
    if (!cuerpo) return respuesta(200, [...srv.filas.values()].map(f => structuredClone(f)));
    const hechas = cuerpo.filter(f => !srv.filas.has(f.id) || srv.filas.get(f.id).version === f.version);
    for (const f of hechas) srv.filas.set(f.id, { ...structuredClone(f), version: srv.filas.has(f.id) ? f.version + 1 : f.version });
    return respuesta(201, hechas.map(f => ({ id: f.id })));
  };
  // El depósito de fotos: subir dos veces la misma da 409 y borrar lo que no está, 404.
  function archivo(ruta, url, { method = 'GET', body }) {
    srv.pedidos.push({ url, method, ruta });
    const fallo = srv.falla?.(url, undefined, method);
    if (fallo) return respuesta(fallo);
    if (method === 'POST') { if (srv.deposito.has(ruta)) return respuesta(409); srv.deposito.set(ruta, body); return respuesta(200, {}); }
    if (method === 'DELETE') return respuesta(srv.deposito.delete(ruta) ? 200 : 404);
    return srv.deposito.has(ruta) ? { ok: true, status: 200, blob: async () => srv.deposito.get(ruta) } : respuesta(404);
  }
  return srv;
}
const sesionDe = (extra = {}) => JSON.stringify({ usuario: 'u', correo: 'a@prueba.test', token: 't', renovar: 'r', vence: 4e12, ...extra });
const conPlan = () => ({ ...datos(), presupuestos: [], planes: [{ id: 'p', t: 'Cena', cat: 'x' }] });
async function conectado(srv, d = conPlan(), almacen = {}) {
  almacen['nosotros.sesion'] = sesionDe();
  const a = montar({ datos: d, almacen, globales: { fetch: (...x) => srv.fetch(...x) } });
  await esperar();
  return a;
}
async function sincronizarYa(a) { a.ir('zona'); a.pulsar({}, 'sinc'); await esperar(); }

test('desconectar o una sesión vencida no borra la base: lo borrado sin sesión sigue borrado', async () => {
  for (const salida of ['desconectar', 'vencida']) {
    const srv = servidorFalso(), a = await conectado(srv);
    if (salida === 'desconectar') { a.ir('zona'); a.pulsar({}, 'salir'); }
    else { srv.vencida = true; a.almacen['nosotros.sesion'] = sesionDe({ vence: 0 }); await sincronizarYa(a); }
    assert.ok(!('nosotros.sesion' in a.almacen), salida);
    a.ver('S.planes = []; save()');
    srv.vencida = false; a.almacen['nosotros.sesion'] = sesionDe();
    await sincronizarYa(a);
    assert.strictEqual(a.estado().planes.length, 0, salida);
    assert.strictEqual(srv.filas.get('p').borrado, true, salida);
  }
});

test('la base de otro usuario o de otra pareja no se usa', async () => {
  for (const ajena of [{ usuario: 'otro', pareja: 'pa' }, { usuario: 'u', pareja: 'otra' }]) {
    const srv = servidorFalso();
    srv.filas.set('p', { id: 'p', tipo: 'plan', padre_id: null, borrado: false, version: 1, datos: { cat: 'x', t: 'Cena' } });
    const a = await conectado(srv, { ...conPlan(), planes: [] }, { 'nosotros.base': JSON.stringify({ ...ajena, ids: { p: 'algo' } }) });
    assert.strictEqual(a.estado().planes.length, 1);
    assert.strictEqual(srv.filas.get('p').borrado, false);
  }
});

const largo = 'a'.repeat(13000);

test('un elemento demasiado grande conserva la base: la versión corta del servidor no lo pisa', async () => {
  const srv = servidorFalso(), a = await conectado(srv, { ...conPlan(), planes: [{ id: 'p', t: 'Cena', cat: 'x', notas: 'corta' }] });
  a.ver(`S.planes[0].notas = '${largo}'; save()`);
  await sincronizarYa(a); await sincronizarYa(a);
  assert.strictEqual(a.estado().planes[0].notas, largo);
  assert.strictEqual(srv.filas.get('p').datos.notas, 'corta');
  assert.match(a.$('app').innerHTML, /demasiado/);
});

test('no se suben los hijos de un contenedor omitido', async () => {
  const srv = servidorFalso();
  const a = await conectado(srv, { ...datos(), presupuestos: [{ id: 'v', t: largo, tipo: 'Viaje', gastos: [{ id: 'g', t: 'Bus', valor: 5 }], aportes: [] }] });
  assert.ok(!srv.filas.has('v') && !srv.filas.has('g'));
  assert.ok(!('g' in JSON.parse(a.almacen['nosotros.base']).ids));
  assert.strictEqual(a.estado().presupuestos[0].gastos.length, 1);
});

const subidas = srv => srv.pedidos.filter(p => p.url.includes('on_conflict'));
const fallaSubida = url => url.includes('on_conflict') && 500;

test('si la subida falla, lo recibido ya quedó en la base: borrarlo después sí se comparte', async () => {
  const srv = servidorFalso();
  srv.filas.set('q', { id: 'q', tipo: 'plan', padre_id: null, borrado: false, version: 1, datos: { cat: 'x', t: 'De la pareja' } });
  srv.falla = fallaSubida;
  const a = await conectado(srv);
  assert.strictEqual(a.estado().planes.length, 2);
  a.ver("S.planes = S.planes.filter(p => p.id !== 'q'); save()");
  srv.falla = null;
  await sincronizarYa(a);
  assert.strictEqual(a.estado().planes.length, 1);
  assert.strictEqual(srv.filas.get('q').borrado, true);
});

test('la base se guarda después de cada lote subido', async () => {
  const srv = servidorFalso();
  let lotes = 0;
  srv.falla = url => url.includes('on_conflict') && ++lotes === 2 && 500;
  const notas = Array.from({ length: 600 }, (_, i) => ({ id: 'n' + i, t: 'Nota', vis: 'Compartida' }));
  const a = await conectado(srv, { ...datos(), presupuestos: [], notas });
  assert.strictEqual(Object.keys(JSON.parse(a.almacen['nosotros.base']).ids).length, 500);
});

test('importar es restaurar: lo importado gana, revive lo borrado y conserva las fotos', async () => {
  const srv = servidorFalso(), a = await conectado(srv);
  srv.filas.set('p', { ...srv.filas.get('p'), datos: {}, borrado: true, version: 2 });
  const copia = { ...conPlan(), planes: [{ id: 'p', t: 'Cena', cat: 'x', notas: 'de la copia', fotos: ['f1'], soloAqui: true }], archivos: { f1: foto } };
  await importar(a, copia); await esperar();
  await sincronizarYa(a); await sincronizarYa(a);
  assert.strictEqual(a.estado().planes[0]?.notas, 'de la copia');
  assert.ok(a.archivos.has('f1'));
  assert.strictEqual(srv.filas.get('p').borrado, false);
  assert.strictEqual(srv.filas.get('p').datos.notas, 'de la copia');
});

test('una copia con planes de otros ids se empareja y gana, sin duplicar ni traerse lo que no toca', async () => {
  const srv = servidorFalso(), a = await conectado(srv);
  await importar(a, { ...conPlan(), planes: [{ id: 'viejo', t: 'Cena', cat: 'x', notas: 'copia' }] });
  await sincronizarYa(a);
  assert.deepStrictEqual(a.estado().planes.map(p => [p.id, p.notas]), [['p', 'copia']]);
  assert.strictEqual(srv.filas.get('p').datos.notas, 'copia');
});

// Retiene la primera petición que cumpla `cual` hasta llamar a soltar().
function retener(srv, cual) {
  const original = srv.fetch;
  let soltar, retenida = false;
  srv.fetch = async (url, o = {}) => {
    if (!retenida && cual(url, o)) { retenida = true; await new Promise(r => { soltar = r; }); }
    return original(url, o);
  };
  return () => soltar();
}

test('importar o desconectar con una sincronización en curso: esa ya no escribe', async () => {
  for (const corte of ['importar', 'desconectar', 'otra pestaña']) {
    const srv = servidorFalso();
    srv.filas.set('q', { id: 'q', tipo: 'plan', padre_id: null, borrado: false, version: 1, datos: { cat: 'x', t: 'Remoto' } });
    const soltar = retener(srv, url => url.includes('/elementos?select'));
    const a = await conectado(srv);
    if (corte === 'importar') await importar(a, { ...conPlan(), planes: [] });
    else if (corte === 'desconectar') { a.ir('zona'); a.pulsar({}, 'salir'); }
    else a.oyentes.storage({ key: 'nosotros.v1' });
    const antes = [a.almacen['nosotros.v1'], a.almacen['nosotros.base']];
    soltar(); await esperar();
    assert.deepStrictEqual([a.almacen['nosotros.v1'], a.almacen['nosotros.base']], antes, corte);
    assert.strictEqual(subidas(srv).length, 0, corte);
  }
});

test('desconectar mientras sube no escribe la base ni manda más lotes', async () => {
  const srv = servidorFalso(), soltar = retener(srv, url => url.includes('on_conflict'));
  const notas = Array.from({ length: 600 }, (_, i) => ({ id: 'n' + i, t: 'Nota', vis: 'Compartida' }));
  const a = await conectado(srv, { ...datos(), presupuestos: [], notas });
  a.ir('zona'); a.pulsar({}, 'salir');
  const antes = a.almacen['nosotros.base'];
  soltar(); await esperar();
  assert.strictEqual(a.almacen['nosotros.base'], antes);
  assert.strictEqual(subidas(srv).length, 1);
});

const respaldos = a => Object.keys(a.almacen).filter(k => k.startsWith('nosotros.v1.respaldo.')).map(k => JSON.parse(a.almacen[k]));

test('antes de la primera unión se aparta un respaldo, y solo entonces', async () => {
  const srv = servidorFalso();
  srv.filas.set('q', { id: 'q', tipo: 'plan', padre_id: null, borrado: false, version: 1, datos: { cat: 'x', t: 'Remoto' } });
  const a = await conectado(srv);
  assert.deepStrictEqual(respaldos(a).map(r => r.planes.map(p => p.id)), [['p']]);
  await sincronizarYa(a);
  assert.strictEqual(respaldos(a).length, 1);
});

test('si no se puede guardar el respaldo, la primera unión no cambia ni sube nada', async () => {
  const srv = servidorFalso(), almacen = { 'nosotros.sesion': sesionDe() };
  const a = montar({ datos: conPlan(), almacen, globales: { fetch: srv.fetch } });
  a.lleno = true;
  await esperar();
  assert.strictEqual(subidas(srv).length, 0);
  assert.ok(!('nosotros.base' in a.almacen));
});

test('si la primera subida falla, el reintento no repite el respaldo', async () => {
  const srv = servidorFalso();
  srv.falla = fallaSubida;
  const a = await conectado(srv);
  await sincronizarYa(a);
  assert.strictEqual(respaldos(a).length, 1);
});

test('el tamaño se mide en bytes, no en letras', async () => {
  const srv = servidorFalso();
  const a = await conectado(srv, { ...conPlan(), planes: [{ id: 'p', t: 'Cena', cat: 'x', notas: 'ñ'.repeat(7000) }] });
  assert.ok(!srv.filas.has('p'));
  await sincronizarYa(a);
  assert.match(a.$('app').innerHTML, /salvo 1/);
});

test('una fila que el servidor rechaza no frena las demás, ni sube sus hijos', async () => {
  const srv = servidorFalso();
  srv.falla = (url, cuerpo) => url.includes('on_conflict') && cuerpo.some(f => f.id === 'malo') && 400;
  const planes = ['p1', 'p2', 'p3'].map(id => ({ id, t: id, cat: 'x' }));
  const presupuestos = [{ id: 'malo', t: 'V', tipo: 'Viaje', gastos: [{ id: 'g', t: 'Bus', valor: 5 }], aportes: [] }];
  const a = await conectado(srv, { ...datos(), planes, presupuestos });
  assert.deepStrictEqual([...srv.filas.keys()].sort(), ['p1', 'p2', 'p3']);
  const ids = JSON.parse(a.almacen['nosotros.base']).ids;
  assert.ok(ids.p1 && !ids.malo && !ids.g);
  await sincronizarYa(a);
  assert.strictEqual(a.estado().presupuestos[0].gastos.length, 1);
  assert.match(a.$('app').innerHTML, /salvo 1/);
});

test('una fila cambiada en el servidor mientras se subía se rechaza y no se anota en la base', async () => {
  const srv = servidorFalso(), a = await conectado(srv);
  const base = () => JSON.parse(a.almacen['nosotros.base']).ids.p, antes = base();
  const soltar = retener(srv, url => url.includes('on_conflict'));
  a.ver("S.planes[0].notas = 'mía'; save()");
  await sincronizarYa(a);
  srv.filas.set('p', { ...srv.filas.get('p'), version: 7, datos: { ...srv.filas.get('p').datos, notas: 'de la pareja' } });
  soltar(); await esperar();
  assert.strictEqual(srv.filas.get('p').datos.notas, 'de la pareja');
  assert.strictEqual(base(), antes);
  assert.match(a.$('app').innerHTML, /vuelve a sincronizar/);
  const p = subidas(srv).at(-1);
  assert.match(p.url, /select=id/);
  assert.match(p.cabeceras.Prefer, /return=representation/);
  await sincronizarYa(a);
  assert.strictEqual(srv.filas.get('p').version, 8);
  assert.ok(srv.pedidos.some(x => /elementos\?select=[^&]*version/.test(x.url)));
});

test('la migración de versión rechaza escrituras viejas sin tocar la versión al insertar', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', '002_version.sql'), 'utf8');
  assert.match(sql, /add column version bigint not null default 1/);
  assert.match(sql, /before update on elementos/);
  assert.match(sql, /new\.version <> old\.version then return null/);
  assert.doesNotMatch(sql, /before insert/i);
});

test('los planes sembrados tienen el mismo id en cada instalación, sin repetir', () => {
  const ids = () => montar().estado().planes.map(p => p.id);
  const uno = ids();
  assert.deepStrictEqual(ids(), uno);
  assert.strictEqual(new Set(uno).size, uno.length);
  assert.ok(uno.every(id => /^[\w-]{1,64}$/.test(id)));
});

test('un celular que ya tenía ids aleatorios los conserva al cargar', () => {
  const a = montar({ datos: { ...datos(), planes: [{ id: 'k3j9x2', t: 'Salir por un helado', cat: 'Citas románticas' }] } });
  assert.strictEqual(a.estado().planes[0].id, 'k3j9x2');
});

test('desconectar revoca la sesión en el servidor, y sin red desconecta igual', async () => {
  for (const sinRed of [false, true]) {
    const srv = servidorFalso(), a = await conectado(srv);
    if (sinRed) srv.fetch = async () => { throw new Error('sin red'); };
    a.ir('zona'); a.pulsar({}, 'salir');
    assert.ok(!('nosotros.sesion' in a.almacen));
    await esperar();
    const salida = srv.pedidos.find(p => p.url.includes('/auth/v1/logout'));
    assert.strictEqual(salida?.cabeceras.Authorization, sinRed ? undefined : 'Bearer t');
  }
});

test('si cambió la pareja se pide confirmación antes de subir nada', async () => {
  for (const acepta of [false, true]) {
    const srv = servidorFalso(), a = await conectado(srv);
    a.respuesta = acepta; a.mensajes.length = 0; srv.pedidos.length = 0;
    srv.pareja = 'nueva'; srv.filas.clear();
    await sincronizarYa(a);
    assert.match(a.mensajes.join(), /pareja distinta/);
    assert.strictEqual(subidas(srv).length, acepta ? 1 : 0);
    assert.strictEqual('nosotros.sesion' in a.almacen, acepta);
    if (acepta) { a.mensajes.length = 0; await sincronizarYa(a); assert.deepStrictEqual(a.mensajes, []); }
  }
});

test('al pasar una nota compartida a privada se avisa que la pareja pudo verla', async () => {
  const nota = { id: 'n', t: 'Plan sorpresa', tag: 'De ti', vis: 'Compartida' };
  const a = await conectado(servidorFalso(), { ...conPlan(), notas: [nota] });
  const guardar = vis => { a.mensajes.length = 0; a.ver('edit("notas", "n")'); a.enviar({ t: 'Plan sorpresa', tag: 'De ti', vis }); return a.mensajes.join(); };
  assert.strictEqual(guardar('Compartida'), '');
  assert.match(guardar('Privada'), /pudo haberla visto/);
  assert.strictEqual(guardar('Privada'), '');
});

test('sin haber sincronizado nunca, cambiar la visibilidad no avisa', () => {
  const a = montar({ datos: { ...datos(), notas: [{ id: 'n', t: 'x', vis: 'Compartida' }] } });
  a.ver('edit("notas", "n")'); a.enviar({ t: 'x', vis: 'Privada' });
  assert.deepStrictEqual(a.mensajes, []);
});

test('un token vencido se renueva antes de sincronizar', async () => {
  const srv = servidorFalso(), a = await conectado(srv);
  a.almacen['nosotros.sesion'] = sesionDe({ token: 'viejo', vence: 0 });
  srv.pedidos.length = 0;
  await sincronizarYa(a);
  assert.match(srv.pedidos[0].url, /grant_type=refresh_token/);
  assert.strictEqual(JSON.parse(a.almacen['nosotros.sesion']).token, 't');
});

test('con un diálogo abierto no se une nada; se intenta después', async () => {
  const srv = servidorFalso(), a = await conectado(srv);
  srv.filas.set('q', { id: 'q', tipo: 'plan', padre_id: null, borrado: false, version: 1, datos: { cat: 'x', t: 'Remoto' } });
  a.ver('edit("notas")');
  await a.ver('ponerAlDia()');
  assert.strictEqual(a.estado().planes.length, 1);
  a.$('dlg').close();
  await sincronizarYa(a);
  assert.strictEqual(a.estado().planes.length, 2);
});

test('una cuenta sin pareja no sube nada y lo dice', async () => {
  const srv = servidorFalso(), original = srv.fetch;
  srv.fetch = async (url, o) => url.includes('/miembros') ? { ok: true, status: 200, text: async () => '[]' } : original(url, o);
  const a = await conectado(srv);
  a.ir('zona');
  assert.match(a.$('app').innerHTML, /todavía no está unida/);
  assert.strictEqual(subidas(srv).length, 0);
});

test('se baja todo aunque venga en varias páginas', async () => {
  const srv = servidorFalso(), original = srv.fetch;
  const fila = i => ({ id: 'r' + i, tipo: 'plan', padre_id: null, borrado: false, version: 1, datos: { cat: 'x', t: 'R' + i } });
  srv.fetch = async (url, o) => {
    const offset = /elementos\?select.*offset=(\d+)/.exec(url)?.[1];
    if (offset === undefined) return original(url, o);
    const parte = Array.from({ length: offset === '0' ? 1000 : 5 }, (_, i) => fila(+offset + i));
    return { ok: true, status: 200, text: async () => JSON.stringify(parte) };
  };
  const a = await conectado(srv, { ...conPlan(), planes: [] });
  assert.strictEqual(a.estado().planes.length, 1005);
});

test('el service worker guarda todos los archivos que carga la página', () => {
  const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const sw = leer('sw.js');
  for (const [, f] of leer('index.html').matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(sw.includes(`'${f}'`), f);
});

test('un plan que se repite cuenta cada toque y permite quitar la última', () => {
  const d = datos();
  d.planes = [{ id: 'h', cat: 'Citas románticas', t: 'Helado', done: false, fecha: '', notas: '', hecho: '', fotos: [], canciones: [], repite: true, veces: [] }];
  const a = montar({ datos: d });
  a.pulsar({ mas: 'h' });
  a.pulsar({ mas: 'h' });
  let p = a.estado().planes[0];
  assert.strictEqual(p.veces.length, 2);
  assert.strictEqual(p.done, true);
  assert.strictEqual(p.hecho, '2030-03-10');
  a.pulsar({ menos: 'h' });
  a.pulsar({ menos: 'h' });
  p = a.estado().planes[0];
  assert.deepStrictEqual([p.veces.length, p.done, p.hecho], [0, false, '']);
});

test('al sincronizar sube las fotos que faltan allá y baja las que faltan aquí', async () => {
  const llamadas = [], json = v => ({ ok: true, status: 200, text: async () => v === undefined ? '' : JSON.stringify(v) });
  const fetch = async (url, o = {}) => {
    if (url.includes('grant_type=password')) return json({ access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: 'u', email: 'a@prueba.test' } });
    if (url.includes('/miembros')) return json([{ pareja_id: 'pa' }]);
    if (url.includes('/storage/')) {
      llamadas.push(`${o.method || 'GET'} ${url.split('/object/')[1]}`);
      return o.method === 'POST' ? json({}) : { ok: true, status: 200, blob: async () => ({ data: 'de-ella' }) };
    }
    if (o.body) return json(JSON.parse(o.body).map(f => ({ id: f.id })));
    return json([{ id: 'suya', tipo: 'foto', padre_id: 'p', datos: {}, borrado: false, version: 1 }]);
  };
  const d = datos();
  d.planes = [{ id: 'p', cat: 'C', t: 'X', done: false, fecha: '', notas: '', hecho: '', fotos: ['mia'], canciones: [] }];
  const a = montar({ datos: d, globales: { fetch, TextEncoder } });
  a.archivos.set('mia', { data: 'mi-foto' });
  a.ir('zona'); a.pulsar({}, 'entrar'); a.enviar({ correo: 'a@prueba.test', clave: 'solo-de-prueba' });
  await esperar(); await esperar();
  assert.deepStrictEqual(llamadas.sort(), ['GET authenticated/fotos/pa/suya.jpg', 'POST fotos/pa/mia.jpg']);
  assert.deepStrictEqual(a.archivos.get('suya'), { data: 'de-ella' });
  assert.deepStrictEqual([...a.estado().planes[0].fotos].sort(), ['mia', 'suya']);
});

const enDeposito = id => `fotos/pa/${id}.jpg`;
const subidasA = (srv, id) => srv.pedidos.filter(p => p.method === 'POST' && p.ruta === enDeposito(id)).length;
// La pareja borra esas filas y, como hace su celular, también el archivo.
function borraLaPareja(srv, ...ids) {
  for (const id of ids) {
    const f = srv.filas.get(id);
    srv.filas.set(id, { ...f, datos: {}, borrado: true, version: f.version + 1 });
    srv.deposito.delete(enDeposito(id));
  }
}
async function conFotoSubida(srv) {
  const a = montar({ datos: { ...conPlan(), planes: [{ id: 'p', t: 'Cena', cat: 'x', fotos: ['f1'] }] }, globales: { fetch: (...x) => srv.fetch(...x) } });
  a.archivos.set('f1', { data: foto });
  a.almacen['nosotros.sesion'] = sesionDe();
  await sincronizarYa(a);
  assert.ok(srv.deposito.has(enDeposito('f1')));
  return a;
}

test('una foto que revive porque aquí se editó el plan se vuelve a subir', async () => {
  const srv = servidorFalso(), a = await conFotoSubida(srv);
  borraLaPareja(srv, 'p', 'f1');
  a.ver("S.planes[0].notas = 'sigue'; save()");
  await sincronizarYa(a);
  assert.strictEqual(srv.filas.get('f1').borrado, false);
  assert.ok(srv.deposito.has(enDeposito('f1')));
});

test('una foto que la pareja borró y vuelve con una copia importada se vuelve a subir', async () => {
  const srv = servidorFalso(), a = await conFotoSubida(srv);
  borraLaPareja(srv, 'f1');
  await sincronizarYa(a);
  assert.deepStrictEqual(a.estado().planes[0].fotos, []);
  assert.deepStrictEqual(JSON.parse(a.almacen['nosotros.fotos']).ids, []);
  await importar(a, { ...conPlan(), planes: [{ id: 'p', t: 'Cena', cat: 'x', fotos: ['f1'] }], archivos: { f1: foto } });
  await esperar();
  await sincronizarYa(a);
  assert.ok(srv.deposito.has(enDeposito('f1')));
  await sincronizarYa(a);
  assert.strictEqual(subidasA(srv, 'f1'), 2, 'ya subida, no se repite');
});

const conRepetible = extra => ({ ...datos(), planes: [{ id: 'h', cat: 'Citas románticas', t: 'Helado', done: false, fecha: '', notas: '', hecho: '', fotos: [], canciones: [], repite: true, veces: [], ...extra }] });
function cambiarRepite(a, repite) {
  // El diálogo llega relleno: la fecha en que se hizo viaja de vuelta tal cual.
  const hecho = a.estado().planes[0].hecho;
  a.ver('edit("planes", "h")');
  a.enviar({ t: 'Helado', cat: 'Citas románticas', hecho, repite });
  return a.estado().planes[0];
}
const SE_REPITE = 'Sí, contar cada vez', UNA_SOLA = 'No, se hace una vez';

test('volver a activar "¿Se repite?" conserva las veces', () => {
  const veces = ['2030-01-01#aa', '2030-02-01#bb'];
  const a = montar({ datos: conRepetible({ veces, done: true, hecho: '2030-02-01' }) });
  cambiarRepite(a, UNA_SOLA);
  const p = cambiarRepite(a, SE_REPITE);
  assert.deepStrictEqual([p.veces, p.done, p.hecho], [veces, true, '2030-02-01']);
});

test('quitar la última vez la deja anotada como quitada', () => {
  const a = montar({ datos: conRepetible({ veces: ['2030-01-01#aa', '2030-02-01#bb'], done: true, hecho: '2030-02-01' }) });
  a.pulsar({ menos: 'h' });
  assert.deepStrictEqual([a.estado().planes[0].veces, a.estado().planes[0].quitadas], [['2030-01-01#aa'], ['2030-02-01#bb']]);
});

const borrados = srv => srv.pedidos.filter(p => p.method === 'DELETE').length;
const porBorrar = a => JSON.parse(a.almacen['nosotros.borrar'] || '{"ids":[]}').ids;
const quitarFoto = a => a.ver('S.planes[0].fotos = []; save()');

test('quitar una foto borra su archivo del depósito', async () => {
  const srv = servidorFalso(), a = await conFotoSubida(srv);
  quitarFoto(a);
  await sincronizarYa(a);
  assert.ok(!srv.deposito.has(enDeposito('f1')));
  assert.deepStrictEqual(porBorrar(a), []);
});

test('si el depósito falla al borrar, se reintenta en la próxima sincronización', async () => {
  for (const falla of [500, 403, 'sin red']) {
    const srv = servidorFalso(), a = await conFotoSubida(srv);
    srv.falla = (url, cuerpo, method) => { if (method !== 'DELETE') return null; if (falla === 'sin red') throw new Error(falla); return falla; };
    quitarFoto(a);
    await sincronizarYa(a);
    assert.deepStrictEqual(porBorrar(a), ['f1'], String(falla));
    srv.falla = null;
    await sincronizarYa(a);
    assert.ok(!srv.deposito.has(enDeposito('f1')), String(falla));
    assert.deepStrictEqual(porBorrar(a), []);
    await sincronizarYa(a);
    assert.strictEqual(borrados(srv), 2, 'ya borrado, no se repite');
  }
});

test('si el archivo ya no está en el depósito, sale de la cola', async () => {
  const comoSupabase = { ok: false, status: 400, text: async () => '{"statusCode":"404","error":"not_found","message":"Object not found"}' };
  for (const respuesta of [null, comoSupabase]) {
    const srv = servidorFalso(), a = await conFotoSubida(srv), original = srv.fetch;
    srv.deposito.clear();
    if (respuesta) srv.fetch = async (url, o = {}) => o.method === 'DELETE' ? respuesta : original(url, o);
    quitarFoto(a);
    await sincronizarYa(a);
    assert.deepStrictEqual(porBorrar(a), []);
  }
});

test('una foto revivida antes del reintento no se borra del depósito', async () => {
  const srv = servidorFalso(), a = await conFotoSubida(srv);
  srv.falla = (url, cuerpo, method) => method === 'DELETE' && 500;
  quitarFoto(a);
  await sincronizarYa(a);
  srv.falla = null;
  srv.filas.set('f1', { ...srv.filas.get('f1'), borrado: false, version: 3 }); // la pareja la restauró
  await sincronizarYa(a);
  assert.ok(srv.deposito.has(enDeposito('f1')));
  assert.deepStrictEqual(porBorrar(a), []);
});

test('si se corta justo al subir la fila borrada, el archivo queda en la cola', async () => {
  const srv = servidorFalso(), a = await conFotoSubida(srv);
  const soltar = retener(srv, (url, o) => url.includes('on_conflict') && o.body.includes('"f1"'));
  quitarFoto(a);
  await sincronizarYa(a);
  a.oyentes.storage({ key: 'nosotros.v1' });
  soltar(); await esperar();
  assert.deepStrictEqual(porBorrar(a), ['f1']);
});

const hecho = () => conRepetible({ repite: false, done: true, hecho: '2030-01-05' });

test('convertir un plan hecho cuenta la primera vez con el mismo id en los dos celulares', () => {
  const [a, b] = [0, 1].map(() => cambiarRepite(montar({ datos: hecho() }), SE_REPITE));
  assert.deepStrictEqual(a.veces, ['2030-01-05#primera']);
  assert.deepStrictEqual(b.veces, a.veces);
  assert.deepStrictEqual([a.done, a.hecho], [true, '2030-01-05']);
});

test('si la primera vez ya se había quitado, la nueva lleva otro id', () => {
  const a = montar({ datos: conRepetible({ repite: false, done: true, hecho: '2030-01-05', quitadas: ['2030-01-05#primera'] }) });
  const p = cambiarRepite(a, SE_REPITE);
  assert.strictEqual(p.veces.length, 1);
  assert.notStrictEqual(p.veces[0], '2030-01-05#primera');
});

test('una foto que se quitó mientras bajaba no se guarda', async () => {
  const srv = servidorFalso();
  srv.filas.set('p', { id: 'p', tipo: 'plan', padre_id: null, borrado: false, version: 1, datos: { cat: 'x', t: 'Cena' } });
  srv.filas.set('suya', { id: 'suya', tipo: 'foto', padre_id: 'p', datos: {}, borrado: false, version: 1 });
  srv.deposito.set(enDeposito('suya'), { data: foto });
  const soltar = retener(srv, url => url.includes('/storage/'));
  const a = await conectado(srv, { ...conPlan(), planes: [] });
  assert.deepStrictEqual(a.estado().planes[0].fotos, ['suya']);
  quitarFoto(a);
  soltar(); await esperar();
  assert.ok(!a.archivos.has('suya'));
  assert.deepStrictEqual(JSON.parse(a.almacen['nosotros.fotos']).ids, []);
});

test('borrar una foto desde el visor la quita del plan, del celular y del depósito', async () => {
  const srv = servidorFalso(), a = await conFotoSubida(srv);
  a.pulsar({ plan: 'p' });
  a.pulsar({ foto: 'f1' });
  a.$('dlg').querySelector('#quitar').onclick();
  assert.match(a.mensajes.join(), /También se borra en el celular de tu pareja/);
  await sincronizarYa(a);
  assert.deepStrictEqual(a.estado().planes[0].fotos, []);
  assert.ok(!a.archivos.has('f1') && !srv.deposito.has(enDeposito('f1')));
});

test('una foto que ya está en el depósito (409) cuenta como subida', async () => {
  const dentroDe400 = { ok: false, status: 400, text: async () => '{"statusCode":"409","error":"Duplicate"}' };
  for (const respuesta of [null, dentroDe400]) {
    const srv = servidorFalso(), original = srv.fetch;
    srv.deposito.set(enDeposito('f1'), { data: foto });
    if (respuesta) srv.fetch = async (url, o = {}) => url.includes('/storage/') && o.method === 'POST' ? respuesta : original(url, o);
    const a = montar({ datos: conFotos(['f1']), globales: { fetch: (...x) => srv.fetch(...x) } });
    a.archivos.set('f1', { data: foto });
    a.almacen['nosotros.sesion'] = sesionDe();
    await sincronizarYa(a);
    assert.deepStrictEqual(JSON.parse(a.almacen['nosotros.fotos']).ids, ['f1']);
    assert.match(a.$('app').innerHTML, /Sincronizado a las/);
  }
});

test('enviar fotos abre el menú de compartir; si se cancela no descarga y sin menú descarga', async () => {
  const cancelar = Object.assign(new Error('cancelado'), { name: 'AbortError' });
  for (const caso of ['compartir', 'cancelar', 'sin menú']) {
    const compartidos = [], bajadas = [];
    const navigator = caso === 'sin menú' ? {} : { canShare: () => true, share: async x => { if (caso === 'cancelar') throw cancelar; compartidos.push(x); } };
    const a = montar({ datos: conFotos(['f1', 'f2']), navigator, globales: { File: class { constructor(partes, nombre) { this.name = nombre; } } } });
    a.ctx.document.createElement = () => ({ click() { bajadas.push(this.download); } });
    a.archivos.set('f1', { data: foto }); a.archivos.set('f2', { data: foto });
    await a.ver('enviarFotos(S.planes[0])');
    const nombres = ['Cena 1.jpg', 'Cena 2.jpg'];
    assert.deepStrictEqual(compartidos.flatMap(x => x.files.map(f => f.name)), caso === 'compartir' ? nombres : [], caso);
    assert.deepStrictEqual(bajadas, caso === 'sin menú' ? nombres : [], caso);
  }
});
