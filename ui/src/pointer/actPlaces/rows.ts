import { quote } from 'vizfootprint/def';
import type { ScreenBox } from '../../contract/locate.js';
import { numberText } from '../../primitives/amount.js';
import type { LandingStatus, Placement, PlayResult, PointerStage, PointerTarget, Where } from '../types.js';

/** At most five separate gestures. Longer picks use a simultaneous highlight. */
const INDIVIDUAL = 5;

interface RowPlay {
  readonly where: Where;
  readonly stage: PointerStage;
  /** Whether the arrow glides this act. With no glide a visit is only a highlight, and the next one would replace it. */
  readonly glides: boolean;
  /** One row's visit, which tells the live region nothing: the pick is announced once, by its summary. */
  readonly one: (placement: Placement) => Promise<{ readonly status: LandingStatus } | PlayResult>;
  readonly interrupted: () => PlayResult | undefined;
  readonly announce: (words: string) => void;
  readonly finish: (status: LandingStatus, words: string) => Promise<PlayResult>;
}

/**
 * A row pick. THE LAW: the words never count more rows than the picture lights when they are said.
 *
 * - Up to five rows with a glide: each row is visited and pressed in turn; then, on a stage that can draw a group,
 *   the visited rows are measured again and lit together under the summary (a row gone by then is not shown).
 * - One row with no glide: its own highlight is the picture.
 * - Any other pick (more than five rows, or several with no glide): the rows are measured at one scroll position and
 *   lit together. A stage with no `highlightMany` lights none, so the summary says 0 shown and names them.
 */
export async function playRows(
  target: Extract<PointerTarget, { on: 'chart' }>, gesture: Placement['gesture'], ids: readonly string[], play: RowPlay,
): Promise<PlayResult> {
  const visits = ids.length <= INDIVIDUAL && (play.glides || ids.length === 1);
  const together = play.stage.highlightMany !== undefined && (!visits || play.glides);
  const placementOf = (id: string): Placement => ({ target: { ...target, question: { kind: 'mark', mark: { by: 'row', id } } }, gesture });
  const missed = new Set<string>();
  let status: LandingStatus = 'shown';
  if (visits) {
    for (const id of ids) {
      const row = await play.one(placementOf(id));
      if ('landed' in row) return row;
      if (row.status === 'pressed' || row.status === 'shown') status = row.status;
      else missed.add(id);
      const interrupted = play.interrupted();
      if (interrupted !== undefined) return interrupted;
    }
  }
  const boxes: ScreenBox[] = [];
  if (together) {
    for (const id of ids) {
      if (missed.has(id)) continue;
      // All boxes in this picture must refer to the same scroll position.
      const spot = play.where(placementOf(id), 'again');
      if (spot.found) boxes.push(spot.box);
      else missed.add(id);
      const interrupted = play.interrupted();
      if (interrupted !== undefined) return interrupted;
    }
  } else if (!visits) {
    for (const id of ids) missed.add(id);
  }
  // A custom stage can press each row without being able to keep those rows lit together.
  const visitsOnly = visits && play.glides && !together;
  const unshown = visitsOnly ? ids : ids.filter(id => missed.has(id));
  const pressed = status === 'pressed' ? ids.length - missed.size : 0;
  // rows are visited one by one only up to INDIVIDUAL of them, so these counts never need grouping
  const visitWords = visitsOnly ? ` Pressed ${pressed} of ${ids.length} rows individually.` : '';
  const names = unshown.slice(0, INDIVIDUAL).map(id => quote(id)).join(', ');
  const more = unshown.length > INDIVIDUAL ? ' and more' : '';
  const count = ids.length - unshown.length;
  const words = `Showing ${numberText(count)} of ${numberText(ids.length)} selected rows.${unshown.length ? ` ${numberText(unshown.length)} not shown: ${names}${more}.` : ''}${ids.length > INDIVIDUAL ? ' More than five rows were selected, so none were pressed individually.' : ''}${visitWords}`;
  if (boxes.length > 0) play.stage.highlightMany!(boxes, words);
  else if (count === 0) play.stage.highlight(null, words);
  else play.stage.label(words);
  const interrupted = play.interrupted();
  if (interrupted !== undefined) return interrupted;
  play.announce(words);
  return play.interrupted() ?? play.finish(missed.size > 0 ? 'not-seen' : status, words);
}
