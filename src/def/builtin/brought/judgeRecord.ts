import { frozenCopy } from '../../../detach/index.js';
import { judgeTypes } from '../options.js';
import { ask } from './ask.js';
import type { CalculationKind } from './contract.js';

/**
 * Judge a record against the kind that a page brought for it: the types of its options, and then what the kind says itself
 * (`OptionsTaken.judge`). It is handed a frozen copy, as every question of such a kind is (`./readOnly.ts`), and a list of its own
 * to write in: the problems that others found are not its to take back.
 */
export function judgeBroughtRecord({ builtin, takes }: Pick<CalculationKind, 'builtin' | 'takes'>, decl: Record<string, unknown>, where: string, problems: string[]): void {
  judgeTypes({ builtin, takes }, decl, where, problems);
  if (takes.judge === undefined) return;
  const found: string[] = [];
  try {
    ask(builtin, 'judge', () => takes.judge!(frozenCopy(decl), where, found));
  } catch (error) {
    found.push(`${where} could not be judged: ${(error as Error).message}`);
  }
  for (const problem of [...found]) problems.push(problem);
}
