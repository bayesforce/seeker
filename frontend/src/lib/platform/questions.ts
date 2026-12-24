import type { BlockType } from './contracts';
export interface AnswerPlan {
  sql: string;
  chart: BlockType;
  x: string;
  values: string[];
  currency: boolean;
  citations: string[];
  method: string;
  caveat: string;
}
export interface QuestionRequest {
  question: string;
  workspaceId: string;
  previousSql?: string;
  signal?: AbortSignal;
}
interface Template {
  id: string;
  title: string;
  pattern: string;
  sql: string;
  chart: BlockType;
  x: string;
  currency: boolean;
  citations: string[];
}
let templates: Promise<Template[]>;
export async function planQuestion(request: QuestionRequest): Promise<AnswerPlan> {
  const api = import.meta.env.VITE_SEEKER_API_URL as string | undefined;
  if (api) {
    const response = await fetch(
      `${api.replace(/\/$/, '')}/workspaces/${request.workspaceId}/questions/plan`,
      {
        method: 'POST',
        credentials: 'include',
        signal: request.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request)
      }
    );
    if (!response.ok)
      throw new Error('The question service could not plan this query. Try again or open SQL.');
    return response.json();
  }
  templates ??= fetch('/fixtures/question-templates.json').then((r) => r.json());
  const all = await templates;
  const followup =
    request.previousSql &&
    /(?:only|instead|last \d+|retail|mobile|online|break.*down|by channel)/i.test(request.question);
  const template = followup
    ? all.find((t) => t.sql.includes('sales_orders'))
    : all.find((t) => new RegExp(t.pattern, 'i').test(request.question));
  if (!template)
    throw new Error(
      'No local query template matches this question. Select a saved question, write SQL, or connect the question service.'
    );
  let sql = followup ? request.previousSql! : template.sql;
  if (
    followup &&
    /retail|mobile|online|channel/i.test(request.question) &&
    !sql.includes('public.sales_orders')
  )
    throw new Error(
      'This result has no sales-channel dimension. Choose a revenue question or specify a compatible field.'
    );
  const conditions: string[] = [];
  if (sql.includes('public.sales_orders')) {
    const channel = /retail/i.test(request.question)
      ? 'Retail'
      : /mobile/i.test(request.question)
        ? 'Mobile app'
        : /online/i.test(request.question)
          ? 'Online store'
          : '';
    if (channel) conditions.push(`channel = '${channel}'`);
    if (/last (?:3|three) months/i.test(request.question))
      conditions.push("order_date >= '2026-10-01'");
    if (/last (?:6|six) months/i.test(request.question))
      conditions.push("order_date >= '2026-07-01'");
    if (conditions.length)
      sql = sql.replace(
        /FROM public\.sales_orders\b/i,
        `FROM (SELECT * FROM public.sales_orders WHERE ${conditions.join(' AND ')}) AS sales_orders`
      );
  }
  return {
    sql,
    chart: template.chart,
    x: template.x,
    values: [],
    currency: template.currency,
    citations: template.citations.map((id) =>
      request.workspaceId === 'northstar' ? 'ns-' + id : id
    ),
    method: 'Local query template · ' + template.title,
    caveat:
      'Snapshot data through Dec 23, 2026. December is incomplete; compare like-for-like periods. Template matching does not infer causality.'
  };
}
