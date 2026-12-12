// Lógica pura (sin DOM): se usa en el navegador y se prueba con `node --test`.
'use strict';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Id fijo para los planes iniciales: así dos instalaciones no los duplican al unirse.
const idSemilla = (cat, t) => 'plan-' + t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 59);

const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const esFecha = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;

const FECHA_MIN = '2000-01-01', FECHA_MAX = '2100-12-31';
const fechaValida = s => esFecha(s) && s >= FECHA_MIN && s <= FECHA_MAX; // para lo que se escribe en un campo

const texto = v => typeof v === 'string' ? v : '';
const idSeguro = v => typeof v === 'string' && /^[\w-]+$/.test(v) ? v.slice(0, 64) : uid(); // 64: máximo del servidor
const fecha = v => esFecha(v) ? v : '';

const monto = v => Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
// COP sin decimales: "$ 50.000" o "50.000,00". Lo demás (decimales, signos, texto, 0) devuelve 0.
const dinero = s => {
  const m = /^\s*\$?\s*(\d+|\d{1,3}(?:\.\d{3})+)(?:,00)?\s*$/.exec(s);
  const n = m ? Number(m[1].replace(/\./g, '')) : 0;
  return Number.isSafeInteger(n) ? n : 0;
};
const pesos = n => '$ ' + n.toLocaleString('es-CO');

// Las dos personas que pueden aportar: siempre dos nombres distintos, sin importar mayúsculas.
function aportantes({ nombre, pareja }) {
  const igual = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const yo = (nombre || '').trim() || 'Yo', otro = (pareja || '').trim() || 'Mi pareja';
  return [yo, igual(yo, otro) ? ['Mi pareja', 'Yo'].find(x => !igual(x, yo)) : otro];
}

// La primera salida es la fecha 'inicio'; puede quedar vacía.
function ponerInicio(S, fecha) {
  const ini = S.fechas.find(f => f.id === 'inicio');
  if (ini) ini.fecha = fecha;
  else S.fechas.unshift({ id: 'inicio', t: 'Primera salida', fecha });
}

const conteos = S => {
  const suma = (a, k) => a.reduce((n, x) => n + (x[k]?.length || 0), 0);
  return `planes ${S.planes.length} · fechas ${S.fechas.length} · notas ${S.notas.length} · presupuestos ${S.presupuestos.length} · listas ${S.listas?.length || 0} · fotos ${suma(S.planes, 'fotos')} · canciones ${suma(S.planes, 'canciones') + suma(S.listas || [], 'canciones')}`;
};

// "hoy" y las fechas van en ISO (AAAA-MM-DD).
const diff = (s, hoy) => Math.round((parse(s) - parse(hoy)) / 864e5);
const cuando = n => n === 0 ? 'hoy' : n > 0 ? `en ${n} día${n === 1 ? '' : 's'}` : `hace ${-n} día${n === -1 ? '' : 's'}`;
// Días hasta el próximo mesversario (0 si es hoy). Con un inicio futuro cuenta desde el inicio.
function proximoMesversario(inicio, hoy) {
  const desde = parse(inicio > hoy ? inicio : hoy);
  for (let i = 0; i < 3; i++) {
    const c = new Date(desde.getFullYear(), desde.getMonth() + i, 1), x = mesversarioEn(inicio, c.getFullYear(), c.getMonth());
    if (x && x.fecha >= hoy) return diff(x.fecha, hoy);
  }
  return null;
}
const resumenTxt = r => r.total ? `${pesos(r.ahorrado)} de ${pesos(r.total)} · ${r.falta ? 'faltan ' + pesos(r.falta) : '¡completo!'}` : r.ahorrado ? `${pesos(r.ahorrado)} ahorrados · agrega los gastos para saber la meta` : 'Agrega los gastos para saber la meta';

function resumen(p) {
  const suma = a => a.reduce((s, x) => s + x.valor, 0), total = suma(p.gastos), ahorrado = suma(p.aportes);
  return { total, ahorrado, falta: Math.max(0, total - ahorrado), pct: total ? Math.min(100, Math.floor(ahorrado / total * 100)) : 0 };
}

const legible = (f, hoy, o = { day: 'numeric', month: 'short' }) => parse(f).toLocaleDateString('es-CO', f.slice(0, 4) === hoy.slice(0, 4) ? o : { ...o, year: 'numeric' });

