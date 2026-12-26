# my-app — Claude Context

React 19 on Create React App (`react-scripts` 5), plain JavaScript, no TypeScript, no router library, no state library, no CSS framework. jsPDF + AutoTable load on demand for PDFs. Vercel hosts it; `api/blob-upload.js` is the only serverless function.

## Routing (hand-rolled)

- `hooks/useAppRouter.js` wraps `history.pushState` + `popstate` and returns `{ pathname, navigate, goBack }`.
- Route constants are in `config/routes.js` (`APP_ROUTES`). Add new paths there; never hard-code path strings in components.
- `App.js` decides what renders:
  1. `/share/:token` → `PublicShare` (no auth)
  2. auth `checking` → nothing; unauthenticated → `LoginScreen`
  3. admin role → `AdminUsers` only (every other path redirects to `/admin/users`)
  4. `/business-profile` → `BusinessProfile` (full page)
  5. `/employees/:id` → `EmployeeProfile` (full page, not an overlay)
  6. otherwise → `Dashboard` plus **all overlays rendered at once**: `Clients`, `Employees`, `DocumentLibraryModal`, `QuotationWorkspaceModal`, `QuotationPreviewModal`. **Each overlay returns `null` unless `pathname` matches its route.** Follow this pattern for new pop-ups.
  Items 4–6 render inside `AppShell` (top bar, sidebar, phone bottom nav); the overlays render beside it.
- Closing a pop-up calls `goBack()` (history back), so it returns to wherever it was opened from. Clients and Employees close to the dashboard.

## State ownership

- `App.js` owns the active document editor state: `quotation`, `items`, `includeGst`, `gstRate`, `activeQuotationId`, `documentType`, `saveStatus`, plus session, `businessProfile`, and the saved document lists (via `hooks/useSavedDocuments.js`: `upsertDocument`, `replaceDocument`, `removeDocument`). These are passed down as props; there is no context.
- The draft autosaves to `sessionStorage`, keyed per user and per doc type (`utils/storage.js`).
- Feature areas that don't touch the editor (Clients, Employees, EmployeeProfile, BusinessProfile, AdminUsers) **fetch and hold their own state** through their service module. Prefer this for new self-contained features rather than growing `App.js`.
- "quotation" naming is historical: `quotation`, `activeQuotationId`, `saveQuotation`, and `downloadQuotationPdf` all handle bills too. Use `documentType` and `documentCopy(type)` (`config/documents.js`) for labels.

## API calls

- Every call goes through `services/apiClient.js`: `request`, `requestJson` → `{ response, data }`, `apiRequest(method, path, body)`, `apiList(path)` (returns `[]` on failure). It always sends `credentials: 'include'`, which must be preserved.
- Add one service module per backend resource in `services/` that exports small path-building functions. Components check `response.ok` and surface `data?.error || 'Fallback sentence.'`.
- `config/api.js`: localhost → `http://localhost:8080/quotify`; hosted → same-origin `''`, proxied by `vercel.json` to Render.

## UI conventions

- Use the shared primitives; don't hand-roll replacements:
  - `IconButton` for every icon-only button (close, plus, delete, edit). Icons come from `ActionIcon` `type` names; add new SVG paths there.
  - `ActionButton` for labelled coloured pills, using `color-*` classes.
  - `ModalOverlay` for backdrop, click-away, and `role="dialog"`. `ModalHeader` for modal titles. `WorkspaceControls` for the back/plus/close cluster. `SaveStatus` for the single status line.
- Styling: one global `App.css` (~2.9k lines) plus `index.css`. The **design-system layer at the end of App.css** ("Design system (2026-12 refresh)") is authoritative: it overrides the legacy rules above it. Use its tokens (`--ink`, `--ink-2`, `--muted`, `--line`, `--surface*`, `--q*` quotation green, `--b*` bill blue, `--danger`, `--warn`, `--radius*`, `--shadow*`) and `--accent`/`--accent-soft`, which switch to blue inside `.bill`, `.bill-workspace`, `.bill-preview-modal`, `.bill-document`. Font is Inter. Building blocks: `.page` + `.page-header`, `.panel` + `.panel-heading`, `.stat-grid`/`.stat-tile tone-*`, `.avatar`, `.directory-toolbar`, `.record-row-info`. Legacy rules often use element selectors (`.x span`), so new rules may need a second class to win. Phones (≤760px) turn pop-ups into full-screen sheets. Quotations are themed green and bills blue. Add new feature CSS inside the design-system layer (or after it), using the tokens, with a `@media (max-width: 760px)` / `640px` rule for mobile. iPad and phone use matters.
- Money: on screen, use `currency()` in `utils/formatters.js` (`₹`, en-IN). In PDFs (`documentPdf.js`, `payrollPdf.js`), use `Rs.`, because jsPDF's built-in Helvetica can't render `₹`. EmployeeProfile also uses a local `Rs.` `money()` helper.
- Dates: business dates are Asia/Kolkata `YYYY-MM-DD` (`getTodayDate` in `config/quotation.js`). Months are `YYYY-MM`.
- Payment UI: use `parsePayments` + `getPaymentSummary` from `utils/payments.js`. Show the payment panel or summary only when `paymentStatus === 'partially_paid'` and status is not `cancelled`.
- Analytics: `trackAction(ANALYTICS_EVENTS.x, data)` (Vercel Analytics). Never include client names, amounts, or other personal data in event data.
- Existing feature components (Employees, EmployeeProfile, Clients) are written as dense, very long single-line JSX. When editing them, keep edits local; don't reformat whole files in a feature change.

## Tests

Jest + React Testing Library via `react-scripts test`. Run `npm test -- --watchAll=false --runInBand` (requires `npm install`; `node_modules` is not committed).

- Component tests mock the service module: `jest.mock('../services/employees', () => ({ ... }))`, then assert on roles and text. See `Employees.test.js` and `ClientSelector.test.js`.
- `App.test.js` mocks `global.fetch` with `{ ok, text: async () => JSON }`. `apiClient` prefers `response.text()`.
- `setupTests.js` already mocks `@vercel/analytics` and `@vercel/blob/client`.
- Pure helpers (`utils/*.test.js`) are the cheapest place to test logic; extract logic there.

## PDFs

`utils/pdf.js` → dynamic `import('./documentPdf')` → `generateDocumentPdf(options)` returns `{ pdf, filename }`. The filename is lowercase and built from the client name. `utils/payrollPdf.js` handles payslips and payroll summaries. PDF layout rules (footer alignment, Payment Summary card, column order) are in AGENTS.md Guardrails. Layout has never been visually verified, so check a real download when you change it.
