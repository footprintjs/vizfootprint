/** Match words only in the already authorized paragraph. Chart identity
 * comes from its citation, never from finding a word in the dashboard. */
export function phraseRanges(text: string, phrases: readonly string[]) {
  const ranges = phrases.flatMap((phrase, index) => {
    const start = text.indexOf(phrase);
    if (start === -1 || start !== text.lastIndexOf(phrase)) return [];
    const end = start + phrase.length;
    // Do not link "port 1" in "port 10".
    if (/[\p{L}\p{N}_]$/u.test(text.slice(0, start)) && /^[\p{L}\p{N}_]/u.test(phrase)) return [];
    if (/[\p{L}\p{N}_]$/u.test(phrase) && /^[\p{L}\p{N}_]/u.test(text.slice(end))) return [];
    return [{ index, start, end }];
  });
  return ranges.filter(a => !ranges.some(b => a !== b && a.start < b.end && b.start < a.end))
    .sort((a, b) => a.start - b.start);
}
