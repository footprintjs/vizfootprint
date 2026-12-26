import { deepFreeze } from '../../../detach/deepFreeze.js';
import { judgeTypes } from '../options.js';
import type { CalculationKind } from './contract.js';

/**
 * Judge a record against the kind that a page brought for it: the types of its options, and then what the kind says itself
 * (`OptionsTaken.judge`). That is the page's own code, so what it throws is a sentence here, and so is an answer that comes later.
 *
 * It is handed a copy, frozen to the bottom. A record is judged many times, and one that a judge had changed, if only by sorting a
 * list in it, would be another record the next time.
 */
export function judgeBroughtRecord(kind: Pick<CalculationKind, 'builtin' | 'takes'>, decl: Record<string, unknown>, where: string, problems: string[]): void {
  judgeTypes(kind, decl, where, problems);
  const { builtin: name, takes } = kind;
  if (takes.judge === undefined) return;
  const cannot = (why: string): void => void problems.push(`${where} could not be judged by the "${name}" analysis: ${why}`);
  try {
    const answer: unknown = takes.judge(deepFreeze(structuredClone(decl)), where, problems);
    if (!(answer instanceof Promise)) return;
    answer.catch(() => undefined); // the sentence below is the answer, whatever comes later
    cannot('its judge answers later, with a promise, and a record is judged at once');
  } catch (error) {
    cannot(String(error));
  }
}
