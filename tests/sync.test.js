// Unión de datos entre dos celulares, con un servidor falso en memoria.
const test = require('node:test');
const assert = require('node:assert');
const { unir } = require('../sync.js');

const plan = (id, t, extra = {}) => ({ id, cat: 'C', t, done: false, fecha: '', notas: '', hecho: '', fotos: [], canciones: [], ...extra });
const vacio = (extra = {}) => ({ nombre: '', pareja: '', planes: [], fechas: [], notas: [], presupuestos: [], listas: [], ...extra });

// Un celular: guarda su S y su base; sincroniza contra el mismo Map.
function celular(servidor, S) {
  const c = { S, base: {} };
  c.sync = () => {
    const r = unir(c.S, c.base, [...servidor.values()].map(x => structuredClone(x)));
    r.subir.forEach(f => servidor.set(f.id, structuredClone(f)));
    c.S = r.S; c.base = r.base;
    return r;
  };
  return c;
}
const dos = (a, b) => { const s = new Map(); return [celular(s, a), celular(s, b), s]; };

test('la primera unión junta los planes sembrados con ids distintos sin duplicarlos', () => {
  const [a, b] = dos(vacio({ planes: [plan('a1', 'Ver la nieve', { done: true, hecho: '2030-01-02' })] }), vacio({ planes: [plan('b1', 'Ver la nieve'), plan('b2', 'Solo de B')] }));
  a.sync(); b.sync(); a.sync();
  for (const c of [a, b]) {
    assert.deepStrictEqual(c.S.planes.map(p => p.t).sort(), ['Solo de B', 'Ver la nieve']);
    assert.strictEqual(c.S.planes.find(p => p.id === 'a1').done, true);
  }
});

test('un borrado llega al otro celular y no resucita', () => {
  const [a, b] = dos(vacio({ planes: [plan('p', 'X')] }), vacio());
  a.sync(); b.sync();
  a.S.planes = [];
  a.sync(); b.sync(); a.sync(); b.sync();
  assert.strictEqual(a.S.planes.length, 0);
  assert.strictEqual(b.S.planes.length, 0);
});

test('un cambio viaja y lo que solo es local se conserva', () => {
  const [a, b, s] = dos(vacio({ planes: [plan('p', 'X')] }), vacio());
  a.sync(); b.sync();
  b.S.planes[0].fotos = ['foto1'];
  b.S.planes[0].canciones = [{ id: 'au', t: 'Audio', pista: 'au1' }];
  b.sync();
  a.S.planes[0].notas = 'llevar manta';
  a.sync(); b.sync();
  assert.strictEqual(b.S.planes[0].notas, 'llevar manta');
  assert.deepStrictEqual(b.S.planes[0].fotos, ['foto1']);
  assert.strictEqual(b.S.planes[0].canciones.length, 1);
  assert.ok(!s.has('au'));
  assert.ok(!('fotos' in s.get('p').datos));
});

test('las notas privadas no salen; al volverse privada se quita del otro sin perderla aquí', () => {
  const nota = vis => ({ id: 'n', t: 'Secreto', tag: 'De ti', txt: 'algo', vis });
  const [a, b, s] = dos(vacio({ notas: [nota('Privada')] }), vacio());
  a.sync();
  assert.strictEqual(s.size, 0);
  a.S.notas[0].vis = 'Compartida'; a.sync(); b.sync();
  assert.strictEqual(b.S.notas.length, 1);
  a.S.notas[0].vis = 'Privada'; a.sync(); b.sync(); a.sync();
  assert.strictEqual(b.S.notas.length, 0);
  assert.strictEqual(a.S.notas.length, 1);
  assert.deepStrictEqual(s.get('n').datos, {});
  a.S.notas[0].vis = 'Compartida'; a.sync(); b.sync(); a.sync();
  assert.strictEqual(a.S.notas.length, 1);
  assert.strictEqual(b.S.notas.length, 1);
});

test('gastos y canciones viajan dentro de su presupuesto y su lista', () => {
  const [a, b] = dos(vacio({ presupuestos: [{ id: 'v', t: 'Viaje', tipo: 'Viaje', gastos: [{ id: 'g', t: 'Bus', valor: 5 }], aportes: [] }], listas: [{ id: 'l', t: 'Lista', canciones: [{ id: 'c', t: 'Canción', url: 'https://youtu.be/abc' }] }] }), vacio());
  a.sync(); b.sync();
  assert.strictEqual(b.S.presupuestos[0].gastos[0].valor, 5);
  assert.strictEqual(b.S.listas[0].canciones[0].url, 'https://youtu.be/abc');
});

test('sincronizar dos veces sin cambios no sube nada', () => {
  const [a] = dos(vacio({ planes: [plan('p', 'X')] }), vacio());
  a.sync();
  assert.strictEqual(a.sync().subir.length, 0);
});
