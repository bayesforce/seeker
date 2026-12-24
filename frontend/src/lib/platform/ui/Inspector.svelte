<script lang="ts">
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { kinds, type Artifact, type Revision } from '../contracts';
  import { date, href, icons } from '../presentation';
  import Status from './Status.svelte';
  import Avatar from './Avatar.svelte';
  const app = useApp();
  const item = $derived(app.find(app.selectedId));
  let tab = $state('Details'),
    comment = $state(''),
    error = $state(''),
    busy = $state(false);
  $effect(() => {
    app.selectedId;
    tab = 'Details';
    comment = '';
    error = '';
    deliveryPreview = false;
  });
  async function addComment() {
    if (!item || !comment.trim()) return;
    busy = true;
    try {
      await app.comment(item, comment);
      comment = '';
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Comment could not be saved.';
    } finally {
      busy = false;
    }
  }
  async function restore(revision: Revision) {
    if (!item) return;
    try {
      await app.save(
        {
          ...$state.snapshot(item),
          ...revision.snapshot,
          title: revision.title,
          body: revision.body,
          sql: revision.sql,
          version: item.version,
          comments: item.comments,
          revisions: item.revisions,
          status: 'In review',
          effectiveFrom: revision.effectiveFrom
        },
        `Restored version ${revision.version} for review`
      );
      app.notify('Revision restored as a new review version');
    } catch (cause) {
      app.notify(cause instanceof Error ? cause.message : 'Restore failed.');
    }
  }
  let deliveryPreview = $state(false);
  async function previewDelivery() {
    if (!item?.schedule) return;
    deliveryPreview = true;
    await app.recordRun({
      id: crypto.randomUUID(),
      artifactId: item.id,
      workspaceId: app.workspaceId,
      createdAt: new Date().toISOString(),
      status: 'Pending backend',
      rows: 0,
      duration: 0,
      note: 'Delivery payload previewed locally; no message sent.'
    });
  }
  async function copySql() {
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.sql);
      app.notify('SQL copied');
    } catch {
      app.notify('Clipboard access is unavailable.');
    }
  }
</script>

