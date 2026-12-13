import type { MeasureQuery } from './types.js';

// Queries return JSON numbers. Keep integral sums exact until the last division.
// A null aggregate alongside known input is refused by the measurement reader.
const safe = 'BETWEEN -9007199254740991 AND 9007199254740991';

export function aggregateSql(field: string, statistic: MeasureQuery['statistic']): string {
  const type = `UPPER(TYPEOF(${field}))`;
  const numeric = `(${type} IN ('INTEGER','REAL','DOUBLE','FLOAT','TINYINT','SMALLINT','BIGINT','HUGEINT',
    'UTINYINT','USMALLINT','UINTEGER','UBIGINT','UHUGEINT') OR ${type} LIKE 'DECIMAL(%')`;
  const known = `COUNT(${field})`;
  const valid = `COUNT(CASE WHEN ${numeric} AND ${field} ${safe} THEN 1 END) = ${known}`;
  if (statistic !== 'mean' && statistic !== 'sum') {
    // A 'value' is additionally checked for at most one total row, including nulls.
    const op = statistic === 'max' ? 'MAX' : 'MIN';
    return `CASE WHEN ${valid} THEN CAST(${op}(${field}) AS DOUBLE) END`;
  }

  // The inner cast is reached only inside the safe range. SQLite may otherwise
  // coerce text to 0, while DuckDB can error on an infinite value.
  const integer = `CASE WHEN ${field} ${safe} THEN
    CASE WHEN CAST(${field} AS BIGINT) = ${field} THEN CAST(${field} AS BIGINT) END END`;
  const asDouble = `CAST(${field} AS DOUBLE)`;
  const total = `SUM(${asDouble})`;
  const exact = `SUM(${integer})`;
  // A small mixed-sign residual can be entirely due to addition roundoff.
  // A pair of opposite numbers and the all-integral path have exact zeros.
  const stable = `(MIN(${field}) >= 0 OR MAX(${field}) <= 0 OR
    (${known} = 2 AND MIN(${asDouble}) = -MAX(${asDouble})) OR
    ABS(${total}) > ${Number.EPSILON} * ${known} * SUM(ABS(${asDouble})))`;
  const sum = `CASE WHEN COUNT(${integer}) = ${known}
    THEN CASE WHEN ${exact} ${safe} THEN CAST(${exact} AS DOUBLE) END
    WHEN ${total} ${safe} AND ${stable} THEN ${total} END`;
  const value = statistic === 'mean'
    ? `CASE WHEN (${sum}) = 0 THEN 0.0 ELSE NULLIF((${sum}) / ${known}, 0) END`
    : sum;
  return `CASE WHEN ${valid} AND ${known} > 0 THEN ${value} END`;
}
