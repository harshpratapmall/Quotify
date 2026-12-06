# Known Issues and Doc Drift

Found during a full code read on 2026-12-06. Each item cites the code. When you fix one, delete it here and correct the related doc. Severity: **bug** (wrong behaviour), **drift** (docs disagree with code), **debt** (works, but is risky to change).

## Bugs and behaviour gaps

| # | Severity | Item | Evidence |
| --- | --- | --- | --- |
| 1 | bug | `SHEET_TAB_QUOTATIONS`, `SHEET_TAB_BILLS`, `SHEET_TAB_CLIENTS` are documented as working but are ignored. These repos hard-code `Quotations!`, `Bills!`, `Clients!` ranges. | `backend-go/internal/sheets/quotations.go:12,46,81,85`, `bills.go:11,17,52,56`, `clients.go:13,30,62,66` |
| 2 | bug | `validPaymentStatus` accepts `cancelled`, but the error message and frontend `paymentStatuses` don't list it. | `backend-go/internal/handlers/bills.go:225` vs `:175`, `quotations.go:181` |
| 3 | debt | Every Sheets call performs a fresh service-account token exchange (no caching), and every get is a full-tab scan. Latency grows with row count and with the number of calls per request. | `backend-go/internal/sheets/transport.go` `doRequest` |
| 4 | debt | Row-number writes can race. Two concurrent edits or deletes on the same tab can hit the wrong row after a delete shifts rows. Only user mutations are serialized (`userMutationMu`). | `sheets/credentials.go:63`, all `Delete*` by `Row` |
| 5 | bug | `Employees.test.js` "opens the attendance register" depends on today's date: its fixture's editable window is 2026-09-22..24 but the register opens on the current month, so it fails outside September 2026. It passes with the clock pinned to 2026-09-24. | `my-app/src/components/Employees.test.js:81` |
| 6 | debt | `render.yaml` sets `GOOGLE_SHEET_RANGE=Users!A:J`, but no code reads it. | `render.yaml`, `grep GOOGLE_SHEET_RANGE` finds no Go hits |
| 7 | debt | `render.yaml` names the service `quotify-t879`, but the live API (and the frontend target since 2026-12-06) is `quotify-i62o.onrender.com`. Check in the Render dashboard whether the live service is Blueprint-managed before renaming it in `render.yaml`. | `render.yaml` |
| 8 | debt | No CI runs tests. The only GitHub workflows are keep-alive pings. | `.github/workflows/` |

## Documentation drift

| # | Doc says | Code says | Where |
| --- | --- | --- | --- |
| D2 | "Share revocation has API support and frontend service helpers" | No frontend revoke helper exists; `services/shares.js` only has `fetchPublicShare`. The API `DELETE …/share` exists. | `README.md` Current Limitations, `my-app/README.md` |
| D3 | "Document templates and library search/filter controls are not implemented" | Library search **is** implemented | `my-app/README.md` line 46 vs `DocumentLibraryModal.js` |
| D4 | Root README lists `SHEET_TAB_*` without payroll tabs and implies the quotation, bill, and client overrides work | Payroll overrides exist; those three overrides are ignored (#1). AGENTS.md was corrected on 2026-12-06. | `README.md` Google Sheets section, `internal/config/config.go` |
| D5 | Backend README persistence list omits `EmployeePayrollStates` and `EmployeePayrollActivity` | Both tabs are required | `backend-go/README.md` "Persistence uses…" |

## Not verified (carry forward)

- PDF redesigns (quotation/bill templates, Payment Summary card, footer alignment) and the Business Profile website field shipped without tests, builds, or visual checks at the user's request.
