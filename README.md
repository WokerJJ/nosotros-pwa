# Nosotros

PWA para parejas: planes por hacer juntos, calendario con fechas y mesversarios, presupuestos compartidos y notas. Funciona sin conexión y guarda todo en el dispositivo (`localStorage`); no hay servidor ni sincronización.

Sin dependencias ni build: HTML, CSS y JavaScript.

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
- `tests/`: pruebas de la lógica y de la app con un DOM mínimo.
- `sw.js`: caché offline; al cambiar un archivo cacheado, sube `V`.
- `DESIGN.md`: fuente de verdad del diseño; los cambios visibles se registran ahí primero.

Las copias exportadas contienen tus datos (incluidas las notas privadas): no las subas al repositorio.
