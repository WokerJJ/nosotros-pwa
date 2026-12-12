// Unión de datos entre dos celulares, con un servidor falso en memoria.
const test = require('node:test');
const assert = require('node:assert');
const { unir, aFilas } = require('../sync.js');
const { normalizar, idSemilla } = require('../logica.js');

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

// Los dos celulares parten de lo mismo ya sincronizado.
const enPar = extra => { const [a, b, s] = dos(vacio(extra), vacio()); a.sync(); b.sync(); return [a, b, s]; };
const rondas = (a, b) => { a.sync(); b.sync(); a.sync(); b.sync(); };
const presu = (gastos = []) => ({ id: 'v', t: 'Viaje', tipo: 'Viaje', gastos, aportes: [] });
const conPresu = () => ({ presupuestos: [presu([{ id: 'g', t: 'Bus', valor: 5 }])] });

test('borrar un presupuesto no gana a un gasto que el otro agregó: se conserva completo', () => {
  for (const borraPrimero of [true, false]) {
    const [a, b] = enPar(conPresu());
    a.S.presupuestos = [];
    b.S.presupuestos[0].gastos.push({ id: 'g2', t: 'Hotel', valor: 9 });
    if (borraPrimero) rondas(a, b); else rondas(b, a);
    for (const c of [a, b]) assert.deepStrictEqual(c.S.presupuestos[0]?.gastos.map(g => g.id).sort(), ['g', 'g2'], `borraPrimero=${borraPrimero}`);
  }
});

test('borrar un plan no gana a una edición del otro', () => {
  for (const borraPrimero of [true, false]) {
    const [a, b] = enPar({ planes: [plan('p', 'X')] });
    a.S.planes = [];
    b.S.planes[0].notas = 'llevar manta';
    if (borraPrimero) rondas(a, b); else rondas(b, a);
    for (const c of [a, b]) assert.strictEqual(c.S.planes[0]?.notas, 'llevar manta', `borraPrimero=${borraPrimero}`);
  }
});

test('un contenedor sin cambios sí se borra junto con sus hijos', () => {
  const [a, b, s] = enPar(conPresu());
  a.S.presupuestos = [];
  rondas(a, b);
  assert.strictEqual(b.S.presupuestos.length, 0);
  assert.ok(s.get('g').borrado);
});

test('un borrado remoto no elimina un plan con fotos ni una lista con audios: quedan solo aquí', () => {
  const [a, b, s] = enPar({ planes: [plan('p', 'X', { canciones: [{ id: 'k', t: 'K', url: 'https://youtu.be/abc' }] })], listas: [{ id: 'l', t: 'L', canciones: [] }] });
  b.S.planes[0].fotos = ['f1'];
  b.S.listas[0].canciones = [{ id: 'au', t: 'Audio', pista: 'au1' }];
  b.sync(); a.sync();
  a.S.planes = []; a.S.listas = [];
  a.sync();
  assert.deepStrictEqual(b.sync().sobran, []);
  rondas(a, b);
  assert.deepStrictEqual(b.S.planes[0].fotos, ['f1']);
  assert.strictEqual(b.S.planes[0].canciones.length, 1);
  assert.strictEqual(b.S.listas[0].canciones[0].pista, 'au1');
  assert.strictEqual(b.S.planes[0].soloAqui, true);
  assert.ok(s.get('p').borrado && s.get('l').borrado);
  assert.strictEqual(a.S.planes.length + a.S.listas.length, 0);
});

test('lo marcado soloAqui no se sube ni se pierde al normalizar', () => {
  const S = normalizar(vacio({ planes: [plan('p', 'X', { soloAqui: true })], listas: [{ id: 'l', t: 'L', canciones: [], soloAqui: true }] }));
  assert.ok(S.planes[0].soloAqui && S.listas[0].soloAqui);
  assert.deepStrictEqual(aFilas(S), {});
});

test('nada de lo que llegue pisa una nota que aquí es privada; la lápida se reenvía vacía', () => {
  const nota = { id: 'n', t: 'Regalo', tag: 'De ti', txt: 'algo', vis: 'Compartida' };
  const [a, b, s] = enPar({ notas: [nota] });
  a.S.notas[0].vis = 'Privada'; a.S.notas[0].txt = 'sorpresa'; a.sync();
  b.S.notas[0].txt = 'edición sin internet'; // B aún no sabe que ahora es privada
  b.sync();
  assert.strictEqual(s.get('n').borrado, false);
  a.sync();
  assert.deepStrictEqual([a.S.notas[0].vis, a.S.notas[0].txt], ['Privada', 'sorpresa']);
  assert.ok(s.get('n').borrado);
  assert.deepStrictEqual(s.get('n').datos, {});
  b.sync(); a.sync();
  assert.strictEqual(b.S.notas.length, 0);
  assert.strictEqual(a.S.notas[0].txt, 'sorpresa');
});

test('una nota privada se protege aunque no haya base', () => {
  const s = new Map([['n', { id: 'n', tipo: 'nota', padre_id: null, borrado: false, datos: { t: 'X', tag: '', txt: 'remoto', vis: 'Compartida' } }]]);
  const a = celular(s, vacio({ notas: [{ id: 'n', t: 'X', tag: '', txt: 'mío', vis: 'Privada' }] }));
  a.sync();
  assert.strictEqual(a.S.notas[0].txt, 'mío');
  assert.ok(s.get('n').borrado);
});

test('un hijo sin su contenedor no se anota en la base ni se borra después', () => {
  const s = new Map([['g', { id: 'g', tipo: 'gasto', padre_id: 'v', borrado: false, datos: { t: 'Bus', valor: 5 } }]]);
  const a = celular(s, vacio());
  a.sync();
  assert.ok(!('g' in a.base));
  assert.strictEqual(a.sync().subir.length, 0);
  assert.strictEqual(s.get('g').borrado, false);
});

