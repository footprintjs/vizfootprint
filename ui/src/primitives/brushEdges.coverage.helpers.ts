/**
 * A chart's markup without its keyboard brush edges (`.vzf-brush-keys`, the two-thumb slider every brushing
 * chart draws since the keyboard path). The markup pins captured before that path compare everything else
 * with it removed, so they still prove the rest of the chart byte for byte; the edges are pinned on their own
 * (`./brushKeys.test.tsx`).
 */
export function withoutBrushEdges(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const edges of [...copy.querySelectorAll('.vzf-brush-keys')]) edges.remove();
  return copy.innerHTML;
}
