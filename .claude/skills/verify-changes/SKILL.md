---
name: verify-changes
description: Run Business Desk's checks (go vet/test, Jest, CRA production build) for whatever changed and report results honestly. Use before saying any change is done, before committing, or when the user asks to test, build, or verify.
---

# Verify changes

## 1. Scope

```bash
git status --short
git diff --stat
```

- Changes under `blackbox-api/apps/quotify/` → backend checks.
- Changes under `my-app/` → frontend checks.
- Docs only → no build needed; check docs against code instead (`sync-docs`).

## 2. Backend (from `../blackbox-api`)

```bash
gofmt -w <only the .go files you changed>   # never run gofmt across the whole repo
go vet ./...
go test ./...
```

On this Windows checkout `core.autocrlf=true`: files are LF in git and CRLF on disk, so `gofmt -l .` lists **every** file, which is noise. `gofmt -w` rewrites to LF, and git normalizes that back without producing a diff. Five files are also not gofmt-clean upstream (`handlers/ping.go`, `sheets/business_profiles.go`, `sheets/credentials.go`, `sheets/quotations_test.go`, `sheets/share_links.go`). Leave them alone unless the task is formatting, so diffs stay reviewable.

## 3. Frontend (from `my-app/`)

```bash
[ -d node_modules ] || npm install
npm test -- --watchAll=false --runInBand
CI=true npm run build      # mirrors Vercel: ESLint warnings fail the build
```

On Windows Git Bash, `CI=true npm run build` works as written. In PowerShell, run `$env:CI='true'; npm run build`.

Common build failures:
- Unused imports or variables, and `react-hooks/exhaustive-deps` warnings, become errors under CI.
- `window.confirm` is used intentionally in delete flows. Don't trigger it in browser automation.

## 4. Optional: run it

To check the UI by hand, start `go run ./cmd/server` in `../blackbox-api` (needs its `.env` with a real sheet) and `npm start`. Without credentials, only the login screen and public share error states can be exercised. Logo upload needs Vercel and can't be tested locally.

PDF layout changes need a real download opened and inspected. Say so if you couldn't do it.

## 5. Report

Report each check that ran with pass/fail, and paste the failing output if any failed. List anything skipped and why (e.g. "build not run: npm install failed offline", "PDF not visually inspected"). Never say "verified" or "tested" for a check that didn't run.
