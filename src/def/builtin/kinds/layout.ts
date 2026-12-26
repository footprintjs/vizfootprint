import { DEFAULT_GRAPH_COLUMNS, PLACE_COLUMNS, type LayoutAlgorithm } from '../../../analysis/layout/contract.js';
import { LAYOUT_OWN_OPTIONS, layoutOptionProblems } from '../../../analysis/layout/options.js';
import type { LayoutDecl } from '../analyses.js';
import type { KindFacts } from '../kind.js';
import { endsFor } from '../ties.js';

const placesOf = ({ xColumn = PLACE_COLUMNS.x, yColumn = PLACE_COLUMNS.y }: LayoutDecl): readonly string[] => [xColumn, yColumn];

/** A place for every node of a network, as two columns. */
export const layout: KindFacts<LayoutDecl> = {
  builtin: 'layout',
  lands: 'columns',
  takes: {
    required: { algo: 'algorithm' },
    optional: {
      table: 'string',
      edges: 'string',
      key: 'string',
      from: 'string',
      to: 'string',
      seed: 'count',
      iterations: 'whole',
      width: 'side',
      height: 'side',
      row: 'string',
      column: 'string',
      xColumn: 'string',
      yColumn: 'string',
      id: 'string',
    },
    judge: (decl, where, problems) => {
      // Only when it IS one: any other `algo` is already a sentence from the table above.
      const algo = decl['algo'] as LayoutAlgorithm;
      if (!Object.hasOwn(LAYOUT_OWN_OPTIONS, algo)) return;
      for (const [option, problem] of layoutOptionProblems(algo, LAYOUT_OWN_OPTIONS[algo], decl)) problems.push(`${where}.${option} ${problem}`);
    },
  },
  reads(record, { relations = [] }) {
    // `stress` starts from the places that an earlier act left
    const places = record.algo === 'stress' ? placesOf(record) : [];
    const cells = record.row === undefined || record.column === undefined ? [] : [record.row, record.column];
    const { ends } = endsFor(record, relations);
    return {
      own: [record.key ?? DEFAULT_GRAPH_COLUMNS.key, ...places, ...cells],
      beside: { table: record.edges ?? 'edges', columns: [record.from ?? ends?.source ?? DEFAULT_GRAPH_COLUMNS.from, record.to ?? ends?.target ?? DEFAULT_GRAPH_COLUMNS.to] },
    };
  },
  ownTable: 'nodes',
  // never `all`, also where it names both: the log of a session is judged by this, and it was always judged so
  names: ({ xColumn, yColumn }) => ({ columns: [xColumn, yColumn].filter((name) => name !== undefined), all: false }),
  columns: placesOf,
};
