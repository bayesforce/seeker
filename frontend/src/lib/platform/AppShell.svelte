<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import { page } from '$app/state';
  import { Icon, type IconName } from '@bayesforce/ui';
  import { repository } from './repository';
  import { createApp } from './app.svelte';
  import { href, date } from './presentation';
  import type { Kind } from './contracts';
  import DraftDialog from './ui/DraftDialog.svelte';
  import Avatar from './ui/Avatar.svelte';
  import Inspector from './ui/Inspector.svelte';
  import EditorDialog from './ui/EditorDialog.svelte';
  import CommandDialog from './ui/CommandDialog.svelte';
  import RecordsDialog from './ui/RecordsDialog.svelte';
  let { children }: { children: Snippet } = $props();
  const app = createApp();
  let workspaceMenu: HTMLDivElement;
  let newMenu: HTMLDivElement;
  let notifications: HTMLDivElement;
  let collectionDialog = $state<HTMLDialogElement>()!;
  let collectionOpen = $state(false),
    collectionName = $state(''),
    collectionError = $state('');
  $effect(() => {
    if (collectionOpen) void tick().then(() => collectionDialog.showModal());
  });
  async function saveCollection() {
    collectionError = '';
    try {
      await repository.saveCollection({
        id: crypto.randomUUID(),
        workspaceId: app.workspaceId,
        title: collectionName.trim(),
        color: '#7b8da7',
        description: ''
      });
      await app.reload();
      collectionOpen = false;
      collectionName = '';
      app.notify('Collection created');
    } catch (error) {
      collectionError = error instanceof Error ? error.message : 'Could not save collection.';
    }
  }
  const navigation: { label: string; path: string; icon: IconName; count?: () => number }[] = [
    { label: 'Overview', path: '/', icon: 'Dashboard' },
    { label: 'Questions', path: '/questions', icon: 'Chat' },
    { label: 'Reports', path: '/reports', icon: 'GridTable' },
    {
      label: 'Investigations',
      path: '/investigations',
      icon: 'Compass',
      count: () => app.list('investigation').filter((x) => x.status === 'Open').length
    },
    { label: 'Monitors', path: '/monitors', icon: 'AnalyticsUp' },
    { label: 'Library', path: '/library', icon: 'BookOpen' },
    {
      label: 'Knowledge',
      path: '/knowledge',
      icon: 'File',
      count: () =>
        app
          .list()
          .filter(
            (x) =>
              ['document', 'definition', 'memory', 'playbook'].includes(x.kind) &&
              x.status === 'In review'
          ).length
    },
    { label: 'Data', path: '/data', icon: 'Database' },
    { label: 'SQL editor', path: '/studio', icon: 'Terminal' }
  ];
  const active = $derived(
    page.url.pathname === '/chat'
      ? '/questions'
      : page.url.pathname === '/connections' || page.url.pathname.startsWith('/datasets')
        ? '/data'
        : page.url.pathname === '/queries'
          ? '/library'
          : page.url.pathname
  );
  const title = $derived(
    navigation.find((entry) => entry.path === active)?.label ??
      (active === '/settings' ? 'Settings' : active === '/trash' ? 'Trash' : 'Seeker')
  );
  const unread = $derived(app.notifications.filter((entry) => !entry.read).length);
  onMount(() => {
    void app.initialize();
    const storage = (event: StorageEvent) => {
      if (event.key === 'seeker.platform.v3')
        void app.reload().catch((error) => app.notify(error.message));
    };
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener('storage', storage);
      app.dispose();
    };
  });
  function keys(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      app.commandOpen = !app.commandOpen;
    }
    if (event.key === 'Escape') {
      app.mobileNav = false;
      if (!app.editor && !app.commandOpen) app.selectedId = null;
    }
  }
  function create(kind: Kind) {
    newMenu?.hidePopover();
    app.create(kind);
  }
</script>

