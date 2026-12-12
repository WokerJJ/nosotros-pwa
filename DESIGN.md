# DESIGN.md — Nosotros

Fuente de verdad del diseño. **Regla:** todo cambio visual se decide aquí primero y luego se refleja en el código. Si el código y este documento difieren, se corrige uno de los dos en el mismo commit.

## 1. Principios
1. **Íntima, no corporativa.** Es de dos personas; el tono es cálido y cercano, en español colombiano informal (tuteo, sin jerga técnica).
2. **Una mano, un pulgar.** Android, uso móvil: acciones principales abajo (nav + botón +), objetivos táctiles ≥ 44 px.
3. **Cero fricción.** Agregar un plan o nota en máximo 2 toques y 1 campo obligatorio.
4. **Offline primero.** Todo funciona sin internet; nada se pierde (copia exportable).
5. **Privacidad visible.** Lo privado (Mi zona) se ve distinto de lo compartido (candado 🔒 y nota explicativa).
6. **Mínimo viable.** Sin librerías ni assets externos salvo que aporten valor claro (ver sección 9).

## 2. Color (tokens CSS en `:root`)
| Token | Valor | Uso |
|---|---|---|
| `--p` | `#6d28d9` | Primario: encabezado, botón +, chips activos, checks, títulos de categoría |
| `--p2` | `#ede9fe` | Primario suave: fondo de barra de progreso, notas informativas |
| `--bg` | `#faf8ff` | Fondo de la app |
| `--tx` | `#1f1535` | Texto principal |
| `--mu` | `#6b6485` | Texto secundario, plan hecho (tachado), etiquetas |
| `--bd` | `#e7e2f5` | Bordes de tarjetas, chips, inputs |
| `--ok` | `#16a34a` | Éxito / confirmaciones (reservado) |
| (peligro) | `#dc2626` | Solo botón eliminar |
| Superficie | `#fff` | Tarjetas, nav, diálogos |

Reglas: máximo 1 color de acento (violeta). Contraste texto/fondo ≥ 4.5:1 (`--tx` sobre `--bg` ≈ 15:1; blanco sobre `--p` ≈ 7:1). El rojo nunca se usa decorativamente. Modo oscuro: pendiente (decisión en sección 10).

## 3. Tipografía
- Familia: `system-ui, sans-serif` (Roboto en Android). Sin fuentes web: cero peso y funciona offline.
- Escala: cuerpo 16/1.4 · título app 20 (700) · título de categoría 15 (600, color `--p`) · subtexto/etiquetas 13 · botones 15 · chips 14.
- Peso: ítems 500, resto 400; solo se usa negrita para jerarquía, no para énfasis decorativo.
- Texto largo del usuario: `overflow-wrap:anywhere`.

## 4. Espaciado y forma
- Base de 4 px; usados: 6, 8, 10, 12, 14, 16, 18.
- Radios: tarjetas 12 · botones/inputs 10 · chips 16 (pastilla) · diálogos 16 · botón + círculo.
- Contenido centrado, ancho máx. 640 px, padding lateral 14 px.
- Sombra solo en el botón flotante (`0 4px 12px #0003`); el resto se separa con borde, no con sombra.

## 5. Componentes
- **Encabezado fijo (sticky)** violeta: saludo ("Hola, {nombre} 💜") + línea de días desde la primera salida y próximo mesversario.
- **Barra de progreso** 8 px, bordes redondeados, texto "N de M planes hechos".
- **Chips de categoría**: scroll horizontal, activo = violeta sólido.
- **Tarjeta de ítem** (`.it`): casilla 22 px + título + subtexto (fecha/notas). Hecho = tachado y `--mu`.
- **Botón flotante +**: 54 px, abajo a la derecha, sobre la nav; su acción depende de la pestaña activa.
- **Navegación inferior** 3 pestañas: 📝 Planes · 📅 Fechas · 🔒 Mi zona. Activa = violeta y 600.
- **Diálogos** `<dialog>` nativo para crear/editar; botones Guardar (principal) / Cancelar / Eliminar (rojo, solo si aplica).
- **Notas informativas** (`.note`): fondo `--p2`, 13 px, para explicar privacidad o límites.
- **Estado vacío**: texto centrado en `--mu` con una frase amable, nunca una pantalla en blanco.

## 6. Iconografía e ilustración
Emojis nativos como iconos (uno por categoría, uno por pestaña). Sin librería de iconos. Icono de la app: corazón blanco sobre violeta `#6d28d9`, versión maskable.

## 7. Voz y textos
Cercana, breve, sin culpa: "Aún no hay notas", no "Error: lista vacía". Confirmaciones solo para acciones destructivas (importar copia, eliminar). Fechas en formato relativo ("en 3 días", "hace 2 días").

## 8. Accesibilidad
Objetivos táctiles ≥ 44 px (revisar casillas), `lang="es"`, etiquetas en todos los inputs, foco visible, no depender solo del color (hecho = tachado + check), respetar `prefers-reduced-motion` si se agregan animaciones.

## 9. Decisiones de diseño registradas
| # | Decisión | Motivo |
|---|---|---|
| D1 | PWA de un solo archivo HTML, sin dependencias | Instalable en Android, offline, fácil de publicar en GitHub Pages |
| D2 | Datos en `localStorage` (`nosotros.v1`) con exportar/importar JSON | Simple; el respaldo cubre la pérdida de datos hasta tener sincronización |
| D3 | Violeta único como acento | Identidad propia, romántica sin ser rosa genérico |
| D4 | Emojis en vez de iconos SVG | Cero assets, consistentes en Android |
| D5 | "Mi zona" privada por dispositivo | Cada quien tiene espacio propio; lo compartido llega con sincronización (etapa 3) |
| D6 | Sin rastreo de ubicación ni datos de salud | Evita vigilancia; la app es para planear, no para controlar |
| D7 | Android primero, solo la pareja | Evita limitaciones de iOS; se generaliza a más parejas solo si funciona |

## 10. Pendientes de diseño
- Modo oscuro (tokens alternos con `prefers-color-scheme`).
- Vista de calendario mensual (celdas con punto de color por tipo de evento).
- Recuerdos: rejilla de fotos 3 columnas, esquinas 12 px.
- Mapa (Leaflet + OpenStreetMap): pines en `--p`.
- Pantalla "Lo que sé de ti": marcar cada nota como privada o compartida.

## 11. Cómo cambiar el diseño (método)
1. Propón el cambio en la sección que corresponda (token, componente o decisión nueva D#).
2. Actualiza los tokens/estilos en el código para que coincidan.
3. Prueba en móvil (390×800) y revisa captura de pantalla.
4. Si se archivó o cambió una decisión, anótalo en la sección 9.
