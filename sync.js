// Sincronización entre los dos celulares (docs/SINCRONIZACION.md). La primera parte es lógica pura.
'use strict';

// Lo que se comparte, como filas sueltas por id. Los audios y las notas privadas no salen del celular.
// De cada foto viaja una fila aquí; el archivo va aparte, al depósito privado (moverFotos).
function aFilas(S) {
  const f = {};
  const poner = (tipo, padre_id, { id, fotos, canciones, gastos, aportes, ...datos }) => { f[id] = { id, tipo, padre_id, datos }; };
  // soloAqui: lo borró la pareja, pero aquí guarda fotos o audios.
  const conCanciones = (tipo, x) => { if (x.soloAqui) return; poner(tipo, null, x); x.canciones.filter(c => c.url).forEach(c => poner('cancion', x.id, c)); };
  S.planes.forEach(p => {
    conCanciones('plan', p);
    if (!p.soloAqui) p.fotos.forEach(id => { f[id] = { id, tipo: 'foto', padre_id: p.id, datos: {} }; });
  });
  S.listas.forEach(l => conCanciones('lista', l));
  S.fechas.forEach(x => poner('fecha', null, x));
  S.notas.filter(n => n.vis === 'Compartida').forEach(n => poner('nota', null, n));
  S.presupuestos.forEach(p => {
    poner('presupuesto', null, p);
    p.gastos.forEach(g => poner('gasto', p.id, g));
    p.aportes.forEach(a => poner('aporte', p.id, a));
  });
  return f;
}

// jsonb devuelve las claves en otro orden: se comparan ordenadas.
const firma = datos => JSON.stringify(datos, Object.keys(datos).sort());
const BORRADO = 'x'; // marca en la base: ya se sabe que ese id se borró
const RESTAURAR = '!'; // marca en la base: viene de una copia importada, gana sobre el servidor

const COLECCION = { plan: 'planes', lista: 'listas', fecha: 'fechas', nota: 'notas', presupuesto: 'presupuestos' };
const NUEVO = { plan: () => ({ fotos: [], canciones: [] }), lista: () => ({ canciones: [] }), presupuesto: () => ({ gastos: [], aportes: [] }), fecha: () => ({}), nota: () => ({}) };
const CONTENEDORES = ['plan', 'lista', 'presupuesto'];
const contenedor = (S, id) => [...S.planes, ...S.listas, ...S.presupuestos].find(x => x.id === id);
const hijos = (S, f) => f.tipo === 'cancion' ? [...S.planes, ...S.listas].find(x => x.id === f.padre_id)?.canciones
  : S.presupuestos.find(x => x.id === f.padre_id)?.[f.tipo + 's'];

// Pone o quita una fila en S. Devuelve los archivos locales que dejan de usarse.
function aplicar(S, f, quitar) {
  if (f.tipo === 'foto') { // en el plan solo se guarda el id
    const fotos = S.planes.find(x => x.id === f.padre_id)?.fotos, i = fotos ? fotos.indexOf(f.id) : -1;
    if (quitar) return i < 0 ? [] : fotos.splice(i, 1);
    if (fotos && i < 0) fotos.push(f.id);
    return [];
  }
  const arr = COLECCION[f.tipo] ? S[COLECCION[f.tipo]] : hijos(S, f);
  if (!arr) return []; // el plan o la lista que la contiene ya no existe
  const i = arr.findIndex(x => x.id === f.id);
  if (quitar) {
    if (i < 0) return [];
    const [x] = arr.splice(i, 1);
    return [...(x.fotos || []), ...[x, ...(x.canciones || [])].map(c => c.pista).filter(Boolean)];
  }
  if (i >= 0) { Object.assign(arr[i], f.datos, { id: f.id }); delete arr[i].soloAqui; } // si vuelve, se comparte otra vez
  else arr.push({ ...(NUEVO[f.tipo]?.()), ...f.datos, id: f.id });
  return [];
}

