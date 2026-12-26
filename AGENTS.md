# Business Desk Agent Notes

Keep this file operational and short. The root `README.md` is the source of truth for setup and deployment; inspect code before trusting either document. Claude-specific workflow is in `CLAUDE.md` (root, `my-app/`, and `apps/quotify/` in `blackbox-api`), repo skills in `.claude/skills/`, and architecture plus known doc drift in `docs/`.

Update the root and affected service README files alongside feature, API, schema, configuration, or workflow changes. Update this file when routing, contracts, guardrails, or checks change. Verify documentation against code; distinguish implemented UI, API-only support, and missing features.

## Product

Two-service business workspace for Door2Door Interiors:

- `my-app/`: React 19 frontend, deployed from Vercel.
- API: Go/Gin, in the separate `blackbox-api` repository (cloned beside this one) under `apps/quotify/`, deployed on Render. Paths below that start with `blackbox-api/` are there.
- Google Sheets stores users, clients, saved quotations, bills, share links, and business profiles.
- Vercel Blob stores uploaded business logos; Google Sheets stores only their public URLs.
- The browser calculates, previews, and exports PDFs.

## Request Routing

- Auth/session: `blackbox-api/apps/quotify/internal/handlers/auth.go`, `google_auth.go`, and `blackbox-api/apps/quotify/internal/sheets/credentials.go`. Shared cookie signing/verification lives in `blackbox-api/apps/quotify/internal/handlers/tokens.go`; all environment reads are centralized in `blackbox-api/apps/quotify/internal/config/config.go`; the shared Google Sheets HTTP transport is `blackbox-api/apps/quotify/internal/sheets/transport.go`; HTTP response helpers are `blackbox-api/apps/quotify/internal/handlers/response.go`; ID generation is `blackbox-api/apps/quotify/internal/handlers/ids.go`; CORS middleware is `blackbox-api/apps/quotify/internal/middleware/cors.go`.
- Partner sign-in: `blackbox-api/apps/quotify/internal/handlers/partner_auth.go`, `internal/config/partners.go`, `internal/sheets/partner_links.go`; frontend `my-app/src/utils/partnerSession.js` (passes, renewal), `utils/partnerConnect.js`, `PartnerScreen.js`, `PartnerConnect.js`, `ConnectedWebsites.js`. Approved websites are also listed in `my-app/src/config/partners.js` and the `frame-ancestors` rule in `my-app/vercel.json`; change all three together.
- Quotation API/ownership: `blackbox-api/apps/quotify/internal/handlers/quotations.go`, `blackbox-api/apps/quotify/internal/sheets/quotations.go`.
- Bill API/ownership: `blackbox-api/apps/quotify/internal/handlers/bills.go`, `blackbox-api/apps/quotify/internal/sheets/bills.go`.
- Clients/history: `blackbox-api/apps/quotify/internal/handlers/clients.go`, `blackbox-api/apps/quotify/internal/sheets/clients.go`, and `my-app/src/components/Clients.js`. Delete is `DELETE /api/v1/clients/:id`; the archive `PATCH` endpoint remains for compatibility but the UI exposes delete, not archive/restore.
- Employees/payroll: `blackbox-api/apps/quotify/internal/handlers/employees.go`, `employee_payroll.go`, `blackbox-api/apps/quotify/internal/sheets/employees.go`, `employee_payroll.go`, `my-app/src/services/employees.js`, `Employees.js`, and `EmployeeProfile.js`. Employee records remain owner-scoped and separate from documents. Payroll uses `EmployeePayroll` and `EmployeePayrollEntries` for calendar-month salary and financial entries.
- Attendance: `blackbox-api/apps/quotify/internal/handlers/employee_attendance.go` and `blackbox-api/apps/quotify/internal/sheets/employee_attendance.go`, surfaced through the Attendance tab in `my-app/src/components/Employees.js`. Attendance is manager-recorded, owner-scoped, audited, and editable only for the most recent 10 Asia/Kolkata calendar days, including today.
- Clients and Employees open as workspace-style pop-ups over the dashboard (same `.form-modal-backdrop`/`.form-workspace-modal` shell as the quotation/bill workspace, with the top-right `.workspace-close`). They render as overlays in `my-app/src/App.js` beside `Dashboard` and self-hide by `pathname`; closing returns to the dashboard. The per-employee payroll page (`/employees/:id`, `EmployeeProfile.js`) is a full page rendered outside `Dashboard`, not an overlay.
- Client autofill: `my-app/src/components/ClientSelector.js`; selection and document creation are wired in `my-app/src/App.js` and share `applyClientToQuotation` (`my-app/src/utils/quotation.js`).
- Document/payment status controls: `my-app/src/components/DocumentStatus.js`, `my-app/src/config/statuses.js`, and quotation/bill handlers.
- Public shares: `blackbox-api/apps/quotify/internal/handlers/share_links.go` and `blackbox-api/apps/quotify/internal/sheets/share_links.go`. Template routes and implementations are absent in this checkout; preserve existing template metadata columns for compatibility.
- Business profiles: `blackbox-api/apps/quotify/internal/handlers/business_profile.go`, `blackbox-api/apps/quotify/internal/sheets/business_profiles.go`; the "Getting started" onboarding guide `my-app/src/components/UserGuide.js` renders behind a toggle button on the Business Profile page. The UI no longer edits quote prefix or terms, but those columns remain in `BusinessProfiles!A:J` for compatibility.
- Library pages: `my-app/src/components/DocumentLibraryModal.js` provides a per-library search box (matches username, client name, or project) and collapsible document tiles whose status/payment controls are revealed by clicking the tile.
- Admin users: `blackbox-api/apps/quotify/internal/handlers/admin_users.go`, `blackbox-api/apps/quotify/internal/sheets/credentials.go`.
- Administrator sessions are frontend-restricted to `/admin/users`; any general-user route redirects there, and the admin screen exposes user management and logout only.
- Routes/CORS: `blackbox-api/apps/quotify/internal/routes/routes.go`.
- Frontend orchestration: `my-app/src/App.js`. Signed-in pages (Dashboard, BusinessProfile, EmployeeProfile) render inside `my-app/src/components/AppShell.js` (top bar with create menu/profile/logout, desktop sidebar that collapses to an icon rail at ≤1100px, phone bottom nav at ≤760px); overlays render beside it. The admin screen does not use AppShell.
- Frontend API calls: `my-app/src/services/` (shared fetch helper in `services/apiClient.js`).
- Draft persistence: `my-app/src/utils/storage.js`.
- Quotation rules: `my-app/src/config/quotation.js` and `my-app/src/utils/quotation.js`.
- Document library state: `my-app/src/hooks/useSavedDocuments.js`.
- Payment records/summary: `my-app/src/utils/payments.js` (used by `DocumentStatus.js`, `DocumentLibraryModal.js`, `PublicShare.js`, and `documentPdf.js`).
- UI: `my-app/src/components/` and `my-app/src/App.css`.
- Shared UI primitives: `ModalHeader.js` (modal headers for preview and library modals), `ActionButton.js` (colorful labeled pills), `IconButton.js` (all icon-only controls), `ActionIcon.js` (SVG icon paths), `WorkspaceControls.js` (reusable back/plus/close control groups), `ModalOverlay.js` (modal backdrops), `SaveStatus.js` (save-result messages), `StatusBadge.js` (lifecycle/payment status pills via `status-*` classes). Avatars use `avatarInitials` from `utils/formatters.js` (`clientInitials` stays for PDF references).
- PDF download dispatch: `my-app/src/utils/pdf.js`. Shared generation: `my-app/src/utils/documentPdf.js`, loaded on demand with jsPDF/AutoTable; returns `{ pdf, filename }` separately from download. `quotationPdf.js` retains a compatibility export. Quotations use green; bills use blue with `BILL / INVOICE`. App previews and public share layouts are separate and unchanged.
- Logo upload authorization: `my-app/api/blob-upload.js`.

