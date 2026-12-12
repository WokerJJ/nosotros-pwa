'use strict';
const KEY = 'nosotros.v1';
const CATS = { // el icono de cada categoría sale de iconos.js (D13)
  'Citas románticas': ['Ver juntos el atardecer','Tener una cita bajo las estrellas','Hacer un picnic para dos','Ir a cenar a un restaurante bonito','Ver películas','Cocinar juntos','Salir por un helado','Tener una cita de café','Bailar una canción romántica','Escribirnos cartas de amor','Ver el amanecer juntos','Tener citas sorpresa'],
  'Momentos tiernos': ['Darnos un beso bajo la lluvia','Hacernos muchas fotos juntos','Tener una canción que sea nuestra','Intercambiar sacos o camisas','Darnos besitos en la frente','Crear una playlist juntos','Crear una cajita de recuerdos','Celebrar nuestros meses juntos','Tener apodos cariñosos','Abrazarnos sin ningún motivo','Escribirnos pequeñas notas de amor'],
  'Aventuras y diversión': ['Hacer un viaje improvisado','Ir a un parque de diversiones','Hacer una caminata por la naturaleza','Visitar pueblos nuevos','Ir a un glamping','Hacer un viaje por carretera','Ir a jugar bolos','Hacer una noche de juegos','Aprender a bailar juntos','Probar algo que ninguno haya hecho'],
  'Planes de pareja': ['Contarnos nuestros sueños y metas','Hablar de nuestro futuro','Aprender algo nuevo juntos','Hacer ejercicio juntos','Hacer una lista de lugares por conocer','Apoyarnos en nuestros proyectos','Acompañarnos en los días difíciles','Orar juntos','Celebrar nuestros logros','Crear tradiciones solamente nuestras'],
  'Momentos románticos y coquetos': ['Tener una noche romántica con velas','Hacernos una sesión de fotos','Sorprendernos con detalles','Pasar un día entero juntos','Preparar una noche especial','Tener una cita elegante'],
  'Sueños por cumplir': ['Conocer una playa juntos','Hacer nuestro primer viaje como pareja','Conocer una ciudad nueva','Ver la nieve juntos','Hacer un viaje en carretera','Conocer otro país','Celebrar nuestros cumpleaños juntos','Pasar una Navidad juntos','Recibir el Año Nuevo juntos','Visitar un lugar que siempre hayamos soñado'],
  'Pequeños detalles que enamoran': ['Recibir flores sin motivo especial','Que me dediques una canción','Que me abraces por detrás','Que me tomes de la mano al caminar','Recordar pequeños detalles del otro','Celebrar San Valentín juntos','Tener citas incluso después de muchos años','Elegirnos y cuidarnos todos los días']
};
const TAGS = ['De ti', 'Ideas de detalles', 'Personal'];

function seed() {
  const planes = [];
  for (const [cat, items] of Object.entries(CATS)) for (const t of items) planes.push({ id: idSemilla(cat, t), cat, t, done: false, fecha: '', notas: '', hecho: '', fotos: [], canciones: [] });
  return { nombre: '', pareja: '', planes, fechas: [
    { id: 'inicio', t: 'Primera salida', fecha: '' }
  ], notas: [], presupuestos: [], listas: [] };
}
const ROTO = KEY + '.roto', RESPALDO = KEY + '.respaldo';
let danado = false; // en esta sesión se encontraron datos ilegibles
const copias = prefijo => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(k => k.startsWith(prefijo)).sort();
// Guarda una copia con marca de tiempo, sin pisar ninguna anterior.
function apartar(prefijo, texto) {
  let marca = Date.now();
  while (localStorage.getItem(`${prefijo}.${marca}`) !== null) marca++;
  localStorage.setItem(`${prefijo}.${marca}`, texto);
}
function descargar(texto, nombre) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const descargarUltima = (prefijo, nombre) => descargar(localStorage.getItem(copias(prefijo).pop()), nombre);
const botonRoto = '<button class="btn" id="roto">Descargar copia dañada</button>';
function load() {
  const raw = localStorage.getItem(KEY);
  if (raw) try { return normalizar(JSON.parse(raw)); } catch (e) { // no perder lo guardado
    if (!copias(ROTO).some(k => localStorage.getItem(k) === raw)) apartar(ROTO, raw);
    danado = true;
  }
  localStorage.removeItem('nosotros.base'); // sin datos propios no se puede saber qué se borró
  return seed();
}
let S = load(), tab = 'planes', filtro = null, abierto = null; // filtro: categoría abierta; abierto: id del presupuesto en detalle
let latido = null; // plan recién sumado: se anima una vez
let sel = iso(new Date()), mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// --- fechas ---
const hoyISO = () => iso(new Date());
let diaPintado; // día con el que se dibujó la pantalla

