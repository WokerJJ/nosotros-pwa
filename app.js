'use strict';
const KEY = 'nosotros.v1';
const CATS = {
  'Citas románticas': ['🕯️', ['Ver juntos el atardecer','Tener una cita bajo las estrellas','Hacer un picnic para dos','Ir a cenar a un restaurante bonito','Ver películas','Cocinar juntos','Salir por un helado','Tener una cita de café','Bailar una canción romántica','Escribirnos cartas de amor','Ver el amanecer juntos','Tener citas sorpresa']],
  'Momentos tiernos': ['🥹', ['Darnos un beso bajo la lluvia','Hacernos muchas fotos juntos','Tener una canción que sea nuestra','Intercambiar sacos o camisas','Darnos besitos en la frente','Crear una playlist juntos','Crear una cajita de recuerdos','Celebrar nuestros meses juntos','Tener apodos cariñosos','Abrazarnos sin ningún motivo','Escribirnos pequeñas notas de amor']],
  'Aventuras y diversión': ['🎢', ['Hacer un viaje improvisado','Ir a un parque de diversiones','Hacer una caminata por la naturaleza','Visitar pueblos nuevos','Ir a un glamping','Hacer un viaje por carretera','Ir a jugar bolos','Hacer una noche de juegos','Aprender a bailar juntos','Probar algo que ninguno haya hecho']],
  'Planes de pareja': ['🌙', ['Contarnos nuestros sueños y metas','Hablar de nuestro futuro','Aprender algo nuevo juntos','Hacer ejercicio juntos','Hacer una lista de lugares por conocer','Apoyarnos en nuestros proyectos','Acompañarnos en los días difíciles','Orar juntos','Celebrar nuestros logros','Crear tradiciones solamente nuestras']],
  'Momentos románticos y coquetos': ['❤️', ['Tener una noche romántica con velas','Hacernos una sesión de fotos','Sorprendernos con detalles','Pasar un día entero juntos','Preparar una noche especial','Tener una cita elegante']],
  'Sueños por cumplir': ['✈️', ['Conocer una playa juntos','Hacer nuestro primer viaje como pareja','Conocer una ciudad nueva','Ver la nieve juntos','Hacer un viaje en carretera','Conocer otro país','Celebrar nuestros cumpleaños juntos','Pasar una Navidad juntos','Recibir el Año Nuevo juntos','Visitar un lugar que siempre hayamos soñado']],
  'Pequeños detalles que enamoran': ['💌', ['Recibir flores sin motivo especial','Que me dediques una canción','Que me abraces por detrás','Que me tomes de la mano al caminar','Recordar pequeños detalles del otro','Celebrar San Valentín juntos','Tener citas incluso después de muchos años','Elegirnos y cuidarnos todos los días']]
};
const TAGS = ['De ti', 'Ideas de detalles', 'Personal'];

function seed() {
  const planes = [];
  for (const [cat, [, items]] of Object.entries(CATS)) for (const t of items) planes.push({ id: uid(), cat, t, done: false, fecha: '', notas: '' });
  return { nombre: '', planes, fechas: [
    { id: 'inicio', t: 'Primera salida', fecha: '2030-01-01' },
  ], notas: [] };
}
function load() {
  const raw = localStorage.getItem(KEY);
  if (raw) try { return normalizar(JSON.parse(raw)); } catch (e) { localStorage.setItem(KEY + '.roto', raw); } // no perder lo guardado
  return seed();
}
let S = load(), tab = 'planes', filtro = 'Todas';
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// --- fechas ---
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const diff = s => Math.round((parse(s) - today()) / 864e5);
const cuando = n => n === 0 ? 'hoy' : n > 0 ? `en ${n} día${n === 1 ? '' : 's'}` : `hace ${-n} día${n === -1 ? '' : 's'}`;
function nextMonthly(s) { // próximo "mesversario": mismo día del mes, desde hoy
  const d0 = parse(s), t = today();
  for (let i = 0; i < 14; i++) {
    const m = t.getMonth() + i, last = new Date(t.getFullYear(), m + 1, 0).getDate();
    const c = new Date(t.getFullYear(), m, Math.min(d0.getDate(), last));
    if (c >= t && c > d0) return Math.round((c - t) / 864e5);
  }
  return null;
}