## Current Contracts

- Cookie: `quotify_session`, HTTP-only, HMAC-signed, one-hour lifetime.
- Partner sessions carry a `partner` claim and may arrive as `Authorization: Bearer` (15 minutes). Only a direct login (`directUser`) may connect a partner account. Never match partner accounts by email, and refuse inactive and administrator users.
- Use `confirmAction` (`my-app/src/utils/confirmAction.js`) instead of `window.confirm`, which some browsers block inside another website's page.
- Login reads the hard-coded `Users!A2:J` range. Columns are `id, username, bcrypt_hash, display_name, role, status, updated_at, legacy_password, google_subject, google_email`.
- Authentication verifies bcrypt hashes first and uses the legacy plaintext password column only as a compatibility fallback.
- Authenticated quotation requests derive the owner from the signed cookie; list/get/update/delete operations only use rows whose owner column equals the session user's ID (`user.ID`, e.g. `usr_…`), not the username.
- Quotation rows preserve A:Q and append R:X metadata: `status, client_id, share_link_id, viewed_at, sent_at, template_id, source_quotation_id`; append `payment_status` in Y and a JSON `payments` array (date/amount records) in Z.
- `items_json` contains the full editable quotation payload.
- Bill rows preserve A:Q and append R:W metadata: `status, client_id, source_quotation_id, payment_status, due_date, template_id`, with a JSON `payments` array (date/amount records) in column X and `invoice_number` in Y. Invoice numbers are server-assigned on create/convert (`blackbox-api/apps/quotify/internal/handlers/invoice_numbers.go`), sequential per owner per Indian financial year (`INV/2026-27/001`), never reused, preserved on update; legacy bills stay blank.
- Client history (`GET /api/v1/clients/:id/documents`) returns owner-scoped `quotation` and `bill` arrays matched by client ID, never by client name. Submitted client IDs must belong to the authenticated owner.
- Document updates preserve client links, bill due dates, and payment records when omitted; explicit empty strings clear them. Nonempty due dates use valid `YYYY-MM-DD` dates. Reopening documents takes status/link/due-date/payment metadata from server fields rather than stale `items_json` metadata.
- New documents start as `draft`; quotations and bills start `unpaid`. Status PATCH endpoints control lifecycle/payment changes. Quotation statuses are `draft, sent, viewed, accepted, declined, cancelled`; opening a public share URL auto-marks the quotation `viewed`. Declined or cancelled quotations cannot convert to bills; converting a quotation carries its payment records into the new bill with a derived payment status. Document lifecycle and payment statuses are separate; payment status is derived from recorded `payments` (unpaid/partially_paid/paid) but can be overridden (e.g. `overdue`). The payment-records panel (list, add/remove, and Total/Received/Pending summary) renders only for `partially_paid` quotations and bills; payment details never render for `cancelled` documents. The same Total/Received/Pending numbers are shown on the library, preview, downloaded PDF, and public share link for both document types.
- Business profile rows preserve `BusinessProfiles!A:J`: `user_id, business_name, logo_url, phone, email, address, gstin, quote_prefix, terms, updated_at`; append `website` in K and `upi_id` in L. Reads/writes use A:L and tolerate missing K/L. `upiId` is preserved when omitted, cleared by an empty string, lowercased, and must match `name@bank`. The profile API preserves website when omitted, clears it for an empty string, normalizes bare domains to HTTPS, and rejects non-HTTP(S) schemes.
- Employee rows use `Employee!A:K`: `employee_id, owner_id, name, phone, email, address, designation, notes, status, created_at, updated_at`. Payroll adds `EmployeePayroll!A:G`, `EmployeePayrollEntries!A:L`, `EmployeePayrollStates!A:H` for finalized/open month locks, and append-only `EmployeePayrollActivity!A:J` audit events. Attendance adds `EmployeeAttendance!A:G` and append-only `EmployeeAttendanceActivity!A:J`. All rows are owner-scoped. Attendance statuses are `present, absent, half_day, paid_leave, unpaid_leave`; manager edits are limited to the most recent 10 Asia/Kolkata calendar days including today, are audited, and never affect payroll. Advance recovery cannot precede its issue month and unpaid recovery carries into the next available salary month. Employees with payroll history cannot be deleted; set them inactive instead. Inactive employees retain history but cannot create a new salary month or attendance row. Statutory payroll and employee self-service are absent.
- Business logos accept JPEG, PNG, and WebP files up to 500 KB. The browser obtains a five-minute ticket from `GET /api/v1/auth/logo-upload-token`; `/api/blob/upload` verifies it through `POST /api/v1/auth/logo-upload-token/verify` because the Render session cookie is unavailable to Vercel. Only the resulting Blob URL is saved in `logo_url`.
- New dates use `Asia/Kolkata`; the active draft uses browser `sessionStorage`.
- Preserve `credentials: 'include'` on frontend requests.
- CORS must allow PATCH for client, document, payment, and admin status updates.
- Production frontend API calls use Vercel's same-origin `/api` rewrite to the Render service; preserve `credentials: 'include'`. This makes the signed session cookie first-party for iPadOS browsers. The Vercel `/api/blob/upload` function remains the separate Blob upload authorization path.
- PostHog API telemetry is optional, non-blocking, and excludes request bodies, cookies, query strings, credentials, client data, and quotation content. It disables PostHog IP/GeoIP enrichment and records only parameterized routes, method, status, duration, login username, and a HMAC-pseudonymized authenticated user ID.
- Public share tokens are stored as hashes; public document views are read-only and sanitized. Bill and quotation shares additionally expose `status`, `dueDate`, `invoiceNumber`, `paymentStatus` and the raw `payments` JSON so the share page can render the same Received/Pending summary as the app.
- ShareLinks date columns (`created_at, expires_at, revoked_at, first_viewed_at, last_viewed_at`) are stored in Asia/Kolkata formatted `DD-MM-YYYY HH:MM:SS`. New share links expire 10 minutes after creation; legacy rows without `expires_at` are treated as expiring 10 minutes after `created_at`. Expired or revoked links return `410 Gone`.
- Popup close buttons and click-away go back to the previous page they opened from (never the homepage). Clients and Employees pop-ups open from the dashboard, so their close/back returns to the dashboard.
- PDF downloads use lowercase filenames built from the client name (e.g. `quotation-amit-06sep.pdf`), not the username.
- WhatsApp sharing uses browser-generated `wa.me` draft links; no WhatsApp credentials or automated sending are used. Payment reminders and quote follow-ups (`utils/whatsapp.js`) are drafts the user sends.
- Receivables: `my-app/src/utils/receivables.js` drives the dashboard Needs attention list (overdue / due within 7 days; quotes sent/viewed 5+ days) and ageing buckets. Excludes draft, cancelled and paid bills. UPI: `my-app/src/utils/upi.js` builds `upi://pay` links and lazily loads `qrcode` for QR images on bill PDFs and bill share pages when the profile has a UPI ID and a balance is owed.

