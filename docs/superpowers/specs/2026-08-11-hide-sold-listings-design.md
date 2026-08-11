# Las publicaciones vendidas salen del tablón

Fecha: 2026-08-11

## Objetivo

Marcar un producto como vendido debe tener el mismo efecto visible que ocultarlo:
la publicación desaparece del tablón público. Hoy no ocurre — sigue apareciendo
en el listado con un badge «Vendido».

## Contexto: qué hace hoy

`buildWhere` en `src/features/listings/queries.ts:13` filtra por
`state: { in: ['active', 'sold'] }`, así que las vendidas se listan igual que las
activas y `ListingCard` las marca con un badge. Fue una decisión explícita del
diseño original (`docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`,
«hidden excluido de los listados públicos»). **Este documento la revierte:** de
ahora en adelante el tablón público muestra únicamente `active`.

## Decisiones tomadas

1. **Sin cambio de esquema.** `state` es un enum de valor único
   (`active | sold | hidden`), así que una publicación no puede estar vendida *y*
   oculta a la vez. En lugar de añadir una columna o de convertir «marcar
   vendido» en «poner en `hidden`» (que vaciaría para siempre la pestaña
   «Vendidas»), se conserva el estado `sold` y se lo excluye de las consultas
   públicas exactamente como a `hidden`. El efecto para el vecino es el pedido;
   el registro de «esto se vendió» se mantiene.

2. **El enlace directo sigue vivo.** `/listing/{id}` continúa sirviendo una
   publicación vendida, con su badge «Vendido». Los enlaces ya compartidos por
   WhatsApp no se rompen; simplemente se ve que el artículo ya no está
   disponible.

3. **Volver a publicar en un paso.** Un clic accidental en «Marcar vendido» ahora
   retira la publicación del tablón, así que tiene que ser reversible sin
   rodeos: la pestaña «Vendidas» gana un botón «Volver a publicar».

## Comportamiento

| Estado   | Home / `/products` / `/services` / búsqueda | `/listing/{id}` | `/account` |
| -------- | ------------------------------------------- | --------------- | ---------- |
| `active` | Se muestra                                  | Se muestra      | Pestaña «Activas» |
| `sold`   | **No se muestra** (antes sí)                | Se muestra con badge «Vendido» | Pestaña «Vendidas» |
| `hidden` | No se muestra                               | Se muestra, sin badge (así es hoy) | Pestaña «Ocultas» |

El panel de admin (`/admin/listings`) no cambia: filtra por estado de forma
explícita y sigue viendo las cuatro vistas (`all / active / sold / hidden`).

Los avisos de bajada de precio ya callaban para las vendidas
(`shouldNotifyPriceDrop` exige `state === 'active'`), así que el comportamiento
queda coherente sin tocar nada.

### Botones en `/account`

| Estado   | Botones |
| -------- | ------- |
| `active` | Editar · Marcar vendido (solo productos) · Ocultar · Eliminar |
| `sold`   | Editar · **Volver a publicar** · Eliminar |
| `hidden` | Editar · Mostrar de nuevo · Eliminar |

«Ocultar» desaparece de las vendidas: ya no cambiaría nada visible, y ofrecer un
botón que no hace nada perceptible es peor que no ofrecerlo. «Volver a publicar»
llama a `setListingStateAction(id, 'active')` — la misma action que ya usa
«Mostrar de nuevo».

## Cambios de código

| Archivo | Cambio |
| --- | --- |
| `src/features/listings/queries.ts:13` | `state: { in: ['active','sold'] }` → `state: 'active'`, con un comentario que explique que vendida ≡ fuera del tablón |
| `src/app/account/page.tsx:92-106` | «Ocultar» solo si `state === 'active'`; «Volver a publicar» si `state === 'sold'`; «Mostrar de nuevo» sin cambios para `hidden` |
| `src/messages/es.json` | Nueva clave `listings.account.actions.republish` = «Volver a publicar» |

No hace falta migración, ni cambios en los servicios, ni en los esquemas Zod:
`setListingState` ya acepta la transición `sold → active` y ya valida propiedad.
Los índices `[state, createdAt]` y `[kind, state]` siguen sirviendo — mejor
incluso, con una igualdad en vez de un `IN`.

### Dos cosas que se dejan como están, a propósito

- **El badge «Vendido» de `ListingCard.tsx:54` se queda**, aunque ninguna grilla
  pública pueda mostrarlo ya (`ListingCard` solo se usa desde `ListingsGrid`).
  Quitarlo significaría que, si algún día se vuelven a listar las vendidas, la
  tarjeta se vería como disponible. Son cuatro líneas que previenen un error
  real.
- **«Marcar vendido» sigue sin confirmación.** Ahora es reversible en un clic, y
  añadir diálogos va contra «una acción clara por pantalla».

## Tests

**Integration — `tests/integration/listing-queries.test.ts`**

- Ampliar el test de `:101` a «excluye vendidas y ocultas del listado público»:
  crear tres publicaciones, pasar una a `sold` y otra a `hidden`, y esperar que
  `listListings({})` devuelva solo la activa.
- Nuevo: `getListingById` devuelve una publicación vendida — el enlace directo no
  se rompe.

**Integration — `tests/integration/listing-crud.test.ts`**

- Ampliar el test de `:72` con el camino de vuelta: `sold → active` funciona y la
  publicación reaparece en `listListings`.

**E2E**

`tests/e2e/listing-flow.spec.ts` no se toca. Cubrir el ciclo completo desde
`/account` con Playwright cuesta bastante y los tests de integración ya fijan la
regla real.

## Fuera de alcance

- Filtro opcional «Mostrar vendidos» en la barra de filtros.
- Devolver 404 en la ficha de una publicación vendida.
- Caducidad o archivado automático de las vendidas pasado un tiempo.
- Confirmación al marcar vendido.
- Cualquier cambio en el panel de admin.