// Un borrado de la pareja nunca se lleva fotos ni audios: el plan o la lista se queda solo en este celular.
function quitarRemoto(S, f) {
  const x = COLECCION[f.tipo] && S[COLECCION[f.tipo]].find(y => y.id === f.id);
  if (x && (x.fotos?.length || x.canciones?.some(c => c.pista))) { x.soloAqui = true; return []; }
  return aplicar(S, f, true);
}

// Un plan, lista o presupuesto se decide con su familia (él y lo que lleva dentro): si un lado lo borró
// y el otro editó o agregó algo desde la base, se conserva.
function conservar(L, base, R) {
  const familias = {};
  for (const f of [...Object.values(R), ...Object.values(L)]) {
    const c = CONTENEDORES.includes(f.tipo) ? f.id : f.padre_id;
    if (c) (familias[c] ||= new Set()).add(f.id);
  }
  const cambio = f => !!f && !f.borrado && firma(f.datos) !== base[f.id];
  const cambioAlla = f => cambio(f) && base[f.id] !== RESTAURAR;
  const volver = new Set(), revivir = new Set(); // borrado aquí / borrado allá
  for (const [c, ids] of Object.entries(familias)) {
    if (!base[c]) continue; // sin base no se sabe qué cambió
    if (!L[c] && base[c] !== BORRADO && R[c] && !R[c].borrado && [...ids].some(id => cambioAlla(R[id]))) ids.forEach(id => volver.add(id));
    if (L[c] && R[c]?.borrado && [...ids].some(id => cambio(L[id]))) ids.forEach(id => revivir.add(id));
  }
  return { volver, revivir };
}

// Si los dos cambiaron un plan que se repite, se juntan las veces de ambos, menos las que alguno quitó.
// Al restaurar una copia, sus veces reviven aunque se hubieran quitado.
function sumarVeces(S, l, r, restaurada) {
  const p = l.datos.veces && r.datos.veces && S.planes.find(x => x.id === l.id);
  if (!p) return l;
  const juntar = k => [...new Set([...(l.datos[k] || []), ...(r.datos[k] || [])])].sort();
  const quitadas = juntar('quitadas').filter(v => !(restaurada && l.datos.veces.includes(v)));
  const datos = { ...l.datos, veces: juntar('veces').filter(v => !quitadas.includes(v)) };
  // Vacía también se envía: así reemplaza la lista que el otro tenga.
  if (l.datos.quitadas || r.datos.quitadas) p.quitadas = datos.quitadas = quitadas;
  if (datos.repite) { ponerAlDiaVeces(p, datos.veces); Object.assign(datos, { done: p.done, hecho: p.hecho }); }
  else p.veces = datos.veces;
  return { ...l, datos };
}
const ponerAlDiaVeces = typeof ponerVeces === 'function' ? ponerVeces : require('./logica.js').ponerVeces;

const semilla = typeof idSemilla === 'function' ? idSemilla : require('./logica.js').idSemilla;
const sinTocar = p => !p.repite && !p.done && !p.fecha && !p.hecho && !p.notas && !p.fotos.length && !p.canciones.length;

// Los celulares de antes sembraron los planes con ids aleatorios: la primera vez se emparejan por categoría y título.
function emparejar(S, base, remotas) {
  const clave = p => `${p.cat}|${p.t}`.toLowerCase();
  const locales = new Set(S.planes.map(p => p.id)), libres = new Map();
  remotas.forEach(r => { if (r.tipo === 'plan' && !r.borrado && !locales.has(r.id)) libres.set(clave(r.datos), r.id); });
  const enServidor = new Set(remotas.map(r => r.id)), borrados = new Set(remotas.filter(r => r.borrado).map(r => r.id));
  S.planes.forEach(p => {
    const marca = base[p.id];
    if (p.soloAqui || (marca && marca !== RESTAURAR) || enServidor.has(p.id)) return;
    const k = clave(p), antes = p.id, fijo = semilla(p.cat, p.t);
    if (libres.has(k)) { p.id = libres.get(k); libres.delete(k); }
    // Un plan inicial intacto que la pareja ya borró toma su id fijo, para que no resucite.
    else if (sinTocar(p) && borrados.has(fijo) && !locales.has(fijo)) p.id = fijo;
    else return;
    if (marca) { base[p.id] = marca; delete base[antes]; }
  });
}