## Configuration

Backend (in `blackbox-api`, every name starts with `QUOTIFY_` except `PORT`): `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_FILE` or `GOOGLE_SERVICE_ACCOUNT_JSON`, `AUTH_SESSION_SECRET`, `COOKIE_SECURE`, `CORS_ALLOWED_ORIGINS`, `AUTH_DEBUG`, `PORT`. Optional PostHog telemetry uses backend-only `POSTHOG_API_KEY` and optional self-hosted `POSTHOG_HOST` (hosted default: `https://us.i.posthog.com`). Optional per-tab sheet name overrides: `SHEET_TAB_USERS`, `SHEET_TAB_EMPLOYEES`, `SHEET_TAB_EMPLOYEE_PAYROLL`, `SHEET_TAB_EMPLOYEE_PAYROLL_ENTRIES`, `SHEET_TAB_EMPLOYEE_PAYROLL_STATES`, `SHEET_TAB_EMPLOYEE_PAYROLL_ACTIVITY`, `SHEET_TAB_SHARELINKS`, `SHEET_TAB_BUSINESS_PROFILES`. `SHEET_TAB_QUOTATIONS`, `SHEET_TAB_BILLS`, and `SHEET_TAB_CLIENTS` exist in config but currently have no effect, because those repositories hard-code their ranges (see `docs/KNOWN-ISSUES.md`). Backend loads `blackbox-api/apps/quotify/.env` (copy from `.env.example`), but existing environment variables take precedence over `.env`.

