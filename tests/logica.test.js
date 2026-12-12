const test = require('node:test');
const assert = require('node:assert');
const L = require('../logica.js');

const base = () => ({ nombre: 'W', planes: [], fechas: [], notas: [] });

test('normalizar rechaza copias sin las listas', () => {
  assert.throws(() => L.normalizar(null));
  assert.throws(() => L.normalizar({ planes: [] }));
  assert.throws(() => L.normalizar({ ...base(), planes: [null] }));
});

test('normalizar reemplaza ids peligrosos', () => {
  const r = L.normalizar({ ...base(), planes: [{ id: '"><img src=x onerror=alert(1)>', t: 'a' }] });
  assert.match(r.planes[0].id, /^[\w-]+$/);
});

test('normalizar conserva una fecha sin día en vez de romper la app', () => {
  const r = L.normalizar({ ...base(), fechas: [{ id: 'x', t: 'algo' }, { id: 'y', t: 'mal', fecha: '2026-02-30' }] });
  assert.deepStrictEqual(r.fechas.map(f => f.fecha), ['', '']);
});

test('normalizar conserva los datos válidos', () => {
  const r = L.normalizar({ ...base(), planes: [{ id: 'a1', cat: 'C', t: 'Cena', done: true, fecha: '2030-03-16', notas: 'n' }] });
  assert.deepStrictEqual(r.planes[0], { id: 'a1', cat: 'C', t: 'Cena', done: true, fecha: '2030-03-16', notas: 'n', hecho: '', fotos: [], canciones: [] });
});

test('mesversario ajusta al último día del mes y marca aniversarios', () => {
  assert.strictEqual(L.mesversarioEn('2026-01-31', 2026, 1).fecha, '2026-02-28');
  assert.strictEqual(L.mesversarioEn('2030-03-09', 2030, 3).t, 'Mesversario 1');
  assert.strictEqual(L.mesversarioEn('2030-03-09', 2031, 2).t, 'Aniversario 1');
  assert.strictEqual(L.mesversarioEn('2030-03-09', 2030, 2), null);
});

test('celdas arma el mes con la semana desde lunes', () => {
  const c = L.celdas(2030, 2); // marzo 2030 empieza en viernes
  assert.deepStrictEqual(c.slice(3, 5), [null, '2030-03-01']);
  assert.strictEqual(c.filter(Boolean).length, 31);
});

test('eventos junta fechas, planes y mesversarios del rango, en orden', () => {
  const S = { fechas: [{ id: 'inicio', t: 'Primera salida', fecha: '2030-03-09' }], planes: [{ id: 'p', t: 'Cena', fecha: '2030-04-02' }, { id: 'q', t: 'Sin fecha', fecha: '' }] };
  assert.deepStrictEqual(L.eventos(S, '2030-03-01', '2030-04-30').map(e => [e.fecha, e.tipo]),
    [['2030-03-09', 'fecha'], ['2030-04-02', 'plan'], ['2030-04-09', 'mes']]);
});

test('dinero interpreta lo que se escribe en pesos', () => {
  assert.strictEqual(L.dinero('$ 1.500.000'), 1500000);
  assert.strictEqual(L.dinero('abc'), 0);
});

test('resumen calcula total, ahorrado, faltante y porcentaje', () => {
  const r = L.resumen({ gastos: [{ valor: 300000 }, { valor: 100000 }], aportes: [{ valor: 100000 }] });
  assert.deepStrictEqual(r, { total: 400000, ahorrado: 100000, falta: 300000, pct: 25 });
  assert.strictEqual(L.resumen({ gastos: [], aportes: [{ valor: 5 }] }).pct, 0);
  assert.strictEqual(L.resumen({ gastos: [{ valor: 10 }], aportes: [{ valor: 50 }] }).pct, 100);
});

