// Detalle de un plan (fotos y canciones), pestaña de música y reproductor.
'use strict';
let planAbierto = null, listaAbierta = null, urls = [];

const boton = (attrs, icono, texto, clase = 'btn') => `<button class="${clase}" ${attrs}>${ICO[icono]}${texto}</button>`;
const filaCancion = c => `<div class="it">${boton(`data-play="${c.id}" aria-label="Reproducir ${esc(c.t)}"`, 'play', '', 'redondo')}<span class="t"><b>${esc(c.t)}</b><small>${c.pista ? 'En este celular' : enlace(c.url).tipo === 'spotify' ? 'Spotify' : 'YouTube'}</small></span>${boton(`data-quitar="${c.id}" aria-label="Quitar ${esc(c.t)}"`, 'cerrar', '', 'redondo')}</div>`;
const listaCanciones = a => a.length ? a.map(filaCancion).join('') : '<div class="empty">Sin canciones todavía.</div>';

function vPlan(p) {
  return boton('data-volver="plan"', 'volver', 'Volver') +
    `<div class="it${p.done ? ' done' : ''}"><input type="checkbox" class="corazon" aria-label="Hecho: ${esc(p.t)}" data-c="${p.id}"${p.done ? ' checked' : ''}><span class="t"><b>${esc(p.t)}</b>${p.done && p.hecho ? `<small>Lo hicimos el ${legible(p.hecho, hoyISO(), { day: 'numeric', month: 'long', year: 'numeric' })}</small>` : p.fecha ? `<small>Planeado para el ${legible(p.fecha, hoyISO())}</small>` : ''}</span><button class="btn" data-e="${p.id}" data-k="planes">Editar</button></div>` +
    (p.notas ? `<div class="note">${esc(p.notas)}</div>` : '') +
    `<h2>Fotos</h2><div class="fotos">${p.fotos.map(f => `<button data-foto="${f}" aria-label="Ver foto"><img data-img="${f}" alt="Recuerdo de ${esc(p.t)}"></button>`).join('')}<label class="mas">${ICO.foto}Agregar<input type="file" accept="image/*" multiple id="fotos" class="sr"></label></div>` +
    `<h2>Canciones</h2>${listaCanciones(p.canciones)}<div class="row">${boton('data-nueva="enlace"', 'nota', 'Agregar canción')}</div>`;
}

function vMusica() {
  const l = S.listas.find(x => x.id === listaAbierta);
  if (!l) return `<div class="note">Armen listas para cada momento. Las de Spotify y YouTube necesitan internet; los audios del celular suenan sin conexión.</div>` +
    (S.listas.length ? S.listas.map(x => `<div class="it">${ICO.musica}<button class="t" data-lista="${x.id}"><b>${esc(x.t)}</b><small>${x.canciones.length} ${x.canciones.length === 1 ? 'canción' : 'canciones'}</small></button></div>`).join('') : '<div class="empty">Sin listas. Toca + para crear la primera.</div>');
  return boton('data-volver="lista"', 'volver', 'Listas') + `<h2>${esc(l.t)}</h2>${listaCanciones(l.canciones)}` +
    `<div class="row">${boton('data-nueva="enlace"', 'nota', 'Pegar enlace', 'btn main')}<label class="btn">${ICO.nota}Subir audios<input type="file" accept="audio/*" multiple id="audios" class="sr"></label><button class="btn del" data-borrar-lista="1">Borrar lista</button></div>`;
}

// Dueño de las canciones que se están viendo: un plan o una lista.
const duenio = () => tab === 'musica' ? S.listas.find(l => l.id === listaAbierta) : S.planes.find(p => p.id === planAbierto);

// Las fotos se cargan después de dibujar.
function pintarFotos() {
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  if (!planAbierto) return;
  document.querySelectorAll('[data-img]').forEach(img => leerArchivo(img.dataset.img).then(b => { if (b) { img.src = URL.createObjectURL(b); urls.push(img.src); } }).catch(() => {}));
}

