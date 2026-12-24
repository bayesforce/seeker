<script lang="ts">
  import { page } from '$app/state';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { warehouseCatalog, clearCatalog, runQuery } from '../queries';
  import { parseCsv } from '../actions';
  import {
    type WarehouseFixture,
    type WarehouseTable,
    type QueryResult,
    type Kind
  } from '../contracts';
  import { csv, date, icons } from '../presentation';
  import ArtifactTable from '../ui/ArtifactTable.svelte';
  import ResultsTable from '../ui/ResultsTable.svelte';
  import Status from '../ui/Status.svelte';
  const app = useApp();
  let view = $state('Sources'),
    catalog = $state<WarehouseFixture | null>(null),
    tableId = $state(''),
    search = $state(''),
    recordSearch = $state(''),
    error = $state(''),
    result = $state<QueryResult | null>(null),
    hidden = $state<string[]>([]),
    order = $state<string[]>([]),
    meta = $state(false),
    reload = $state(0),
    fileInput: HTMLInputElement;
  const selected = $derived(app.find(page.url.searchParams.get('id')));
  const references = $derived(
    app
      .list('source')
      .filter(
        (s) =>
          ['Approved', 'Active'].includes(s.status) &&
          typeof s.properties.referenceTable === 'string'
      )
      .map((s) => JSON.parse(String(s.properties.referenceTable)) as WarehouseTable)
  );
  const tables = $derived([...(catalog?.tables ?? []), ...references]);
  const table = $derived(tables.find((t) => `${t.schema}.${t.name}` === tableId));
  const display = $derived(
    result
      ? {
          columns: order.filter((c) => !hidden.includes(c)),
          values: result.values.map((row) =>
            order.filter((c) => !hidden.includes(c)).map((col) => row[result!.columns.indexOf(col)])
          )
        }
      : null
  );
  $effect(() => {
    const workspaceId = app.workspaceId;
    reload;
    catalog = null;
    error = '';
    let live = true;
    warehouseCatalog(workspaceId)
      .then((data) => {
        if (live) catalog = data;
      })
      .catch((cause) => {
        if (live) error = cause.message;
      });
    return () => {
      live = false;
    };
  });
  $effect(() => {
    const target = selected;
    if (target && ['model', 'metric', 'segment'].includes(target.kind)) {
      view = target.kind === 'model' ? 'Models' : target.kind === 'metric' ? 'Metrics' : 'Segments';
      app.selectedId = target.id;
    } else if (target?.kind === 'source') view = 'Sources';
  });
  $effect(() => {
    if (!table) return;
    const sql = `SELECT * FROM "${table.schema}"."${table.name}"`;
    const controller = new AbortController();
    result = null;
    hidden = [];
    order = table.columns.map(([name]) => name);
    recordSearch = '';
    runQuery(
      { workspaceId: app.workspaceId, sql, signal: controller.signal },
      app.state?.settings[app.workspaceId].rowLimit ?? 1000
    )
      .then((data) => (result = data))
      .catch((cause) => {
        if (!controller.signal.aborted) error = cause.message;
      });
    return () => controller.abort();
  });
  async function importReference(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    error = '';
    try {
      if (file.size > 5_000_000) throw new Error('Reference files must be smaller than 5 MB.');
      const data = parseCsv(await file.text());
      const base = file.name
        .replace(/\.csv$/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_');
      const name = 'ref_' + (base || 'import') + '_' + crypto.randomUUID().slice(0, 6);
      const artifact = app.blank('source');
      artifact.title = file.name;
      artifact.status = 'In review';
      artifact.description = 'Workspace reference table imported from CSV.';
      const imported: WarehouseTable = {
        schema: 'reference',
        name,
        description: artifact.description,
        grain: 'One row per imported record; confirm uniqueness before joining.',
        owner: artifact.ownerId,
        columns: data.columns.map((name, index) => [
          name,
          data.values.every((row) => row[index] === null || typeof row[index] === 'number')
            ? 'REAL'
            : 'TEXT'
        ]),
        rows: data.values
      };
      artifact.properties = {
        engine: 'CSV',
        filename: file.name,
        rows: data.values.length,
        referenceTable: JSON.stringify(imported)
      };
      const saved = await app.save(artifact, 'CSV reference imported');
      app.selectedId = saved.id;
      view = 'Sources';
      app.notify(`${data.values.length.toLocaleString()} reference records imported for review`);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Import failed.';
    }
    fileInput.value = '';
  }
  function openSql() {
    if (!table) return;
    app.sql = `SELECT *\nFROM "${table.schema}"."${table.name}"\nLIMIT 100;`;
    app.queryName = table.name;
    location.href = '/studio';
  }
  async function sqlTable() {
    if (!table) return;
    app.sql = `SELECT *\nFROM "${table.schema}"."${table.name}"\nLIMIT 100;`;
    app.queryName = table.name;
    const { goto } = await import('$app/navigation');
    await goto('/studio');
  }
  function moveColumn(index: number, direction: number) {
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    const copy = [...order];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    order = copy;
  }
</script>

<div class="page data-page">
  <div class="page-heading">
    <div class="heading-title"><h1>Data</h1></div>
    <div class="page-actions">
      <input
        type="file"
        accept=".csv,text/csv"
        hidden
        bind:this={fileInput}
        onchange={importReference}
      /><button class="btn" disabled={!app.canEdit} onclick={() => fileInput.click()}>
        <Icon name="Upload" size={14} />Import CSV
      </button><button
        class="btn primary"
        disabled={!app.canAdmin}
        onclick={() => app.create('source')}
      >
        <Icon name="Add" size={14} />Add source
      </button>
    </div>
  </div>
  <div class="tabs">
    {#each ['Sources', 'Tables', 'Models', 'Metrics', 'Segments'] as name}<button
        class:active={view === name}
        onclick={() => {
          view = name;
          error = '';
        }}
      >
        {name}<span class="tab-count">
          {name === 'Tables'
            ? tables.length
            : app.list(
                (name === 'Sources'
                  ? 'source'
                  : name === 'Models'
                    ? 'model'
                    : name === 'Metrics'
                      ? 'metric'
                      : 'segment') as Kind
              ).length}
        </span>
      </button>{/each}
  </div>
  {#if error}<p class="inline-error data-error" role="alert">{error}</p>{/if}
  {#if view === 'Sources'}<div class="source-list">
      {#each app.list('source') as source}<section class="panel source-card">
          <div class="source-top">
            <span class="source-icon"><Icon name="Database" size={25} /></span>
            <div>
              <h2>{source.title}</h2>
              <p>
                {String(source.properties.engine ?? 'SQL source')} · {source.properties
                  .referenceTable
                  ? String(source.properties.rows) + ' records'
                  : 'Read-only'}
              </p>
            </div>
            <Status value={source.status} /><button
              class="icon-button"
              aria-label={`${source.title} settings`}
              onclick={() => (app.selectedId = source.id)}
            >
              <Icon name="Settings" size={18} />
            </button>
          </div>
          <div class="source-body">
            <div>
              <span>Tables</span><strong>
                {source.properties.engine === 'CSV' ? 1 : (catalog?.tables.length ?? '—')}
              </strong>
            </div>
            <div>
              <span>Last snapshot</span><strong>
                {catalog ? date(catalog.snapshotAt, true) : 'Not synced'}
              </strong>
            </div>
            <div><span>Owner</span><strong>{app.member(source.ownerId)?.name}</strong></div>
          </div>
          <footer>
            <button
              class="btn subtle"
              onclick={() => {
                view = 'Tables';
                if (source.properties.referenceTable) {
                  const t = JSON.parse(String(source.properties.referenceTable)) as WarehouseTable;
                  tableId = t.schema + '.' + t.name;
                } else tableId = 'public.sales_orders';
              }}
            >
              <Icon name="Table" size={14} />Browse tables
            </button><button
              class="btn subtle"
              disabled={!app.canAdmin}
              onclick={() => app.edit(source)}
            >
              Connection settings<Icon name="ChevronRight" size={13} />
            </button>
          </footer>
        </section>{/each}
    </div>
  {:else if view === 'Tables'}<div class="data-browser">
      <aside class="table-browser">
        <label class="search-field">
          <Icon name="Search" size={15} /><input
            bind:value={search}
            placeholder="Find a table…"
            aria-label="Search catalog"
          />
        </label>
        <div class="schema-heading">
          <span>Catalog</span><button
            class="icon-button"
            aria-label="Refresh catalog"
            onclick={() => {
              clearCatalog(app.workspaceId);
              reload++;
            }}
          >
            <Icon name="Refresh" size={13} />
          </button>
        </div>
        {#each [...new Set(tables.map((t) => t.schema))] as schema}<details open>
            <summary>
              {schema}<span>{tables.filter((t) => t.schema === schema).length}</span>
            </summary>{#each tables.filter((t) => t.schema === schema && (t.name + ' ' + t.columns
                    .map((c) => c[0])
                    .join(' '))
                  .toLowerCase()
                  .includes(search.toLowerCase())) as entry}<button
                class:active={tableId === entry.schema + '.' + entry.name}
                onclick={() => {
                  tableId = entry.schema + '.' + entry.name;
                  error = '';
                }}
              >
                <Icon name="Table" size={14} /><span>{entry.name}</span><small>
                  {entry.rows.length.toLocaleString()}
                </small>
              </button>{/each}
          </details>{/each}
      </aside>
      <section class="records-browser">
        {#if table}<header>
            <div>
              <h2><Icon name="Table" size={17} />{table.name}</h2>
              <span>{table.schema} · {table.rows.length.toLocaleString()} records</span>
            </div>
            <div class="page-actions">
              <button class="btn" onclick={() => (meta = !meta)} aria-pressed={meta}>
                <Icon name="InfoCircle" size={14} />Metadata
              </button><button class="btn" onclick={sqlTable}>
                <Icon name="Terminal" size={14} />SQL
              </button>
            </div>
          </header>
          {#if meta}<div class="catalog-meta">
              <p>{table.description}</p>
              <dl>
                <dt>Grain</dt>
                <dd>{table.grain}</dd>
                <dt>Owner</dt>
                <dd>{app.member(table.owner)?.name ?? table.owner}</dd>
                <dt>Snapshot</dt>
                <dd>{catalog ? date(catalog.snapshotAt, true) : 'Imported reference'}</dd>
                <dt>Dependencies</dt>
                <dd>
                  {app
                    .list()
                    .filter((a) => a.sql.includes(table.name))
                    .map((a) => a.title)
                    .join(', ') || 'None linked'}
                </dd>
              </dl>
              <details>
                <summary>Columns and display order</summary>{#each order as col, index}<div
                    class="column-row"
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={!hidden.includes(col)}
                        onchange={(e) =>
                          (hidden = e.currentTarget.checked
                            ? hidden.filter((c) => c !== col)
                            : hidden.length < order.length - 1
                              ? [...hidden, col]
                              : hidden)}
                      /><span>{col}</span><small>
                        {table.columns.find((c) => c[0] === col)?.[1]}
                      </small>
                    </label><button
                      class="icon-button"
                      aria-label={`Move ${col} left`}
                      disabled={index === 0}
                      onclick={() => moveColumn(index, -1)}
                    >
                      <Icon name="ArrowUp" size={12} />
                    </button><button
                      class="icon-button"
                      aria-label={`Move ${col} right`}
                      disabled={index === order.length - 1}
                      onclick={() => moveColumn(index, 1)}
                    >
                      <Icon name="ArrowDown" size={12} />
                    </button>
                  </div>{/each}
              </details>
            </div>{/if}
          <div class="records-toolbar">
            <label class="search-field">
              <Icon name="Search" size={14} /><input
                bind:value={recordSearch}
                aria-label="Filter table records"
                placeholder="Filter loaded records…"
              />
            </label><span>
              {result
                ? `${result.values.length.toLocaleString()} loaded${result.truncated ? ' · row limit reached' : ''}`
                : 'Loading…'}
            </span><button
              class="icon-button"
              aria-label="Export table CSV"
              disabled={!display}
              onclick={() => {
                if (display) csv(display.columns, display.values, table.name + '.csv');
              }}
            >
              <Icon name="Download" size={16} />
            </button>
          </div>
          <div class="records-table">
            {#if display}<ResultsTable
                result={display}
                search={recordSearch}
                pageSize={20}
              />{:else}<div class="empty-state" role="status">Loading records…</div>{/if}
          </div>{:else}<div class="empty-state">
            <Icon name="Table" size={26} />
            <h2>Select a table</h2>
            <p>{tables.length} tables available in this workspace.</p>
            <button
              class="btn"
              onclick={() => (tableId = tables[0] ? tables[0].schema + '.' + tables[0].name : '')}
            >
              Open first table
            </button>
          </div>{/if}
      </section>
    </div>
  {:else}{@const kind = (
      view === 'Models' ? 'model' : view === 'Metrics' ? 'metric' : 'segment'
    ) as Kind}
    <div class="toolbar">
      <label class="search-field">
        <Icon name="Search" size={16} /><input
          aria-label={`Search ${view.toLowerCase()}`}
          bind:value={search}
          placeholder={`Search ${view.toLowerCase()}…`}
        />
      </label><span class="toolbar-end">
        {#if kind === 'model'}<button
            class="btn"
            disabled={!app.canEdit}
            onclick={() => (app.draftKind = 'model')}
          >
            Draft from request
          </button>{/if}<button
          class="btn"
          disabled={!app.canEdit}
          onclick={() => app.create(kind)}
        >
          <Icon name="Add" size={14} />New {kind}
        </button>
      </span>
    </div>
    <ArtifactTable
      items={app.list(kind).filter((a) => a.title.toLowerCase().includes(search.toLowerCase()))}
    />{/if}
</div>

<style>
  .data-error {
    margin-bottom: 17px;
  }
  .source-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px;
  }
  .source-card {
    overflow: hidden;
  }
  .source-top {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 19px 20px;
  }
  .source-icon {
    width: 43px;
    height: 43px;
    border: 1px solid #e2e7ef;
    border-radius: 9px;
    display: grid;
    place-content: center;
    background: #f8fafd;
    color: #626f82;
  }
  .source-top h2 {
    font-size: 15px;
    font-weight: 550;
  }
  .source-top p {
    font-size: 12px;
    color: var(--muted);
    margin-top: 5px;
  }
  .source-top > :global(.status) {
    margin-left: auto;
  }
  .source-top > .icon-button {
    margin-left: auto;
  }
  .source-body {
    display: grid;
    grid-template-columns: 0.6fr 1.2fr 1fr;
    gap: 16px;
    padding: 13px 20px 22px;
  }
  .source-body span {
    display: block;
    font-size: 12px;
    color: var(--muted);
  }
  .source-body strong {
    display: block;
    margin-top: 7px;
    font-size: 12px;
    font-weight: 500;
  }
  .source-card footer {
    padding: 9px 11px;
    display: flex;
    justify-content: space-between;
    gap: 6px;
    border-top: 1px solid var(--line);
    background: #fcfdff;
  }
  .data-browser {
    display: grid;
    grid-template-columns: 228px minmax(0, 1fr);
    border: 1px solid var(--line);
    border-radius: 9px;
    min-height: 640px;
    background: white;
    overflow: hidden;
  }
  .table-browser {
    border-right: 1px solid var(--line);
    padding: 13px 10px;
    background: #fdfdfe;
  }
  .table-browser .search-field {
    width: 100%;
    min-width: 0;
    height: 33px;
  }
  .schema-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 13px 5px 5px;
    font-size: 12px;
    color: var(--muted);
  }
  .table-browser summary {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 8px;
    font-size: 12px;
    color: var(--muted);
    cursor: pointer;
  }
  .table-browser summary > span {
    margin-left: auto;
  }
  .table-browser details > button {
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
    width: 100%;
    padding: 8px 9px;
    font-size: 12px;
    border-radius: 5px;
    margin-bottom: 2px;
    color: #566274;
  }
  .table-browser details > button:hover {
    background: #f4f6f9;
  }
  .table-browser details > button.active {
    background: #eaf0f7;
    color: #344a68;
  }
  .table-browser button > span {
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .table-browser small {
    font-size: 12px;
    color: var(--muted);
  }
  .records-browser {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .records-browser > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 17px 20px;
    border-bottom: 1px solid var(--line);
  }
  .records-browser > header h2 {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 16px;
    font-weight: 550;
  }
  .records-browser > header > div > span {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-top: 5px;
  }
  .records-toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 11px 16px;
    border-bottom: 1px solid var(--line);
  }
  .records-toolbar .search-field {
    height: 31px;
    width: 220px;
  }
  .records-toolbar > span {
    font-size: 12px;
    color: var(--muted);
    margin-left: auto;
  }
  .records-table {
    max-height: 620px;
    overflow: auto;
    min-height: 400px;
  }
  .catalog-meta {
    border-bottom: 1px solid var(--line);
    background: #fafbfd;
    padding: 16px 20px;
    font-size: 12px;
  }
  .catalog-meta > p {
    line-height: 1.8;
    margin-bottom: 15px;
  }
  .catalog-meta dl {
    display: grid;
    grid-template-columns: 95px 1fr;
    gap: 10px;
    margin: 0;
  }
  .catalog-meta dt {
    color: var(--muted);
  }
  .catalog-meta dd {
    margin: 0;
  }
  .catalog-meta > details {
    margin-top: 16px;
  }
  .catalog-meta summary {
    cursor: pointer;
  }
  .column-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
  }
  .column-row label {
    display: flex;
    align-items: center;
    gap: 9px;
    flex: 1;
  }
  .column-row small {
    color: var(--muted);
    font-size: 12px;
    margin-left: auto;
  }
  .column-row input {
    accent-color: var(--bf-signal-red);
  }
  @media (max-width: 1200px) {
    .source-list {
      grid-template-columns: 1fr;
    }
    .data-browser {
      grid-template-columns: 200px 1fr;
    }
    .records-browser > header {
      flex-wrap: wrap;
      padding: 16px;
    }
    .records-toolbar > span {
      display: none;
    }
  }
  @media (max-width: 650px) {
    .data-browser {
      grid-template-columns: 1fr;
    }
    .table-browser {
      border-right: 0;
      border-bottom: 1px solid var(--line);
      max-height: 240px;
      overflow: auto;
    }
    .table-browser details > button {
      padding: 7px;
    }
    .source-top {
      padding: 17px 15px;
      flex-wrap: wrap;
    }
    .source-top > :global(.status) {
      margin-left: auto;
    }
    .source-body {
      padding: 12px 15px 19px;
      gap: 12px;
    }
    .source-body > div:last-child {
      display: none;
    }
    .source-body {
      grid-template-columns: 1fr 1fr;
    }
    .source-card footer {
      flex-wrap: wrap;
    }
    .records-toolbar {
      padding: 10px;
    }
    .records-toolbar .search-field {
      width: 100%;
    }
    .records-table {
      max-height: 580px;
    }
  }
</style>
