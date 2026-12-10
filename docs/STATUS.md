# Status

Update this file at the end of every phase. If time runs out, the last row marked ✅ is the product.

- **Clock start (minute 0):** `18:27`
- **Hard deadline (minute 90):** `19:57` — submit URL + repo by minute 85 at the latest.
- **Live URL:** https://menu-vivo-kappa.vercel.app
- **Repo:** https://github.com/gerardosabetta/menu-vivo
- **Supabase project ref:** `upioilaibrfmewixdmcz` (sa-east-1)

## Phases

| # | Phase | Target | Budget ends at | Status | Done at | Pushed | Deployed |
|---|---|---|---|---|---|---|---|
| 0 | [Deployed skeleton](phases/phase-0-skeleton.md) | 15 min | min 15 | ✅ | 18:37 | ✅ | ✅ |
| 1 | [Ordering + live updates](phases/phase-1-ordering-realtime.md) | 25 min | min 40 | ✅ | 18:40 | ✅ | ✅ |
| 2 | [Make the rule visible](phases/phase-2-visible-rule.md) | 20 min | min 60 | ✅ | 18:42 | ✅ | ✅ |
| 3 | [Cron + queue debounce](phases/phase-3-cron-queue.md) | 15 min | min 75 | ✅ | 18:45 | ✅ | ✅ |
| 4 | [Forecast + history](phases/phase-4-forecast.md) | stretch | min 85 | ⬜ | | ⬜ | ⬜ |
| — | [Submit](runbook/submission.md) | 5 min | min 90 | ⬜ | | | |

Legend: ⬜ not started · 🟡 in progress · ✅ done (deployed + pushed) · ⏭️ skipped

## Cut rules
- Phase over budget by more than 5 min → cut scope inside the phase (each phase file lists what to cut first), do not start the next phase late.
- At minute 75, whatever is ✅ is what gets demoed. Only start Phase 3 or 4 if Phase 2 is ✅ by then.
- Minute 85: stop coding. Submit.

## Log
Short notes as you go: blockers, cuts, surprises.

- Phase 0: Vercel CLI tokens only work after 2FA is enabled on the account. Migrations are timestamp-named (`supabase/migrations/20261210000000_init.sql`) and applied with `npx supabase db push --remote`. `reprice_all()` matches the oracle exactly on all 10 dishes. Anon cannot write tables or call `reprice_all` (checked with curl).
- Phase 1: race on last provolone → 1 ok, 1 `out_of_stock`, stock 0. Broadcast latency 160–510 ms (`node --env-file=.env.local scripts/realtime-check.mjs tarta 3`). First broadcast after the first connection of the day was missed once (known Realtime partition behavior). Added a global advisory lock (decisions D12).
- Phase 2: `update price_policy set up_star = 30` → one snapshot, milanesa 15850 → 16550 (+14.1%); back to 20 → 15850.
- Simulator (user request): `scripts/simulate.mjs`, ~5 orders/s via `place_order`, every 2 s `restock_all()` (service role only, migration `…0500_restock_all.sql`) tops each ingredient up to its seed days of cover. First version restocked only after `out_of_stock`, which made every ingredient scarce within a minute and killed all discounts. Secret key lives in `.env.sim.local` (gitignored). CLI needs `projects api-keys --reveal` to get the real secret key.
- Phase 3: burst of 20 orders → 2 snapshots; queue drained to 0; cron `reprice-tick` (1 min) and `reprice-drain` (2 s) succeeding.
- Login (18:56): guest via anonymous sign-in can order; email+password accounts open `/admin`. Checked with `scripts/auth-check.mjs`: signed-out denied on both RPCs; guest orders ok, `admin_snapshot` → `staff_only`, private `admin` channel → Unauthorized; staff gets all of it. Simulator now signs in as a guest.
