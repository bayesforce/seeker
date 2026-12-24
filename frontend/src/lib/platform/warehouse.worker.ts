/// <reference lib="webworker" />
import initialize, { type Database } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import type { WarehouseFixture, WarehouseTable } from './contracts';

const databases = new Map<string, Promise<{ db: Database; snapshotAt: string }>>();
const identifier = (value: string) => `"${value.replaceAll('"', '""')}"`;
async function database(workspaceId: string, references: WarehouseTable[]) {
  const fixtureResponse = await fetch(
    `/fixtures/warehouse-${encodeURIComponent(workspaceId)}.json`
  );
  if (!fixtureResponse.ok) throw new Error('The workspace warehouse is unavailable.');
  const fixture = (await fixtureResponse.json()) as WarehouseFixture;
  if (fixture.workspaceId !== workspaceId) throw new Error('Warehouse workspace mismatch.');
  fixture.tables = [
    ...fixture.tables,
    ...references.filter((table) => table.schema === 'reference')
  ];
  const SQL = await initialize({ locateFile: () => wasmUrl });
  const db = new SQL.Database();
  const schemas = [...new Set(fixture.tables.map((table) => table.schema))];
  for (const schema of schemas) db.run(`ATTACH DATABASE ':memory:' AS ${identifier(schema)}`);
  db.run('BEGIN');
  for (const table of fixture.tables) {
    const name = `${identifier(table.schema)}.${identifier(table.name)}`;
    db.run(
      `CREATE TABLE ${name} (${table.columns.map(([column, type]) => `${identifier(column)} ${['INTEGER', 'REAL', 'TEXT'].includes(type) ? type : 'TEXT'}`).join(', ')})`
    );
    const insert = db.prepare(
      `INSERT INTO ${name} VALUES (${table.columns.map(() => '?').join(',')})`
    );
    try {
      for (const row of table.rows) insert.run(row);
    } finally {
      insert.free();
    }
  }
  db.run('COMMIT');
  db.run('PRAGMA query_only = ON');
  return { db, snapshotAt: fixture.snapshotAt };
}
self.onmessage = async (
  event: MessageEvent<{
    id: string;
    workspaceId: string;
    sql: string;
    parameters?: Record<string, string | number>;
    rowLimit: number;
    references: WarehouseTable[];
  }>
) => {
  const { id, workspaceId, sql, parameters, rowLimit, references = [] } = event.data;
  const start = performance.now();
  try {
    if (!sql.trim()) throw new Error('Enter a SQL query.');
    if (sql.length > 100_000) throw new Error('Queries are limited to 100,000 characters.');
    if (!/^[a-z0-9-]+$/.test(workspaceId)) throw new Error('Invalid workspace.');
    const cacheKey = workspaceId + JSON.stringify(references);
    for (const [key, cached] of databases)
      if (key.startsWith(workspaceId) && key !== cacheKey) {
        (await cached).db.close();
        databases.delete(key);
      }
    if (!databases.has(cacheKey))
      databases.set(
        cacheKey,
        database(workspaceId, references).catch((error) => {
          databases.delete(cacheKey);
          throw error;
        })
      );
    const { db, snapshotAt } = await databases.get(cacheKey)!;
    db.run('PRAGMA query_only = ON');
    const statement = db.prepare(sql);
    try {
      if (parameters)
        statement.bind(
          Object.fromEntries(
            Object.entries(parameters).map(([name, value]) => [
              name.startsWith(':') ? name : `:${name}`,
              value
            ])
          )
        );
      const columns = statement.getColumnNames();
      if (!columns.length)
        throw new Error('Only read-only queries that return records are allowed.');
      const values = [];
      const limit = Math.min(10000, Math.max(1, rowLimit));
      while (values.length < limit + 1 && statement.step()) values.push(statement.get());
      self.postMessage({
        id,
        result: {
          columns,
          values: values.slice(0, limit),
          truncated: values.length > limit,
          durationMs: Math.round(performance.now() - start),
          snapshotAt,
          sourceSql: statement.getSQL()
        }
      });
    } finally {
      statement.free();
    }
  } catch (cause) {
    self.postMessage({ id, error: cause instanceof Error ? cause.message : 'Query failed.' });
  }
};
