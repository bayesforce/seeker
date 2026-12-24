<script lang="ts">
  import { tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { href, icons } from '../presentation';
  import { kinds } from '../contracts';
  const app = useApp();
  let dialog: HTMLDialogElement;
  let input = $state<HTMLInputElement>();
  let query = $state(''),
    selected = $state(0);
  const results = $derived(
    app
      .list()
      .filter((item) =>
        (item.title + ' ' + item.description + ' ' + kinds[item.kind])
          .toLowerCase()
          .includes(query.toLowerCase())
      )
      .slice(0, 15)
  );
  $effect(() => {
    if (app.commandOpen) {
      query = '';
      selected = 0;
      dialog?.showModal();
      void tick().then(() => input?.focus());
    } else dialog?.close();
  });
  function close() {
    app.commandOpen = false;
  }
  async function open(index: number) {
    const item = results[index];
    if (!item) return;
    close();
    await goto(href(item));
  }
</script>

<dialog
  bind:this={dialog}
  class="command-dialog"
  aria-label="Search workspace"
  oncancel={close}
  onclick={(event) => {
    if (event.target === dialog) close();
  }}
>
  <div class="command-search">
    <Icon name="Search" size={20} /><input
      bind:this={input}
      bind:value={query}
      oninput={() => (selected = 0)}
      aria-label="Search workspace"
      placeholder="Search reports, questions, metrics, and knowledge…"
      onkeydown={(event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          selected = Math.min(results.length - 1, selected + 1);
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          selected = Math.max(0, selected - 1);
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          void open(selected);
        }
      }}
    /><kbd class="kbd">esc</kbd>
  </div>
  <div class="command-results">
    <p>{query ? 'Results' : 'Recently updated'} <span>{app.workspace?.name}</span></p>
    {#each results as item, index}<button
        class:active={selected === index}
        onclick={() => open(index)}
        onpointerenter={() => (selected = index)}
      >
        <span class="result-icon"><Icon name={icons[item.kind]} size={18} /></span><span>
          {item.title}<small>{kinds[item.kind]} · {app.member(item.ownerId)?.name}</small>
        </span><Icon name="ArrowRight" size={15} />
      </button>{:else}<div class="empty-state">
        <Icon name="Search" size={24} />
        <h2>No results</h2>
        <p>Try a name, metric, or business term in this workspace.</p>
      </div>{/each}
  </div>
  <footer><span>↑ ↓ Navigate</span><span>↵ Open</span><span>esc Close</span></footer>
</dialog>

<style>
  .command-dialog {
    width: min(620px, calc(100vw - 24px));
    padding: 0;
    margin-top: min(15vh, 130px);
    max-height: 75dvh;
    border: 1px solid #dae0e8;
    border-radius: 11px;
    color: var(--text);
    background: white;
    box-shadow: 0 25px 80px #17243b2b;
  }
  .command-dialog::backdrop {
    background: #18233c30;
    backdrop-filter: blur(2px);
  }
  .command-search {
    display: flex;
    align-items: center;
    gap: 12px;
    border-bottom: 1px solid var(--line);
    padding: 18px;
    color: var(--muted);
  }
  input {
    border: 0;
    outline: 0;
    flex: 1;
    min-width: 0;
    background: none;
    font-size: 14px;
  }
  .command-results {
    overflow: auto;
    max-height: calc(75dvh - 115px);
    padding: 7px;
  }
  .command-results > p {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 7px 11px 10px;
    color: var(--muted);
    font-size: 12px;
  }
  .command-results > button {
    display: flex;
    align-items: center;
    gap: 11px;
    width: 100%;
    padding: 11px;
    text-align: left;
    border-radius: 6px;
    font-size: 13px;
  }
  .command-results > button.active {
    background: #f2f5f9;
  }
  .result-icon {
    width: 30px;
    height: 31px;
    background: white;
    border: 1px solid #e0e6ee;
    border-radius: 6px;
    display: grid;
    place-content: center;
    color: #61718a;
  }
  .command-results small {
    font-size: 12px;
    display: block;
    color: var(--muted);
    margin-top: 3px;
  }
  .command-results > button > :global(.bf-icon:last-child) {
    margin-left: auto;
    color: var(--muted);
  }
  footer {
    display: flex;
    gap: 20px;
    padding: 11px 17px;
    border-top: 1px solid var(--line);
    font-size: 12px;
    color: var(--muted);
    background: #fafbfc;
  }
</style>