<svelte:window onkeydown={keys} />
<a class="skip-link" href="#main-content">Skip to content</a>
<div class="application" aria-busy={app.loading}>
  <aside class="app-sidebar" class:mobile-open={app.mobileNav} aria-label="Workspace navigation">
    <div class="brand-row">
      <a class="brand" href="/" aria-label="Seeker home">
        <span class="brand-icon">
          <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
            <path
              d="M5 6.5 12 3l7 3.5V17L12 21l-7-4z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
            /><path
              d="m5 6.5 7 4 7-4M12 10.5V21"
              stroke="currentColor"
              fill="none"
              stroke-width="1.7"
            />
          </svg>
        </span><strong>Seeker</strong>
      </a><button
        class="icon-button mobile-close"
        aria-label="Close navigation"
        onclick={() => (app.mobileNav = false)}
      >
        <Icon name="Close" size={18} />
      </button><button
        class="icon-button sidebar-settings"
        aria-label="Workspace settings"
        onclick={() => (location.href = '/settings')}
      >
        <Icon name="Settings" size={17} />
      </button>
    </div>
    <button class="workspace-switch" popovertarget="workspace-switcher">
      <span class="workspace-square">{app.workspace?.initials ?? 'B'}</span><span>
        {app.workspace?.name ?? 'Workspace'}<small>
          {app.workspace?.type ?? 'Internal'} workspace
        </small>
      </span><Icon name="ChevronDown" size={14} />
    </button>
    <button class="sidebar-search" onclick={() => (app.commandOpen = true)}>
      <Icon name="Search" size={17} /><span>Search workspace</span><kbd class="kbd">⌘ K</kbd>
    </button>
    <div class="sidebar-scroll">
      <nav aria-label="Main navigation">
        {#each navigation as item, index}{#if index === 5}<div class="nav-separator"></div>{/if}<a
            class="nav-link"
            class:active={active === item.path}
            aria-current={active === item.path ? 'page' : undefined}
            href={item.path}
            onclick={() => (app.mobileNav = false)}
          >
            <Icon name={item.icon} size={18} /><span>
              {item.label}
            </span>{#if item.count && item.count() > 0}<span class="nav-count">
                {item.count()}
              </span>{/if}
          </a>{/each}
      </nav>
      <div class="nav-section">
        <div class="nav-section-heading">
          <span>Collections</span><button
            class="icon-button"
            aria-label="New report collection"
            disabled={!app.canEdit}
            onclick={() => {
              collectionName = '';
              collectionError = '';
              collectionOpen = true;
            }}
          >
            <Icon name="Add" size={14} />
          </button>
        </div>
        {#each app.collections.slice(0, 4) as collection}<a
            class="collection-link"
            href={`/reports?collection=${encodeURIComponent(collection.id)}`}
          >
            <Icon name="Folder" size={16} /><span>{collection.title}</span>
          </a>{/each}
      </div>
      <div class="nav-section favorites">
        <div class="nav-section-heading"><span>Favorites</span></div>
        {#each app
          .list()
          .filter((item) => item.favorite)
          .slice(0, 4) as item}<a class="collection-link" href={href(item)}>
            <Icon name={item.kind === 'report' ? 'GridTable' : 'Star'} size={16} /><span>
              {item.title}
            </span>
          </a>{:else}<span class="favorites-empty">Star an item to keep it here.</span>{/each}
      </div>
    </div>
    <div class="sidebar-bottom">
      <a class="nav-link" class:active={active === '/trash'} href="/trash">
        <Icon name="Archive" size={17} /><span>Trash</span>
      </a><a class="nav-link" class:active={active === '/settings'} href="/settings">
        <Icon name="Settings" size={17} /><span>Settings</span>
      </a>
      <div class="account">
        <Avatar id="sagar" size={30} /><span>
          <strong>{app.member('sagar')?.name ?? 'Sagar Kulkarni'}</strong><small>{app.role}</small>
        </span><a
          class="icon-button"
          href="/settings?section=profile"
          aria-label="Account settings"
        >
          <Icon name="ChevronDown" size={14} />
        </a>
      </div>
    </div>
  </aside>
  <div class="app-workspace">
    <header class="app-topbar">
      <div class="breadcrumbs">
        <button
          class="icon-button mobile-menu"
          aria-label="Open navigation"
          onclick={() => (app.mobileNav = true)}
        >
          <Icon name="Menu" size={19} />
        </button><Icon
          name={navigation.find((entry) => entry.path === active)?.icon ?? 'Settings'}
          size={16}
        /><span>{app.workspace?.name ?? 'Workspace'}</span><Icon
          name="ChevronRight"
          size={12}
        /><strong>{title}</strong>
      </div>
      <div class="header-actions">
        <span class="environment"><i></i>{app.local ? 'Local data' : 'Connected'}</span><button
          class="icon-button"
          aria-label="Search"
          onclick={() => (app.commandOpen = true)}
        >
          <Icon name="Search" size={18} />
        </button><button
          class="icon-button notification-button"
          popovertarget="notifications"
          aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        >
          <Icon name="Bell" size={18} />{#if unread}<span></span>{/if}
        </button><span class="header-divider"></span><button
          class="btn primary create-trigger"
          popovertarget="new-object-menu"
          disabled={!app.canEdit}
        >
          <Icon name="Add" size={15} />New<Icon name="ChevronDown" size={12} />
        </button>
      </div>
    </header>
    <div class="app-body">
      <main id="main-content">
        {#if app.loading}<div class="app-loading" role="status" aria-label="Loading workspace">
            <div></div>
            <section><i></i><i></i><i></i><i></i></section>
            <article></article>
          </div>{:else if app.error}<div class="empty-state" role="alert">
            <Icon name="AlertCircle" size={30} />
            <h1>Workspace unavailable</h1>
            <p>{app.error}</p>
            <button class="btn primary" onclick={() => app.initialize()}>
              Retry
            </button>{#if app.local}<button
                class="btn"
                onclick={async () => {
                  await app.reset();
                  await app.initialize();
                }}
              >
                Reset local data
              </button>{/if}
          </div>{:else}{@render children()}{/if}
      </main>
      {#if !app.loading}<Inspector />{/if}
    </div>
  </div>
</div>
{#if app.mobileNav}<button
    class="mobile-scrim"
    aria-label="Close navigation"
    onclick={() => (app.mobileNav = false)}
  ></button>{/if}
<div
  id="workspace-switcher"
  popover="auto"
  bind:this={workspaceMenu}
  class="floating-menu workspace-menu"
>
  <div class="menu-title">Workspaces</div>
  {#each app.state?.workspaces ?? [] as workspace}<button
      onclick={() => {
        workspaceMenu.hidePopover();
        void app.switchWorkspace(workspace.id);
      }}
    >
      <span class="workspace-square">{workspace.initials}</span><span>
        {workspace.name}<small>{workspace.type} · {workspace.role}</small>
      </span>{#if workspace.id === app.workspaceId}<Icon name="Check" size={15} />{/if}
    </button>{/each}
</div>
<div id="new-object-menu" popover="auto" bind:this={newMenu} class="floating-menu new-menu">
  <div class="menu-title">Create in {app.workspace?.name}</div>
  {#each [{ kind: 'question' as Kind, label: 'Question', icon: 'Chat' as IconName }, { kind: 'report' as Kind, label: 'Report', icon: 'GridTable' as IconName }, { kind: 'monitor' as Kind, label: 'Monitor', icon: 'AnalyticsUp' as IconName }, { kind: 'model' as Kind, label: 'Model', icon: 'Structure' as IconName }, { kind: 'metric' as Kind, label: 'Metric', icon: 'Function' as IconName }, { kind: 'document' as Kind, label: 'Knowledge document', icon: 'File' as IconName }] as option}<button
      onclick={() => create(option.kind)}
    >
      <Icon name={option.icon} size={17} />{option.label}
    </button>{/each}
</div>
<div id="notifications" popover="auto" bind:this={notifications} class="notifications-popover">
  <header>
    <h2>Notifications</h2>
    <span>{unread} unread</span>
  </header>
  {#each app.notifications as notification}<a
      href={notification.href}
      class:unread={!notification.read}
      onclick={() => {
        void app.readNotification(notification.id);
        notifications.hidePopover();
      }}
    >
      <span class="notification-icon"><Icon name="Compass" size={17} /></span><span>
        <strong>{notification.title}</strong><small>{notification.detail}</small><time>
          {date(notification.createdAt, true)}
        </time>
      </span>{#if !notification.read}<i></i>{/if}
    </a>{:else}<div class="empty-state"><p>No notifications.</p></div>{/each}
</div>
{#if app.toast}<div class="app-toast" role="status">
    <Icon name="CheckCircle" size={17} />{app.toast}
  </div>{/if}
<CommandDialog /><EditorDialog /><RecordsDialog /><DraftDialog />
{#if collectionOpen}<dialog
    class="collection-dialog"
    bind:this={collectionDialog}
    oncancel={() => (collectionOpen = false)}
    aria-labelledby="collection-title"
  >
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void saveCollection();
      }}
    >
      <h2 id="collection-title">New collection</h2>
      {#if collectionError}<p class="inline-error" role="alert">{collectionError}</p>{/if}<label>
        <span class="field-label">Name</span><input
          class="field"
          bind:value={collectionName}
          maxlength="80"
          required
        />
      </label>
      <footer>
        <button class="btn" type="button" onclick={() => (collectionOpen = false)}>
          Cancel
        </button><button class="btn primary" disabled={!collectionName.trim()}>
          Create collection
        </button>
      </footer>
    </form>
  </dialog>{/if}

<style>
  .collection-dialog {
    padding: 23px;
    width: min(430px, calc(100vw - 28px));
    border: 1px solid var(--line);
    border-radius: 10px;
    color: var(--text);
    box-shadow: 0 20px 70px #15273d25;
  }
  .collection-dialog::backdrop {
    background: #17223838;
    backdrop-filter: blur(2px);
  }
  .collection-dialog h2 {
    font-size: 18px;
    margin-bottom: 22px;
  }
  .collection-dialog footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 22px;
  }
  .collection-dialog .inline-error {
    margin-bottom: 16px;
  }

  .application {
    display: flex;
    height: 100dvh;
    min-height: 500px;
    overflow: hidden;
  }
  .skip-link {
    position: fixed;
    top: -60px;
    left: 15px;
    z-index: 200;
    background: #20242b;
    color: white;
    padding: 10px;
    border-radius: 5px;
  }
  .skip-link:focus {
    top: 10px;
  }
  .app-sidebar {
    width: 232px;
    flex: none;
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--nav);
    border-right: 1px solid #e3e7ed;
  }
  .brand-row {
    height: 58px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 16px 0 19px;
    flex: none;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .brand strong {
    font-size: 19px;
    letter-spacing: -0.7px;
    font-weight: 600;
  }
  .brand-icon {
    color: var(--bf-signal-red);
  }
  .sidebar-settings {
    color: #626f82;
    width: 26px;
  }
  .workspace-switch {
    display: flex;
    align-items: center;
    gap: 9px;
    text-align: left;
    margin: 4px 12px 15px;
    padding: 9px 10px;
    background: white;
    border: 1px solid #e2e6ed;
    border-radius: 7px;
    box-shadow: 0 1px 2px #1b2b4403;
  }
  .workspace-square {
    width: 29px;
    height: 29px;
    display: grid;
    place-content: center;
    background: #f0f2f6;
    border: 1px solid #e3e7ee;
    border-radius: 6px;
    color: #4f5c70;
    font-size: 14px;
    font-weight: 600;
    flex: none;
  }
  .workspace-switch > span:nth-child(2) {
    font-size: 14px;
    font-weight: 550;
    line-height: 1.4;
  }
  .workspace-switch small {
    display: block;
    font-size: 12px;
    font-weight: 400;
    color: var(--muted);
    margin-top: 2px;
  }
  .workspace-switch > :global(.bf-icon) {
    margin-left: auto;
    color: #626f82;
  }
  .sidebar-search {
    margin: 0 12px 17px;
    display: flex;
    align-items: center;
    gap: 7px;
    height: 33px;
    padding: 0 8px;
    color: #657083;
    border: 1px solid #e1e5eb;
    border-radius: 6px;
    background: #fff;
    font-size: 12px;
    flex: none;
  }
  .sidebar-search .kbd {
    margin-left: auto;
    font-size: 12px;
    height: 20px;
    min-width: 31px;
    border: 0;
    background: #f4f6f8;
    padding: 0 3px;
  }
  .sidebar-scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 0 10px 14px;
    scrollbar-width: none;
  }
  .nav-link {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 36px;
    padding: 7px 10px;
    margin-bottom: 3px;
    border-radius: 6px;
    color: #4e596a;
    font-size: 14px;
    font-weight: 450;
    position: relative;
  }
  .nav-link > :global(.bf-icon) {
    color: #626f82;
    flex: none;
  }
  .nav-link:hover {
    background: #edf0f5;
    color: #242f41;
  }
  .nav-link.active {
    background: #fff;
    color: #202a3b;
    box-shadow: 0 1px 3px #1b2b4407;
    border: 1px solid #e2e6ee;
    padding: 6px 9px;
    font-weight: 550;
  }
  .nav-link.active > :global(.bf-icon) {
    color: var(--bf-signal-red);
  }
  .nav-count {
    margin-left: auto;
    font-size: 12px;
    padding: 0 5px;
    min-width: 18px;
    text-align: center;
    background: #eef1f5;
    border-radius: 4px;
    color: #667185;
  }
  .nav-link.active .nav-count {
    background: #fff0f0;
    color: #bd2b36;
  }
  .nav-separator {
    height: 1px;
    background: #e5e8ed;
    margin: 15px 7px;
  }
  .nav-section {
    margin-top: 22px;
  }
  .nav-section-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 9px 7px;
    color: #626f82;
    font-size: 12px;
    font-weight: 500;
    min-height: 27px;
  }
  .nav-section-heading .icon-button {
    width: 20px;
    height: 20px;
  }
  .collection-link {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 7px 11px;
    color: #5a6678;
    font-size: 12px;
    min-height: 32px;
    border-radius: 5px;
  }
  .collection-link > :global(.bf-icon) {
    color: #626f82;
    flex: none;
  }
  .collection-link > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .collection-link:hover {
    background: #edf0f5;
    color: #273448;
  }
  .favorites {
    margin-top: 19px;
  }
  .favorites-empty {
    display: block;
    padding: 3px 9px;
    color: var(--muted);
    font-size: 12px;
  }
  .sidebar-bottom {
    padding: 10px 10px 0;
    border-top: 1px solid #e3e7ed;
    flex: none;
  }
  .sidebar-bottom .nav-link {
    min-height: 31px;
    font-size: 12px;
  }
  .account {
    border-top: 1px solid #e4e8ed;
    margin: 10px -10px 0;
    padding: 13px 14px;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 65px;
  }
  .account > span {
    min-width: 0;
  }
  .account strong {
    font-size: 12px;
    font-weight: 550;
    white-space: nowrap;
  }
  .account small {
    display: block;
    color: var(--muted);
    font-size: 12px;
    margin-top: 1px;
  }
  .account > .icon-button {
    width: 20px;
    margin-left: auto;
  }
  .app-workspace {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .app-topbar {
    height: 56px;
    min-height: 56px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
    border-bottom: 1px solid var(--line);
    padding: 0 24px;
    background: white;
  }
  .breadcrumbs {
    display: flex;
    align-items: center;
    gap: 11px;
    font-size: 12px;
    min-width: 0;
    color: #626f82;
  }
  .breadcrumbs > strong {
    font-weight: 500;
    color: #3b4554;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .breadcrumbs > span {
    white-space: nowrap;
  }
  .breadcrumbs > :global(.bf-icon) {
    color: #626f82;
    flex: none;
  }
  .header-actions {
    display: flex;
    align-items: center;
    gap: 9px;
    flex: none;
  }
  .environment {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: #677386;
    margin-right: 5px;
  }
  .environment i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #7a8a79;
  }
  .header-divider {
    height: 20px;
    width: 1px;
    background: var(--line);
    margin: 0 4px;
  }
  .create-trigger {
    height: 31px;
    min-height: 31px;
    font-size: 12px;
    padding: 0 10px;
    gap: 6px;
  }
  .notification-button {
    position: relative;
  }
  .notification-button > span {
    position: absolute;
    right: 7px;
    top: 6px;
    width: 5px;
    height: 5px;
    border: 1px solid white;
    background: var(--bf-signal-red);
    border-radius: 50%;
  }
  .app-body {
    display: flex;
    flex: 1;
    min-height: 0;
    min-width: 0;
    background: var(--canvas);
  }
  main {
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: auto;
    scrollbar-gutter: stable;
  }
  .app-toast {
    position: fixed;
    z-index: 150;
    left: 50%;
    bottom: 22px;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 9px;
    max-width: calc(100vw - 28px);
    padding: 12px 17px;
    border: 1px solid #414b5a;
    border-radius: 8px;
    background: #27303c;
    color: white;
    box-shadow: 0 7px 30px #18233c20;
    font-size: 14px;
  }
  .floating-menu {
    padding: 5px;
    width: 216px;
    inset: auto;
    margin: 0;
    position: fixed;
    border: 1px solid #dce2eb;
    border-radius: 8px;
    box-shadow: 0 8px 30px #1c2b451a;
    background: white;
    color: var(--text);
  }
  .floating-menu:popover-open {
    display: flex;
    flex-direction: column;
  }
  .menu-title {
    padding: 8px 9px;
    font-size: 12px;
    color: var(--muted);
  }
  .floating-menu button {
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    padding: 9px;
    border-radius: 5px;
    font-size: 14px;
  }
  .floating-menu button:hover {
    background: #f2f5f9;
  }
  .floating-menu small {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-top: 3px;
  }
  .floating-menu button > :global(.bf-icon:last-child) {
    margin-left: auto;
  }
  .workspace-menu {
    top: 116px;
    left: 12px;
    width: 230px;
  }
  .new-menu {
    right: 22px;
    top: 49px;
  }
  .new-menu button > :global(.bf-icon) {
    color: #626f82;
  }
  .notifications-popover {
    padding: 0;
    position: fixed;
    inset: 50px 22px auto auto;
    margin: 0;
    width: 390px;
    max-width: calc(100vw - 24px);
    max-height: 75dvh;
    overflow: auto;
    border: 1px solid #dce2eb;
    border-radius: 9px;
    background: white;
    color: var(--text);
    box-shadow: 0 10px 40px #1c2b451c;
  }
  .notifications-popover > header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 17px;
    border-bottom: 1px solid var(--line);
  }
  .notifications-popover h2 {
    font-size: 14px;
  }
  .notifications-popover header > span {
    font-size: 12px;
    color: var(--muted);
  }
  .notifications-popover > a {
    display: flex;
    gap: 10px;
    padding: 15px;
    border-bottom: 1px solid var(--line);
    font-size: 12px;
  }
  .notifications-popover > a:hover {
    background: #f8fafc;
  }
  .notifications-popover a.unread {
    background: #fafbfe;
  }
  .notification-icon {
    display: grid;
    place-content: center;
    align-self: flex-start;
    width: 29px;
    height: 29px;
    flex: none;
    background: #fff1f1;
    color: #ba3b44;
    border: 1px solid #f3e0e2;
    border-radius: 6px;
  }
  .notifications-popover a strong {
    font-size: 12px;
    font-weight: 500;
    display: block;
  }
  .notifications-popover a small {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-top: 5px;
  }
  .notifications-popover time {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-top: 5px;
  }
  .notifications-popover a > i {
    margin-left: auto;
    width: 5px;
    height: 5px;
    flex: none;
    border-radius: 50%;
    background: #c83d47;
    margin-top: 7px;
  }
  .app-loading {
    padding: 28px;
  }
  .app-loading > div {
    height: 25px;
    width: 180px;
    border-radius: 5px;
    background: #edf0f5;
    margin-bottom: 28px;
  }
  .app-loading > section {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 15px;
  }
  .app-loading i {
    height: 120px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: white;
  }
  .app-loading article {
    height: 380px;
    border: 1px solid var(--line);
    background: white;
    border-radius: 9px;
    margin-top: 20px;
  }
  .mobile-menu,
  .mobile-close {
    display: none;
  }
  .mobile-scrim {
    position: fixed;
    inset: 0;
    background: #17243b30;
    z-index: 65;
    backdrop-filter: blur(2px);
  }
  @media (max-width: 1150px) {
    .app-sidebar {
      width: 216px;
    }
    .sidebar-search {
      font-size: 12px;
      gap: 5px;
    }
    .sidebar-search .kbd {
      display: none;
    }
    .app-topbar {
      padding-inline: 20px;
    }
  }
  @media (max-width: 760px) {
    .app-sidebar {
      position: fixed;
      inset: 0 auto 0 0;
      width: 248px;
      height: 100dvh;
      z-index: 70;
      transform: translateX(-100%);
      box-shadow: 10px 0 40px #18233c18;
      transition: transform 0.17s;
    }
    .app-sidebar.mobile-open {
      transform: translateX(0);
    }
    .mobile-menu,
    .mobile-close {
      display: inline-flex;
    }
    .sidebar-settings {
      display: none;
    }
    .app-topbar {
      padding: 0 11px 0 5px;
      height: 51px;
      min-height: 51px;
      gap: 8px;
    }
    .breadcrumbs {
      gap: 7px;
    }
    .breadcrumbs > span,
    .breadcrumbs > :global(.bf-icon) {
      display: none;
    }
    .header-actions {
      gap: 3px;
    }
    .environment {
      font-size: 12px;
      margin-right: 4px;
    }
    .header-actions > .icon-button:first-of-type {
      display: none;
    }
    .header-divider {
      margin: 0 5px;
    }
    .app-loading {
      padding: 18px;
    }
    .app-loading > section {
      grid-template-columns: 1fr 1fr;
    }
    .new-menu {
      right: 10px;
      top: 46px;
    }
    .workspace-menu {
      z-index: 100;
      top: 113px;
    }
    .notifications-popover {
      right: 9px;
      top: 47px;
    }
    .account strong {
      font-size: 14px;
    }
  }
</style>
