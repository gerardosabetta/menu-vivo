# Phase 1 — Ordering + live updates

**Budget:** 25 min (minute 15 → 40) · **PRD:** §7 Phase 1 · **Needs:** Phase 0 ✅

**Done when:**
1. Ordering on one phone reorders the ranking and changes prices on `/screen` within ~1 s.
2. Two simultaneous orders on the last unit → exactly one success.

## Tasks

### Database — `supabase/migrations/0001_ordering.sql` (≈10 min)
- [ ] `public.place_order(p_dish_id text) returns jsonb`, `security definer set search_path = ''`, one transaction:
  1. `select … from public.ingredients i join public.dish_ingredients di … where di.dish_id = p_dish_id order by i.id for update of i` — `order by` keeps lock order stable, so concurrent orders cannot deadlock
  2. Unknown dish → `raise exception 'unknown_dish'`
  3. Any `stock < qty` → `raise exception 'out_of_stock: %', ingredient_name`
  4. `insert into public.orders (dish_id)`
  5. `update public.ingredients set stock = stock - qty` for the recipe
  6. `update public.dishes set sales_today = sales_today + 1`
  7. `perform public.reprice_all();`
  8. Return `{"ok": true, "dish_id": …, "price": …}`
- [ ] `grant execute on function public.place_order(text) to anon, authenticated;` (the only grant — see [security.md](../spec/security.md))
- [ ] Broadcast: create `public.broadcast_menu()` per [realtime-contract.md](../spec/realtime-contract.md); call it at the end of `reprice_all()` **only when** the changed-price count > 0. One message per call, never per dish.
  - Ranking can change without a price change (sales go up, price stays). Decision: `place_order` also calls `broadcast_menu()` if `reprice_all()` returned 0, so the ranking still moves. See [decisions.md](../decisions.md) D4.

### Frontend (≈13 min)
- [ ] Router: `/` and `/screen` (`react-router-dom`, or a 5-line `location.pathname` switch — prefer the switch)
- [ ] `src/lib/useMenu.ts` — initial `select` of dishes + policy, then subscribe to channel `menu`, event `snapshot`; replace state with the payload. Re-fetch on reconnect.
- [ ] `/` phone:
  - [ ] One card per dish, "Pedir" button ≥ 48 px tall, full width
  - [ ] Button → `supabase.rpc('place_order', { p_dish_id })`; disable while pending; show error text on `out_of_stock`
  - [ ] "Oferta del día": dish with the most negative `adj`, only if `adj <= -3`
  - [ ] Top 3 badges by `sales_today`
- [ ] `/screen` projector:
  - [ ] Ranking rows with FLIP animation (measure `getBoundingClientRect` before/after, CSS `transform` transition) — no animation library
  - [ ] Price, % change vs base (`adj`), flash the cell when price changes
  - [ ] QR code to the live `/` URL — `qrcode` npm package rendered to a data URL, or a static PNG generated once and committed

### Ship (≈2 min)
- [ ] Push, deploy, test with two phones

## Verify

**Live update:** open `/screen` on a laptop, `/` on a phone, order the tarta 6 times → the tarta climbs the ranking within ~1 s per order.

**Race on the last unit:**
```sql
-- Make provoleta orderable exactly once (needs 0.2 kg provolone)
update ingredients set stock = 0.2 where id = 'provolone';
```
```bash
URL=...; KEY=...  # anon key
for i in 1 2; do
  curl -s "$URL/rest/v1/rpc/place_order" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
    -H "Content-Type: application/json" -d '{"p_dish_id":"provoleta"}' & done; wait
```
Expect one `{"ok":true,...}` and one `out_of_stock` error. Then restore: `update ingredients set stock = 2 where id = 'provolone';`

**RLS still holds:** `curl -X PATCH "$URL/rest/v1/dishes?id=eq.tarta" -d '{"price":1}' …` → no rows changed.

## Cut first if over budget
1. FLIP animation → instant reorder
2. QR code → print the URL in big text
3. Price-change flash
4. Never cut: the race-safe `place_order`, the single broadcast.

## Then
Tick Phase 1 in [STATUS.md](../STATUS.md). Next: [Phase 2](phase-2-visible-rule.md).
