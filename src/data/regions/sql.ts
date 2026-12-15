import { quoteIdent } from '../predicate.js';
import { invalid, textId } from '../profile/validate.js';
import type { SqlConnection } from '../sqlConnection.js';
import { checked, checkScope, MAX_REGION_GROUPS, snapshot } from './check.js';
import type { RegionAdapter, RegionQuery } from './types.js';

function identifier(name: string): string {
  textId(name, 'relation or column');
  if (/[\u0000\ud800-\udfff]/u.test(name)) invalid('Invalid SQL name');
  return quoteIdent(name);
}

/** Text keys with binary equality on a host-authorized DuckDB or SQLite view. Only counts leave SQL. */
export function sqlRegionAdapter(connection: SqlConnection, scope: RegionQuery, table: string): RegionAdapter {
  const query = snapshot(scope);
  const id = 'r.' + identifier(query.key),
    field = 'r.' + identifier(query.field);
  // Collapse tile repetitions by key, refusing disagreement even when just one copy is NULL.
  // The transport must return the reported group count, even for an empty relation.
  // SQL TRIM defaults to spaces alone. Match the text-key contract, including tabs.
  const space =
    '\u0009\u000a\u000b\u000c\u000d \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
  const keyText = `CAST(${id} AS VARCHAR)`;
  // Derived tables avoid hiding a legitimate source called "stats" or "grouped".
  const sql = `SELECT area AS "region", n AS "value", problem AS "conflict", COUNT(n) OVER () AS "size"
  FROM (SELECT 1) AS fixture LEFT JOIN (
    SELECT area, COUNT(*) AS n, MAX(bad) AS problem FROM (
    SELECT MIN(${field}) AS area,
      CASE WHEN ${id} IS NULL OR typeof(${id}) NOT IN ('text', 'VARCHAR')
        OR LENGTH(${keyText}) > 4096 OR TRIM(${keyText}, '${space}') = ''
        OR MIN(${field}) <> MAX(${field})
        OR (COUNT(${field}) > 0 AND COUNT(${field}) <> COUNT(*))
        THEN 1 ELSE 0 END AS bad
    FROM ${identifier(table)} AS r GROUP BY ${id}
    ) AS per_key GROUP BY area
  ) AS grouped ON 1=1 LIMIT ${MAX_REGION_GROUPS + 2}`;
  return {
    async count(request, signal) {
      checkScope(request, query);
      signal?.throwIfAborted();
      const rows = await connection.query(sql);
      signal?.throwIfAborted();
      if (
        rows.length === 1 &&
        rows[0]!.size === 0 &&
        rows[0]!.value === null &&
        rows[0]!.region === null &&
        rows[0]!.conflict === null
      ) {
        return { query, complete: true, total: 0, unlocated: 0, data: [] };
      }
      if (!rows.length || rows.some((row) => row.size !== rows.length)) invalid('Incomplete SQL region result');
      const data = [];
      let total = 0,
        unlocated = 0;
      for (const { region, value, conflict } of rows) {
        if (conflict !== 0 || typeof value !== 'number' || value < 1)
          invalid('Invalid or conflicting record keys');
        total += value;
        if (region === null) {
          if (unlocated) invalid('Duplicate unlocated count');
          unlocated = value;
        } else {
          textId(region, 'region');
          data.push({ region, value });
        }
      }
      return checked({ query, complete: true, total, unlocated, data }, query);
    },
  };
}
