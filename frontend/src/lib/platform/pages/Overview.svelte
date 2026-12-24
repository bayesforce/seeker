<script lang="ts">
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { reportSql, type QueryResult } from '../contracts';
  import { runQuery } from '../queries';
  import { money, number, href, date } from '../presentation';
  import QueryPanel from '../ui/QueryPanel.svelte';
  import Avatar from '../ui/Avatar.svelte';
  import Status from '../ui/Status.svelte';
  import ArtifactTable from '../ui/ArtifactTable.svelte';
  const app = useApp();
  let period = $state('6'),
    refresh = $state(0);
  let summary = $state<QueryResult | null>(null),
    error = $state('');
  const cutoff = $derived(
    period === '6' ? '2026-07-01' : period === '3' ? '2026-10-01' : '2026-01-01'
  );
  const comparison = $derived(
    period === '6' ? '2026-01-01' : period === '3' ? '2026-07-01' : '2025-01-01'
  );
  const revenueSql = $derived(
    reportSql.replace(
      "WHERE status = 'Completed'",
      `WHERE status = 'Completed' AND order_date >= '${cutoff}'`
    )
  );
  const attention = $derived(
    app
      .list('investigation')
      .filter((item) => ['Open', 'Acknowledged'].includes(item.status))
      .slice(0, 3)
  );
  const monitors = $derived(app.list('monitor').slice(0, 4));
  const fields = $derived(
    summary
      ? Object.fromEntries(
          summary.columns.map((col, index) => [col, Number(summary!.values[0]?.[index] ?? 0)])
        )
      : {}
  );
  $effect(() => {
    const workspaceId = app.workspaceId;
    const from = cutoff;
    const prior = comparison;
    refresh;
    const controller = new AbortController();
    summary = null;
    error = '';
    runQuery({
      workspaceId,
      sql: `SELECT ROUND(SUM(CASE WHEN order_date >= '${from}' THEN total ELSE 0 END),2) AS revenue, ROUND(SUM(CASE WHEN order_date < '${from}' AND order_date >= '${prior}' THEN total ELSE 0 END),2) AS previous_revenue, SUM(CASE WHEN order_date >= '${from}' THEN 1 ELSE 0 END) AS orders, SUM(CASE WHEN order_date < '${from}' AND order_date >= '${prior}' THEN 1 ELSE 0 END) AS previous_orders, ROUND(AVG(CASE WHEN order_date >= '${from}' THEN total END),2) AS average FROM public.sales_orders WHERE status = 'Completed'`,
      signal: controller.signal
    })
      .then((data) => (summary = data))
      .catch((cause) => {
        if (!controller.signal.aborted)
          error = cause instanceof Error ? cause.message : 'Summary unavailable.';
      });
    return () => controller.abort();
  });
  const percent = (value: number, prior: number) =>
    prior
      ? `${value >= prior ? '+' : ''}${((value / prior - 1) * 100).toFixed(1)}%`
      : 'No prior period';
</script>

