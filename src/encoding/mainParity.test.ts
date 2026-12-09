/**
 * THE LINE THE CHOOSER MUST NOT CROSS: a host that hands no new fact gets what
 * it got before.
 *
 * "No new fact" means no `rows`, no `better` / `origin` / `group`, no `note`
 * role, and none of the four facts the chooser now reads differently: a column
 * with no value in any row, a column of one value, text whose values are nearly
 * all different, and a number declared a dimension. For such a host, every
 * proposal's chart kind, bindings, order, cost and reasons, and every
 * `notEnumerated` sentence, equal the main line's before that change — pinned
 * in `mainParity.fixture.ts`, computed once from an untouched build over tables
 * that reach every chart kind the chooser proposes.
 */
import { describe, expect, it } from 'vitest';
import { proposableKinds, proposeCharts } from './index.js';
import { MAIN_ANSWERS, PARITY_TABLES } from './mainParity.fixture.js';

describe('a host that hands no new fact gets what it got before', () => {
  it.each(PARITY_TABLES.map((table, i) => [table.name, i] as const))('%s', (_name, i) => {
    const table = PARITY_TABLES[i]!;
    const got = proposeCharts({ columns: table.columns, ...(table.absence === undefined ? {} : { absence: table.absence }) });
    expect({ proposals: got.proposals.map(({ chartKind, channels, reasons, cost }) => ({ chartKind, channels, reasons, cost })), notEnumerated: got.notEnumerated }).toEqual(MAIN_ANSWERS[i]);
  });

  it('the tables reach every chart kind the chooser proposes', () => {
    const reached = new Set(MAIN_ANSWERS.flatMap((answer) => answer.proposals.map((p) => p.chartKind)));
    expect([...reached].sort()).toEqual(proposableKinds().map((kind) => kind.chartKind).sort());
  });
});
