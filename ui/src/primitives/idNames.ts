/**
 * MARKUP UP TO ITS ID NAMES. An id is a name, not a drawing: two mounts in one document may not share one,
 * so a control that points at its own hidden text (`aria-describedby`) takes an id per instance (React's
 * `useId`), and two mounts of the same rows then differ in that name alone. `idNames` writes every id as
 * the order it first appears in (`id-1`, `id-2`, …) and every reference to it alike, so "draws what a fresh
 * mount draws" compares the drawing and never the name.
 *
 * A reference is an IDREF attribute (`aria-describedby`, `aria-labelledby`, `for`, …; a list is renamed
 * token by token), a fragment link (`href="#id"`) or a paint reference (`url(#id)`). A name that is never
 * declared is left as written. Markup is read tag by tag, values in double quotes as a serializer writes
 * them, so a `>` inside a value never ends a tag.
 */

const IDREFS = new Set([
  'aria-activedescendant', 'aria-controls', 'aria-describedby', 'aria-details', 'aria-errormessage',
  'aria-flowto', 'aria-labelledby', 'aria-owns', 'for',
]);
const TAG = /<[A-Za-z][^\s/>]*(?:\s+[^\s=/>]+(?:="[^"]*")?)*\s*\/?>/g;
const ATTRIBUTE = /(\s)([^\s=/>]+)="([^"]*)"/g;

/** The markup with every id named by its first appearance, and every reference to it renamed alike. */
export function idNames(markup: string): string {
  const names = new Map<string, string>();
  for (const tag of markup.match(TAG) ?? []) {
    for (const [, , name, value] of tag.matchAll(ATTRIBUTE)) {
      if (name === 'id' && !names.has(value!)) names.set(value!, `id-${String(names.size + 1)}`);
    }
  }
  if (names.size === 0) return markup;
  const renamed = (value: string): string => names.get(value) ?? value;
  return markup.replace(TAG, (tag) => tag.replace(ATTRIBUTE, (_, space: string, name: string, value: string) => {
    const written = name === 'id'
      ? renamed(value)
      : IDREFS.has(name)
        ? value.split(/(\s+)/).map(renamed).join('')
        : value.replace(/url\(#([^)]*)\)/g, (whole, id: string) => (names.has(id) ? `url(#${renamed(id)})` : whole)).replace(/^#(.*)$/, (whole, id: string) => (names.has(id) ? `#${renamed(id)}` : whole));
    return `${space}${name}="${written}"`;
  }));
}