// --- foco: cada redibujo reemplaza los controles ---
function selector(el) {
  if (!el || !el.dataset) return '';
  if (el.id) return `#${el.id}`;
  return Object.entries(el.dataset).map(([k, v]) => `[data-${k}="${v.replace(/["\\]/g, '\\$&')}"]`).join('');
}
const enfocar = s => { if (s) document.querySelector(s)?.focus({ preventScroll: true }); };

// --- diálogo genérico: campos [{k,label,type,opts}] ---
function form(title, fields, v, onSave, onDel) {
  const d = $('dlg'), origen = selector(document.activeElement);
  d.onclose = () => enfocar(origen);
  d.innerHTML = `<form method="dialog"><h3 id="dlg-titulo">${esc(title)}</h3>` + fields.map(f => {
    const val = esc(v[f.k] ?? '');
    const inp = f.type === 'textarea' ? `<textarea name="${f.k}">${val}</textarea>`
      : f.type === 'select' ? `<select name="${f.k}">${f.opts.map(o => `<option${o === v[f.k] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input type="${f.type || 'text'}"${f.type === 'date' ? ` min="${FECHA_MIN}" max="${FECHA_MAX}"` : ''}${f.mode ? ` inputmode="${f.mode}"` : ''} name="${f.k}" value="${val}">`;
    return `<label>${esc(f.label)}${f.req ? inp.replace(/^<(\w+)/, '<$1 required') : inp}</label>`;
  }).join('') + `<p class="error" role="alert"></p><div class="row"><button class="btn main" value="ok">Guardar</button><button class="btn" value="x" formnovalidate>Cancelar</button>${onDel ? '<button class="btn del" value="del" type="button" id="del">Borrar</button>' : ''}</div></form>`;
  const fm = d.querySelector('form');
  fm.onsubmit = e => {
    if (e.submitter && e.submitter.value === 'ok') {
      const o = {}; fields.forEach(f => o[f.k] = fm.elements[f.k].value.trim());
      if (fields.some(f => f.req && !o[f.k])) { e.preventDefault(); return; }
      const mal = fields.map(f => f.type === 'date' && o[f.k] && !fechaValida(o[f.k]) ? 'Revisa la fecha' : f.check && f.check(o[f.k], o)).find(Boolean);
      if (mal) { e.preventDefault(); fm.querySelector('.error').textContent = mal; return; }
      onSave(o); save(); render();
    }
  };
  if (onDel) d.querySelector('#del').onclick = () => { if (confirm('¿Borrar?')) { onDel(); save(); render(); d.close(); } };
  d.showModal();
}

// --- vistas ---
function render() {
  diaPintado = hoyISO();
  const foco = selector(document.activeElement);
  document.querySelectorAll('nav button').forEach(b => {
    b.classList.toggle('on', b.dataset.t === tab);
    if (b.dataset.t === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('h1').textContent = S.nombre ? `Hola, ${S.nombre}` : 'Nosotros';
  const ini = S.fechas.find(f => f.id === 'inicio');
  const hay = ini && ini.fecha, n = hay ? Math.max(0, -diff(ini.fecha, hoyISO())) : 0;
  $('dias').textContent = hay ? `${n} día${n === 1 ? '' : 's'}` : '';
  $('sub').textContent = hay ? `desde nuestra primera salida · mesversario ${cuando(proximoMesversario(ini.fecha, hoyISO()) ?? 0)}` : '';
  const aviso = danado ? `<div class="note" role="alert">${ICO.alerta}No pudimos leer tus datos guardados. Apartamos una copia sin cambios: descárgala antes de seguir.<div class="row">${botonRoto}</div></div>` : '';
  // Lo abierto pudo borrarse (aquí o en otra pestaña).
  if (!S.planes.some(p => p.id === planAbierto)) planAbierto = null;
  if (!S.listas.some(l => l.id === listaAbierta)) listaAbierta = null;
  $('fab').hidden = (tab === 'planes' && !!planAbierto) || (tab === 'musica' && !!listaAbierta);
  $('fab').setAttribute('aria-label', tab === 'presu' && S.presupuestos.some(p => p.id === abierto) ? 'Agregar aporte' : 'Agregar');
  $('app').innerHTML = aviso + { planes: vPlanes, fechas: vFechas, presu: vPresu, zona: vZona, musica: vMusica }[tab]();
  pintarFotos();
  completarVisibles();
  enfocar(foco);
  latido = null;
}
const vecesTxt = n => n === 1 ? '1 vez' : `${n} veces`;
// Un plan que se repite suma con cada toque; los demás se marcan una sola vez.
const corazon = p => p.repite
  ? `<button class="sumar${p.veces.length ? ' con' : ''}${p.id === latido ? ' latido' : ''}" data-mas="${p.id}" aria-label="Sumar una vez: ${esc(p.t)}. Van ${vecesTxt(p.veces.length)}"><i aria-hidden="true">${p.veces.length ? '♥' : '♡'}</i><b aria-hidden="true">${p.veces.length || '+'}</b></button>`
  : `<input type="checkbox" class="corazon" aria-label="Hecho: ${esc(p.t)}" data-c="${p.id}"${p.done ? ' checked' : ''}>`;
const tachado = p => p.done && !p.repite ? ' done' : '';
const filaPlan = p => `<div class="it${tachado(p)}">${corazon(p)}<button class="t" data-plan="${p.id}"><b>${esc(p.t)}</b>${p.repite && p.done ? `<small>${vecesTxt(p.veces.length)} · la última el ${legible(p.hecho, hoyISO())}</small>` : p.done && p.hecho ? `<small>Hecho el ${legible(p.hecho, hoyISO())}</small>` : p.fecha ? `<small>${legible(p.fecha, hoyISO())} · ${cuando(diff(p.fecha, hoyISO()))}</small>` : ''}${p.fotos.length || p.canciones.length ? `<small>${p.fotos.length ? `${ICO.foto}${p.fotos.length}<span class="sr"> foto${p.fotos.length === 1 ? '' : 's'}</span>` : ''} ${p.canciones.length ? `${ICO.nota}${p.canciones.length}<span class="sr"> ${p.canciones.length === 1 ? 'canción' : 'canciones'}</span>` : ''}</small>` : ''}</button></div>`;
const categorias = () => [...new Set([...Object.keys(CATS), ...S.planes.map(p => p.cat)])];
const avance = ps => `<span class="bar"><i style="width:${ps.length ? ps.filter(p => p.done).length / ps.length * 100 : 0}%"></i></span>`;
function vPlanes() {
  const plan = S.planes.find(p => p.id === planAbierto);
  if (plan) return vPlan(plan);
  if (filtro !== null) {
    const ps = S.planes.filter(p => p.cat === filtro);
    return `<button class="btn" data-cats="1">${ICO.volver}Categorías</button><h2>${ICO[filtro] || ICO.otra} ${esc(filtro)}</h2>` + (ps.length ? ps.map(filaPlan).join('') : '<div class="empty">Sin planes aquí. Toca + para agregar.</div>');
  }
  return `<div>${S.planes.filter(p => p.done).length} de ${S.planes.length} planes hechos</div>${avance(S.planes)}<div class="cats">` + categorias().map(c => {
    const ps = S.planes.filter(p => p.cat === c);
    return ps.length ? `<button class="cat" data-f="${esc(c)}">${ICO[c] || ICO.otra}<b>${esc(c)}</b><small>${ps.filter(p => p.done).length}/${ps.length} hechos</small>${avance(ps)}</button>` : '';
  }).join('') + `</div>`;
}
const MARCAS = { mes: ['♥', 'Mesversario'], fecha: ['●', 'Fecha'], plan: ['◆', 'Plan'] };
function evento(e) {
  const marca = `<span class="m ${e.tipo}" aria-hidden="true">${MARCAS[e.tipo][0]}</span><span class="sr">${MARCAS[e.tipo][1]}</span>`;
  const txt = `<b>${esc(e.t)}</b><small>${e.fecha ? `${legible(e.fecha, hoyISO())} · ${cuando(diff(e.fecha, hoyISO()))}` : 'sin fecha'}</small>`;
  return `<div class="it">${marca}${e.tipo === 'mes' ? `<div class="t">${txt}</div>` : `<button class="t" data-e="${e.id}" data-k="${e.tipo === 'plan' ? 'planes' : 'fechas'}">${txt}</button>`}</div>`;
}
function vFechas() {
  const y = mes.getFullYear(), m = mes.getMonth(), cs = celdas(y, m), dias = cs.filter(Boolean), hoy = hoyISO();
  const delMes = eventos(S, dias[0], dias[dias.length - 1]);
  const titulo = mes.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
  let h = `<div class="cal-top"><button class="btn" data-m="-1" aria-label="Mes anterior">‹</button><h2>${titulo}</h2><button class="btn" data-m="1" aria-label="Mes siguiente">›</button></div>`;
  h += `<div class="cal">` + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span class="sem" aria-hidden="true">${d}</span>`).join('');
  h += cs.map(f => {
    if (!f) return '<span></span>';
    const ev = delMes.filter(e => e.fecha === f), tipos = [...new Set(ev.map(e => e.tipo))];
    return `<button class="dia${f === hoy ? ' hoy' : ''}${f === sel ? ' sel' : ''}" data-d="${f}" aria-pressed="${f === sel}" aria-label="${esc([legible(f, hoy, { day: 'numeric', month: 'long' }), ...ev.map(e => `${MARCAS[e.tipo][1]}: ${e.t}`)].join(', '))}">${+f.slice(8)}<i>${tipos.map(t => `<span class="m ${t}">${MARCAS[t][0]}</span>`).join('')}</i></button>`;
  }).join('') + `</div>`;
  h += `<p class="leyenda">` + Object.entries(MARCAS).map(([k, [c, n]]) => `<span><span class="m ${k}" aria-hidden="true">${c}</span> ${n}</span>`).join('') + `</p>`;
  const delDia = delMes.filter(e => e.fecha === sel);
  if (sel) h += `<h2>${legible(sel, hoy, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>` + (delDia.length ? delDia.map(evento).join('') : '<div class="empty">Día libre. Toca + para planear algo.</div>');
  const esteMes = hoy.slice(0, 7) === dias[0].slice(0, 7);
  const lim = parse(hoy); lim.setDate(lim.getDate() + 60);
  const prox = esteMes ? eventos(S, hoy, iso(lim)) : delMes;
  h += `<h2>${esteMes ? 'Desde hoy' : 'En ' + titulo}</h2>` + (prox.length ? prox.map(evento).join('') : `<div class="empty">Nada ${esteMes ? 'en los próximos 60 días' : 'este mes'}.</div>`);
  const sin = S.fechas.filter(f => !f.fecha);
  return h + (sin.length ? '<h2>Sin fecha</h2>' + sin.map(f => evento({ ...f, tipo: 'fecha' })).join('') : '');
}
const TIPOS = ['Viaje', 'Cita', 'Detalle', 'Otro'];
const frasco = pct => `<span class="frasco" role="img" aria-label="${pct}% ahorrado"><i style="height:${pct}%"></i><b>${pct}%</b></span>`;
function vPresu() {
  const p = S.presupuestos.find(x => x.id === abierto);
  if (!p) return `<div class="note">${ICO.frasco}Hagan cuentas juntos para un viaje o un plan. Es un registro en este celular: la app no mueve dinero.</div>` +
    (S.presupuestos.length ? S.presupuestos.map(x => `<div class="it">${frasco(resumen(x).pct)}<button class="t" data-p="${x.id}"><b>${esc(x.t)}</b><small>${esc(x.tipo)} · ${resumenTxt(resumen(x))}</small></button></div>`).join('') : '<div class="empty">Sin presupuestos. Toca + para empezar uno.</div>');
  const filas = (arr, kind, nombre) => arr.length ? arr.map(x => `<div class="it"><button class="t" data-x="${x.id}" data-k="${kind}"><b>${esc(x[nombre])}</b><small>${pesos(x.valor)}</small></button></div>`).join('') : '<div class="empty">Nada todavía.</div>';
  const r = resumen(p);
  return `<button class="btn" id="volver">‹ Presupuestos</button><div class="detalle">${frasco(r.pct)}<div><h2>${esc(p.t)}</h2><small>${esc(p.tipo)} · ${resumenTxt(r)}</small></div></div>` +
    `<div class="row"><button class="btn main" data-n="gastos">+ Gasto</button><button class="btn" data-e="${p.id}" data-k="presupuestos">Editar</button></div>` +
    `<h2>Gastos previstos</h2>${filas(p.gastos, 'gastos', 't')}<h2>Aportes</h2>${p.aportes.length ? filas(p.aportes, 'aportes', 'quien') : '<div class="empty">Toca + para agregar un aporte.</div>'}`;
}
// Diálogo para un gasto o un aporte dentro del presupuesto abierto.
function mover(kind, id) {
  const p = S.presupuestos.find(x => x.id === abierto), arr = p[kind], it = arr.find(x => x.id === id), gasto = kind === 'gastos';
  const dos = aportantes(S), quien = it && (dos.find(n => n.toLowerCase() === it.quien.toLowerCase()) || it.quien);
  const primero = gasto ? { k: 't', label: 'En qué', req: 1 } : { k: 'quien', label: 'Quién aporta', type: 'select', opts: [...new Set([...dos, ...(quien ? [quien] : [])])] };
  form(gasto ? 'Gasto previsto' : 'Aporte', [primero, { k: 'valor', label: 'Valor en pesos', mode: 'numeric', req: 1, check: v => dinero(v) ? '' : 'Escribe pesos sin decimales, por ejemplo 50.000' }], it && !gasto ? { ...it, quien } : it || {}, o => {
    o.valor = dinero(o.valor);
    if (it) Object.assign(it, o); else arr.push({ id: uid(), ...o });
  }, it ? () => arr.splice(arr.indexOf(it), 1) : null);
}

function vZona() {
  const s = sesion();
  return `<div class="note">${ICO.candado}${s ? `Conectado como ${esc(s.correo)}. Se comparte: planes y sus fotos, fechas, listas con enlaces, ahorros y notas «Compartida». Las notas privadas y los audios se quedan en este celular.` : 'Todo esto vive solo en este celular. Conéctate para compartirlo con tu pareja.'} La copia exportada incluye las notas privadas y las fotos, pero no los audios.</div>` +
    `<div class="row">${s ? '<button class="btn main" id="sinc">Sincronizar</button><button class="btn" id="salir">Desconectar</button>' : '<button class="btn main" id="entrar">Conectar</button>'}</div><p class="estado" role="status">${esc(estadoSync)}</p>` +
    (S.notas.length ? S.notas.map(n => `<div class="it"><button class="t" data-e="${n.id}"><b>${esc(n.t)}</b><small><span class="vis${n.vis === 'Compartida' ? ' si' : ''}">${n.vis === 'Compartida' ? ICO.corazon + 'Compartida' : ICO.candado + 'Privada'}</span> ${esc(n.tag)}${n.txt ? ' · ' + esc(n.txt.slice(0, 80)) : ''}</small></button></div>`).join('') : '<div class="empty">Sin notas. Toca + para agregar.</div>') +
    `<div class="row"><button class="btn" id="exp">Exportar copia</button><button class="btn" id="imp">Importar copia</button><button class="btn" id="nom">Nosotros dos</button>${!danado && copias(ROTO).length ? botonRoto : ''}${copias(RESPALDO).length ? '<button class="btn" id="resp">Descargar respaldo previo</button>' : ''}</div><input type="file" id="file" accept="application/json" hidden>`;
}

// --- acciones ---
const UNA_VEZ = 'No, se hace una vez', CADA_VEZ = 'Sí, contar cada vez';
const planF = it => [it ? { k: 't', label: 'Plan', req: 1 } : { k: 't', label: 'Plan (uno por línea para agregar varios)', type: 'textarea', req: 1 }, { k: 'cat', label: 'Categoría', type: 'select', opts: categorias() }, { k: 'nueva', label: 'O una categoría nueva (opcional)' }, { k: 'fecha', label: 'Fecha (opcional)', type: 'date' }, { k: 'repite', label: '¿Se repite?', type: 'select', opts: [UNA_VEZ, CADA_VEZ] }, ...(it && it.done && !it.repite ? [{ k: 'hecho', label: 'Lo hicimos el', type: 'date' }] : []), { k: 'notas', label: 'Notas', type: 'textarea' }];
const fechaF = [{ k: 't', label: 'Qué', req: 1 }, { k: 'fecha', label: 'Fecha', type: 'date', req: 1 }];
const notaF = [{ k: 't', label: 'Título', req: 1 }, { k: 'tag', label: 'Etiqueta', type: 'select', opts: TAGS }, { k: 'txt', label: 'Nota', type: 'textarea' }, { k: 'vis', label: 'Quién la puede ver', type: 'select', opts: ['Privada', 'Compartida'] }];
const listaF = [{ k: 't', label: 'Nombre de la lista', req: 1 }];
const presuF = [{ k: 't', label: 'Para qué', req: 1 }, { k: 'tipo', label: 'Tipo', type: 'select', opts: TIPOS }];
function edit(kind, id, base = {}) {
  const arr = S[kind], it = arr.find(x => x.id === id);
  const cfg = { planes: ['Plan', planF(it)], fechas: ['Fecha', fechaF], notas: ['Nota', notaF], presupuestos: ['Presupuesto', presuF], listas: ['Lista', listaF] }[kind];
  form(cfg[0], cfg[1], (it && kind === 'planes' ? { ...it, repite: it.repite ? CADA_VEZ : UNA_VEZ } : it) || (kind === 'notas' ? { tag: TAGS[0] } : kind === 'planes' ? { cat: filtro ?? 'Citas románticas' } : base), o => {
    const { nueva, repite, ...datos } = o;
    const cuenta = repite === CADA_VEZ;
    if (nueva) datos.cat = nueva;
    const dejaDeCompartir = it?.vis === 'Compartida' && datos.vis === 'Privada' && (sesion() || localStorage.getItem('nosotros.pareja'));
    if (it) {
      Object.assign(it, datos);
      // Las veces ya contadas se conservan; si no hay, lo que ya estaba hecho cuenta como la primera.
      if (cuenta && !it.repite) {
        it.repite = true;
        // Id fijo: si los dos convierten el mismo plan, es una sola vez. Si ya se quitó, va con otro.
        const fija = `${it.hecho || hoyISO()}#primera`, primera = it.quitadas?.includes(fija) ? `${fija.split('#')[0]}#${uid()}` : fija;
        ponerVeces(it, it.veces?.length ? it.veces : it.done ? [primera] : []);
      }
      else if (!cuenta && it.repite) it.repite = false;
    }
    else for (const t of kind === 'planes' ? lineas(datos.t) : [datos.t]) {
      const extra = { planes: { done: false, hecho: '', fotos: [], canciones: [] }, presupuestos: { gastos: [], aportes: [] }, listas: { canciones: [] } }[kind];
      const item = { id: uid(), ...extra, ...datos, ...(t !== undefined && { t }), ...(cuenta && { repite: true, veces: [] }) };
      arr.push(item);
      if (kind === 'presupuestos') abierto = item.id;
      if (kind === 'listas') listaAbierta = item.id;
    }
    if (dejaDeCompartir) alert('Se quitará del celular de tu pareja al sincronizar, pero pudo haberla visto.');
  }, it && it.id !== 'inicio' ? () => { arr.splice(arr.indexOf(it), 1); (it.fotos || []).forEach(borrarArchivo); } : null);
}
$('app').onclick = e => {
  const t = e.target, c = t.closest('[data-e]'), f = t.closest('[data-f]');
  if (t.dataset.c) { const p = S.planes.find(x => x.id === t.dataset.c); p.done = t.checked; if (t.checked && !p.hecho) p.hecho = hoyISO(); save(); render(); }
  else if (t.closest('[data-mas]')) {
    const p = S.planes.find(x => x.id === t.closest('[data-mas]').dataset.mas);
    ponerVeces(p, [...p.veces, `${hoyISO()}#${uid()}`]); latido = p.id; save(); render(); navigator.vibrate?.(30);
  }
  else if (t.closest('[data-menos]')) {
    const p = S.planes.find(x => x.id === t.closest('[data-menos]').dataset.menos);
    if (confirm('¿Quitar la última vez?')) {
      p.quitadas = [...(p.quitadas || []), ...p.veces.slice(-1)]; // anotada, para que no vuelva al sincronizar
      ponerVeces(p, p.veces.slice(0, -1)); save(); render();
    }
  }
  else if (clicRecuerdos(t)) return;
  else if (f) { filtro = f.dataset.f; render(); }
  else if (t.closest('[data-cats]')) { filtro = null; render(); }
  else if (c) edit(c.dataset.k || { planes: 'planes', zona: 'notas' }[tab], c.dataset.e);
  else if (t.closest('[data-p]')) { abierto = t.closest('[data-p]').dataset.p; render(); scrollTo(0, 0); }
  else if (t.closest('[data-x]')) { const x = t.closest('[data-x]'); mover(x.dataset.k, x.dataset.x); }
  else if (t.dataset.n) mover(t.dataset.n);
  else if (t.id === 'volver') { abierto = null; render(); }
  else if (t.closest('[data-d]')) { sel = t.closest('[data-d]').dataset.d; render(); }
  else if (t.closest('[data-m]')) { mes = new Date(mes.getFullYear(), mes.getMonth() + +t.closest('[data-m]').dataset.m, 1); sel = ''; render(); }
  else if (t.id === 'exp') {
    exportar();
  }
  else if (t.id === 'roto') descargarUltima(ROTO, 'nosotros-copia-danada.json');
  else if (t.id === 'resp') descargarUltima(RESPALDO, 'nosotros-copia-respaldo.json');
  else if (t.id === 'imp') $('file').click();
  else if (t.id === 'nom') pedirNombres();
  else if (t.id === 'entrar') pedirCuenta();
  else if (t.id === 'sinc') ponerAlDia();
  else if (t.id === 'salir' && confirm('¿Desconectar este celular? Tus datos se quedan aquí.')) { salir(); estadoSync = ''; render(); }
};
$('app').onchange = e => {
  const { id, files } = e.target;
  if (id === 'fotos') return subir([...files], 'planes', duenio().id, reducir, (p, i) => p.fotos.push(i));
  if (id === 'audios') return subir([...files], 'listas', duenio().id, f => f, (l, i, f) => l.canciones.push({ id: uid(), t: f.name.replace(/\.\w+$/, ''), pista: i }));
  if (id !== 'file' || !files[0]) return;
  files[0].text().then(tx => {
    const copia = JSON.parse(tx), n = normalizar(copia);
    const compartida = sesion() ? '\nAl sincronizar, lo del archivo gana también en el celular de tu pareja.' : '';
    if (!confirm(`Esto reemplaza los datos de este celular.\nAhora: ${conteos(S)}\nArchivo: ${conteos(n)}${compartida}\n¿Continuar?`)) return;
    [...n.planes, ...n.listas].forEach(x => delete x.soloAqui); // restaurar vuelve a compartirlo
    try { apartar(RESPALDO, JSON.stringify(S)); localStorage.setItem(KEY, JSON.stringify(n)); }
    catch (err) { alert('No se pudo guardar (¿sin espacio?). No se cambió nada.'); return; }
    try { restaurar(n); } catch (err) { localStorage.removeItem('nosotros.base'); }
    S = n; abierto = planAbierto = listaAbierta = null; render();
    restaurarFotos(copia.archivos);
  }).catch(() => alert('Archivo no válido'));
};
// La copia incluye las fotos; los audios no (pesan demasiado).
async function exportar() {
  try {
    const archivos = {};
    let faltan = 0;
    for (const id of S.planes.flatMap(p => p.fotos)) { const b = await leerArchivo(id); if (b) archivos[id] = await aTexto(b); else faltan++; }
    descargar(JSON.stringify({ ...S, archivos }), 'nosotros-copia.json');
    if (faltan) alert(`La copia se descargó sin ${faltan} foto${faltan === 1 ? ' que ya no está' : 's que ya no están'} en este celular.`);
  } catch (e) { alert('No se pudo exportar la copia. Inténtalo de nuevo.'); }
}
async function restaurarFotos(archivos) {
  let fallas = 0;
  for (const [id, d] of Object.entries(archivos || {}))
    if (/^[\w-]+$/.test(id) && String(d).startsWith('data:image/'))
      try { await guardarArchivo(id, await (await fetch(d)).blob()); } catch (e) { fallas++; }
  render();
  if (fallas) alert(`No se pudo restaurar ${fallas} foto${fallas === 1 ? '' : 's'} de la copia.`);
}
// El botón + se sube según lo que mida el reproductor (audio, Spotify y YouTube difieren).
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => document.documentElement.style.setProperty('--player', $('player').offsetHeight + 'px')).observe($('player'));
$('player').onclick = e => { if (e.target.closest('[data-cerrar]')) cerrarReproductor(); };
$('fab').onclick = () => tab === 'musica' ? edit('listas') : tab === 'presu' && S.presupuestos.some(p => p.id === abierto) ? mover('aportes') : edit({ planes: 'planes', fechas: 'fechas', presu: 'presupuestos', zona: 'notas' }[tab], undefined, tab === 'fechas' ? { fecha: sel } : {});
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; abierto = planAbierto = listaAbierta = null; filtro = null; render(); scrollTo(0, 0); } };
function pedirNombres() {
  const ini = S.fechas.find(f => f.id === 'inicio');
  form('¿Quiénes son?', [
    { k: 'nombre', label: 'Tu nombre', req: 1 },
    { k: 'pareja', label: 'El nombre de tu pareja', req: 1, check: (v, o) => v.toLowerCase() === o.nombre.toLowerCase() ? 'Los dos nombres deben ser distintos' : '' },
    { k: 'inicio', label: 'Primera salida (opcional)', type: 'date' }
  ], { nombre: S.nombre, pareja: S.pareja, inicio: ini ? ini.fecha : '' }, o => {
    S.nombre = o.nombre; S.pareja = o.pareja;
    ponerInicio(S, o.inicio);
  });
}