test('normalizar acepta copias antiguas y deja las notas como privadas', () => {
  const r = L.normalizar({ ...base(), notas: [{ id: 'n', t: 'x' }] });
  assert.deepStrictEqual(r.presupuestos, []);
  assert.strictEqual(r.notas[0].vis, 'Privada');
});

test('normalizar limpia presupuestos', () => {
  const r = L.normalizar({ ...base(), presupuestos: [{ id: 'a b', t: 'Playa', gastos: [{ t: 'Bus', valor: -5 }], aportes: [{ quien: 'W', valor: '20' }] }] });
  assert.match(r.presupuestos[0].id, /^[\w-]+$/);
  assert.strictEqual(r.presupuestos[0].gastos[0].valor, 0);
  assert.strictEqual(r.presupuestos[0].aportes[0].valor, 0);
});

test('dinero solo acepta pesos enteros, con $ y puntos de miles opcionales', () => {
  for (const [s, n] of [['50000', 50000], ['$50.000', 50000], ['50.000,00', 50000], [' $ 1.500.000 ', 1500000]]) assert.strictEqual(L.dinero(s), n, s);
  for (const s of ['12,5', '50.000,50', '1.5', '50,000', '-500', '+5', '12abc', '1.50.000', '', '0']) assert.strictEqual(L.dinero(s), 0, s);
});

test('normalizar guarda la pareja y las copias antiguas quedan sin ella', () => {
  assert.strictEqual(L.normalizar({ ...base(), pareja: 'Beto' }).pareja, 'Beto');
  assert.strictEqual(L.normalizar(base()).pareja, '');
});

test('aportantes son siempre dos y distintos', () => {
  const casos = [[{}, ['Yo', 'Mi pareja']], [{ nombre: 'Ana', pareja: 'Beto' }, ['Ana', 'Beto']], [{ nombre: 'Ana', pareja: ' ANA ' }, ['Ana', 'Mi pareja']], [{ pareja: 'yo' }, ['Yo', 'Mi pareja']], [{ nombre: 'mi pareja' }, ['mi pareja', 'Yo']]];
  for (const [S, esperado] of casos) assert.deepStrictEqual(L.aportantes(S), esperado, JSON.stringify(S));
});

test('diff y cuando cuentan días respecto a hoy', () => {
  assert.strictEqual(L.diff('2030-03-01', '2030-02-28'), 1);
  assert.strictEqual(L.diff('2030-03-10', '2030-03-10'), 0);
  assert.deepStrictEqual([0, 1, 2, -1, -2].map(L.cuando), ['hoy', 'en 1 día', 'en 2 días', 'hace 1 día', 'hace 2 días']);
});

test('proximoMesversario: fin de mes, mismo día e inicio futuro', () => {
  assert.strictEqual(L.proximoMesversario('2030-01-31', '2030-02-01'), 27);
  assert.strictEqual(L.proximoMesversario('2030-01-09', '2030-03-09'), 0);
  assert.strictEqual(L.proximoMesversario('2030-03-09', '2030-03-09'), 31);
  assert.strictEqual(L.proximoMesversario('2032-03-09', '2030-03-09'), L.diff('2032-04-09', '2030-03-09'));
});

test('resumenTxt describe lo ahorrado y lo que falta', () => {
  assert.strictEqual(L.resumenTxt({ total: 0, ahorrado: 0, falta: 0 }), 'Agrega los gastos para saber la meta');
  assert.strictEqual(L.resumenTxt({ total: 3000, ahorrado: 1000, falta: 2000 }), '$ 1.000 de $ 3.000 · faltan $ 2.000');
  assert.strictEqual(L.resumenTxt({ total: 3000, ahorrado: 3000, falta: 0 }), '$ 3.000 de $ 3.000 · ¡completo!');
});

test('resumenTxt muestra lo ahorrado aunque no haya gastos', () => {
  assert.strictEqual(L.resumenTxt({ total: 0, ahorrado: 5000, falta: 0 }), '$ 5.000 ahorrados · agrega los gastos para saber la meta');
});

