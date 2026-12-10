import { quote } from 'vizfootprint/def';
import type { ScreenBox } from '../../contract/locate.js';
import type { LandingStatus, Placement, PlayResult, PointerStage, PointerTarget, Where } from '../types.js';

/** At most five separate gestures. Longer picks use a simultaneous highlight. */
const INDIVIDUAL = 5;

interface RowPlay {
  readonly where: Where;
  readonly stage: PointerStage;
  readonly one: (placement: Placement) => Promise<{ readonly status: LandingStatus } | PlayResult>;
  readonly interrupted: () => PlayResult | undefined;
  readonly announce: (words: string) => void;
  readonly finish: (status: LandingStatus, words: string) => Promise<PlayResult>;
}

export async function playRows(
  target: Extract<PointerTarget, { on: 'chart' }>, gesture: Placement['gesture'], ids: readonly string[], play: RowPlay,
): Promise<PlayResult> {
  const group = ids.length > INDIVIDUAL;
  const boxes: ScreenBox[] = [];
  const missed: string[] = [];
  let status: LandingStatus = 'shown';
  for (const id of ids) {
    const placement: Placement = { target: { ...target, question: { kind: 'mark', mark: { by: 'row', id } } }, gesture };
    if (group) {
      // All boxes in this picture must refer to the same scroll position.
      const spot = play.where(placement, 'again');
      if (spot.found && play.stage.highlightMany !== undefined) boxes.push(spot.box);
      else missed.push(id);
    } else {
      const row = await play.one(placement);
      if ('landed' in row) return row;
      if (row.status === 'pressed' || row.status === 'shown') status = row.status;
      else missed.push(id);
    }
    const interrupted = play.interrupted();
    if (interrupted !== undefined) return interrupted;
  }
  const names = missed.slice(0, INDIVIDUAL).map(id => quote(id)).join(', ');
  const more = missed.length > INDIVIDUAL ? ' and more' : '';
  const count = ids.length - missed.length;
  const words = `Showing ${count} of ${ids.length} selected rows.${missed.length ? ` ${missed.length} not shown: ${names}${more}.` : ''}${group ? ' More than five rows were selected, so none were pressed individually.' : ''}`;
  if (group && boxes.length > 0) play.stage.highlightMany!(boxes, words);
  else if (count === 0) play.stage.highlight(null, words);
  else play.stage.label(words);
  const interrupted = play.interrupted();
  if (interrupted !== undefined) return interrupted;
  play.announce(words);
  return play.interrupted() ?? play.finish(missed.length > 0 ? 'not-seen' : status, words);
}
