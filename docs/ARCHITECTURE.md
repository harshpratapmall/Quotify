# Architecture

## Deployment topology

```
Browser (business-desk-net.vercel.app)
  │  same-origin /api/*  (vercel.json rewrite)          /api/blob/upload (Vercel function)
  ▼                                                       │ verifies ticket with backend
Render: quotify-i62o.onrender.com  (Go/Gin, free plan)  ◄─┘
  │  Sheets REST v4, service-account JWT (no SDK)
  ▼
Google Sheets spreadsheet (one tab per table)        Vercel Blob (business logos only)
```

- Same-origin `/api` keeps the `quotify_session` cookie first-party (`SameSite=Lax`, HttpOnly, 1 hour). This is what makes iPadOS Safari work. Don't switch the frontend back to calling Render directly.
- Google OAuth callback URL is the **Vercel** origin (`/api/v1/auth/google/callback`), proxied to Render.
- The Render free plan sleeps. The `.github/workflows/ping*.yaml` crons hit `/api/v1/ping` every 5 minutes during IST business hours. They ping the live service, `quotify-i62o.onrender.com`.
- PostHog (backend only, optional) sends sanitized route telemetry. Vercel Analytics (frontend) records custom events from `utils/analytics.js`.

## Request lifecycle (authenticated write)

1. React component → `services/<resource>.js` → `apiClient.apiRequest` (`credentials: 'include'`).
2. Gin: `CORS` → `APILogger` → `AuthMiddleware` (reads the cookie, sets context, never blocks) → `PostHog` → handler.
3. Handler: `quotationOwner(c)` → user ID or 401. Bind and validate the JSON, then call the owner-scoped `sheets.Get*` to load existing data.
4. Repo: service-account JWT → access token (fetched fresh for every call) → `GET values/<Tab>!A2:<last>` → filter rows by owner in memory.
5. Write: `PUT values/<Tab>!A{row}:{last}{row}` (update), `POST …:append` (create), or `batchUpdate deleteDimension` (delete).
6. The handler returns the struct as JSON (camelCase tags), and the component updates its local state or `useSavedDocuments`.

## Data model (tabs)

| Tab | Key | Owner column | Repo style | Notes |
| --- | --- | --- | --- | --- |
| Users | `id` | n/a | registry | bcrypt in C; legacy plaintext in H; Google subject in I |
| Quotations | `quotation_id` (`Q-…`) | `owner` (user ID) | **positional A:Z** | A:Q core, R:X metadata, Y payment_status, Z payments JSON |
| Bills | `bill_id` (`B-…`) | `owner` | **positional A:Y** | A:Q core, R:W metadata, X payments JSON, Y invoice_number |
| Clients | `client_id` | `owner_id` | **positional A:J** | status active/archived; UI only deletes |
| Employee | `employee_id` | `owner_id` | registry | never linked to documents |
| EmployeePayroll | `payroll_id` | `owner_id` | registry | one row per employee per `YYYY-MM` |
| EmployeePayrollEntries | `entry_id` | `owner_id` | registry | credit / deduction / advance / payment |
| EmployeePayrollStates | `state_id` | `owner_id` | registry | `finalized` locks a month |
| EmployeePayrollActivity | `activity_id` | `owner_id` | registry | append-only audit |
| EmployeeAttendance | `attendance_id` | `owner_id` | registry | one row per employee per date |
| EmployeeAttendanceActivity | `activity_id` | `owner_id` | registry | append-only audit |
| ShareLinks | `share_id` | `owner_id` | registry | token stored hashed; IST `DD-MM-YYYY HH:MM:SS` |
| PartnerLinks | `link_id` | `user_id` | registry | one per partner account; tab is added on first use |
| BusinessProfiles | `user_id` | (is the key) | registry | A:J legacy, K website, L upi_id |

Exact column lists: `backend-go/internal/sheets/schema.go` (source of truth) and the root README.

`items_json` (Quotations/Bills column N) holds the full editor payload `{ quotation, items, includeGst, gstRate }`. When a document is reopened, server columns (status, client ID, due date, payments) override any stale copies inside `items_json` (`parseSavedQuotationPayload`).

## Frontend composition

```
App.js  (session, editor state, saved docs, business profile)
├─ PublicShare            /share/:token  (no auth)
├─ LoginScreen
├─ AdminUsers             admin role only
└─ AppShell               top bar, sidebar, phone bottom nav (signed-in users)
   ├─ BusinessProfile     /business-profile (page) ─ UserGuide
   ├─ EmployeeProfile     /employees/:id (page)  payroll per employee
   └─ Dashboard           overview; mounted underneath the overlays below
   ├─ Clients             /clients overlay ─ ClientSelector reused in workspace
   ├─ Employees           /employees overlay (directory, payroll register, attendance tabs)
   ├─ DocumentLibraryModal /quotations, /bills ─ DocumentStatus
   ├─ QuotationWorkspaceModal /quotation/new, /bill/new (editor)
   └─ QuotationPreviewModal   /quotation/preview, /bill/preview ─ DocumentStatus, share, PDF, WhatsApp, convert
```

## Cross-cutting invariants

- Owner isolation is enforced server-side on every read and write. Frontend hiding is never the control.
- Document lifecycle status and payment status are independent fields.
- Business dates use Asia/Kolkata.
- No secrets in the frontend. The Blob token lives only in the Vercel function's environment.
