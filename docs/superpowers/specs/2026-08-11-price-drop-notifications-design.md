# Aviso por correo cuando baja el precio de un producto

Fecha: 2026-08-11

## Objetivo

Cuando el precio de un producto baja, avisar por correo a los vecinos aprobados
que no hayan desactivado los avisos, con un mensaje del tipo «El producto X ha
bajado de precio: de 100 € a 80 €».

Reutiliza la infraestructura ya existente para el aviso de nueva publicación
(`notifySubscribersOfNewListing`, preferencia `notifyOnNewListing`, envío BCC).

## Decisiones tomadas

1. **Preferencia:** se reutiliza `notifyOnNewListing`. No se añade columna nueva.
   La casilla del perfil pasa a cubrir ambos avisos, así que su texto de ayuda
   cambia para reflejarlo.
2. **Disparador:** solo bajadas de precio. Las subidas no generan correo.
3. **Frecuencia:** un correo por cada bajada, sin ventana de silencio ni rate
   limit. Aceptamos el riesgo de correos seguidos si alguien retoca el anuncio.

## Comportamiento

### Precio efectivo

El precio efectivo de un anuncio es:

- `0` si `isFree === true`
- `priceCents` si `isFree === false` y `priceCents !== null`
- `null` (sin precio comparable) si `isFree === false` y `priceCents === null`

### Regla de decisión

Se envía el correo si y solo si **todas** estas condiciones se cumplen tras
guardar el anuncio:

- El anuncio es `kind === 'product'`.
- El anuncio queda en `state === 'active'`.
- El precio efectivo anterior y el nuevo son ambos no nulos.
- El precio efectivo nuevo es estrictamente menor que el anterior.

### Tabla de casos

| Antes      | Después              | ¿Correo? | Motivo                          |
| ---------- | -------------------- | -------- | ------------------------------- |
| 100 €      | 80 €                 | Sí       | Bajada                          |
| 100 €      | gratis               | Sí       | Bajada a 0                      |
| 80 €       | 100 €                | No       | Subida                          |
| 100 €      | 100 €                | No       | Sin cambio                      |
| gratis     | 100 €                | No       | Subida                          |
| gratis     | gratis               | No       | Sin cambio                      |
| sin precio | 80 €                 | No       | No hay «de Y a Z» que contar    |
| 100 €      | sin precio           | No       | No hay «de Y a Z» que contar    |
| 100 €      | pasa a ser servicio  | No       | Deja de ser producto            |
| 100 €      | 80 € pero queda oculto/vendido | No | El anuncio ya no está a la vista |

### Destinatarios

Los mismos criterios que `notifySubscribersOfNewListing`:

- `status === 'approved'`
- `notifyOnNewListing === true`
- se excluye al dueño del anuncio (`ownerId`)

Las direcciones van en **BCC** para que no se vean entre vecinos, con el
`from` como `to` placeholder — igual que hace `sendEmail` hoy.

## Arquitectura

Toda la lógica nueva vive en `src/features/listings/notifications.ts`, junto a
la del aviso de nueva publicación. No cambia la firma de ningún service
(`updateListing`, `adminUpdateListing`) ni sus tests actuales.

### Piezas

**`shouldNotifyPriceDrop(before, after)` — función pura, exportada**

```ts
type PriceSnapshot = { priceCents: number | null; isFree: boolean };
type AfterSnapshot = PriceSnapshot & { kind: 'product' | 'service'; state: ListingState };

function shouldNotifyPriceDrop(before: PriceSnapshot, after: AfterSnapshot): boolean;
```

Implementa la tabla de casos. Sin acceso a base de datos, para poder testearla
directamente.

**`readPriceSnapshot(listingId)` — lectura previa**

`select` reducido (`priceCents`, `isFree`) que devuelve `PriceSnapshot | null`
(`null` si el anuncio no existe). La action la llama **antes** de actualizar.

**`notifySubscribersOfPriceDrop({ listingId, before })` — envío**

Relee el anuncio ya actualizado (`priceCents`, `isFree`, `kind`, `state`,
`title`, `ownerId`), aplica `shouldNotifyPriceDrop` y, si procede, busca los
destinatarios y envía. Sale silenciosamente si el anuncio ya no existe.

### Integración en las actions

En `updateListingAction` (`src/features/listings/actions.ts:60`) y en
`adminUpdateListingAction` (`src/features/admin/listings/actions.ts:33`), con el
mismo patrón fire-and-forget que ya usa `createListingAction`:

```ts
const before = await readPriceSnapshot(listingId);
await updateListing({ ownerId: userId, listingId, input: parsed.data });
revalidateListingPages(listingId);
if (before) {
  void notifySubscribersOfPriceDrop({ listingId, before }).catch(() => {
    /* transport errors swallowed */
  });
}
```

El `void … .catch()` es deliberado: un SMTP lento o caído no debe bloquear ni
romper el guardado del anuncio.