// Solo enlaces https de Spotify y YouTube. El reproductor se arma con el id, nunca con el texto pegado.
function enlace(url) {
  let u; try { u = new URL(String(url).trim()); } catch (e) { return null; }
  if (u.protocol !== 'https:') return null;
  const id = v => /^[\w-]+$/.test(v || '') ? v : null, h = u.hostname.replace(/^(www|m|music)\./, '');
  if (h === 'open.spotify.com') {
    const m = /^\/(?:intl-[a-z]+\/)?(track|album|playlist)\/([A-Za-z0-9]+)$/.exec(u.pathname);
    return m && { tipo: 'spotify', url: u.href, embed: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  }
  const yt = 'https://www.youtube-nocookie.com/embed/';
  let v = null, l = null;
  if (h === 'youtu.be') v = id(u.pathname.slice(1));
  else if (h === 'youtube.com') { if (u.pathname === '/watch') v = id(u.searchParams.get('v')); else if (u.pathname === '/playlist') l = id(u.searchParams.get('list')); }
  if (v) return { tipo: 'youtube', url: u.href, embed: `${yt}${v}?autoplay=1` };
  return l ? { tipo: 'youtube', url: u.href, embed: `${yt}videoseries?list=${l}&autoplay=1` } : null;
}

// Dirección pública (oEmbed) donde YouTube y Spotify dan título, autor y portada de un enlace.
function consulta(url) {
  const e = enlace(url);
  if (!e) return null;
  if (e.tipo === 'spotify') return 'https://open.spotify.com/oembed?url=' + encodeURIComponent(e.embed.replace('/embed/', '/'));
  const id = /\/embed\/(?!videoseries)([\w-]+)/.exec(e.embed), lista = /list=([\w-]+)/.exec(e.embed);
  const pagina = id ? `https://www.youtube.com/watch?v=${id[1]}` : `https://www.youtube.com/playlist?list=${lista[1]}`;
  return 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(pagina);
}
const esPortada = v => typeof v === 'string' && /^https:\/\/(i\.ytimg\.com|[\w-]+\.(spotifycdn\.com|scdn\.co))\/[\w./-]+$/.test(v);
// La respuesta es de un tercero: solo se toman textos y una portada de sus propios servidores.
const datosCancion = d => ({
  titulo: texto(d && d.title).slice(0, 120),
  artista: texto(d && d.author_name).replace(/ - (Topic|Tema)$/, '').slice(0, 80),
  portada: d && esPortada(d.thumbnail_url) ? d.thumbnail_url : ''
});

// Planes que se repiten: cada vez es "AAAA-MM-DD#id", para que dos celulares puedan sumar sin pisarse.
const esVez = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}#\w+$/.test(v) && esFecha(v.slice(0, 10));
// El plan queda hecho mientras tenga veces, con la fecha de la más reciente.
function ponerVeces(p, veces) {
  p.veces = [...new Set(veces)].sort();
  p.done = p.veces.length > 0;
  p.hecho = p.done ? p.veces[p.veces.length - 1].slice(0, 10) : '';
}

const lineas = s => String(s).split('\n').map(x => x.trim()).filter(Boolean);
const idValido = v => typeof v === 'string' && /^[\w-]+$/.test(v);

// Marca de sync.js: no se comparte porque la pareja lo borró y aquí guarda fotos o audios.
const soloAqui = x => x.soloAqui === true && { soloAqui: true };

// Canciones: un enlace válido o un audio guardado en el celular.
const canciones = a => !Array.isArray(a) ? [] : a.filter(c => c && (enlace(c.url) || idValido(c.pista)))
  .map(c => ({ id: idSeguro(c.id), t: texto(c.t), ...(enlace(c.url) ? { url: c.url } : { pista: c.pista }),
    ...(texto(c.artista) && { artista: c.artista }), ...(esPortada(c.portada) && { portada: c.portada }) }));

function lista(d, k, limpiar) {
  if (!Array.isArray(d[k]) || !d[k].every(x => x && typeof x === 'object')) throw new Error(`Copia inválida: ${k}`);
  return d[k].map(limpiar);
}

