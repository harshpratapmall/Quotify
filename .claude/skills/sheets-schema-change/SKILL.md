---
name: sheets-schema-change
description: Safely add a Google Sheets tab or column (the app's database) in Business Desk, or change what a column stores. Use before touching schema.go, any fromRow/toRow mapper, hard-coded ranges like "Quotations!A2:Z", or when a feature needs a new persisted field on quotations, bills, clients, employees, payroll, attendance, share links, users, or business profiles.
---

# Google Sheets schema change

The spreadsheet is production data edited by real businesses. Breaking compatibility corrupts or hides their records. Changes are append-only.

## Hard rules

1. **Never reorder, insert, rename, or remove existing columns.** Append new columns on the right only.
2. **Legacy rows must still parse.** Rows written before the change are shorter, so reads must return `""` or the default for missing cells, never panic.
3. **Omitted versus empty.** An API client that doesn't send the new field must not wipe it. Bind as `*string` (or preserve from `existing`) and clear only on an explicit `""`.
4. **Never store image or binary data in a cell.** Store URLs (see `logo_url`).
5. Protected orders: `Quotations!A:Q`, `Bills!A:Q`, `BusinessProfiles!A:J`, `Users!A:J`, and existing appended metadata positions (AGENTS.md "Current Contracts").

## Add a column

### Registry tables (Users, Employee*, ShareLinks, BusinessProfiles)
- Append the column name to the slice in `backend-go/internal/sheets/schema.go`. Ranges widen automatically.
- Read with `cells.get("new_col")`, which already returns `""` for short rows. Write it in the `buildRow` switch.

### Positional tables (Quotations A:Z, Bills A:X, Clients A:J) — careful
- Add the field to the struct with a camelCase `json` tag, plus `omitempty` for metadata.
- `fromRow`: read with the bounds-checked `get(i)` at the new index.
- `toRow`: append the value at the matching position.
- **Widen every hard-coded range** in that file. Grep for the old last letter, e.g. `grep -n 'A2:Z\|A:Z\|Z%d' internal/sheets/quotations.go`. Missing one silently truncates writes.
- Append the name to the matching column slice in `schema.go`. For these tabs it's documentation, but keep it accurate.
- Consider moving the repo to the registry instead (see `docs/KNOWN-ISSUES.md` #1); ask the user first, as that's a larger change.

### Then, in both cases
- Handlers: preserve the field on update when omitted. If the field is mirrored inside `items_json`, server columns win on reopen (`parseSavedQuotationPayload` in `my-app/src/utils/quotation.js`).
- Tests: add a fixture for a legacy row without the column and a round-trip test with it (pattern: `sheets/quotations_test.go`, `handlers/document_metadata_test.go`).

## Add a tab

- Declare `xTable = Table{Name: tableName("TabName", config.SheetTabX()), Columns: xColumns}` in `schema.go`.
- Add `SheetTabX()` to `internal/config/config.go` (env `SHEET_TAB_X`).
- Include an owner column (`owner_id`) unless the table is global, and filter on it in every read.
- Audit or activity tabs are append-only. Never update or delete their rows.

## Tell the user (required in the final summary)

- The exact header cells to add in the live spreadsheet, e.g. "add `website` in `BusinessProfiles!K1`" or "create tab `X` with row 1: a, b, c".
- New `SHEET_TAB_*` env vars, if any.
- Deploy the backend before any frontend that sends the field.

## Docs to update

Root README "Google Sheets" section, AGENTS.md "Current Contracts" + Configuration, `backend-go/README.md` persistence list, `docs/ARCHITECTURE.md` data-model table.
