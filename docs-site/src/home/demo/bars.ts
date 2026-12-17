/** From rows to bars. A chart draws the numbers it is given, so the page works out each height. */
import type { BarDatum } from 'vizfootprint/ui';
import { AIRLINES, AIRPORTS, FLIGHTS } from '../flights.ts';

export type Row = {
  readonly id: string;
  readonly airline: string;
  readonly airport: string;
  readonly flights: number;
  readonly delayed: number;
};

export const ROWS: readonly Row[] = FLIGHTS.map(({ airline, airport, onTime, delayed }) => ({
  id: `${airline} at ${airport}`,
  airline,
  airport,
  flights: onTime + delayed,
  delayed,
}));

const AIRPORT = 'airport';
export type SplitBy = 'airline' | typeof AIRPORT;
export type Keep = (row: Row) => boolean;

const sum = (rows: readonly Row[], of: 'flights' | 'delayed') => rows.reduce((total, row) => total + row[of], 0);
const ids = (rows: readonly Row[]) => rows.map(({ id }) => id);

/** Delayed flights out of every hundred, to one decimal: the height of a bar and the number on it. */
const share = (rows: readonly Row[]) => Math.round((1000 * sum(rows, 'delayed')) / sum(rows, 'flights')) / 10;

function bar(rows: readonly Row[], category: string, count: number, group?: string): BarDatum[] {
  return rows.length ? [{ category, count, rowIds: ids(rows), rowCount: rows.length, ...(group && { group }) }] : [];
}

/** Share of flights delayed: one bar per airline, or one per airport and airline. */
export function shareBars(by: SplitBy, keep: Keep): BarDatum[] {
  const kept = ROWS.filter(keep);
  if (by === 'airline') {
    return AIRLINES.flatMap((airline) => {
      const rows = kept.filter((row) => row.airline === airline);
      return bar(rows, airline, share(rows));
    });
  }
  return AIRPORTS.flatMap((airport) =>
    AIRLINES.flatMap((airline) => {
      const rows = kept.filter((row) => row.airport === airport && row.airline === airline);
      return bar(rows, airport, share(rows), airline);
    }),
  );
}

/** Number of flights: one bar per airport and airline. */
export function flightBars(keep: Keep): BarDatum[] {
  return ROWS.filter(keep).flatMap((row) => bar([row], row.airport, row.flights, row.airline));
}
