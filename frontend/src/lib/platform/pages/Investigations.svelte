<script lang="ts">
  import { page } from '$app/state';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { date, href, money, number } from '../presentation';
  import { checkMonitor } from '../actions';
  import ArtifactTable from '../ui/ArtifactTable.svelte';
  import Status from '../ui/Status.svelte';
  import Avatar from '../ui/Avatar.svelte';
  import QueryPanel from '../ui/QueryPanel.svelte';
  const app = useApp();
  let search = $state(''),
    filter = $state('Open'),
    severity = $state(''),
    owner = $state(''),
    comment = $state(''),
    resolution = $state(''),
    handoff = $state(''),
    nextReview = $state(''),
    busy = $state(false),
    error = $state('');
  const item = $derived(app.find(page.url.searchParams.get('id')));
  const finding = $derived(item?.finding);
  const monitor = $derived(app.find(finding?.monitorId));
  const metric = $derived(app.find(monitor?.monitor?.metricId));
  const items = $derived(
    app
      .list('investigation')
      .filter(
        (entry) =>
          (filter === 'All' ||
            (filter === 'Open' && ['Open', 'Acknowledged'].includes(entry.status)) ||
            filter === entry.status) &&
          (!severity || entry.finding?.severity === severity) &&
          (!owner || entry.ownerId === owner) &&
          entry.title.toLowerCase().includes(search.toLowerCase())
      )
  );
  $effect(() => {
    item?.id;
    comment = '';
    resolution = '';
    error = '';
    handoff = finding?.handoff ?? '';
    nextReview = finding?.nextReview?.slice(0, 16) ?? '';
  });
  const value = (n: number) => (finding?.unit === 'USD' ? money(n) : number(n));
  async function addComment() {
    if (!item || !comment.trim()) return;
    try {
      await app.comment(item, comment);
      comment = '';
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Comment failed.';
    }
  }
  async function recheck() {
    if (!monitor) return;
    busy = true;
    try {
      const run = await checkMonitor(app, monitor);
      if (item)
        await app.comment(app.find(item.id)!, `Recheck ${run.status.toLowerCase()}: ${run.note}`);
      app.notify('Recheck recorded');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Recheck failed.';
    } finally {
      busy = false;
    }
  }
  async function resolve(status: 'Resolved' | 'Dismissed') {
    if (!item || !resolution.trim()) return;
    try {
      await app.save(
        {
          ...$state.snapshot(item),
          status,
          properties: {
            ...item.properties,
            resolution: resolution.trim(),
            resolvedAt: new Date().toISOString()
          }
        },
        status + ': ' + resolution
      );
      resolution = '';
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not update investigation.';
    }
  }
  async function saveHandoff() {
    if (!item || !finding) return;
    try {
      await app.save(
        {
          ...$state.snapshot(item),
          finding: {
            ...finding,
            handoff,
            nextReview: nextReview ? new Date(nextReview).toISOString() : ''
          }
        },
        'Handoff updated'
      );
      app.notify('Handoff saved');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not save handoff.';
    }
  }
</script>

