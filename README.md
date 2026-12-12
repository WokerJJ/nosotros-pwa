# Nosotros

PWA para parejas: planes por hacer juntos, calendario con fechas y mesversarios, presupuestos compartidos, notas, fotos y música. Funciona sin conexión y guarda todo en el dispositivo; no hay servidor ni sincronización.

Sin dependencias ni build: HTML, CSS y JavaScript.

## Dónde quedan los datos

- Textos, fechas y listas: `localStorage`.
- Fotos y audios: IndexedDB. Las fotos van en la copia exportada; los audios no.
- El navegador puede borrar estos datos si le falta espacio: la app pide almacenamiento persistente, pero conviene exportar copias.

## Servicios de terceros

Las canciones por enlace usan los reproductores incrustados de Spotify y YouTube (`youtube-nocookie.com`). Necesitan internet y aplican las condiciones y la privacidad de cada servicio. No se cargan hasta tocar reproducir.

## Cómo correr

```bash
python -m http.server 5173 --bind 127.0.0.1
```

Abre <http://127.0.0.1:5173>. El service worker solo funciona en `localhost` o con HTTPS.

## Cómo probar

Con Node.js 20 o superior:

```bash
node --test
```

## Estructura

- `logica.js`: lógica pura (fechas, dinero, validación de copias).
- `app.js`: vistas y eventos.
- `recuerdos.js`: detalle del plan, música y reproductor.
- `media.js`: fotos y audios en IndexedDB.
- `iconos.js` y `estilos.css`: iconos y estilos.
- `tests/`: pruebas de la lógica y de la app con un DOM mínimo.
- `sw.js`: caché offline; al cambiar un archivo cacheado, sube `V`.
- `DESIGN.md`: fuente de verdad del diseño; los cambios visibles se registran ahí primero.

Las copias exportadas contienen tus datos (incluidas las notas privadas): no las subas al repositorio.

## Licencias

Los iconos son de [Phosphor Icons](https://phosphoricons.com) (MIT): ver `LICENCIA-iconos.txt`.
