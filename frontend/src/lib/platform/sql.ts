// Operate on SQL tokens so formatting and parameter discovery leave literals intact.
export function sqlTokens(sql: string) {
  return (
    sql.match(
      /'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[(?:[^\]])*\]|--[^\n]*|\/\*[\s\S]*?\*\/|\s+|[A-Za-z_][\w$]*|./g
    ) ?? []
  );
}
export function parameters(sql: string) {
  const cleaned = sqlTokens(sql)
    .map((token) => (/^(?:['"`\[]|--|\/\*)/.test(token) ? ' ' : token))
    .join('');
  return [...new Set([...cleaned.matchAll(/(?<!:):([a-zA-Z_]\w*)/g)].map((match) => match[1]))];
}
export function formatSql(sql: string) {
  const keywords = new Set(
    'select from where and or group by order having limit offset join left right inner outer on as case when then else end sum count avg min max desc asc distinct union all with'.split(
      ' '
    )
  );
  let output = '',
    previous = '';
  for (const token of sqlTokens(sql)) {
    if (/^\s+$/.test(token)) {
      if (!output.endsWith(' ') && !output.endsWith('\n')) output += ' ';
      continue;
    }
    const lower = token.toLowerCase();
    if (
      ['select', 'from', 'where', 'having', 'limit', 'join', 'union'].includes(lower) ||
      ['group', 'order'].includes(lower)
    )
      output = output.trimEnd() + (output ? '\n' : '');
    if (lower === 'and' || lower === 'or') output = output.trimEnd() + '\n  ';
    output += keywords.has(lower) ? token.toUpperCase() : token;
    if (token === ',' && previous !== ')') output += ' ';
    previous = token;
  }
  return output.trim();
}

export function pointSql(
  sql: string,
  column: string,
  value: unknown,
  monthFromDate = false
): string {
  const identifier = `"${column.replaceAll('"', '""')}"`;
  const expression = monthFromDate ? `substr(${identifier}, 1, 7)` : identifier;
  const condition =
    value === null || value === undefined
      ? `${expression} IS NULL`
      : `${expression} = ${typeof value === 'number' && Number.isFinite(value) ? value : `'${String(value).replaceAll("'", "''")}'`}`;
  return `SELECT * FROM (\n${sql.trim().replace(/;+\s*$/, '')}\n) AS chart_records\nWHERE ${condition}`;
}
