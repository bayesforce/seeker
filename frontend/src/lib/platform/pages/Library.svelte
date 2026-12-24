<script lang="ts">
  import { page } from '$app/state';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { kinds, type Kind } from '../contracts';
  import { date, icons } from '../presentation';
  import ArtifactTable from '../ui/ArtifactTable.svelte';
  import Status from '../ui/Status.svelte';
  import Avatar from '../ui/Avatar.svelte';
  let { mode = 'library' }: { mode?: 'library' | 'knowledge' | 'trash' } = $props();
  const app = useApp();
  let search = $state(''),
    filter = $state(page.url.searchParams.get('kind') ?? 'All'),
    owner = $state(''),
    review = $state(false),
    fileInput = $state<HTMLInputElement>()!;
  const title = $derived(
    mode === 'knowledge' ? 'Knowledge' : mode === 'trash' ? 'Trash' : 'Library'
  );
  const allowed: Kind[] = ['document', 'definition', 'memory', 'playbook', 'event'];
  const items = $derived(
    app
      .list(undefined, mode === 'trash')
      .filter(
        (item) =>
          (mode !== 'knowledge' || allowed.includes(item.kind)) &&
          (filter === 'All' || item.kind === filter) &&
          (item.title + ' ' + item.description + ' ' + item.body + ' ' + item.tags.join(' '))
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (!owner || item.ownerId === owner) &&
          (!review || item.status === 'In review')
      )
  );
  const selected = $derived(app.find(page.url.searchParams.get('id')));
  const kindOptions = $derived(
    mode === 'knowledge'
      ? allowed
      : ([
          'question',
          'report',
          'model',
          'metric',
          'segment',
          'document',
          'definition',
          'playbook'
        ] as Kind[])
  );
  $effect(() => {
    const id = page.url.searchParams.get('id');
    if (id && selected && mode !== 'knowledge') app.selectedId = id;
  });
  async function importText(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Text files must be smaller than 2 MB.');
      if (!/\.(md|txt|markdown)$/i.test(file.name))
        throw new Error(
          'Import .md or .txt here. PDF and DOCX extraction requires the document ingestion service.'
        );
      const artifact = app.blank('document');
      artifact.title = file.name.replace(/\.[^.]+$/, '');
      artifact.body = await file.text();
      artifact.status = 'In review';
      artifact.properties = {
        source: file.name,
        revision: file.lastModified,
        ingestion: 'Text imported',
        canonicalRecord: 'Pending review',
        indexState: 'Local search'
      };
      const saved = await app.save(artifact, 'Source revision imported');
      app.selectedId = saved.id;
      app.notify('Document imported for review');
    } catch (error) {
      app.notify(error instanceof Error ? error.message : 'Import failed.');
    }
    fileInput.value = '';
  }
</script>

