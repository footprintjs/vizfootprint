import type { ProseRefView } from 'vizfootprint-ui/phrases';

interface SpanPart {
  readonly text: string;
  readonly index: number;
  readonly ref?: ProseRefView;
  readonly label?: string;
}

/**
 * Keep a single citation on its words. Several citations can cover the same
 * words, or overlap only in part. There is no unique action on that stretch.
 * Print it once, with an independent numbered control for each original ref.
 */
export function reportSpans(text: string, refs: readonly ProseRefView[] = []): SpanPart[] {
  const sorted = refs.map((ref, index) => ({ ref, index })).sort((a, b) => a.ref.span[0] - b.ref.span[0]);
  const parts: SpanPart[] = [];
  let offset = 0;
  for (let i = 0; i < sorted.length;) {
    const first = sorted[i]!;
    const [start, end] = first.ref.span;
    let until = end;
    let next = i + 1;
    while (next < sorted.length && sorted[next]!.ref.span[0] < until) {
      until = Math.max(until, sorted[next]!.ref.span[1]);
      next++;
    }
    const plainEnd = next === i + 1 ? start : until;
    if (offset < plainEnd) parts.push({ text: text.slice(offset, plainEnd), index: -1 });
    if (next === i + 1) parts.push({ ...first, text: text.slice(start, end) });
    else for (let j = i; j < next; j++) {
      const source = sorted[j]!;
      const marker = `[${j + 1}]`;
      parts.push({ ...source, text: marker, label: `Source ${marker} for “${text.slice(...source.ref.span)}”` });
    }
    i = next;
    offset = until;
  }
  if (offset < text.length) parts.push({ text: text.slice(offset), index: -1 });
  return parts;
}