<div class="page overview-page">
  <div class="page-heading">
    <div class="heading-title"><h1>Overview</h1></div>
    <div class="page-actions">
      <span class="snapshot">Snapshot · Dec 24, 07:30 UTC</span><select
        class="select-compact"
        aria-label="Overview period"
        bind:value={period}
      >
        <option value="3">Last 3 months</option><option value="6">Last 6 months</option><option
          value="12"
        >
          Last 12 months
        </option>
      </select><button
        class="btn"
        aria-label="Refresh overview"
        onclick={() => {
          refresh++;
          void app.reload();
        }}
      >
        <Icon name="Refresh" size={14} />
      </button><a class="btn primary" href="/questions?new=true">
        <Icon name="Add" size={14} />New question
      </a>
    </div>
  </div>
  {#if error}<p class="inline-error" role="alert">{error}</p>{/if}
  <div class="overview-metrics">
    <article class="metric-card">
      <div><span>Revenue</span><Icon name="Wallet" size={16} /></div>
      <strong data-testid="overview-revenue">{summary ? money(fields.revenue) : '—'}</strong>
      <footer>
        <span class="metric-change" class:negative={fields.revenue < fields.previous_revenue}>
          {summary ? percent(fields.revenue, fields.previous_revenue) : 'Loading'}
        </span><small>vs. prior {period} months</small>
      </footer>
    </article>
    <article class="metric-card">
      <div><span>Completed orders</span><Icon name="Layers" size={16} /></div>
      <strong>{summary ? number(fields.orders) : '—'}</strong>
      <footer>
        <span class="metric-change" class:negative={fields.orders < fields.previous_orders}>
          {summary ? percent(fields.orders, fields.previous_orders) : 'Loading'}
        </span><small>vs. prior {period} months</small>
      </footer>
    </article>
    <article class="metric-card">
      <div><span>Average order value</span><Icon name="ChartLine" size={16} /></div>
      <strong>{summary ? money(fields.average) : '—'}</strong>
      <footer><span class="metric-caption">Revenue / completed orders</span></footer>
    </article>
    <article class="metric-card">
      <div><span>Open investigations</span><Icon name="Compass" size={16} /></div>
      <strong>
        {app.list('investigation').filter((item) => item.status === 'Open').length}<span
          class="inline-severity"
        >
          High priority
        </span>
      </strong>
      <footer>
        <a href="/investigations">Review investigations<Icon name="ArrowRight" size={13} /></a>
      </footer>
    </article>
  </div>
  <div class="overview-primary">
    <section class="panel revenue-panel">
      <header class="panel-heading">
        <h2>Revenue performance</h2>
        <div>
          <span class="chip"><Icon name="Database" size={12} />Analytics warehouse</span><a
            class="icon-button"
            href={`/reports?id=${app.workspaceId === 'northstar' ? 'ns-' : ''}revenue-overview`}
            aria-label="Open revenue report"
          >
            <Icon name="ArrowUpRight" size={16} />
          </a>
        </div>
      </header>
      <div class="revenue-summary">
        <strong>{summary ? money(fields.revenue, true) : '—'}</strong><span>
          USD · Completed orders
        </span><span class="source-status">
          <Icon name="CheckCircle" size={13} />Approved definition
        </span>
      </div>
      <div class="overview-chart">
        {#key refresh}<QueryPanel
            sql={revenueSql}
            x="month"
            values={['Online store', 'Mobile app', 'Retail']}
            currency
            title="Revenue performance"
          />{/key}
      </div>
      <footer>
        <span>December includes data through Dec 23.</span><a href="/data?id=metric-revenue">
          Revenue v1.0<Icon name="ArrowUpRight" size={12} />
        </a>
      </footer>
    </section>
    <section class="panel attention-panel">
      <header class="panel-heading">
        <h2>Needs attention</h2>
        <span class="count">
          {app
            .list('investigation')
            .filter((item) => ['Open', 'Acknowledged'].includes(item.status)).length}
        </span>
      </header>
      <div class="attention-list">
        {#each attention as item}<a href={href(item)}>
            <div>
              <Status value={item.finding?.severity ?? 'Medium'} compact /><span>
                {item.id.replace(/.*-/, '#')}
              </span>
            </div>
            <h3>{item.title}</h3>
            <div>
              <span class="change">{item.finding?.change}</span><span>
                {app.find(item.finding?.monitorId)?.title}
              </span>
            </div>
            <footer>
              <Avatar id={item.ownerId} showName /><Icon name="ArrowUpRight" size={14} />
            </footer>
          </a>{/each}
      </div>
      <a class="attention-footer" href="/investigations">
        View all investigations<Icon name="ArrowRight" size={14} />
      </a>
    </section>
  </div>
  <div class="overview-secondary">
    <section>
      <div class="section-title">
        <h2>Reports</h2>
        <a href="/reports">View all reports<Icon name="ArrowRight" size={13} /></a>
      </div>
      <ArtifactTable items={app.list('report').slice(0, 5)} compact />
    </section>
    <section>
      <div class="section-title">
        <h2>Monitor activity</h2>
        <a href="/monitors">View monitors<Icon name="ArrowRight" size={13} /></a>
      </div>
      <div class="panel monitor-activity">
        {#each monitors as monitor}<a href={href(monitor)}>
            <span class="activity-icon" class:failing={monitor.status === 'Failing'}>
              <Icon name={monitor.status === 'Failing' ? 'AlertCircle' : 'AnalyticsUp'} size={17} />
            </span><span>
              <strong>{monitor.title}</strong><small>
                {monitor.monitor?.cadence} · {app.member(monitor.ownerId)?.name}
              </small>
            </span><Status value={monitor.status === 'Failing' ? 'Failed' : 'Passed'} compact />
          </a>{/each}
        <footer><Icon name="Clock" size={13} />Recorded checks · Dec 24, 07:30 UTC</footer>
      </div>
    </section>
  </div>
</div>

<style>
  .page-heading {
    margin-bottom: 20px;
  }
  .snapshot {
    font-size: 12px;
    color: var(--muted);
    margin-right: 5px;
  }
  .overview-metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 15px;
    margin-bottom: 21px;
  }
  .metric-card {
    border: 1px solid var(--line);
    border-radius: 8px;
    background: white;
    padding: 15px 17px 13px;
    min-height: 132px;
    box-shadow: var(--panel-shadow);
  }
  .metric-card > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    color: #5c6878;
  }
  .metric-card > div > :global(.bf-icon) {
    color: #626f82;
  }
  .metric-card > strong {
    font-size: 28px;
    letter-spacing: -0.9px;
    font-weight: 550;
    line-height: 1.3;
    display: flex;
    align-items: center;
    gap: 11px;
    margin: 9px 0 11px;
    font-variant-numeric: tabular-nums;
  }
  .metric-card footer {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--muted);
  }
  .metric-card small {
    font-size: 12px;
    color: #626f82;
  }
  .metric-change {
    font-size: 12px;
    font-weight: 500;
    color: #28794c;
  }
  .metric-change.negative {
    color: #b42b3b;
  }
  .metric-caption {
    font-size: 12px;
  }
  .inline-severity {
    font-size: 12px;
    letter-spacing: 0;
    padding: 2px 6px;
    color: #b23d49;
    border: 1px solid #f0dce0;
    background: #fff4f5;
    border-radius: 4px;
    font-weight: 400;
  }
  .metric-card footer > a {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--muted);
  }
  .overview-primary {
    display: grid;
    grid-template-columns: minmax(0, 1.85fr) minmax(280px, 1fr);
    gap: 19px;
    margin-bottom: 25px;
  }
  .revenue-panel {
    display: flex;
    flex-direction: column;
    min-height: 408px;
  }
  .panel-heading > div {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .panel-heading .chip {
    border: 0;
    padding: 0;
    color: #626f82;
    font-size: 12px;
  }
  .revenue-summary {
    display: flex;
    align-items: baseline;
    gap: 9px;
    padding: 16px 19px 0;
  }
  .revenue-summary > strong {
    font-size: 25px;
    letter-spacing: -0.65px;
    font-weight: 550;
  }
  .revenue-summary > span {
    color: var(--muted);
    font-size: 12px;
  }
  .revenue-summary .source-status {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 5px;
    color: #557461;
    font-size: 12px;
  }
  .overview-chart {
    height: 270px;
    min-width: 0;
    flex: 1;
  }
  .revenue-panel > footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--muted);
    padding: 10px 18px 13px;
  }
  .revenue-panel > footer > a {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
  }
  .count {
    font-size: 12px;
    color: var(--muted);
    padding: 0 6px;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: #f8fafc;
  }
  .attention-panel {
    display: flex;
    flex-direction: column;
  }
  .attention-list {
    flex: 1;
  }
  .attention-list > a {
    display: block;
    padding: 13px 16px 12px;
    border-bottom: 1px solid var(--line);
  }
  .attention-list > a:hover {
    background: #fcfcfe;
  }
  .attention-list > a > div:first-child {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: #626f82;
  }
  .attention-list h3 {
    font-size: 13px;
    line-height: 1.5;
    font-weight: 500;
    margin: 8px 0 7px;
  }
  .attention-list > a > div:nth-of-type(2) {
    display: flex;
    gap: 7px;
    align-items: center;
    font-size: 12px;
    color: #626f82;
  }
  .attention-list > a > div:nth-of-type(2) > span:last-child {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .change {
    color: #b23040;
    font-size: 12px;
    font-weight: 500;
  }
  .attention-list footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 11px;
    color: #626f82;
  }
  .attention-list footer :global(.person) {
    font-size: 12px;
  }
  .attention-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 11px 16px;
    font-size: 12px;
    color: var(--muted);
  }
  .attention-list > a:last-child {
    border-bottom: 0;
  }
  .overview-secondary {
    display: grid;
    grid-template-columns: minmax(0, 1.85fr) minmax(280px, 1fr);
    gap: 19px;
  }
  .monitor-activity > a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 16px;
    border-bottom: 1px solid var(--line);
    min-height: 68px;
  }
  .monitor-activity > a:hover {
    background: #fbfcfe;
  }
  .activity-icon {
    display: grid;
    place-content: center;
    width: 29px;
    height: 29px;
    flex: none;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    background: #f7f9fc;
    color: #626f82;
  }
  .activity-icon.failing {
    background: #fff4f4;
    color: #b23e4a;
    border-color: #626f82;
  }
  .monitor-activity strong {
    display: block;
    font-size: 12px;
    font-weight: 500;
  }
  .monitor-activity small {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-top: 4px;
  }
  .monitor-activity > a > :global(.status) {
    margin-left: auto;
  }
  .monitor-activity footer {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 12px;
    padding: 13px 16px;
  }
  @media (min-width: 1600px) {
    .overview-primary {
      grid-template-columns: minmax(0, 2fr) 370px;
    }
    .overview-secondary {
      grid-template-columns: minmax(0, 2fr) 370px;
    }
    .overview-chart {
      height: 310px;
    }
  }
  @media (max-width: 1180px) {
    .snapshot {
      display: none;
    }
    .metric-card > strong {
      font-size: 24px;
    }
    .metric-card {
      padding: 14px;
    }
    .metric-card small {
      font-size: 12px;
    }
    .overview-primary,
    .overview-secondary {
      grid-template-columns: minmax(0, 1.6fr) 290px;
    }
    .revenue-summary .source-status {
      display: none;
    }
    .panel-heading .chip {
      display: none;
    }
    .inline-severity {
      display: none;
    }
  }
  @media (max-width: 950px) {
    .overview-metrics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .overview-primary,
    .overview-secondary {
      grid-template-columns: 1fr;
    }
    .attention-list {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .attention-list > a {
      border-right: 1px solid var(--line);
      border-bottom: 0;
    }
    .attention-list > a:last-child {
      border-right: 0;
    }
    .attention-list footer :global(.person > span:last-child) {
      display: none;
    }
    .attention-footer {
      border-top: 1px solid var(--line);
    }
    .monitor-activity > a {
      min-height: 65px;
    }
  }
  @media (max-width: 600px) {
    .page-heading {
      flex-direction: column;
      align-items: stretch;
    }
    .page-actions {
      justify-content: flex-start;
    }
    .overview-metrics {
      gap: 10px;
    }
    .metric-card {
      min-height: 128px;
      padding: 13px;
    }
    .metric-card > strong {
      font-size: 25px;
    }
    .metric-card footer {
      gap: 4px;
      line-height: 1.3;
    }
    .metric-card footer small {
      font-size: 12px;
    }
    .revenue-summary {
      flex-wrap: wrap;
    }
    .overview-chart {
      height: 260px;
    }
    .attention-list {
      grid-template-columns: 1fr;
    }
    .attention-list > a {
      border-right: 0;
      border-bottom: 1px solid var(--line);
    }
    .attention-list footer :global(.person > span:last-child) {
      display: inline;
    }
    .revenue-panel > footer {
      font-size: 12px;
      gap: 8px;
      align-items: flex-start;
    }
    .revenue-panel > footer > span {
      max-width: 60%;
    }
    .overview-primary {
      gap: 18px;
    }
    .overview-secondary {
      gap: 22px;
    }
  }
</style>