// --- sincronización ---
let estadoSync = '', enCurso = false;
const avisar = texto => { estadoSync = texto; if (tab === 'zona' && !$('dlg').open) render(); };
async function ponerAlDia() {
  if (enCurso || danado || !sesion()) return;
  enCurso = true; avisar('Sincronizando…');
  try {
    const r = await sincronizar(() => $('dlg').open ? null : S, (nuevo, sobran, primera) => {
      if (primera) apartar(RESPALDO, JSON.stringify(S)); // si no cabe, no se une nada
      S = normalizar(nuevo); save(); sobran.forEach(id => borrarArchivo(id).catch(() => {})); render();
    }, () => confirm('Esta cuenta está unida a una pareja distinta a la de antes. ¿Compartir con ella lo que hay en este celular?'), id => S.planes.some(p => p.fotos.includes(id)));
    if (r?.fotosBajadas && !$('dlg').open) render();
    avisar(!r ? '' : r.rechazada ? 'No se subió nada y este celular quedó desconectado.' : r.omitidas ? `Sincronizado, salvo ${r.omitidas} elemento(s) con demasiado texto o que el servidor no aceptó.` : r.atrasadas ? 'Algo cambió mientras se subía: vuelve a sincronizar.' : r.fotosPendientes ? `Sincronizado. ${r.fotosPendientes} foto(s) quedan para la próxima.` : `Sincronizado a las ${new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}.`);
  } catch (e) {
    avisar(e.sinPareja ? 'Esta cuenta todavía no está unida a una pareja.' : !sesion() ? 'La sesión venció: vuelve a conectarte.' : 'No se pudo sincronizar. Revisa el internet e inténtalo de nuevo.');
  } finally { enCurso = false; }
}
function pedirCuenta() {
  form('Conectar', [{ k: 'correo', label: 'Correo', type: 'email', req: 1 }, { k: 'clave', label: 'Contraseña', type: 'password', req: 1 }], {}, async o => {
    avisar('Entrando…');
    try { await entrar(o.correo, o.clave); }
    catch (e) { return avisar(e.status === 400 ? 'Correo o contraseña incorrectos.' : 'No se pudo conectar. Revisa el internet.'); }
    ponerAlDia();
  });
}

// La app puede quedar abierta de un día para otro.
document.addEventListener('visibilitychange', () => {
  const hoy = hoyISO();
  if (document.visibilityState !== 'hidden') ponerAlDia();
  if (document.visibilityState === 'hidden' || hoy === diaPintado) return;
  if (sel === diaPintado) { sel = hoy; mes = new Date(parse(hoy).getFullYear(), parse(hoy).getMonth(), 1); }
  render();
});

// Otra pestaña guardó: se recarga para no pisar sus cambios con un estado viejo.
addEventListener('storage', e => {
  if (e.key !== KEY && e.key !== null) return;
  cortar();
  $('dlg').close(); S = load(); render();
});

$('fab').innerHTML = ICO.mas;
const PESTANAS = { planes: 'Planes', fechas: 'Calendario', musica: 'Música', presu: 'Ahorros', zona: 'Mi zona' };
document.querySelectorAll('nav button').forEach(b => { b.innerHTML = ICO[b.dataset.t] + PESTANAS[b.dataset.t]; });
render();
if (!danado && (!S.nombre || !S.pareja)) pedirNombres();
ponerAlDia();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