// Une tres versiones: la de este celular (S), la del servidor y la de la última vez (base).
// Si ambos lados cambiaron lo mismo, gana este celular porque es el último que escribe.
function unir(S, base, remotas) {
  const nuevo = JSON.parse(JSON.stringify(S));
  base = { ...base }; // emparejar puede cambiar ids
  emparejar(nuevo, base, remotas);
  const L = aFilas(nuevo), R = Object.fromEntries(remotas.map(r => [r.id, r]));
  const subir = [], sobran = [], sig = {};
  const { volver, revivir } = conservar(L, base, R);
  const privadas = new Set(nuevo.notas.filter(n => n.vis !== 'Compartida').map(n => n.id));
  const orden = f => (COLECCION[(f || {}).tipo] ? 0 : 1); // primero los contenedores
  const ids = [...new Set([...Object.keys(R), ...Object.keys(L), ...Object.keys(base)])].sort((a, b) => orden(R[a] || L[a]) - orden(R[b] || L[b]));
  for (const id of ids) {
    const l = L[id], r = R[id], b = volver.has(id) ? undefined : base[id], vivo = r && !r.borrado;
    let queda = l;
    if (privadas.has(id)) { // nada remoto se aplica sobre una nota privada
      if (vivo) subir.push({ ...r, datos: {}, borrado: true });
      if (r || b) sig[id] = BORRADO;
      continue;
    }
    const padre = (l || r)?.padre_id;
    if (padre && contenedor(nuevo, padre)?.soloAqui) { if (r?.borrado) sig[id] = BORRADO; continue; }
    if (revivir.has(id) && l && r?.borrado) subir.push({ ...l, borrado: false });
    else if (!l) {
      if (b && b !== BORRADO) { // se borró aquí
        if (vivo) subir.push({ ...r, datos: {}, borrado: true });
        sig[id] = BORRADO; continue;
      }
      if (vivo) { queda = r; sobran.push(...aplicar(nuevo, r)); }
    } else if (b === undefined) {
      if (r && r.borrado) { sobran.push(...quitarRemoto(nuevo, l)); queda = null; }
      else if (r) {
        const llenos = Object.fromEntries(Object.entries(r.datos).filter(([, v]) => v !== '' && v !== false && v !== null));
        const datos = { ...l.datos, ...llenos };
        // Las veces no se pisan: entran las propias de cada lado para juntarlas.
        const mias = { ...datos };
        for (const k of ['veces', 'quitadas']) if (l.datos[k]) mias[k] = l.datos[k];
        queda = sumarVeces(nuevo, { ...r, datos: mias }, r); aplicar(nuevo, queda);
        if (firma(queda.datos) !== firma(r.datos)) subir.push({ ...queda, borrado: false });
      } else subir.push({ ...l, borrado: false });
    } else if (firma(l.datos) !== b) { // cambió aquí
      if (vivo && firma(r.datos) !== b) queda = sumarVeces(nuevo, l, r, b === RESTAURAR); // y allá también
      subir.push({ ...queda, borrado: false });
    }
    else if (r && r.borrado) { sobran.push(...quitarRemoto(nuevo, l)); queda = null; }
    else if (r) { queda = r; aplicar(nuevo, r); }
    else subir.push({ ...l, borrado: false });
    // Un hijo sin contenedor no llegó a aplicarse: anotarlo lo haría pasar por borrado aquí.
    if (queda) { if (!queda.padre_id || contenedor(nuevo, queda.padre_id)) sig[id] = firma(queda.datos); }
    else if (r && r.borrado) sig[id] = BORRADO;
  }
  return { S: nuevo, subir, base: sig, previa: base, sobran };
}

