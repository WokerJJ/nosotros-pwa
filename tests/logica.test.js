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
