# DESIGN.md — Nosotros

Fuente de verdad del diseño. **Regla:** todo cambio visual se decide aquí primero y luego se refleja en el código. Si el código y este documento difieren, se corrige uno de los dos en la misma rama.

## 1. Concepto: "Nuestro cielo"
La app es el cielo nocturno de los dos: fondo **negro** (él), nebulosas **moradas** (de ambos) y **rosas** (ella). Cada componente sale de esa idea; nada debe parecer una plantilla genérica.

| Elemento propio | Dónde | Significado |
|---|---|---|
| Nebulosa y estrellas | Fondo de toda la app | El cielo compartido |
| Dos órbitas | Encabezado | Dos personas que se cruzan |
| Corazón-casilla | Planes | Cada plan hecho se "enciende" |
| ♥ ● ◆ | Calendario | Mesversario, fecha y plan |
| Frasco que se llena | Presupuestos | Ahorrar juntos para algo |

## 2. Principios
1. **Íntima, no corporativa.** Español colombiano informal (tuteo, sin jerga).
2. **Una mano, un pulgar.** Acciones abajo (nav + botón +), objetivos táctiles ≥ 44 px.
3. **Cero fricción.** Agregar algo en máximo 2 toques y 1 o 2 campos obligatorios.
4. **Offline primero.** Todo funciona sin internet.
5. **Privacidad honesta.** Lo privado se ve distinto de lo compartido, y la app nunca promete compartir algo que todavía no comparte.
6. **Mínimo viable.** Sin librerías ni assets externos.

## 3. Color (tokens en `:root`, tema único oscuro)
| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#09060e` | Negro del cielo |
| `--morado` | `#7c3aed` | Rellenos: botones principales (con texto `--tx`) |
| `--lila` | `#c4a7ff` | Morado para **texto** sobre oscuro: títulos, enlaces |
| `--rosa` | `#ff8fc7` | Acento: plan hecho, mesversario, foco, pestaña activa |
| `--noche` | `#2a0a1c` | Texto sobre rosa |
| `--sf` | `#17101f` | Tarjetas, nav, diálogos, campos |
| `--bd` | `#3a2950` | Bordes decorativos (tarjetas, nav, chips) |
| `--bd-campo` | `#7d6a99` | Borde de campos de formulario (3:1 o más) |
| `--tx` | `#f8f0fb` | Texto principal |
| `--mu` | `#bcaccd` | Texto secundario |
| `--del` | `#ff7a8a` | Eliminar y mensajes de error |
| `--neb1`, `--neb2` | morado y rosa translúcidos | Nebulosas del fondo |
| `--sombra` | `0 6px 18px #000a` | Botón flotante |

Contraste mínimo 4.5:1 en texto. No escribir colores sueltos fuera de `:root`.

**Fondo:** negro con nebulosa morada arriba a la izquierda, nebulosa rosa abajo a la derecha y estrellas de 1 px, todo en gradientes CSS (sin imágenes), fijo al hacer scroll.

## 4. Tipografía
- `system-ui, sans-serif`. Sin fuentes web.
- Cuerpo 16/1.4 · título app 20 (700) · contador de días 34 (800, degradado lila→rosa) · título de sección 15 (600, `--lila`) · subtexto 13 · botones 15.
- Ítems 500, resto 400. Texto del usuario: `overflow-wrap:anywhere`.

## 5. Espaciado y forma
- Escala: 2, 4, 6, 8, 10, 12, 14, 16, 18.
- Radios: tarjetas 16 · botones y campos 12 · diálogos 20 · botón + círculo.
- Ancho máx. 640 px, padding lateral 14 px.
- Objetivo táctil mínimo: token `--toque: 44px`.
- Sombra solo en el botón +; el resto se separa con borde.
- Pantallas anchas: encabezado, nav y botón + se alinean con la columna de 640 px.
- Respetar `safe-area-inset-*`; el final de la página queda libre del botón +.
- Bajo 360 px el calendario se ensancha para conservar celdas de 44 px.