// --- red ---
const SUPABASE = 'https://reepzvgwewdtkhmlgtqb.supabase.co';
const CLAVE_PUBLICA = 'sb_publishable_-Ob_avF1-qN-CFOjfpDYPQ_9nKOwZiY'; // pública por diseño: protege RLS
const SESION = 'nosotros.sesion', BASE = 'nosotros.base', PAREJA = 'nosotros.pareja';
const sesion = () => { try { return JSON.parse(localStorage.getItem(SESION)); } catch (e) { return null; } };
// Al importar o desconectar cambia la generación: una sincronización ya empezada no vuelve a escribir.
let generacion = 0;
const cortar = () => { generacion++; };
function restaurar(S) {
  cortar();
  localStorage.setItem(BASE, JSON.stringify({ restaurar: true, ids: Object.fromEntries(Object.keys(aFilas(S)).map(id => [id, RESTAURAR])) }));
}

async function pedir(ruta, { token, cuerpo, cabeceras } = {}) {
  const res = await fetch(SUPABASE + ruta, {
    method: cuerpo ? 'POST' : 'GET',
    headers: { apikey: CLAVE_PUBLICA, ...(token && { Authorization: `Bearer ${token}` }), ...(cuerpo && { 'Content-Type': 'application/json' }), ...cabeceras },
    ...(cuerpo && { body: JSON.stringify(cuerpo) })
  });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  const texto = await res.text();
  return texto ? JSON.parse(texto) : null;
}

const guardarSesion = r => localStorage.setItem(SESION, JSON.stringify({ usuario: r.user.id, correo: r.user.email, token: r.access_token, renovar: r.refresh_token, vence: Date.now() + r.expires_in * 1000 }));
const entrar = async (correo, clave) => guardarSesion(await pedir('/auth/v1/token?grant_type=password', { cuerpo: { email: correo, password: clave } }));
// La base se conserva: al volver a entrar hace falta para saber qué se borró aquí mientras tanto.
const olvidarSesion = () => { cortar(); localStorage.removeItem(SESION); };
const renovarSesion = s => pedir('/auth/v1/token?grant_type=refresh_token', { cuerpo: { refresh_token: s.renovar } });
async function revocar(s) {
  const token = s.vence - Date.now() > 60000 ? s.token : (await renovarSesion(s)).access_token;
  await pedir('/auth/v1/logout?scope=local', { token, cuerpo: {} });
}
// Desconecta de inmediato; avisar al servidor no bloquea y sin red se omite.
function salir() {
  const s = sesion();
  olvidarSesion();
  if (s) revocar(s).catch(() => {});
}

async function tokenVigente() {
  const s = sesion();
  if (s.vence - Date.now() > 60000) return s.token;
  const mia = generacion;
  try {
    const nueva = await renovarSesion(s);
    if (mia === generacion) guardarSesion(nueva);
  } catch (e) { if (mia === generacion && (e.status === 400 || e.status === 401)) olvidarSesion(); throw e; }
  return sesion()?.token;
}

async function bajar(token) {
  const todas = [];
  for (;;) {
    const parte = await pedir(`/rest/v1/elementos?select=id,tipo,padre_id,datos,borrado,version&order=id&limit=1000&offset=${todas.length}`, { token });
    todas.push(...parte);
    if (parte.length < 1000) return todas;
  }
}

// Sube un lote. `hechas`: las que entraron (el servidor calla las de versión vieja). `malas`: las que rechaza
// con 400; ante ese error se parte el lote, para que una fila mala no frene las demás.
async function subirLote(token, lote, cortada) {
  try {
    const dentro = await pedir('/rest/v1/elementos?on_conflict=pareja_id,id&select=id', { token, cuerpo: lote, cabeceras: { Prefer: 'resolution=merge-duplicates,return=representation' } });
    const ids = new Set(dentro.map(f => f.id));
    return { hechas: lote.filter(f => ids.has(f.id)), malas: [] };
  } catch (e) {
    if (e.status !== 400) throw e;
    if (lote.length === 1) return { hechas: [], malas: lote };
    if (cortada()) return { hechas: [], malas: [] };
    const m = lote.length >> 1;
    const a = await subirLote(token, lote.slice(0, m), cortada), b = await subirLote(token, lote.slice(m), cortada);
    return { hechas: [...a.hechas, ...b.hechas], malas: [...a.malas, ...b.malas] };
  }
}

