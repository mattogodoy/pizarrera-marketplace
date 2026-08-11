# Hide Sold Listings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Marcar un producto como vendido lo retira del tablón público, y el dueño puede volver a publicarlo con un clic.

**Architecture:** Dos cambios independientes sobre código existente. (1) `buildWhere` en `src/features/listings/queries.ts` deja de admitir `state: 'sold'`, así que las vendidas desaparecen de home / `/products` / `/services` / búsqueda — que son las cuatro superficies que pasan por esa función. (2) `/account` cambia qué botones ofrece según el estado: las vendidas pierden «Ocultar» (que ya no haría nada visible) y ganan «Volver a publicar», que reutiliza la server action `setListingStateAction` ya existente. No hay migración, ni cambios en servicios, ni en esquemas Zod.

**Tech Stack:** Next.js 16 (App Router, React Server Components, server actions), Prisma 5 + Postgres, next-intl, Vitest (proyectos `unit` e `integration`, este último con testcontainers Postgres).

## Global Constraints

- Spec de referencia: `docs/superpowers/specs/2026-08-11-hide-sold-listings-design.md`. Léelo antes de empezar.
- Sin migración de base de datos. El enum `ListingState` (`active | sold | hidden`) no cambia.
- Todo el copy visible va en `src/messages/es.json`, en castellano tú-form, plainspoken (ver `.impeccable.md`). Nunca texto literal en los componentes.
- `/listing/{id}` debe seguir sirviendo una publicación vendida con su badge «Vendido». No tocar `src/app/listing/[id]/page.tsx`.
- No tocar el panel de admin (`src/app/admin/**`, `src/features/admin/**`): filtra por estado explícitamente y su comportamiento no cambia.
- No tocar `src/components/listings/ListingCard.tsx`: el badge `sold` de la línea 54 se conserva a propósito, aunque ninguna grilla pública pueda mostrarlo ya.
- Los tests de integración necesitan Docker en marcha (testcontainers levanta `postgres:16-alpine`). La primera ejecución tarda ~30 s en arrancar el contenedor.

---

### Task 1: Las vendidas salen del listado público

**Files:**
- Modify: `src/features/listings/queries.ts:11-14`
- Test: `tests/integration/listing-queries.test.ts:101-108` (reemplazar ese test y añadir uno nuevo detrás)

**Interfaces:**
- Consumes: `listListings(opts, limit)` y `getListingById(id)` de `@/features/listings/queries`; `createListing({ ownerId, input })` de `@/features/listings/service`. Ya están importados en el archivo de test.
- Produces: la garantía de que `listListings` / `searchListings` sólo devuelven `state === 'active'`. La Task 2 se apoya en ella.

- [ ] **Step 1: Escribir el test que falla**

En `tests/integration/listing-queries.test.ts`, **reemplaza por completo** el último test del `describe` (hoy en las líneas 101-108, `'excludes hidden listings from the public list'`) por estos dos:

```ts
  it('excludes sold and hidden listings from the public list', async () => {
    const u = await makeUser();
    const active = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Visible', priceCents: 100 } });
    const sold = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Vendida', priceCents: 100 } });
    const hidden = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Oculta', priceCents: 100 } });
    await prisma.listing.update({ where: { id: sold.id }, data: { state: 'sold' } });
    await prisma.listing.update({ where: { id: hidden.id }, data: { state: 'hidden' } });
    const rows = await listListings({});
    expect(rows.map((r) => r.id)).toEqual([active.id]);
  });

  it('excludes sold listings from search results too', async () => {
    const u = await makeUser();
    const sold = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta vendida', priceCents: 100 } });
    await prisma.listing.update({ where: { id: sold.id }, data: { state: 'sold' } });
    expect(await searchListings({ q: 'Bicicleta' })).toEqual([]);
  });

  it('keeps a sold listing reachable by direct link', async () => {
    const u = await makeUser();
    const created = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Mesa vendida', priceCents: 100 } });
    await prisma.listing.update({ where: { id: created.id }, data: { state: 'sold' } });
    const row = await getListingById(created.id);
    expect(row?.state).toBe('sold');
    expect(row?.title).toBe('Mesa vendida');
  });
```

No hace falta tocar los `import` del archivo: `prisma`, `createListing`, `listListings`, `searchListings` y `getListingById` ya están importados en las líneas 2-4.

- [ ] **Step 2: Ejecutar los tests y comprobar que fallan**

Run: `npx vitest run --project integration tests/integration/listing-queries.test.ts`

Expected: los dos primeros tests FALLAN, el tercero pasa.
- `excludes sold and hidden listings from the public list` → falla con un array de dos ids (la activa y la vendida) donde se esperaba uno.
- `excludes sold listings from search results too` → falla porque devuelve un elemento donde se esperaba `[]`.
- `keeps a sold listing reachable by direct link` → PASA ya (`getListingById` no filtra por estado). Está para blindar ese comportamiento, no para dirigir el cambio.