## 6. Componentes
- **Encabezado:** transparente sobre el cielo, fijo, con dos órbitas (círculos de borde lila y rosa que se cruzan), saludo, contador grande de días desde la primera salida y próximo mesversario.
- **Jerarquía de botones:** una sola acción rellena (`--morado`) por vista; secundaria tonal (morado al 35 % sobre `--bg`) o con borde; terciaria solo texto (volver, Editar, Nosotros dos, Cancelar, Borrar). En un presupuesto, la principal es el botón +, que agrega un aporte (no hay un "+ Aporte" aparte que compita); "+ Gasto" es tonal.
- **Movimiento:** hover aclara y la pulsación encoge a 0,97 (120–160 ms, `cubic-bezier(.2,0,0,1)`), solo sin preferencia de movimiento reducido.
- **Barra de progreso:** 8 px, relleno degradado morado→rosa, "N de M planes hechos".
- **Categorías:** ver §10a (reemplazan a los chips).
- **Tarjeta (`.it`):** `--sf`, borde `--bd`; el texto es un `<button>` que abre la edición.
- **Corazón-casilla:** checkbox de 44×44 que muestra ♡ lila; marcado, ♥ rosa. Hecho = tachado + ♥ (no depende solo del color).
- **Contador de veces:** en los planes que se repiten reemplaza a la casilla: 44×44, ♡/♥ de 28 px como ella y distintivo morado con el total (o "+"). Al sumar, latido y "♥ +1" (solo sin movimiento reducido). En el detalle, "Las veces" y "Quitar la última" como terciaria. Una vez quitada no vuelve al sincronizar, y apagar y volver a activar "¿Se repite?" conserva las veces.
- **Calendario:** cabecera `‹ mes año ›`; semana desde lunes; celdas de 44 px de alto como mínimo. Hoy = borde rosa; seleccionado = relleno morado. Marcas bajo el número: ♥ mesversario (rosa), ● fecha (lila), ◆ plan (texto). La forma distingue el tipo y hay leyenda. Debajo: lista del día y, en el mes actual, "Desde hoy"; en otro mes, lo de ese mes.
- **Frasco (presupuesto):** frasco de 56×72 con tapa, se llena de abajo arriba (degradado rosa→morado) según ahorrado/total, con el porcentaje. Tarjeta: nombre, tipo, "ahorrado de total" y cuánto falta. Con aportes y sin gastos muestra lo ahorrado.
- **Detalle de presupuesto:** frasco, lista de gastos previstos, lista de aportes (quién y cuánto) y botón "+ Gasto"; los aportes se agregan con el botón +.
- **Primer uso:** diálogo "¿Quiénes son?" con tu nombre, el de tu pareja y la primera salida (opcional). Se edita en Mi zona con "Nosotros dos". Sin primera salida, el encabezado no muestra contador ni mesversario.
- **Datos ilegibles:** aviso (`.note`) arriba con "Descargar copia dañada"; el botón sigue disponible en Mi zona.
- **Importar copia:** es restaurar: al sincronizar, lo importado gana y revive lo borrado (con sesión, la confirmación lo dice). La confirmación muestra los conteos actuales y los del archivo (incluidas listas, fotos y canciones); una foto que falle no impide restaurar las demás y se avisa cuántas faltaron; los audios no se borran, porque el respaldo previo los usa; antes de reemplazar se guarda un respaldo, descargable en Mi zona ("Descargar respaldo previo").
- **Exportar copia:** si no se puede leer, se avisa y no se descarga; si faltan fotos en el celular, la copia se descarga y se avisa cuántas.
- **Almacenamiento:** al guardar el primer archivo se pide persistencia al navegador; si la niega, un aviso lo explica.
- **Botón +:** 56 px, abajo a la derecha; su acción depende de la pestaña; dentro de un presupuesto agrega un aporte.
- **Navegación:** Planes · Calendario · Música · Ahorros · Mi zona, con iconos de `iconos.js`. Activa = rosa y 600. "Ahorros" es el nombre corto de presupuestos.
- **Diálogos:** `<dialog>` nativo; Guardar / Cancelar / Borrar. Un dato no válido deja el diálogo abierto con el motivo en `--del` encima de los botones.
- **Sincronización (Mi zona):** "Conectar" (principal) o "Sincronizar" (principal) y "Desconectar"; debajo, una línea de estado (`role="status"`) que dice si todo subió, cuántos elementos quedaron fuera, cuántas fotos quedan para la próxima o si hay que repetir. Desconectar pide confirmación y no borra datos.
- **Avisos de compartir:** al pasar una nota de compartida a privada se avisa que se quitará del celular de la pareja, pero que pudo verla. Si la cuenta quedó unida a una pareja distinta, se pide confirmación antes de subir; si se rechaza, no se sube nada y se desconecta.
- **Fotos de un plan:** rejilla con "Agregar"; tocar una la abre con "Cerrar" y "Borrar foto" (pide confirmación; con sesión avisa que también se borra en el celular de la pareja). Con fotos, debajo aparece "Enviar a Drive", que abre el menú de compartir del celular o, si no existe, las descarga.
- **Etiqueta de visibilidad:** candado + "Privada" (borde `--bd`) o corazón + "Compartida" (borde rosa).
- **Nota informativa (`.note`)** y **estado vacío** amable, nunca pantalla en blanco.

## 7. Iconografía
Iconos Phosphor duotone (D13); tampoco hay emojis en el saludo ni en los avisos. Icono de la app: corazón blanco sobre morado, maskable.

## 8. Voz y textos
Cercana, breve, sin culpa. Confirmar solo acciones destructivas. Fechas legibles: "5 mar · en 4 días". Dinero en pesos colombianos sin decimales ("$ 1.500.000").

## 9. Accesibilidad
Objetivos ≥ 44 px, `lang="es"`, etiquetas en los inputs, foco visible (contorno rosa), no depender solo del color, las marcas ♥ ● ◆ llevan su nombre en texto solo para lector de pantalla (`.sr`), `prefers-reduced-motion` desactiva transiciones.