// --- fotos ---
const SUBIDAS = 'nosotros.fotos'; // ids vigentes cuyo archivo ya está en el depósito de esta pareja
const BORRAR = 'nosotros.borrar'; // cola: ids cuyo archivo falta borrar del depósito
const idsDe = (clave, pareja) => { try { const g = JSON.parse(localStorage.getItem(clave)); return new Set(g.pareja === pareja ? g.ids : []); } catch (e) { return new Set(); } };
const guardarIds = (clave, pareja, ids) => localStorage.setItem(clave, JSON.stringify({ pareja, ids: [...ids] }));
function encolarBorrado(pareja, nuevas) {
  if (nuevas.length) guardarIds(BORRAR, pareja, new Set([...idsDe(BORRAR, pareja), ...nuevas]));
}
const deposito = (token, ruta, opciones = {}) => fetch(`${SUPABASE}/storage/v1/object/${ruta}`, { ...opciones, headers: { apikey: CLAVE_PUBLICA, Authorization: `Bearer ${token}`, ...opciones.headers } });

// Sube las fotos que faltan allá, baja las que faltan aquí y borra las de la cola.
// Una foto que falla no frena las demás: se intenta en la próxima sincronización.
// `muertas`: llegaron borradas; su archivo ya no cuenta como subido, por si la foto revive.
async function moverFotos(token, pareja, S, muertas, sigue, cortada) {
  const vigentes = S.planes.filter(p => !p.soloAqui).flatMap(p => p.fotos);
  const subidas = idsDe(SUBIDAS, pareja), cola = idsDe(BORRAR, pareja), ruta = id => `fotos/${pareja}/${id}.jpg`;
  let bajadas = 0, pendientes = 0;
  // Solo sale de la cola lo que ya no está en el depósito (o revivió); lo demás se reintenta.
  for (const id of cola) {
    if (cortada()) break;
    if (!vigentes.includes(id)) {
      subidas.delete(id);
      try {
        const res = await deposito(token, ruta(id), { method: 'DELETE' });
        // Como el 409 al subir, el "no existe" puede venir dentro de un 400.
        if (!res.ok && res.status !== 404 && !/not_found|not found/i.test(await res.text())) continue;
      } catch (e) { continue; }
    }
    cola.delete(id);
  }
  muertas.forEach(id => subidas.delete(id));
  for (const id of vigentes) {
    if (cortada()) break;
    try {
      const aqui = await leerArchivo(id);
      if (aqui && !subidas.has(id)) {
        const res = await deposito(token, ruta(id), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: aqui });
        // Ya estar allá también vale: el depósito responde 409 (a veces dentro de un 400).
        if (res.ok || res.status === 409 || /Duplicate|already exists/i.test(await res.text())) subidas.add(id); else pendientes++;
      } else if (!aqui) {
        const res = await deposito(token, `authenticated/${ruta(id)}`);
        if (!res.ok) { pendientes++; continue; } // la pareja aún no la ha subido
        const foto = await res.blob();
        if (cortada()) break;
        if (!sigue(id)) continue; // se quitó mientras bajaba
        await guardarArchivo(id, foto); subidas.add(id); bajadas++;
      }
    } catch (e) { pendientes++; }
  }
  if (!cortada()) {
    guardarIds(SUBIDAS, pareja, vigentes.filter(id => subidas.has(id)));
    guardarIds(BORRAR, pareja, cola);
  }
  return { bajadas, pendientes };
}

