<script lang="ts">
  import { useApp } from '../app.svelte';
  let {
    id,
    showName = false,
    size = 25
  }: { id: string; showName?: boolean; size?: number } = $props();
  const app = useApp();
  const person = $derived(app.member(id));
</script>

<span class="person" title={person?.name ?? 'Unassigned'}>
  <span
    class="avatar"
    style:width={`${size}px`}
    style:height={`${size}px`}
    style:background={person?.color ?? '#edf0f4'}
    aria-hidden="true"
  >
    {person?.initials ?? '—'}
  </span>{#if showName}<span>{person?.name ?? 'Unassigned'}</span>{/if}
</span>

<style>
  .person {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
    font-size: 12px;
    color: #515c6b;
  }
  .avatar {
    display: inline-grid;
    place-content: center;
    flex: none;
    border-radius: 50%;
    color: #414b59;
    font-size: 10px;
    font-weight: 550;
    border: 1px solid #20212406;
  }
</style>
