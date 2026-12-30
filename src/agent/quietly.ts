/** Tells a host something it asked to hear. One that breaks must not stop a session, nor take the answer of a call from whoever waits for it. Its own fault is its own to report. */
export function quietly(tell: () => void): void {
  try {
    tell();
  } catch {
    // a list of actions that broke before a line had begun is told again at its next look; what it broke after that is lost
  }
}
