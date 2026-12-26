# Business Desk

Business Desk is a workspace for Door2Door Interiors that keeps business profiles, clients, employees, quotations, bills, and payment follow-up together. Users sign in with a password or Google, save itemized documents to Google Sheets, share public document links, and export PDFs in the browser. Administrators have an admin-only user-management workspace for managing users and resetting passwords; general-user pages are unavailable to administrator sessions.

## Structure

- `my-app/`: React 19 frontend; deploy from this directory to Vercel.
- API: Go/Gin, in the separate [blackbox-api](https://github.com/harshpratapmall/blackbox-api) repository under `apps/quotify/`, deployed on Render.

The frontend sends production API requests through Vercel's same-origin `/api` rewrite to `https://blackbox-api-nvcc.onrender.com/quotify`. Vercel hosts the frontend and the Blob upload authorization function.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/ping` or `/api/v1/ping` | Uptime check (keeps the Render instance awake) |
| GET | `/api/v1/auth/health` | Check auth configuration |
| POST | `/api/v1/auth/login` | Validate credentials and start session |
| GET | `/api/v1/auth/google/start` | Start Google sign-in |
| GET | `/api/v1/auth/google/callback` | Complete Google sign-in |
| POST | `/api/v1/auth/logout` | Clear session |
| GET | `/api/v1/auth/me` | Read current session |
| POST | `/api/v1/auth/partner/session` | Exchange a partner website's one-time pass for a session |
| POST | `/api/v1/auth/partner/connect` | Connect a partner account to the signed-in user (direct login only) |
| GET | `/api/v1/auth/partner/links` | List the user's connected websites |
| DELETE | `/api/v1/auth/partner/links/:id` | Disconnect a website |
| GET | `/api/v1/auth/logo-upload-token` | Issue a short-lived authorization ticket for a logo upload |
| GET | `/api/v1/clients` | List the current user's clients |
| POST | `/api/v1/clients` | Create a client |
| GET | `/api/v1/clients/:id` | Read a client owned by the current user |
| GET | `/api/v1/clients/:id/documents` | List the owner's quotations and bills linked to this client |
| PUT | `/api/v1/clients/:id` | Update a client |
| PATCH | `/api/v1/clients/:id/status` | Archive or restore a client |
| DELETE | `/api/v1/clients/:id` | Delete a client owned by the current user |
| GET | `/api/v1/employees` | List the current user's employees |
| POST | `/api/v1/employees` | Create an employee |
| GET | `/api/v1/employees/:id` | Read an employee owned by the current user |
| PUT | `/api/v1/employees/:id` | Update an employee |
| DELETE | `/api/v1/employees/:id` | Delete an employee owned by the current user |
| GET | `/api/v1/employees/payroll` | Current owner's monthly payroll KPI summary |
| GET | `/api/v1/employees/payroll/register` | Owner-scoped employee payroll register for a month |
| GET | `/api/v1/employees/payroll/export` | Register data used for a manager download |
| GET | `/api/v1/employees/attendance` | Owner-scoped monthly attendance register |
| PUT/DELETE | `/api/v1/employees/:id/attendance/:date` | Set or clear manager-recorded daily attendance |
| GET | `/api/v1/employees/:id/payroll` | Employee payroll history and entries |
| POST | `/api/v1/employees/:id/payroll` | Create or update one employee salary month |
| POST | `/api/v1/employees/:id/payroll/entries` | Add a payment, advance, credit, or deduction |
| PUT/DELETE | `/api/v1/employees/:id/payroll/entries/:entryId` | Edit or delete an employee payroll entry |
| POST | `/api/v1/employees/:id/payroll/:period/finalize` | Lock a salary month against edits |
| POST | `/api/v1/employees/:id/payroll/:period/reopen` | Reopen a finalized salary month |
| GET | `/api/v1/employees/:id/payroll/:period/payslip` | Owner-scoped payslip data for browser PDF download |
| PATCH | `/api/v1/quotations/:id/status` | Update quotation lifecycle or payment status and record payments |
| POST | `/api/v1/quotations/:id/share` | Create a public quotation link |
| DELETE | `/api/v1/quotations/:id/share` | Revoke a public quotation link |
| POST | `/api/v1/quotations/:id/convert-to-bill` | Create a bill from a quotation |
| PATCH | `/api/v1/bills/:id/status` | Update bill or payment status and record payments |
| POST | `/api/v1/bills/:id/share` | Create a public bill link |
| DELETE | `/api/v1/bills/:id/share` | Revoke a public bill link |
| GET | `/api/v1/public/share/:token` | Read a publicly shared quotation or bill |
| GET | `/api/v1/business-profile` | Read the current user's business profile |
| PUT | `/api/v1/business-profile` | Create or update the current user's business profile |
| GET | `/api/v1/quotations` | List current owner's quotations |
| POST | `/api/v1/quotations` | Create quotation |
| GET | `/api/v1/quotations/:id` | Read current owner's quotation |
| PUT | `/api/v1/quotations/:id` | Update current owner's quotation |
| DELETE | `/api/v1/quotations/:id` | Delete current owner's quotation |
| GET | `/api/v1/bills` | List current owner's bills |
| POST | `/api/v1/bills` | Create bill |
| GET | `/api/v1/bills/:id` | Read current owner's bill |
| PUT | `/api/v1/bills/:id` | Update current owner's bill |
| DELETE | `/api/v1/bills/:id` | Delete current owner's bill |
| GET | `/api/v1/admin/users` | List users (administrator only) |
| POST | `/api/v1/admin/users` | Create a user (administrator only) |
| PATCH | `/api/v1/admin/users/:id/status` | Change a user's status (administrator only) |
| POST | `/api/v1/admin/users/:id/reset-password` | Reset a user's password (administrator only) |

Quotation, bill, and client ownership is enforced by the backend from the signed session cookie; the client does not submit an owner identity.

Client listing accepts a `q` search query. Client status updates use `?status=active` or `?status=archived`. Client deletion removes only the row for the authenticated owner; linked documents keep their stored client name but no longer appear in that client's history. Document status updates accept JSON with optional `status`, `paymentStatus`, and `payments` fields. Quotations and bills both support payment data on their `/status` endpoint: `{"status":"accepted"}` updates lifecycle, `{"status":"issued","paymentStatus":"paid"}` updates both, and a `payments` array of `{date, amount}` entries re-derives the payment status. Client history returns `quotation` and `bill` arrays linked by client ID.

Quotation statuses: `draft`, `sent`, `viewed`, `accepted`, `declined`, `cancelled` (a public share view auto-marks a quotation `viewed`). Bill statuses: `draft`, `issued`, `cancelled`. Payment statuses: `unpaid`, `partially_paid`, `paid`, `overdue` for both quotations and bills. Payment status is derived from recorded payments but can be overridden; a due date does not automatically mark a bill overdue, and `cancelled` documents hide all payment details. Declined or cancelled quotations cannot convert to bills; converting a quotation carries its recorded payments into the new bill with a derived payment status.

## Google Sheets

Use one spreadsheet shared with the service account. User records are read from `Users!A2:J`:

| A | B | C | D | E | F | G | H | I | J |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| id | username | bcrypt_hash | display_name | role | status | updated_at | legacy_password | google_subject | google_email |

Google Sheets tab names and column order are now defined in a schema registry at `blackbox-api/apps/quotify/internal/sheets/schema.go`. Per-tab names can be overridden via environment variables (\(SHEET_TAB_USERS\), \(SHEET_TAB_QUOTATIONS\), \(SHEET_TAB_BILLS\), \(SHEET_TAB_CLIENTS\), \(SHEET_TAB_EMPLOYEES\), \(SHEET_TAB_SHARELINKS\), \(SHEET_TAB_BUSINESS_PROFILES\)) so sheet renames never require a code change. Range strings are derived from the column count, making the system configurable for future DB migration.

Passwords are verified with the bcrypt hash in column C. Column H is a legacy plaintext compatibility fallback and must not be exposed by the API; remove it after all existing accounts have been migrated.

Google sign-in uses the verified, immutable Google subject in column I. A new verified Google account is automatically added as an active `user` with a generated Quotify ID and no password. Set `GOOGLE_ALLOWED_DOMAINS` to a comma-separated domain allowlist when access should be restricted.

The `Quotations` tab must keep row 1 in this order:

```text
quotation_id, created_at, updated_at, owner, client_name, project_name, phone,
email, site_location, quote_date, scope_of_work, include_gst, gst_rate,
items_json, subtotal, tax, total
```

Each quotation occupies one row. `items_json` stores the complete editable payload; the other columns support review and filtering. The service account needs Editor access for quotation persistence.

The `Bills` tab must keep row 1 in this order:

```text
bill_id, created_at, updated_at, owner, client_name, project_name, phone,
email, site_location, bill_date, billing_notes, include_gst, gst_rate,
items_json, subtotal, tax, total
```

Bills use the same line-item payload and owner enforcement as quotations, while remaining in a separate worksheet and API collection.

Metadata follows the existing A:Q columns:

- `Quotations!R:X`: `status, client_id, share_link_id, viewed_at, sent_at, template_id, source_quotation_id`
- `Quotations!Y:Z`: `payment_status` and a JSON `payments` array of `{date, amount}` records that drives the derived payment status
- `Bills!R:W`: `status, client_id, source_quotation_id, payment_status, due_date, template_id`
- `Bills!X`: a JSON `payments` array of `{date, amount}` records that drives the derived payment status
- `Bills!Y`: `invoice_number`, a sequential number per owner and Indian financial year (`INV/2026-27/001`), assigned by the server when a bill is created or converted from a quotation. It is never reused or edited; bills saved before this column stay blank. Add the `invoice_number` header in `Bills!Y1` by hand.

The `Clients` tab uses: `client_id, owner_id, name, phone, email, address, notes, created_at, updated_at, status`.
The `Employee` tab uses: `employee_id, owner_id, name, phone, email, address, designation, notes, status, created_at, updated_at`. Like clients, employee records are owner-scoped and read from `Employee!A2:K`, but they are never tagged to quotations or bills. New employees default to `active`; updates accept only `active` or `inactive`.

Payroll uses `EmployeePayroll` with `payroll_id, owner_id, employee_id, period, base_salary, created_at, updated_at`, and `EmployeePayrollEntries` with `entry_id, owner_id, employee_id, period, type, amount, entry_date, label, note, recovery_period, created_at, updated_at`. Create `EmployeePayrollStates` with `state_id, owner_id, employee_id, period, state, locked_at, locked_by, updated_at` and `EmployeePayrollActivity` with `activity_id, owner_id, employee_id, period, action, actor_id, occurred_at, detail, entity_type, entity_id`. A salary month is a `YYYY-MM` calendar month. The app derives due, paid, balance, and payment status from salary and entries; finalized months are read-only until reopened. Employees with payroll history must be made inactive rather than deleted.
Attendance uses `EmployeeAttendance` with `attendance_id, owner_id, employee_id, attendance_date, status, created_at, updated_at` and append-only `EmployeeAttendanceActivity` with `activity_id, owner_id, attendance_id, employee_id, attendance_date, action, previous_status, new_status, actor_id, occurred_at`. Managers may record only `present`, `absent`, `half_day`, `paid_leave`, or `unpaid_leave` for the most recent 10 Asia/Kolkata calendar days, including today. Attendance is owner-scoped, independent from payroll, and does not affect salary, payslips, PDFs, or public shares.
The `ShareLinks` tab uses: `share_id, owner_id, document_type, document_id, token_hash, created_at, expires_at, revoked_at, first_viewed_at, last_viewed_at, view_count`. All five `ShareLinks` date columns are stored as Asia/Kolkata timestamps formatted `DD-MM-YYYY HH:MM:SS`. New share links expire 10 minutes after creation; legacy rows without `expires_at` are treated as expiring 10 minutes after `created_at`, and expired or revoked links return `410 Gone`.

The `PartnerLinks` tab uses: `link_id, partner, partner_user_id, partner_label, user_id, created_at`. The API adds this tab with its headers the first time someone connects a partner website, so nothing has to be created by hand.
Keep the existing `template_id` column positions for compatibility. This checkout does not implement template routes, repositories, or UI, and does not require a `Templates` tab.

Existing A:Q quotation and bill rows remain readable. Public quotation and bill links are view-only, share tokens are stored as hashes, and WhatsApp sharing opens a prefilled browser draft without automated sending. Bill and quotation share pages also receive `status`, `dueDate`, `invoiceNumber`, `paymentStatus` and the raw `payments` record so their Received/Pending summary matches the app and cancelled documents hide payments.

The `BusinessProfiles` tab must keep row 1 in this order:

```text
user_id, business_name, logo_url, phone, email, address, gstin, quote_prefix, terms, updated_at, website, upi_id
```

Each user has one profile row. `logo_url` contains a public Vercel Blob URL, never image data. The service account needs Editor access for business profile persistence.

Append `website` as the header in `BusinessProfiles!K1`; keep A:J unchanged. Reads and writes now use A:K, and older rows without K remain supported. The profile API accepts an optional `website`: omitted values preserve the stored website, while an empty string clears it. Bare domains are normalized to HTTPS; only HTTP/HTTPS addresses are accepted. Deploy the backend support before a frontend that saves this field.

Append `upi_id` as the header in `BusinessProfiles!L1`. The profile API accepts an optional `upiId` (`name@bank`, stored lowercase): omitted preserves it, an empty string clears it, anything else that does not look like a UPI ID is rejected. It is public on shared bill links because the share page shows it.

## Quotation and Bill PDF Design

Quotation downloads use the green A4 template: large profile logo (or business-name fallback), quotation reference/date, four client-detail sections, numbered item rows, a totals panel, pale house watermark, and profile contact footer including the optional website. Client details are ordered Client, Phone, Project, Address; the rightmost Address column is intentionally widest for long locations. Text wraps and additional pages repeat table headings and contact footers; totals stay together on the final page. GST is omitted when disabled. No terms or signatures are added.

Bill downloads use the same A4 layout in blue with a `BILL / INVOICE` header and bill numbering. Quotation downloads and bill downloads that are partially paid (and not cancelled) show a theme-colored Payment Summary card (blue for bills, green for quotations) with a Partially Paid badge, Subtotal, optional GST, a dark Total Due band, Amount Received, and a pale Balance Due row. Received and balance amounts use the existing recorded-payment calculations. Cancelled documents and documents with other payment statuses show ordinary totals without received/balance rows. The entire summary stays together on the final page.

Both PDF footers align icons and contact text blocks around a common vertical center, so multiline addresses remain aligned with single-line phone/email/website fields. Generation remains browser-side using a shared on-demand jsPDF/AutoTable renderer. Calculations, document numbering, and lowercase client-based filenames are preserved. Authenticated previews and public share layouts retain their existing designs. These implementations have not been tested, built, or visually verified; verification was explicitly skipped for these changes.

## Business Logos

Business logos are uploaded directly from the browser to Vercel Blob. The browser first obtains a five-minute authorization ticket from the authenticated API, and the Vercel function at `/api/blob/upload` verifies that ticket with the API before issuing an upload token. This works across the separate API and Vercel domains. JPEG, PNG, and WebP files up to 500 KB are permitted, and the profile save stores the returned public URL in `BusinessProfiles`. The app displays every uploaded logo inside the same fixed-size topbar frame.

Connect a public Vercel Blob store to the `my-app/` Vercel project. Vercel creates `BLOB_READ_WRITE_TOKEN` automatically. Set `QUOTIFY_API_URL=https://blackbox-api-nvcc.onrender.com/quotify` so the upload authorization function verifies tickets against the deployed API.

## Partner Sign-in

An approved website can show Business Desk inside its own page, or open it in a new tab, without a second login. Print Studio (`https://printing-platform.vercel.app`) is the only one today. The two products keep separate data and secrets.

1. Business Desk posts `business-desk:ready` to the partner's page, which answers with a signed pass (an Ed25519 JWT).
2. `POST /api/v1/auth/partner/session` checks the signature against the partner's public keys, and that the pass is for Business Desk, fresh and unused.
3. If that partner account is connected to an active, non-administrator user, a session starts. Inside a partner page it is a 15-minute token kept in memory and renewed the same way, because browsers do not send the session cookie there. In its own tab it is the normal one-hour cookie.
4. Otherwise the user connects once: they sign in to Business Desk itself in a new tab and confirm. Accounts are never matched by email.

Users disconnect a website on the Business profile page. An open page there can keep working for up to 15 minutes.

To add a partner, change `blackbox-api/apps/quotify/internal/config/partners.go`, `my-app/src/config/partners.js` and the `frame-ancestors` rule in `my-app/vercel.json`. No other website can embed Business Desk. Used passes are remembered in memory, so keep the API at one instance.

## Local Setup

Prerequisites: Node.js/npm, Go 1.22+, a Google Cloud service account with Sheets API access, and a shared spreadsheet.

Clone `blackbox-api` beside this repository and create its `.env` from `.env.example`. Every setting there starts with `QUOTIFY_`:

```env
APPS=quotify
QUOTIFY_GOOGLE_SHEET_ID=your-google-spreadsheet-id
QUOTIFY_GOOGLE_SERVICE_ACCOUNT_FILE=./service-account.json
QUOTIFY_AUTH_SESSION_SECRET=replace-with-a-long-random-secret
QUOTIFY_COOKIE_SECURE=false
QUOTIFY_CORS_ALLOWED_ORIGINS=http://localhost:3000
QUOTIFY_AUTH_DEBUG=false
QUOTIFY_GOOGLE_OAUTH_CLIENT_ID=your-google-oauth-client-id
QUOTIFY_GOOGLE_OAUTH_CLIENT_SECRET=your-google-oauth-client-secret
QUOTIFY_GOOGLE_OAUTH_REDIRECT_URL=http://localhost:8080/quotify/api/v1/auth/google/callback
QUOTIFY_OAUTH_FRONTEND_URL=http://localhost:3000/
QUOTIFY_GOOGLE_ALLOWED_DOMAINS=
QUOTIFY_POSTHOG_API_KEY=
# Optional self-hosted endpoint; defaults to https://us.i.posthog.com.
QUOTIFY_POSTHOG_HOST=
```

`GOOGLE_SHEET_ID` is the ID between `/d/` and `/edit` in the spreadsheet URL. Use `GOOGLE_SERVICE_ACCOUNT_JSON` instead of the file path in hosted environments. Keep credentials out of source control.

Run each command from the repository root in a separate terminal:

```bash
cd ../blackbox-api && go run ./cmd/server
cd my-app && npm install && npm start
```

The API runs on `http://localhost:8080/quotify`; the frontend runs on `http://localhost:3000`.

Password sign-in does not require Google OAuth configuration; the Google sign-in button requires the OAuth settings and registered callback. See [frontend setup](my-app/README.md) for environment selection. Logo uploads additionally require the Vercel authorization function and Blob configuration; the React development server alone does not run that function.

## Deployment

Deploy `my-app/` to Vercel and connect the public Vercel Blob store so `BLOB_READ_WRITE_TOKEN` is available. Browser API calls stay on Vercel's `/api` origin and are proxied to `https://blackbox-api-nvcc.onrender.com/quotify`; the Vercel `/api/blob/upload` function remains responsible only for authorizing Blob uploads. The API deploys from the `blackbox-api` repository; its hosted configuration needs, each starting with `QUOTIFY_`, `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `AUTH_SESSION_SECRET`, `COOKIE_SECURE=true`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URL=https://business-desk-net.vercel.app/api/v1/auth/google/callback`, `OAUTH_FRONTEND_URL=https://business-desk-net.vercel.app/`, and `CORS_ALLOWED_ORIGINS=https://business-desk-net.vercel.app`.

Register both `http://localhost:8080/quotify/api/v1/auth/google/callback` and `https://business-desk-net.vercel.app/api/v1/auth/google/callback` as authorized redirect URIs in the Google Cloud OAuth client.

## Behavior Notes

- Select an existing client in a quotation or bill to fill their contact details and save a stable client link. The client directory shows linked documents and provides shortcuts to create quotations and bills. Older documents can be linked by editing and selecting a client.
- The employees area keeps team contact details, manager-only payroll, and manager-recorded attendance. Each employee profile records calendar-month salary, payments, advances, credits, deductions, due balance, and calculated payment status. Inactive staff retain history but cannot start a new salary month or receive new attendance. Attendance is not payroll proration; statutory deductions and employee self-service are not implemented.
- Saved document libraries provide a per-library search box (by username, client name, or project) and collapsible tiles; status and payment controls are revealed when a tile is expanded. Quotations support accepted and declined decisions; declined and cancelled quotations cannot be converted to bills. Opening a public share link auto-marks the quotation `viewed`. Quotations and bills track recorded payments (date and amount) with a derived payment status; the Total/Received/Pending summary renders for `partially_paid` documents on the library, preview, downloaded PDF, and public share link, and `cancelled` documents hide all payment details. Converting a quotation to a bill carries the quotation's recorded payments into the bill.
- The dashboard has a **Needs attention** list (unpaid issued bills that are overdue or due within 7 days, and quotations `sent`/`viewed` with no decision for 5+ days), each with a WhatsApp draft reminder or follow-up, and an **Outstanding by age** panel (0–30, 31–60, 61–90, 90+ days from the bill date). Draft, cancelled and fully paid bills are excluded. All of this is computed in the browser (`utils/receivables.js`).
- When the business profile has a UPI ID, unpaid or part-paid bill PDFs print a scan-to-pay UPI QR for the balance, and the public bill share page shows the QR plus a `upi://pay` button. Payments go straight to the business's UPI ID; nothing is confirmed automatically, so record payments by hand.
- Bill PDFs use the invoice number as the Bill No. when present and print the due date. The preview and library show the invoice number, and library search matches it.
- The preview modal's share-link result has a **Revoke** button (`DELETE …/share`).
- Popup close buttons and click-away return to the page the popup opened from. PDF downloads use lowercase filenames built from the client name (e.g. `quotation-amit-06sep.pdf`) and wrap the business address across multiple lines in the footer.
- The business profile page edits contact and logo fields; quote prefix and default terms are still stored in `BusinessProfiles!A:J` but are no longer editable in the UI (PDF output falls back to the stored values or built-in defaults).
- Client links and bill due dates can be cleared when editing; older API clients that omit those fields preserve existing metadata. Cross-origin API requests allow PATCH for status changes.
- Sessions use an HTTP-only `quotify_session` cookie signed with HMAC and expire after one hour.
- New quotation dates use `Asia/Kolkata`.
- The active draft is stored in browser session storage.
- Drafts are scoped by user and document type.
- Totals, preview rendering, and PDF generation are client-side.
- Backend PostHog telemetry is optional and non-blocking. It records only parameterized API route, HTTP method, response status, duration, login username, and a HMAC-pseudonymized user ID. Server-side events disable IP and GeoIP collection; they never include request bodies, cookies, query strings, client details, or document content.

## Current Limitations

- Document templates are not implemented.
- Client, quotation, and bill libraries have per-library search; the admin user list and employee directory also have search.
- A due date does not automatically mark a bill overdue in the sheet; the dashboard only treats it as overdue for display.
- UPI payments are not reconciled automatically; there is no payment gateway.

## Checks

From `my-app/`, run `npm test -- --watchAll=false --runInBand` and `npm run build`. From `blackbox-api`, run `go test ./...`. Use `npm test` for interactive watch mode.

See [AGENTS.md](AGENTS.md) for operational notes, [API setup](https://github.com/harshpratapmall/blackbox-api), and [frontend setup](my-app/README.md). When features, routes, schemas, or setup change, update this README and the affected service README in the same change. Verify claims against code and keep unfinished capabilities in Current Limitations.
