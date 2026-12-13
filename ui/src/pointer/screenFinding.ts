import type { ScreenFocus } from './screenFocus.js';
import { screenLeaders } from './screenLeaders.js';
import type { project } from './screenProjection.js';

type Picture = Extract<ReturnType<typeof project>, {ok: true}>['answer'];
const skip = (reason: string) => ({ ok: false as const, reason });

/** Resolve only within the private verified projection. No model-supplied value or order can replace a focus link. */
export function resolveFinding(picture: Picture, focus: ScreenFocus | undefined, input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return skip('bad_arguments');
  const args: Record<string,string> = Object.create(null);
  for (const key of Object.keys(input)) {
    const value: unknown = Object.getOwnPropertyDescriptor(input, key)?.value;
    if (!['subject','chart','mark','against','peerLabel'].includes(key) || typeof value !== 'string' || !value) return skip('bad_arguments');
    args[key] = value;
  }
  const { subject, chart, mark, against, peerLabel } = args;
  if (subject === 'text_only' || subject === 'clarify') return skip(subject);
  if ((subject === 'leaders') !== !!chart || (subject === 'mark') !== !!mark) return skip('bad_arguments');
  if ((subject === 'selection' && focus?.selection === null) ||
      (subject === 'previous' && focus?.lastDelivered === null)) return skip('clarify');
  const id = subject === 'selection' ? focus?.selection?.mark
    : subject === 'previous' ? focus?.lastDelivered?.mark : mark;
  const first = picture.marks.find(row => row.mark === id);
  if (!chart && !first) return skip('missing_or_ambiguous');
  if ((chart && (against || peerLabel)) || (against && (against !== 'leader' || peerLabel))) return skip('bad_arguments');
  const key = chart || first!.chart;
  const ids = new Set<string>();
  if (first) ids.add(first.mark);
  if (chart || against === 'leader') {
    const top = screenLeaders(picture, key);
    if (!top.ok) return top;
    for (const row of top.leaders) ids.add(row.mark);
  } else if (peerLabel) {
    const target = picture.marks.find(m => m.chart === key && m.label === peerLabel);
    if (!target || ids.has(target.mark)) return skip('missing_or_ambiguous');
    ids.add(target.mark);
  }
  if (ids.size > 2) return skip('too_many_targets');
  const rows = picture.marks.filter(m => m.chart === key && ids.has(m.mark));
  if (first && rows[0] !== first) rows.reverse();
  const [primary, peer] = rows;
  const difference = peer && primary!.measure - peer.measure;
  return {
    ok: true as const, request: { snapshot: picture.snapshot, subject: primary!, peer },
    facts: { unit: picture.charts.find(c => c.chart === key)!.unit, values: rows.map(({ label, measure }) => ({ label, measure })),
      ...(peer && Number.isSafeInteger(primary!.measure) && Number.isSafeInteger(peer.measure) &&
        Number.isSafeInteger(difference) && { firstMinusSecond: difference }) },
  };
}
