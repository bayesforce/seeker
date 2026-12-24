<script lang="ts">
  import '#lib/styles/theme.css';
  import AppShell from '#lib/platform/AppShell.svelte';

  let { children } = $props();
</script>

<AppShell>{@render children()}</AppShell>
