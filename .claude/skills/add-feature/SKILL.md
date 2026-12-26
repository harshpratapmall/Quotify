---
name: add-feature
description: Add or change a Business Desk feature or API endpoint end to end, across the Go/Gin backend (sheets repo, handler, route) and the React frontend (service, component, tests, docs). Use for any new endpoint, new field on quotations/bills/clients/employees/payroll, new screen or pop-up, or behaviour change that touches both services.
---

# Add a full-stack feature

Work in this order. Skip a layer only if the feature doesn't touch it, and say which layers you skipped.

## 0. Locate and confirm

- Read the AGENTS.md "Request Routing" entry for the area, then open those files. Check the code, not just the docs (see `docs/KNOWN-ISSUES.md`).
- If the feature needs a new column or tab, do the `sheets-schema-change` skill first.
- Decide where the logic lives. Money and document totals are computed in the browser and validated on the server. Business rules that must not be bypassed (ownership, status transitions, locks, date windows) belong in Go handlers.

## 1. Repository — `blackbox-api/apps/quotify/internal/sheets/<area>.go`

- New tab: use the schema registry (`Table` in `schema.go` + `readTable`/`appendTable`/`updateTableRow`/`deleteTableRow`, `cells().get`, `buildRow`).
- Every list/get function takes `owner` and filters by it. Return a zero-value struct with a nil error when nothing is found.
- Keep the `Row int` field (`json:"-"`) for updates and deletes.

## 2. Handler — `blackbox-api/apps/quotify/internal/handlers/<area>.go`

Follow the pattern in `blackbox-api/apps/quotify/CLAUDE.md`:
`quotationOwner(c)` → 401; bind JSON → `badRequest` with an end-user sentence; repo error → `unavailable` (503); missing → `notFound`; rule conflicts (locks, history) → `conflict` (409).
- On update: load existing first, copy server-owned fields across, and use `*string` + a "provided" flag for fields that can be cleared.
- Put validation and calculation in pure functions so they can be unit-tested.

## 3. Route — `blackbox-api/apps/quotify/internal/routes/routes.go`

- Add the route under `v1`. Admin-only routes go in the `admin` group (`RequireAdmin`).
- Gin wildcards: static segments like `/employees/payroll` must not conflict with `/employees/:id`. Gin 1.10 allows this, but check with a quick `go test ./...` or `go run`.
- New HTTP methods are already allowed by CORS (GET, POST, PUT, PATCH, DELETE).

## 4. Backend tests

Add `*_test.go` beside the code: table tests for pure helpers, and `[]string` row fixtures for mapping, including a **short legacy row**. Run `go test ./apps/quotify/...` from `../blackbox-api`.

## 5. Frontend service — `my-app/src/services/<area>.js`

One small exported function per endpoint, built on `apiRequest` / `requestJson` / `apiList` from `apiClient.js`. Never call `fetch` directly, and never drop `credentials: 'include'`.

## 6. UI — `my-app/src/components/`

- New route: add it to `config/routes.js` `APP_ROUTES`. For a pop-up, render it in `App.js` beside the other overlays and `return null` unless `pathname` matches. Close with `goBack()`.
- Self-contained features keep their own state and fetch through their service. Only touch `App.js` editor state for things that affect the quotation/bill editor.
- Use the primitives (`IconButton`, `ActionButton`, `ModalOverlay`, `ModalHeader`, `WorkspaceControls`, `SaveStatus`). Show `data?.error` from failed responses.
- CSS goes in `App.css` with a mobile `@media` rule. Quotations use the green theme, bills blue.
- Status and payment UI must respect: payment panel only when `partially_paid` and not `cancelled`.

## 7. Frontend tests

Add `<Component>.test.js` that `jest.mock`s the service module, plus `utils/*.test.js` for pure logic. Run `npm test -- --watchAll=false --runInBand` from `my-app/` (run `npm install` first if `node_modules` is missing).

## 8. Finish

- Run the `verify-changes` skill.
- Run the `sync-docs` skill: API table in the root README, contracts and routing in AGENTS.md, service READMEs, and limitations.
- In the summary, state:
  - deploy order (backend before frontend)
  - any spreadsheet headers the user must add by hand
  - anything left unverified
