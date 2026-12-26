import type { OptionsTaken } from './spec.js';

/**
 * What a kind says itself about a record, past the types of its options (`OptionsTaken.judge`). Never throws, so a judge that a page
 * wrote cannot end the validation of a whole definition. It is handed a frozen copy: a record is judged many times, and one that a
 * judge had changed would be another record the next time.
 */
export function judgedByKind({ builtin: name, takes: { judge } }: { readonly builtin: string; readonly takes: OptionsTaken }, decl: Record<string, unknown>, where: string, problems: string[]): void {
  if (judge === undefined) return;
  const cannot = (why: string): void => void problems.push(`${where} could not be judged by the "${name}" analysis: ${why}`);
  try {
    const answer: unknown = judge(frozenCopy(decl), where, problems);
    if (!(answer instanceof Promise)) return;
    answer.catch(() => undefined); // the sentence below is the answer, whatever comes later
    cannot('its judge answers later, with a promise, and a record is judged at once');
  } catch (error) {
    // only a kind that the page brought can throw here: the record is then not one to act on, whatever is wrong
    cannot(String(error));
  }
}

/** The same record to read, its prototype and its getters included: nothing is read to make it. */
const frozenCopy = (decl: Record<string, unknown>): Record<string, unknown> =>
  Object.freeze(Object.create(Object.getPrototypeOf(decl) as object | null, Object.getOwnPropertyDescriptors(decl)) as Record<string, unknown>);