// Baja todo, lo une con lo de este celular y sube lo que cambió.
// `local` entrega S en el momento de unir (no antes de la red) y `aplicarUnion` lo guarda.
// `sigue(id)` dice si la foto todavía está en lo que hay ahora en pantalla.
async function sincronizar(local, aplicarUnion, confirmarPareja, sigue) {
  const generacionInicial = generacion, cortada = () => generacion !== generacionInicial;
  const token = await tokenVigente();
  if (cortada()) return null;
  const { usuario } = sesion();
  const [mio] = await pedir(`/rest/v1/miembros?select=pareja_id&usuario_id=eq.${usuario}`, { token });
  if (!mio) throw Object.assign(new Error('sin pareja'), { sinPareja: true });
  // Lo de este celular pudo compartirse con otra pareja: no se sube a la nueva sin preguntar.
  const anterior = localStorage.getItem(PAREJA);
  if (anterior && anterior !== mio.pareja_id) {
    if (!confirmarPareja()) { salir(); return { rechazada: true }; }
    localStorage.setItem(PAREJA, mio.pareja_id);
  }
  const remotas = await bajar(token);
  let guardada; try { guardada = JSON.parse(localStorage.getItem(BASE)); } catch (e) { guardada = null; }
  if (cortada()) return null;
  const S = local();
  if (!S) return null; // ocupado: se intenta después
  // La base solo vale para el mismo usuario y la misma pareja.
  const mia = guardada && (guardada.restaurar || (guardada.usuario === usuario && (guardada.pareja ?? mio.pareja_id) === mio.pareja_id));
  const r = unir(S, mia ? guardada.ids : {}, remotas), { previa } = r;
  aplicarUnion(r.S, r.sobran, !(mia && guardada.usuario)); // true: primera unión con esta pareja
  // El servidor rechaza filas enormes: se dejan en este celular en vez de frenar todo.
  // Su límite es en bytes (16384 ya guardado como jsonb): 12000 deja margen.
  const grandes = r.subir.filter(f => new TextEncoder().encode(JSON.stringify(f.datos)).length > 12000);
  const omitidos = new Set(grandes.map(f => f.id));
  const fuera = f => omitidos.has(f.id) || omitidos.has(f.padre_id); // ni los hijos de un contenedor omitido
  // Cada fila dice sobre qué versión se hizo; las nuevas empiezan en 1.
  const versiones = new Map(remotas.map(f => [f.id, f.version]));
  const filas = r.subir.filter(f => !fuera(f)).map(f => ({ pareja_id: mio.pareja_id, id: f.id, tipo: f.tipo, padre_id: f.padre_id, datos: f.datos, borrado: f.borrado, version: versiones.get(f.id) ?? 1 }));
  // La base se guarda por partes, para que un corte no haga olvidar lo ya recibido o subido.
  // Lo pendiente conserva la base anterior: sigue pendiente, no "nuevo".
  const ids = { ...r.base };
  r.subir.forEach(({ id }) => { if (id in previa) ids[id] = previa[id]; else delete ids[id]; });
  const anotar = () => { localStorage.setItem(BASE, JSON.stringify({ usuario, pareja: mio.pareja_id, ids })); localStorage.setItem(PAREJA, mio.pareja_id); };
  anotar();
  const rechazadas = new Set();
  let subidas = 0, atrasadas = 0;
  // Primero los contenedores: si el servidor rechaza uno, sus hijos no se suben.
  for (const grupo of [filas.filter(f => !f.padre_id), filas.filter(f => f.padre_id)]) {
    const cola = grupo.filter(f => !rechazadas.has(f.padre_id));
    for (let i = 0; i < cola.length; i += 500) {
      if (cortada()) return null;
      const lote = cola.slice(i, i + 500), { hechas, malas } = await subirLote(token, lote, cortada);
      // Antes de anotar la base (y aunque se corte): después nadie sabría que falta borrar el archivo.
      encolarBorrado(mio.pareja_id, hechas.filter(f => f.tipo === 'foto' && f.borrado).map(f => f.id));
      if (cortada()) return null;
      malas.forEach(f => rechazadas.add(f.id));
      atrasadas += lote.length - hechas.length - malas.length; // no se anotan: se resuelven en la próxima
      hechas.forEach(({ id }) => { if (id in r.base) ids[id] = r.base[id]; else delete ids[id]; });
      subidas += hechas.length;
      anotar();
    }
  }
  const muertas = remotas.filter(f => f.tipo === 'foto' && f.borrado).map(f => f.id);
  const fotos = await moverFotos(token, mio.pareja_id, r.S, muertas, sigue, cortada);
  if (cortada()) return null;
  return { subidas, atrasadas, omitidas: grandes.length + rechazadas.size, fotosBajadas: fotos.bajadas, fotosPendientes: fotos.pendientes };
}

if (typeof module !== 'undefined') module.exports = { aFilas, unir, firma };
