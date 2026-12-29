/** ONE CALL OF AN ASSISTANT, from its beginning to its end. The session judges it exactly as it does without a list. */
import type { VizPrepare, VizToolResult, VizToolsPort } from '../agent/index.js';
import type { InteractionSession } from '../session/index.js';
import { approvalOf } from './actors.js';
import { identityOf } from './callName.js';
import type { OpenCalls } from './calls.js';
import type { Held, HeldCalls } from './held.js';
import type { News } from './news.js';
import { brokeOff, type OnFault } from './brokeOff.js';
import { AT_WORK, FOR_AN_ASSISTANT, NOBODY_KNOWN, NOTHING_HELD } from './refusals.js';
import { toldOf } from './told.js';
import type { OwnStep } from './types.js';

interface Parts {
  readonly session: InteractionSession;
  readonly port: VizToolsPort & VizPrepare;
  readonly calls: OpenCalls;
  readonly held: HeldCalls;
  readonly news: News;
  readonly onFault: OnFault;
}

/** Why this yes does not count, before the session is asked. */
function missingIn({ approved }: OwnStep, shown: Held | undefined): VizToolResult | undefined {
  if (!approved) return undefined;
  if (!shown) return NOTHING_HELD;
  return approvalOf(approved) ? undefined : NOBODY_KNOWN;
}

function land(shown: Held, { approved }: OwnStep): ReturnType<Held['land']> {
  shown.isHandedIn = true;
  const approval = approved && approvalOf(approved);
  return shown.land(approval && { approval });
}

/** A yes for what lands no commit is all that Viz turns away before it lands anything: without the yes, the call still counts. */
function landed(shown: Held, answer: VizToolResult): void {
  const { refused, failed } = toldOf(answer);
  shown.isHandedIn = refused !== 'NOTHING_TO_APPROVE';
  shown.isDone = refused === undefined && failed === undefined;
}

export function createAsk({ session, port, calls, held, news, onFault }: Parts) {
  return async function ask(tool: string, input: unknown, step: OwnStep): Promise<VizToolResult> {
    const { by } = step;
    if (by.kind !== 'agent') return FOR_AN_ASSISTANT;
    const shown = held.of(tool, input);
    const missing = held.whyNot(tool, input, by) ?? missingIn(step, shown);
    if (missing) return missing;
    const identity = shown?.identity ?? identityOf(session, by.call, by.run);
    if (!calls.begin(identity, step)) return AT_WORK;
    news.handOver();
    const from = session.cursor();
    try {
      const answering = shown ? land(shown, step) : port.call(tool, input, identity); // `call` and nothing before it: one wait more could change which of two acts comes first
      news.moved(step, from); // nothing else can run between the line above and this one
      const answer = await answering;
      if (shown) landed(shown, answer);
      return answer;
    } catch (cause) {
      throw brokeOff(cause, onFault);
    } finally {
      news.handOver(); // while the call is open, so that its commits are known as its own
      calls.end(identity);
    }
  };
}
