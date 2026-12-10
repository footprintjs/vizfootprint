/**
 * A chart's markup without the hooks that name a column on screen (`data-vzf="axis-title"`, `"legend"`,
 * `"column-header"`, `"field-title"`, each with its `data-field`), which every built-in chart draws since a look
 * at a whole column can be shown. They are attributes only: nothing is drawn, moved or named for a reader. The
 * markup pins captured before them compare everything else with them removed; the hooks themselves are pinned
 * chart by chart in `../pointer/columnLook.charts.test.tsx`, so nothing drawn is outside every pin.
 */
const HOOK = / data-vzf="(?:axis-title|legend|column-header|field-title)"(?: data-field="[^"]*")?/g;

/** The markup as a string, hooks removed: for markup rendered to a string (`renderToStaticMarkup`). */
export function markupWithoutColumnHooks(html: string): string {
  return html.replace(HOOK, '');
}

/** A copy of the element with the hooks removed, for a pin taken from the page. */
export function withoutColumnHooks<E extends Element>(el: E): E {
  const copy = el.cloneNode(true) as E;
  for (const hooked of [...copy.querySelectorAll('[data-vzf="axis-title"], [data-vzf="legend"], [data-vzf="column-header"], [data-vzf="field-title"]')]) {
    hooked.removeAttribute('data-vzf');
    hooked.removeAttribute('data-field');
  }
  return copy;
}
