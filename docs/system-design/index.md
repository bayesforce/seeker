# Seeker system design

The frontend is a statically prerendered SvelteKit application using Svelte 5 and TypeScript. Thin routes compose application pages in `frontend/src/lib/platform/pages`. `AppShell.svelte` supplies the shared workspace context, navigation, command search, notifications, editor dialogs, and inspector. Instrument Sans is self-hosted; the shared Bayesforce package supplies icons and the established CodeMirror editor.

Domain records and service interfaces live in `platform/contracts.ts`. `repository.ts` selects the browser fixture repository or the HTTP repository from `VITE_SEEKER_API_URL`. `queries.ts` does the same for query execution and the catalog. UI components do not seed warehouse rows or maintain their own copies of mock datasets.

External JSON fixtures in `frontend/static/fixtures` contain workspace records, users, sources, reports, knowledge, run history, separate workspace warehouse snapshots, and supported question templates. Local writes use a versioned browser key. Writes use optimistic versions and preserve revision snapshots. Comments are tied to revisions. The repository records local changes and executions in the audit list. Storage errors and conflicting saves return visible errors.

SQL executes in a two-slot worker pool. Each worker lazily initializes the selected workspace's SQLite database, attaches its schemas, registers approved CSV references, enables `query_only`, and evaluates the first statement. Parameter values are bound. Row limits cap results; running jobs have runtime limits and can be cancelled by terminating their worker. Jobs waiting in the queue can also be removed. Separate source snapshots and cache keys prevent accidental reuse of another workspace's local database. This is fixture isolation, not production authorization.

Query results render as text. CSV cells quote delimiters and neutralize string values that spreadsheet software could interpret as formulas. Point inspection safely quotes identifiers and values, including nulls and embedded quotes. CSV imports validate headers, row widths, size, and count, then require review before becoming queryable references. They are not registered as live monitoring adapters.

Report definitions retain SQL and visualization configuration, rather than rendered snapshots. Definitions, reports, monitors, comments, and revisions share a typed record contract. Restoring a revision preserves current history and creates a new review version. Upstream changes flag directly linked trusted records for review. Server integration must supply transitive revalidation, historical evidence retention, and durable deletion/access-change propagation.

The existing FastAPI scaffold remains unchanged. It does not yet implement the frontend's workspace contracts. See [frontend adapters](frontend-adapters.md) for endpoint shapes, authorization responsibilities, and service dependencies.
