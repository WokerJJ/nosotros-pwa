// Fotos y audios en IndexedDB (no caben en localStorage). La base se abre solo al usarse.
'use strict';
let base;
function almacen(modo, accion) {
  base ||= new Promise((ok, mal) => {
    const r = indexedDB.open('nosotros', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('archivos');
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  }).catch(e => { base = null; throw e; }); // no recordar el fallo: se reintenta
  return base.then(db => new Promise((ok, mal) => {
    const t = db.transaction('archivos', modo), r = accion(t.objectStore('archivos'));
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => mal(t.error);
  }));
}
const guardarArchivo = (id, blob) => almacen('readwrite', s => s.put(blob, id));
const leerArchivo = id => almacen('readonly', s => s.get(id));
const borrarArchivo = id => almacen('readwrite', s => s.delete(id));

// Pide que el navegador no borre las fotos y audios si le falta espacio (una vez por sesión).
let persistenciaPedida = false;
async function pedirPersistencia() {
  if (persistenciaPedida || !navigator.storage?.persist) return;
  persistenciaPedida = true;
  if (await navigator.storage.persisted?.() || await navigator.storage.persist()) return;
  alert('El navegador puede borrar tus fotos y audios si le falta espacio. Instala la app y exporta una copia de vez en cuando.');
}

// Reduce la foto para no llenar el celular.
async function reducir(archivo, max = 1280) {
  const img = await createImageBitmap(archivo), k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
}
const aTexto = blob => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(blob); });
