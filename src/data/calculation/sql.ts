import { quoteIdent } from '../predicate.js';
import { declaration, invalid, record, textId } from '../profile/validate.js';
import type { SqlConnection } from '../sqlConnection.js';
import type { MeasureAdapter, MeasureQuery, MeasureReading } from './types.js';
import { sameMeasureQuery, validateMeasureQuery, validateReading } from './validate.js';
import { aggregateSql } from './sqlAggregate.js';

function identifier(name: string): string {
  textId(name, 'SQL identifier');
  if (/[\u0000\ud800-\udfff]/u.test(name)) invalid('SQL identifiers must round-trip as UTF-8');
  return quoteIdent(name);
}

function statement(query: MeasureQuery, table: string): string {
  // Qualification also prevents SQLite treating a missing quoted column as a string.
  const field = `m.${identifier(query.field)}`;
  return `SELECT COUNT(*) AS "rows", COUNT(${field}) AS "known",
    ${aggregateSql(field, query.statistic)} AS "value" FROM ${identifier(table)} AS m`;
}

/**
 * The host supplies an authorized, immutable numeric DuckDB or SQLite relation
 * already restricted to this selection and window. One aggregate row crosses the
 * connection. The host owns connection lifetime and any in-flight cancellation.
 */
export function sqlMeasureAdapter(connection: SqlConnection, scope: MeasureQuery, table: string): MeasureAdapter {
  const query = validateMeasureQuery(scope);
  const sql = statement(query, table);
  return {
    async calculate(request, signal) {
      if (!sameMeasureQuery(query, validateMeasureQuery(request))) invalid('SQL measure is bound to a different snapshot or scope');
      signal?.throwIfAborted();
      const result = await connection.query(sql);
      signal?.throwIfAborted();
      if (!Array.isArray(result) || result.length !== 1) invalid('Expected exactly one SQL aggregate row');
      const row = record(declaration(result)[0], ['rows', 'known', 'value'], 'SQL aggregate');
      return validateReading({ query, ...row } as MeasureReading, query);
    },
  };
}
