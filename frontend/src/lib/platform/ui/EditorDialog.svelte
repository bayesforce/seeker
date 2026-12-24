<script lang="ts">
  import { tick } from 'svelte';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { kinds, reportSql, type Artifact, type Kind, type Status } from '../contracts';
  const app = useApp();
  let dialog: HTMLDialogElement;
  let nameInput = $state<HTMLInputElement>();
  let draft = $state<Artifact | null>(null);
  let busy = $state(false),
    error = $state('');
  let credentials = $state('');
  const sqlKinds: Kind[] = ['model', 'metric', 'segment', 'question'];
  $effect(() => {
    const request = app.editor;
    if (!request) {
      dialog?.close();
      draft = null;
      return;
    }
    const existing = request.id ? app.find(request.id) : undefined;
    draft = existing
      ? structuredClone($state.snapshot(existing))
      : request.draft
        ? structuredClone($state.snapshot(request.draft))
        : app.blank(request.kind);
    error = '';
    credentials = '';
    if (!existing && draft.kind === 'monitor')
      draft.monitor = {
        metricId: app.list('metric')[0]?.id ?? '',
        operator: 'below',
        threshold: 1000,
        unit: 'count',
        cadence: 'Daily',
        time: '09:00',
        timezone: app.workspace?.timezone ?? 'UTC',
        minSupport: 30,
        persistence: 2,
        critical: false,
        severity: 'Medium',
        recovery: 1100,
        budget: 500,
        recipients: ['ava'],
        channel: 'In-app'
      };
    if (!existing && draft.kind === 'schedule')
      draft.schedule = {
        cadence: 'Weekly',
        time: '09:00',
        timezone: app.workspace?.timezone ?? 'UTC',
        recipients: ['ava'],
        channel: 'Email',
        filters: 'All channels; Last 6 months',
        identity: 'Workspace service account',
        nextRun: ''
      };
    if (!existing && draft.kind === 'source') {
      draft.status = 'Local draft';
      draft.properties = {
        engine: 'PostgreSQL',
        host: '',
        database: '',
        username: '',
        port: 5432,
        tls: true
      };
    }
    if (!existing && draft.kind === 'report' && request.template) {
      const template = app.list('report').find((item) => item.id === request.template);
      if (template) {
        draft.blocks = structuredClone($state.snapshot(template.blocks));
        draft.dependencies = [...template.dependencies];
        draft.title = template.title + ' (draft)';
      }
    }
    dialog?.showModal();
    void tick().then(() => nameInput?.focus());
  });
  function close() {
    app.editor = null;
    credentials = '';
  }
  async function save(status?: Status) {
    if (!draft) return;
    busy = true;
    error = '';
    try {
      const prior = app.find(draft.id);
      if (status) draft.status = status;
      else if (
        prior &&
        ['Published', 'Approved', 'Active'].includes(prior.status) &&
        (prior.sql !== draft.sql ||
          prior.body !== draft.body ||
          prior.grain !== draft.grain ||
          prior.unit !== draft.unit ||
          JSON.stringify(prior.monitor) !== JSON.stringify(draft.monitor))
      )
        draft.status = 'Draft';
      if (draft.monitor) {
        draft.properties.supportSql ??=
          "SELECT COUNT(*) AS support FROM public.sales_orders WHERE status = 'Completed'";
        draft.sql = app.find(draft.monitor.metricId)?.sql ?? draft.sql;
      }
      const saved = await app.save(
        draft,
        status === 'In review' ? 'Submitted for review' : undefined
      );
      close();
      app.selectedId = saved.id;
      app.notify(saved.status === 'Local draft' ? 'Connection draft saved' : 'Changes saved');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Changes could not be saved.';
    } finally {
      busy = false;
    }
  }
  function pickMetric(id: string) {
    if (!draft?.monitor) return;
    draft.monitor.metricId = id;
    const metric = app.find(id);
    draft.unit = metric?.unit ?? '';
    draft.sql = metric?.sql ?? '';
    draft.monitor.unit = metric?.unit ?? 'count';
    draft.dependencies = [id];
  }