<div class="page">
  {#if item?.kind === 'investigation' && finding}<a class="back-link" href="/investigations">
      <Icon name="ArrowLeft" size={13} />Investigations
    </a>
    <div class="page-heading">
      <div>
        <div class="case-id">
          {item.id.replace('ns-', '').replace('investigation-', 'INV-')}<Status
            value={finding.severity}
            compact
          />
        </div>
        <h1>{item.title}</h1>
        <div class="detail-meta">
          <Status value={item.status} /><Avatar id={item.ownerId} showName /><span>
            Opened {date(item.createdAt, true)}
          </span>
        </div>
      </div>
      <div class="page-actions">
        <button class="btn" onclick={() => (app.selectedId = item.id)}>History</button><button
          class="btn"
          disabled={busy || !monitor || (!app.canEdit && !app.canReview)}
          onclick={recheck}
        >
          <Icon name="Refresh" size={14} />{busy ? 'Rechecking…' : 'Recheck'}
        </button>{#if item.status === 'Open'}<button
            class="btn primary"
            disabled={!app.canEdit && !app.canReview}
            onclick={() => app.status(item, 'Acknowledged', 'Acknowledged')}
          >
            Acknowledge
          </button>{:else if ['Resolved', 'Dismissed'].includes(item.status)}<button
            class="btn"
            disabled={!app.canEdit && !app.canReview}
            onclick={() => app.status(item, 'Open', 'Reopened')}
          >
            Reopen
          </button>{/if}
      </div>
    </div>
    {#if error}<p class="inline-error" role="alert">{error}</p>{/if}
    <div class="case-layout">
      <div class="case-main">
        <div class="observation">
          <div>
            <span>Observed</span><strong>{value(finding.current)}</strong><small>
              {finding.change} from baseline
            </small>
          </div>
          <Icon name="ArrowLeft" size={18} />
          <div>
            <span>Comparable baseline</span><strong>{value(finding.baseline)}</strong><small>
              Recorded evaluation window
            </small>
          </div>
          <div class="observation-source">
            <Icon name="Database" size={17} /><span>
              {monitor?.title ?? 'Manual investigation'}<small>Snapshot · Dec 24, 07:30 UTC</small>
            </span>
          </div>
        </div>
        <section class="panel case-section">
          <header class="panel-heading">
            <h2>Assessment</h2>
            <span class="chip">Hypothesis · unconfirmed</span>
          </header>
          <div class="assessment">
            <p>{item.body}</p>
            <h3>Working hypothesis</h3>
            <p>{finding.hypothesis}</p>
            <div class="info-strip">
              <Icon name="InfoCircle" size={15} />The observed change does not establish causality.
              Validate data health and the comparable population before taking action.
            </div>
          </div>
        </section>
        <section class="panel case-section">
          <header class="panel-heading">
            <h2>Evidence checks</h2>
            <span class="muted">
              {finding.checks.filter((c) => c.status === 'Passed').length} of {finding.checks
                .length} verified
            </span>
          </header>
          {#each finding.checks as check}<div class="evidence-check">
              <span
                class:unknown={check.status === 'Unknown'}
                class:failed={check.status === 'Failed'}
                class="check-icon"
              >
                <Icon
                  name={check.status === 'Passed'
                    ? 'CheckCircle'
                    : check.status === 'Failed'
                      ? 'AlertCircle'
                      : 'Clock'}
                  size={17}
                />
              </span>
              <div>
                <h3>{check.title}</h3>
                <p>{check.detail}</p>
              </div>
              <Status value={check.status} compact />
            </div>{/each}
        </section>
        {#if metric?.sql}<section class="panel case-section">
            <header class="panel-heading">
              <h2>Supporting metric</h2>
              <button class="btn subtle" onclick={() => app.openSql(metric)}>
                <Icon name="Terminal" size={13} />View SQL
              </button>
            </header>
            <div class="supporting-metric">
              <QueryPanel sql={metric.sql} type="table" title={metric.title} />
            </div>
            <footer class="case-panel-footer">
              <button onclick={() => (app.selectedId = metric.id)}>
                <Icon name="Function" size={13} />{metric.title} · v{metric.version}
              </button><Status value={metric.status} compact />
            </footer>
          </section>{/if}
        <section class="panel case-section">
          <header class="panel-heading">
            <h2>Activity</h2>
            <span class="muted">{item.comments.length} comments</span>
          </header>
          <div class="case-comments">
            {#each item.comments as entry}<article>
                <Avatar id={entry.authorId} />
                <div>
                  <div>
                    <strong>{app.member(entry.authorId)?.name}</strong><time>
                      {date(entry.createdAt, true)}
                    </time>
                  </div>
                  <p>{entry.body}</p>
                  <small>Revision {entry.revision}</small>
                </div>
              </article>{:else}<p class="muted no-comments">
                No activity notes.
              </p>{/each}{#if app.canEdit || app.canReview}<form
                onsubmit={(e) => {
                  e.preventDefault();
                  void addComment();
                }}
              >
                <label class="sr-only" for="case-comment">Add investigation note</label><textarea
                  class="field"
                  id="case-comment"
                  rows="3"
                  bind:value={comment}
                  placeholder="Add an observation, source, or next step…"></textarea><button
                  class="btn primary"
                  disabled={!comment.trim()}
                >
                  Post note
                </button>
              </form>{/if}
          </div>
        </section>
      </div>
      <aside class="case-sidebar">
        <section class="panel case-properties">
          <h2>Details</h2>
          <label>
            <span class="field-label">Assignee</span><select
              class="field"
              value={item.ownerId}
              disabled={!app.canEdit && !app.canReview}
              onchange={(e) =>
                app
                  .save({ ...$state.snapshot(item), ownerId: e.currentTarget.value }, 'Assigned')
                  .catch((cause) => app.notify(cause.message))}
            >
              {#each app.members as person}<option value={person.id}>{person.name}</option>{/each}
            </select>
          </label>
          <dl>
            <dt>Status</dt>
            <dd><Status value={item.status} compact /></dd>
            <dt>Priority</dt>
            <dd><Status value={finding.severity} compact /></dd>
            <dt>Source</dt>
            <dd>Analytics warehouse</dd>
            <dt>Monitor</dt>
            <dd>
              {#if monitor}<a href={href(monitor)}>
                  {monitor.title}<Icon name="ArrowUpRight" size={12} />
                </a>{:else}Manual{/if}
            </dd>
            <dt>Scope</dt>
            <dd>{app.workspace?.name}</dd>
          </dl>
        </section>
        <section class="panel case-properties">
          <h2>Handoff</h2>
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void saveHandoff();
            }}
          >
            <label>
              <span class="field-label">Next step and owner</span><textarea
                class="field"
                rows="4"
                bind:value={handoff}
                disabled={!app.canEdit && !app.canReview}></textarea>
            </label><label>
              <span class="field-label">Next review</span><input
                class="field"
                type="datetime-local"
                bind:value={nextReview}
                disabled={!app.canEdit && !app.canReview}
              />
            </label><button class="btn" disabled={!app.canEdit && !app.canReview}>
              Save handoff
            </button>
          </form>
        </section>
        <section class="panel case-properties">
          <h2>Disposition</h2>
          {#if item.properties.resolution}<p class="resolution-note">
              {String(item.properties.resolution)}
            </p>{/if}{#if !['Resolved', 'Dismissed'].includes(item.status)}<label>
              <span class="field-label">Resolution or dismissal reason</span><textarea
                class="field"
                rows="3"
                bind:value={resolution}
                disabled={!app.canEdit && !app.canReview}></textarea>
            </label>
            <div class="page-actions">
              <button
                class="btn"
                disabled={!resolution.trim() || (!app.canEdit && !app.canReview)}
                onclick={() => resolve('Dismissed')}
              >
                Dismiss
              </button><button
                class="btn primary"
                disabled={!resolution.trim() || (!app.canEdit && !app.canReview)}
                onclick={() => resolve('Resolved')}
              >
                Resolve
              </button>
            </div>{/if}
        </section>
      </aside>
    </div>
  {:else}<div class="page-heading">
      <div class="heading-title">
        <h1>Investigations</h1>
        <span>
          {app.list('investigation').filter((i) => ['Open', 'Acknowledged'].includes(i.status))
            .length} open
        </span>
      </div>
      <a class="btn" href="/monitors"><Icon name="AnalyticsUp" size={14} />Manage monitors</a>
    </div>
    <div class="tabs">
      {#each ['Open', 'Acknowledged', 'Resolved', 'Dismissed', 'All'] as name}<button
          class:active={filter === name}
          onclick={() => (filter = name)}
        >
          {name}{#if name === 'Open'}<span class="tab-count">
              {app.list('investigation').filter((i) => ['Open', 'Acknowledged'].includes(i.status))
                .length}
            </span>{/if}
        </button>{/each}
    </div>
    <div class="toolbar">
      <label class="search-field">
        <Icon name="Search" size={16} /><input
          aria-label="Search investigations"
          bind:value={search}
          placeholder="Search investigations…"
        />
      </label><select class="select-compact" aria-label="Severity" bind:value={severity}>
        <option value="">All priorities</option><option>High</option><option>Medium</option><option>
          Low
        </option>
      </select><select class="select-compact" aria-label="Assignee" bind:value={owner}>
        <option value="">All assignees</option>{#each app.members as person}<option
            value={person.id}
          >
            {person.name}
          </option>{/each}
      </select><span class="toolbar-end count-note muted">{items.length} investigations</span>
    </div>
    <ArtifactTable {items} />{/if}
</div>

<style>
  .case-id {
    display: flex;
    gap: 10px;
    align-items: center;
    color: var(--muted);
    font-size: 12px;
    margin-bottom: 8px;
  }
  .case-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 288px;
    gap: 20px;
  }
  .case-section {
    margin-bottom: 19px;
    overflow: hidden;
  }
  .observation {
    display: flex;
    align-items: center;
    gap: 24px;
    padding: 20px 22px;
    background: white;
    border: 1px solid var(--line);
    border-radius: 9px;
    margin-bottom: 19px;
  }
  .observation > div {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .observation span,
  .observation small {
    font-size: 12px;
    color: var(--muted);
  }
  .observation strong {
    font-size: 27px;
    letter-spacing: -0.7px;
    font-weight: 550;
    font-variant-numeric: tabular-nums;
  }
  .observation > div:first-child small {
    color: #b52d3c;
  }
  .observation > :global(svg) {
    color: #626f82;
  }
  .observation > .observation-source {
    margin-left: auto;
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    max-width: 170px;
  }
  .observation-source span {
    line-height: 1.5;
  }
  .observation-source small {
    display: block;
    margin-top: 5px;
  }
  .case-section .panel-heading > .muted {
    font-size: 12px;
  }
  .assessment {
    padding: 20px 22px;
    font-size: 13px;
    line-height: 1.85;
  }
  .assessment > p {
    white-space: pre-line;
  }
  .assessment h3 {
    font-size: 13px;
    margin: 19px 0 5px;
  }
  .assessment .info-strip {
    margin-top: 20px;
    line-height: 1.7;
    align-items: flex-start;
  }
  .assessment :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .evidence-check {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 17px 20px;
    border-bottom: 1px solid var(--line);
  }
  .evidence-check:last-child {
    border: 0;
  }
  .check-icon {
    color: #626f82;
    margin-top: 2px;
  }
  .check-icon.unknown {
    color: #626f82;
  }
  .check-icon.failed {
    color: #b52d3c;
  }
  .evidence-check > div {
    flex: 1;
  }
  .evidence-check h3 {
    font-size: 13px;
    font-weight: 500;
  }
  .evidence-check p {
    font-size: 12px;
    color: var(--muted);
    line-height: 1.7;
    margin-top: 5px;
  }
  .supporting-metric {
    min-height: 110px;
  }
  .case-panel-footer {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    padding: 12px 20px;
    border-top: 1px solid var(--line);
  }
  .case-panel-footer > button {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 12px;
    color: var(--muted);
  }
  .case-comments {
    padding: 19px 21px;
  }
  .case-comments article {
    display: flex;
    gap: 10px;
    padding-bottom: 18px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 18px;
  }
  .case-comments article > div {
    flex: 1;
  }
  .case-comments article > div > div {
    display: flex;
    gap: 10px;
    align-items: center;
    font-size: 12px;
  }
  .case-comments strong {
    font-weight: 500;
  }
  .case-comments time {
    color: var(--muted);
    margin-left: auto;
  }
  .case-comments p {
    font-size: 13px;
    line-height: 1.8;
    margin: 8px 0 4px;
    white-space: pre-line;
  }
  .case-comments small {
    font-size: 12px;
    color: var(--muted);
  }
  .case-comments form > button {
    margin: 10px 0 0 auto;
    display: flex;
  }
  .case-comments .no-comments {
    font-size: 12px;
  }
  .case-properties {
    padding: 18px 19px;
    margin-bottom: 18px;
  }
  .case-properties h2 {
    font-size: 14px;
    margin-bottom: 17px;
  }
  .case-properties label {
    display: block;
    margin-bottom: 16px;
  }
  .case-properties dl {
    display: grid;
    grid-template-columns: 68px 1fr;
    gap: 15px 10px;
    font-size: 12px;
    margin-top: 19px;
  }
  .case-properties dt {
    color: var(--muted);
  }
  .case-properties dd {
    margin: 0;
  }
  .case-properties dd a {
    display: inline-flex;
    gap: 5px;
    align-items: center;
  }
  .resolution-note {
    font-size: 13px;
    line-height: 1.8;
  }
  .count-note {
    font-size: 12px;
  }
  @media (max-width: 1250px) {
    .observation > .observation-source {
      display: none;
    }
  }
  @media (max-width: 1000px) {
    .case-layout {
      grid-template-columns: 1fr;
    }
    .case-sidebar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    .case-properties {
      margin: 0;
    }
    .case-properties:last-child {
      grid-column: span 2;
    }
  }
  @media (max-width: 600px) {
    .case-sidebar {
      grid-template-columns: 1fr;
    }
    .case-properties:last-child {
      grid-column: auto;
    }
    .observation {
      gap: 14px;
      padding: 17px;
    }
    .observation strong {
      font-size: 24px;
    }
    .observation small {
      font-size: 12px;
    }
    .page-heading {
      flex-direction: column;
    }
    .evidence-check {
      padding: 15px;
    }
    .evidence-check > :global(.status) {
      display: none;
    }
    .case-comments time {
      font-size: 12px;
    }
    .case-comments article > div > div {
      flex-wrap: wrap;
    }
    .assessment {
      padding: 18px;
    }
  }
</style>
