/**
 * The one example on the home page: two airlines, five airports, one month.
 *
 * These are the counts the airlines reported to the US Department of Transportation, as
 * printed in A. Barnett, "How numbers can trick you", Technology Review 97(7), 1994. Every
 * percentage on the page is worked out here from the counts, so no number is typed twice.
 */
export type Airline = 'Alaska' | 'America West';
export type Airport = 'Los Angeles' | 'Phoenix' | 'San Diego' | 'San Francisco' | 'Seattle';

export interface FlightCount {
  readonly airline: Airline;
  readonly airport: Airport;
  readonly onTime: number;
  readonly delayed: number;
}

export const AIRLINES: readonly Airline[] = ['Alaska', 'America West'];
export const AIRPORTS: readonly Airport[] = ['Los Angeles', 'Phoenix', 'San Diego', 'San Francisco', 'Seattle'];

const counts: Readonly<Record<Airline, readonly (readonly [number, number])[]>> = {
  Alaska: [[497, 62], [221, 12], [212, 20], [503, 102], [1841, 305]],
  'America West': [[694, 117], [4840, 415], [383, 65], [320, 129], [201, 61]],
};

export const FLIGHTS: readonly FlightCount[] = AIRLINES.flatMap((airline) =>
  AIRPORTS.map((airport, i) => {
    const [onTime, delayed] = counts[airline][i]!;
    return { airline, airport, onTime, delayed };
  }),
);

export interface Share {
  readonly flights: number;
  readonly delayed: number;
  /** Delayed flights as a share of all flights, 0 to 1. */
  readonly rate: number;
}

/** Adds up the rows that pass, and works out the share that ran late. */
export function share(keep: (row: FlightCount) => boolean): Share {
  let flights = 0;
  let delayed = 0;
  for (const row of FLIGHTS) {
    if (!keep(row)) continue;
    flights += row.onTime + row.delayed;
    delayed += row.delayed;
  }
  return { flights, delayed, rate: flights ? delayed / flights : 0 };
}

export const overall = (airline: Airline) => share((row) => row.airline === airline);
export const at = (airline: Airline, airport: Airport) =>
  share((row) => row.airline === airline && row.airport === airport);
export const without = (airline: Airline, airport: Airport) =>
  share((row) => row.airline === airline && row.airport !== airport);

/** 0.1089 reads as "10.9%". */
export const percent = (rate: number, digits = 1) => `${(rate * 100).toFixed(digits)}%`;
export const count = (n: number) => n.toLocaleString('en-US');

/** The share of one airline's flights that used one airport. */
export const weight = (airline: Airline, airport: Airport) =>
  at(airline, airport).flights / overall(airline).flights;

export const SOURCE = {
  short: 'One month of flights at five airports. Counts from Barnett, 1994.',
  full: 'Counts the two airlines reported to the US Department of Transportation for one month, as printed in A. Barnett, “How numbers can trick you”, Technology Review 97(7), 1994.',
} as const;
