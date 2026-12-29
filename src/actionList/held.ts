/**
 * A YES IS FOR WHAT WAS SHOWN. The page holds a call, shows it to a person, and hands that held call to the list with their
 * yes. The session then lands it only while it stands where it stood when the call was held. A held call is known by the
 * object itself, and in a list that copies what an assistant sends by its name in that copy. The name is new for each one, and
 * a page has no reason to let an assistant read it. One that has read it gets no further with it than with the call itself:
 * the name counts only beside the words that were written down with it, and only in the run that the call was held for. It
 * counts once.
 */
import type { VizPrepare, VizPrepared, VizToolCallContext, VizToolResult } from '../agent/index.js';
import type { AgentCallIdentity, Approval } from '../log/index.js';
import type { InteractionSession } from '../session/index.js';
import { identityOf } from './callName.js';
import { namesIn, plainText, saysOnly } from './names.js';
import { CHANGED_SINCE, DECLINED, GONE, HANDED_IN, OTHER_CALL } from './refusals.js';
import type { Actor } from './types.js';

export interface Held {
  readonly tool: string;
  /** Lands it. Where Viz refused it when it was held, that refusal is the answer. */
  readonly land: (options?: { readonly approval: Approval }) => VizToolResult | Promise<VizToolResult>;
  /** Records a no in the session, where there is something to record. */
  readonly decline: (who: Approval) => void;
  /** The name that its commits land under. */
  readonly identity: AgentCallIdentity;
  /** What of it a list may write down. */
  readonly names: Record<string, string>;
  /** The dashboard stands elsewhere by now, or what the call runs or brings over is another one. */
  readonly isStale: () => boolean;
  /** Viz lands it once, and gives the first answer again after that, also where it was a no. */
  isHandedIn: boolean;
  /** All of it was done. */
  isDone: boolean;
  /** Somebody has said no to it. It stays so, also where the session could record nothing: for a call that lands no commit, or by somebody unknown. */
  isDeclined: boolean;
}

interface Parts {
  readonly session: InteractionSession;
  readonly port: VizPrepare;
  /** The name of a tool as Viz knows it, without what the page put before it. */
  readonly bare: (tool: string) => string;
}

/** A held call as it is written down: these words, and nothing else. */
interface Named {
  readonly shown: VizPrepared;
  readonly words: Readonly<Record<string, string>>;
}

/** Not `randomUUID`: a browser gives that one only to pages on `https`. */
const newHeldName = (): string => `held-${[...crypto.getRandomValues(new Uint32Array(4))].map((part) => part.toString(36)).join('-')}`;

/** So many held calls are known by name at one time. Of an older one the object itself still counts. */
const MOST_NAMED = 1000;

export class HeldCalls {
  readonly #held = new WeakMap<object, Held>();
  readonly #named = new Map<string, Named>();
  readonly #parts: Parts;

  constructor(parts: Parts) {
    this.#parts = parts;
  }

  /** Reads a call and lands nothing. What comes back can be written down as the names in it, so a list can ask a person about it. */
  hold(tool: string, input: unknown, context?: Partial<VizToolCallContext>): Promise<VizPrepared> {
    const { session, port, bare } = this.#parts;
    const identity = identityOf(session, context?.toolCallId, context?.runId);
    const names = namesIn(bare(tool), input);
    return port.prepare(tool, input, { ...context, ...identity }).then((prepared) => {
      const words = { held: newHeldName(), tool, ...names };
      const shown = Object.freeze({ ...prepared, toJSON: () => ({ ...words }) });
      this.#name({ shown, words });
      this.#held.set(shown, { tool, land: (options) => (prepared.status === 'ready' ? prepared.land(options) : prepared.result), decline: (who) => void (prepared.status === 'ready' && prepared.decline?.(who)), identity, names, isStale: () => prepared.status === 'ready' && prepared.stale?.() === true, isHandedIn: false, isDone: false, isDeclined: false });
      return shown;
    });
  }

  #name(named: Named): void {
    this.#named.set(named.words['held']!, named);
    if (this.#named.size > MOST_NAMED) this.#named.delete(this.#named.keys().next().value!);
  }

  /** The call that `hold` gave out, if this is one, or a copy of one. Something that only looks like one is none. */
  shown(input: unknown): VizPrepared | undefined {
    if (typeof input !== 'object' || input === null) return undefined;
    if (this.#held.has(input)) return input as VizPrepared;
    const named = this.#named.get(plainText(input, 'held') ?? '');
    return named && saysOnly(input, named.words) ? named.shown : undefined;
  }

  /** It says that it is a held call, and none like it is here (any more). It must not pass for an input. */
  #isGone(input: unknown): boolean {
    return typeof input === 'object' && input !== null && plainText(input, 'held') !== undefined && !this.shown(input);
  }

  /** Why this held call cannot be landed by this one, whatever a person says to it. So nobody has to be asked about it. */
  whyNot(tool: string, input: unknown, { call, run }: Actor): VizToolResult | undefined {
    const held = this.of(tool, input);
    if (!held) return this.#isGone(input) ? GONE : undefined;
    if (held.isDeclined) return DECLINED;
    if (held.isHandedIn) return HANDED_IN;
    if ((call && call !== held.identity.toolCallId) || (run || undefined) !== held.identity.runId) return OTHER_CALL;
    return held.isStale() ? CHANGED_SINCE : undefined;
  }

  /** What is known of this input, if it is a call of this tool that is held here. */
  of(tool: string, input: unknown): Held | undefined {
    const shown = this.shown(input);
    const held = shown && this.#held.get(shown);
    return held?.tool === tool ? held : undefined;
  }

  isDone(tool: string, input: unknown): boolean {
    return this.of(tool, input)?.isDone === true;
  }

  /** A no ends it, whoever said it. */
  decline(tool: string, input: unknown, who: Approval | undefined): void {
    const held = this.of(tool, input);
    if (!held) return;
    held.isDeclined = true;
    if (who) held.decline(who);
  }
}
