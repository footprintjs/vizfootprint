/** THE DOOR of this folder: the tools of a dashboard, for an assistant that must not learn the values of some columns. */
import { heldCopy } from '../../agent/heldCopy.js';
import type { VizPrepare, VizPrepared, VizToolResult, VizToolsPort } from '../../agent/index.js';
import type { InteractionSession } from '../../session/index.js';
import { asksForHidden } from './asked.js';
import { cover } from './cover.js';
import { HiddenNames } from './names.js';
import { runsWhatOthersMade } from './runs.js';

const no = (detail: string): VizToolResult => Object.freeze({ ok: false, reason: 'HIDDEN_COLUMN', detail });

export const HIDDEN_COLUMN = no('This call names a column that the page keeps from assistants. Nothing was done. Go on without it, or ask the person.');
export const MAY_READ_HIDDEN = no('This runs again what no assistant made, and that may read a column that the page keeps from assistants. Nothing was done. Declare a calculation of your own, on the columns that you can read.');

type Port = VizToolsPort & VizPrepare;

/** The same tools. A call that names a hidden column is refused, and in every answer the values of these columns are covered. */
export function hiding(port: Port, session: InteractionSession, names: readonly string[] = []): Port {
  const hidden = new HiddenNames(names);
  if (names.length === 0) return port;
  const shown = (answer: VizToolResult): VizToolResult => cover(answer, hidden) as VizToolResult;

  /** What was read is what goes on, so nothing can look otherwise a second time. */
  const read = (args: unknown): { readonly sent: unknown; readonly refusal?: VizToolResult } => {
    const sent = heldCopy(args);
    if (asksForHidden(sent, hidden)) return { sent, refusal: HIDDEN_COLUMN };
    return runsWhatOthersMade(session, sent) ? { sent, refusal: MAY_READ_HIDDEN } : { sent };
  };
  const prepared = (call: VizPrepared): VizPrepared =>
    Object.freeze(call.status === 'refused' ? { ...call, result: shown(call.result) } : { ...call, land: (...options: Parameters<typeof call.land>) => call.land(...options).then(shown) });

  const { pathEventPaging, selectionHistory } = port;
  /** Each door by its name: one that the port gains later is not handed out here before somebody has looked at what it tells. */
  return Object.freeze({
    tools: () => port.tools(),
    async call(name, args, context) {
      const { sent, refusal } = read(args);
      return refusal ?? shown(await port.call(name, sent, context));
    },
    async prepare(name, args, context) {
      const { sent, refusal } = read(args);
      return refusal ? Object.freeze({ status: 'refused', result: refusal }) : prepared(await port.prepare(name, sent, context));
    },
    ...(pathEventPaging && { pathEventPaging }),
    ...(selectionHistory && { selectionHistory: Object.freeze({ ...selectionHistory, read: (...asked: Parameters<typeof selectionHistory.read>) => JSON.stringify(cover(JSON.parse(selectionHistory.read(...asked)), hidden), null, 1) }) }),
  } satisfies Port);
}