Attendance tab overrides are `SHEET_TAB_EMPLOYEE_ATTENDANCE` and `SHEET_TAB_EMPLOYEE_ATTENDANCE_ACTIVITY`.

Google sign-in: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URL`, `OAUTH_FRONTEND_URL`, optional `GOOGLE_ALLOWED_DOMAINS`. Partner sign-in needs no settings; optional `PARTNERS_JSON` and `SHEET_TAB_PARTNER_LINKS`.

Frontend: optional `REACT_APP_ENV` (`local`, `development`, `production`). Vercel requires `BLOB_READ_WRITE_TOKEN` for logo uploads; Vercel creates it when the Blob store is connected. `QUOTIFY_API_URL` optionally overrides the backend URL used by the upload authorization function.

The service account needs Editor access to the spreadsheet for saved records and user administration. Keep `.env` and service-account files out of source control.

## Guardrails

- Do not claim or implement admin/user-management features without checking that routes, handlers, and components exist in this checkout.
- Preserve the existing `Quotations` column order and `items_json` compatibility.
- Preserve the `Bills!A:Q` column order and `items_json` compatibility.
- Preserve appended quotation/bill metadata positions and tolerate legacy rows without appended columns.
- Preserve the `BusinessProfiles!A:J` column order; never store image data in the sheet.
- Both PDF types use profile branding, omit unavailable footer details, and fall back to the business name for missing/failed logos. Footer icons and wrapped text blocks share a vertical center across all columns. The client-details panel orders Client, Phone, Project, Address; Address is the rightmost and widest column. Keep wrapping, continuation headers/footers, final-page totals, numbering, and client-based filenames. Partially paid, non-cancelled documents show a theme-colored Payment Summary card (blue for bills, green for quotations): Partially Paid badge, Subtotal, optional GST, Total Due, Amount Received, and Balance Due; values come from the shared payment helpers. Other documents show ordinary totals without received/balance rows. PDF redesigns and the website field were implemented without tests/builds/rendered verification at the user's request; do not imply they were verified.
- Reuse the shared UI primitives: close/plus buttons go through `IconButton`, preview export pills through `ActionButton` with `color-*` classes, modal headers through `ModalHeader`. Do not reintroduce hand-rolled `x` buttons.
- For multi-user work, keep server-side owner enforcement and make browser draft state user-scoped; never rely on frontend hiding alone.
- Local: `http://localhost:3000` frontend, `http://localhost:8080/quotify` backend; local cookies require `COOKIE_SECURE=false`.

## Checks

```text
cd my-app && npm test
cd my-app && npm run build
cd ../blackbox-api && go test ./apps/quotify/...
```

For a noninteractive frontend test run, use `npm test -- --watchAll=false --runInBand`. Metadata compatibility tests are in `blackbox-api/apps/quotify/internal/handlers/document_metadata_test.go` and `my-app/src/utils/quotation.test.js`; client selection and status controls have component tests beside their implementations.
