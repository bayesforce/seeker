<script lang="ts">
  import type { QueryExecResult } from 'sql.js';
  import { Icon } from '@bayesforce/ui';
  let {
    result,
    search = '',
    pageSize = 0
  }: { result: QueryExecResult; search?: string; pageSize?: number } = $props();
  let sort = $state(-1);
  let descending = $state(false);
  let currentPage = $state(0);
  const filtered = $derived(
    search.trim()
      ? result.values.filter((row) =>
          row.some((value) =>
            String(value ?? '')
              .toLowerCase()
              .includes(search.trim().toLowerCase())
          )
        )
      : result.values
  );
  const sorted = $derived(
    sort < 0
      ? filtered
      : [...filtered].sort((a, b) => {
          const left = a[sort],
            right = b[sort];
          return (
            (typeof left === 'number' && typeof right === 'number'
              ? left - right
              : String(left ?? '').localeCompare(String(right ?? ''))) * (descending ? -1 : 1)
          );
        })
  );
  const offset = $derived(pageSize ? currentPage * pageSize : 0);
  const rows = $derived(pageSize ? sorted.slice(offset, offset + pageSize) : sorted);
  $effect(() => {
    result;
    search;
    sort;
    descending;
    currentPage = 0;
  });
</script>

<div class="results-table">
  <div class="result-table-scroll">
    <table>
      <caption class="sr-only">Query results. Select a heading to sort.</caption>
      <thead>
        <tr>
          <th class="row-number">#</th>{#each result.columns as column, index}<th
              aria-sort={sort === index ? (descending ? 'descending' : 'ascending') : 'none'}
            >
              <button
                onclick={() => {
                  descending = sort === index ? !descending : false;
                  sort = index;
                }}
              >
                {column}{#if sort === index}<span aria-hidden="true">
                    {descending ? '↓' : '↑'}
                  </span>{/if}
              </button>
            </th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row, index}<tr>
            <td class="row-number">{offset + index + 1}</td>{#each row as value}<td
                class:numeric={typeof value === 'number'}
              >
                {value === null ? 'NULL' : value}
              </td>{/each}
          </tr>{:else}<tr>
            <td class="empty-row" colspan={result.columns.length + 1}>
              {search ? 'No records match your search.' : 'The query returned no rows.'}
            </td>
          </tr>{/each}
      </tbody>
    </table>
  </div>
  {#if pageSize}<footer class="table-pagination">
      <span>
        {sorted.length ? offset + 1 : 0}–{Math.min(offset + pageSize, sorted.length)} of {sorted.length.toLocaleString()}
        records
      </span>
      <div>
        <button
          class="icon-button"
          aria-label="Previous records page"
          disabled={currentPage === 0}
          onclick={() => currentPage--}
        >
          <Icon name="ChevronLeft" size={16} />
        </button><span>
          Page {currentPage + 1} of {Math.max(1, Math.ceil(sorted.length / pageSize))}
        </span><button
          class="icon-button"
          aria-label="Next records page"
          disabled={offset + pageSize >= sorted.length}
          onclick={() => currentPage++}
        >
          <Icon name="ChevronRight" size={16} />
        </button>
      </div>
    </footer>{/if}
</div>

<style>
  .results-table {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .result-table-scroll {
    min-height: 0;
    flex: 1;
    overflow: auto;
  }
  table {
    border-collapse: separate;
    border-spacing: 0;
    width: 100%;
    text-align: left;
    white-space: nowrap;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 10px 17px;
    border-bottom: 1px solid #edf0f4;
    font-weight: 400;
  }
  th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: #fafbfd;
    color: var(--muted);
    border-bottom-color: var(--bf-border-gray);
  }
  th button {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0;
    white-space: nowrap;
  }
  th button span {
    color: var(--bf-signal-red);
  }
  th button:hover {
    color: var(--text);
  }
  td {
    color: #4f5a6a;
  }
  tbody tr:hover {
    background: #f8fafc;
  }
  .row-number {
    width: 40px;
    text-align: right;
    color: var(--muted);
    font-size: 12px;
  }
  .numeric {
    font-variant-numeric: tabular-nums;
  }
  .empty-row {
    text-align: center;
    padding: 30px;
    color: var(--muted);
  }
  .table-pagination {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    height: 43px;
    min-height: 43px;
    padding: 0 15px;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: 12px;
    background: white;
  }
  .table-pagination > div {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .table-pagination button {
    width: 23px;
    height: 25px;
  }
  .table-pagination button:disabled {
    opacity: 0.3;
  }
  :global(.compact-tables) td {
    padding-block: 5px;
  }
  @media (max-width: 600px) {
    .table-pagination {
      padding: 0 9px;
      font-size: 12px;
    }
    .table-pagination > div {
      gap: 4px;
    }
  }
</style>