// --- diálogo genérico: campos [{k,label,type,opts}] ---
function form(title, fields, v, onSave, onDel) {
  const d = $('dlg');
  d.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3>` + fields.map(f => {
    const val = esc(v[f.k] ?? '');
    const inp = f.type === 'textarea' ? `<textarea name="${f.k}">${val}</textarea>`
      : f.type === 'select' ? `<select name="${f.k}">${f.opts.map(o => `<option${o === v[f.k] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input type="${f.type || 'text'}" name="${f.k}" value="${val}">`;
    return `<label>${esc(f.label)}${f.req ? inp.replace(/^<(\w+)/, '<$1 required') : inp}</label>`;
  }).join('') + `<div class="row"><button class="btn main" value="ok">Guardar</button><button class="btn" value="x" formnovalidate>Cancelar</button>${onDel ? '<button class="btn del" value="del" type="button" id="del">Borrar</button>' : ''}</div></form>`;
  const fm = d.querySelector('form');
  fm.onsubmit = e => {
    if (e.submitter && e.submitter.value === 'ok') {
      const o = {}; fields.forEach(f => o[f.k] = fm.elements[f.k].value.trim());
      if (fields.some(f => f.req && !o[f.k])) { e.preventDefault(); return; }
      onSave(o); save(); render();
    }
  };
  if (onDel) d.querySelector('#del').onclick = () => { if (confirm('¿Borrar?')) { onDel(); save(); render(); d.close(); } };
  d.showModal();
}

// --- vistas ---
function render() {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  $('h1').textContent = S.nombre ? `Hola, ${S.nombre} 💜` : 'Nosotros 💜';
  const ini = S.fechas.find(f => f.id === 'inicio');
  const hay = ini && ini.fecha, n = hay ? Math.max(0, -diff(ini.fecha)) : 0;
  $('dias').textContent = hay ? `${n} día${n === 1 ? '' : 's'}` : '';
  $('sub').textContent = hay ? `desde nuestra primera salida · mesversario ${cuando(nextMonthly(ini.fecha) ?? 0)}` : '';
  $('app').innerHTML = { planes: vPlanes, fechas: vFechas, zona: vZona }[tab]();
}
function vPlanes() {
  const hechos = S.planes.filter(p => p.done).length, n = S.planes.length;
  const cats = Object.keys(CATS), extra = [...new Set(S.planes.map(p => p.cat))].filter(c => !cats.includes(c));
  const all = [...cats, ...extra];
  let h = `<div>${hechos} de ${n} planes hechos</div><div class="bar"><i style="width:${n ? hechos / n * 100 : 0}%"></i></div>`;
  h += `<div class="chips">` + ['Todas', ...all].map(c => `<button class="chip${c === filtro ? ' on' : ''}" aria-pressed="${c === filtro}" data-f="${esc(c)}">${esc(c)}</button>`).join('') + `</div>`;
  const show = filtro === 'Todas' ? all : [filtro];
  let any = false;
  for (const c of show) {
    const ps = S.planes.filter(p => p.cat === c);
    if (!ps.length) continue; any = true;
    h += `<h2>${(CATS[c] || ['📌'])[0]} ${esc(c)}</h2>` + ps.map(p => `<div class="it${p.done ? ' done' : ''}"><input type="checkbox" class="corazon" aria-label="Hecho: ${esc(p.t)}" data-c="${p.id}"${p.done ? ' checked' : ''}><button class="t" data-e="${p.id}"><b>${esc(p.t)}</b>${p.fecha ? `<small>📅 ${esc(p.fecha)}</small>` : ''}${p.notas ? `<small>${esc(p.notas)}</small>` : ''}</button></div>`).join('');
  }
  return h + (any ? '' : '<div class="empty">Sin planes aquí. Toca + para agregar.</div>');
}
function vFechas() {
  const fs = [...S.fechas].sort((a, b) => { if (!a.fecha || !b.fecha) return !a.fecha - !b.fecha; const x = diff(a.fecha), y = diff(b.fecha); return (x >= 0) === (y >= 0) ? (x >= 0 ? x - y : y - x) : (x >= 0 ? -1 : 1); });
  return fs.length ? fs.map(f => `<div class="it"><button class="t" data-e="${f.id}"><b>${esc(f.t)}</b><small>${f.fecha ? esc(f.fecha) + ' · ' + cuando(diff(f.fecha)) : 'sin fecha'}</small></button></div>`).join('') : '<div class="empty">Sin fechas. Toca + para agregar.</div>';
}
function vZona() {
  return `<div class="note">🔒 Esta zona vive solo en este celular. Ideas, cosas que quieres recordar de la otra persona, sorpresas.</div>` +
    (S.notas.length ? S.notas.map(n => `<div class="it"><button class="t" data-e="${n.id}"><b>${esc(n.t)}</b><small>${esc(n.tag)}${n.txt ? ' · ' + esc(n.txt.slice(0, 80)) : ''}</small></button></div>`).join('') : '<div class="empty">Sin notas. Toca + para agregar.</div>') +
    `<div class="row"><button class="btn" id="exp">Exportar copia</button><button class="btn" id="imp">Importar copia</button><button class="btn" id="nom">Mi nombre</button></div><input type="file" id="file" accept="application/json" hidden>`;
}

