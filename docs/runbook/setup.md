# Setup runbook (Phase 0, first 3 minutes)

Do these in order. Each step is one action.

## 1. GitHub repo (public)
```bash
gh repo create menu-vivo --public --source . --remote origin --push
```
Rule check: the repo must be **created after building starts** and be **public**.

## 2. Supabase project
1. supabase.com/dashboard → New project → region **São Paulo (sa-east-1)** (closest to Rosario)
2. Save the DB password in a password manager (needed for `supabase db push`)
3. Settings → API: copy **Project URL** and **anon / publishable key**
4. Write the project ref in [STATUS.md](../STATUS.md)

## 3. Apply migrations
Pick one and stick with it all day.

**A. Supabase CLI (preferred, keeps repo = DB):**
```bash
npx supabase init            # once; creates supabase/
npx supabase link --project-ref <ref>
npx supabase db push         # applies supabase/migrations/*.sql in order
```
**B. SQL Editor (fallback if the CLI fights you):** paste each migration file in order and run it. Still commit the file.

## 4. Local env
```bash
cat > .env.local <<'EOF'
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
EOF
```
`.env.local` must be in `.gitignore` (Vite's template already ignores `*.local`).

## 5. Vercel
1. vercel.com → Add New → Project → import the GitHub repo
2. Framework preset: **Vite** (build `npm run build`, output `dist`)
3. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — **nothing else**
4. Deploy. Write the URL in [STATUS.md](../STATUS.md) and the README.

Every push to `main` redeploys. Env var changes need a redeploy (Deployments → ⋯ → Redeploy).

## 6. Extensions (only when the phase needs them)
- Phase 1: Realtime is on by default. Nothing to enable.
- Phase 3: Dashboard → Integrations → enable **Cron** and **Queues**.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Blank page on Vercel, works locally | Env vars missing in Vercel | Add them, redeploy |
| `/screen` 404 on Vercel | No SPA rewrite | Add `vercel.json` rewrite (Phase 0 file) |
| `select` returns `[]` from the app | RLS on, no `select` policy | Run the policy block in [security.md](../spec/security.md) |
| Broadcasts never arrive | `private` mismatch | `realtime.send(..., private => false)` and a plain `supabase.channel('menu')` |
| `function ... does not exist` inside a function | `search_path = ''` | Prefix with `public.` / `realtime.` / `pgmq.` |
