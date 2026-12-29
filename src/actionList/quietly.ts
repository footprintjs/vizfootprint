/** A list or a page that breaks must not stop a session, nor take the answer of a call from whoever waits for it. Its own fault is its own to report. */
export function quietly(tell: () => void): void {
  try {
    tell();
  } catch {
    // a list that broke before a line had begun is told again at its next look; what it broke after that is lost
  }
}
