import type { QueryExecResult } from 'sql.js';

export type Role = 'Admin' | 'Analyst' | 'Reviewer' | 'Viewer';
export type Kind =
  | 'report'
  | 'question'
  | 'monitor'
  | 'investigation'
  | 'document'
  | 'definition'
  | 'memory'
  | 'playbook'
  | 'event'
  | 'model'
  | 'metric'
  | 'segment'
  | 'source'
  | 'schedule';
export type Status =
  | 'Published'
  | 'Draft'
  | 'In review'
  | 'Approved'
  | 'Open'
  | 'Acknowledged'
  | 'Resolved'
  | 'Dismissed'
  | 'Active'
  | 'Paused'
  | 'Snoozed'
  | 'Failing'
  | 'Archived'
  | 'Local draft'
  | 'Needs review';
export interface Member {
  id: string;
  name: string;
  email: string;
  initials: string;
  color: string;
  role: Role;
  workspaceIds: string[];
  group: string;
  status: 'Active' | 'Invited' | 'Deactivated';
  workspaceRoles?: Record<string, Role>;
}
export interface Workspace {
  id: string;
  name: string;
  initials: string;
  type: 'Internal' | 'Client';
  role: Role;
  timezone: string;
  currency: string;
  fiscalStart: string;
}
export interface Collection {
  id: string;
  workspaceId: string;
  title: string;
  color: string;
  description: string;
}
export interface Comment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  revision: number;
}
export interface Revision {
  version: number;
  title: string;
  body: string;
  sql: string;
  status: Status;
  recordedAt: string;
  effectiveFrom: string;
  authorId: string;
  summary: string;
  snapshot?: Omit<Artifact, 'revisions' | 'comments'>;
}
export interface MonitorRule {
  metricId: string;
  operator: 'below' | 'above' | 'changes by';
  threshold: number;
  unit: string;
  cadence: 'Hourly' | 'Daily' | 'Weekly';
  time: string;
  timezone: string;
  minSupport: number;
  persistence: number;
  critical: boolean;
  severity: 'High' | 'Medium' | 'Low';
  recovery: number;
  suppressUntil?: string;
  suppressReason?: string;
  budget: number;
  recipients: string[];
  channel: 'In-app' | 'Email' | 'Slack' | 'Webhook';
}
export interface Run {
  id: string;
  artifactId: string;
  workspaceId: string;
  createdAt: string;
  status: 'Passed' | 'Triggered' | 'Failed' | 'Cancelled' | 'Pending backend';
  rows: number;
  duration: number;
  note: string;
  sql?: string;
  value?: number;
}
export interface Finding {
  severity: 'High' | 'Medium' | 'Low';
  monitorId: string;
  baseline: number;
  current: number;
  unit: string;
  change: string;
  hypothesis: string;
  checks: { title: string; status: 'Passed' | 'Unknown' | 'Failed'; detail: string }[];
  handoff: string;
  nextReview: string;
}
export type BlockType =
  | 'line'
  | 'bar'
  | 'horizontal'
  | 'waterfall'
  | 'funnel'
  | 'cohort'
  | 'number'
  | 'table'
  | 'text'
  | 'heading'
  | 'record';
