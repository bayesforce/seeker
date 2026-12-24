import {
  ConflictError,
  type Artifact,
  type Collection,
  type AuditEvent,
  type Member,
  type Run,
  type SaveInput,
  type WorkspaceRepository,
  type WorkspaceSettings,
  type WorkspaceState
} from './contracts';

const storageKey = 'seeker.platform.v3';
function isState(value: unknown): value is WorkspaceState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<WorkspaceState>;
  return (
    state.schemaVersion === 3 &&
    Array.isArray(state.artifacts) &&
    state.artifacts.every(
      (entry) =>
        entry &&
        typeof entry.id === 'string' &&
        typeof entry.workspaceId === 'string' &&
        typeof entry.version === 'number' &&
        Array.isArray(entry.revisions) &&
        Array.isArray(entry.blocks) &&
        Array.isArray(entry.comments)
    ) &&
    Array.isArray(state.workspaces) &&
    Array.isArray(state.members) &&
    Array.isArray(state.collections) &&
    Array.isArray(state.runs) &&
    Array.isArray(state.audit) &&
    Array.isArray(state.notifications) &&
    Boolean(state.settings)
  );
}
export function validateArtifact(artifact: Artifact) {
  if (!artifact.title.trim() || artifact.title.length > 120)
    throw new Error('Enter a name between 1 and 120 characters.');
  if (!artifact.workspaceId || !artifact.ownerId)
    throw new Error('A workspace and owner are required.');
  if (
    artifact.effectiveFrom &&
    artifact.effectiveTo &&
    artifact.effectiveTo < artifact.effectiveFrom
  )
    throw new Error('The effective end date must follow the start date.');
  if (artifact.kind === 'monitor') {
    const rule = artifact.monitor;
    if (!rule?.metricId || !Number.isFinite(rule.threshold))
      throw new Error('Choose a metric and enter a valid threshold.');
    if (rule.minSupport < 1 || rule.persistence < 1 || rule.budget < 0)
      throw new Error(
        'Minimum support and persistence must be positive; budget cannot be negative.'
      );
    if (rule.critical && artifact.status === 'Snoozed')
      throw new Error('Critical checks cannot be snoozed. Edit the approved rule instead.');
  }
  if (artifact.kind === 'schedule' && !artifact.schedule?.recipients.length)
    throw new Error('Select at least one recipient for this delivery.');
  if (artifact.sql.length > 100_000) throw new Error('SQL is limited to 100,000 characters.');
}

