# Business Desk (Quotify) — Claude Context

@AGENTS.md

The import above is the canonical contract list (routing, sheet columns, statuses, guardrails). This file adds how to work in the repo. Service-specific conventions live in `blackbox-api/apps/quotify/CLAUDE.md` and `my-app/CLAUDE.md`, which load when you work in those folders. Architecture and known drift are in `docs/`.

## Mental model (read first)

- **Google Sheets is the database.** Every tab is a table, row 1 is the header, data starts at row 2. There are no transactions, no indexes, and no foreign keys. Every read lists the whole tab and filters in Go. Row numbers are positional: deleting a row shifts later rows, so always re-read before writing by `Row`.
- **Owner scoping is the security boundary.** Every handler derives `owner := user.ID` from the signed `quotify_session` cookie (`quotationOwner(c)` in `handlers/quotations.go`). The value stored in `owner` / `owner_id` is the **user ID** (e.g. `usr_…`), not the username. Never accept an owner from the request body.
- **The browser does the math.** Totals, GST, previews, and PDFs are computed in React. The backend validates them (positive subtotal/total, at least one priced item) but does not recompute them. Payroll summaries are the exception: they are computed server-side in `handlers/employee_payroll.go`.
- **Quotations and bills share one Go struct** (`sheets.Quotation`; `sheets.Bill` is built from the same shape) and one binder (`bindDocument`). On the frontend, one workspace serves both, switched by `documentType`.
- **Append-only schema evolution.** New fields go in new columns appended on the right, and legacy short rows must still parse. Never reorder or insert columns.

## Commands (Windows / Git Bash)

```bash
# backend (from ../blackbox-api, a separate repository)
go test ./...
go vet ./...
go run ./cmd/server            # needs .env with APPS=quotify; serves :8080/quotify

# frontend (from my-app/) — node_modules is not committed; run npm install first
npm install
npm test -- --watchAll=false --runInBand
npm run build                  # in CI (e.g. Vercel), CRA fails on ESLint warnings: keep it warning-free
npm start                      # :3000, calls http://localhost:8080/quotify
```

Local login needs a real spreadsheet plus service account in `blackbox-api/.env`. Without them, `/api/v1/auth/health` returns `degraded` and login returns 503. Logo upload cannot be tested under `npm start` because it needs the Vercel function.

## Working agreements

1. **Find the code before trusting the docs.** The READMEs are long and partly drifted; see `docs/KNOWN-ISSUES.md`.
2. **Do full-stack changes in this order:** schema → sheets repo → handler → route → frontend service → component → tests → docs. The `add-feature` skill walks through it.
3. **Treat any sheet column change as a migration.** Use the `sheets-schema-change` skill. The user must add header cells in the live spreadsheet by hand; say so explicitly in your summary.
4. **Before calling work done,** run the `verify-changes` skill. If a check was skipped, say so. Earlier PDF and website-field work was explicitly shipped unverified (see AGENTS.md), so do not describe it as tested.
5. **Keep docs in step:** use the `sync-docs` skill. The root README owns the API table and sheet schemas, and AGENTS.md owns contracts and routing. Update both when they change.
6. **Deploy order:** backend (Render) ships before any frontend (Vercel) change that depends on it. Note this whenever a change spans both services.
7. **Commits:** only when asked. Branch first if on `main`.

## Skills in this repo

| Skill | Use when |
| --- | --- |
| `add-feature` | Adding or changing an endpoint or feature across Go and React |
| `sheets-schema-change` | Adding a tab or column, or changing what a column means |
| `verify-changes` | Before reporting work as done |
| `sync-docs` | After any change to an API, schema, config, or workflow |