{#if item}<aside class="inspector" aria-label={`${item.title} details`}>
    <header>
      <span><Icon name={icons[item.kind]} size={16} />{kinds[item.kind]}</span><button
        class="icon-button"
        aria-label="Close details"
        onclick={() => (app.selectedId = null)}
      >
        <Icon name="Close" size={18} />
      </button>
    </header>
    <div class="inspector-title">
      <h2>{item.title}</h2>
      <div>
        <Status value={item.status} /><span>v{item.version}</span><button
          class="icon-button"
          aria-label={`Edit ${item.title}`}
          disabled={!app.canEdit}
          onclick={() => app.edit(item)}
        >
          <Icon name="Edit" size={15} />
        </button><a
          class="icon-button"
          href={href(item)}
          aria-label="Open item"
          onclick={() => (app.selectedId = null)}
        >
          <Icon name="ArrowUpRight" size={16} />
        </a>
      </div>
    </div>
    <div class="inspector-tabs tabs">
      {#each ['Details', 'Comments', 'History'] as name}<button
          aria-label={name}
          class:active={tab === name}
          onclick={() => (tab = name)}
        >
          {name}{#if name === 'Comments'}<span class="tab-count">{item.comments.length}</span>{/if}
        </button>{/each}
    </div>
    <div class="inspector-scroll">
      {#if error}<p class="inline-error">{error}</p>{/if}
      {#if tab === 'Details'}<dl>
          <dt>Owner</dt>
          <dd><Avatar id={item.ownerId} showName /></dd>
          <dt>Collection</dt>
          <dd>{app.collections.find((c) => c.id === item.collectionId)?.title ?? 'Workspace'}</dd>
          <dt>Updated</dt>
          <dd>{date(item.updatedAt, true)}</dd>
          <dt>Scope</dt>
          <dd>{item.scope}</dd>
          <dt>Effective from</dt>
          <dd>{item.effectiveFrom || 'Unknown'}</dd>
          <dt>Recorded</dt>
          <dd>{date(item.createdAt, true)}</dd>
          {#if item.unit}<dt>Unit</dt>
            <dd>{item.unit}</dd>{/if}{#if item.grain}<dt>Grain</dt>
            <dd>{item.grain}</dd>{/if}
        </dl>
        {#if item.schedule}<section>
            <h3>Delivery configuration</h3>
            <dl>
              <dt>Cadence</dt>
              <dd>{item.schedule.cadence} · {item.schedule.time}</dd>
              <dt>Timezone</dt>
              <dd>{item.schedule.timezone}</dd>
              <dt>Channel</dt>
              <dd>{item.schedule.channel}</dd>
              <dt>Identity</dt>
              <dd>{item.schedule.identity}</dd>
              <dt>Recipients</dt>
              <dd>{item.schedule.recipients.map((id) => app.member(id)?.name ?? id).join(', ')}</dd>
              <dt>Filters</dt>
              <dd>{item.schedule.filters}</dd>
              <dt>Report version</dt>
              <dd>{app.find(item.dependencies[0])?.version ?? 'Not selected'}</dd>
            </dl>
            <div class="delivery-actions">
              <button
                class="btn"
                disabled={!app.canEdit}
                onclick={() => app.status(item, item.status === 'Paused' ? 'Draft' : 'Paused')}
              >
                {item.status === 'Paused' ? 'Resume as draft' : 'Pause schedule'}
              </button><button class="btn" onclick={previewDelivery}>Preview delivery</button>
            </div>
            {#if deliveryPreview}<p class="form-help">
                Payload preview · {app.find(item.dependencies[0])?.title ?? 'No report'} · {item
                  .schedule.filters}. {item.schedule.recipients.length} named recipients. No message sent.
              </p>{/if}
            <h3 class="delivery-history-title">Delivery history</h3>
            {#each app.state?.runs.filter((run) => run.workspaceId === app.workspaceId && run.artifactId === item.id) ?? [] as run}<p>
                {date(run.createdAt, true)} · {run.status}<br />{run.note}
              </p>{:else}<p class="muted">No delivery attempts recorded.</p>{/each}
          </section>{/if}{#if item.description}<section>
            <h3>Description</h3>
            <p>{item.description}</p>
          </section>{/if}{#if item.body}<section>
            <h3>{item.kind === 'playbook' ? 'Investigation steps' : 'Content'}</h3>
            <p class="pre-line">{item.body}</p>
          </section>{/if}{#if item.sql}<section>
            <div class="section-title">
              <h3>SQL definition</h3>
              <button class="icon-button" aria-label="Copy SQL" onclick={copySql}>
                <Icon name="Copy" size={14} />
              </button>
            </div>
            <pre><code>{item.sql}</code></pre>
            <button class="btn" onclick={() => app.openSql(item)}>
              <Icon name="Terminal" size={14} />Open in SQL editor
            </button>
          </section>{/if}
        <section>
          <h3>Dependencies <span>{item.dependencies.length}</span></h3>
          {#each item.dependencies as id}{@const dependency = app.find(id)}{#if dependency}<button
                class="dependency"
                onclick={() => (app.selectedId = id)}
              >
                <Icon name={icons[dependency.kind]} size={15} />{dependency.title}<Icon
                  name="ChevronRight"
                  size={13}
                />
              </button>{/if}{:else}<p class="muted">No linked dependencies.</p>{/each}
        </section>
        <section>
          <h3>Used by</h3>
          {#each app
            .list()
            .filter((entry) => entry.dependencies.includes(item.id) || entry.blocks.some((block) => block.metricId === item.id)) as dependent}<button
              class="dependency"
              onclick={() => (app.selectedId = dependent.id)}
            >
              <Icon name={icons[dependent.kind]} size={15} />{dependent.title}<Status
                value={dependent.status}
                compact
              />
            </button>{:else}<p class="muted">No downstream items linked.</p>{/each}
        </section>
        {#if Object.keys(item.properties).length}<section>
            <h3>Configuration</h3>
            <dl>
              {#each Object.entries(item.properties).filter(([key]) => !['answer', 'result', 'parameters', 'referenceTable'].includes(key)) as [key, value]}<dt>
                  {key.replace(/([A-Z])/g, ' $1')}
                </dt>
                <dd>{Array.isArray(value) ? value.join(', ') : String(value)}</dd>{/each}
            </dl>
          </section>{/if}
      {:else if tab === 'Comments'}<div class="comments">
          {#each item.comments as entry}<article>
              <div>
                <Avatar id={entry.authorId} showName /><small>{date(entry.createdAt)}</small>
              </div>
              <p>{entry.body}</p>
              <span>Linked to v{entry.revision}</span>
            </article>{:else}<p class="muted">No comments.</p>{/each}
        </div>
        {#if app.canEdit || app.canReview}<form
            onsubmit={(event) => {
              event.preventDefault();
              void addComment();
            }}
          >
            <label class="field-label" for="new-comment">Add a comment</label><textarea
              id="new-comment"
              class="field"
              rows="3"
              bind:value={comment}
              placeholder="Add context or a review note"></textarea><button
              class="btn primary"
              disabled={!comment.trim() || busy}
            >
              Post comment
            </button>
          </form>{/if}
      {:else}<div class="revision current">
          <strong>Version {item.version}</strong><Status value={item.status} compact />
          <p>{date(item.updatedAt, true)} · {app.member(item.ownerId)?.name}</p>
          <span>Current version</span>
        </div>
        {#each [...item.revisions]
          .reverse()
          .filter((r) => r.version !== item.version) as revision}<div class="revision">
            <strong>Version {revision.version}</strong>
            <p>{date(revision.recordedAt, true)} · {app.member(revision.authorId)?.name}</p>
            <span>{revision.summary}</span>
            <details>
              <summary>View changes</summary>
              <div class="revision-diff">
                <div>
                  <strong>Version {revision.version}</strong>
                  <pre>{revision.body ||
                      revision.sql ||
                      JSON.stringify(revision.snapshot?.blocks ?? revision.title, null, 2)}</pre>
                </div>
                <div>
                  <strong>Current · v{item.version}</strong>
                  <pre>{item.body ||
                      item.sql ||
                      JSON.stringify(item.blocks.length ? item.blocks : item.title, null, 2)}</pre>
                </div>
              </div>
              <p>Effective from {revision.effectiveFrom || 'unknown'}</p>
            </details>
            {#if app.canEdit}<button class="btn" onclick={() => restore(revision)}>
                Restore for review
              </button>{/if}
          </div>{/each}{/if}
    </div>
    <footer>
      {#if item.status === 'In review' && app.canReview}<button
          class="btn"
          onclick={() => app.status(item, 'Draft', 'Changes requested')}
        >
          Request changes
        </button><button
          class="btn primary"
          onclick={() =>
            app.status(item, item.kind === 'report' ? 'Published' : 'Approved', 'Approved')}
        >
          Approve {item.kind === 'report' ? 'and publish' : ''}
        </button>{:else if item.status === 'Draft' && app.canEdit}<button
          class="btn primary"
          onclick={() => app.status(item, 'In review', 'Submitted for review')}
        >
          Submit for review
        </button>{:else if item.status === 'Archived' && app.canEdit}<button
          class="btn"
          onclick={() => app.status(item, 'Draft', 'Restored from archive')}
        >
          Restore item
        </button>{:else}<span>Workspace access applies to this item.</span>{#if app.canEdit}<button
            class="btn subtle"
            onclick={() => app.status(item, 'Archived')}
          >
            Archive
          </button>{/if}{/if}
    </footer>
  </aside>{/if}

<style>
  .delivery-actions {
    display: flex;
    gap: 7px;
    margin: 17px 0 10px;
    flex-wrap: wrap;
  }
  .delivery-history-title {
    margin-top: 23px;
  }
  .revision-diff {
    margin-top: 15px;
  }
  .revision-diff > div > strong {
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }
  .inspector {
    width: 390px;
    min-width: 340px;
    max-width: 440px;
    display: flex;
    flex-direction: column;
    border-left: 1px solid var(--line);
    background: white;
    height: 100%;
    box-shadow: -2px 0 12px #20212402;
  }
  .inspector > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 48px;
    padding: 0 15px;
    border-bottom: 1px solid var(--line);
    flex: none;
  }
  .inspector > header > span {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--muted);
  }
  .inspector-title {
    padding: 19px 19px 9px;
  }
  .inspector-title h2 {
    font-size: 18px;
    line-height: 1.5;
    letter-spacing: -0.3px;
  }
  .inspector-title > div {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-top: 11px;
  }
  .inspector-title > div > span {
    color: var(--muted);
    font-size: 12px;
  }
  .inspector-title > div > .icon-button:first-of-type {
    margin-left: auto;
  }
  .inspector-tabs {
    padding: 0 19px;
    gap: 21px;
    margin: 0;
    flex: none;
    min-height: 44px;
  }
  .inspector-tabs button {
    padding-top: 10px;
  }
  .inspector-scroll {
    padding: 19px;
    overflow: auto;
    flex: 1;
    min-height: 0;
  }
  dl {
    display: grid;
    grid-template-columns: 115px 1fr;
    gap: 12px 10px;
    font-size: 12px;
    margin: 0;
  }
  dt {
    color: var(--muted);
    text-transform: capitalize;
  }
  dd {
    margin: 0;
    color: #404b5b;
    overflow-wrap: anywhere;
  }
  section {
    border-top: 1px solid var(--line);
    margin-top: 20px;
    padding-top: 18px;
  }
  section h3 {
    font-size: 13px;
    margin-bottom: 10px;
  }
  section h3 span {
    font-size: 12px;
    color: var(--muted);
    margin-left: 5px;
  }
  section p {
    font-size: 12px;
    line-height: 1.8;
    color: #586373;
  }
  .pre-line {
    white-space: pre-line;
  }
  pre {
    padding: 12px;
    background: #f7f9fb;
    border: 1px solid var(--line);
    border-radius: 6px;
    font-size: 12px;
    max-height: 220px;
    overflow: auto;
    line-height: 1.7;
    margin: 0 0 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .dependency {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    font-size: 12px;
    padding: 9px 0;
    text-align: left;
    color: #4b5666;
  }
  .dependency > :global(.bf-icon:last-child) {
    margin-left: auto;
  }
  .comments article {
    border-bottom: 1px solid var(--line);
    padding-bottom: 18px;
    margin-bottom: 18px;
  }
  .comments article > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .comments small,
  .comments article > span {
    font-size: 12px;
    color: var(--muted);
  }
  .comments p {
    font-size: 13px;
    line-height: 1.8;
    margin: 12px 0 7px;
  }
  .inspector form {
    margin-top: 22px;
  }
  .inspector form > button {
    display: flex;
    margin: 10px 0 0 auto;
  }
  .revision {
    padding: 0 0 18px 15px;
    margin-bottom: 19px;
    border-left: 2px solid #e4e8ef;
    font-size: 12px;
  }
  .revision.current {
    border-color: var(--bf-signal-red);
  }
  .revision strong {
    font-size: 13px;
    display: inline-block;
    margin-right: 7px;
  }
  .revision p,
  .revision > span {
    color: var(--muted);
    font-size: 12px;
    margin-top: 6px;
  }
  .revision > button {
    margin-top: 10px;
  }
  .revision details {
    margin-top: 10px;
  }
  .revision summary {
    cursor: pointer;
    color: var(--muted);
  }
  .revision details pre {
    margin-top: 10px;
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    border-top: 1px solid var(--line);
    padding: 13px 17px;
    flex: none;
  }
  footer > span {
    font-size: 12px;
    color: var(--muted);
  }
  @media (max-width: 1100px) {
    .inspector {
      position: fixed;
      right: 0;
      top: 56px;
      bottom: 0;
      height: auto;
      z-index: 55;
      box-shadow: -12px 0 30px #1c2a4014;
    }
  }
  @media (max-width: 600px) {
    .inspector {
      width: 100%;
      max-width: none;
      min-width: 0;
      top: 0;
      height: 100dvh;
      z-index: 70;
    }
  }
</style>