Si el primero pasa desde el principio, el cambio ya está hecho: comprueba `git diff` antes de seguir.

- [ ] **Step 3: Cambiar la consulta**

En `src/features/listings/queries.ts`, sustituye el cuerpo inicial de `buildWhere` (líneas 12-14):

```ts
  const where: Prisma.ListingWhereInput = {
    state: { in: ['active', 'sold'] },
  };
```

por:

```ts
  const where: Prisma.ListingWhereInput = {
    // Sólo `active` llega al tablón público. Una vendida está tan fuera de
    // circulación como una oculta: su dueño la sigue viendo en la pestaña
    // «Vendidas» de /account y su enlace directo /listing/{id} sigue
    // funcionando (con el badge «Vendido»), pero no ocupa sitio en la grilla.
    state: 'active',
  };
```

- [ ] **Step 4: Ejecutar los tests y comprobar que pasan**

Run: `npx vitest run --project integration tests/integration/listing-queries.test.ts`

Expected: PASS, los siete tests del archivo.

- [ ] **Step 5: Ejecutar la suite de integración completa**

Run: `npx vitest run --project integration`

Expected: PASS todo. Este paso importa: `listing-notifications.test.ts` y los tests de admin también crean publicaciones y podrían depender del criterio antiguo. Si algo se rompe ahí, arréglalo en este mismo commit y anota qué era en el mensaje.

- [ ] **Step 6: Commit**

```bash
git add src/features/listings/queries.ts tests/integration/listing-queries.test.ts
git commit -m "feat(listings): drop sold listings from the public board

buildWhere admitía ['active','sold'], así que un producto marcado como
vendido seguía ocupando sitio en la grilla con un badge. Ahora el tablón
público muestra sólo las activas. La ficha /listing/{id} sigue sirviendo
las vendidas para no romper enlaces ya compartidos."
```

---

### Task 2: «Volver a publicar» en la pestaña «Vendidas»

**Files:**
- Modify: `src/app/account/page.tsx:92-106`
- Modify: `src/messages/es.json` (objeto `listings.account.actions`)
- Test: `tests/integration/listing-crud.test.ts` (añadir un test tras el de la línea 72)

**Interfaces:**
- Consumes: `setListingStateAction(listingId: string, state: ListingState)` de `@/features/listings/actions` — ya importada en `account/page.tsx:13`. Valida propiedad, rechaza `sold` en servicios y llama a `revalidateListingPages(listingId)`, que refresca `/`, `/products`, `/services`, `/account` y `/listing/{id}`. La transición `sold → active` ya está soportada: no hay que tocar el servicio.
- Consumes: `listListings` de `@/features/listings/queries`, con la garantía de la Task 1 (sólo devuelve activas).
- Produces: nada que consuman tareas posteriores. Esta es la última tarea.

- [ ] **Step 1: Escribir el test del camino de vuelta**

En `tests/integration/listing-crud.test.ts`, añade `listListings` al import de queries. El archivo hoy no importa nada de `queries`, así que **añade** esta línea después del import de `service` (línea 8):

```ts
import { listListings } from '@/features/listings/queries';
```

Y añade este test justo después del que termina en la línea 94 (`'marks a product sold, hides it, and rejects sold on services'`):

```ts
  it('republishing a sold product puts it back on the public board', async () => {
    const u = await makeUser();
    const p = await createListing({ ownerId: u.id, input: baseProduct });

    await setListingState({ ownerId: u.id, listingId: p.id, state: 'sold' });
    expect((await listListings({})).map((l) => l.id)).toEqual([]);

    await setListingState({ ownerId: u.id, listingId: p.id, state: 'active' });
    expect((await listListings({})).map((l) => l.id)).toEqual([p.id]);
  });
```

- [ ] **Step 2: Ejecutar el test y ver qué hace**

Run: `npx vitest run --project integration tests/integration/listing-crud.test.ts`

Expected: **PASA a la primera.** No es un fallo del proceso: `setListingState` ya aceptaba `sold → active` y la Task 1 ya saca las vendidas del listado. Este test es la red de seguridad del botón que vas a añadir en el Step 3 — fija por contrato el efecto que el botón produce.

Para confirmar que el test realmente ejercita ese camino y no pasa por accidente, cambia temporalmente el segundo `state: 'active'` por `state: 'hidden'` y vuelve a ejecutarlo: debe FALLAR con `[] !== [id]`. Deshaz el cambio antes de continuar.

- [ ] **Step 3: Añadir el copy del botón**

En `src/messages/es.json`, dentro de `listings.account.actions`, añade la clave `republish` inmediatamente después de `unhide`:

```json
        "unhide": "Mostrar de nuevo",
        "republish": "Volver a publicar",
        "delete": "Eliminar",
```

- [ ] **Step 4: Cambiar los botones de `/account`**

En `src/app/account/page.tsx`, sustituye el bloque de las líneas 97-106:

```tsx
                  {l.state !== 'hidden' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'hidden'); }}>
                      <Button variant="secondary" type="submit">{t('actions.hide')}</Button>
                    </form>
                  )}
                  {l.state === 'hidden' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'active'); }}>
                      <Button variant="secondary" type="submit">{t('actions.unhide')}</Button>
                    </form>
                  )}
```

por:

```tsx
                  {/* Una vendida ya está fuera del tablón, así que «Ocultar» no
                      cambiaría nada visible: en su lugar ofrecemos la vuelta
                      atrás en un clic. */}
                  {l.state === 'active' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'hidden'); }}>
                      <Button variant="secondary" type="submit">{t('actions.hide')}</Button>
                    </form>
                  )}
                  {l.state === 'sold' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'active'); }}>
                      <Button variant="secondary" type="submit">{t('actions.republish')}</Button>
                    </form>
                  )}
                  {l.state === 'hidden' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'active'); }}>
                      <Button variant="secondary" type="submit">{t('actions.unhide')}</Button>
                    </form>
                  )}
```

El bloque anterior (líneas 92-96, «Marcar vendido» condicionado a `l.state === 'active' && l.kind === 'product'`) no se toca.

Resultado por estado: `active` → Editar · Marcar vendido (sólo productos) · Ocultar · Eliminar; `sold` → Editar · Volver a publicar · Eliminar; `hidden` → Editar · Mostrar de nuevo · Eliminar.

- [ ] **Step 5: Comprobar tipos y lint**

Run: `npx tsc --noEmit && npm run lint`

Expected: sin errores. `/account` es un server component sin tests de componente en este repo (no hay ninguno), así que el typecheck y la comprobación manual del Step 6 son la verificación real del cambio de UI.

- [ ] **Step 6: Comprobación manual en la app**

Levanta el entorno local (pasos 3-6 del `README.md`; si ya lo tenías montado, basta el primero y el último):

```bash
docker compose up -d db          # Postgres en el puerto 5433 del host
npx prisma migrate deploy
BOOTSTRAP_ADMIN_EMAIL=admin@local.dev BOOTSTRAP_ADMIN_PASSWORD=changeme12 npm run prisma:seed
npm run dev                      # http://localhost:3000
```

Entra como `admin@local.dev` / `changeme12`, publica un producto si no tienes ninguno activo, y verifica en este orden:

1. El producto se ve en `/` y en `/products`.
2. En `/account`, pestaña «Activas», pulsa «Marcar vendido».
3. La publicación desaparece de `/` y de `/products` (recarga si hace falta).
4. Aparece en `/account?tab=sold`, y ahí los botones son exactamente **Editar · Volver a publicar · Eliminar** — sin «Ocultar».
5. Abre `/listing/{id}` de esa publicación: sigue cargando y muestra el badge «Vendido».
6. Pulsa «Volver a publicar»: vuelve a la pestaña «Activas» y reaparece en `/`.
7. Comprueba que una publicación oculta sigue mostrando «Mostrar de nuevo» y que funciona.

- [ ] **Step 7: Ejecutar toda la suite**

Run: `npm test -- --run`

Expected: PASS, unit e integración.

- [ ] **Step 8: Commit**

```bash
git add src/app/account/page.tsx src/messages/es.json tests/integration/listing-crud.test.ts
git commit -m "feat(account): let owners republish a sold listing

Ahora que marcar vendido retira la publicación del tablón, un clic
accidental tiene que poder deshacerse sin rodeos: la pestaña «Vendidas»
gana «Volver a publicar» y pierde «Ocultar», que ya no cambiaba nada
perceptible."
```

---

## Verificación final

- [ ] `npm test -- --run` en verde.
- [ ] `npx tsc --noEmit && npm run lint` sin errores.
- [ ] `npx playwright test` en verde — el spec no añade cobertura E2E, pero `listing-flow.spec.ts` publica un anuncio y lo busca en el home, así que confirma que el camino feliz no se rompió. Necesita la app levantada; mira `playwright.config.ts`.
- [ ] Los siete pasos de la comprobación manual (Task 2, Step 6) hechos de verdad, no asumidos.

## Fuera de alcance

No lo implementes aunque te tiente:

- Filtro «Mostrar vendidos» en `FilterBar`.
- Devolver 404 en la ficha de una publicación vendida.
- Confirmación al pulsar «Marcar vendido».
- Quitar el badge `sold` de `ListingCard.tsx`.
- Archivado o caducidad automática de las vendidas.
- Cualquier cambio en `/admin/listings`.
