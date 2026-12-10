/**
 * A PERSON'S YES OR NO, ASKED ON SCREEN. What `onScreen` hands a host's `ask`
 * (`OnScreenAsking`), what it takes back (`OnScreenAnswer`), the one reader of
 * that answer, and the wait for it.
 *
 * The answer is read once, as plain data: a yes is an own `approval`, read by
 * the port's own reader (`readLandOptions`), so a yes the port could not read
 * is no yes; a no is an own `decline`, handed to the port's `decline` as it is
 * (the port reads it). Both, neither, a getter, or anything else is no answer.
 * The answer is the person's: a yes or a no that is not `by: 'user'` is no
 * answer either, so nothing is landed or recorded in another actor's name.
 *
 * The wait always settles: it is raced against its signal (the host's stop,
 * or the pointer taken over) and against its time limit. The library draws no
 * dialog: the host asks the person in its own way.
 */
import { readLandOptions, type VizDeclineOptions, type VizLandOptions, type VizShowing } from 'vizfootprint/agent';
import type { DispatchAction } from 'vizfootprint/session';
import type { NoAnswer } from './words.js';

/** Who approved, as the port's `land` takes it: `{ by, approver? }`. */
export type OnScreenApproval = NonNullable<VizLandOptions['approval']>;

/** What a host's `ask` is handed: what will land, the words the pointer says while it waits, and the ask's stop. */
export interface OnScreenAsking {
  /** The bare tool name of the call. */
  readonly tool: string;
  /** The one act that lands, deeply frozen, as the port prepared it; or, for a tool that is not one dispatch, `shows`. */
  readonly act?: DispatchAction;
  readonly shows?: readonly VizShowing[];
  /** The words the pointer says at the place (or would, for an act with no place) while it waits. */
  readonly words: string;
  /** Aborts when no answer is wanted any more: the host's stop, the pointer taken over, the time limit, a dispose. */
  readonly signal: AbortSignal;
}

/** A person's answer: a yes, with who approved, or a no, with who declined and why. */
export type OnScreenAnswer = { readonly approval: OnScreenApproval } | { readonly decline: VizDeclineOptions };

/** How an asked call ended beyond the pointer's own ends: declined, or with no yes or no. */
export type AskStatus = 'declined' | 'not-answered';

/** An answer as it was read: a yes the port can take, a no to hand to the port, or none and why. */
export type ReadAnswer =
  | { readonly kind: 'yes'; readonly approval: OnScreenApproval }
  | { readonly kind: 'no'; readonly decline: VizDeclineOptions }
  | { readonly kind: 'none'; readonly why: NoAnswer | 'stopped' };

/** The longest delay a host timer holds; a longer wait is no wait at all, so it is waited without a timer. */
export const LONGEST_TIMER = 2 ** 31 - 1;

const UNREADABLE: ReadAnswer = { kind: 'none', why: 'unreadable' };
const NOT_THE_PERSON: ReadAnswer = { kind: 'none', why: 'not-the-person' };

/** A no as plain data: a frozen copy of its own enumerable data properties, so what is checked is what the port reads; `undefined` when one is a getter. */
function plainCopy(value: object): Readonly<Record<string, unknown>> | undefined {
  const copy: Record<string, unknown> = {};
  for (const key of Reflect.ownKeys(value)) {
    const own = Object.getOwnPropertyDescriptor(value, key)!;
    if (own.enumerable !== true || typeof key !== 'string') continue;
    if (!('value' in own)) return undefined;
    copy[key] = own.value;
  }
  return Object.freeze(copy);
}

/** Read an answer once, as plain data: only own data properties are looked at, and no getter runs. */
export function readAnswer(raw: unknown): ReadAnswer {
  if (raw === null || typeof raw !== 'object') return UNREADABLE;
  let yes: PropertyDescriptor | undefined;
  let no: PropertyDescriptor | undefined;
  try {
    yes = Object.getOwnPropertyDescriptor(raw, 'approval');
    no = Object.getOwnPropertyDescriptor(raw, 'decline');
  } catch {
    return UNREADABLE;
  }
  // one of the two shapes: a yes and a no at once is neither
  if ((yes === undefined) === (no === undefined)) return UNREADABLE;
  const given = (yes ?? no)!;
  if (!('value' in given)) return UNREADABLE;
  if (no !== undefined) {
    let decline: Readonly<Record<string, unknown>> | undefined;
    try {
      decline = given.value !== null && typeof given.value === 'object' ? plainCopy(given.value as object) : undefined;
    } catch {
      return UNREADABLE;
    }
    if (decline === undefined) return UNREADABLE;
    return decline['by'] === 'user' ? { kind: 'no', decline: decline as unknown as VizDeclineOptions } : NOT_THE_PERSON;
  }
  // the port's own reader: a yes it could not take is no yes
  const stated = readLandOptions({ approval: given.value });
  if (!stated.ok || stated.approval === undefined) return UNREADABLE;
  return stated.approval.by === 'user' ? { kind: 'yes', approval: stated.approval } : NOT_THE_PERSON;
}

/**
 * Ask, once, and wait for the answer. It settles with the answer read, or with none: when `stop` aborts
 * (`stopped`), when `within` ms pass (`time`; NaN or less than 0 is no wait, past 2^31 − 1 ms is waited with no
 * timer, `Infinity` waits for it), when `ask` throws or rejects (`threw`), or when the answer is neither shape
 * (`unreadable`). An ask that ends with no answer aborts `stop`, so the host's question is told to close.
 */
export function askFor(ask: (asking: OnScreenAsking) => Promise<OnScreenAnswer>, asking: Omit<OnScreenAsking, 'signal'>, stop: AbortController, within: number): Promise<ReadAnswer> {
  return new Promise<ReadAnswer>((resolve) => {
    const { signal } = stop;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const done = (read: ReadAnswer): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onStop);
      if (read.kind === 'none') stop.abort();
      resolve(read);
    };
    const onStop = (): void => done({ kind: 'none', why: 'stopped' });
    if (signal.aborted) return onStop();
    signal.addEventListener('abort', onStop, { once: true });
    if (!(within > LONGEST_TIMER)) timer = setTimeout(() => done({ kind: 'none', why: 'time' }), within > 0 ? within : 0);
    try {
      Promise.resolve(ask(Object.freeze({ ...asking, signal }))).then(
        // an answer that comes after the ask ended is not read
        (raw) => (settled ? undefined : done(readAnswer(raw))),
        () => done({ kind: 'none', why: 'threw' }),
      );
    } catch {
      done({ kind: 'none', why: 'threw' });
    }
  });
}
