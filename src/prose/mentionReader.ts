/**
 * `#id`, `@[name]`, `@name` — in that order, left to right, never overlapping.
 * A marker inside a word is plain text (`issue#12`, `me@example.com`): a
 * mention starts at a word boundary, so ordinary prose never turns into a
 * link the writer did not mean. The BARE form also stops at a quote or an
 * apostrophe, straight or curly, so `"@coastal"` and `@coastal's` link
 * `coastal` instead of refusing the whole save on a name nobody typed; a name
 * that really carries one is written bracketed, `@[it's mine]`.
 */
const MENTION_AT = /(?<![\p{L}\p{N}_])(?:#([A-Za-z0-9_-]+)|@\[([^\]\n]+)\]|@([^\s@#\[\],.;:!?()'"\u2019\u201c\u201d]+))/uy;

/** The mention that starts exactly at `index` of `text`, or undefined. The boundary before it is read in `text` itself. */
export function mentionAt(text: string, index: number): RegExpExecArray | undefined {
  MENTION_AT.lastIndex = index;
  return MENTION_AT.exec(text) ?? undefined;
}

export type ReadMention = (at: number) => RegExpExecArray | undefined;

/** A note is read in line order. A typed link can peek ahead on its current line. */
export function createMentionReader(text: string): ReadMention {
  let lineEnd = 0;
  let lastClose = -1;
  return (at) => {
    const marker = text[at];
    if (marker !== '@' && marker !== '#') return undefined;
    if (marker === '@' && text[at + 1] === '[') {
      if (at >= lineEnd) {
        const start = lineEnd;
        const newline = text.indexOf('\n', at + 2);
        lineEnd = newline < 0 ? text.length : newline;
        // Search disjoint ranges. A close on an earlier line is always before this marker.
        lastClose = start + text.slice(start, lineEnd).lastIndexOf(']');
      }
      if (at >= lastClose) return undefined;
    }
    return mentionAt(text, at);
  };
}