</script>

<dialog
  bind:this={dialog}
  class="editor-dialog"
  aria-labelledby="editor-title"
  oncancel={close}
  onclick={(event) => {
    if (event.target === dialog) close();
  }}
>
  {#if draft}<form
      onsubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <header>
        <div>
          <h2 id="editor-title">
            {app.editor?.id ? 'Edit' : 'New'}
            {kinds[draft.kind].toLowerCase()}
          </h2>
          <p>
            {app.editor?.id
              ? `Version ${draft.version} · ${draft.status}`
              : 'Draft · ' + app.workspace?.name}
          </p>
        </div>
        <button type="button" class="icon-button" aria-label="Close editor" onclick={close}>
          <Icon name="Close" size={19} />
        </button>
      </header>
      <div class="editor-body">
        {#if error}<div class="inline-error" role="alert">{error}</div>{/if}
        <div class="form-grid">
          <label class="full">
            <span class="field-label">Name</span><input
              bind:this={nameInput}
              class="field"
              bind:value={draft.title}
              maxlength="120"
              required
            />
          </label><label>
            <span class="field-label">Owner</span><select class="field" bind:value={draft.ownerId}>
              {#each app.members.filter((m) => m.status === 'Active') as member}<option
                  value={member.id}
                >
                  {member.name}
                </option>{/each}
            </select>
          </label><label>
            <span class="field-label">Collection</span><select
              class="field"
              bind:value={draft.collectionId}
            >
              {#each app.collections as collection}<option value={collection.id}>
                  {collection.title}
                </option>{/each}
            </select>
          </label>
          {#if draft.kind === 'monitor' && draft.monitor}<label class="full">
              <span class="field-label">Metric</span><select
                class="field"
                value={draft.monitor.metricId}
                onchange={(e) => pickMetric(e.currentTarget.value)}
              >
                {#each app.list('metric') as metric}<option value={metric.id}>
                    {metric.title} · {metric.unit}
                  </option>{/each}
              </select>
            </label><label>
              <span class="field-label">Condition</span><select
                class="field"
                bind:value={draft.monitor.operator}
              >
                <option>below</option><option>above</option><option>changes by</option>
              </select>
            </label><label>
              <span class="field-label">Threshold ({draft.monitor.unit})</span><input
                class="field"
                type="number"
                step="any"
                bind:value={draft.monitor.threshold}
                required
              />
            </label><label>
              <span class="field-label">Cadence</span><select
                class="field"
                bind:value={draft.monitor.cadence}
              >
                <option>Hourly</option><option>Daily</option><option>Weekly</option>
              </select>
            </label><label>
              <span class="field-label">Run time</span><input
                class="field"
                type="time"
                bind:value={draft.monitor.time}
              />
            </label><label>
              <span class="field-label">Minimum support</span><input
                class="field"
                type="number"
                min="1"
                bind:value={draft.monitor.minSupport}
              />
            </label><label>
              <span class="field-label">Consecutive checks</span><input
                class="field"
                type="number"
                min="1"
                bind:value={draft.monitor.persistence}
              />
            </label><label>
              <span class="field-label">Severity</span><select
                class="field"
                bind:value={draft.monitor.severity}
              >
                <option>High</option><option>Medium</option><option>Low</option>
              </select>
            </label><label>
              <span class="field-label">Recovery threshold</span><input
                class="field"
                type="number"
                step="any"
                bind:value={draft.monitor.recovery}
              />
            </label><label class="full toggle">
              <input type="checkbox" bind:checked={draft.monitor.critical} /><span>
                Critical deterministic check<span class="form-help">
                  Critical checks remain active when the AI allowance is exhausted and cannot be
                  snoozed.
                </span>
              </span>
            </label><label>
              <span class="field-label">Timezone</span><input
                class="field"
                bind:value={draft.monitor.timezone}
              />
            </label><label>
              <span class="field-label">Monthly run allowance</span><input
                class="field"
                type="number"
                min="0"
                bind:value={draft.monitor.budget}
              />
            </label><label>
              <span class="field-label">Notification channel</span><select
                class="field"
                bind:value={draft.monitor.channel}
              >
                <option>In-app</option><option>Email</option><option>Slack</option><option>
                  Webhook
                </option>
              </select>
            </label><label>
              <span class="field-label">Comparable baseline (relative change)</span><input
                class="field"
                type="number"
                step="any"
                bind:value={draft.properties.baseline}
              />
            </label><label class="full">
              <span class="field-label">Eligible support SQL</span><textarea
                class="field sql-field"
                rows="2"
                bind:value={draft.properties.supportSql}
                placeholder="SELECT COUNT(*) AS support FROM public.sales_orders"></textarea>
            </label>
            <fieldset class="full">
              <legend class="field-label">Recipients</legend>{#each app.members as person}<label
                  class="check-row"
                >
                  <input
                    type="checkbox"
                    checked={draft.monitor.recipients.includes(person.id)}
                    onchange={(e) => {
                      if (draft?.monitor)
                        draft.monitor.recipients = e.currentTarget.checked
                          ? [...draft.monitor.recipients, person.id]
                          : draft.monitor.recipients.filter((id) => id !== person.id);
                    }}
                  />{person.name}
                </label>{/each}
            </fieldset>
            <div class="full info-strip">
              <Icon name="InfoCircle" size={16} />Schedules are configuration only until the backend
              job service is connected. Use Run check for a local execution.
            </div>
          {:else if draft.kind === 'schedule' && draft.schedule}<label class="full">
              <span class="field-label">Report</span><select
                class="field"
                value={draft.dependencies[0] ?? ''}
                onchange={(e) => {
                  if (draft) draft.dependencies = [e.currentTarget.value];
                }}
              >
                <option value="">Select a report</option>{#each app.list('report') as report}<option
                    value={report.id}
                  >
                    {report.title}
                  </option>{/each}
              </select>
            </label><label>
              <span class="field-label">Cadence</span><select
                class="field"
                bind:value={draft.schedule.cadence}
              >
                <option>Daily</option><option>Weekly</option><option>Monthly</option>
              </select>
            </label><label>
              <span class="field-label">Time</span><input
                class="field"
                type="time"
                bind:value={draft.schedule.time}
              />
            </label><label>
              <span class="field-label">Channel</span><select
                class="field"
                bind:value={draft.schedule.channel}
              >
                <option>Email</option><option>Slack</option><option>Webhook</option>
              </select>
            </label><label>
              <span class="field-label">Timezone</span><input
                class="field"
                bind:value={draft.schedule.timezone}
              />
            </label>
            <fieldset class="full">
              <legend class="field-label">Recipients</legend>{#each app.members as person}<label
                  class="check-row"
                >
                  <input
                    type="checkbox"
                    checked={draft.schedule.recipients.includes(person.id)}
                    onchange={(e) => {
                      if (draft?.schedule)
                        draft.schedule.recipients = e.currentTarget.checked
                          ? [...draft.schedule.recipients, person.id]
                          : draft.schedule.recipients.filter((id) => id !== person.id);
                    }}
                  />{person.name} <span class="muted">{person.role}</span>
                </label>{/each}
            </fieldset>
            <label class="full">
              <span class="field-label">Approved filter values</span><input
                class="field"
                bind:value={draft.schedule.filters}
              />
            </label>
            <div class="full info-strip">
              Delivery and recipient authorization are performed by the backend. Saving a local
              schedule does not send a message.
            </div>
          {:else if draft.kind === 'source'}<label>
              <span class="field-label">Engine</span><select
                class="field"
                bind:value={draft.properties.engine}
              >
                <option>SQLite</option><option>PostgreSQL</option><option>
                  SQL Server
                </option><option>Snowflake</option><option>BigQuery</option>
              </select>
            </label><label>
              <span class="field-label">Port</span><input
                class="field"
                type="number"
                min="1"
                max="65535"
                bind:value={draft.properties.port}
              />
            </label><label class="full">
              <span class="field-label">Host</span><input
                class="field"
                bind:value={draft.properties.host}
                placeholder="warehouse.example.com"
                required={draft.properties.engine !== 'SQLite' && draft.properties.engine !== 'CSV'}
              />
            </label><label>
              <span class="field-label">Database</span><input
                class="field"
                bind:value={draft.properties.database}
              />
            </label><label>
              <span class="field-label">Username</span><input
                class="field"
                bind:value={draft.properties.username}
              />
            </label><label class="full">
              <span class="field-label">Password</span><input
                class="field"
                type="password"
                bind:value={credentials}
                autocomplete="new-password"
              /><span class="form-help">Credentials are never persisted by the local adapter.</span>
            </label><label class="full toggle">
              <input
                type="checkbox"
                checked={Boolean(draft.properties.tls)}
                onchange={(e) => {
                  if (draft) draft.properties.tls = e.currentTarget.checked;
                }}
              />Require encrypted transport (TLS)
            </label>
            <div class="full info-strip">
              This saves a connection draft. Engine qualification, credential storage, and
              connection tests require the backend adapter.
            </div>
          {:else}<label class="full">
              <span class="field-label">Description</span><textarea
                class="field"
                rows="2"
                bind:value={draft.description}
                placeholder="Scope, purpose, and relevant limits"></textarea>
            </label>{#if sqlKinds.includes(draft.kind)}<label class="full">
                <span class="field-label">SQL definition</span><textarea
                  class="field sql-field"
                  rows="7"
                  bind:value={draft.sql}
                  spellcheck="false"
                  placeholder="SELECT … FROM public.sales_orders"
                  required></textarea>
              </label><label>
                <span class="field-label">Grain</span><input
                  class="field"
                  bind:value={draft.grain}
                  placeholder="One row per order"
                />
              </label><label>
                <span class="field-label">Unit</span><select class="field" bind:value={draft.unit}>
                  <option value="">Not applicable</option><option>USD</option><option>
                    count
                  </option><option>%</option><option>hours</option>
                </select>
              </label>{/if}{#if ['document', 'definition', 'memory', 'playbook', 'event', 'metric', 'model'].includes(draft.kind)}<label
                class="full"
              >
                <span class="field-label">
                  {draft.kind === 'playbook'
                    ? 'Reviewed investigation steps'
                    : 'Content and calculation notes'}
                </span><textarea
                  class="field"
                  rows="7"
                  bind:value={draft.body}
                  placeholder="Enter the source text, rule, or reviewed instructions"></textarea>
              </label><label>
                <span class="field-label">Scope</span><select
                  class="field"
                  bind:value={draft.scope}
                >
                  <option>Workspace</option><option>Team</option><option>Personal</option>
                </select>
              </label><label>
                <span class="field-label">Effective from</span><input
                  class="field"
                  type="date"
                  bind:value={draft.effectiveFrom}
                />
              </label><label>
                <span class="field-label">Effective to</span><input
                  class="field"
                  type="date"
                  bind:value={draft.effectiveTo}
                />
              </label><label>
                <span class="field-label">Source / reference</span><input
                  class="field"
                  bind:value={draft.properties.source}
                  placeholder="Document, policy, or review"
                />
              </label>{/if}{#if ['model', 'metric', 'segment'].includes(draft.kind)}<label>
                <span class="field-label">Calendar</span><select
                  class="field"
                  bind:value={draft.properties.calendar}
                >
                  <option value="">Calendar year</option><option>Fiscal year</option><option>
                    Rolling window
                  </option>
                </select>
              </label><label>
                <span class="field-label">Cache max age (minutes)</span><input
                  class="field"
                  type="number"
                  min="0"
                  bind:value={draft.properties.cacheMinutes}
                  placeholder="15"
                />
              </label><label class="full">
                <span class="field-label">dbt model / upstream reference</span><input
                  class="field"
                  bind:value={draft.properties.dbtModel}
                  placeholder="Optional qualified dbt model"
                />
              </label><label class="full">
                <span class="field-label">Relationships and eligibility</span><textarea
                  class="field"
                  rows="3"
                  bind:value={draft.properties.relationships}
                  placeholder="Join keys, expected cardinality, minimum support, and exclusions"
                ></textarea>
              </label>{/if}{#if draft.kind === 'report'}<label class="full">
                <span class="field-label">Reporting notes</span><textarea
                  class="field"
                  rows="3"
                  bind:value={draft.body}></textarea><span class="form-help">
                  Add sections and metric blocks from the report editor after saving.
                </span>
              </label>{/if}{/if}
        </div>
      </div>
      <footer>
        <button type="button" class="btn" onclick={close}>Cancel</button><span
        ></span>{#if app.editor?.id && draft.status === 'Draft' && draft.kind !== 'source'}<button
            type="button"
            class="btn"
            disabled={busy || !draft.title.trim()}
            onclick={() => save('In review')}
          >
            Submit for review
          </button>{/if}<button
          class="btn primary"
          type="submit"
          disabled={busy || !draft.title.trim()}
        >
          {busy ? 'Saving…' : draft.kind === 'source' ? 'Save connection draft' : 'Save draft'}
        </button>
      </footer>
    </form>{/if}
</dialog>

<style>
  .editor-dialog {
    padding: 0;
    width: min(650px, calc(100vw - 28px));
    max-height: calc(100dvh - 48px);
    border: 1px solid #dce2e9;
    border-radius: 11px;
    background: white;
    color: var(--text);
    box-shadow: 0 20px 70px #18233c22;
  }
  .editor-dialog::backdrop {
    background: #111c3038;
    backdrop-filter: blur(2px);
  }
  form {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 50px);
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 20px 23px;
    border-bottom: 1px solid var(--line);
  }
  header h2 {
    font-size: 18px;
    letter-spacing: -0.3px;
  }
  header p {
    margin-top: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .editor-body {
    overflow: auto;
    padding: 22px 24px;
  }
  .inline-error {
    margin-bottom: 17px;
  }
  .sql-field {
    font-family: ui-monospace, SFMono-Regular, monospace;
    font-size: 12px !important;
  }
  .toggle {
    display: flex;
    gap: 9px;
    align-items: flex-start;
    font-size: 13px;
  }
  .toggle input {
    margin-top: 4px;
    accent-color: var(--bf-signal-red);
  }
  .toggle .form-help {
    display: block;
  }
  fieldset {
    padding: 0;
    border: 0;
    margin: 0;
  }
  .check-row {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 6px 0;
    font-size: 13px;
  }
  .check-row input {
    accent-color: var(--bf-signal-red);
  }
  .check-row .muted {
    margin-left: auto;
    font-size: 12px;
  }
  footer {
    display: flex;
    align-items: center;
    gap: 8px;
    border-top: 1px solid var(--line);
    padding: 15px 22px;
    background: #fafbfc;
  }
  footer > span {
    flex: 1;
  }
  @media (max-width: 600px) {
    .editor-dialog {
      max-height: calc(100dvh - 24px);
    }
    .editor-body {
      padding: 18px;
    }
    .editor-dialog header {
      padding: 17px;
    }
    footer {
      padding: 12px 16px;
      flex-wrap: wrap;
    }
    footer > span {
      display: none;
    }
  }
</style>
