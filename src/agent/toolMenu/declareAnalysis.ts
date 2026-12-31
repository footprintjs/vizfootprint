import { BUILTIN_ANALYSES, type BuiltinAnalysisName } from '../../def/builtin/names.js';
import type { VizTool } from '../port.js';
import { OPTIONAL_INTENT } from './schemas.js';

/** A record is easiest to write from one like it. These are the ones an agent asks for that no other tool shows. */
const EXAMPLES: readonly (readonly [BuiltinAnalysisName, string])[] = [
  ['formula', '{ builtin: "formula", name: "ratio", expression: "a / b * 100" }'],
  ['keyedColumn', '{ builtin: "keyedColumn", table, name, values: [[key, value], …], receipt? } for a column of values you computed, joined on the table\'s key'],
  ['derive', '{ builtin: "derive", name, column, receipt? }'],
  ['rollup', '{ builtin: "rollup", table, from, by?, measures: [{ as, expr }] } ' +
    'to land on each row of table a count, sum … of the rows of from that a declared relation ties to it; by, the pointing column of from, when several do'],
];

const RUN =
  'Run a DECLARED analysis by id over the current selection (a columns analysis runs over the full ' +
  'table so its output can materialize). A kind:test analysis lands one row in the online-FDR ledger; ' +
  'a degenerate fit returns an honest flag and spends no wealth. Call whats_here for analysis ids and ' +
  'their readiness. ';
const DECLARE = 'Pass def to declare the analysis as data first (a builtin record): it lands with your call identity like any other act';
const JOINED = ', and a keyedColumn answers how your values met the rows (analysis.result.output.join)';
const NAMES =
  '. Your def takes only names ' +
  'nobody else holds or reads like: an id, a column or a table that an analysis declared by the dashboard, the host or a person ' +
  'holds or will write is refused (gap guard-failed) — choose a new name; a name an agent\'s analysis holds you may take. Names are 1–128 characters ' +
  'that a reader can see, with single spaces only between words; a def carries no id but its analysisId, and is at most ' +
  '65,536 bytes as JSON. ';
const AS_DECLARED =
  'An analysis no agent declared runs as declared, or not at all: name no table, the default table ' +
  'or the table its record fixes; any other table, or rows you hand it, is refused.';

function listed(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')}, or ${items.at(-1)!}`;
}

function defOf(brought: readonly BuiltinAnalysisName[]) {
  const every = brought.length === BUILTIN_ANALYSES.length;
  const examples = listed(EXAMPLES.flatMap(([name, example]) => brought.includes(name) ? [example] : []));
  return {
    type: 'object',
    description: 'Optional: declare the analysis under analysisId, then run it — a builtin record { builtin, … }' +
      `${every ? '' : `, where builtin is ${listed(brought)}`}${examples === '' ? '' : ` (for example ${examples})`}` +
      '. A malformed record lands nothing.',
  };
}

/**
 * `declare_analysis`, saying only what this page can run: an agent is offered a record of its own for the calculations that
 * the page brought along (`../../def/builtin/calculations.ts`), by name when they are not all of them, and none where there are none.
 */
export function declareAnalysisTool(brought: readonly BuiltinAnalysisName[]): VizTool {
  const offers = brought.length > 0;
  return {
    name: 'declare_analysis',
    description: RUN + (offers ? DECLARE + (brought.includes('keyedColumn') ? JOINED : '') + NAMES : '') + AS_DECLARED,
    inputSchema: {
      type: 'object',
      properties: {
        analysisId: { type: 'string', description: offers ? 'A declared analysis id, or the id to declare def under.' : 'A declared analysis id.' },
        ...(offers ? { def: defOf(brought) } : {}),
        table: { type: 'string', description: 'Optional: the table the analysis reads. Default: the session\'s default table.' },
        ...OPTIONAL_INTENT,
      },
      required: ['analysisId'],
      additionalProperties: false,
    },
  };
}