test('legible muestra el año solo si no es el actual', () => {
  assert.doesNotMatch(L.legible('2030-12-16', '2030-01-01'), /2030/);
  assert.match(L.legible('2029-12-16', '2030-01-01'), /2029/);
});

test('enlace reconoce Spotify y YouTube y arma su reproductor', () => {
  assert.strictEqual(L.enlace('https://open.spotify.com/intl-es/track/abc123?si=x').embed, 'https://open.spotify.com/embed/track/abc123');
  assert.strictEqual(L.enlace('https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=1').embed, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1');
  assert.strictEqual(L.enlace('https://youtu.be/dQw4w9WgXcQ').tipo, 'youtube');
  assert.match(L.enlace('https://music.youtube.com/playlist?list=PL_abc-123').embed, /videoseries\?list=PL_abc-123/);
  for (const malo of ['javascript:alert(1)', 'https://evil.com/open.spotify.com/track/a', 'http://youtu.be/dQw4w9WgXcQ', 'hola']) assert.strictEqual(L.enlace(malo), null, malo);
});

test('normalizar conserva recuerdos y listas, y descarta enlaces peligrosos', () => {
  const r = L.normalizar({ ...base(), planes: [{ id: 'p', t: 'Cena', done: true, hecho: '2030-02-01', fotos: ['f1', '"mal'], canciones: [{ id: 'c', t: 'x', url: 'javascript:1' }, { id: 'd', t: 'y', url: 'https://youtu.be/dQw4w9WgXcQ' }] }],
    listas: [{ id: 'l', t: 'Viaje', canciones: [{ id: 'a', t: 'audio', pista: 'au1' }] }] });
  assert.strictEqual(r.planes[0].hecho, '2030-02-01');
  assert.deepStrictEqual(r.planes[0].fotos, ['f1']);
  assert.deepStrictEqual(r.planes[0].canciones.map(c => c.id), ['d']);
  assert.strictEqual(r.listas[0].canciones[0].pista, 'au1');
});

test('un plan hecho sale en el calendario el día en que se hizo', () => {
  const S = { fechas: [], planes: [{ id: 'p', t: 'Cena', fecha: '2030-03-20', hecho: '2030-03-05', done: true }] };
  assert.deepStrictEqual(L.eventos(S, '2030-03-01', '2030-03-31').map(e => e.fecha), ['2030-03-05']);
});

test('consulta pide los datos del enlace al servicio oficial', () => {
  assert.strictEqual(L.consulta('https://music.youtube.com/watch?v=16Z4wmlEAmc&drli=1'), 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=16Z4wmlEAmc'));
  assert.match(L.consulta('https://open.spotify.com/intl-es/track/abc123'), /^https:\/\/open\.spotify\.com\/oembed\?url=.*track%2Fabc123$/);
  assert.strictEqual(L.consulta('https://evil.com/x'), null);
});

test('datosCancion limpia el artista y solo acepta portadas de YouTube o Spotify', () => {
  const d = L.datosCancion({ title: 'Tema', author_name: 'Alguien - Topic', thumbnail_url: 'https://i.ytimg.com/vi/abc/hqdefault.jpg' });
  assert.deepStrictEqual(d, { titulo: 'Tema', artista: 'Alguien', portada: 'https://i.ytimg.com/vi/abc/hqdefault.jpg' });
  assert.strictEqual(L.datosCancion({ thumbnail_url: 'https://evil.com/x.jpg' }).portada, '');
  assert.strictEqual(L.datosCancion({ thumbnail_url: 'https://i.ytimg.com/a"onerror=1' }).portada, '');
});

test('un id de más de 64 caracteres se recorta siempre igual (es el máximo del servidor)', () => {
  const d = { planes: [{ id: 'a'.repeat(80), t: 'x' }], fechas: [], notas: [] };
  assert.strictEqual(require('../logica.js').normalizar(d).planes[0].id, 'a'.repeat(64));
});
