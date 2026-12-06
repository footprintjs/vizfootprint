/**
 * THE PICTURE'S PROVENANCE, in words: which bytes this panel draws, and whether
 * the dashboard has moved on from them since.
 *
 * The version line uses the Sources tab's words for a source (`version … · read
 * …`), and the moved line uses the commit log's (`the data has moved since: …
 * was …, now …`), judged by the same rule (`compareSourceVersions`). A version
 * the host cannot report proves nothing, so nothing is said about it.
 */
import { compareSourceVersions } from 'vizfootprint/source';
import type { RenderResource } from '../types.js';

/** Which bytes are drawn: the resource's name, the version the carrier vouched for, and when it was read. */
export function provenanceWords(name: string, resource: RenderResource): string {
  return `resource "${name}" · version ${resource.version} · read ${resource.retrievedAt}`;
}

/** What the panel says when the version the dashboard holds now is not the one it drew; `undefined` when it is, or when nobody said. */
export function movedWords(name: string, drawn: string, held: string | undefined): string | undefined {
  if (held === undefined) return undefined;
  const verdict = compareSourceVersions(drawn, held);
  if (verdict === 'not-judged') return `Resource ${name}: named with the 3.x check, not comparable (not judged)`;
  return verdict === 'different' ? `the resource has moved since: ${name} was ${drawn}, now ${held} — remount this view to draw it` : undefined;
}
