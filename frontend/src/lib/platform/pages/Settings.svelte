<script lang="ts">
  import { page } from '$app/state';
  import { Icon, type IconName } from '@bayesforce/ui';
  import { useApp } from '../app.svelte';
  import { repository } from '../repository';
  import type { Member, Role, WorkspaceSettings } from '../contracts';
  import { csv, date, download } from '../presentation';
  import Avatar from '../ui/Avatar.svelte';
  import Status from '../ui/Status.svelte';
  const app = useApp();
  let section = $state(page.url.searchParams.get('section') ?? 'workspace'),
    draft = $state<WorkspaceSettings | null>(null),
    busy = $state(false),
    error = $state(''),
    email = $state(''),
    name = $state(''),
    role = $state<Role>('Analyst'),
    group = $state('Analytics'),
    memberSearch = $state(''),
    auditSearch = $state(''),
    resetOpen = $state(false),
    resetText = $state(''),
    groupName = $state(''),
    policy = $state<Record<string, boolean>>({});
  const sections: { id: string; label: string; icon: IconName; group?: string }[] = [
    { id: 'profile', label: 'Profile', icon: 'User', group: 'Account' },
    { id: 'workspace', label: 'Workspace', icon: 'Settings', group: 'Organization' },
    { id: 'members', label: 'Members', icon: 'UserGroup' },
    { id: 'groups', label: 'Groups', icon: 'UserGroup' },
    { id: 'permissions', label: 'Permissions', icon: 'Shield' },
    { id: 'context', label: 'AI context', icon: 'Brain', group: 'Configuration' },
    { id: 'execution', label: 'Execution & budgets', icon: 'Terminal' },
    { id: 'notifications', label: 'Notifications', icon: 'Bell' },
    { id: 'security', label: 'Security & API', icon: 'Lock' },
    { id: 'audit', label: 'Audit log', icon: 'Clock', group: 'Operations' },
    { id: 'usage', label: 'Usage', icon: 'AnalyticsUp' },
    { id: 'health', label: 'System health', icon: 'Server' }
  ];
  const title = $derived(sections.find((s) => s.id === section)?.label ?? 'Workspace');
  const members = $derived(
    app.members.filter((m) =>
      (m.name + ' ' + m.email).toLowerCase().includes(memberSearch.toLowerCase())
    )
  );
  const audit = $derived(
    app.state?.audit.filter(
      (a) =>
        a.workspaceId === app.workspaceId &&
        (a.action + ' ' + a.resource + ' ' + a.detail)
          .toLowerCase()
          .includes(auditSearch.toLowerCase())
    ) ?? []
  );
  const runs = $derived(app.state?.runs.filter((r) => r.workspaceId === app.workspaceId) ?? []);
  const groups = $derived([
    ...new Set([
      ...app.members.map((m) => m.group),
      ...(draft?.groups ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    ])
  ]);
  const resources = [
    'Reports',
    'Questions',
    'Raw records',
    'SQL editor',
    'Knowledge approval',
    'Monitor rules',
    'Member management'
  ];
  const roles: Role[] = ['Admin', 'Analyst', 'Reviewer', 'Viewer'];
  $effect(() => {
    const setting = app.state?.settings[app.workspaceId];
    if (setting) {
      draft = structuredClone($state.snapshot(setting));
      try {
        policy = JSON.parse(setting.policies ?? '{}');
      } catch {
        policy = {};
      }
    }
    error = '';
  });
  $effect(() => {
    section = page.url.searchParams.get('section') ?? 'workspace';
  });
  async function save() {
    if (!draft || !app.canAdmin) return;
    busy = true;
    error = '';
    try {
      await repository.saveSettings(app.workspaceId, {
        ...$state.snapshot(draft),
        policies: JSON.stringify(policy)
      });
      await app.reload();
      app.notify('Workspace settings saved');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not save settings.';
    } finally {
      busy = false;
    }
  }
  async function invite() {
    error = '';
    try {
      if (!name.trim()) throw new Error('Enter the member’s name.');
      if (app.members.some((m) => m.email.toLowerCase() === email.trim().toLowerCase()))
        throw new Error('This email already belongs to a workspace member.');
      await repository.saveMember({
        id: crypto.randomUUID(),
        name: name.trim(),
        email: email.trim(),
        initials: name
          .trim()
          .split(/\s+/)
          .map((x) => x[0])
          .slice(0, 2)
          .join('')
          .toUpperCase(),
        color: '#eaf0f8',
        role,
        workspaceIds: [app.workspaceId],
        workspaceRoles: { [app.workspaceId]: role },
        group,
        status: 'Invited'
      });
      await app.reload();
      email = '';
      name = '';
      app.notify(app.local ? 'Invitation draft saved locally; no email sent' : 'Invitation saved');
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not save invitation.';
    }
  }
  async function updateMember(member: Member, changes: Partial<Member>) {
    if (!app.canAdmin) return;
    try {
      const base = app.state!.members.find((m) => m.id === member.id)!;
      await repository.saveMember({
        ...$state.snapshot(base),
        ...changes,
        ...(changes.role
          ? {
              workspaceRoles: { ...base.workspaceRoles, [app.workspaceId]: changes.role },
              role: base.role
            }
          : {})
      });
      await app.reload();
      app.notify('Membership updated');
    } catch (cause) {
      app.notify(cause instanceof Error ? cause.message : 'Could not update member.');
    }
  }
  function defaultPermission(resource: string, role: Role) {
    return (
      role === 'Admin' ||
      (role === 'Analyst' && !['Knowledge approval', 'Member management'].includes(resource)) ||
      (role === 'Reviewer' &&
        ['Reports', 'Questions', 'Raw records', 'Knowledge approval'].includes(resource)) ||
      (role === 'Viewer' && ['Reports', 'Questions'].includes(resource))
    );
  }
  function addGroup() {
    if (!draft || !groupName.trim()) return;
    draft.groups = [...groups, groupName.trim()].join(',');
    groupName = '';
  }
  async function reset() {
    if (resetText !== 'RESET') return;
    await app.reset();
    resetOpen = false;
    resetText = '';
  }
</script>

<div class="settings-layout">
  <aside class="settings-nav">
    <h1>Settings</h1>
    {#each sections as entry}{#if entry.group}<span class="settings-group">
          {entry.group}
        </span>{/if}<a href={`/settings?section=${entry.id}`} class:active={section === entry.id}>
        <Icon name={entry.icon} size={16} />{entry.label}
      </a>{/each}
  </aside>
  <div class="settings-content">
    <div class="page-heading">
      <h2>{title}</h2>
      <div class="page-actions">
        {#if !['profile', 'members', 'groups', 'audit', 'usage', 'health'].includes(section)}<button
            class="btn primary"
            disabled={busy || !app.canAdmin}
            onclick={save}
          >
            {busy ? 'Saving…' : 'Save changes'}
          </button>{/if}
      </div>
    </div>
    {#if error}<p class="inline-error settings-error" role="alert">{error}</p>{/if}{#if draft}
      {#if section === 'profile'}<section class="settings-section">
          <div class="profile-row">
            <Avatar id="sagar" size={46} />
            <div>
              <h3>{app.member('sagar')?.name ?? 'Sagar Kulkarni'}</h3>
              <p>{app.member('sagar')?.email ?? 'sagar@bayesforce.com'}</p>
            </div>
            <Status value={app.role} />
          </div>
          <div class="setting-row">
            <div>
              <h3>Workspace role</h3>
              <p>
                Local preview changes which controls are available. The connected service must
                authorize every request.
              </p>
            </div>
            <select
              class="field"
              aria-label="Preview workspace role"
              value={app.role}
              onchange={(e) => app.previewRole(e.currentTarget.value as Role)}
            >
              {#each roles as value}<option>{value}</option>{/each}
            </select>
          </div>
          <div class="setting-row">
            <div>
              <h3>Timezone</h3>
              <p>Report schedules retain their own explicit timezone.</p>
            </div>
            <span>{app.workspace?.timezone}</span>
          </div>
        </section>
      {:else if section === 'workspace'}<section class="settings-section">
          <div class="settings-section-head">
            <h3>Workspace details</h3>
            <span class="chip">{app.workspace?.type}</span>
          </div>
          <div class="setting-row">
            <div>
              <h3>Name</h3>
              <p>Workspace identity is assigned by your organization.</p>
            </div>
            <span>{app.workspace?.name}</span>
          </div>
          <div class="setting-row">
            <div>
              <h3>Default timezone</h3>
              <p>Used when creating new execution schedules.</p>
            </div>
            <input
              class="field"
              aria-label="Default timezone"
              bind:value={draft.timezone}
              placeholder={app.workspace?.timezone}
              disabled={!app.canAdmin}
            />
          </div>
          <div class="setting-row">
            <div><h3>Week starts on</h3></div>
            <select
              class="field"
              aria-label="Week starts on"
              bind:value={draft.weekStart}
              disabled={!app.canAdmin}
            >
              <option>Monday</option><option>Sunday</option>
            </select>
          </div>
          <div class="setting-row">
            <div><h3>Fiscal year starts</h3></div>
            <select
              class="field"
              aria-label="Fiscal year start"
              bind:value={draft.fiscalStart}
              disabled={!app.canAdmin}
            >
              <option value="">
                January
              </option>{#each ['February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as month}<option>
                  {month}
                </option>{/each}
            </select>
          </div>
        </section>
        <section class="settings-section">
          <h3>Collections</h3>
          {#each app.collections as collection}<div class="collection-setting">
              <Icon name="Folder" size={16} /><span>{collection.title}</span><small>
                {app.list().filter((a) => a.collectionId === collection.id).length} items
              </small>
            </div>{/each}
          <p class="form-help">
            Create collections from the workspace sidebar. Items retain their owner and version
            history when moved.
          </p>
        </section>
        {#if app.local && app.canAdmin}<section class="settings-section local-reset">
            <h3>Local workspace data</h3>
            <p>Changes are stored in this browser. Export a backup before resetting the fixture.</p>
            <div class="page-actions">
              <button
                class="btn"
                onclick={() =>
                  download(
                    JSON.stringify(
                      {
                        ...app.state,
                        workspaces: [app.workspace],
                        artifacts: app.artifacts,
                        members: app.members,
                        collections: app.collections,
                        runs,
                        audit,
                        notifications: app.notifications,
                        settings: { [app.workspaceId]: draft }
                      },
                      null,
                      2
                    ),
                    'seeker-workspace.json',
                    'application/json'
                  )}
              >
                <Icon name="Download" size={14} />Export local backup
              </button><button class="btn danger" onclick={() => (resetOpen = !resetOpen)}>
                Reset local data
              </button>
            </div>
            {#if resetOpen}<form
                onsubmit={(e) => {
                  e.preventDefault();
                  void reset();
                }}
              >
                <label>
                  <span class="field-label">
                    Type RESET to discard local changes in both workspaces
                  </span><input class="field" bind:value={resetText} autocomplete="off" />
                </label><button class="btn danger" disabled={resetText !== 'RESET'}>
                  Reset workspace fixtures
                </button>
              </form>{/if}
          </section>{/if}
      {:else if section === 'members'}<div class="toolbar">
          <label class="search-field">
            <Icon name="Search" size={15} /><input
              aria-label="Search members"
              bind:value={memberSearch}
              placeholder="Search members…"
            />
          </label><span class="toolbar-end muted count-note">{members.length} members</span>
        </div>
        <div class="table-wrap">
          <table class="data-table members-table">
            <thead>
              <tr><th>Member</th><th>Role</th><th>Group</th><th>Status</th><th></th></tr>
            </thead><tbody>
              {#each members as member}<tr>
                  <td>
                    <div class="member-name">
                      <Avatar id={member.id} /><span>
                        {member.name}<small>{member.email}</small>
                      </span>
                    </div>
                  </td><td>
                    <select
                      class="select-compact"
                      aria-label={`${member.name} role`}
                      disabled={!app.canAdmin || member.id === 'sagar'}
                      value={member.role}
                      onchange={(e) =>
                        updateMember(member, { role: e.currentTarget.value as Role })}
                    >
                      {#each roles as value}<option>{value}</option>{/each}
                    </select>
                  </td><td>
                    <select
                      class="select-compact"
                      aria-label={`${member.name} group`}
                      disabled={!app.canAdmin}
                      value={member.group}
                      onchange={(e) => updateMember(member, { group: e.currentTarget.value })}
                    >
                      {#each groups as value}<option>{value}</option>{/each}
                    </select>
                  </td><td><Status value={member.status} compact /></td><td>
                    <button
                      class="btn subtle"
                      disabled={!app.canAdmin || member.id === 'sagar'}
                      onclick={() =>
                        updateMember(member, {
                          workspaceIds: member.workspaceIds.filter((id) => id !== app.workspaceId)
                        })}
                    >
                      Remove
                    </button>
                  </td>
                </tr>{/each}
            </tbody>
          </table>
        </div>
        <section class="settings-section invite-section">
          <h3>Invite a member</h3>
          <form
            class="invite-form"
            onsubmit={(e) => {
              e.preventDefault();
              void invite();
            }}
          >
            <label>
              <span class="field-label">Name</span><input
                class="field"
                bind:value={name}
                required
                disabled={!app.canAdmin}
              />
            </label><label>
              <span class="field-label">Email</span><input
                class="field"
                type="email"
                bind:value={email}
                required
                disabled={!app.canAdmin}
              />
            </label><label>
              <span class="field-label">Role</span><select
                class="field"
                bind:value={role}
                disabled={!app.canAdmin}
              >
                {#each roles as value}<option>{value}</option>{/each}
              </select>
            </label><button
              class="btn primary"
              disabled={!app.canAdmin || !email.trim() || !name.trim()}
            >
              {app.local ? 'Save invitation draft' : 'Invite member'}
            </button>
          </form>
          {#if app.local}<p class="form-help">
              Invitation drafts are stored locally. No invitation email is sent.
            </p>{/if}
        </section>
      {:else if section === 'groups'}<section class="settings-section">
          <h3>Workspace groups</h3>
          {#each groups as group}<div class="group-entry">
              <span class="group-icon"><Icon name="UserGroup" size={19} /></span>
              <div>
                <strong>{group}</strong><small>
                  {app.members
                    .filter((m) => m.group === group)
                    .map((m) => m.name)
                    .join(', ') || 'No members assigned'}
                </small>
              </div>
              <span class="chip">
                {app.members.filter((m) => m.group === group).length} members
              </span>
            </div>{/each}
          <form
            class="add-group"
            onsubmit={(e) => {
              e.preventDefault();
              addGroup();
              void save();
            }}
          >
            <input
              class="field"
              bind:value={groupName}
              placeholder="Group name"
              aria-label="New group name"
              disabled={!app.canAdmin}
            /><button class="btn" disabled={!app.canAdmin || !groupName.trim()}>
              <Icon name="Add" size={14} />Add group
            </button>
          </form>
        </section>
      {:else if section === 'permissions'}<section class="settings-section">
          <h3>Role policy</h3>
          <p class="section-description">
            Access configuration for the current workspace. Source grants, row predicates, and
            column restrictions must also be enforced by the backend.
          </p>
          <div class="table-wrap">
            <table class="data-table permissions-table">
              <thead>
                <tr>
                  <th>Capability</th>{#each roles as role}<th>{role}</th>{/each}
                </tr>
              </thead><tbody>
                {#each resources as resource}<tr>
                    <td>{resource}</td>{#each roles as role}<td>
                        <input
                          type="checkbox"
                          aria-label={`${role}: ${resource}`}
                          disabled={!app.canAdmin || role === 'Admin'}
                          checked={policy[resource + ':' + role] ??
                            defaultPermission(resource, role)}
                          onchange={(e) =>
                            (policy = {
                              ...policy,
                              [resource + ':' + role]: e.currentTarget.checked
                            })}
                        />
                      </td>{/each}
                  </tr>{/each}
              </tbody>
            </table>
          </div>
        </section>
        <section class="settings-section">
          <h3>Source access rules</h3>
          <label>
            <span class="field-label">Policy specification</span><textarea
              class="field mono"
              rows="7"
              bind:value={draft.apiPolicy}
              disabled={!app.canAdmin}
              placeholder={'Source: Analytics warehouse\nGroup: Analytics\nSchemas: public, google_analytics\nRow predicate: workspace_id = current_workspace\nRestricted columns: email, phone'}
            ></textarea>
          </label>
          <p class="form-help">
            Saved as configuration for server validation. Browser controls are not an authorization
            boundary.
          </p>
        </section>
      {:else if section === 'context'}<section class="settings-section">
          <h3>Global context</h3>
          <p class="section-description">
            Shared definitions for the current workspace. Versioned documents, playbooks, and
            corrections are managed in Knowledge.
          </p>
          <label>
            <span class="sr-only">Global AI context</span><textarea
              class="field context-field"
              rows="13"
              bind:value={draft.context}
              disabled={!app.canAdmin}></textarea>
          </label>
          <div class="context-links">
            <a class="btn" href="/knowledge"><Icon name="BookOpen" size={14} />Knowledge</a><a
              class="btn"
              href="/knowledge?kind=playbook"
            >
              Investigation playbooks
            </a><a class="btn" href="/data?kind=metric">Metric definitions</a>
          </div>
        </section>
        <section class="settings-section">
          <h3>Document connector</h3>
          <label>
            <span class="field-label">Backend connector reference</span><input
              class="field"
              bind:value={draft.knowledgeConnector}
              disabled={!app.canAdmin}
              placeholder="Configured connector ID"
            />
          </label>
          <p class="form-help">
            The ingestion service handles source revisions, PDF / DOCX extraction, indexing,
            conflict detection, and revalidation. Text and Markdown can be imported now.
          </p>
        </section>
      {:else if section === 'execution'}<section class="settings-section">
          <h3>Query limits</h3>
          {#each [{ key: 'queryTimeout' as const, label: 'Runtime limit', unit: 'seconds', min: 1, max: 120 }, { key: 'rowLimit' as const, label: 'Preview row limit', unit: 'rows', min: 1, max: 10000 }, { key: 'maxConcurrent' as const, label: 'Concurrent queries', unit: 'requests', min: 1, max: 8 }, { key: 'chartLimit' as const, label: 'Report chart limit', unit: 'charts', min: 1, max: 24 }] as field}<div
              class="setting-row"
            >
              <div>
                <h3>{field.label}</h3>
                <p>{field.min.toLocaleString()}–{field.max.toLocaleString()} {field.unit}</p>
              </div>
              <input
                class="field number-field"
                type="number"
                min={field.min}
                max={field.max}
                bind:value={draft[field.key]}
                aria-label={field.label}
                disabled={!app.canAdmin}
              />
            </div>{/each}
        </section>
        <section class="settings-section">
          <h3>Allowance</h3>
          <div class="setting-row">
            <div>
              <h3>Monthly AI budget</h3>
              <p>
                USD allowance for backend analysis. Critical deterministic checks retain their own
                run allowance.
              </p>
            </div>
            <input
              class="field number-field"
              type="number"
              min="0"
              step="1"
              bind:value={draft.monthlyBudget}
              aria-label="Monthly AI budget"
              disabled={!app.canAdmin}
            />
          </div>
          <p class="form-help">
            Local SQL workers do not incur metered AI usage. The backend must enforce concurrency,
            billing, and scheduled workload budgets.
          </p>
        </section>
      {:else if section === 'notifications'}<section class="settings-section">
          <h3>Delivery configuration</h3>
          <label>
            <span class="field-label">Sender email</span><input
              class="field"
              type="email"
              bind:value={draft.emailFrom}
              disabled={!app.canAdmin}
              placeholder="reports@example.com"
            />
          </label><label>
            <span class="field-label">Webhook endpoint</span><input
              class="field"
              type="url"
              bind:value={draft.webhookUrl}
              disabled={!app.canAdmin}
              placeholder="https://example.com/seeker-events"
            />
          </label>
          <p class="form-help">
            Credentials and Slack authorization belong in the backend secret store. Local
            configuration does not send a delivery.
          </p>
          <a class="btn" href="/reports?view=schedules">
            <Icon name="Clock" size={14} />Delivery schedules
          </a>
        </section>
        <section class="settings-section">
          <h3>Recent notifications</h3>
          {#each app.notifications as item}<a class="notification-row" href={item.href}>
              <Icon name="Bell" size={16} /><span>
                <strong>{item.title}</strong><small>{item.detail}</small>
              </span><time>{date(item.createdAt)}</time>
            </a>{/each}
        </section>
      {:else if section === 'security'}<section class="settings-section">
          <h3>Single sign-on</h3>
          <p class="section-description">
            OIDC configuration draft. Server discovery and claim validation are required before
            enabling sign-in.
          </p>
          <label>
            <span class="field-label">Issuer URL</span><input
              class="field"
              type="url"
              bind:value={draft.oidcIssuer}
              placeholder="https://identity.example.com"
              disabled={!app.canAdmin}
            />
          </label><label>
            <span class="field-label">Client ID</span><input
              class="field"
              bind:value={draft.oidcClient}
              disabled={!app.canAdmin}
            />
          </label>
        </section>
        <section class="settings-section">
          <h3>Data protection</h3>
          <div class="setting-row">
            <div>
              <h3>Activity retention</h3>
              <p>
                Days retained by the connected service. Local fixture history is retained until
                reset.
              </p>
            </div>
            <input
              class="field number-field"
              type="number"
              min="7"
              max="3650"
              bind:value={draft.retainDays}
              aria-label="Activity retention"
              disabled={!app.canAdmin}
            />
          </div>
          <div class="setting-row">
            <div><h3>Processing region</h3></div>
            <span>{draft.region}</span>
          </div>
        </section>
        <section class="settings-section">
          <h3>REST API access</h3>
          <p class="section-description">
            The HTTP repository uses the signed-in session and workspace-scoped endpoints. Issue,
            rotate, and revoke production credentials through the backend identity service.
          </p>
          <div class="info-strip">
            <Icon name="Lock" size={15} />{app.local
              ? 'No API credential is active in this local workspace.'
              : 'Session authentication is provided by the connected backend.'}
          </div>
        </section>
      {:else if section === 'audit'}<div class="toolbar">
          <label class="search-field">
            <Icon name="Search" size={15} /><input
              aria-label="Search audit log"
              bind:value={auditSearch}
              placeholder="Search activity…"
            />
          </label><button
            class="btn toolbar-end"
            onclick={() =>
              csv(
                ['Time', 'Actor', 'Action', 'Resource', 'Detail'],
                audit.map((e) => [
                  e.createdAt,
                  app.member(e.actorId)?.name ?? e.actorId,
                  e.action,
                  e.resource,
                  e.detail
                ]),
                'seeker-audit.csv'
              )}
          >
            <Icon name="Download" size={14} />Export CSV
          </button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Time</th><th>Actor</th><th>Action</th><th>Resource</th></tr>
            </thead><tbody>
              {#each audit.slice(0, 100) as entry}<tr>
                  <td class="nowrap">{date(entry.createdAt, true)}</td><td>
                    {app.member(entry.actorId)?.name ?? entry.actorId}
                  </td><td>
                    <strong class="audit-action">{entry.action}</strong><small class="audit-detail">
                      {entry.detail}
                    </small>
                  </td><td>
                    <button
                      class="audit-resource"
                      onclick={() => (app.selectedId = entry.resourceId)}
                    >
                      {entry.resource}
                    </button>
                  </td>
                </tr>{:else}<tr><td colspan="4">No activity matches this search.</td></tr>{/each}
            </tbody>
          </table>
        </div>
        <p class="form-help">
          Showing {Math.min(audit.length, 100)} of {audit.length} recorded events. Export includes all
          matching local events.
        </p>
      {:else if section === 'usage'}<div class="usage-grid">
          {#each [{ label: 'Recorded executions', value: runs.length }, { label: 'Returned records', value: runs.reduce((n, r) => n + r.rows, 0) }, { label: 'Failed executions', value: runs.filter((r) => r.status === 'Failed').length }, { label: 'Workspace items', value: app.list().length }] as metric}<section
              class="panel usage-metric"
            >
              <span>{metric.label}</span><strong>{metric.value.toLocaleString()}</strong>
            </section>{/each}
        </div>
        <section class="settings-section">
          <h3>Execution allowance</h3>
          <div class="setting-row">
            <div>
              <h3>Configured monthly budget</h3>
              <p>Local execution has no billed usage.</p>
            </div>
            <span>${draft.monthlyBudget.toLocaleString()} USD</span>
          </div>
          <div class="setting-row">
            <div><h3>Active monitors</h3></div>
            <span>{app.list('monitor').filter((m) => m.status === 'Active').length}</span>
          </div>
          <div class="setting-row">
            <div><h3>Delivery schedules</h3></div>
            <span>{app.list('schedule').length} configured</span>
          </div>
          <a class="btn" href="/settings?section=execution">
            Manage limits<Icon name="ChevronRight" size={13} />
          </a>
        </section>
      {:else if section === 'health'}<section class="settings-section">
          <h3>Services</h3>
          {#each [{ name: 'Workspace repository', detail: app.local ? 'Browser persistence · schema v3' : 'HTTP repository', status: app.local ? 'Local' : 'Connected' }, { name: 'SQL execution', detail: app.local ? 'Read-only SQLite workers · 2 parallel slots' : 'Backend execution service', status: 'Available' }, { name: 'Warehouse snapshot', detail: app.state ? date(app.state.snapshotAt, true) : 'Unknown', status: 'Snapshot' }, { name: 'Scheduled jobs', detail: app.local ? 'Backend connection required' : 'Configured by backend', status: app.local ? 'Not connected' : 'Backend' }, { name: 'Natural-language analysis', detail: app.local ? 'Local query templates available' : 'Question planning endpoint', status: app.local ? 'Templates only' : 'Backend' }, { name: 'Email / Slack / webhook delivery', detail: 'Recipient checks and delivery history supplied by backend', status: app.local ? 'Not connected' : 'Backend' }] as service}<div
              class="service-row"
            >
              <span class="service-icon"><Icon name="Server" size={17} /></span>
              <div><strong>{service.name}</strong><small>{service.detail}</small></div>
              <Status value={service.status} compact />
            </div>{/each}
        </section>
        <section class="settings-section">
          <h3>Support details</h3>
          <dl class="support-details">
            <dt>Workspace</dt>
            <dd>{app.workspaceId}</dd>
            <dt>Adapter</dt>
            <dd>{app.local ? 'Local fixture' : 'HTTP'}</dd>
            <dt>Application schema</dt>
            <dd>3</dd>
          </dl>
          <button
            class="btn"
            onclick={() =>
              download(
                JSON.stringify(
                  {
                    workspaceId: app.workspaceId,
                    adapter: app.local ? 'local' : 'http',
                    schema: 3,
                    runs: runs.slice(0, 10).map(({ sql, ...run }) => run)
                  },
                  null,
                  2
                ),
                'seeker-diagnostics.json',
                'application/json'
              )}
          >
            <Icon name="Download" size={14} />Export diagnostics
          </button>
        </section>{/if}{/if}
  </div>
</div>

<style>
  .settings-layout {
    display: grid;
    grid-template-columns: 211px minmax(0, 1fr);
    min-height: 100%;
    background: white;
  }
  .settings-nav {
    border-right: 1px solid var(--line);
    padding: 24px 13px;
    background: #fdfdfe;
  }
  .settings-nav h1 {
    font-size: 19px;
    font-weight: 550;
    letter-spacing: -0.3px;
    padding: 0 11px 12px;
  }
  .settings-group {
    display: block;
    font-size: 12px;
    color: var(--muted);
    padding: 20px 11px 7px;
  }
  .settings-nav > a {
    display: flex;
    gap: 9px;
    align-items: center;
    padding: 9px 11px;
    border-radius: 5px;
    font-size: 12px;
    color: #606d80;
    margin-bottom: 2px;
  }
  .settings-nav > a.active {
    background: #eef2f7;
    color: #344861;
    font-weight: 500;
  }
  .settings-nav > a:hover {
    background: #f1f4f8;
  }
  .settings-content {
    padding: 26px 32px;
    max-width: 1300px;
    min-width: 0;
  }
  .settings-content > .page-heading {
    min-height: 34px;
    margin-bottom: 26px;
  }
  .settings-content > .page-heading h2 {
    font-size: 22px;
  }
  .settings-section {
    border-top: 1px solid var(--line);
    padding-top: 23px;
    margin-bottom: 31px;
  }
  .settings-section:first-of-type {
    border-top: 0;
    padding-top: 0;
  }
  .settings-section > h3,
  .settings-section-head h3 {
    font-size: 14px;
    font-weight: 550;
    margin-bottom: 18px;
  }
  .settings-section-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }
  .settings-section > .section-description,
  .local-reset > p {
    font-size: 13px;
    color: var(--muted);
    line-height: 1.8;
    margin-top: -6px;
    margin-bottom: 20px;
    max-width: 780px;
  }
  .settings-section > label {
    display: block;
    margin-bottom: 20px;
    max-width: 780px;
  }
  .settings-section > label .field {
    font-size: 13px;
  }
  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 18px 0;
    border-bottom: 1px solid #eff2f6;
    min-height: 73px;
  }
  .setting-row:last-of-type {
    border-bottom: 0;
  }
  .setting-row > div {
    max-width: 68%;
  }
  .setting-row h3 {
    font-size: 13px;
    font-weight: 500;
  }
  .setting-row p {
    font-size: 12px;
    color: var(--muted);
    margin-top: 6px;
    line-height: 1.8;
    max-width: 520px;
  }
  .setting-row > .field {
    width: 210px;
    flex: none;
    max-width: 37%;
    font-size: 13px;
  }
  .setting-row > span {
    font-size: 13px;
    text-align: right;
  }
  .setting-row > .number-field {
    width: 115px;
  }
  .collection-setting {
    display: flex;
    gap: 10px;
    align-items: center;
    border-bottom: 1px solid var(--line);
    padding: 12px 0;
    font-size: 13px;
  }
  .collection-setting small {
    margin-left: auto;
    font-size: 12px;
    color: var(--muted);
  }
  .collection-setting > :global(svg) {
    color: #626f82;
  }
  .local-reset .page-actions {
    justify-content: flex-start;
  }
  .local-reset form {
    margin-top: 20px;
    max-width: 600px;
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .local-reset form > label {
    width: 100%;
  }
  .member-name {
    display: flex;
    gap: 9px;
    align-items: center;
    color: var(--text);
    white-space: nowrap;
  }
  .member-name small {
    display: block;
    color: var(--muted);
    font-size: 12px;
    margin-top: 4px;
  }
  .members-table .select-compact {
    max-width: 130px;
    padding-right: 20px;
  }
  .count-note {
    font-size: 12px;
  }
  .invite-section {
    margin-top: 28px;
  }
  .invite-form {
    display: grid;
    grid-template-columns: 1fr 1.2fr 120px;
    gap: 13px;
  }
  .invite-form > .btn {
    justify-self: end;
    grid-column: span 3;
  }
  .group-entry {
    display: flex;
    gap: 11px;
    align-items: center;
    padding: 17px 0;
    border-bottom: 1px solid var(--line);
  }
  .group-icon {
    background: #f0f4fa;
    border: 1px solid #e4eaf3;
    border-radius: 7px;
    width: 35px;
    height: 35px;
    display: grid;
    place-content: center;
    color: #626f82;
  }
  .group-entry > div {
    flex: 1;
    min-width: 0;
  }
  .group-entry strong,
  .service-row strong {
    font-size: 13px;
    font-weight: 500;
    display: block;
  }
  .group-entry small,
  .service-row small {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-top: 5px;
    line-height: 1.7;
  }
  .add-group {
    display: flex;
    gap: 10px;
    margin-top: 19px;
  }
  .add-group .field {
    max-width: 300px;
  }
  .permissions-table td:not(:first-child),
  .permissions-table th:not(:first-child) {
    text-align: center;
  }
  .permissions-table td {
    height: 49px;
  }
  .permissions-table input {
    accent-color: var(--bf-signal-red);
    width: 14px;
    height: 14px;
  }
  .mono {
    font-family: ui-monospace, monospace !important;
    font-size: 12px !important;
    line-height: 1.9 !important;
  }
  .context-field {
    line-height: 1.9 !important;
  }
  .context-links {
    display: flex;
    gap: 9px;
    flex-wrap: wrap;
  }
  .notification-row {
    display: flex;
    align-items: flex-start;
    gap: 11px;
    border-bottom: 1px solid var(--line);
    padding: 16px 0;
  }
  .notification-row > span {
    flex: 1;
  }
  .notification-row strong {
    display: block;
    font-size: 13px;
    font-weight: 500;
  }
  .notification-row small {
    display: block;
    font-size: 12px;
    color: var(--muted);
    line-height: 1.8;
    margin-top: 5px;
  }
  .notification-row time {
    font-size: 12px;
    color: var(--muted);
  }
  .profile-row {
    display: flex;
    align-items: center;
    gap: 14px;
    padding-bottom: 22px;
  }
  .profile-row > div {
    flex: 1;
  }
  .profile-row h3 {
    font-size: 16px;
    font-weight: 550;
    margin-bottom: 5px;
  }
  .profile-row p {
    font-size: 13px;
    color: var(--muted);
  }
  .settings-error {
    margin-bottom: 20px;
  }
  .audit-action {
    font-size: 12px;
    font-weight: 500;
  }
  .audit-detail {
    font-size: 12px;
    color: var(--muted);
    margin-top: 5px;
    display: block;
    line-height: 1.6;
    max-width: 350px;
  }
  .audit-resource {
    font-size: 12px;
    text-align: left;
    line-height: 1.7;
  }
  .audit-resource:hover {
    color: var(--bf-accent-text);
  }
  .usage-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 15px;
    margin-bottom: 28px;
  }
  .usage-metric {
    padding: 19px;
  }
  .usage-metric span {
    font-size: 12px;
    color: var(--muted);
  }
  .usage-metric strong {
    display: block;
    font-size: 28px;
    font-weight: 550;
    letter-spacing: -0.6px;
    margin-top: 11px;
  }
  .service-row {
    display: flex;
    gap: 11px;
    align-items: center;
    padding: 16px 0;
    border-bottom: 1px solid var(--line);
  }
  .service-icon {
    color: #626f82;
    flex: none;
  }
  .service-row > div {
    flex: 1;
  }
  .support-details {
    display: grid;
    grid-template-columns: 140px 1fr;
    gap: 13px;
    font-size: 13px;
    margin-bottom: 23px;
  }
  .support-details dt {
    color: var(--muted);
  }
  .support-details dd {
    margin: 0;
  }
  .nowrap {
    white-space: nowrap;
    font-size: 12px;
  }
  @media (max-width: 1200px) {
    .settings-content {
      padding: 25px 22px;
    }
    .settings-layout {
      grid-template-columns: 190px 1fr;
    }
    .settings-nav {
      padding-inline: 8px;
    }
    .members-table td,
    .members-table th {
      padding-inline: 11px;
    }
    .invite-form {
      grid-template-columns: 1fr 1fr;
    }
    .invite-form > .btn {
      grid-column: auto;
      align-self: end;
    }
  }
  @media (max-width: 850px) {
    .settings-layout {
      grid-template-columns: 1fr;
    }
    .settings-nav {
      display: flex;
      overflow: auto;
      gap: 5px;
      padding: 12px;
      border-right: 0;
      border-bottom: 1px solid var(--line);
      position: relative;
    }
    .settings-nav h1,
    .settings-group {
      display: none;
    }
    .settings-nav > a {
      white-space: nowrap;
      padding: 8px;
    }
    .settings-content {
      padding: 23px 18px;
    }
    .setting-row > div {
      max-width: 63%;
    }
  }
  @media (max-width: 550px) {
    .settings-content {
      padding: 21px 14px;
    }
    .setting-row {
      gap: 14px;
    }
    .setting-row > .field {
      max-width: 42%;
      width: 145px;
    }
    .setting-row > div {
      max-width: 58%;
    }
    .setting-row p {
      font-size: 12px;
    }
    .invite-form {
      grid-template-columns: 1fr;
    }
    .invite-form > .btn {
      grid-column: auto;
    }
    .context-links .btn {
      font-size: 12px;
    }
    .service-row {
      align-items: flex-start;
    }
    .service-row > :global(.status) {
      max-width: 100px;
      text-align: center;
      line-height: 1.6;
    }
    .support-details {
      grid-template-columns: 100px 1fr;
    }
    .local-reset .page-actions {
      flex-wrap: wrap;
    }
    .profile-row {
      flex-wrap: wrap;
    }
  }
</style>
