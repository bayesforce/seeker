<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { CodeEditor, Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { type QueryResult, type WarehouseFixture, type BlockType, reportSql } from '../contracts';
  import { runQuery, warehouseCatalog } from '../queries';
  import { parameters, formatSql } from '../sql';
  import { csv, date, href } from '../presentation';
  import { pointSql } from '../sql';
  import ResultChart from '../ui/ResultChart.svelte';
  import Status from '../ui/Status.svelte';
  const app = useApp();
  let catalog = $state<WarehouseFixture | null>(null),
    search = $state(''),
    schema = $state(true),
    result = $state<QueryResult | null>(null),
    error = $state(''),
    running = $state(false),
    view = $state('Table'),
    type = $state<BlockType>('line'),
    x = $state(''),
    values = $state<string[]>([]),
    currency = $state(false),
    submitted = $state(''),
    history = $state(false),
    saveOpen = $state(false),
    saveName = $state(''),
    saveDialog = $state<HTMLDialogElement>()!,
    reportId = $state(''),
    params = $state<Record<string, string>>({}),
    recordSearch = $state('');
  let controller: AbortController;
  const names = $derived(parameters(app.sql));
  const numeric = $derived(
    result?.columns.filter((_, i) => result?.values.some((row) => typeof row[i] === 'number')) ?? []
  );
  const stale = $derived(Boolean(result && submitted !== app.sql));
  const runs = $derived(
    app.state?.runs.filter((run) => run.workspaceId === app.workspaceId && run.sql).slice(0, 12) ??
      []
  );
  $effect(() => {
    let live = true;
    warehouseCatalog(app.workspaceId)
      .then((data) => {
        if (live) catalog = data;
      })
      .catch((cause) => (error = cause.message));
    return () => {
      live = false;
    };
  });
  $effect(() => {
    if (saveOpen) {
      saveName = app.queryName === 'Untitled query' ? '' : app.queryName;
      void tick().then(() => saveDialog.showModal());
    }
  });
  onMount(() => {
    void run();
  });
  onDestroy(() => controller?.abort());
  async function run() {
    if (running || !app.sql.trim()) return;
    const sql = app.sql;
    running = true;
    error = '';
    result = null;
    controller = new AbortController();
    const start = performance.now();
    let state: 'Passed' | 'Failed' | 'Cancelled' = 'Passed';
    try {
      const data = await runQuery(
        {
          sql,
          workspaceId: app.workspaceId,
          signal: controller.signal,
          parameters: Object.fromEntries(names.map((name) => [name, params[name] ?? ''])),
          timeoutMs: (app.state?.settings[app.workspaceId].queryTimeout ?? 15) * 1000
        },
        app.state?.settings[app.workspaceId].rowLimit ?? 1000
      );
      result = data;
      submitted = sql;
      x =
        data.columns.find((_, i) => !data.values.some((row) => typeof row[i] === 'number')) ??
        data.columns[0];
      values = data.columns.filter(
        (c, i) => c !== x && data.values.some((row) => typeof row[i] === 'number')
      );
    } catch (cause) {
      state = controller.signal.aborted ? 'Cancelled' : 'Failed';
      error = controller.signal.aborted
        ? 'Query cancelled.'
        : cause instanceof Error
          ? cause.message
          : 'Query failed.';
    } finally {
      running = false;
      await app.recordRun({
        id: crypto.randomUUID(),
        artifactId: 'sql-editor',
        workspaceId: app.workspaceId,
        createdAt: new Date().toISOString(),
        status: state,
        rows: result?.values.length ?? 0,
        duration: Math.round(performance.now() - start),
        note: error || 'Read-only query executed',
        sql
      });
    }
  }
  function preview(schema: string, name: string) {
    app.sql = `SELECT *\nFROM "${schema}"."${name}"\nLIMIT 100;`;
    app.queryName = name;
    void run();
  }
  async function explain() {
    if (running) return;
    running = true;
    error = '';
    controller = new AbortController();
    try {
      result = await runQuery({
        sql: 'EXPLAIN QUERY PLAN ' + app.sql,
        workspaceId: app.workspaceId,
        signal: controller.signal,
        parameters: Object.fromEntries(names.map((name) => [name, params[name] ?? '']))
      });
      submitted = 'EXPLAIN QUERY PLAN ' + app.sql;
      view = 'Table';
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Plan unavailable.';
    } finally {
      running = false;
    }
  }
  async function save() {
    try {
      if (!saveName.trim()) return;
      const artifact = app.blank('question');
      artifact.title = saveName.trim();
      artifact.sql = app.sql;
      artifact.properties = { chart: type, x, values: JSON.stringify(values), currency };
      const saved = await app.save(artifact, 'SQL question saved');
      saveOpen = false;
      app.queryName = saved.title;
      app.notify('Question saved');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Save failed.';
    }
  }
  async function pin() {
    const report = app.find(reportId);
    if (!report || !result || stale) return;
    try {
      await app.save(
        {
          ...$state.snapshot(report),
          status: 'Draft',
          blocks: [
            ...report.blocks,
            {
              id: crypto.randomUUID(),
              title: app.queryName,
              type,
              metricId: '',
              sql: submitted,
              width: 'full',
              body: '',
              x,
              values,
              currency,
              note: 'Saved from a read-only SQL result.'
            }
          ]
        },
        'SQL block added'
      );
      app.notify('Chart added to report draft');
    } catch (cause) {
      app.notify(cause instanceof Error ? cause.message : 'Could not add chart.');
    }
  }
  function keys(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      void run();
    }
  }
