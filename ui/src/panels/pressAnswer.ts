/**
 * WHAT A PRESS ON A CITED PHRASE WAS ANSWERED — kept by the text, so a press
 * that could not move says why, in words.
 *
 * A host's door answers a press: `view.seek(id)` and `view.applySaved(id)`
 * resolve to `{ ok: true, … }` or `{ ok: false, sentence }` (the adapter's one
 * shape for a door's answer). A text hands the press to the host and reads that
 * answer back: a refusal's sentence is shown beside the words, as the session
 * said it, until the next press. A door that answers nothing (a host whose
 * handler returns nothing) is told nothing, as before. A door that throws, or
 * whose answer rejects, is said as {@link PRESS_FAILED} — no more is known: the
 * text claims nothing about what moved, nor about why — and the error itself is
 * REPORTED to the host the platform's way (`reportError`, the same path an
 * uncaught error takes; `console.error` where the host has none), so a failing
 * door is never swallowed. A press never fails silently.
 *
 * Only the latest press is heard: an earlier press answered late never
 * replaces what the latest one said.
 */
import { useRef, useState } from 'react';

/** The sentence a door's answer refuses with, or `undefined` when it moved (or said nothing). */
export function refusalOf(answer: unknown): string | undefined {
  if (typeof answer !== 'object' || answer === null) return undefined;
  const { ok, sentence } = answer as { readonly ok?: unknown; readonly sentence?: unknown };
  return ok === false && typeof sentence === 'string' ? sentence : undefined;
}

/** What a press whose door threw, or rejected, says — no more than is known. */
export const PRESS_FAILED = 'the press failed';

/** Hand a door's error to the host the platform's way: `reportError` (as an uncaught error would be), else `console.error`. */
function report(error: unknown): void {
  const host = (globalThis as { reportError?: unknown }).reportError;
  if (typeof host === 'function') (host as (e: unknown) => void)(error);
  else console.error(error);
}

const isThenable = (v: unknown): v is PromiseLike<unknown> => typeof (v as { then?: unknown } | null)?.then === 'function';

/** A press handler a text hands its phrases: told the id, answering whatever the host's door answers. */
export type PressDoor = (id: string) => unknown;

export interface PressAnswer {
  /** The latest press's refusal, or `null`. */
  readonly said: string | null;
  /** The door, wrapped so its answer is heard; `undefined` stays `undefined` (that press is not offered). */
  readonly hear: (door: PressDoor | undefined) => PressDoor | undefined;
}

export function usePressAnswer(): PressAnswer {
  const [said, setSaid] = useState<string | null>(null);
  const latest = useRef(0);
  const hear = (door: PressDoor | undefined): PressDoor | undefined =>
    door === undefined
      ? undefined
      : (id) => {
          const press = ++latest.current;
          const tell = (sentence: string | undefined): void => {
            if (press === latest.current) setSaid(sentence ?? null);
          };
          let answer: unknown;
          try {
            answer = door(id);
          } catch (error) {
            report(error);
            tell(PRESS_FAILED);
            return undefined;
          }
          if (isThenable(answer)) {
            tell(undefined);
            answer.then(
              (a) => tell(refusalOf(a)),
              (error: unknown) => {
                report(error);
                tell(PRESS_FAILED);
              },
            );
          } else tell(refusalOf(answer));
          return answer;
        };
  return { said, hear };
}
