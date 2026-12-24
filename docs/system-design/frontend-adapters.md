# Frontend adapters and backend integration

## Selecting an adapter

Without `VITE_SEEKER_API_URL`, Seeker fetches the fixtures in `frontend/static/fixtures` and persists edits under `seeker.platform.v3`. Set the environment variable at build time to use the HTTP repository, query service, question planner, and drafting service:

```sh
VITE_SEEKER_API_URL=https://api.example.com/api pnpm build
```

HTTP calls include session credentials. Do not expose source credentials, OIDC secrets, API signing secrets, or delivery credentials in a browser build. SQL connection forms currently save configuration drafts; their password field is transient and intentionally not included in the stored artifact. Provisioning a real source needs a separate authenticated server workflow.

## Contracts

The authoritative TypeScript definitions are in `frontend/src/lib/platform/contracts.ts`. Artifact IDs and workspace IDs are opaque identifiers. Every artifact includes workspace, type, owner, collection, status, version, timestamps, scope, effective dates, dependencies, comments, revisions, and type-specific configuration. Structured backend resources can be mapped to this view contract rather than using one database table.

| Method and path | Request | Response |
| --- | --- | --- |
| `GET /workspace-state` | Session | Authorized `WorkspaceState`; omit unauthorized workspaces and records |
| `PUT /workspaces/:workspace/artifacts/:id` | `{ artifact, expectedVersion, reason }` | Saved `Artifact` with new version; `409` on conflict |
| `DELETE /artifacts/:id` | `{ expectedVersion }` | `204`; soft deletion with policy checks |
| `PUT /workspaces/:workspace/collections/:id` | `Collection` | `204` |
| `PUT /members/:id` | `Member` including explicit workspace membership/roles | `204` |
| `PUT /workspaces/:workspace/settings` | `WorkspaceSettings` | `204` |
| `GET /workspaces/:workspace/catalog` | Session | `WarehouseFixture`-shaped catalog view; production need not include rows |
| `POST /workspaces/:workspace/queries/run` | `{ sql, parameters, rowLimit, timeoutMs }` | `QueryResult` with columns, values, duration, source SQL, snapshot timestamp, truncation |
| `POST /workspaces/:workspace/questions/plan` | `{ question, previousSql?, workspaceId }` | `AnswerPlan`: SQL, chart, axes, currency, citation IDs, method, caveat |
| `POST /workspaces/:workspace/drafts` | `{ kind, name, prompt, metricId?, templateId? }` | Unpublished `Artifact` for analyst review |
| `PUT /runs/:id` | `Run` | `204`; the server must verify/create execution evidence itself |
| `POST /notifications/:id/read` | Session | `204` |

Non-success JSON responses may include `{ message: string }`. The repository surfaces that message; `409` receives a specific conflict error. Do not trust client-reported role, workspace, actor, approval, SQL safety, execution evidence, or recipient authorization. The browser's role preview is only a local UI testing aid.

## Working local workflows

- Workspace-scoped lists, command search, catalogs, SQL results, reference tables, cache selection, notifications, and exports.
- Computed overview/report values; saved SQL questions; compatible template follow-ups; citations; correction proposals; comments; favorites and collections.
- Report block editing, stored filter defaults, duplicate/archive/restore, review/publication, full definition snapshots, sharing-policy drafts, and scoped CSV export.
- Schema/record inspection, sorting, search, pagination, column display/order, SQL parameters, formatting, query plans, execution history, cancellation, truncation, and visualization settings.
- Text/Markdown imports; knowledge review, scopes, provenance, effective/recorded dates, history, restore, and direct dependency review flags.
- Manual monitor checks against numeric metrics and support queries; conditions, baselines, rule settings, persistence declarations, critical snooze protection, run history, investigation comments/handoff/disposition.
- Workspace settings, membership/invitation drafts, groups, permission configuration, OIDC configuration, delivery schedules and payload previews, audit view, usage counters, scoped backups, and diagnostics.

## Service-owned behavior

- **Identity and isolation:** OIDC sign-in, session lifecycle, tenant/source/table/row/column grants, scoped retrieval, client membership, private drafts, secure sharing, and server-side export authorization. All browser gates require server enforcement.
- **Execution:** warehouse adapter qualification, encrypted network access, SQL authorization and validation, cancellation of remote jobs, scan/cost estimates, permission/version/parameter-aware cache keys, progressive server pagination, and immutable run evidence. The local worker pool has two slots; the configured concurrency limit is a server policy draft.
- **Planning:** ambiguity resolution, open-ended language understanding, generated model/report/chart/monitor drafts, SQL repair/explanation, evaluated playbooks, and evidence-linked narratives. Local templates are deliberately bounded and labeled.
- **Monitoring and delivery:** durable schedules, watermark windows, consecutive-window persistence, deduplication, case creation/escalation, recovery/reopening, reserved critical-check budgets, job identity, recipient rechecks, signed webhooks, retries, idempotency, Slack/email delivery, and delivery audit. A manual local check records its observed condition; it does not simulate background execution or send a notification.
- **Knowledge:** PDF/DOCX extraction, the first native connector, source revision ingestion, distinct canonical records/indexes, temporal applicability, conflict reconciliation, regression evaluation, transitive invalidation, access/deletion propagation, and retention. Local upload approval is a UI workflow, not a completed ingestion/indexing service.
- **Operations:** billing/entitlements, managed hosting, encrypted backups, restore drills, security/authentication audit, subprocessors, support commitments, and authorized expiring download URLs. Local exports are direct browser downloads without server link expiry.

The separate [feature map](../product-design/feature-coverage.md) records these boundaries per source feature. Do not treat configuration screens or local fixture workflows as evidence that these services already exist.
