/**
 * A chart's markup without its keyboard brush (`.vzf-brush-keys`, the controls every brushing chart that can
 * emit draws since the keyboard path). The markup pins captured before that path compare everything else
 * with it removed; the brush's own markup has a pin of its own (`./brushKeys.test.tsx`, "the markup of the
 * keyboard brush"), so nothing drawn is outside every pin.
 */
export function withoutBrushEdges(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const edges of [...copy.querySelectorAll('.vzf-brush-keys')]) edges.remove();
  return copy.innerHTML;
}
