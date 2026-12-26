---
name: sync-docs
description: Update Business Desk documentation (root README, AGENTS.md, blackbox-api/README.md, my-app/README.md, CLAUDE.md files, docs/) so it matches the code after a feature, API, schema, config, or workflow change. Use at the end of any behaviour change or when asked to fix or refresh docs.
---

# Sync docs with code

Project rule (AGENTS.md): update the root README, the affected service READMEs, and AGENTS.md in the same change. Verify each claim against code, and keep implemented UI, API-only support, and missing features clearly separate.

## Which doc owns what

| Change | Update |
| --- | --- |
| New or changed route | Root `README.md` API table (check it against `blackbox-api/apps/quotify/internal/routes/routes.go`), the `blackbox-api/README.md` API notes, and AGENTS.md routing if a new file owns it |
| Sheet tab or column | Root README "Google Sheets", AGENTS.md "Current Contracts", the `blackbox-api/README.md` persistence list, and the `docs/ARCHITECTURE.md` data-model table |
| Env var | AGENTS.md "Configuration", the root README "Local Setup" and "Deployment" sections, the matching `.env.example`, and `blackbox-api/render.yaml` if hosted |
| Status or business rule | AGENTS.md "Current Contracts", the root README behaviour notes, and the `blackbox-api/apps/quotify/CLAUDE.md` domain rules |
| New component, primitive, or frontend pattern | AGENTS.md routing or UI primitives, the `my-app/README.md` responsibilities and important files, and `my-app/CLAUDE.md` if it's a convention |
| Feature intentionally incomplete | The root README "Current Limitations" |
| Fixed a known issue | Delete it from `docs/KNOWN-ISSUES.md` and fix the doc it mentions |

## Checks

1. Compare the API table with the routes:
   ```bash
   grep -oE 'v1\.(GET|POST|PUT|PATCH|DELETE)\("[^"]+"' ../blackbox-api/apps/quotify/internal/routes/routes.go
   grep -oE 'admin\.(GET|POST|PUT|PATCH|DELETE)\("[^"]+"' ../blackbox-api/apps/quotify/internal/routes/routes.go
   ```
   Every route should appear in the README table, and every table row should exist in code.
2. Compare the column lists with `blackbox-api/apps/quotify/internal/sheets/schema.go`.
3. Compare the env vars with `blackbox-api/apps/quotify/internal/config/config.go`:
   ```bash
   grep -oE 'settings\.Get\("[A-Z_]+"' ../blackbox-api/apps/quotify/internal/config/config.go
   ```
4. Grep the docs for words like "not implemented" or "no UI" near the feature you changed, and update any statements that are now false.

## Style

- Keep AGENTS.md operational and short: contracts and file locations, not prose.
- Don't claim verification that didn't happen. If a change shipped untested, say so in the doc (precedent: the PDF redesign notes).
- Write dates as absolute dates (`2026-12-06`), not "recently".
