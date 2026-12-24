import type { App } from './app.svelte';
import type { Artifact, Run } from './contracts';
import { runQuery } from './queries';

export async function checkMonitor(app: App, monitor: Artifact, signal?: AbortSignal) {
  if (!app.canEdit && !app.canReview) throw new Error('Your role does not allow running checks.');
  const rule = monitor.monitor;
  if (!rule) throw new Error('The monitor has no condition.');
  const metric = app.find(rule.metricId);
  if (!metric?.sql) throw new Error('The linked metric has no executable SQL definition.');
  const started = performance.now();
  const run: Run = {
    id: crypto.randomUUID(),
    artifactId: monitor.id,
    workspaceId: app.workspaceId,
    createdAt: new Date().toISOString(),
    status: 'Failed',
    rows: 0,
    duration: 0,
    note: '',
    sql: String(monitor.properties.evaluationSql || metric.sql)
  };
  try {
    const result = await runQuery({
      sql: run.sql!,
      workspaceId: app.workspaceId,
      signal,
      timeoutMs: (app.state?.settings[app.workspaceId].queryTimeout ?? 15) * 1000
    });
    const value = result.values[0]?.find((value) => typeof value === 'number');
    if (typeof value !== 'number') throw new Error('The metric did not return a numeric value.');
    const supportSql = String(monitor.properties.supportSql ?? '');
    if (!supportSql) throw new Error('A support-count query is required to evaluate this monitor.');
    const support = await runQuery({ sql: supportSql, workspaceId: app.workspaceId, signal });
    run.rows = Number(support.values[0]?.[0] ?? 0);
    run.value = value;
    if (run.rows < rule.minSupport) {
      run.note = `Insufficient support: ${run.rows} eligible records; ${rule.minSupport} required.`;
    } else if (rule.operator === 'changes by' && typeof monitor.properties.baseline !== 'number') {
      run.note =
        'A comparable baseline is required to evaluate relative change. The current value was recorded.';
    } else {
      const comparison =
        rule.operator === 'changes by'
          ? Math.abs((value / Number(monitor.properties.baseline) - 1) * 100)
          : value;
      const triggered =
        rule.operator === 'below' ? comparison < rule.threshold : comparison > rule.threshold;
      run.status = triggered ? 'Triggered' : 'Passed';
      run.note = `${metric.title}: ${value.toLocaleString()} ${metric.unit}. Condition ${rule.operator} ${rule.threshold}${rule.operator === 'changes by' ? '%' : ''}. Support ${run.rows}.`;
      if (triggered)
        run.note += ` Requires ${rule.persistence} consecutive checks before escalation.`;
    }
  } catch (cause) {
    run.status = signal?.aborted ? 'Cancelled' : 'Failed';
    run.note = cause instanceof Error ? cause.message : 'Check could not run.';
  }
  run.duration = Math.round(performance.now() - started);
  await app.recordRun(run);
  return run;
}

export function parseCsv(text: string): {
  columns: string[];
  values: (string | number | null)[][];
} {
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (!quoted && field.length) throw new Error('Unexpected quote in CSV field.');
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(field);
      field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  row.push(field);
  if (row.some(Boolean)) rows.push(row);
  const columns = rows.shift()?.map((name) => name.trim()) ?? [];
  if (!columns.length || columns.some((name) => !name) || new Set(columns).size !== columns.length)
    throw new Error('CSV requires unique, non-empty column names.');
  if (columns.length > 100 || rows.length > 10000)
    throw new Error('Local references support up to 100 columns and 10,000 rows.');
  if (rows.some((row) => row.length !== columns.length))
    throw new Error('Every CSV row must match the header column count.');
  return {
    columns,
    values: rows.map((row) =>
      row.map((value) =>
        value === '' ? null : /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value
      )
    )
  };
}
