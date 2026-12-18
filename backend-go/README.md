# Business Desk API

Go 1.22/Gin service for authentication, quotations, bills, clients, employees and payroll, public shares, business profiles, and administrator user management. The [root README](../README.md) owns the complete API inventory, Google Sheets schemas, and deployment instructions; [AGENTS.md](../AGENTS.md) contains operational notes.

## Run

```bash
go mod download
go run ./cmd/server
```

The default address is `http://localhost:8000`.

Run these commands from `backend-go/`. Copy `.env.example` to `.env` and configure the spreadsheet and session secret before using authenticated endpoints. Existing environment variables take precedence over `.env`. `PORT` defaults to `8000`.

## Configuration

```env
GOOGLE_SHEET_ID=your-google-spreadsheet-id
GOOGLE_SERVICE_ACCOUNT_FILE=./service-account.json
AUTH_SESSION_SECRET=use-a-long-random-value
COOKIE_SECURE=false
CORS_ALLOWED_ORIGINS=http://localhost:3000
GOOGLE_OAUTH_CLIENT_ID=your-google-oauth-client-id
GOOGLE_OAUTH_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_OAUTH_REDIRECT_URL=http://localhost:8000/api/v1/auth/google/callback
OAUTH_FRONTEND_URL=http://localhost:3000/
# Optional: comma-separated Workspace domains
GOOGLE_ALLOWED_DOMAINS=
# Optional server-side PostHog telemetry. This is a backend-only project API key.
POSTHOG_API_KEY=
# Optional self-hosted endpoint; defaults to https://us.i.posthog.com.
POSTHOG_HOST=
```

Use `GOOGLE_SERVICE_ACCOUNT_JSON` instead of the file path in hosted environments. Share the spreadsheet with the service account as an Editor. User records are read from the schema registry at `backend-go/internal/sheets/schema.go`; per-tab names can be overridden via the `SHEET_TAB_USERS` environment variable. Range strings are derived from the column count.

Persistence uses `Users`, `Quotations`, `Bills`, `Clients`, `Employee`, `EmployeePayroll`, `EmployeePayrollEntries`, `EmployeeAttendance`, `EmployeeAttendanceActivity`, `ShareLinks`, `PartnerLinks` (added automatically), and `BusinessProfiles`; create their headers using the root README schemas. There is no template repository or template API in this checkout.

Business profiles read/write `BusinessProfiles!A:L`. Append `website` in K1 and `upi_id` in L1 without moving A:J. Existing rows without K/L are supported. `upiId` follows the same omit-preserves / empty-clears rule and must look like `name@bank`. GET/PUT `/api/v1/business-profile` expose `website`; PUT preserves it when omitted and clears it when explicitly empty. Bare domains become HTTPS URLs, and other schemes are rejected. Backend support should be deployed before the frontend website field. These changes are unverified: tests and builds were skipped by request.

The OAuth settings are required for Google sign-in, not password sign-in. `GOOGLE_ALLOWED_DOMAINS` is optional. `AUTH_DEBUG` defaults to false. `POSTHOG_API_KEY` enables non-blocking server-side API telemetry; events contain only the parameterized route, HTTP method, response status, duration, login username, and a HMAC-pseudonymized user ID. Server-side events disable IP and GeoIP collection. They never include request bodies, cookies, query strings, client data, credentials, or document content. In production set `COOKIE_SECURE=true` and explicitly configure `CORS_ALLOWED_ORIGINS` with the frontend origin; PATCH is required for status updates.

In production, browser API requests go through the Vercel same-origin `/api` rewrite to Render. Set `GOOGLE_OAUTH_REDIRECT_URL=https://business-desk-net.vercel.app/api/v1/auth/google/callback` and `OAUTH_FRONTEND_URL=https://business-desk-net.vercel.app/`. Register that Vercel callback URL in the Google Cloud OAuth client. This lets the signed, HTTP-only `SameSite=Lax` session cookie work on iPadOS browsers, which block third-party cookie sessions.

## API Reference

See the [complete endpoint table](../README.md#api), verified against `internal/routes/routes.go`.

- Client history: `GET /api/v1/clients/:id/documents` returns owner-scoped `quotation` and `bill` arrays, matched by client ID.
- Client archival: `PATCH /api/v1/clients/:id/status?status=archived`; use `status=active` to restore.
- Client deletion: `DELETE /api/v1/clients/:id` deletes only the owner's row; linked documents keep their stored client name.
- Employees: `GET/POST /api/v1/employees`, `GET/PUT/DELETE /api/v1/employees/:id`, an owner-scoped payroll register/export, and monthly payroll endpoints beneath `/api/v1/employees/:id/payroll`. Payroll records calendar-month base salary and editable credit, deduction, advance, and payment entries. Finalized months reject edits until reopened; state and append-only activity live in separate Sheets tabs. Status is calculated from monetary totals.
- Quotation and bill status endpoints accept JSON with optional `status`, `paymentStatus`, and `payments` fields. Lifecycle and payment status are separate; accepted/declined decisions apply to quotations, and both document types accept a `payments` array of `{date, amount}` entries from which the payment status is re-derived (unpaid / partially_paid / paid). Quotation payments store `payment_status` in column Y and the JSON `payments` array in column Z; bill payments use `Bills!V:W` plus the `payments` array in column X. Opening a public quotation share auto-marks the quotation `viewed`.
- `POST /api/v1/quotations/:id/convert-to-bill` carries the quotation's recorded payments into the new bill with a derived payment status. Declined or cancelled quotations cannot be converted.
- Quotation and bill sharing both support POST to create and DELETE to revoke `/api/v1/{quotations|bills}/:id/share`. Public links use `GET /api/v1/public/share/:token`; bill and quotation share responses include `status`, `dueDate`, `invoiceNumber`, `paymentStatus` and the raw `payments` array so the share page renders the same Received/Pending summary as the app. Share links expire 10 minutes after creation and return `410 Gone` once expired or revoked; `ShareLinks` timestamps are stored as Asia/Kolkata `DD-MM-YYYY HH:MM:SS`.
- Partner sign-in: `POST /api/v1/auth/partner/session` and `/connect`, `GET /links`, `DELETE /links/:id`. See "Partner Sign-in" in the root README. `PARTNERS_JSON` optionally replaces the approved list (`[{"id","name","issuer","keysUrl"}]`; `[]` turns it off).
- Document updates preserve client links and bill due dates when omitted, and clear them on explicit empty strings. Nonempty due dates must be valid `YYYY-MM-DD` dates; submitted client IDs must belong to the owner.

Quotation, bill, and client access uses the owner from the signed session cookie. Preserve A:Q document columns and appended metadata positions (quotations use `Quotations!R:X` plus `payment_status` in Y and a JSON `payments` array in column Z; bills use `Bills!R:W` plus a JSON `payments` array in column X and `invoice_number` in Y). Invoice numbers (`INV/<FY>/<seq>`, Indian financial year April–March, per owner) are assigned in `handlers/invoice_numbers.go` on bill create and quotation conversion by scanning the owner's bills; two bills created at the same instant could in theory get the same number, because Sheets has no transactions. Payment status is derived from recorded payments but can be overridden; no payment processor or overdue scheduler is implemented.

## Checks

Run `go test ./...` after backend changes. Metadata compatibility tests are in `internal/handlers/document_metadata_test.go`. Update this README and the root reference when backend contracts or setup change.
