/**
 * A chart's markup without the attributes that draw nothing, name nothing for a reader and move nothing:
 *
 *   - the hooks that name a column on screen (`data-vzf="axis-title"`, `"legend"`, `"column-header"`,
 *     `"field-title"`, each with its `data-field`), drawn since a look at a whole column can be shown and
 *     pinned chart by chart in `../pointer/columnLook.charts.test.tsx`;
 *   - the drags a chart reads (`data-vzf-drag`), written since the page keeps every other one and pinned chart
 *     by chart in `./fingerDrag.test.tsx`.
 *
 * The markup pins captured before them compare everything else, so nothing drawn is outside every pin.
 */
const HOOK = / (?:data-vzf="(?:axis-title|legend|column-header|field-title)"(?: data-field="[^"]*")?|data-vzf-drag="[^"]*")/g;

/** The markup as a string, hooks removed: for markup rendered to a string (`renderToStaticMarkup`). */
export function markupWithoutHooks(html: string): string {
  return html.replace(HOOK, '');
}

/** A copy of the element with the hooks removed, for a pin taken from the page. */
export function withoutHooks<E extends Element>(el: E): E {
  const copy = el.cloneNode(true) as E;
  for (const hooked of [...copy.querySelectorAll('[data-vzf="axis-title"], [data-vzf="legend"], [data-vzf="column-header"], [data-vzf="field-title"]')]) {
    hooked.removeAttribute('data-vzf');
    hooked.removeAttribute('data-field');
  }
  for (const chart of [...copy.querySelectorAll('[data-vzf-drag]')]) chart.removeAttribute('data-vzf-drag');
  return copy;
}
