# Sincronización entre los dos celulares (diseño)

Estado: **etapa 1 aplicada** (2026-12-12): esquema creado, prueba de acceso superada y registro público desactivado. La app entra desde «Mi zona» y sincroniza al abrirse o con el botón (`sync.js`, D16): se comparan tres versiones (este celular, el servidor y lo último sincronizado), en lugar de la cola y `supabase-js` descritos abajo. Faltan las fotos y los cambios en vivo. Falta crear los dos usuarios y probar el acceso a las fotos desde la app (etapa 4).

## Objetivo
Que los dos vean y editen lo mismo, sin perder el "offline primero": la app sigue funcionando sin internet y se pone al día cuando vuelve.

## Qué se comparte

| Se comparte | Se queda en el celular |
|---|---|
| Planes, fechas, categorías | Notas privadas (nunca entran a la cola de envío) |
| Listas y enlaces de canciones | Archivos de audio (pesan demasiado para 1 GB gratis) |
| Presupuestos, gastos y aportes | Copias de respaldo y dañadas |
| Notas marcadas "Compartida" y fotos | |

Pasar una nota de compartida a privada la borra del otro celular, pero **la otra persona pudo haberla visto**. La app debe decirlo al hacer el cambio.

## Arquitectura

```
Pantalla  →  estado local (localStorage / IndexedDB)  →  cola de cambios  →  Supabase
          ←            aplicar cambios del otro        ←  Realtime + consulta al abrir
```

La pantalla nunca espera a la red: escribe en local, encola y envía después. Si el envío falla, el cambio sigue en la cola.

## Modelo de datos

Una sola tabla de elementos con el contenido en `jsonb`, en vez de una tabla por tipo.

- **A favor:** un único mecanismo de envío, recepción y borrado; un campo nuevo no exige migración.
- **En contra:** la base no valida el contenido (lo sigue haciendo `normalizar()`), y se practica menos SQL relacional.

Gastos, aportes, canciones y fotos son **filas propias** con `padre_id`. Así, si los dos agregan un aporte sin internet, quedan los dos. Si fueran parte del presupuesto, uno pisaría al otro.

El esquema, los permisos y las políticas están en [`supabase/esquema.sql`](../supabase/esquema.sql); la prueba de que un tercero no ve nada, en [`supabase/prueba_acceso.sql`](../supabase/prueba_acceso.sql).

Fotos: depósito **privado** `fotos`, ruta `<pareja_id>/<id>.jpg`, con políticas que exigen que la primera carpeta sea `mi_pareja()`. Ya se reducen a 1280 px antes de guardarse.

## Entrada y seguridad

- Dos usuarios con correo y contraseña, **creados a mano en el panel de Supabase**, con el registro público desactivado. La pareja y los dos miembros se insertan una vez desde el panel.
- No hay pantalla de registro ni códigos de vinculación: para dos personas no hacen falta. Se agregan si la app se abre a más parejas.
- La clave pública (`anon`) puede ir en el código: lo que protege los datos son las políticas por fila. La clave `service_role` **nunca** va en el código ni en el repositorio.
- La sesión queda en `localStorage`, y en `wokerjj.github.io` ese espacio lo comparten todos los proyectos de la cuenta. Antes de sincronizar conviene un dominio propio o una cuenta de GitHub Pages sin otros sitios.
- Pruebas obligatorias antes de usarlo: un tercer usuario no lee ni escribe nada, ni en la tabla ni en las fotos; sin sesión, tampoco.

## Reglas de sincronización

1. **Enviar:** al cambiar algo y al recuperar internet, se vacía la cola en orden. Reenviar el mismo cambio no duplica nada (se escribe por `id`).
2. **Recibir:** al abrir la app se piden las filas con `cambiado` posterior a la última vista, repitiendo un margen de un minuto; con la app abierta, llegan por Realtime.
3. **Conflictos:** gana lo último que llega al servidor, por elemento. Límite aceptado: si los dos editan **el mismo** elemento sin internet, se pierde una de las dos ediciones.
4. **Aplicar:** todo lo recibido pasa por la misma validación que una copia importada. Un elemento con cambios sin enviar no se sobrescribe.

## Primera unión de los dos celulares

Los dos ya tienen los planes iniciales con identificadores distintos; subirlos sin más los duplicaría.

1. El primer celular sube todo lo compartible.
2. El segundo guarda un respaldo, descarga lo de la pareja y une los planes que coincidan en categoría y título (conserva el marcado como hecho y sus fotos).
3. Lo que solo exista en el segundo se sube.

## Dependencia nueva
`supabase-js`, copiada en el repositorio para que siga funcionando sin internet y sin paso de build. Se justifica porque resuelve la sesión, su renovación y Realtime; escribir eso a mano es más código y más riesgo.

## Límites del plan gratuito
- El proyecto [se pausa tras una semana sin actividad](https://supabase.com/docs/guides/platform/pausing-projects). La app debe seguir funcionando y mostrar "sin conexión con la nube"; se reactiva desde el panel.
- [1 GB de archivos](https://supabase.com/pricing): alcanza para miles de fotos reducidas.
- No reemplaza el respaldo: "Exportar copia" se mantiene.

## Etapas (una rama y un PR cada una)

| # | Entrega | Se da por buena cuando |
|---|---|---|
| 1 | Esquema, políticas y pruebas de acceso | El tercer usuario no ve nada |
| 2 | Entrar y primera unión | Dos celulares quedan iguales y sin duplicados |
| 3 | Cola, envío y recepción de texto | Cambios sin internet llegan al reconectar |
| 4 | Fotos | Una foto aparece en el otro celular |
| 5 | Realtime y estado de conexión | Un cambio se ve sin recargar |

## Lo que se necesita de ti antes de la etapa 1
1. Crear la cuenta y un proyecto en Supabase.
2. Crear los dos usuarios y desactivar el registro público.
3. Contarle a tu pareja qué se comparte y qué no.
