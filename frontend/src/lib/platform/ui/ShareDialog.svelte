<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { Icon } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import type { Artifact } from '../contracts';
  import { href } from '../presentation';
  let { item, close }: { item: Artifact; close: () => void } = $props();
  const app = useApp();
  let dialog: HTMLDialogElement;
  let access = $state(untrack(() => String(item.properties.access ?? 'Workspace members')));
  let error = $state(''),
    busy = $state(false);
  $effect(() => {
    void tick().then(() => dialog.showModal());
  });
  async function save() {
    busy = true;
    try {
      await app.save(
        { ...$state.snapshot(item), properties: { ...item.properties, access } },
        'Sharing policy updated'
      );
      close();
      app.notify('Sharing policy saved');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not save.';
    } finally {
      busy = false;
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(href(item), location.origin).href);
      app.notify('Authenticated link copied');
    } catch {
      error = 'Clipboard unavailable. Select and copy the link below.';
    }
  }
</script>

<dialog bind:this={dialog} oncancel={close} aria-labelledby="share-title">
  <header>
    <h2 id="share-title">Share {item.title}</h2>
    <button class="icon-button" aria-label="Close sharing" onclick={close}>
      <Icon name="Close" size={17} />
    </button>
  </header>
  <div class="share-body">
    {#if error}<p class="inline-error" role="alert">{error}</p>{/if}<label>
      <span class="field-label">Who can access</span><select
        class="field"
        bind:value={access}
        disabled={!app.canEdit}
      >
        <option>Workspace members</option><option>Owner and admins</option><option>
          Analysts and reviewers
        </option>
      </select>
    </label>
    <p class="form-help">
      Sign-in and workspace membership are required. The backend enforces source, row, and column
      permissions for each recipient.
    </p>
    <label>
      <span class="field-label">Link</span><input
        class="field"
        readonly
        value={new URL(href(item), location.origin).href}
      />
    </label><button class="btn" onclick={copy}><Icon name="Link" size={14} />Copy link</button>
  </div>
  <footer>
    <button class="btn" onclick={close}>Done</button><button
      class="btn primary"
      disabled={busy || !app.canEdit}
      onclick={save}
    >
      Save access
    </button>
  </footer>
</dialog>

<style>
  dialog {
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 10px;
    width: min(480px, calc(100vw - 28px));
    color: var(--text);
    box-shadow: 0 25px 80px #16203725;
  }
  dialog::backdrop {
    background: #17223838;
    backdrop-filter: blur(2px);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 20px;
    border-bottom: 1px solid var(--line);
    gap: 14px;
  }
  h2 {
    font-size: 16px;
  }
  header h2 {
    max-width: 350px;
  }
  .share-body {
    padding: 22px;
  }
  .share-body label {
    display: block;
    margin-bottom: 13px;
  }
  .share-body p {
    margin-bottom: 19px;
  }
  footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 14px 20px;
    border-top: 1px solid var(--line);
  }
</style>
