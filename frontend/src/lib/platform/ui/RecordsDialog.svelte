<script lang="ts">
  import { Icon } from '@bayesforce/ui';
  import type { QueryExecResult } from 'sql.js';
  import { useApp as useWorkspace } from '../app.svelte';
  import { runQuery } from '../queries';
  import { csv as downloadCsv, download } from '../presentation';
  const downloadJson = (result: QueryExecResult, filename: string) =>
    download(
      JSON.stringify(
        result.values.map((row) =>
          Object.fromEntries(result.columns.map((col, index) => [col, row[index]]))
        ),
        null,
        2
      ),
      filename,
      'application/json'
    );
  import ResultsTable from './ResultsTable.svelte';
  const workspace = useWorkspace();
  let dialog: HTMLDialogElement;
  let result = $state<QueryExecResult | null>(null);
  let search = $state('');
  let loading = $state(false);
  let error = $state('');
  let refresh = $state(0);
  const filtered = $derived(
    result
      ? {
          ...result,
          values: result.values.filter((row) =>
            row.some((value) =>
              String(value ?? '')
                .toLowerCase()
                .includes(search.trim().toLowerCase())
            )
          )
        }
      : null
  );
  $effect(() => {
    const view = workspace.records;
    refresh;
    if (!view) {
      dialog?.close();
      return;
    }
    dialog?.showModal();
    search = '';
    result = null;
    error = '';
    loading = true;
    let current = true;
    const controller = new AbortController();
    runQuery({ sql: view.sql, workspaceId: workspace.workspaceId, signal: controller.signal })
      .then((data) => {
        if (current) result = data;
      })
      .catch((cause) => {
        if (current) error = cause instanceof Error ? cause.message : 'Unable to load records.';
      })
      .finally(() => {
        if (current) loading = false;
      });
    return () => {
      current = false;
      controller.abort();
    };
  });
  function close() {
    workspace.records = null;
  }
  async function copySql() {
    if (!workspace.records) return;
    try {
      await navigator.clipboard.writeText(workspace.records.sql);
      workspace.notify('SQL copied');
    } catch {
      workspace.notify('Your browser could not access the clipboard.');
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="records-dialog"
  aria-labelledby="records-title"
  oncancel={close}
  onclick={(event) => {
    if (event.target === dialog) close();
  }}
>
  <div class="records-inner">
    <header>
      <div>
        <span class="eyebrow">RECORDS</span>
        <h2 id="records-title">{workspace.records?.title ?? 'Records'}</h2>
      </div>
      <button class="icon-button" aria-label="Close records" onclick={close}>
        <Icon name="Close" size={20} />
      </button>
    </header>
    <div class="records-toolbar">
      <span class="source">
        <Icon name="Database" size={14} />{workspace.records?.source ?? 'Analytics warehouse'}
      </span><span class="sample-label">Source records</span>
      <div class="records-search">
        <Icon name="Search" size={15} /><input
          aria-label="Search loaded records"
          bind:value={search}
          placeholder="Search records…"
        />
      </div>
      <button
        class="icon-button"
        aria-label="Refresh records"
        disabled={loading}
        onclick={() => refresh++}
      >
        <Icon name="Refresh" size={16} />
      </button><button
        class="soft-button"
        disabled={!filtered}
        onclick={() =>
          filtered && downloadCsv(filtered.columns, filtered.values, 'seeker-records.csv')}
      >
        <Icon name="Download" size={14} />CSV
      </button><button
        class="soft-button json-export"
        disabled={!filtered}
        onclick={() => filtered && downloadJson(filtered, 'seeker-records.json')}
      >
        JSON
      </button>
    </div>
    <div class="records-body">
      {#if loading}<div class="empty-state" role="status">
          <Icon name="Hourglass" size={24} />
          <p>Loading the records behind this view…</p>
        </div>{:else if error}<div class="empty-state" role="alert">
          <Icon name="AlertCircle" size={24} />
          <p>{error}</p>
        </div>{:else if result}<ResultsTable {result} {search} pageSize={50} />{/if}
    </div>
    <details class="records-sql">
      <summary>
        <Icon name="Code" size={14} />SQL behind these records{#if result?.values.length === 1000}<span>
            First 1,000 rows loaded
          </span>{/if}
      </summary>
      <div>
        <button class="icon-button" aria-label="Copy records SQL" onclick={copySql}>
          <Icon name="Copy" size={15} />
        </button>
        <pre><code>{workspace.records?.sql}</code></pre>
      </div>
    </details>
  </div>
</dialog>

<style>
  .records-dialog {
    width: min(1130px, calc(100vw - 32px));
    height: min(770px, calc(100dvh - 48px));
    max-height: none;
    padding: 0;
    border: 1px solid var(--bf-border-gray);
    border-radius: 14px;
    background: white;
    color: var(--text);
    box-shadow: 0 25px 100px #25252625;
  }
  .records-dialog::backdrop {
    background: #25252630;
    backdrop-filter: blur(3px);
  }
  .records-inner {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 20px 23px;
    border-bottom: 1px solid var(--line);
  }
  .eyebrow {
    font-size: 12px;
    letter-spacing: 0.12em;
    color: var(--muted);
  }
  h2 {
    font-size: 19px;
    font-weight: 500;
    letter-spacing: -0.4px;
    margin-top: 4px;
  }
  .records-toolbar {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 12px 18px;
    border-bottom: 1px solid var(--line);
  }
  .source {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 12px;
    color: var(--muted);
  }
  .sample-label {
    padding: 2px 6px;
    border: 1px solid var(--line);
    border-radius: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .records-search {
    display: flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--bf-border-gray);
    border-radius: 6px;
    padding: 0 8px;
    height: 29px;
    margin-left: auto;
    width: 200px;
    color: var(--muted);
  }
  .records-search input {
    outline: 0;
    border: 0;
    background: none;
    width: 100%;
    min-width: 0;
    font-size: 12px;
  }
  .records-toolbar .soft-button {
    padding: 5px 8px;
    font-size: 12px;
  }
  .records-body {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  .records-sql {
    flex: none;
    border-top: 1px solid var(--line);
    background: #fbfaf8;
  }
  .records-sql summary {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 18px;
    font-size: 12px;
    color: var(--muted);
    cursor: pointer;
    list-style: none;
  }
  .records-sql summary::-webkit-details-marker {
    display: none;
  }
  .records-sql summary span {
    margin-left: auto;
    font-size: 12px;
  }
  .records-sql > div {
    position: relative;
    padding: 0 18px 15px;
  }
  .records-sql > div > button {
    position: absolute;
    top: 0;
    right: 13px;
    background: white;
  }
  pre {
    max-height: 140px;
    overflow: auto;
    font-size: 12px;
    line-height: 1.6;
    margin: 0;
    padding-right: 32px;
  }
  @media (max-width: 650px) {
    .records-dialog {
      width: calc(100vw - 16px);
      height: calc(100dvh - 30px);
    }
    header {
      padding: 16px;
    }
    h2 {
      font-size: 16px;
    }
    .records-toolbar {
      padding: 10px;
      flex-wrap: wrap;
      gap: 6px;
    }
    .records-search {
      order: 1;
      width: 100%;
    }
    .json-export {
      display: none;
    }
    .records-toolbar .source {
      flex: 1;
    }
    .sample-label {
      display: none;
    }
  }
</style>
