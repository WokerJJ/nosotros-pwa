# Sincronización entre los dos celulares (diseño)

Estado: texto compartido funcionando (`sync.js`, D16). `esquema.sql` y `002_version.sql` aplicados, prueba de acceso superada y los dos usuarios unidos como pareja. Las fotos también se sincronizan (D18): una fila `foto` por imagen y el archivo en el depósito privado `fotos/<pareja>/<id>.jpg`; borrar una foto la borra en los dos. Falta probar con dos celulares y los cambios en vivo.

## Objetivo
Que los dos vean y editen lo mismo, sin perder el "offline primero": la app sigue funcionando sin internet y se pone al día cuando vuelve.

## Qué se comparte

| Se comparte | Se queda en el celular |
|---|---|
| Planes y sus fotos, fechas, categorías | Notas privadas |
| Listas y enlaces de canciones | Audios |
| Presupuestos, gastos y aportes | Copias de respaldo y dañadas |
| Notas marcadas "Compartida" | Planes y listas que la pareja borró pero aquí tienen fotos o audios |

Pasar una nota de compartida a privada la borra del otro celular, pero **la otra persona pudo haberla visto**: la app lo avisa al hacer el cambio.

## Arquitectura

```
Pantalla  →  estado local (localStorage / IndexedDB)
                     ↕  sincronizar(): bajar todo → unir → aplicar → subir
                  Supabase (tabla `elementos`, vía REST con `fetch`)
```

No hay cola de cambios ni `supabase-js` (la única cola es la de archivos por borrar del depósito). La app trabaja siempre sobre el estado local y sincroniza al abrirse, al volver a primer plano, al conectar y con el botón. Lo pendiente se deduce comparando tres versiones: la de este celular, la del servidor y la **base** (lo último sincronizado).

| Clave de `localStorage` | Contenido |
|---|---|
| `nosotros.sesion` | Usuario y tokens |
| `nosotros.base` | Por cada id, la firma de lo último sincronizado, o marca de borrado. Ligada a usuario y pareja |
| `nosotros.pareja` | Última pareja con la que se sincronizó |
| `nosotros.fotos` | Fotos vigentes cuyo archivo ya está en el depósito |
| `nosotros.borrar` | Fotos cuyo archivo falta borrar del depósito |

La unión (`unir`) es lógica pura y se prueba con un servidor en memoria.

## Modelo de datos

Una sola tabla de elementos con el contenido en `jsonb`, en vez de una tabla por tipo.

- **A favor:** un único mecanismo de envío, recepción y borrado; un campo nuevo no exige migración.
- **En contra:** la base no valida el contenido (lo sigue haciendo `normalizar()`), y se practica menos SQL relacional.

Gastos, aportes y canciones con enlace son **filas propias** con `padre_id`. Así, si los dos agregan un aporte sin internet, quedan los dos. Los borrados se marcan (`borrado`, con `datos` vacío); no se eliminan filas.

El esquema, los permisos y las políticas están en [`supabase/esquema.sql`](../supabase/esquema.sql); el control de versión, en [`supabase/002_version.sql`](../supabase/002_version.sql); la prueba de que un tercero no ve nada y de que una escritura vieja no entra, en [`supabase/prueba_acceso.sql`](../supabase/prueba_acceso.sql).

### Montar la base
En el SQL Editor de Supabase, en orden: `esquema.sql` (una sola vez), `002_version.sql` (una sola vez) y `prueba_acceso.sql` (debe devolver `OK`; no deja datos).

`esquema.sql` crea también el depósito **privado** `fotos` (ruta `<pareja_id>/<id>.jpg`, solo JPEG de hasta 2 MB), con políticas que exigen que la primera carpeta sea `mi_pareja()`.

## Entrada y seguridad

- Dos usuarios con correo y contraseña, **creados a mano en el panel de Supabase**, con el registro público desactivado. La pareja y los dos miembros se insertan una vez desde el panel.
- No hay pantalla de registro ni códigos de vinculación: para dos personas no hacen falta. Se agregan si la app se abre a más parejas.
- La clave pública (`anon`) puede ir en el código: lo que protege los datos son las políticas por fila. La clave `service_role` **nunca** va en el código ni en el repositorio.
- La sesión queda en `localStorage`, y en `wokerjj.github.io` ese espacio lo comparten todos los proyectos de la cuenta. Antes de sincronizar conviene un dominio propio o una cuenta de GitHub Pages sin otros sitios.
- Pruebas obligatorias antes de usarlo: un tercer usuario no lee ni escribe nada, ni en la tabla ni en las fotos; sin sesión, tampoco.