test('un plan sembrado que se borró no lo resucita un celular con el id aleatorio de antes', () => {
  const id = idSemilla('C', 'Ver la nieve');
  const [a, b] = dos(vacio({ planes: [plan(id, 'Ver la nieve')] }), vacio({ planes: [plan('k3j9', 'Ver la nieve')] }));
  a.sync(); a.S.planes = []; a.sync();
  b.sync(); a.sync();
  assert.strictEqual(a.S.planes.length, 0);
  assert.strictEqual(b.S.planes.length, 0);
});

test('con cambios propios, ese plan de id aleatorio no se borra', () => {
  const [a, b] = dos(vacio({ planes: [plan(idSemilla('C', 'Ver la nieve'), 'Ver la nieve')] }), vacio({ planes: [plan('k3j9', 'Ver la nieve', { notas: 'con abrigo' })] }));
  a.sync(); a.S.planes = []; a.sync();
  b.sync();
  assert.strictEqual(b.S.planes[0].notas, 'con abrigo');
});

test('si los dos suman veces antes de sincronizar, no se pierde ninguna', () => {
  const base = plan('p', 'Helado', { repite: true, veces: [] });
  const [a, b] = dos(vacio({ planes: [base] }), vacio());
  a.sync(); b.sync();
  a.S.planes[0].veces = ['2030-01-01#aa']; a.S.planes[0].done = true; a.S.planes[0].hecho = '2030-01-01';
  b.S.planes[0].veces = ['2030-01-02#bb']; b.S.planes[0].done = true; b.S.planes[0].hecho = '2030-01-02';
  a.sync(); b.sync(); a.sync();
  for (const c of [a, b]) assert.deepStrictEqual(c.S.planes[0].veces, ['2030-01-01#aa', '2030-01-02#bb']);
  b.S.planes[0].veces = ['2030-01-01#aa']; b.sync(); a.sync();
  assert.deepStrictEqual(a.S.planes[0].veces, ['2030-01-01#aa'], 'deshacer también viaja');
});

test('las fotos viajan como filas, y quitar una la quita en el otro', () => {
  const [a, b] = dos(vacio({ planes: [plan('p', 'X', { fotos: ['f1', 'f2'] })] }), vacio());
  a.sync(); b.sync(); a.sync(); b.sync();
  assert.deepStrictEqual([...b.S.planes[0].fotos].sort(), ['f1', 'f2']);
  a.S.planes[0].fotos = ['f2'];
  a.sync();
  assert.deepStrictEqual(b.sync().sobran, ['f1']);
  assert.deepStrictEqual(b.S.planes[0].fotos, ['f2']);
});

const DOS_VECES = ['2030-01-01#aa', '2030-01-02#bb'];
const conVeces = () => ({ planes: [plan('p', 'Helado', { repite: true, veces: [...DOS_VECES], done: true, hecho: '2030-01-02' })] });
const quitarUltima = p => { p.quitadas = [...(p.quitadas || []), ...p.veces.slice(-1)]; p.veces = p.veces.slice(0, -1); p.hecho = '2030-01-01'; };

test('una vez quitada no vuelve aunque el otro haya editado el plan', () => {
  for (const quitaPrimero of [true, false]) {
    for (const apaga of [false, true]) { // el otro solo anota, o además apaga "¿Se repite?"
      const [a, b] = enPar(conVeces());
      quitarUltima(a.S.planes[0]);
      Object.assign(b.S.planes[0], { notas: 'con chispas' }, apaga && { repite: false });
      if (quitaPrimero) rondas(a, b); else rondas(b, a);
      for (const c of [a, b]) {
        assert.deepStrictEqual(c.S.planes[0].veces, ['2030-01-01#aa'], `quitaPrimero=${quitaPrimero} apaga=${apaga}`);
        assert.deepStrictEqual(c.S.planes[0].quitadas, ['2030-01-02#bb']);
      }
    }
  }
});

test('normalizar conserva las veces quitadas y descarta las inválidas', () => {
  const S = normalizar(vacio({ planes: [plan('p', 'X', { repite: true, veces: ['2030-01-01#aa', '2030-02-30#x', 'ayer', 5], quitadas: ['2030-01-02#bb', '<b>', null] })] }));
  assert.deepStrictEqual([S.planes[0].veces, S.planes[0].quitadas], [['2030-01-01#aa'], ['2030-01-02#bb']]);
  assert.ok(!('quitadas' in normalizar(vacio({ planes: [plan('p', 'X', { repite: true, veces: [] })] })).planes[0]));
});

test('restaurar una copia revive las veces que se habían quitado', () => {
  const [a, b] = enPar(conVeces());
  quitarUltima(b.S.planes[0]); b.sync();
  a.base = { p: '!' }; // lo que deja importar
  a.sync(); b.sync();
  for (const c of [a, b]) {
    assert.deepStrictEqual(c.S.planes[0].veces, DOS_VECES);
    assert.deepStrictEqual(c.S.planes[0].quitadas || [], []);
  }
});

test('en la primera unión se juntan las veces que cada uno ya había contado', () => {
  const contado = (vez, extra = {}) => vacio({ planes: [plan('p', 'Helado', { repite: true, veces: [vez], done: true, hecho: vez.slice(0, 10), ...extra })] });
  const [a, b] = dos(contado('2030-01-01#aa'), contado('2030-01-02#bb'));
  a.sync(); b.sync(); a.sync();
  for (const c of [a, b]) {
    assert.deepStrictEqual([...c.S.planes[0].veces], ['2030-01-01#aa', '2030-01-02#bb']);
    assert.strictEqual(c.S.planes[0].hecho, '2030-01-02');
  }
});