</script>

<svelte:window onkeydown={keys} />
<div class="studio">
  <div class="studio-heading">
    <div>
      <Icon name="Terminal" size={18} /><input
        aria-label="Query name"
        bind:value={app.queryName}
        disabled={!app.canEdit}
      /><span class="chip">Unsaved SQL draft</span>
    </div>
    <div>
      <button class="btn" aria-pressed={history} onclick={() => (history = !history)}>
        <Icon name="Clock" size={14} />History
      </button><button
        class="btn"
        disabled={!app.canEdit || !app.sql.trim()}
        onclick={() => (saveOpen = true)}
      >
        <Icon name="Bookmark" size={14} />Save question
      </button>
    </div>
  </div>
  <div class="studio-workbench" class:no-schema={!schema}>
    {#if schema}<aside class="sql-schema" aria-label="Database schema">
        <div class="source-heading">
          <Icon name="Database" size={16} /><span>Analytics warehouse</span><Status
            value="Read-only"
            compact
          />
        </div>
        <label class="search-field">
          <Icon name="Search" size={14} /><input
            bind:value={search}
            aria-label="Search schema"
            placeholder="Tables or columns…"
          />
        </label>
        <div class="schema-scroll">
          {#each catalog?.tables.filter( (table) => (table.schema + '.' + table.name + ' ' + table.columns
                  .map((c) => c[0])
                  .join(' '))
                .toLowerCase()
                .includes(search.toLowerCase()) ) ?? [] as table}<details open={search.length > 0}>
              <summary><Icon name="Table" size={14} /><span>{table.name}</span></summary>
              <div class="table-grain">
                {table.grain}<button
                  class="preview-schema-table"
                  onclick={() => preview(table.schema, table.name)}
                >
                  <Icon name="Play" size={11} />Preview table
                </button>
              </div>
              {#each table.columns as [column, datatype]}<button
                  class="schema-column"
                  onclick={() => {
                    app.sql = app.sql + ` "${column}"`;
                  }}
                  disabled={!app.canEdit}
                >
                  <span>{datatype === 'TEXT' ? 'T' : '#'}</span>{column}<small>{datatype}</small>
                </button>{/each}
            </details>{/each}
        </div>
        <div class="schema-footer">
          <Icon name="Clock" size={13} />{catalog
            ? date(catalog.snapshotAt, true)
            : 'Loading catalog'}
        </div>
      </aside>{/if}
    <div class="sql-main">
      <div class="sql-code">
        <CodeEditor
          bind:value={app.sql}
          language="sql"
          variant="minimal"
          readOnly={!app.canEdit}
          showHeader={false}
          showStatusFooter={false}
          fontSize={13}
          minHeight="220px"
          maxHeight="400px"
          label="SQL query editor"
        />
      </div>
      {#if names.length}<div class="parameters">
          {#each names as name}<label>
              <span>:{name}</span><input
                class="field"
                value={params[name] ?? ''}
                oninput={(e) => (params = { ...params, [name]: e.currentTarget.value })}
                placeholder="Parameter value"
              />
            </label>{/each}
        </div>{/if}
      <div class="sql-toolbar">
        <button
          class="icon-button"
          aria-label={schema ? 'Hide schema' : 'Show schema'}
          aria-pressed={schema}
          onclick={() => (schema = !schema)}
        >
          <Icon name="SidebarLeft" size={17} />
        </button><button
          class="btn subtle"
          disabled={!app.canEdit}
          onclick={() => (app.sql = formatSql(app.sql))}
        >
          <Icon name="Code" size={14} />Format SQL
        </button><button class="btn subtle explain-sql" disabled={running} onclick={explain}>
          Query plan
        </button><select
          class="snippet-select"
          aria-label="Insert approved SQL snippet"
          value=""
          disabled={!app.canEdit}
          onchange={(e) => {
            const snippet = app.find(e.currentTarget.value);
            if (snippet) {
              app.sql = snippet.sql;
              app.queryName = snippet.title;
            }
            e.currentTarget.value = '';
          }}
        >
          <option value="">Snippets</option>{#each app
            .list()
            .filter((a) => ['model', 'metric', 'playbook'].includes(a.kind) && a.status === 'Approved' && a.sql) as snippet}<option
              value={snippet.id}
            >
              {snippet.title}
            </option>{/each}
        </select><span class="sql-toolbar-spacer"></span><span class="runtime">
          {app.state?.settings[app.workspaceId].queryTimeout}s limit
        </span>{#if running}<button class="btn danger" onclick={() => controller.abort()}>
            Cancel query
          </button>{:else}<button class="btn dark" disabled={!app.sql.trim()} onclick={run}>
            <Icon name="Play" size={12} />Run<span class="run-shortcut">⌘ ↵</span>
          </button>{/if}
      </div>
      {#if history}<div class="query-history">
          <header>
            <strong>Recent executions</strong><button
              class="icon-button"
              aria-label="Close query history"
              onclick={() => (history = false)}
            >
              <Icon name="Close" size={14} />
            </button>
          </header>
          {#each runs as entry}<button
              onclick={() => {
                app.sql = entry.sql ?? '';
                history = false;
              }}
            >
              <Status value={entry.status} compact /><span>
                {entry.sql?.replace(/\s+/g, ' ').slice(0, 110)}
              </span><time>{date(entry.createdAt, true)}</time>
            </button>{:else}<p>No query executions.</p>{/each}
        </div>{/if}
      <div class="results-header">
        <div class="results-switch">
          {#each ['Table', 'Chart', 'Sources'] as name}<button
              class:active={view === name}
              onclick={() => (view = name)}
            >
              <Icon
                name={name === 'Table' ? 'Table' : name === 'Chart' ? 'ChartLine' : 'Database'}
                size={14}
              />{name}
            </button>{/each}
        </div>
        <div class="result-stats">
          {#if stale}<span class="stale">SQL changed · Run to update</span>{/if}{#if result}<span>
              {result.values.length.toLocaleString()} rows{result.truncated ? ' · truncated' : ''}
            </span><span>{result.durationMs} ms</span><button
              class="icon-button"
              aria-label="Export results CSV"
              onclick={() => {
                if (result) csv(result.columns, result.values, app.queryName + '.csv');
              }}
            >
              <Icon name="Download" size={16} />
            </button>{/if}
        </div>
      </div>
      <div class="sql-result" class:chart-result={view === 'Chart'}>
        {#if error}<div class="query-error" role="alert">
            <Icon name="AlertCircle" size={23} />
            <div>
              <h2>{error === 'Query cancelled.' ? 'Query cancelled' : 'Query could not run'}</h2>
              <p>{error}</p>
              <span>
                Check column names and use the local SQLite dialect. The first statement must return
                records.
              </span>
            </div>
          </div>{:else if running}<div class="empty-state" role="status">
            Running query…<button class="btn" onclick={() => controller.abort()}>
              Cancel query
            </button>
          </div>{:else if view === 'Sources'}<div class="sql-sources">
            <h2>Analytics warehouse</h2>
            <dl>
              <dt>Workspace</dt>
              <dd>{app.workspace?.name}</dd>
              <dt>Snapshot</dt>
              <dd>{result ? date(result.snapshotAt, true) : 'Not executed'}</dd>
              <dt>Execution</dt>
              <dd>Read-only · {app.local ? 'Local worker' : 'Backend service'}</dd>
              <dt>Row limit</dt>
              <dd>{app.state?.settings[app.workspaceId].rowLimit.toLocaleString()}</dd>
            </dl>
            <h3>Executed SQL</h3>
            <pre>{submitted || 'No executed query.'}</pre>
            <p>
              Results are an observation of the recorded snapshot. Review grain and definitions
              before comparing periods.
            </p>
          </div>{:else if result && view === 'Chart'}<div class="studio-chart">
            <ResultChart
              {result}
              {type}
              {x}
              {values}
              {currency}
              onDrill={(index) => {
                if (result)
                  app.records = {
                    title: app.queryName,
                    sql: pointSql(submitted, x, result.values[index]?.[result.columns.indexOf(x)]),
                    source: 'SQL result'
                  };
              }}
            />
          </div>
          <aside class="chart-configuration" aria-label="Chart configuration">
            <h3>Visualization</h3>
            <label>
              <span class="field-label">Chart type</span><select class="field" bind:value={type}>
                <option value="line">Line</option><option value="bar">Vertical bar</option><option
                  value="horizontal"
                >
                  Ranking
                </option><option value="number">Metric</option><option value="funnel">
                  Funnel
                </option><option value="waterfall">Waterfall</option><option value="cohort">
                  Cohort retention
                </option><option value="record">Single record</option>
              </select>
            </label><label>
              <span class="field-label">Category / X axis</span><select
                class="field"
                bind:value={x}
              >
                {#each result.columns as col}<option>{col}</option>{/each}
              </select>
            </label>
            <fieldset>
              <legend class="field-label">Values</legend>{#each numeric as col}<label
                  class="series-check"
                >
                  <input
                    type="checkbox"
                    checked={values.includes(col)}
                    onchange={(e) =>
                      (values = e.currentTarget.checked
                        ? [...values, col]
                        : values.filter((c) => c !== col))}
                  />{col}
                </label>{/each}
            </fieldset>
            <label class="series-check">
              <input type="checkbox" bind:checked={currency} />USD currency
            </label>
            <div class="pin-chart">
              <label>
                <span class="field-label">Add to report</span><select
                  class="field"
                  aria-label="Add to report"
                  bind:value={reportId}
                >
                  <option value="">Choose report</option>{#each app.list('report') as report}<option
                      value={report.id}
                    >
                      {report.title}
                    </option>{/each}
                </select>
              </label><button
                class="btn"
                disabled={!reportId || !app.canEdit || stale}
                onclick={pin}
              >
                <Icon name="Add" size={13} />Add chart to draft
              </button>
            </div>
          </aside>{:else if result}<div class="result-table-area">
            <div class="result-search">
              <label class="search-field">
                <Icon name="Search" size={14} /><input
                  bind:value={recordSearch}
                  aria-label="Search query results"
                  placeholder="Filter loaded results…"
                />
              </label>
            </div>
            <ResultChart
              result={{
                columns: result.columns,
                values: result.values.filter((row) =>
                  row.some((v) =>
                    String(v ?? '')
                      .toLowerCase()
                      .includes(recordSearch.toLowerCase())
                  )
                )
              }}
              type="table"
            />
          </div>{:else}<div class="empty-state">Run the query to inspect its result.</div>{/if}
      </div>
    </div>
  </div>
</div>
{#if saveOpen}<dialog
    bind:this={saveDialog}
    class="save-query-dialog"
    oncancel={() => (saveOpen = false)}
    aria-labelledby="save-query-title"
  >
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h2 id="save-query-title">Save question</h2>
      <label>
        <span class="field-label">Name</span><input
          class="field"
          bind:value={saveName}
          required
          maxlength="120"
        />
      </label>
      <p>SQL and visualization settings are saved as a versioned draft.</p>
      <footer>
        <button class="btn" type="button" onclick={() => (saveOpen = false)}>Cancel</button><button
          class="btn primary"
          disabled={!saveName.trim()}
        >
          Save question
        </button>
      </footer>
    </form>
  </dialog>{/if}

<style>
  .preview-schema-table {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    margin-top: 10px;
    color: #5c6d84;
  }
  .preview-schema-table:hover {
    color: var(--bf-accent-text);
  }
  .snippet-select {
    border: 0;
    background: white;
    font-size: 12px;
    color: var(--muted);
    width: 90px;
    padding: 6px;
  }
  .explain-sql {
    white-space: nowrap;
  }
  @media (max-width: 650px) {
    .snippet-select {
      display: none;
    }
    .explain-sql {
      display: none !important;
    }
  }
  .studio {
    height: 100%;
    min-height: 700px;
    display: flex;
    flex-direction: column;
    background: white;
  }
  .studio-heading {
    height: 68px;
    min-height: 68px;
    padding: 0 21px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid var(--line);
    gap: 15px;
  }
  .studio-heading > div {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .studio-heading input {
    font-size: 16px;
    font-weight: 500;
    border: 0;
    outline: 0;
    padding: 4px;
    min-width: 100px;
    width: 220px;
    background: none;
  }
  .studio-heading .chip {
    font-size: 12px;
  }
  .studio-workbench {
    display: grid;
    grid-template-columns: 242px minmax(0, 1fr);
    min-height: 0;
    flex: 1;
  }
  .studio-workbench.no-schema {
    grid-template-columns: 1fr;
  }
  .sql-schema {
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--line);
    min-height: 0;
    background: #fcfdff;
  }
  .source-heading {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 16px 14px;
    font-size: 12px;
    flex-wrap: wrap;
  }
  .source-heading > :global(.status) {
    margin-left: 23px;
  }
  .sql-schema > .search-field {
    margin: 0 12px 12px;
    width: auto;
    min-width: 0;
  }
  .schema-scroll {
    overflow: auto;
    padding: 0 8px;
    flex: 1;
  }
  .schema-scroll summary {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 6px;
    cursor: pointer;
    list-style: none;
    color: #505c6d;
    font-size: 12px;
  }
  .schema-scroll summary > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .schema-scroll summary:hover {
    background: #f0f3f7;
    border-radius: 5px;
  }
  .schema-column {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px 6px 27px;
    width: 100%;
    font-size: 12px;
    text-align: left;
    color: #606c7d;
  }
  .schema-column > span {
    color: #626f82;
    width: 9px;
  }
  .schema-column small {
    font-size: 12px;
    margin-left: auto;
    color: #626f82;
  }
  .schema-column:hover {
    background: #eef2f7;
  }
  .table-grain {
    padding: 3px 12px 9px 28px;
    font-size: 12px;
    color: var(--muted);
    line-height: 1.6;
  }
  .schema-footer {
    padding: 13px;
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    color: var(--muted);
    border-top: 1px solid var(--line);
  }
  .sql-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    position: relative;
  }
  .sql-code {
    padding: 16px 0 5px;
    min-height: 245px;
    max-height: 430px;
    overflow: auto;
    background: white;
  }
  .sql-code :global(.cm-editor) {
    background: #fff !important;
  }
  .sql-code :global(.cm-gutters) {
    background: white !important;
    color: #626f82 !important;
    border: 0 !important;
  }
  .sql-code :global(.cm-content) {
    line-height: 1.8;
  }
  .sql-code :global(.cm-activeLine) {
    background: #f8fafc;
  }
  .sql-code :global(.ͼi) {
    color: #007548;
  }
  .sql-code :global(.ͼf) {
    color: #c51b21;
  }
  .sql-toolbar {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 10px 17px;
    border-bottom: 1px solid var(--line);
    border-top: 1px solid #f2f4f7;
    min-height: 56px;
  }
  .sql-toolbar-spacer {
    flex: 1;
  }
  .runtime {
    font-size: 12px;
    color: var(--muted);
  }
  .runtime {
    margin-right: 8px;
  }
  .run-shortcut {
    font-size: 12px;
    color: #626f82;
    margin-left: 10px;
  }
  .results-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 11px 16px;
    border-bottom: 1px solid var(--line);
    min-height: 56px;
    background: #fdfdfe;
  }
  .results-switch {
    display: flex;
    background: #f0f3f7;
    border: 1px solid #e8edf3;
    border-radius: 6px;
    padding: 2px;
    gap: 2px;
  }
  .results-switch > button {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 5px 9px;
    font-size: 12px;
    color: var(--muted);
    border-radius: 4px;
  }
  .results-switch > button.active {
    background: white;
    box-shadow: 0 1px 3px #26344e16;
    color: var(--text);
  }
  .result-stats {
    display: flex;
    gap: 12px;
    align-items: center;
    color: var(--muted);
    font-size: 12px;
  }
  .result-stats .stale {
    color: #996420;
  }
  .sql-result {
    min-height: 250px;
    flex: 1;
    overflow: auto;
  }
  .sql-result.chart-result {
    display: flex;
    min-height: 360px;
  }
  .studio-chart {
    flex: 1;
    min-width: 0;
    height: 330px;
    padding: 15px 2px;
  }
  .chart-configuration {
    width: 220px;
    border-left: 1px solid var(--line);
    padding: 18px;
    flex: none;
  }
  .chart-configuration h3 {
    font-size: 13px;
    margin-bottom: 17px;
  }
  .chart-configuration > label,
  .chart-configuration fieldset {
    margin-bottom: 16px;
    display: block;
  }
  .chart-configuration fieldset {
    border: 0;
    padding: 0;
  }
  .chart-configuration .field {
    height: 33px;
    min-height: 33px;
    font-size: 12px;
  }
  .series-check {
    display: flex;
    gap: 7px;
    align-items: center;
    font-size: 12px;
    padding: 5px 0;
  }
  .series-check input {
    accent-color: var(--bf-signal-red);
  }
  .pin-chart {
    border-top: 1px solid var(--line);
    padding-top: 18px;
  }
  .pin-chart > .btn {
    margin-top: 12px;
    width: 100%;
  }
  .query-error {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 28px;
    color: #a82c37;
  }
  .query-error :global(svg) {
    flex: none;
  }
  .query-error h2 {
    font-size: 15px;
    margin-bottom: 9px;
  }
  .query-error p {
    font-family: ui-monospace, monospace;
    font-size: 12px;
    line-height: 1.8;
    margin-bottom: 10px;
    white-space: pre-line;
  }
  .query-error span {
    font-size: 12px;
    color: var(--muted);
  }
  .sql-sources {
    padding: 25px;
    max-width: 800px;
  }
  .sql-sources h2 {
    font-size: 17px;
    margin-bottom: 20px;
  }
  .sql-sources dl {
    display: grid;
    grid-template-columns: 120px 1fr;
    gap: 12px;
    font-size: 13px;
  }
  .sql-sources dt {
    color: var(--muted);
  }
  .sql-sources dd {
    margin: 0;
  }
  .sql-sources h3 {
    font-size: 13px;
    margin: 25px 0 10px;
  }
  .sql-sources pre {
    font-size: 12px;
    line-height: 1.8;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    background: #f7f9fc;
    border: 1px solid var(--line);
    border-radius: 7px;
    padding: 15px;
  }
  .sql-sources > p {
    font-size: 12px;
    color: var(--muted);
    line-height: 1.8;
    margin-top: 18px;
  }
  .parameters {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    padding: 10px 17px;
    border-top: 1px solid var(--line);
    background: #fafbfd;
  }
  .parameters label {
    display: flex;
    gap: 7px;
    align-items: center;
    font-size: 12px;
  }
  .parameters .field {
    height: 31px;
    min-height: 31px;
    max-width: 140px;
    font-size: 12px;
  }
  .query-history {
    position: absolute;
    top: 40px;
    right: 20px;
    z-index: 10;
    width: min(600px, calc(100% - 30px));
    max-height: 430px;
    overflow: auto;
    border: 1px solid #d9e1eb;
    box-shadow: 0 12px 40px #1a294a20;
    background: white;
    border-radius: 8px;
  }
  .query-history header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 15px;
    border-bottom: 1px solid var(--line);
    font-size: 13px;
  }
  .query-history > button {
    display: flex;
    gap: 10px;
    align-items: center;
    width: 100%;
    padding: 12px 15px;
    border-bottom: 1px solid var(--line);
    text-align: left;
    font-size: 12px;
  }
  .query-history > button > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 300px;
  }
  .query-history time {
    margin-left: auto;
    white-space: nowrap;
    color: var(--muted);
  }
  .query-history > p {
    font-size: 12px;
    padding: 20px;
  }
  .result-table-area {
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: auto;
  }
  .result-search {
    padding: 10px 16px;
    border-bottom: 1px solid var(--line);
  }
  .result-search .search-field {
    height: 31px;
  }
  .save-query-dialog {
    padding: 24px;
    border: 1px solid var(--line);
    border-radius: 10px;
    width: min(440px, calc(100vw - 28px));
    color: var(--text);
  }
  .save-query-dialog::backdrop {
    background: #17223838;
    backdrop-filter: blur(2px);
  }
  .save-query-dialog h2 {
    font-size: 18px;
    margin-bottom: 22px;
  }
  .save-query-dialog p {
    font-size: 12px;
    color: var(--muted);
    line-height: 1.8;
    margin: 14px 0 22px;
  }
  .save-query-dialog footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  @media (max-width: 1200px) {
    .studio-workbench {
      grid-template-columns: 210px 1fr;
    }
    .studio-heading .chip {
      display: none;
    }
    .studio-heading input {
      width: 190px;
    }
    .chart-configuration {
      width: 190px;
    }
    .sql-toolbar {
      padding: 10px 12px;
    }
    .result-stats .stale {
      max-width: 110px;
    }
    .schema-column {
      padding-right: 5px;
      padding-left: 20px;
    }
    .schema-column small {
      display: none;
    }
  }
  @media (max-width: 850px) {
    .studio-workbench {
      grid-template-columns: 1fr;
    }
    .sql-schema {
      display: none;
    }
    .studio-heading {
      padding: 0 14px;
    }
    .studio-heading input {
      width: 160px;
    }
    .studio-chart {
      height: 300px;
    }
    .sql-result.chart-result {
      flex-direction: column;
    }
    .chart-configuration {
      width: 100%;
      border-left: 0;
      border-top: 1px solid var(--line);
      display: flex;
      gap: 15px;
      flex-wrap: wrap;
    }
    .chart-configuration h3 {
      flex-basis: 100%;
      margin-bottom: 0;
    }
    .chart-configuration > label {
      min-width: 135px;
    }
    .pin-chart {
      border: 0;
      padding: 0;
      min-width: 180px;
    }
    .runtime {
      display: none;
    }
  }
  @media (max-width: 550px) {
    .studio-heading {
      flex-wrap: wrap;
      height: auto;
      min-height: 95px;
      padding-block: 11px;
      gap: 8px;
    }
    .studio-heading input {
      width: 230px;
    }
    .studio-heading > div:last-child {
      margin-left: auto;
    }
    .result-stats > span {
      font-size: 12px;
    }
    .result-stats > span:nth-child(2) {
      display: none;
    }
    .results-header {
      padding: 10px;
    }
    .results-switch > button {
      padding: 5px 7px;
    }
    .run-shortcut {
      display: none;
    }
    .sql-code {
      min-height: 260px;
    }
    .query-history time {
      display: none;
    }
    .sql-toolbar .btn.subtle {
      padding-inline: 5px;
    }
  }
</style>
