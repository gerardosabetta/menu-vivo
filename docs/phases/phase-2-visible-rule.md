# Phase 2 — Make the rule visible

**Budget:** 20 min (minute 40 → 60) · **PRD:** §7 Phase 2 · **Needs:** Phase 1 ✅

**Done when:** `update price_policy set up_star = 30;` in the SQL Editor visibly reshapes the cone on `/screen` and changes prices on every phone.

## Tasks

### Database — `supabase/migrations/0002_policy_trigger.sql` (≈3 min)
- [ ] Trigger function `public.on_policy_change()` (`security definer set search_path = ''`): `perform public.reprice_all();` then `perform public.broadcast_menu();` (broadcast even if no price changed — the cone shape changed)
- [ ] `create trigger price_policy_reprice after update on public.price_policy for each row execute function public.on_policy_change();`
- [ ] The `snapshot` payload already carries `policy` ([realtime-contract.md](../spec/realtime-contract.md)), so the UI needs no second subscription.

### Frontend — `/screen` (≈15 min)
- [ ] `src/components/BandBar.tsx` — per dish, fixed axis −45 % … +25 %:
  - red segment `band_low … 0`, blue segment `0 … band_high`
  - dashed tick at `raw`, filled dot at `adj`
  - axis helper: `x = (v + 45) / 70 * width`
- [ ] `src/components/Cone.tsx` — SVG, viewBox e.g. `0 0 600 300`:
  - x = popularity 0 → 1, labels "no se vende" … "estrella"
  - y = adjustment %, same −45 … +25 scale, zero line
  - shaded polygon: upper edge `+max_up(p)`, lower edge `-max_down(p)`, both linear in p → a 4-point polygon from `policy`:
    `(0, up_cold) (1, up_star) (1, -down_star) (0, -down_cold)`
  - one dot per dish at (`popularity`, `adj`), labeled
  - `transition` on dot positions and polygon `points` so a policy change animates
- [ ] `src/components/DishDetail.tsx` — on dot/row click:
  - reasons as chips (red = `down`, blue = `up`)
  - math line: `Puesto N → popularidad P → rango a%…b% → presión s → sin tope r% → final adj%`
  - `s` is not stored: derive it in the UI as `s = adj < 0 ? adj / -band_low : adj / band_high` (0 when `adj = 0`)

### Ship (≈2 min)
- [ ] Push, deploy, run the Verify below on the live URL

## Verify
```sql
update price_policy set up_star = 30;   -- cone's top-right corner rises; milanesa price goes up
update price_policy set up_star = 20;   -- back to default
update price_policy set down_cold = 60; -- tarta discount deepens
update price_policy set down_cold = 40;
```
Each statement → `/screen` cone redraws and a phone on `/` shows new prices within ~1 s, no reload.

## Cut first if over budget
1. Animated transitions on the cone
2. DishDetail math line → reasons chips only
3. BandBar → cone only (the cone is the demo)
4. Never cut: the policy trigger + live cone redraw.

## Then
Tick Phase 2 in [STATUS.md](../STATUS.md). Phase 3 only if it is before minute 65.
