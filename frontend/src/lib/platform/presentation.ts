import type { Artifact, Kind } from './contracts';
import type { IconName } from '@bayesforce/ui';
export const icons: Record<Kind, IconName> = {
  report: 'GridTable',
  question: 'Chat',
  monitor: 'AnalyticsUp',
  investigation: 'Compass',
  document: 'File',
  definition: 'BookOpen',
  memory: 'Brain',
  playbook: 'LayoutList',
  event: 'Calendar',
  model: 'Structure',
  metric: 'Function',
  segment: 'Filter',
  source: 'Database',
  schedule: 'Clock'
};
export function href(artifact: Artifact) {
  const root =
    artifact.kind === 'report'
      ? '/reports'
      : artifact.kind === 'question'
        ? '/questions'
        : artifact.kind === 'investigation'
          ? '/investigations'
          : artifact.kind === 'monitor'
            ? '/monitors'
            : ['source', 'model', 'metric', 'segment'].includes(artifact.kind)
              ? '/data'
              : artifact.kind === 'schedule'
                ? '/reports?view=schedules'
                : '/knowledge';
  return `${root}${root.includes('?') ? '&' : '?'}id=${encodeURIComponent(artifact.id)}`;
}
export const date = (value: string, time = false) =>
  value
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        ...(time ? { hour: 'numeric', minute: '2-digit' } : {})
      }).format(new Date(value))
    : 'Not set';
export const money = (value: number, compact = false) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 2 })
  }).format(value);
export const number = (value: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
export function download(value: string, filename: string, mime = 'text/plain') {
  const url = URL.createObjectURL(new Blob([value], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
export function csv(columns: string[], rows: unknown[][], filename: string) {
  const cell = (value: unknown) => {
    const raw = String(value ?? '');
    const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  download(
    [columns, ...rows].map((row) => row.map(cell).join(',')).join('\r\n'),
    filename,
    'text/csv;charset=utf-8'
  );
}
