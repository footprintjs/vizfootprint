/** A 3.x fallback was written as hash: and exactly eight hex digits. Other versions are opaque. */
export const isLegacySourceVersion = (version: string | null | undefined): boolean =>
  typeof version === 'string' && version.length === 13 && /^hash:[0-9a-fA-F]{8}$/.test(version);

/** Compare source stamps. Replay can display an old stamp but cannot use it to judge identity. */
export function compareSourceVersions(first: string | null | undefined, second: string | null | undefined): 'same' | 'different' | 'not-judged' {
  if (isLegacySourceVersion(first) || isLegacySourceVersion(second)) return 'not-judged';
  return first === second ? 'same' : 'different';
}
