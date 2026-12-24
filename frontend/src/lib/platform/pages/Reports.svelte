<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { tick, untrack } from 'svelte';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { type Artifact, type ReportBlock, type BlockType, reportSql } from '../contracts';
  import { date, href, csv } from '../presentation';
  import { runQuery } from '../queries';
  import ArtifactTable from '../ui/ArtifactTable.svelte';
  import QueryPanel from '../ui/QueryPanel.svelte';
  import Status from '../ui/Status.svelte';
  import Avatar from '../ui/Avatar.svelte';
  import ShareDialog from '../ui/ShareDialog.svelte';
  const app = useApp();
  let search = $state(''),
    filter = $state('All reports'),
    owner = $state(''),
    channel = $state('All channels'),
    period = $state('12'),
    refresh = $state(0),
    layout = $state(false),
    editing = $state<Artifact | null>(null),
    error = $state(''),
    busy = $state(false),
    sharing = $state(false),
    addOpen = $state(false),
    blockDialog = $state<HTMLDialogElement>()!;
  let block = $state<ReportBlock>({
    id: '',
    title: '',
    type: 'number',
    metricId: '',
    sql: '',
    width: 'third',
    body: '',
    x: '',
    values: [],
    currency: false,
    note: ''
  });
  let blockIndex = $state(-1);
  const id = $derived(page.url.searchParams.get('id'));
  const report = $derived(id ? app.find(id) : undefined);
  const current = $derived(layout && editing ? editing : report);
  const schedules = $derived(page.url.searchParams.get('view') === 'schedules');
  const collection = $derived(page.url.searchParams.get('collection') ?? '');
  const items = $derived(
    app
      .list(schedules ? 'schedule' : 'report')
      .filter(
        (item) =>
          (!collection || item.collectionId === collection) &&
          (!owner || item.ownerId === owner) &&
          item.title.toLowerCase().includes(search.toLowerCase()) &&
          (filter !== 'Favorites' || item.favorite) &&
          (filter !== 'Drafts' || item.status === 'Draft') &&
          (filter !== 'In review' || item.status === 'In review')
      )
  );
  $effect(() => {
    const target = id;
    layout = false;
    editing = null;
    error = '';
    const defaults = untrack(() => app.find(target));
    channel = String(defaults?.properties.defaultChannel ?? 'All channels');
    period = String(defaults?.properties.defaultPeriod ?? '12');
  });
  $effect(() => {
    if (report?.kind === 'schedule') app.selectedId = report.id;
  });
  $effect(() => {
    if (addOpen) void tick().then(() => blockDialog.showModal());
  });
  function filteredSql(sql: string) {
    if (!sql.includes('public.sales_orders')) return sql;
    const clauses = [
      period === '3'
        ? "order_date >= '2026-10-01'"
        : period === '6'
          ? "order_date >= '2026-07-01'"
          : ''
    ];
    if (channel !== 'All channels') clauses.push(`channel = '${channel.replaceAll("'", "''")}'`);
    const condition = clauses.filter(Boolean).join(' AND ');
    return condition
      ? sql.replace(
          /FROM public\.sales_orders\b/i,
          `FROM (SELECT * FROM public.sales_orders WHERE ${condition}) AS sales_orders`
        )
      : sql;
  }
  function editLayout() {
    if (!report) return;
    editing = structuredClone($state.snapshot(report));
    layout = true;
  }
  async function saveLayout() {
    if (!editing) return;
    busy = true;
    error = '';
    try {
      editing.status = 'Draft';
      await app.save(editing, 'Report layout updated');
      layout = false;
      editing = null;
      app.notify('Report draft saved');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Report could not be saved.';
    } finally {
      busy = false;
    }
  }
  function move(index: number, direction: number) {
    if (!editing) return;
    const target = index + direction;
    if (target < 0 || target >= editing.blocks.length) return;
    const copy = [...editing.blocks];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    editing.blocks = copy;
  }
  function addBlock(index = -1) {
    blockIndex = index;
    block =
      index >= 0 && editing
        ? structuredClone($state.snapshot(editing.blocks[index]))
        : {
            id: crypto.randomUUID(),
            title: '',
            type: 'number',
            metricId: '',
            sql: '',
            width: 'third',
            body: '',
            x: '',
            values: [],
            currency: false,
            note: ''
          };
    addOpen = true;
  }
  function selectMetric(value: string) {
    block.metricId = value;
    const metric = app.find(value);
    if (metric) {
      block.title = metric.title;
      block.sql = metric.sql;
      block.currency = metric.unit === 'USD';
    }
  }
  function commitBlock() {
    if (!editing || !block.title.trim()) return;
    if (!['text', 'heading'].includes(block.type) && !block.sql.trim()) return;
    editing.blocks =
      blockIndex >= 0
        ? editing.blocks.map((item, index) =>
            index === blockIndex ? structuredClone($state.snapshot(block)) : item
          )
        : [...editing.blocks, structuredClone($state.snapshot(block))];
    addOpen = false;
  }
  async function exportCsv() {
    if (!report) return;
    const query =
      report.blocks.find((item) => item.type !== 'number' && item.sql)?.sql ??
      report.blocks.find((item) => item.sql)?.sql;
    if (!query) return;
    busy = true;
    try {
      const data = await runQuery({ sql: filteredSql(query), workspaceId: app.workspaceId }, 10000);
      csv(
        [...data.columns, '_report_version', '_channel', '_period_months', '_snapshot'],
        data.values.map((row) => [...row, report.version, channel, period, data.snapshotAt]),
        report.title + '.csv'
      );
      app.notify(data.truncated ? 'Exported first 10,000 rows' : 'CSV exported');
    } catch (cause) {
      app.notify(cause instanceof Error ? cause.message : 'Export failed.');
    } finally {
      busy = false;
    }
  }
  async function duplicate() {
    if (!report) return;
    const copy = await app.duplicate(report);
    await goto(href(copy));
  }
