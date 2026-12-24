import { getContext, setContext } from 'svelte';
import { goto } from '$app/navigation';
import { repository, isLocalRepository } from './repository';
import {
  type Artifact,
  type Kind,
  type Role,
  type Status,
  type WorkspaceState,
  reportSql
} from './contracts';

const key = Symbol('seeker-app');
export type EditorState = { kind: Kind; id?: string; template?: string; draft?: Artifact } | null;
export function createApp() {
  let state = $state<WorkspaceState | null>(null);
  let workspaceId = $state('bayesforce');
  let roleOverride = $state<Role | null>(null);
  let loading = $state(true),
    error = $state(''),
    toast = $state('');
  let editor = $state<EditorState>(null);
  let draftKind = $state<'report' | 'model' | 'monitor' | null>(null);
  let selectedId = $state<string | null>(null);
  let commandOpen = $state(false),
    mobileNav = $state(false),
    notificationOpen = $state(false);
  let records = $state<{ title: string; sql: string; source?: string } | null>(null);
  let sql = $state(reportSql),
    queryName = $state('Untitled query');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const app = {
    get state() {
      return state;
    },
    get loading() {
      return loading;
    },
    get error() {
      return error;
    },
    get toast() {
      return toast;
    },
    get workspaceId() {
      return workspaceId;
    },
    get workspace() {
      const workspace = state?.workspaces.find((entry) => entry.id === workspaceId);
      const settings = state?.settings[workspaceId];
      return workspace
        ? {
            ...workspace,
            timezone: settings?.timezone || workspace.timezone,
            fiscalStart: settings?.fiscalStart || workspace.fiscalStart
          }
        : undefined;
    },
    get role() {
      return (
        roleOverride ??
        state?.workspaces.find((entry) => entry.id === workspaceId)?.role ??
        'Viewer'
      );
    },
    get canEdit() {
      return app.role === 'Admin' || app.role === 'Analyst';
    },
    get canReview() {
      return app.role === 'Admin' || app.role === 'Reviewer';
    },
    get canAdmin() {
      return app.role === 'Admin';
    },
    get local() {
      return isLocalRepository;
    },
    get artifacts() {
      return (
        state?.artifacts.filter(
          (entry) =>
            entry.workspaceId === workspaceId &&
            (entry.scope !== 'Personal' || entry.ownerId === 'sagar') &&
            (!['Draft', 'Local draft'].includes(entry.status) ||
              entry.ownerId === 'sagar' ||
              app.canReview)
        ) ?? []
      );
    },
    get members() {
      return (
        state?.members
          .filter((entry) => entry.workspaceIds.includes(workspaceId))
          .map((entry) => ({
            ...entry,
            role: entry.workspaceRoles?.[workspaceId] ?? entry.role
          })) ?? []
      );
    },
    get collections() {
      return state?.collections.filter((entry) => entry.workspaceId === workspaceId) ?? [];
    },
    get notifications() {
      return state?.notifications.filter((entry) => entry.workspaceId === workspaceId) ?? [];
    },
    get draftKind() {
      return draftKind;
    },
    set draftKind(value) {
      draftKind = value;
    },
    get editor() {
      return editor;
    },
    set editor(value) {
      editor = value;
    },
    get selectedId() {
      return selectedId;
    },
    set selectedId(value) {
      selectedId = value;
    },
    get commandOpen() {
      return commandOpen;
    },
    set commandOpen(value) {
      commandOpen = value;
    },
    get mobileNav() {
      return mobileNav;
    },
    set mobileNav(value) {
      mobileNav = value;
    },
    get notificationOpen() {
      return notificationOpen;
    },
    set notificationOpen(value) {
      notificationOpen = value;
    },
    get records() {
      return records;
    },
    set records(value) {
      records = value;
    },
    get sql() {
      return sql;
    },
    set sql(value) {
      sql = value;
    },
    get queryName() {
      return queryName;
    },
    set queryName(value) {
      queryName = value;
    },
    async initialize() {
      loading = true;
      error = '';
      try {
        state = await repository.load();
        const stored = sessionStorage.getItem('seeker.active-workspace');
        if (stored && state.workspaces.some((entry) => entry.id === stored)) workspaceId = stored;
      } catch (cause) {
        error = cause instanceof Error ? cause.message : 'Workspace could not be loaded.';
      } finally {
        loading = false;
      }
    },
    async reload() {
      state = await repository.load();
    },
    list(kind?: Kind, archived = false) {
      return app.artifacts.filter(
        (entry) =>
          (!kind || entry.kind === kind) &&
          (archived ? entry.status === 'Archived' : entry.status !== 'Archived')
      );
    },
    find(id?: string | null) {
      return app.artifacts.find((entry) => entry.id === id);
    },
    member(id: string) {
      return app.members.find((entry) => entry.id === id);
    },
    async switchWorkspace(id: string) {
      if (!state?.workspaces.some((entry) => entry.id === id)) return;
      workspaceId = id;
      roleOverride = null;
      selectedId = null;
      editor = null;
      records = null;
      sessionStorage.setItem('seeker.active-workspace', id);
      await goto('/');
    },
    previewRole(role: Role | null) {
      roleOverride = role;
    },
    notify(message: string) {
      clearTimeout(timer);
      toast = message;
      timer = setTimeout(() => (toast = ''), 3800);
    },
    create(kind: Kind, template?: string) {
      if (!app.canEdit) {
        app.notify('Your role does not allow creating this item.');
        return;
      }
      editor = { kind, template };
    },
    edit(artifact: Artifact) {
      if (!app.canEdit) {
        app.notify('Your role does not allow editing this item.');
        return;
      }
      editor = { kind: artifact.kind, id: artifact.id };
    },
    blank(kind: Kind): Artifact {
      const now = new Date().toISOString();
      return {
        id: crypto.randomUUID(),
        workspaceId,
        kind,
        title: '',
        description: '',
        status: 'Draft',
        ownerId:
          app.members.find((entry) => entry.id === 'sagar')?.id ?? app.members[0]?.id ?? 'ava',
        collectionId: app.collections[0]?.id ?? '',
        updatedAt: now,
        createdAt: now,
        version: 0,
        favorite: false,
        tags: [],
        body: '',
        sql: '',
        unit: '',
        grain: '',
        sourceId: app.list('source')[0]?.id ?? '',
        effectiveFrom: '',
        effectiveTo: '',
        scope: 'Workspace',
        dependencies: [],
        blocks: [],
        comments: [],
        revisions: [],
        properties: {}
      };
    },
    async save(artifact: Artifact, reason?: string) {
      if (artifact.workspaceId !== workspaceId)
        throw new Error('This item belongs to another workspace.');
      if (
        !app.canEdit &&
        !(
          app.canReview &&
          [
            'Approved',
            'Published',
            'Needs review',
            'Draft',
            'Acknowledged',
            'Resolved',
            'Open'
          ].includes(artifact.status)
        )
      )
        throw new Error('Your role does not allow this change.');
      if (['Published', 'Approved'].includes(artifact.status)) {
        if (artifact.kind === 'report' && !artifact.blocks.length)
          throw new Error('Add at least one report block before publishing.');
        if (
          ['model', 'metric', 'segment', 'question'].includes(artifact.kind) &&
          !artifact.sql.trim()
        )
          throw new Error('A SQL definition is required before approval.');
      }
      const saved = await repository.save({
        artifact: $state.snapshot(artifact),
        expectedVersion: artifact.version || undefined,
        reason
      });
      await app.reload();
      return saved;
    },
    async status(artifact: Artifact, status: Status, reason?: string) {
      try {
        await app.save({ ...$state.snapshot(artifact), status }, reason ?? status);
        app.notify(`${artifact.title}: ${status.toLowerCase()}`);
      } catch (cause) {
        app.notify(cause instanceof Error ? cause.message : 'The item could not be updated.');
      }
    },
    async favorite(artifact: Artifact) {
      try {
        await app.save(
          { ...$state.snapshot(artifact), favorite: !artifact.favorite },
          artifact.favorite ? 'Unfavorited' : 'Favorited'
        );
      } catch (cause) {
        app.notify(cause instanceof Error ? cause.message : 'The item could not be updated.');
      }
    },
    async duplicate(artifact: Artifact) {
      const copy = {
        ...$state.snapshot(artifact),
        id: crypto.randomUUID(),
        title: `${artifact.title} (copy)`,
        version: 0,
        status: 'Draft' as Status,
        revisions: [],
        comments: [],
        favorite: false
      };
      const saved = await app.save(copy, 'Duplicated');
      app.notify('Copy saved as a draft');
      return saved;
    },
    async comment(artifact: Artifact, body: string) {
      if (!body.trim()) return;
      await app.save(
        {
          ...$state.snapshot(artifact),
          comments: [
            ...artifact.comments,
            {
              id: crypto.randomUUID(),
              authorId: 'sagar',
              body: body.trim(),
              createdAt: new Date().toISOString(),
              revision: artifact.version
            }
          ]
        },
        'Commented'
      );
    },
    async recordRun(run: Parameters<typeof repository.recordRun>[0]) {
      await repository.recordRun(run);
      await app.reload();
    },
    async readNotification(id: string) {
      await repository.markRead(id);
      await app.reload();
    },
    async reset() {
      if (!app.local) return;
      state = await repository.reset();
      selectedId = null;
      app.notify('Local workspace reset');
    },
    async openSql(artifact: Artifact) {
      sql = artifact.sql || reportSql;
      queryName = artifact.title;
      selectedId = null;
      await goto('/studio');
    },
    dispose() {
      clearTimeout(timer);
    }
  };
  setContext(key, app);
  return app;
}
export type App = ReturnType<typeof createApp>;
export const useApp = () => getContext<App>(key);
