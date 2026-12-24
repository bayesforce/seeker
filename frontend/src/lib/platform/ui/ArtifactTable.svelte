<script lang="ts">
  import { Icon } from '@bayesforce/ui';
  import type { Artifact } from '../contracts';
  import { kinds } from '../contracts';
  import { useApp } from '../app.svelte';
  import { date, href, icons } from '../presentation';
  import Status from './Status.svelte';
  import Avatar from './Avatar.svelte';
  let {
    items,
    showKind = false,
    compact = false
  }: { items: Artifact[]; showKind?: boolean; compact?: boolean } = $props();
  const app = useApp();
  let page = $state(0);
  const size = 12;
  const visible = $derived(items.slice(page * size, page * size + size));
  $effect(() => {
    items;
    page = 0;
  });
</script>

<div class="table-wrap">
  <table class="data-table" class:compact>
    <thead>
      <tr>
        <th>Name</th>{#if showKind}<th>Type</th>{/if}<th>Status</th><th class="owner-column">
          Owner
        </th>{#if !compact}<th class="collection-column">Collection</th>{/if}<th>Updated</th><th>
          <span class="sr-only">Actions</span>
        </th>
      </tr>
    </thead><tbody>
      {#each visible as item (item.id)}<tr>
          <td>
            <a class="name-cell" href={href(item)}>
              <span class={`object-icon ${item.kind}`}>
                <Icon name={icons[item.kind]} size={17} />
              </span><span>
                {item.title}{#if item.kind === 'monitor'}<span class="secondary">
                    {item.monitor?.cadence} · {item.monitor?.time}
                    {item.monitor?.timezone}
                  </span>{/if}
              </span>
            </a>
          </td>{#if showKind}<td>{kinds[item.kind]}</td>{/if}<td>
            <Status value={item.status} />
          </td><td class="owner-column">
            <Avatar id={item.ownerId} showName={!compact} />
          </td>{#if !compact}<td class="collection-column">
              {app.collections.find((entry) => entry.id === item.collectionId)?.title ?? '—'}
            </td>{/if}<td class="updated">{date(item.updatedAt)}</td><td>
            <div class="row-actions">
              <button
                class="icon-button favorite"
                class:is-favorite={item.favorite}
                aria-label={`${item.favorite ? 'Unfavorite' : 'Favorite'} ${item.title}`}
                disabled={!app.canEdit}
                onclick={() => app.favorite(item)}
              >
                <Icon name="Star" size={15} />
              </button><button
                class="icon-button"
                aria-label={`Details for ${item.title}`}
                onclick={() => (app.selectedId = item.id)}
              >
                <Icon name="SidebarRight" size={16} />
              </button>
            </div>
          </td>
        </tr>{:else}<tr>
          <td colspan={showKind ? 7 : 6}>
            <div class="empty-state">
              <Icon name="Search" size={25} />
              <h2>No matching items</h2>
              <p>Change the search or filters to see other items.</p>
            </div>
          </td>
        </tr>{/each}
    </tbody>
  </table>
  <footer class="table-footer">
    <span>
      {items.length ? page * size + 1 : 0}–{Math.min((page + 1) * size, items.length)} of {items.length}
      items
    </span>
    <div>
      <button
        class="icon-button"
        aria-label="Previous page"
        disabled={page === 0}
        onclick={() => page--}
      >
        <Icon name="ChevronLeft" size={16} />
      </button><button
        class="icon-button"
        aria-label="Next page"
        disabled={(page + 1) * size >= items.length}
        onclick={() => page++}
      >
        <Icon name="ChevronRight" size={16} />
      </button>
    </div>
  </footer>
</div>

<style>
  .object-icon {
    display: grid;
    place-content: center;
    flex: none;
    width: 29px;
    height: 30px;
    border: 1px solid #e3e8ef;
    border-radius: 6px;
    color: #626f82;
    background: #f7f9fc;
  }
  .object-icon.report {
    color: #626f82;
    background: #f5f5fb;
    border-color: #e7e7f2;
  }
  .object-icon.metric {
    color: #417b68;
    background: #f3f8f5;
  }
  .object-icon.investigation {
    color: #626f82;
    background: #fff6f5;
    border-color: #626f82;
  }
  .object-icon.document,
  .object-icon.definition {
    color: #626f82;
  }
  .row-actions {
    display: flex;
    gap: 2px;
    justify-content: flex-end;
  }
  .row-actions .icon-button {
    width: 26px;
    height: 27px;
  }
  .favorite {
    opacity: 0;
  }
  .data-table tr:hover .favorite,
  .favorite:focus-visible,
  .favorite.is-favorite {
    opacity: 1;
  }
  .is-favorite {
    color: #9b681a;
  }
  .updated {
    font-size: 12px;
    white-space: nowrap;
    color: var(--muted) !important;
  }
  .compact td {
    height: 54px;
  }
  .compact .name-cell {
    font-size: 12px;
  }
  .compact .object-icon {
    height: 26px;
    width: 26px;
  }
  @media (max-width: 1100px) {
    .collection-column {
      display: none;
    }
  }
  @media (max-width: 760px) {
    .owner-column {
      display: none;
    }
    .row-actions .favorite {
      display: none;
    }
    .updated {
      font-size: 12px;
    }
    .data-table .name-cell {
      font-size: 12px;
      min-width: 155px;
    }
  }
</style>