// --- acciones ---
const planF = () => [{ k: 't', label: 'Plan', req: 1 }, { k: 'cat', label: 'Categoría', type: 'select', opts: [...new Set([...Object.keys(CATS), ...S.planes.map(p => p.cat)])] }, { k: 'fecha', label: 'Fecha (opcional)', type: 'date' }, { k: 'notas', label: 'Notas', type: 'textarea' }];
const fechaF = [{ k: 't', label: 'Qué', req: 1 }, { k: 'fecha', label: 'Fecha', type: 'date', req: 1 }];
const notaF = [{ k: 't', label: 'Título', req: 1 }, { k: 'tag', label: 'Etiqueta', type: 'select', opts: TAGS }, { k: 'txt', label: 'Nota', type: 'textarea' }];
function edit(kind, id) {
  const arr = S[kind], it = arr.find(x => x.id === id);
  const cfg = { planes: ['Plan', planF()], fechas: ['Fecha', fechaF], notas: ['Nota', notaF] }[kind];
  form(cfg[0], cfg[1], it || (kind === 'notas' ? { tag: TAGS[0] } : kind === 'planes' ? { cat: filtro === 'Todas' ? 'Citas románticas' : filtro } : {}), o => {
    if (it) Object.assign(it, o); else arr.push({ id: uid(), done: false, ...o });
  }, it && it.id !== 'inicio' ? () => arr.splice(arr.indexOf(it), 1) : null);
}
$('app').onclick = e => {
  const t = e.target, c = t.closest('[data-e]'), f = t.closest('[data-f]');
  if (t.dataset.c) { const p = S.planes.find(x => x.id === t.dataset.c); p.done = t.checked; save(); render(); }
  else if (f) { filtro = f.dataset.f; render(); }
  else if (c) edit({ planes: 'planes', fechas: 'fechas', zona: 'notas' }[tab], c.dataset.e);
  else if (t.id === 'exp') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
    a.download = 'nosotros-copia.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  else if (t.id === 'imp') $('file').click();
  else if (t.id === 'nom') pedirNombre();
};
$('app').onchange = e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  e.target.files[0].text().then(tx => {
    const n = normalizar(JSON.parse(tx));
    if (confirm('Esto reemplaza los datos de este celular. ¿Continuar?')) { S = n; save(); render(); }
  }).catch(() => alert('Archivo no válido'));
};
$('fab').onclick = () => edit({ planes: 'planes', fechas: 'fechas', zona: 'notas' }[tab]);
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); scrollTo(0, 0); } };
function pedirNombre() { form('¿Cómo te llamas?', [{ k: 'nombre', label: 'Nombre' }], { nombre: S.nombre }, o => { S.nombre = o.nombre; }); }

// --- self-check de la lógica de fechas (solo avisa en consola) ---
console.assert(cuando(0) === 'hoy' && cuando(1) === 'en 1 día' && cuando(-2) === 'hace 2 días', 'cuando()');
console.assert(nextMonthly('2000-01-31') !== null, 'nextMonthly()');

render();
if (!S.nombre) pedirNombre();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
