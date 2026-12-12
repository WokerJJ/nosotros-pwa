// Lógica pura (sin DOM): se usa en el navegador y se prueba con `node --test`.
'use strict';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const esFecha = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;

const texto = v => typeof v === 'string' ? v : '';
const idSeguro = v => typeof v === 'string' && /^[\w-]+$/.test(v) ? v : uid();
const fecha = v => esFecha(v) ? v : '';

function lista(d, k, limpiar) {
  if (!Array.isArray(d[k]) || !d[k].every(x => x && typeof x === 'object')) throw new Error(`Copia inválida: ${k}`);
  return d[k].map(limpiar);
}

// Todo lo que entra (localStorage o archivo importado) pasa por aquí antes de guardarse o dibujarse.
function normalizar(d) {
  if (!d || typeof d !== 'object') throw new Error('Copia inválida');
  return {
    nombre: texto(d.nombre),
    planes: lista(d, 'planes', p => ({ id: idSeguro(p.id), cat: texto(p.cat), t: texto(p.t), done: p.done === true, fecha: fecha(p.fecha), notas: texto(p.notas) })),
    fechas: lista(d, 'fechas', f => ({ id: idSeguro(f.id), t: texto(f.t), fecha: fecha(f.fecha) })),
    notas: lista(d, 'notas', n => ({ id: idSeguro(n.id), t: texto(n.t), tag: texto(n.tag), txt: texto(n.txt) }))
  };
}

if (typeof module !== 'undefined') module.exports = { uid, parse, iso, esFecha, normalizar };
