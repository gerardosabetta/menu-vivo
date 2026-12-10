# Phase 4 — Forecast + history (stretch)

**Budget:** whatever is left before minute 85 · **PRD:** §7 Phase 4 · **Needs:** Phases 0–3 ✅

**Done when:** `/screen` shows three KPIs (revenue Δ%, units Δ, kg saved) and a cumulative revenue curve, base (dashed) vs adjusted (solid), computed by `forecast_day()` in Postgres.

## Tasks

### Database — `supabase/migrations/0004_forecast.sql`
- [ ] `public.forecast_day() returns jsonb`, `stable security definer set search_path = ''`
  - hours: `generate_series(12, 23)` (12 hourly buckets, 12:00–24:00)
  - hourly weight with a lunch/dinner double peak, normalized to sum 1. Proposed:
    `w(h) = exp(-((h-13.5)^2)/2) + 1.3*exp(-((h-21)^2)/2)` then divide by `sum(w)`
  - `base_units(dish, h) = sales_today * w(h)` (today's sales as the day's demand shape)
  - elasticity `e = -2.4 + 1.9 * popularity`
  - `adj_units = base_units * greatest(0, 1 + e * adj/100)`
  - stock cap hour by hour: walk hours in order with a recursive CTE or plpgsql loop, consuming ingredient stock; a dish sells `min(demand, what remaining stock allows)`
  - waste: kg of ingredients with `expires_on - today <= 2` left over at 24:00, base vs adjusted → `kg_saved = waste_base - waste_adj`
  - return:
    ```json
    { "revenue_base": 0, "revenue_adj": 0, "units_base": 0, "units_adj": 0,
      "waste_kg_base": 0, "waste_kg_adj": 0,
      "curve": [{ "h": 12, "cum_base": 0, "cum_adj": 0 }] }
    ```
- [ ] `grant execute on function public.forecast_day() to anon, authenticated;` — read-only, so this is an accepted exception to "only `place_order`" (log it in [decisions.md](../decisions.md))
  - Alternative that keeps the rule: compute it inside `broadcast_menu()` and add `forecast` to the snapshot. Prefer this if time allows.

### Frontend — `/screen`
- [ ] Three KPI tiles: `Ingresos +x%`, `Unidades +n`, `Desperdicio −k kg`
- [ ] SVG line chart, x = hour 12–24, y = cumulative ARS; base dashed, adjusted solid
- [ ] Refresh on every `snapshot` event

### Optional — candlesticks
- [ ] View `price_candles`: `date_bin('15 minutes', at, '2000-01-01')` buckets from `price_history`, open/high/low/close per dish
- [ ] TradingView `lightweight-charts` on a dish detail panel, allowed band shaded behind

## Verify
- `select public.forecast_day();` returns sensible numbers: `revenue_adj` within ±20 % of `revenue_base`, `waste_kg_adj <= waste_kg_base`.
- Order the tarta a few times → KPIs update.

## Cut first
Everything here is optional. Candlesticks first, then the curve, keep the KPIs.

## Then
Tick Phase 4 in [STATUS.md](../STATUS.md). Go to [submission](../runbook/submission.md).
