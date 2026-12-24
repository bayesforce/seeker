<script lang="ts">
  import { onMount } from 'svelte';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { runQuery } from '../queries';
  import type { BlockType, QueryResult } from '../contracts';
  import ResultChart from './ResultChart.svelte';
  import { pointSql } from '../sql';
  let {
    sql,
    type = 'line',
    x = '',
    values = [],
    currency = false,
    note = '',
    title = 'Records'
  }: {
    sql: string;
    type?: BlockType;
    x?: string;
    values?: string[];
    currency?: boolean;
    note?: string;
    title?: string;
  } = $props();
  const app = useApp();
  let mounted = $state(false),
    result = $state<QueryResult | null>(null),
    error = $state('');
  let refresh = $state(0);
  onMount(() => {
    mounted = true;
  });
  $effect(() => {
    if (!mounted || !sql) return;
    const workspaceId = app.workspaceId;
    refresh;
    const controller = new AbortController();
    result = null;
    error = '';
    const settings = app.state?.settings[workspaceId];
    runQuery(
      {
        sql,
        workspaceId,
        signal: controller.signal,
        timeoutMs: (settings?.queryTimeout ?? 15) * 1000
      },
      settings?.rowLimit ?? 1000
    )
      .then((data) => {
        result = data;
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          error = cause instanceof Error ? cause.message : 'Query failed.';
      });
    return () => controller.abort();
  });
</script>

{#if result}<ResultChart
    {result}
    {type}
    {x}
    {values}
    {currency}
    {note}
    onDrill={(index) => {
      if (!app.canEdit && app.role !== 'Reviewer') {
        app.notify('Your role does not allow record drill-through.');
        return;
      }
      const column = x || result!.columns[0];
      app.records = {
        title: `${title} · ${String(result!.values[index]?.[Math.max(0, result!.columns.indexOf(column))] ?? 'NULL')}`,
        sql: pointSql(
          sql,
          column,
          result!.values[index]?.[Math.max(0, result!.columns.indexOf(column))]
        ),
        source: 'Analytics warehouse'
      };
    }}
  />{:else if error}<div class="query-state" role="alert">
    <Icon name="AlertCircle" size={22} />
    <p>{error}</p>
    <button class="btn" onclick={() => refresh++}>Retry</button>
  </div>{:else}<div class="query-loading" aria-label="Loading result" role="status">
    <div></div>
    <div></div>
    <div></div>
  </div>{/if}

<style>
  .query-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 130px;
    height: 100%;
    padding: 20px;
    text-align: center;
    color: var(--muted);
    font-size: 12px;
  }
  .query-state p {
    max-width: 330px;
  }
  .query-loading {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 13px;
    padding: 25px;
    height: 100%;
    min-height: 80px;
  }
  .query-loading > div {
    height: 12px;
    border-radius: 4px;
    background: #f1f3f6;
    width: 90%;
  }
  .query-loading > div:nth-child(2) {
    width: 65%;
  }
  .query-loading > div:nth-child(3) {
    width: 78%;
  }
</style>
