# Seeker

Seeker is Bayesforce's analytics application: questions, reports, investigations, monitors, knowledge, a governed data catalog, and SQL. The frontend uses Svelte 5 / TypeScript, Instrument Sans, and the shared Bayesforce UI package. The FastAPI scaffold is not yet connected to these workflows.

The application currently runs against external JSON fixtures. SQL executes read-only in cancellable browser workers. Workspace edits, revisions, reference imports, comments, and configuration persist locally. Backend-only services are identified in the relevant configuration screens.

## Development

Requires Node.js 24.16.0 and pnpm 11.23.0. Authenticate with GitHub Packages for `@bayesforce/ui` (`read:packages`) before installing.

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm dev --host 127.0.0.1
```

Routes: `/`, `/questions`, `/reports`, `/investigations`, `/monitors`, `/library`, `/knowledge`, `/data`, `/studio`, `/settings`, `/trash`. `⌘/Ctrl K` searches the workspace; `⌘/Ctrl Enter` runs SQL. The workspace switcher selects the internal or client fixture. Settings → Profile has a temporary role preview for verifying disabled controls.

`docker compose up --build` serves the frontend at `http://localhost:8080` and the API scaffold at `http://localhost:8000/api`. Stop with `docker compose down`. The Docker build also needs package registry authentication; see the frontend Dockerfile's secret mount.

## Backend wiring

Set `VITE_SEEKER_API_URL` at frontend build time. The typed HTTP adapter is ready for the documented service contracts; those endpoints still need backend implementation. Identity, authorization, live source adapters, AI planning, ingestion, scheduled jobs, delivery, billing, and managed infrastructure are not provided by local browser persistence.

- [Application design and workflows](docs/product-design/index.md)
- [Complete feature coverage map](docs/product-design/feature-coverage.md)
- [Architecture](docs/system-design/index.md)
- [HTTP contracts and service responsibilities](docs/system-design/frontend-adapters.md)

## Validation

```sh
cd frontend
pnpm check
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

The browser suite runs against the production build and covers SQL correctness and cancellation, report review and restoration, question evidence and corrections, investigation handoff, monitor safeguards, knowledge approval/recovery, reference imports, workspace isolation, persistence, mobile layout, and automated accessibility. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use an installed Chromium.
