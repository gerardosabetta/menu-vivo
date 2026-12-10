# Submission checklist

**Start at minute 85 at the latest.** Submission must be in before minute 90.

## Must (all five)
- [ ] Live Vercel URL opens on a phone over mobile data (not just office Wi-Fi)
- [ ] Repo is **public**: open it in a private/incognito window
- [ ] Latest commit is pushed and is what Vercel deployed (compare commit SHA on the Vercel deployment)
- [ ] No secrets in the repo: `git grep -nE 'service_role|sb_secret_|eyJ[a-zA-Z0-9_-]{20,}'` → only the anon key in docs, if anything
- [ ] Submit the form: live URL + repo URL

## Nice (only if time)
- [ ] README: live URL, one-line pitch, a screenshot of `/screen`
- [ ] [STATUS.md](../STATUS.md) shows which phases shipped
- [ ] Demo reset done ([demo-script.md](../demo-script.md#reset-before-the-demo))

## If something is broken at minute 85
Do not fix forward. Revert to the last ✅ phase and submit that:
```bash
git log --oneline          # find the last phase commit
git revert --no-edit <bad-sha>..HEAD
git push
```
A database migration cannot be reverted by git. If the DB is the broken part, write a small migration that restores the previous function body.