export class LocalWorkspaceRepository implements WorkspaceRepository {
  private seed?: Promise<WorkspaceState>;
  private current?: WorkspaceState;
  private async initial(signal?: AbortSignal) {
    this.seed ??= fetch('/fixtures/workspace.json', { signal })
      .then(async (response) => {
        if (!response.ok)
          throw new Error('Workspace data could not be loaded. Reload to try again.');
        const state: unknown = await response.json();
        if (!isState(state))
          throw new Error('The workspace fixture does not match the application data contract.');
        return state;
      })
      .catch((error) => {
        this.seed = undefined;
        throw error;
      });
    return this.seed;
  }
  async load(signal?: AbortSignal): Promise<WorkspaceState> {
    const initial = await this.initial(signal);
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new Error('Saved workspace data is invalid. Export or reset local data in Settings.');
      }
      if (!isState(parsed))
        throw new Error(
          'Saved workspace data uses an incompatible schema. Reset local data in Settings.'
        );
      this.current = parsed;
    } else this.current = structuredClone(initial);
    return structuredClone(this.current);
  }
  private write(state: WorkspaceState) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      throw new Error(
        'Changes could not be saved to browser storage. Free storage space and try again.'
      );
    }
    this.current = state;
  }
  private event(
    state: WorkspaceState,
    workspaceId: string,
    action: string,
    resource: string,
    resourceId: string,
    detail: string
  ) {
    const event: AuditEvent = {
      id: crypto.randomUUID(),
      workspaceId,
      actorId: 'sagar',
      action,
      resource,
      resourceId,
      createdAt: new Date().toISOString(),
      detail
    };
    state.audit.unshift(event);
  }
  async save({ artifact, expectedVersion, reason }: SaveInput) {
    validateArtifact(artifact);
    const state = await this.load();
    const existing = state.artifacts.find(
      (entry) => entry.id === artifact.id && entry.workspaceId === artifact.workspaceId
    );
    if (existing && existing.version !== expectedVersion) throw new ConflictError();
    const now = new Date().toISOString();
    const revisions = existing
      ? existing.revisions.filter((revision) => revision.version !== existing.version)
      : [];
    if (existing)
      revisions.push({
        version: existing.version,
        title: existing.title,
        body: existing.body,
        sql: existing.sql,
        status: existing.status,
        recordedAt: existing.updatedAt,
        effectiveFrom: existing.effectiveFrom,
        authorId: existing.ownerId,
        summary: reason ?? 'Updated',
        snapshot: Object.fromEntries(
          Object.entries(existing).filter(([key]) => !['revisions', 'comments'].includes(key))
        ) as Omit<Artifact, 'revisions' | 'comments'>
      });
    const saved: Artifact = structuredClone({
      ...artifact,
      title: artifact.title.trim(),
      version: (existing?.version ?? 0) + 1,
      updatedAt: now,
      revisions
    });
    const materialChange =
      existing &&
      ['model', 'metric', 'definition', 'document', 'source'].includes(saved.kind) &&
      (existing.sql !== saved.sql ||
        existing.body !== saved.body ||
        existing.unit !== saved.unit ||
        existing.grain !== saved.grain ||
        (existing.status !== saved.status && saved.status === 'Archived'));
    if (materialChange)
      state.artifacts = state.artifacts.map((entry) =>
        entry.dependencies.includes(saved.id) &&
        ['Approved', 'Published', 'Active'].includes(entry.status)
          ? { ...entry, status: 'Needs review' }
          : entry
      );
    if (
      saved.kind === 'report' &&
      saved.blocks.filter((block) => !['text', 'heading'].includes(block.type)).length >
        (state.settings[saved.workspaceId]?.chartLimit ?? 12)
    )
      throw new Error(
        'This report exceeds the workspace chart limit. Adjust the limit in Settings or remove a block.'
      );
    state.artifacts = existing
      ? state.artifacts.map((entry) => (entry.id === saved.id ? saved : entry))
      : [...state.artifacts, saved];
    this.event(
      state,
      saved.workspaceId,
      reason ?? (existing ? 'Updated' : 'Created'),
      saved.title,
      saved.id,
      `${saved.kind} · version ${saved.version}`
    );
    this.write(state);
    return structuredClone(saved);
  }
  async remove(id: string, expectedVersion: number) {
    const state = await this.load();
    const artifact = state.artifacts.find((entry) => entry.id === id);
    if (!artifact) throw new Error('This item no longer exists.');
    await this.save({
      artifact: { ...artifact, status: 'Archived' },
      expectedVersion,
      reason: 'Archived'
    });
  }
  async saveCollection(collection: Collection) {
    if (!collection.title.trim() || collection.title.length > 80)
      throw new Error('Enter a collection name of 1–80 characters.');
    const state = await this.load();
    if (
      state.collections.some(
        (x) =>
          x.workspaceId === collection.workspaceId &&
          x.title.toLowerCase() === collection.title.trim().toLowerCase() &&
          x.id !== collection.id
      )
    )
      throw new Error('A collection with this name already exists.');
    state.collections = [
      ...state.collections.filter((x) => x.id !== collection.id),
      structuredClone(collection)
    ];
    this.event(
      state,
      collection.workspaceId,
      'Collection saved',
      collection.title,
      collection.id,
      collection.description
    );
    this.write(state);
  }
  async saveMember(member: Member) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(member.email))
      throw new Error('Enter a valid email address.');
    const state = await this.load();
    state.members = [
      ...state.members.filter((entry) => entry.id !== member.id),
      structuredClone(member)
    ];
    this.event(
      state,
      member.workspaceIds[0],
      'Membership updated',
      member.name,
      member.id,
      `${member.role} · ${member.status}`
    );
    this.write(state);
  }
  async saveSettings(workspaceId: string, settings: WorkspaceSettings) {
    if (
      settings.queryTimeout < 1 ||
      settings.queryTimeout > 120 ||
      settings.rowLimit < 1 ||
      settings.rowLimit > 10000 ||
      settings.chartLimit < 1 ||
      settings.chartLimit > 24 ||
      settings.monthlyBudget < 0 ||
      settings.maxConcurrent < 1 ||
      settings.maxConcurrent > 8 ||
      settings.retainDays < 7 ||
      settings.retainDays > 3650
    )
      throw new Error(
        'Query timeout must be 1–120 seconds, row limit 1–10,000, chart limit 1–24, and budget non-negative.'
      );
    const state = await this.load();
    state.settings[workspaceId] = structuredClone(settings);
    this.event(
      state,
      workspaceId,
      'Settings updated',
      'Workspace settings',
      workspaceId,
      'Configuration saved locally'
    );
    this.write(state);
  }
  async recordRun(run: Run) {
    const state = await this.load();
    state.runs.unshift(structuredClone(run));
    this.event(
      state,
      run.workspaceId,
      'Executed',
      'Query / check run',
      run.artifactId,
      `${run.status} · ${run.rows} rows · ${run.duration} ms`
    );
    this.write(state);
  }
  async markRead(id: string) {
    const state = await this.load();
    state.notifications = state.notifications.map((entry) =>
      entry.id === id ? { ...entry, read: true } : entry
    );
    this.write(state);
  }
  async reset() {
    localStorage.removeItem(storageKey);
    this.current = undefined;
    return this.load();
  }
}