## 10a. Recuerdos, música y categorías
- **Iconos:** Phosphor (MIT) en estilo *duotone*, copiados como SVG en `iconos.js` (solo los usados). Toman el color del texto. Reemplazan los emojis de la interfaz (D13).
- **Categorías como constelaciones:** rejilla de 2 columnas. Cada tarjeta: icono, nombre, "hechos/total" y barra fina. Tocarla abre sus planes; "‹ Categorías" vuelve.
- **Detalle del plan:** corazón, título, notas, "Lo hicimos el 3 de marzo de 2027", rejilla de fotos (3 columnas, radio 12) y canciones. Botón "Editar".
- **Fotos:** se reducen a 1280 px y se guardan en IndexedDB; van incluidas en la copia exportada. Con sesión se comparten con la pareja (D19).
- **Música (pestaña):** listas propias. Cada canción es un enlace de Spotify o YouTube / YouTube Music (necesita internet, reproductor oficial incrustado) o un audio del celular (funciona sin internet y pasa solo a la siguiente).
- **Reproductor:** fijo sobre la navegación, no se detiene al cambiar de pestaña. El botón + sigue visible y se sube por encima según la altura del reproductor. Nada de Spotify o YouTube se carga hasta tocar reproducir. Los audios no van en la copia exportada.
- **Calendario:** en el mes actual se muestra "Desde hoy"; en otro mes, lo de ese mes. Las fechas de otro año muestran el año. Un plan hecho aparece el día en que se hizo.
- **Agregar planes:** uno o varios (uno por línea), con categoría existente o nueva.

## 10b. Canciones y botones
- **Tarjeta de canción:** portada 48×48 (radio 10), título, "artista · origen" y ▶ rosa; toda la tarjeta reproduce. Quitar: ✕ fina y gris en un círculo de 44 px.
- **Datos del enlace:** título, artista y portada se toman del oEmbed de YouTube o Spotify (D15). La portada carga desde sus servidores al ver la lista.
- **Reproductor de enlaces:** visible y de al menos 200 px de alto en YouTube. No se separa el audio ni suena con la app oculta: lo prohíben sus políticas. Para solo audio, subir archivos.
- **Botón +:** icono "plus" bold de 26 px, centrado.

## 10. Decisiones registradas
| # | Decisión | Motivo |
|---|---|---|
| D1 | ~~PWA de un solo archivo~~ (ver D8) | — |
| D2 | Datos en `localStorage` (`nosotros.v1`) con exportar/importar JSON | Simple; el respaldo cubre la pérdida |
| D3 | ~~Violeta único como acento~~ (ver D9) | — |
| D4 | ~~Emojis en vez de iconos SVG~~ (ver D13) | — |
| D5 | "Mi zona" por dispositivo | Espacio propio; lo compartido llega con sincronización |
| D6 | Sin rastreo de ubicación ni datos de salud | La app es para planear, no para controlar |
| D7 | Android primero, solo la pareja | Se generaliza solo si funciona |
| D8 | `index.html` + `estilos.css` + `logica.js` + `app.js`, sin build ni dependencias | Sigue siendo estática y offline; la lógica pura se prueba con `node --test` |
| D9 | Tema único oscuro negro + morado + rosa | Los colores de los dos; resuelve el pendiente de modo oscuro |
| D10 | Mesversarios calculados, no guardados | No se desactualizan ni se duplican |
| D11 | Presupuesto = gastos previstos + aportes; en este celular | Deja ver total, ahorrado y faltante; es un registro, no mueve dinero |
| D12 | Cada nota es privada (por defecto) o compartida | Transparencia; solo las compartidas salen del celular, al sincronizar |
| D13 | Iconos Phosphor duotone en vez de emojis (reemplaza D4) | Aspecto propio y coherente; sin dependencia en ejecución |
| D15 | Título, artista y portada por oEmbed | Sin claves ni servidor; si no hay internet queda el nombre escrito |
| D19 | Las fotos se comparten por un depósito privado de Supabase; a Drive se envían con el menú de compartir | La API de Drive pide permisos amplios o no ve lo que subió la otra persona |
| D18 | Los planes que se repiten guardan cada vez (fecha e id), no un número | Permite deshacer, ver cuándo fue y juntar lo que sumen los dos celulares |
| D16 | Sincronización con `fetch` y comparación de tres versiones, sin `supabase-js` ni cola | Pocas llamadas no justifican una dependencia; lo pendiente se deduce comparando con lo último sincronizado |
| D17 | Ante borrar contra editar se conserva; si la pareja borra un plan o una lista, este celular conserva sus fotos y audios. Borrar una foto suelta sí la borra en los dos | Perder un recuerdo cuesta más que volver a borrarlo |
| D14 | Fotos y audios en IndexedDB; canciones en línea solo por enlace | `localStorage` no alcanza; no se descarga contenido de Spotify ni YouTube |

## 11. Pendientes
- Sincronización: cambios en vivo.
- Marcar a la vista los planes y listas que quedaron solo en este celular.
- Mapa (Leaflet + OpenStreetMap) con pines morados.

## 12. Cómo cambiar el diseño
1. Proponer el cambio aquí (token, componente o decisión D#).
2. Ajustar el código.
3. Probar en móvil (390×800) y revisar capturas.
