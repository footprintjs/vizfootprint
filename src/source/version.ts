/** Exact 3.x HTTP and inline spellings. Other stamps, including server validators, are opaque. */
export const isLegacySourceVersion = (version: string | null | undefined): boolean =>
  typeof version === 'string' && /^(?:hash:[0-9a-fA-F]{8}|inline:(?:0|[1-9][0-9]*)-[0-9a-f]{8})$/.test(version);

/** Compare source stamps. Replay can display an old stamp but cannot use it to judge identity. */
export function compareSourceVersions(first: string | null | undefined, second: string | null | undefined): 'same' | 'different' | 'not-judged' {
  if (isLegacySourceVersion(first) || isLegacySourceVersion(second)) return 'not-judged';
  return first === second ? 'same' : 'different';
}
