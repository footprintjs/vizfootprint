/** Brings a part of the page into view: gliding, or at once for a reader who prefers less motion. */
export function glideTo(part: Element | null): void {
  part?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