export class HttpWorkspaceRepository implements WorkspaceRepository {
  constructor(private baseUrl: string) {}
  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
      credentials: 'include',
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers }
    });
    if (response.status === 409) throw new ConflictError();
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(body.message ?? `Request failed (${response.status}).`);
    }
    return response.status === 204 ? (undefined as T) : response.json();
  }
  load(signal?: AbortSignal) {
    return this.request<WorkspaceState>('/workspace-state', { signal });
  }
  save(input: SaveInput) {
    return this.request<Artifact>(
      `/workspaces/${input.artifact.workspaceId}/artifacts/${input.artifact.id}`,
      { method: 'PUT', body: JSON.stringify(input) }
    );
  }
  async remove(id: string, expectedVersion: number) {
    await this.request<void>(`/artifacts/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ expectedVersion })
    });
  }
  async saveCollection(collection: Collection) {
    await this.request<void>(`/workspaces/${collection.workspaceId}/collections/${collection.id}`, {
      method: 'PUT',
      body: JSON.stringify(collection)
    });
  }
  async saveMember(member: Member) {
    await this.request<void>(`/members/${member.id}`, {
      method: 'PUT',
      body: JSON.stringify(member)
    });
  }
  async saveSettings(workspaceId: string, settings: WorkspaceSettings) {
    await this.request<void>(`/workspaces/${workspaceId}/settings`, {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
  }
  async recordRun(run: Run) {
    await this.request<void>(`/runs/${run.id}`, { method: 'PUT', body: JSON.stringify(run) });
  }
  async markRead(id: string) {
    await this.request<void>(`/notifications/${id}/read`, { method: 'POST' });
  }
  async reset(): Promise<WorkspaceState> {
    throw new Error('Reset is only available for the local fixture adapter.');
  }
}
const baseUrl = import.meta.env.VITE_SEEKER_API_URL as string | undefined;
export const repository: WorkspaceRepository = baseUrl
  ? new HttpWorkspaceRepository(baseUrl)
  : new LocalWorkspaceRepository();
export const isLocalRepository = !baseUrl;