// Todo lo que entra (localStorage o archivo importado) pasa por aquí antes de guardarse o dibujarse.
function normalizar(d) {
  if (!d || typeof d !== 'object') throw new Error('Copia inválida');
  return {
    nombre: texto(d.nombre),
    pareja: texto(d.pareja),
    planes: lista(d, 'planes', p => ({ id: idSeguro(p.id), ...soloAqui(p), cat: texto(p.cat), t: texto(p.t), done: p.done === true, fecha: fecha(p.fecha), notas: texto(p.notas), hecho: fecha(p.hecho),
      fotos: Array.isArray(p.fotos) ? p.fotos.filter(idValido) : [], canciones: canciones(p.canciones),
      ...(typeof p.repite === 'boolean' && { repite: p.repite, veces: Array.isArray(p.veces) ? p.veces.filter(esVez) : [] }),
      ...(Array.isArray(p.quitadas) && { quitadas: p.quitadas.filter(esVez) }) })),
    listas: d.listas === undefined ? [] : lista(d, 'listas', l => ({ id: idSeguro(l.id), ...soloAqui(l), t: texto(l.t), canciones: canciones(l.canciones) })),
    fechas: lista(d, 'fechas', f => ({ id: idSeguro(f.id), t: texto(f.t), fecha: fecha(f.fecha) })),
    notas: lista(d, 'notas', n => ({ id: idSeguro(n.id), t: texto(n.t), tag: texto(n.tag), txt: texto(n.txt), vis: n.vis === 'Compartida' ? 'Compartida' : 'Privada' })),
    presupuestos: d.presupuestos === undefined ? [] : lista(d, 'presupuestos', p => ({
      id: idSeguro(p.id), t: texto(p.t), tipo: texto(p.tipo),
      gastos: lista(p, 'gastos', g => ({ id: idSeguro(g.id), t: texto(g.t), valor: monto(g.valor) })),
      aportes: p.aportes === undefined ? [] : lista(p, 'aportes', a => ({ id: idSeguro(a.id), quien: texto(a.quien), valor: monto(a.valor) }))
    }))
  };
}

// Mesversario que cae en el mes (y, m) con m de 0 a 11, o null. Se calcula, no se guarda (D10).
function mesversarioEn(inicio, y, m) {
  const d0 = parse(inicio), n = (y - d0.getFullYear()) * 12 + m - d0.getMonth();
  if (n < 1) return null;
  const dia = Math.min(d0.getDate(), new Date(y, m + 1, 0).getDate());
  return { fecha: iso(new Date(y, m, dia)), t: n % 12 ? `Mesversario ${n}` : `Aniversario ${n / 12}`, tipo: 'mes' };
}

// Celdas del mes: null para los huecos antes del día 1 (semana desde lunes).
function celdas(y, m) {
  const huecos = (new Date(y, m, 1).getDay() + 6) % 7, dias = new Date(y, m + 1, 0).getDate();
  return [...Array(huecos).fill(null), ...Array.from({ length: dias }, (_, i) => iso(new Date(y, m, i + 1)))];
}

// Todo lo que pasa entre dos fechas ISO (incluidas): fechas, planes con día y mesversarios.
function eventos(S, desde, hasta) {
  const ev = [
    ...S.fechas.map(f => ({ id: f.id, t: f.t, fecha: f.fecha, tipo: 'fecha' })),
    ...S.planes.map(p => ({ id: p.id, t: p.t, fecha: (p.done && p.hecho) || p.fecha, tipo: 'plan' }))
  ];
  const ini = S.fechas.find(f => f.id === 'inicio');
  if (ini && ini.fecha) {
    const fin = parse(hasta);
    for (let c = parse(desde.slice(0, 8) + '01'); c <= fin; c.setMonth(c.getMonth() + 1)) {
      const x = mesversarioEn(ini.fecha, c.getFullYear(), c.getMonth());
      if (x) ev.push(x);
    }
  }
  return ev.filter(e => e.fecha && e.fecha >= desde && e.fecha <= hasta).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

if (typeof module !== 'undefined') module.exports = { uid, idSemilla, parse, iso, esFecha, fechaValida, FECHA_MIN, FECHA_MAX, normalizar, dinero, pesos, resumen, aportantes, ponerInicio, conteos, diff, cuando, proximoMesversario, resumenTxt, mesversarioEn, celdas, eventos, legible, enlace, consulta, datosCancion, lineas, ponerVeces };
