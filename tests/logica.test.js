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
  const r = L.normalizar({ ...base(), planes: [{ id: 'a1', cat: 'C', t: 'Cena', done: true, fecha: '2030-03-20', notas: 'n' }] });
  assert.deepStrictEqual(r.planes[0], { id: 'a1', cat: 'C', t: 'Cena', done: true, fecha: '2030-03-20', notas: 'n' });
});

test('mesversario ajusta al último día del mes y marca aniversarios', () => {
  assert.strictEqual(L.mesversarioEn('2026-01-31', 2026, 1).fecha, '2026-02-28');
  assert.strictEqual(L.mesversarioEn('2030-03-05', 2030, 3).t, 'Mesversario 1');
  assert.strictEqual(L.mesversarioEn('2030-03-05', 2031, 2).t, 'Aniversario 1');
  assert.strictEqual(L.mesversarioEn('2030-03-05', 2030, 2), null);
});

test('celdas arma el mes con la semana desde lunes', () => {
  const c = L.celdas(2026, 11); // diciembre 2026 empieza en martes
  assert.deepStrictEqual(c.slice(0, 2), [null, '2026-12-01']);
  assert.strictEqual(c.filter(Boolean).length, 31);
});

test('eventos junta fechas, planes y mesversarios del rango, en orden', () => {
  const S = { fechas: [{ id: 'inicio', t: 'Primera salida', fecha: '2030-03-05' }], planes: [{ id: 'p', t: 'Cena', fecha: '2030-04-02' }, { id: 'q', t: 'Sin fecha', fecha: '' }] };
  assert.deepStrictEqual(L.eventos(S, '2030-03-01', '2030-04-30').map(e => [e.fecha, e.tipo]),
    [['2030-03-05', 'fecha'], ['2030-04-02', 'plan'], ['2030-04-05', 'mes']]);
});
