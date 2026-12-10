# PRD — Menú Vivo (Supabase Builder Day, Rosario)

## 1. One-liner
A restaurant menu whose prices adjust themselves from stock, expiry dates and popularity. **All business logic lives in Postgres**: no app server. The frontend only reads data and calls one RPC.

## 2. Hard constraints (event rules)
- New **public** GitHub repo created after building starts. Push after every phase.
- Deployed live URL (Vercel) + public repo submitted before minute 90.
- The project must be real behind the scenes: real Supabase project, real data, no mocked backend.
- **Ship order matters:** finish each phase fully (deployed + pushed) before starting the next. If time runs out, the last finished phase is the product.

## 3. Stack
- Supabase: Postgres, RPC (security definer functions), Realtime Broadcast from the database, pg_cron, Supabase Queues (pgmq, Phase 3 only), anonymous sign-ins optional.
- Frontend: Vite + React + TypeScript + `@supabase/supabase-js`, deployed on Vercel. Plain CSS. No other backend.
- Env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` only. Never ship the service role key.

## 4. Pricing rule (the core; implement exactly)
Inputs per dish: `base_price`, `sales_today`, and its ingredients (`qty` per dish). Per ingredient: `stock`, `expires_on` (date).
Policy (single row in `price_policy`): `down_cold=40`, `down_star=5`, `up_cold=3`, `up_star=20` (percent).

1. **Popularity** `p` ∈ [0,1] = `percent_rank() over (order by sales_today)` across all active dishes (top seller → 1).
2. **Allowed band** (the "cone"):
   - `max_down(p) = down_cold + (down_star - down_cold) * p`
   - `max_up(p)   = up_cold   + (up_star   - up_cold)   * p`
3. **Per ingredient**:
   - `days = expires_on - current_date`
   - `daily_use = Σ over dishes using it of greatest(sales_today,1) * qty`
   - `cover = stock / daily_use` (days of stock; 99 if daily_use = 0)
   - `e = clamp((4 - days) / 4, 0, 1)`  (about to expire)
   - `w = (cover > days and days <= 7) ? clamp((cover - days) / cover, 0, 1) : 0`  (will be wasted)
   - `down_i = clamp(0.5*e + 0.7*w, 0, 1)`
   - `sc = clamp((1.5 - cover) / 1.5, 0, 1)`  (scarcity)
4. **Per dish**:
   - `down = max(down_i)` over its ingredients
   - `hot = 0.5 * clamp((p - 0.7) / 0.3, 0, 1)`
   - `up = clamp(max(0.8*sc) + hot, 0, 1)`
   - `s = clamp(up - down, -1, 1)`  (pressure)
   - `adj = s < 0 ? s * max_down(p) : s * max_up(p)`  (percent)
   - `raw = s < 0 ? s * down_cold : s * up_star`  (what stock alone would ask; for display)
   - `price = round(base_price * (1 + adj/100) / 50) * 50`
5. **Reasons** (stored as jsonb array, shown as chips): e.g. `{"kind":"down","text":"Pollo vence mañana"}`, `{"kind":"down","text":"Sobra ricota: alcanza 3.1 días, vence en 2"}`, `{"kind":"up","text":"Queda poco pan: 0.8 días"}`, `{"kind":"up","text":"Top 2 en ventas"}`.

Key property for the demo: **popular dishes move little (small discount, bigger increase allowed); dishes that don't sell can be discounted hard but barely raised.**

## 5. Data model
```sql
create table ingredients (
  id text primary key, name text not null, unit text not null check (unit in ('kg','u')),
  stock numeric not null check (stock >= 0), expires_on date not null);
create table dishes (
  id text primary key, name text not null, base_price int not null,
  sales_today int not null default 0, price int not null, adj numeric not null default 0,
  raw numeric not null default 0, popularity numeric not null default 0,
  band_low numeric not null default 0, band_high numeric not null default 0,
  reasons jsonb not null default '[]', updated_at timestamptz default now());
create table dish_ingredients (
  dish_id text references dishes on delete cascade, ingredient_id text references ingredients,
  qty numeric not null, primary key (dish_id, ingredient_id));
create table orders (  -- append-only event log
  id bigint generated always as identity primary key, dish_id text references dishes,
  created_at timestamptz default now());
create table price_policy (
  id int primary key default 1 check (id = 1),
  down_cold numeric default 40, down_star numeric default 5,
  up_cold numeric default 3, up_star numeric default 20);
create table price_history (
  id bigint generated always as identity primary key, dish_id text references dishes,
  price int not null, adj numeric not null, at timestamptz default now());