## Reglas de sincronización

**Unión**
1. Si solo un lado cambió un elemento desde la base, ese cambio viaja.
2. Si los dos cambiaron el mismo elemento, gana el celular que está sincronizando. Límite aceptado: se pierde la otra edición.
3. **Borrar contra editar:** un plan, lista o presupuesto se decide con lo que lleva dentro. Si un lado lo borró y el otro editó o agregó algo, se conserva con sus hijos.
4. Si la pareja borra un plan o una lista que aquí tiene fotos o audios, no se eliminan: queda marcado `soloAqui` y deja de compartirse. Borrar una foto suelta sí la borra en los dos.
5. Nada remoto se aplica sobre una nota privada; si el servidor la tiene viva, se reenvía la marca de borrado sin contenido.
6. Un hijo cuyo contenedor no existe aquí no se aplica ni se anota en la base.
7. Todo lo recibido pasa por `normalizar()`, igual que una copia importada.
8. Planes que se repiten: si los dos los cambiaron, se juntan las veces de ambos. Las quitadas se anotan en `quitadas` y no vuelven, salvo al restaurar una copia que las tenga. La primera vez de un plan que ya estaba hecho tiene id fijo, para no contarla dos veces.

**Fotos**
- De cada foto viaja una fila `foto`; el archivo va aparte. Se suben las que faltan en el depósito y se bajan las que faltan en el celular.
- Una foto revivida (porque el otro editó el plan o se importó una copia) se vuelve a subir.
- Borrar el archivo del depósito queda en cola hasta que responda bien o diga que no existe; se reintenta en la siguiente sincronización.
- Una foto que se quita mientras está bajando no se guarda.

**Envío**
- Cada fila lleva la `version` sobre la que se hizo. Si el servidor ya tiene otra, no la toca y no la devuelve: no se anota y se resuelve en la siguiente sincronización.
- La base se guarda al recibir y después de cada lote (500 filas), así que un corte no hace olvidar nada.
- Una fila de más de 12 000 bytes (el servidor admite 16 384) o rechazada con 400 no frena a las demás; queda pendiente, con sus hijos, y la app dice cuántas fueron.
- Los ids tienen 64 caracteres como máximo. Los planes iniciales tienen ids fijos.

**Restaurar una copia**
Importar marca lo importado como cambiado: gana sobre el servidor y revive lo borrado. Lo que solo está en el servidor vuelve a bajar.

**Cuidados**
- Antes de la primera unión con una pareja se aparta un respaldo; si no cabe, no se une nada.
- Importar, desconectar o un cambio desde otra pestaña cancelan la sincronización en curso: no vuelve a escribir.
- Desconectar revoca la sesión en el servidor (sin red se desconecta igual, pero el token no se revoca) y conserva la base.
- Si la cuenta está unida a una pareja distinta de la anterior, se pide confirmación antes de subir.

## Primera unión de los dos celulares

Las instalaciones antiguas sembraron los planes iniciales con ids aleatorios: en la primera sincronización se emparejan por categoría y título. Las nuevas usan ids fijos.

## Límites conocidos
- Si los dos celulares crean **el mismo id** a la vez (solo posible con los planes iniciales en la primera unión), gana el segundo: el control de versión no compara al insertar. Conviene hacer la primera unión de uno y luego la del otro.
- Todo se baja en cada sincronización; para el volumen de dos personas es suficiente.
- La app no distingue a la vista un plan `soloAqui`.
- Cada plan admite unas **450 veces** (contando las quitadas): pasado el límite de 12 000 bytes por fila, ese plan deja de subirse y la app lo cuenta entre los omitidos.

## Límites del plan gratuito
- El proyecto [se pausa tras una semana sin actividad](https://supabase.com/docs/guides/platform/pausing-projects). La app sigue funcionando sin él; se reactiva desde el panel.
- [1 GB de archivos](https://supabase.com/pricing): alcanza para miles de fotos reducidas.
- No reemplaza el respaldo: "Exportar copia" se mantiene.

## Etapas

| # | Entrega | Estado |
|---|---|---|
| 1 | Esquema, políticas y pruebas de acceso | Aplicada |
| 2 | Entrar, unión y envío de texto | En código, sin probar con dos celulares |
| 3 | Fotos | En código, sin probar con dos celulares |
| 4 | Cambios en vivo y estado de conexión | Pendiente |