<div class="page">
  <div class="page-heading">
    <div class="heading-title">
      <h1>{title}</h1>
      <span>{items.length}</span>
    </div>
    <div class="page-actions">
      {#if mode === 'knowledge'}<input
          bind:this={fileInput}
          type="file"
          accept=".txt,.md,.markdown"
          hidden
          onchange={importText}
        /><button
          class="btn import-button"
          aria-label="Import knowledge document"
          disabled={!app.canEdit}
          onclick={() => fileInput.click()}
        >
          <Icon name="Upload" size={14} /><span class="import-label">Import</span>
        </button>{/if}{#if mode !== 'trash'}<button
          class="btn primary"
          disabled={!app.canEdit}
          onclick={() => app.create(mode === 'knowledge' ? 'document' : 'model')}
        >
          <Icon name="Add" size={14} />New {mode === 'knowledge' ? 'document' : 'model'}
        </button>{/if}
    </div>
  </div>
  {#if mode !== 'trash'}<div class="tabs" aria-label={`${title} categories`}>
      <button
        class:active={filter === 'All' && !review}
        onclick={() => {
          filter = 'All';
          review = false;
        }}
      >
        All items
      </button>{#each kindOptions as kind}<button
          class:active={filter === kind && !review}
          onclick={() => {
            filter = kind;
            review = false;
          }}
        >
          {kind === 'memory' ? 'Memory' : kinds[kind] + 's'}
        </button>{/each}{#if mode === 'knowledge'}<button
          class:active={review}
          onclick={() => {
            filter = 'All';
            review = true;
          }}
        >
          Review queue<span class="tab-count">
            {app.list().filter((i) => allowed.includes(i.kind) && i.status === 'In review').length}
          </span>
        </button>{/if}
    </div>{/if}
  <div class="toolbar">
    <label class="search-field">
      <Icon name="Search" size={16} /><input
        aria-label={`Search ${title.toLowerCase()}`}
        bind:value={search}
        placeholder={`Search ${title.toLowerCase()}…`}
      />
    </label><select class="select-compact" aria-label="Filter by owner" bind:value={owner}>
      <option value="">All owners</option>{#each app.members as member}<option value={member.id}>
          {member.name}
        </option>{/each}
    </select>
    <div class="toolbar-end">
      {#if mode === 'knowledge'}<span class="chip">
          <Icon name="Shield" size={13} />Workspace scope
        </span><button
          class="btn"
          disabled={!app.canEdit}
          onclick={() => app.create(filter !== 'All' ? (filter as Kind) : 'definition')}
        >
          <Icon name="Add" size={13} />{filter !== 'All' ? kinds[filter as Kind] : 'Definition'}
        </button>{/if}<span class="muted item-count">{items.length} items</span>
    </div>
  </div>
  {#if selected && mode === 'knowledge' && allowed.includes(selected.kind)}<section
      class="knowledge-reader panel"
    >
      <header>
        <div>
          <span class="reader-kind">
            <Icon name={icons[selected.kind]} size={15} />{kinds[selected.kind]} · v{selected.version}
          </span>
          <h2>{selected.title}</h2>
        </div>
        <div class="page-actions">
          <Status value={selected.status} /><button
            class="btn"
            onclick={() => (app.selectedId = selected.id)}
          >
            <Icon name="Comment" size={14} />Activity
          </button><button class="btn" disabled={!app.canEdit} onclick={() => app.edit(selected)}>
            <Icon name="Edit" size={14} />Edit
          </button><a class="icon-button" href="/knowledge" aria-label="Close document">
            <Icon name="Close" size={17} />
          </a>
        </div>
      </header>
      <div class="reader-meta">
        <Avatar id={selected.ownerId} showName /><span>{selected.scope}</span><span>
          Effective {selected.effectiveFrom || 'not set'}{selected.effectiveTo
            ? ' → ' + selected.effectiveTo
            : ''}
        </span><span>Recorded {date(selected.updatedAt, true)}</span>
      </div>
      <div class="document-content">
        {#if selected.description}<p class="document-description">{selected.description}</p>{/if}
        <div>{selected.body || 'No source content.'}</div>
      </div>
      {#if selected.status === 'In review'}<footer>
          <span>Approval records this revision as the current workspace definition.</span><button
            class="btn"
            disabled={!app.canReview}
            onclick={() => app.status(selected, 'Draft', 'Changes requested')}
          >
            Request changes
          </button><button
            class="btn primary"
            disabled={!app.canReview}
            onclick={() => app.status(selected, 'Approved', 'Reviewed and approved')}
          >
            Approve revision
          </button>
        </footer>{/if}
    </section>{/if}
  <ArtifactTable {items} showKind />
  {#if mode === 'knowledge'}<div class="knowledge-foot">
      <span>
        <Icon name="Clock" size={14} />Effective dates and recorded revisions are retained
        separately.
      </span><a href="/settings?section=context">
        Workspace AI context<Icon name="ArrowUpRight" size={12} />
      </a>
    </div>{:else if mode === 'trash'}<p class="form-help">
      Open an item’s details to restore it as a draft. Archived items are excluded from active
      lists.
    </p>{/if}
</div>

<style>
  @media (max-width: 600px) {
    .import-label {
      display: none;
    }
    .page-heading .page-actions {
      flex-wrap: nowrap;
    }
    .import-button {
      width: 33px;
      padding: 6px;
    }
    .page-heading .heading-title {
      gap: 6px;
    }
    .page-heading {
      gap: 8px;
    }
  }
  .item-count {
    font-size: 12px;
  }
  .knowledge-reader {
    margin-bottom: 22px;
    overflow: hidden;
  }
  .knowledge-reader header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
    padding: 19px 22px 13px;
  }
  .reader-kind {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 12px;
  }
  .knowledge-reader h2 {
    font-size: 20px;
    margin-top: 7px;
    font-weight: 550;
    letter-spacing: -0.3px;
  }
  .reader-meta {
    display: flex;
    gap: 20px;
    align-items: center;
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--muted);
    padding: 0 22px 15px;
    border-bottom: 1px solid var(--line);
  }
  .document-content {
    padding: 24px;
    max-width: 1000px;
    font-size: 14px;
    line-height: 1.9;
  }
  .document-content > div {
    white-space: pre-wrap;
  }
  .document-description {
    color: var(--muted);
    font-size: 13px;
    margin-bottom: 18px;
  }
  .knowledge-reader footer {
    padding: 14px 22px;
    display: flex;
    gap: 8px;
    align-items: center;
    border-top: 1px solid var(--line);
    background: #fafbfc;
  }
  .knowledge-reader footer > span {
    margin-right: auto;
    font-size: 12px;
    color: var(--muted);
  }
  .knowledge-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 16px;
    font-size: 12px;
    color: var(--muted);
    gap: 16px;
  }
  .knowledge-foot > span,
  .knowledge-foot > a {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  @media (max-width: 760px) {
    .knowledge-reader header {
      align-items: flex-start;
      flex-direction: column;
    }
    .reader-meta {
      gap: 12px;
    }
    .knowledge-foot {
      align-items: flex-start;
      flex-direction: column;
    }
    .toolbar-end {
      flex-wrap: wrap;
    }
    .knowledge-reader footer {
      flex-wrap: wrap;
    }
    .knowledge-reader footer > span {
      flex-basis: 100%;
    }
  }
</style>