export interface ReportBlock {
  id: string;
  title: string;
  type: BlockType;
  metricId: string;
  sql: string;
  width: 'full' | 'half' | 'third';
  body: string;
  x: string;
  values: string[];
  currency: boolean;
  note: string;
}
export interface Schedule {
  cadence: 'Daily' | 'Weekly' | 'Monthly';
  time: string;
  timezone: string;
  recipients: string[];
  channel: 'Email' | 'Slack' | 'Webhook';
  filters: string;
  identity: string;
  nextRun: string;
}
export interface Artifact {
  id: string;
  workspaceId: string;
  kind: Kind;
  title: string;
  description: string;
  status: Status;
  ownerId: string;
  collectionId: string;
  updatedAt: string;
  createdAt: string;
  version: number;
  favorite: boolean;
  tags: string[];
  body: string;
  sql: string;
  unit: string;
  grain: string;
  sourceId: string;
  effectiveFrom: string;
  effectiveTo: string;
  scope: 'Workspace' | 'Team' | 'Personal';
  dependencies: string[];
  blocks: ReportBlock[];
  comments: Comment[];
  revisions: Revision[];
  monitor?: MonitorRule;
  finding?: Finding;
  schedule?: Schedule;
  properties: Record<string, string | number | boolean | string[]>;
}
export interface AuditEvent {
  id: string;
  workspaceId: string;
  actorId: string;
  action: string;
  resource: string;
  resourceId: string;
  createdAt: string;
  detail: string;
}
export interface Notification {
  id: string;
  workspaceId: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string;
  read: boolean;
}
export interface WorkspaceSettings {
  queryTimeout: number;
  rowLimit: number;
  monthlyBudget: number;
  maxConcurrent: number;
  chartLimit: number;
  retainDays: number;
  region: string;
  context: string;
  weekStart: string;
  oidcIssuer: string;
  oidcClient: string;
  webhookUrl: string;
  emailFrom: string;
  policies?: string;
  groups?: string;
  apiPolicy?: string;
  knowledgeConnector?: string;
  timezone?: string;
  fiscalStart?: string;
}
export interface WorkspaceState {
  schemaVersion: 3;
  snapshotAt: string;
  workspaces: Workspace[];
  members: Member[];
  collections: Collection[];
  artifacts: Artifact[];
  runs: Run[];
  audit: AuditEvent[];
  notifications: Notification[];
  settings: Record<string, WorkspaceSettings>;
}
export interface WarehouseTable {
  schema: string;
  name: string;
  description: string;
  grain: string;
  owner: string;
  columns: [string, string][];
  rows: (string | number | null)[][];
}
export interface WarehouseFixture {
  workspaceId: string;
  snapshotAt: string;
  tables: WarehouseTable[];
}
export interface QueryRequest {
  sql: string;
  workspaceId: string;
  parameters?: Record<string, string | number>;
  signal?: AbortSignal;
  timeoutMs?: number;
}
export interface QueryResult extends QueryExecResult {
  durationMs: number;
  truncated: boolean;
  sourceSql: string;
  snapshotAt: string;
}
export interface SaveInput {
  artifact: Artifact;
  expectedVersion?: number;
  reason?: string;
}
export interface WorkspaceRepository {
  load(signal?: AbortSignal): Promise<WorkspaceState>;
  save(input: SaveInput): Promise<Artifact>;
  remove(id: string, expectedVersion: number): Promise<void>;
  saveMember(member: Member): Promise<void>;
  saveCollection(collection: Collection): Promise<void>;
  saveSettings(workspaceId: string, settings: WorkspaceSettings): Promise<void>;
  recordRun(run: Run): Promise<void>;
  markRead(id: string): Promise<void>;
  reset(): Promise<WorkspaceState>;
}
export class ConflictError extends Error {
  constructor() {
    super('This item has changed in another session. Reload the latest version before saving.');
    this.name = 'ConflictError';
  }
}
export const reportSql = `SELECT substr(order_date, 1, 7) AS month,\n ROUND(SUM(CASE WHEN channel = 'Online store' THEN total ELSE 0 END), 2) AS "Online store",\n ROUND(SUM(CASE WHEN channel = 'Mobile app' THEN total ELSE 0 END), 2) AS "Mobile app",\n ROUND(SUM(CASE WHEN channel = 'Retail' THEN total ELSE 0 END), 2) AS "Retail"\nFROM public.sales_orders\nWHERE status = 'Completed'\nGROUP BY month ORDER BY month`;
export const kinds: Record<Kind, string> = {
  report: 'Report',
  question: 'Question',
  monitor: 'Monitor',
  investigation: 'Investigation',
  document: 'Document',
  definition: 'Definition',
  memory: 'Memory',
  playbook: 'Playbook',
  event: 'Business event',
  model: 'Model',
  metric: 'Metric',
  segment: 'Segment',
  source: 'Data source',
  schedule: 'Delivery schedule'
};
export const statuses: Status[] = [
  'Published',
  'Draft',
  'In review',
  'Approved',
  'Open',
  'Acknowledged',
  'Resolved',
  'Dismissed',
  'Active',
  'Paused',
  'Snoozed',
  'Failing',
  'Archived',
  'Local draft',
  'Needs review'
];
