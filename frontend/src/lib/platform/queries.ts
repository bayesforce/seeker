import { repository } from './repository';
import type { QueryRequest, QueryResult, WarehouseFixture, WarehouseTable } from './contracts';

type Job = {
  id: string;
  request: QueryRequest;
  rowLimit: number;
  resolve: (value: QueryResult) => void;
  reject: (reason: Error) => void;
  clean: () => void;
  running: boolean;
  references: WarehouseTable[];
};
type Slot = { worker: Worker | null; job: Job | null; timer?: ReturnType<typeof setTimeout> };
const slots: Slot[] = [
  { worker: null, job: null },
  { worker: null, job: null }
];
const queue: Job[] = [];
const catalogs = new Map<string, Promise<WarehouseFixture>>();
const api = import.meta.env.VITE_SEEKER_API_URL as string | undefined;
function finish(slot: Slot, result?: QueryResult, error?: Error) {
  const job = slot.job;
  clearTimeout(slot.timer);
  slot.job = null;
  if (job) {
    job.clean();
    if (error) job.reject(error);
    else if (result) job.resolve(result);
  }
  pump();
}
function pump() {
  for (const slot of slots) {
    if (slot.job) continue;
    const job = queue.shift();
    if (!job) return;
    if (job.request.signal?.aborted) {
      job.clean();
      job.reject(new DOMException('Query cancelled.', 'AbortError'));
      continue;
    }
    slot.worker ??= new Worker(new URL('./warehouse.worker.ts', import.meta.url), {
      type: 'module'
    });
    slot.job = job;
    job.running = true;
    slot.worker.onmessage = (
      event: MessageEvent<{ id: string; result?: QueryResult; error?: string }>
    ) => {
      if (event.data.id === slot.job?.id)
        finish(slot, event.data.result, event.data.error ? new Error(event.data.error) : undefined);
    };
    slot.worker.onerror = () => {
      slot.worker?.terminate();
      slot.worker = null;
      finish(slot, undefined, new Error('The query worker could not start. Retry the query.'));
    };
    slot.timer = setTimeout(() => {
      slot.worker?.terminate();
      slot.worker = null;
      finish(
        slot,
        undefined,
        new Error(
          'The query exceeded its runtime limit. Reduce the query or change the approved execution budget.'
        )
      );
    }, job.request.timeoutMs ?? 15_000);
    slot.worker.postMessage({
      id: job.id,
      workspaceId: job.request.workspaceId,
      sql: job.request.sql,
      parameters: job.request.parameters,
      rowLimit: job.rowLimit,
      references: job.references
    });
  }
}
export async function runQuery(request: QueryRequest, rowLimit = 1000): Promise<QueryResult> {
  if (api) {
    const response = await fetch(
      `${api.replace(/\/$/, '')}/workspaces/${request.workspaceId}/queries/run`,
      {
        method: 'POST',
        credentials: 'include',
        signal: request.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sql: request.sql,
          parameters: request.parameters,
          rowLimit,
          timeoutMs: request.timeoutMs
        })
      }
    );
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(body.message ?? `Query failed (${response.status}).`);
    }
    return response.json();
  }
  const state = await repository.load();
  const references: WarehouseTable[] = state.artifacts
    .filter(
      (item) =>
        item.workspaceId === request.workspaceId &&
        item.kind === 'source' &&
        ['Active', 'Approved'].includes(item.status) &&
        typeof item.properties.referenceTable === 'string'
    )
    .map((item) => JSON.parse(String(item.properties.referenceTable)) as WarehouseTable);
  return new Promise((resolve, reject) => {
    const job: Job = {
      id: crypto.randomUUID(),
      request,
      rowLimit,
      resolve,
      reject,
      clean: () => {},
      running: false,
      references
    };
    const abort = () => {
      const slot = slots.find((entry) => entry.job?.id === job.id);
      if (slot) {
        slot.worker?.terminate();
        slot.worker = null;
        finish(slot, undefined, new DOMException('Query cancelled.', 'AbortError'));
      } else {
        const index = queue.indexOf(job);
        if (index >= 0) queue.splice(index, 1);
        job.clean();
        reject(new DOMException('Query cancelled.', 'AbortError'));
      }
    };
    job.clean = () => request.signal?.removeEventListener('abort', abort);
    request.signal?.addEventListener('abort', abort, { once: true });
    queue.push(job);
    pump();
  });
}
export function warehouseCatalog(workspaceId: string): Promise<WarehouseFixture> {
  if (!catalogs.has(workspaceId))
    catalogs.set(
      workspaceId,
      fetch(
        api
          ? `${api.replace(/\/$/, '')}/workspaces/${workspaceId}/catalog`
          : `/fixtures/warehouse-${encodeURIComponent(workspaceId)}.json`,
        { credentials: api ? 'include' : 'same-origin' }
      )
        .then(async (response) => {
          if (!response.ok) throw new Error('The data catalog could not be loaded.');
          const fixture = (await response.json()) as WarehouseFixture;
          if (fixture.workspaceId !== workspaceId) throw new Error('Catalog workspace mismatch.');
          return fixture;
        })
        .catch((error) => {
          catalogs.delete(workspaceId);
          throw error;
        })
    );
  return catalogs.get(workspaceId)!;
}
export function clearCatalog(workspaceId: string) {
  catalogs.delete(workspaceId);
}