let cola = [], actual = null, urlAudio = null, turno = 0; // turno: solo el último toque llega a sonar
async function reproducir(c, todas) {
  const mio = ++turno;
  cola = todas; actual = c;
  const caja = $('player');
  if (urlAudio) { URL.revokeObjectURL(urlAudio); urlAudio = null; }
  caja.innerHTML = `<div class="ahora"><b>${esc(c.t)}</b><button class="redondo" data-cerrar="1" aria-label="Cerrar reproductor">${ICO.cerrar}</button></div>`;
  caja.hidden = false;
  if (c.url) {
    const e = enlace(c.url);
    caja.insertAdjacentHTML('beforeend', `<iframe title="Reproductor de ${e.tipo}" src="${esc(e.embed)}" height="${e.tipo === 'spotify' ? 80 : 180}" allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" referrerpolicy="strict-origin-when-cross-origin"></iframe>`);
    return;
  }
  const blob = await leerArchivo(c.pista);
  if (mio !== turno) return;
  if (!blob) return alert('Ese audio ya no está en este celular.');
  const a = document.createElement('audio'); a.controls = true; a.src = urlAudio = URL.createObjectURL(blob);
  a.onended = () => { const sig = cola.slice(cola.indexOf(c) + 1).find(x => x.pista); if (sig) reproducir(sig, cola); };
  caja.append(a); a.play().catch(() => {});
  if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: c.t, artist: 'Nosotros' });
}
function cerrarReproductor() {
  turno++; actual = null; $('player').innerHTML = ''; $('player').hidden = true;
  if (urlAudio) { URL.revokeObjectURL(urlAudio); urlAudio = null; }
}

function nuevaCancion() {
  const d = duenio();
  form('Agregar canción', [{ k: 't', label: 'Nombre', req: 1 }, { k: 'url', label: 'Enlace de Spotify o YouTube Music', req: 1, mode: 'url', check: v => enlace(v) ? '' : 'Pega el enlace completo (Compartir → Copiar enlace)' }], {}, o => d.canciones.push({ id: uid(), ...o }));
}

// El dueño se busca por id después de guardar: S pudo recargarse o el dueño borrarse mientras tanto.
async function subir(archivos, tipo, idDuenio, preparar, anotar) {
  try {
    for (const f of archivos) {
      const i = uid();
      await guardarArchivo(i, await preparar(f));
      const d = S[tipo].find(x => x.id === idDuenio);
      if (!d) { await borrarArchivo(i); alert('No se guardó el archivo: el plan o la lista ya no existe.'); break; }
      anotar(d, i, f); save();
      pedirPersistencia().catch(() => {}); // sin await: no frena las siguientes
    }
  } catch (e) { alert('No se pudo guardar el archivo (¿sin espacio?).'); }
  render();
}

function verFoto(id) {
  const d = $('dlg'), src = document.querySelector(`[data-img="${id}"]`).src;
  d.onclose = null;
  d.innerHTML = `<h3 id="dlg-titulo">Recuerdo</h3><img class="grande" src="${src}" alt="Foto"><div class="row"><button class="btn" id="cerrar">Cerrar</button><button class="btn del" id="quitar">Borrar foto</button></div>`;
  d.querySelector('#cerrar').onclick = () => d.close();
  d.querySelector('#quitar').onclick = () => {
    if (!confirm('¿Borrar esta foto?')) return;
    const p = duenio(); p.fotos.splice(p.fotos.indexOf(id), 1); save(); borrarArchivo(id); d.close(); render();
  };
  d.showModal();
}

// Devuelve true si el toque era de recuerdos o música.
function clicRecuerdos(t) {
  const q = s => t.closest(s);
  const volver = q('[data-volver]'), plan = q('[data-plan]'), lista = q('[data-lista]'), play = q('[data-play]'), quitar = q('[data-quitar]'), foto = q('[data-foto]');
  if (volver) { if (volver.dataset.volver === 'plan') planAbierto = null; else listaAbierta = null; render(); }
  else if (plan) { planAbierto = plan.dataset.plan; render(); scrollTo(0, 0); }
  else if (lista) { listaAbierta = lista.dataset.lista; render(); }
  else if (q('[data-nueva]')) nuevaCancion();
  else if (play) { const d = duenio(); reproducir(d.canciones.find(x => x.id === play.dataset.play), d.canciones); }
  else if (quitar) {
    const d = duenio(), c = d.canciones.find(x => x.id === quitar.dataset.quitar);
    if (confirm(`¿Quitar "${c.t}"?`)) {
      d.canciones.splice(d.canciones.indexOf(c), 1); save(); if (c.pista) borrarArchivo(c.pista); if (actual === c) cerrarReproductor(); render();
    }
  } else if (q('[data-borrar-lista]')) {
    const l = duenio();
    if (confirm(`¿Borrar la lista "${l.t}" y sus audios?`)) {
      l.canciones.forEach(c => c.pista && borrarArchivo(c.pista)); S.listas.splice(S.listas.indexOf(l), 1); listaAbierta = null; save(); cerrarReproductor(); render();
    }
  } else if (foto) verFoto(foto.dataset.foto);
  else return false;
  return true;
}