Los servicios externos curados por admin (`src/features/admin/external-services`)
**no** entran: siempre se crean con `priceCents: null`, así que nunca pueden
producir una bajada.

## Correo

Nueva plantilla `priceDropEmail` en `src/lib/email-templates.ts`, siguiendo el
tono de `newListingEmail` (castellano tú-form, plainspoken, pie sobre cómo
desactivar los avisos).

```ts
export function priceDropEmail(args: {
  listingTitle: string;
  listingUrl: string;
  oldPriceCents: number;
  newPriceCents: number; // 0 == gratis
}): Tpl;
```

- **Asunto:** `Bajada de precio: {título}`
- **Cuerpo (precio → precio):** «{título} ha bajado de precio: de 100 € a 80 €.»
- **Cuerpo (precio → gratis):** «{título} ha bajado de precio: de 100 € a
  gratis. Ahora se regala.»
- Enlace «Ver la publicación» a `${APP_URL}/listing/${id}`.
- Pie en `#5a6b62`, 12px: «Puedes desactivar estos avisos desde tu perfil.»
- El título pasa por `escapeHtml`, como el resto de plantillas.

### Formato de precio

`Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR',
maximumFractionDigits: 0 })`, el mismo que ya usa `src/app/account/page.tsx`.
Se extrae a un helper compartido (`formatPriceEur(cents: number): string`) y
`account/page.tsx` pasa a usarlo, para no tener dos formateadores divergentes.

## Copy del perfil

Como la casilla `notifyOnNewListing` ahora gobierna dos tipos de aviso, ambas
cadenas de `src/messages/es.json` mienten y se reescriben:

| Clave | Antes | Después |
| --- | --- | --- |
| `notifyOnNewListing` | «Quiero recibir una notificación cada vez que se añade un nuevo producto o servicio» | «Quiero recibir un correo cuando haya novedades en el tablón» |
| `notifyOnNewListingHint` | «Te enviaremos un correo cuando un vecino publique algo nuevo. Puedes desactivarlo cuando quieras.» | «Te avisaremos cuando un vecino publique algo nuevo o baje el precio de un producto. Puedes desactivarlo cuando quieras.» |

Solo cambia el copy: la clave y la columna de base de datos siguen llamándose
`notifyOnNewListing`.

## Tests

**Unit — `tests/unit/price-drop.test.ts` (nuevo)**

`shouldNotifyPriceDrop` contra cada fila de la tabla de casos, incluidos los
casos de `state` no activo y `kind === 'service'`.

**Unit — `tests/unit/email-templates.test.ts` (ampliar)**

- `priceDropEmail` con precio → precio: asunto y cuerpo contienen ambos importes
  formateados.
- `priceDropEmail` con precio → gratis: el cuerpo dice «gratis», no «0 €».
- Título con caracteres HTML (`<`, `&`): aparece escapado en el `html` y sin
  escapar en el `text`.

**Integration — `tests/integration/listing-crud.test.ts` (ampliar)**

Con `sendEmail` mockeado, tras bajar el precio de un producto:

- reciben el correo los usuarios `approved` + `notifyOnNewListing: true`;
- no lo reciben los pendientes/rechazados ni los que hicieron opt-out;
- el dueño queda excluido de la lista de BCC;
- una subida de precio no dispara ningún envío.

## Enmiendas durante la implementación

Tres cosas cambiaron respecto a lo diseñado arriba. Se dejan anotadas para que
este documento describa lo que se entregó, no lo que se planeó.

1. **Se consolidaron tres formateadores de precio, no dos.** Además de
   `account/page.tsx` y `listing/[id]/page.tsx`, existía un tercer
   `Intl.NumberFormat` local en `components/listings/ListingCard.tsx`. Los tres
   pasan ahora por `formatPriceEur`.

2. **La lectura del precio previo captura su propio fallo.** El diseño situaba
   `readPriceSnapshot` fuera del `try` razonando que «es una lectura simple que
   no puede fallar como falla la escritura». Es falso: es un `prisma.findUnique`
   y puede rechazar, lo que habría introducido una excepción sin capturar en dos
   actions que antes nunca lanzaban. Se usa
   `await readPriceSnapshot(listingId).catch(() => null)`: un fallo de lectura
   degrada a «no se notifica» y el guardado sigue su curso.

3. **No se envía correo si ambos precios se renderizan igual.** `formatPriceEur`
   redondea a euros enteros y el formulario deja pasar céntimos, así que una
   bajada de 12000 a 11950 producía un aviso que decía «de 120 € a 120 €». El
   notificador ahora calla en ese caso. La bajada a «gratis» queda excluida del
   guard: nunca pasa por `formatPriceEur`.

## Fuera de alcance

- Ventana de silencio, agrupación o resumen diario de avisos.
- Preferencia separada para bajadas de precio.
- Avisos por subida de precio.
- Avisos sobre servicios o servicios externos.
- Histórico de precios visible en la ficha del anuncio.
