<script lang="ts">
  import { page } from '$app/state';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { checkMonitor } from '../actions';
  import { date, href } from '../presentation';
  import ArtifactTable from '../ui/ArtifactTable.svelte';
  import Status from '../ui/Status.svelte';
  import Avatar from '../ui/Avatar.svelte';
  import QueryPanel from '../ui/QueryPanel.svelte';
  const app = useApp();
  let search = $state(''),
    status = $state('All monitors'),
    busy = $state(false),
    message = $state(''),
    snooze = $state(false),
    reason = $state(''),
    until = $state('2026-12-25T09:00');
  let controller: AbortController;
  const monitor = $derived(app.find(page.url.searchParams.get('id')));
  const items = $derived(
    app
      .list('monitor')
      .filter(
        (item) =>
          item.title.toLowerCase().includes(search.toLowerCase()) &&
          (status === 'All monitors' || item.status === status)
      )
  );
  const runs = $derived(
    (app.state?.runs ?? [])
      .filter(
        (run) => run.workspaceId === app.workspaceId && (!monitor || run.artifactId === monitor.id)
      )
      .slice(0, 20)
  );
  async function run() {
    if (!monitor) return;
    busy = true;
    message = '';
    controller = new AbortController();
    try {
      const result = await checkMonitor(app, monitor, controller.signal);
      message = result.note;
    } catch (error) {
      message = error instanceof Error ? error.message : 'Check failed.';
    } finally {
      busy = false;
    }
  }
  async function suppress() {
    if (!monitor?.monitor || !reason.trim() || !until) return;
    try {
      if (new Date(until).getTime() <= Date.now()) throw new Error('Choose a future time.');
      await app.save(
        {
          ...$state.snapshot(monitor),
          status: 'Snoozed',
          monitor: {
            ...monitor.monitor,
            suppressReason: reason,
            suppressUntil: new Date(until).toISOString()
          }
        },
        'Snoozed: ' + reason
      );
      snooze = false;
      app.notify('Monitor snoozed');
    } catch (error) {
      app.notify(error instanceof Error ? error.message : 'Could not snooze.');
    }
  }
</script>