</script>

<div class="page reports-page">
  {#if report?.kind === 'report' && current}
    <div class="report-breadcrumb">
      <a href="/reports">Reports</a><Icon name="ChevronRight" size={12} /><span>
        {app.collections.find((c) => c.id === current.collectionId)?.title}
      </span>
    </div>
    <div class="page-heading">
      <div class="report-title">
        <span class="report-icon"><Icon name="GridTable" size={22} /></span>
        <div>
          <h1>{current.title}</h1>
          <div class="report-meta">
            <Status value={current.status} compact /><span>v{report.version}</span><Avatar
              id={report.ownerId}
              showName
            /><span>Updated {date(report.updatedAt)}</span>
          </div>
        </div>
      </div>
      <div class="page-actions">
        {#if layout}<button
            class="btn"
            onclick={() => {
              layout = false;
              editing = null;
            }}
          >
            Cancel
          </button><button class="btn primary" disabled={busy} onclick={saveLayout}>
            Save draft
          </button>{:else}<button class="btn" onclick={() => (app.selectedId = report.id)}>
            <Icon name="Comment" size={14} />Activity
          </button><button class="btn" onclick={() => (sharing = true)}>
            <Icon name="Share" size={14} />Share
          </button><button class="btn" disabled={!app.canEdit} onclick={editLayout}>
            <Icon name="Edit" size={14} />Edit report
          </button>{/if}
      </div>
    </div>
    {#if error}<p class="inline-error" role="alert">{error}</p>{/if}
    <div class="report-filterbar">
      <div>
        <Icon name="Filter" size={15} /><select
          class="select-compact"
          aria-label="Report channel"
          bind:value={channel}
        >
          <option>All channels</option><option>Online store</option><option>
            Mobile app
          </option><option>Retail</option>
        </select><select class="select-compact" aria-label="Report period" bind:value={period}>
          <option value="12">Last 12 months</option><option value="6">Last 6 months</option><option
            value="3"
          >
            Last 3 months
          </option>
        </select><span class="filter-scope">Order metrics</span>
      </div>
      <div>
        {#if layout}<button
            class="btn"
            onclick={() => {
              if (editing) {
                editing.properties.defaultChannel = channel;
                editing.properties.defaultPeriod = period;
                app.notify('Defaults applied to this draft');
              }
            }}
          >
            Use as defaults
          </button><button class="btn primary" onclick={() => addBlock()}>
            <Icon name="Add" size={14} />Add block
          </button>{:else}<span class="snapshot">Snapshot · Dec 24, 07:30 UTC</span><button
            class="icon-button"
            aria-label="Refresh report"
            onclick={() => refresh++}
          >
            <Icon name="Refresh" size={15} />
          </button><button class="btn" disabled={busy} onclick={exportCsv}>
            <Icon name="Download" size={14} />CSV
          </button><button
            class="icon-button"
            aria-label="Duplicate report"
            disabled={!app.canEdit}
            onclick={duplicate}
          >
            <Icon name="Copy" size={15} />
          </button>{/if}
      </div>
    </div>
    {#if layout}<div class="info-strip edit-strip">
        <Icon name="Edit" size={15} />Editing a draft · Use the arrows to reorder blocks. Published
        revisions remain in history.
      </div>{/if}
    <div class="report-grid">
      {#each current.blocks as item, index}<section
          class="report-block"
          class:full={item.width === 'full'}
          class:half={item.width === 'half'}
          class:third={item.width === 'third'}
          class:text-block={['text', 'heading'].includes(item.type)}
          class:metric-block={item.type === 'number'}
        >
          <header>
            <h2>{item.title}</h2>
            {#if layout}<div class="block-actions">
                <button
                  class="icon-button"
                  aria-label={`Move ${item.title} up`}
                  disabled={index === 0}
                  onclick={() => move(index, -1)}
                >
                  <Icon name="ArrowUp" size={13} />
                </button><button
                  class="icon-button"
                  aria-label={`Move ${item.title} down`}
                  disabled={index === current.blocks.length - 1}
                  onclick={() => move(index, 1)}
                >
                  <Icon name="ArrowDown" size={13} />
                </button><button
                  class="icon-button"
                  aria-label={`Edit ${item.title} block`}
                  onclick={() => addBlock(index)}
                >
                  <Icon name="Edit" size={13} />
                </button><button
                  class="icon-button"
                  aria-label={`Remove ${item.title}`}
                  onclick={() => {
                    if (editing) editing.blocks = editing.blocks.filter((_, i) => i !== index);
                  }}
                >
                  <Icon name="Close" size={13} />
                </button>
              </div>{:else}<button
                class="icon-button"
                aria-label={`${item.title} definition`}
                onclick={() => {
                  if (item.metricId) app.selectedId = item.metricId;
                  else {
                    app.sql = item.sql;
                    app.queryName = item.title;
                    void goto('/studio');
                  }
                }}
              >
                <Icon name={item.metricId ? 'InfoCircle' : 'Terminal'} size={14} />
              </button>{/if}
          </header>
          {#if ['text', 'heading'].includes(item.type)}<div class="report-text">
              {item.body}
            </div>{:else}<div
              class="block-content"
              class:table-block={['table', 'record', 'cohort'].includes(item.type)}
            >
              {#key refresh}<QueryPanel
                  sql={filteredSql(item.sql)}
                  type={item.type}
                  x={item.x}
                  values={item.values}
                  currency={item.currency}
                  note={item.type === 'number' ? item.note : ''}
                  title={item.title}
                />{/key}
            </div>{/if}{#if item.type !== 'number' && item.note}<footer>{item.note}</footer>{/if}
        </section>{:else}<div class="empty-state report-empty">
          <Icon name="GridTable" size={25} />
          <h2>No blocks in this draft</h2>
          <button
            class="btn"
            disabled={!app.canEdit}
            onclick={() => {
              if (!layout) editLayout();
              addBlock();
            }}
          >
            Add a block
          </button>
        </div>{/each}
    </div>
    {#if current.body}<div class="report-notes">
        <Icon name="InfoCircle" size={15} />
        <p>{current.body}</p>
      </div>{/if}
    <div class="report-bottom">
      <span>
        <Icon name="Shield" size={13} />Workspace access · Analytics warehouse · December is a
        partial period
      </span><button
        class="btn subtle"
        disabled={!app.canEdit}
        onclick={() => app.create('schedule')}
      >
        Schedule delivery<Icon name="ChevronRight" size={13} />
      </button>
    </div>
    {#if sharing}<ShareDialog item={report} close={() => (sharing = false)} />{/if}
  {:else}
    <div class="page-heading">
      <div class="heading-title">
        <h1>
          {collection
            ? (app.collections.find((c) => c.id === collection)?.title ?? 'Reports')
            : 'Reports'}
        </h1>
        <span>{items.length}</span>
      </div>
      <div class="page-actions">
        <button class="btn" disabled={!app.canEdit} onclick={() => app.create('schedule')}>
          <Icon name="Clock" size={14} />Schedule delivery
        </button><button
          class="btn"
          disabled={!app.canEdit}
          onclick={() => (app.draftKind = 'report')}
        >
          <Icon name="Edit" size={14} />Draft from request
        </button><button
          class="btn primary"
          disabled={!app.canEdit}
          onclick={() => app.create('report')}
        >
          <Icon name="Add" size={14} />New report
        </button>
      </div>
    </div>
    <div class="tabs">
      <a href="/reports" class:active={!schedules}>
        Reports<span class="tab-count">{app.list('report').length}</span>
      </a><a href="/reports?view=schedules" class:active={schedules}>
        Delivery schedules<span class="tab-count">{app.list('schedule').length}</span>
      </a>
    </div>
    {#if !schedules && !collection && !search && filter === 'All reports'}<section
        class="pinned-reports"
      >
        {#each app
          .list('report')
          .filter((r) => r.favorite)
          .slice(0, 2) as item}<a class="pinned-report" href={href(item)}>
            <div class="pinned-top">
              <span class="report-icon"><Icon name="GridTable" size={19} /></span><Status
                value={item.status}
                compact
              /><Icon name="ArrowUpRight" size={16} />
            </div>
            <h2>{item.title}</h2>
            <p>
              {item.blocks.length} blocks · {app.collections.find((c) => c.id === item.collectionId)
                ?.title}
            </p>
            <footer>
              <Avatar id={item.ownerId} showName /><span>{date(item.updatedAt)}</span>
            </footer>
          </a>{/each}<button
          class="new-report-card"
          disabled={!app.canEdit}
          onclick={() => app.create('report', app.list('report')[0]?.id)}
        >
          <span><Icon name="Add" size={20} /></span><strong>Use a report template</strong><small>
            Revenue · 6 metric and chart blocks
          </small>
        </button>
      </section>{/if}
    <div class="toolbar">
      <label class="search-field">
        <Icon name="Search" size={16} /><input
          bind:value={search}
          aria-label="Search reports"
          placeholder={schedules ? 'Search schedules…' : 'Search reports…'}
        />
      </label>{#if !schedules}<select
          class="select-compact"
          bind:value={filter}
          aria-label="Report status"
        >
          <option>All reports</option><option>Favorites</option><option>Drafts</option><option>
            In review
          </option>
        </select>{/if}<select class="select-compact" bind:value={owner} aria-label="Report owner">
        <option value="">All owners</option>{#each app.members as member}<option value={member.id}>
            {member.name}
          </option>{/each}
      </select><span class="toolbar-end item-count">
        {items.length}
        {schedules ? 'schedules' : 'reports'}
      </span>
    </div>
    {#if schedules}<div class="info-strip schedule-note">
        <Icon name="Clock" size={15} />Local schedules retain report versions, filters, recipients,
        and timezones. Delivery starts when the job service is connected.
      </div>{/if}<ArtifactTable {items} />
  {/if}
</div>
{#if addOpen}<dialog
    class="block-dialog"
    bind:this={blockDialog}
    oncancel={() => (addOpen = false)}
    aria-labelledby="block-dialog-title"
  >
    <form
      onsubmit={(e) => {
        e.preventDefault();
        commitBlock();
      }}
    >
      <header>
        <h2 id="block-dialog-title">{blockIndex < 0 ? 'Add' : 'Edit'} report block</h2>
        <button
          type="button"
          class="icon-button"
          aria-label="Close block editor"
          onclick={() => (addOpen = false)}
        >
          <Icon name="Close" size={17} />
        </button>
      </header>
      <div class="form-grid">
        <label>
          <span class="field-label">Type</span><select
            class="field"
            aria-label="Type"
            bind:value={block.type}
          >
            <option value="number">Metric</option><option value="line">Line</option><option
              value="bar"
            >
              Vertical bar
            </option><option value="horizontal">Ranking</option><option value="table">
              Table
            </option><option value="record">Single record</option><option value="funnel">
              Funnel
            </option><option value="cohort">Cohort retention</option><option value="waterfall">
              Waterfall
            </option><option value="text">Text</option><option value="heading">
              Section heading
            </option>
          </select>
        </label><label>
          <span class="field-label">Width</span><select
            class="field"
            aria-label="Width"
            bind:value={block.width}
          >
            <option value="third">One third</option><option value="half">One half</option><option
              value="full"
            >
              Full width
            </option>
          </select>
        </label>{#if !['text', 'heading'].includes(block.type)}<label class="full">
            <span class="field-label">Approved metric</span><select
              class="field"
              value={block.metricId}
              onchange={(e) => selectMetric(e.currentTarget.value)}
            >
              <option value="">Custom SQL</option>{#each app
                .list('metric')
                .filter((m) => m.status === 'Approved') as metric}<option value={metric.id}>
                  {metric.title}
                </option>{/each}
            </select>
          </label>{/if}<label class="full">
          <span class="field-label">Title</span><input
            class="field"
            bind:value={block.title}
            required
          />
        </label>{#if ['text', 'heading'].includes(block.type)}<label class="full">
            <span class="field-label">Content</span><textarea
              class="field"
              rows="5"
              bind:value={block.body}></textarea>
          </label>{:else}<label class="full">
            <span class="field-label">SQL</span><textarea
              class="field sql-field"
              rows="6"
              bind:value={block.sql}
              required></textarea>
          </label>{#if block.type !== 'number'}<label>
              <span class="field-label">Category / X axis</span><input
                class="field"
                bind:value={block.x}
                placeholder="First result column"
              />
            </label><label>
              <span class="field-label">Value columns (comma separated)</span><input
                class="field"
                value={block.values.join(', ')}
                onchange={(e) =>
                  (block.values = e.currentTarget.value
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean))}
              />
            </label>{/if}<label class="full">
            <input type="checkbox" bind:checked={block.currency} /> Format values as USD
          </label>{/if}<label class="full">
          <span class="field-label">Method / caveat</span><input
            class="field"
            bind:value={block.note}
          />
        </label>
      </div>
      <footer>
        <button type="button" class="btn" onclick={() => (addOpen = false)}>Cancel</button><button
          class="btn primary"
          disabled={!block.title.trim()}
        >
          Apply block
        </button>
      </footer>
    </form>
  </dialog>{/if}

<style>
  .report-breadcrumb {
    display: flex;
    gap: 8px;
    align-items: center;
    color: var(--muted);
    font-size: 12px;
    margin-bottom: 16px;
  }
  .report-title {
    display: flex;
    gap: 13px;
    align-items: center;
  }
  .report-icon {
    display: grid;
    place-content: center;
    width: 40px;
    height: 40px;
    border: 1px solid #e1e5eb;
    border-radius: 8px;
    color: #647184;
    background: white;
  }
  .report-meta {
    display: flex;
    align-items: center;
    gap: 11px;
    margin-top: 7px;
    font-size: 12px;
    color: var(--muted);
  }
  .report-filterbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    padding: 12px 0;
    margin-bottom: 20px;
  }
  .report-filterbar > div {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .report-filterbar > div > :global(svg) {
    color: var(--muted);
  }
  .snapshot,
  .filter-scope {
    font-size: 12px;
    color: var(--muted);
  }
  .snapshot {
    margin-right: 4px;
  }
  .report-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 16px;
  }
  .report-block {
    border: 1px solid #e1e5eb;
    border-radius: 9px;
    background: #fff;
    box-shadow: var(--panel-shadow);
    min-width: 0;
    overflow: hidden;
  }
  .report-block.full {
    grid-column: span 6;
  }
  .report-block.half {
    grid-column: span 3;
  }
  .report-block.third {
    grid-column: span 2;
  }
  .report-block > header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 12px 16px 6px;
    min-height: 43px;
  }
  .report-block h2 {
    font-size: 13px;
    font-weight: 500;
  }
  .block-content {
    height: 287px;
  }
  .metric-block .block-content {
    height: 91px;
  }
  .report-block footer {
    padding: 0 17px 14px;
    font-size: 12px;
    color: var(--muted);
  }
  .block-content.table-block {
    height: auto;
    min-height: 240px;
    max-height: 510px;
    overflow: auto;
  }
  .block-actions {
    display: flex;
    gap: 0;
  }
  .block-actions .icon-button {
    width: 25px;
    height: 25px;
  }
  .report-text {
    font-size: 13px;
    color: #566172;
    line-height: 1.8;
    white-space: pre-wrap;
    padding: 10px 17px 18px;
  }
  .text-block {
    box-shadow: none;
    background: transparent;
    border-color: transparent;
  }
  .text-block header {
    padding-left: 0;
  }
  .text-block h2 {
    font-size: 17px;
  }
  .text-block .report-text {
    padding-left: 0;
  }
  .report-notes {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 18px;
    padding: 13px 15px;
    background: #f3f5f8;
    border-radius: 6px;
    font-size: 12px;
    color: var(--muted);
  }
  .report-notes :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .report-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 16px;
    gap: 12px;
  }
  .report-bottom > span {
    display: flex;
    gap: 6px;
    align-items: center;
    color: var(--muted);
    font-size: 12px;
  }
  .report-empty {
    grid-column: span 6;
    border: 1px dashed #cbd3df;
    background: #fff;
    border-radius: 8px;
    min-height: 260px;
  }
  .edit-strip {
    margin-bottom: 17px;
  }
  .pinned-reports {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 15px;
    margin: 23px 0 25px;
  }
  .pinned-report {
    padding: 18px 18px 14px;
    border: 1px solid var(--line);
    background: white;
    border-radius: 9px;
    box-shadow: var(--panel-shadow);
  }
  .pinned-report:hover {
    border-color: #626f82;
  }
  .pinned-top {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .pinned-top > .report-icon {
    width: 33px;
    height: 33px;
    background: #f7f9fc;
  }
  .pinned-top > :global(svg:last-child) {
    margin-left: auto;
    color: var(--muted);
  }
  .pinned-report h2 {
    font-size: 15px;
    font-weight: 550;
    margin: 16px 0 5px;
  }
  .pinned-report p {
    font-size: 12px;
    color: var(--muted);
  }
  .pinned-report footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 20px;
    font-size: 12px;
    color: var(--muted);
  }
  .new-report-card {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 8px;
    background: #f8fafc;
    border: 1px dashed #d0d7e1;
    border-radius: 9px;
  }
  .new-report-card > span {
    width: 32px;
    height: 32px;
    border: 1px solid #dce2ea;
    background: white;
    border-radius: 7px;
    display: grid;
    place-content: center;
    margin-bottom: 4px;
    color: #626f82;
  }
  .new-report-card strong {
    font-size: 13px;
    font-weight: 500;
  }
  .new-report-card small {
    font-size: 12px;
    color: var(--muted);
  }
  .item-count {
    font-size: 12px;
    color: var(--muted);
  }
  .schedule-note {
    margin-bottom: 16px;
  }
  .block-dialog {
    width: min(610px, calc(100vw - 28px));
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 0;
    max-height: 90dvh;
    color: var(--text);
    box-shadow: 0 20px 70px #19213728;
  }
  .block-dialog::backdrop {
    background: #17223838;
    backdrop-filter: blur(2px);
  }
  .block-dialog form {
    max-height: 90dvh;
    display: flex;
    flex-direction: column;
  }
  .block-dialog header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 17px 22px;
    border-bottom: 1px solid var(--line);
  }
  .block-dialog h2 {
    font-size: 17px;
  }
  .block-dialog .form-grid {
    padding: 22px;
    overflow: auto;
  }
  .block-dialog footer {
    padding: 14px 22px;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    border-top: 1px solid var(--line);
  }
  .sql-field {
    font-family: ui-monospace, monospace !important;
    font-size: 12px !important;
  }
  @media (max-width: 1150px) {
    .snapshot,
    .filter-scope {
      display: none;
    }
    .report-title h1 {
      font-size: 21px;
    }
    .report-meta > span:last-child {
      display: none;
    }
    .report-icon {
      width: 34px;
      height: 34px;
    }
    .report-block.third {
      grid-column: span 2;
    }
    .block-actions .icon-button {
      width: 22px;
    }
    .report-bottom > span {
      max-width: 70%;
    }
  }
  @media (max-width: 800px) {
    .pinned-reports {
      grid-template-columns: 1fr 1fr;
    }
    .new-report-card {
      min-height: 130px;
      grid-column: span 2;
    }
    .report-meta {
      gap: 7px;
      flex-wrap: wrap;
    }
    .report-meta :global(.person) {
      display: none;
    }
    .report-filterbar {
      flex-wrap: wrap;
    }
    .report-block.third,
    .report-block.half {
      grid-column: span 6;
    }
    .report-bottom {
      flex-direction: column;
      align-items: flex-start;
    }
    .report-bottom > span {
      max-width: none;
    }
    .report-title > .report-icon {
      display: none;
    }
    .page-heading {
      flex-wrap: wrap;
    }
    .report-breadcrumb {
      margin-bottom: 12px;
    }
    .report-filterbar > div:last-child {
      margin-left: auto;
    }
  }
  @media (max-width: 500px) {
    .pinned-reports {
      grid-template-columns: 1fr;
    }
    .new-report-card {
      grid-column: auto;
    }
    .report-grid {
      gap: 12px;
    }
    .page-heading h1 {
      font-size: 20px;
    }
    .report-filterbar > div {
      flex-wrap: wrap;
    }
    .report-filterbar .select-compact {
      max-width: 160px;
    }
    .page-actions .btn {
      padding: 6px 9px;
    }
  }
</style>
