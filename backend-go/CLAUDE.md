# backend-go — Claude Context

Go 1.22 + Gin. Module name `backend-go`; imports look like `backend-go/internal/sheets`. There is no database driver: `internal/sheets` talks to the Google Sheets REST API directly with a hand-rolled service-account JWT (`credentials.go`) over `transport.go`.

## Layout

```
cmd/server/main.go        loads .env (env vars win), normalizes service-account path, runs router
internal/config/          every os.Getenv lives here; read at call time
internal/routes/routes.go the single route table (all under /api/v1, admin group uses RequireAdmin)
internal/middleware/      CORS, APILogger, AuthMiddleware (non-blocking; sets c "username"/"user_id"), PostHog
internal/handlers/        HTTP layer: auth, validation, ownership, status rules
internal/sheets/          repositories: row <-> struct mapping and Sheets I/O
```

Middleware order matters: `CORS → APILogger → AuthMiddleware → PostHog`. `AuthMiddleware` never rejects a request; each handler checks auth itself.

## Handler pattern (copy this)

```go
func GetThing(c *gin.Context) {
    owner, ok := quotationOwner(c)          // user.ID from the signed cookie; despite the name, used by every owner-scoped handler
    if !ok { unauthorized(c); return }
    thing, err := sheets.GetThing(c.Request.Context(), owner, c.Param("id"))
    if err != nil { unavailable(c, "Unable to load thing."); return }   // Sheets failure → 503
    if thing.ID == "" { notFound(c, "Thing not found."); return }       // "not found" = zero value, not an error
    c.JSON(http.StatusOK, thing)
}
```

- Error bodies are always `{"error": "Human sentence."}` via `response.go` helpers (`badRequest`, `unauthorized`, `notFound`, `conflict`, `unavailable`, `internalError`). The frontend shows `data.error` verbatim, so write the message for end users.
- Sheets/IO failures return **503 `unavailable`**, not 500.
- Repos return a zero-value struct plus a `nil` error when nothing matches. Check `ID == ""`.
- Updates follow **load existing → bind request → copy server-owned fields from existing → write**. Look at `UpdateQuotation` for which fields are server-owned (status, share/view metadata, payments).
- Omitted versus empty: optional fields that must be clearable are bound as `*string` and flagged with `c.Set("xProvided", …)`. See `bindDocument` for `clientId` and `dueDate`.
- `Delete*` handlers look the row up through the owner-scoped getter first, then delete by `Row`.
- IDs: `newID(prefix)` in `ids.go` (`Q-`, `B-`, `usr_` + 16 hex). Payroll and attendance use `sheets.New*ID(prefix)` (prefix + UnixNano).
- Times: document `created_at`/`updated_at` are UTC RFC3339. Payroll and attendance use `payrollNow()`/`payrollStamp()` (Asia/Kolkata RFC3339). ShareLinks use `ISTTimestamp` (`DD-MM-YYYY HH:MM:SS`). Don't mix them within one tab.
- Audit trails (payroll and attendance activity) are best-effort: errors are ignored (`_ =`). Keep them append-only.

## Repository pattern

Two styles coexist:

1. **Schema registry (preferred for new code):** declare a `Table` in `schema.go` with its column list, then use `readTable` / `appendTable` / `updateTableRow` / `deleteTableRow`, `t.cells(row, trim).get("col")`, and `buildRow(t, func(col string) string {...})`. Ranges come from the column count, and `SHEET_TAB_*` overrides work. Used by Users, Employee*, ShareLinks, and BusinessProfiles.
2. **Legacy positional (Quotations, Bills, Clients):** hard-coded ranges (`"Quotations!A2:Z"`, `"Bills!A2:Y"`, `"Clients!A2:J"`) and index-based `fromRow`/`toRow`. Their `SHEET_TAB_*` overrides have **no effect**. When you add a column here, update the struct, `fromRow` (use the tolerant `get(i)`), `toRow`, **every** hard-coded range string, and the column list in `schema.go`, which only serves as documentation for these tabs.

The `Row int \`json:"-"\`` field carries the 1-based sheet row for updates and deletes.

## Domain rules enforced here (not in the UI)

- Document validation: `validateDocument` in `handlers/quotations.go` requires client, project, and site location, subtotal > 0, total > 0, and at least one item with a description and positive quantity and rate.
- Statuses: quotation `draft|sent|viewed|accepted|declined|cancelled`; bill `draft|issued|cancelled`; payment `unpaid|partially_paid|paid|overdue`. `validPaymentStatus` also accepts `cancelled`, but its error message doesn't list it. Sending `payments` re-derives the payment status, and an explicit `paymentStatus` in the same request overrides the derived value.
- Convert to bill is rejected for declined or cancelled quotations and carries payments across.
- Public share: token hashed in ShareLinks, 10-minute expiry, 410 when expired or revoked, quotation auto-marked `viewed`.
- Payroll: finalized month → 409 `conflict` on edits; inactive employee → no new salary month or attendance; an employee with payroll or attendance history → delete rejected (409).
- Attendance is editable only from today-9 to today (Asia/Kolkata) and is independent of payroll.

## Tests

`go test ./...`. Tests are pure-function and table-style; none call the live Sheets API. Test row mapping with literal `[]string` rows (`sheets/quotations_test.go`) and handler logic through the extracted helpers (`document_metadata_test.go`, `employee_payroll_test.go`). Gin handler tests use `httptest` + `gin.CreateTestContext` (see `auth_test.go`). When you add logic, extract it into a pure function and test that.

## Gotchas

- `render.yaml` sets `GOOGLE_SHEET_RANGE`, but no code reads it.
- Checkout uses CRLF on disk (`core.autocrlf=true`), so `gofmt -l .` flags everything. Run `gofmt -w` only on files you touched.
- CORS falls back to a hard-coded allowlist when `CORS_ALLOWED_ORIGINS` is empty (`middleware/cors.go`).
- `AUTH_SESSION_SECRET` falls back to a dev constant. Production must set it.
- Every request makes a fresh token exchange and full-tab reads. Avoid N+1 patterns such as calling `GetEmployee` in a loop; read the tab once and index it in a map.