<div class="page">
  {#if monitor?.kind === 'monitor' && monitor.monitor}{@const rule = monitor.monitor}<a
      href="/monitors"
      class="back-link"
    >
      <Icon name="ArrowLeft" size={13} />Monitors
    </a>
    <div class="page-heading">
      <div>
        <h1>{monitor.title}</h1>
        <div class="detail-meta">
          <Status value={monitor.status} />{#if rule.critical}<span class="chip">
              <Icon name="Shield" size={12} />Critical check
            </span>{/if}<Avatar id={monitor.ownerId} showName /><span>v{monitor.version}</span>
        </div>
      </div>
      <div class="page-actions">
        <button class="btn" disabled={!app.canEdit} onclick={() => app.edit(monitor)}>
          <Icon name="Edit" size={14} />Edit rule
        </button><button class="btn" onclick={() => (app.selectedId = monitor.id)}>
          Activity
        </button>{#if busy}<button class="btn" onclick={() => controller.abort()}>
            Cancel
          </button>{:else}<button
            class="btn primary"
            disabled={!app.canEdit && !app.canReview}
            onclick={run}
          >
            <Icon name="Play" size={13} />Run check
          </button>{/if}
      </div>
    </div>
    {#if message}<div class="info-strip result-note" role="status">
        <Icon name="InfoCircle" size={16} />{message}
      </div>{/if}
    <div class="monitor-layout">
      <div>
        <section class="panel">
          <header class="panel-heading">
            <h2>Condition</h2>
            <Status value={rule.severity} />
          </header>
          <div class="condition">
            <button onclick={() => (app.selectedId = rule.metricId)}>
              {app.find(rule.metricId)?.title}<Icon name="ArrowUpRight" size={13} />
            </button><span>{rule.operator}</span><strong>
              {rule.threshold.toLocaleString()}
              <small>{rule.operator === 'changes by' ? '%' : rule.unit}</small>
            </strong>
          </div>
          <dl class="detail-grid">
            <dt>Cadence</dt>
            <dd>{rule.cadence} · {rule.time} · {rule.timezone}</dd>
            <dt>Minimum support</dt>
            <dd>{rule.minSupport} eligible records</dd>
            <dt>Persistence</dt>
            <dd>{rule.persistence} consecutive checks</dd>
            <dt>Recovery</dt>
            <dd>{rule.recovery.toLocaleString()} {rule.unit}</dd>
            <dt>Run allowance</dt>
            <dd>{rule.budget} checks / month</dd>
            <dt>Notification channel</dt>
            <dd>{rule.channel}</dd>
            <dt>Recipients</dt>
            <dd>{rule.recipients.map((id) => app.member(id)?.name ?? id).join(', ')}</dd>
          </dl>
          <footer class="panel-foot">
            <span>
              {app.local
                ? 'Manual runs use the local snapshot. Scheduled evaluation awaits the job service.'
                : 'Scheduled evaluation uses the configured execution service.'}
            </span>
          </footer>
        </section>
        <section class="panel run-panel">
          <header class="panel-heading">
            <h2>Run history</h2>
            <span class="muted">{runs.length} recorded</span>
          </header>
          <div class="table-wrap borderless">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Run time</th><th>Status</th><th>Value</th><th>Support</th><th>Duration</th>
                </tr>
              </thead><tbody>
                {#each runs as entry}<tr>
                    <td>
                      <details>
                        <summary>{date(entry.createdAt, true)}</summary>
                        <p class="run-note">{entry.note}</p>
                      </details>
                    </td><td><Status value={entry.status} compact /></td><td>
                      {entry.value?.toLocaleString() ?? '—'}
                    </td><td>{entry.rows.toLocaleString()}</td><td>{entry.duration} ms</td>
                  </tr>{:else}<tr>
                    <td colspan="5">
                      No runs for this monitor. Run a check to evaluate the current snapshot.
                    </td>
                  </tr>{/each}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <aside>
        <section class="panel monitor-controls">
          <h2>Control</h2>
          <p>{monitor.description}</p>
          <div class="control-row"><span>Evaluation</span><Status value={monitor.status} /></div>
          <button
            class="btn"
            disabled={!app.canEdit}
            onclick={() =>
              app.status(
                monitor,
                monitor.status === 'Paused' || monitor.status === 'Snoozed' ? 'Active' : 'Paused'
              )}
          >
            {['Paused', 'Snoozed'].includes(monitor.status) ? 'Resume monitor' : 'Pause monitor'}
          </button><button
            class="btn"
            disabled={!app.canEdit || rule.critical}
            onclick={() => (snooze = !snooze)}
          >
            Snooze monitor
          </button>{#if rule.critical}<p class="form-help">
              Critical checks cannot be snoozed.
            </p>{/if}{#if rule.suppressUntil}<p class="form-help">
              Snoozed until {date(rule.suppressUntil, true)}<br />{rule.suppressReason}
            </p>{/if}{#if snooze}<form
              onsubmit={(e) => {
                e.preventDefault();
                void suppress();
              }}
            >
              <label>
                <span class="field-label">Until</span><input
                  class="field"
                  type="datetime-local"
                  bind:value={until}
                  required
                />
              </label><label>
                <span class="field-label">Reason</span><textarea
                  class="field"
                  bind:value={reason}
                  rows="2"
                  required></textarea>
              </label><button class="btn primary" disabled={!reason.trim()}>Apply snooze</button>
            </form>{/if}
        </section>
        <section class="panel linked-findings">
          <header class="panel-heading"><h2>Investigations</h2></header>
          {#each app
            .list('investigation')
            .filter((item) => item.finding?.monitorId === monitor.id) as finding}<a
              href={href(finding)}
            >
              <Status value={finding.status} compact /><strong>{finding.title}</strong><Icon
                name="ChevronRight"
                size={14}
              />
            </a>{:else}<p class="form-help">No linked investigations.</p>{/each}
        </section>
      </aside>
    </div>
  {:else}<div class="page-heading">
      <div class="heading-title">
        <h1>Monitors</h1>
        <span>{app.list('monitor').length}</span>
      </div>
      <div class="page-actions">
        <button class="btn" disabled={!app.canEdit} onclick={() => (app.draftKind = 'monitor')}>
          Draft from request
        </button><button
          class="btn primary"
          disabled={!app.canEdit}
          onclick={() => app.create('monitor')}
        >
          <Icon name="Add" size={14} />New monitor
        </button>
      </div>
    </div>
    <div class="monitor-summary">
      {#each ['Active', 'Failing', 'Paused', 'Snoozed'] as name}<button
          class:chosen={status === name}
          onclick={() => (status = status === name ? 'All monitors' : name)}
        >
          <span>
            <i
              class:fail={name === 'Failing'}
              class:paused={name === 'Paused' || name === 'Snoozed'}
            ></i>{name}
          </span><strong>
            {app.list('monitor').filter((item) => item.status === name).length}
          </strong>
        </button>{/each}
    </div>
    <div class="toolbar">
      <label class="search-field">
        <Icon name="Search" size={16} /><input
          bind:value={search}
          placeholder="Search monitors…"
          aria-label="Search monitors"
        />
      </label><select class="select-compact" bind:value={status} aria-label="Monitor status">
        <option>All monitors</option><option>Active</option><option>Failing</option><option>
          Paused
        </option><option>Snoozed</option><option>Draft</option>
      </select><span class="toolbar-end muted count-note">{items.length} monitors</span>
    </div>
    <ArtifactTable {items} />
    <div class="list-note">
      <Icon name="Clock" size={14} />{app.local
        ? 'Local snapshot · Scheduled execution is not connected. Manual runs and their history are available.'
        : 'Checks run within the approved workspace allowance.'}
    </div>{/if}
</div>

<style>
  .monitor-summary {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    margin-bottom: 25px;
  }
  .monitor-summary > button {
    padding: 16px 18px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: white;
    display: flex;
    align-items: center;
    justify-content: space-between;
    text-align: left;
  }
  .monitor-summary > button.chosen {
    border-color: #626f82;
    background: #fffafa;
  }
  .monitor-summary > button > span {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--muted);
    font-size: 12px;
  }
  .monitor-summary i {
    width: 6px;
    height: 6px;
    background: #2b8a58;
    border-radius: 50%;
  }
  .monitor-summary i.fail {
    background: #dc424b;
  }
  .monitor-summary i.paused {
    background: #8792a2;
  }
  .monitor-summary strong {
    font-size: 25px;
    font-weight: 550;
  }
  .list-note {
    display: flex;
    gap: 7px;
    align-items: center;
    margin-top: 18px;
    color: var(--muted);
    font-size: 12px;
  }
  .count-note {
    font-size: 12px;
  }
  .monitor-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 20px;
  }
  .monitor-layout .panel {
    margin-bottom: 20px;
  }
  .condition {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 23px 22px;
    background: #fcfdff;
    border-bottom: 1px solid var(--line);
  }
  .condition > button {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 14px;
    font-weight: 500;
  }
  .condition > span {
    color: var(--muted);
    font-size: 13px;
  }
  .condition > strong {
    font-size: 22px;
    font-weight: 550;
    letter-spacing: -0.4px;
  }
  .condition small {
    font-size: 12px;
    font-weight: 400;
    color: var(--muted);
  }
  .detail-grid {
    padding: 20px 22px;
    margin: 0;
    display: grid;
    grid-template-columns: 180px 1fr;
    gap: 14px;
    font-size: 13px;
  }
  .detail-grid dt {
    color: var(--muted);
  }
  .detail-grid dd {
    margin: 0;
  }
  .panel-foot {
    border-top: 1px solid var(--line);
    padding: 12px 20px;
    font-size: 12px;
    color: var(--muted);
  }
  .borderless {
    border: 0;
  }
  .run-panel .panel-heading > .muted {
    font-size: 12px;
  }
  .run-note {
    max-width: 300px;
    font-size: 12px;
    line-height: 1.7;
    padding-top: 8px;
  }
  .monitor-controls {
    padding: 19px;
  }
  .monitor-controls > h2 {
    font-size: 14px;
    margin-bottom: 12px;
  }
  .monitor-controls > p {
    font-size: 12px;
    line-height: 1.8;
    color: var(--muted);
  }
  .control-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    margin: 21px 0 15px;
  }
  .monitor-controls > .btn {
    width: 100%;
    margin-top: 8px;
  }
  .monitor-controls form {
    padding-top: 15px;
    border-top: 1px solid var(--line);
    margin-top: 15px;
  }
  .monitor-controls form label {
    display: block;
    margin-bottom: 13px;
  }
  .linked-findings > a {
    padding: 16px;
    display: flex;
    flex-wrap: wrap;
    gap: 9px;
    align-items: center;
  }
  .linked-findings strong {
    font-size: 13px;
    font-weight: 500;
    flex-basis: 85%;
  }
  .linked-findings > .form-help {
    padding: 18px;
  }
  .result-note {
    margin-bottom: 20px;
  }
  @media (max-width: 1100px) {
    .monitor-layout {
      grid-template-columns: 1fr;
    }
    .monitor-layout > aside {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    .detail-grid {
      grid-template-columns: 160px 1fr;
    }
  }
  @media (max-width: 650px) {
    .monitor-summary {
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .monitor-summary > button {
      padding: 13px;
    }
    .monitor-layout > aside {
      grid-template-columns: 1fr;
    }
    .condition {
      flex-wrap: wrap;
      gap: 10px;
    }
    .detail-grid {
      grid-template-columns: 120px 1fr;
      gap: 12px;
      padding: 18px;
    }
    .list-note {
      align-items: flex-start;
    }
  }
</style>