create index on orders (dish_id, created_at);
create index on price_history (dish_id, at);
```
Seed (Argentine menu, ARS): Milanesa napolitana 14500, Empanadas de carne ×3 6900, Bife de chorizo 21900, Choripán 6200, Ravioles de ricota 11800, Provoleta 8900, Tarta de verduras 9400, Ensalada César 10200, Lomito completo 16800, Flan casero 5200. Ingredients: pollo, carne picada, bife, ricota, muzzarella, provolone, chorizo, verdura de hoja, huevos, pan, with mixed expiries (some expiring today/tomorrow) and some tables seeded with `sales_today` so the ranking isn't flat (e.g. milanesa 34, empanadas 28, choripán 22, bife 19, lomito 14, provoleta 12, ravioles 9, flan 7, César 6, tarta 4).

## 6. Security (RLS)
- Enable RLS on every table.
- `anon`/`authenticated`: `select` on `dishes`, `ingredients`, `dish_ingredients`, `price_policy`, `price_history`. **No** insert/update/delete policies on any table.
- All writes go through security definer functions with `set search_path = ''`, with `execute` granted only on `place_order`.
- `price_policy` is changed only from the SQL Editor (that's the live demo).

## 7. Phases

### Phase 0 — Deployed skeleton (target: 15 min)
- Supabase migration with schema + seed + RLS.
- `reprice_all()` SQL function implementing §4 exactly; writes `price, adj, raw, popularity, band_low, band_high, reasons` and inserts into `price_history` only when `price` changed. Run once after seed.
- Vite app: one page listing dishes ranked by `sales_today` with base price struck through and adjusted price.
- Deploy to Vercel, push repo.

**Done when:** live URL shows the ranked menu with adjusted prices from the database.

### Phase 1 — Ordering + live updates (target: 25 min)
- `place_order(p_dish_id text)` RPC, security definer: lock the dish's ingredient rows (`select … for update`), fail if any `stock < qty`, insert into `orders`, decrement stock, increment `sales_today`, then call `reprice_all()`. Single transaction.
- Realtime: after `reprice_all()` changes any price, send **one** broadcast with the full menu snapshot to topic `menu` (`realtime.send` or a trigger with `realtime.broadcast_changes`). Never one message per dish.
- Two routes:
  - `/` (phone): menu with "Pedir" buttons calling the RPC. Big tap targets. Shows "Oferta del día" (most negative adj ≤ -3%) and Top 3 badges.
  - `/screen` (projector): animated ranking (rows slide when order changes), price, % change, QR code to `/`.

**Done when:** ordering on one phone reorders the ranking and changes prices on the screen within ~1 s, and two simultaneous orders on the last unit result in exactly one success.

### Phase 2 — Make the rule visible (target: 20 min)
- On `/screen`: per-dish band bar (red = allowed discount range, blue = allowed increase range, dashed tick = `raw`, dot = `adj`) on a fixed −45% … +25% axis.
- The "cone" chart (SVG): x = popularity 0→1 ("no sale" → "estrella"), y = adjustment %. Shaded area between `-max_down(p)` and `+max_up(p)`; every dish as a dot at (`popularity`, `adj`). Clicking a dish shows its reasons chips and the math line: "Puesto N → popularidad P → rango a%…b% → presión s → sin tope r% → final adj%".
- Subscribe to `price_policy` changes too, so `update price_policy set up_star = 30;` in the SQL Editor redraws the cone and reprices everything live (trigger on `price_policy` calls `reprice_all()`).

**Done when:** changing the policy row in the SQL Editor visibly reshapes the cone and changes every phone's prices.

### Phase 3 — Time + async (target: 15 min, only if Phases 0–2 are live)
- pg_cron every minute: `select reprice_all();` (expiry advances on its own).
- Move repricing off the order path: `place_order` enqueues a message in a pgmq queue instead of calling `reprice_all()`; a pg_cron job every few seconds drains the queue and reprices once per batch (debounce → one broadcast per batch).

**Done when:** a burst of 20 orders produces one or two broadcasts, not twenty, and prices still update within a few seconds.

### Phase 4 — Forecast + history (stretch)
- `forecast_day()` SQL function: hourly demand 12–24 h from `sales_today` with a lunch/dinner double peak (`generate_series` over hours); elasticity per dish `e = -2.4 + 1.9 * popularity`; units at adjusted price = `base_units * greatest(0, 1 + e * adj/100)`; capped by ingredient stock hour by hour. Return base vs adjusted revenue, units, and kg of ingredients expiring ≤ 2 days left over (waste).
- `/screen`: three KPIs (revenue Δ%, units Δ, kg saved) and cumulative revenue curve, base (dashed) vs adjusted (solid).
- Optional: per-dish candlestick chart (15-min buckets from `price_history` via `date_bin`) with the allowed band shaded behind it (TradingView lightweight-charts).

## 8. Non-goals
No auth flows beyond optional anonymous sign-in, no admin UI, no payments, no LLM calls, no external APIs, no Edge Functions unless Phase 4 needs one.

## 9. Demo script (90 seconds)
1. Point at the screen: ranking + cone. "Popular dishes barely move; dishes that don't sell get cut hard."
2. Audience scans the QR and orders; the ranking reshuffles live.
3. Tarta de verduras (verdura expires tomorrow, low sales) shows as Oferta del día with a big discount.
4. Open the SQL Editor: `update price_policy set up_star = 30;` → every phone reprices instantly.
5. Closing line: "There is no backend. Turn off the frontend and at 11 pm the cron still discounts the tarta."
