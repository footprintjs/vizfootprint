/**
 * THE PICTURE'S PROVENANCE, in words: which bytes this panel draws — or tried
 * to draw and could not — and whether the dashboard has moved on from them
 * since.
 *
 * The version line uses the Sources tab's words for a source (`version … · read
 * …`), and the moved line uses the commit log's (`the data has moved since: …
 * was …, now …`), judged by the same rule (`compareSourceVersions`); a 3.x
 * stamp is said in the commit log's own sentence (`notJudgedWords`, its one
 * owner). A version the host cannot report proves nothing, so nothing is said
 * about it. The resource's name is the caller's, printed with the one quote.
 */
import { quote } from 'vizfootprint/def';
import { compareSourceVersions } from 'vizfootprint/source';
import { notJudgedWords } from '../../panels/reasonWords.js';
import type { RenderResource } from '../types.js';

/**
 * Which bytes the panel holds: the resource's name, the version the carrier
 * vouched for, and when it was read. `drawn: false` when they are not on the
 * screen — refused, or not decoded — so the line never reads as a picture's
 * credit for a picture nobody sees; the reason is the panel's own sentence,
 * above the caption.
 */
export function provenanceWords(name: string, resource: RenderResource, drawn: boolean): string {
  const read = `read ${resource.retrievedAt}`;
  return drawn
    ? `resource ${quote(name)} · version ${resource.version} · ${read}`
    : `resource ${quote(name)} · version ${resource.version} could not be drawn · ${read} — the reason is said above`;
}

/** What the panel says when the version the dashboard holds now is not the one it holds; `undefined` when it is, or when nobody said. */
export function movedWords(name: string, held: string, now: string | undefined): string | undefined {
  if (now === undefined) return undefined;
  const verdict = compareSourceVersions(held, now);
  if (verdict === 'not-judged') return notJudgedWords('Resource', name);
  return verdict === 'different' ? `the resource has moved since: ${quote(name)} was ${held}, now ${now} — remount this view to draw it` : undefined;
}
