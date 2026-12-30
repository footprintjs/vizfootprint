/** WHAT IS REFUSED HERE, before the session is asked. Nothing has happened then, and each answer says what to do. */
import type { VizToolResult } from '../agent/index.js';

const no = (reason: string, detail: string): VizToolResult => Object.freeze({ ok: false, reason, detail });

export const FOR_AN_ASSISTANT = no('FOR_AN_ASSISTANT', 'This action is for an assistant, and its commits say so. What a person does goes straight to the session, as a click on a chart does.');
export const NOTHING_HELD = no('NOTHING_HELD', 'A yes is for a call that was shown. Hold the call, show it, and hand the held call in with the yes.');
export const GONE = no('GONE', 'This names a held call that is not here. Nothing was done. Ask for it again from the start.');
export const NOBODY_KNOWN = no('NOBODY_KNOWN', 'A yes names who gave it: a user or the system.');
export const HANDED_IN = no('HANDED_IN', 'This held call was handed in before, and it counts once. Ask for it again, as a new call.');
export const CHANGED_SINCE = no('CHANGED_SINCE', 'The dashboard stands elsewhere than when this call was held, or what the call uses is another one by now. Nothing was done. Look how things are, and ask for it again.');
export const DECLINED = no('DECLINED', 'Somebody has said no to this held call. Nothing was done.');
export const OTHER_CALL = no('OTHER_CALL', 'The call was held for another call, or for another run, than the one that asks for it now. Hold it under the same names.');
export const AT_WORK = no('AT_WORK', 'A call of this name is at work already. Wait for its answer, or give this one a name of its own.');

/** `dispatch` has a fork among its verbs, which would go past the look that `SWEEPING` (`./tools.ts`) asks for. So a list takes a fork by its own name only. */
export const underItsOwnName = (tool: string, { verb }: Readonly<Record<string, string>>): string | false =>
  verb === 'fork' && `To go back to an earlier step, ask for "${tool.replace(/dispatch$/, 'fork')}". Nothing was done.`;
