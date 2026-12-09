/**
 * MARKUP UP TO ITS ID NAMES. An id is a name, not a drawing: two mounts in one document may not share one,
 * so a control that points at its own hidden text (`aria-describedby`) takes an id per instance (React's
 * `useId`), and two mounts of the same rows then differ in that name alone. `readIdNames` writes every id
 * as the order it is first declared in (`id-1`, `id-2`, …) and every reference to it alike, so "draws what a
 * fresh mount draws" compares the drawing and not the name.
 *
 * IT FAILS CLOSED: it is part of the public layer conformance check, so it must never call two really
 * different drawings the same.
 * - It renames an id where it is DECLARED (`id="…"`) and where it is REFERENCED in a form it knows:
 *   - an id-reference attribute (`IDREFS`: the ARIA ones, `for`, `headers`, `list`, `form`), token by token;
 *   - `href` or `xlink:href` whose whole value is `#` and the id;
 *   - `url(#id)`, `url("#id")` or `url('#id')` inside any attribute.
 * - It renames nothing else. A reference to a name nothing declares is left as written, so it is compared as
 *   written; `fill="#abc"` is a colour, and text is text.
 * - If a declared id is still written as a whole word anywhere it does not rename (the value of an attribute
 *   it does not know, or the text of a `<style>` element, such as a `#id` selector), it REFUSES: it cannot tell a name from a value
 *   there, so it gives no markup to compare, only a sentence naming the id and where it was found.
 *
 * Markup is read tag by tag, values in double quotes as a serializer writes them (so a `>` inside a value
 * never ends a tag, and a `"` inside one is `&quot;`).
 */

/** The id-reference attributes: a value is a list of ids, separated by white space. */
export const IDREFS: ReadonlySet<string> = new Set([
  'aria-activedescendant', 'aria-controls', 'aria-describedby', 'aria-details', 'aria-errormessage',
  'aria-flowto', 'aria-labelledby', 'aria-owns', 'for', 'headers', 'list', 'form',
]);
/** The attributes whose whole value may be a fragment link, `#` and an id. */
const LINKS: ReadonlySet<string> = new Set(['href', 'xlink:href']);

const TAG = /<[A-Za-z][^\s/>]*(?:\s+[^\s=/>]+(?:="[^"]*")?)*\s*\/?>/g;
const ATTRIBUTE = /(\s)([^\s=/>]+)="([^"]*)"/g;
/** A paint or clip reference in its three spellings; a `"` inside a serialized value is written `&quot;`. */
const URL_REFERENCE = /url\((?:&quot;|"|')?#([^)"'&]*)(?:&quot;|"|')?\)/g;
const STYLE_ELEMENT = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
/**
 * What may stand beside a name inside one word: a neighbour of these makes it part of a longer word. A `.`,
 * a `:` or a `#` beside it ends the word, as in CSS (`#a.b` names the id `a`), so more is refused, not less.
 */
const NAME_CHAR = /[A-Za-z0-9_-]/;

export type IdReading =
  /** The markup with every id renamed by its first declaration, and every known reference renamed alike. */
  | { readonly markup: string }
  /** Why the markup cannot be compared up to its id names: a declared id is written where it is not renamed. */
  | { readonly refused: string };

const tagName = (tag: string): string => /^<([^\s/>]+)/.exec(tag)![1]!;

/** Whether `name` is written in `text` as a whole token (no name character on either side). */
function writesToken(text: string, name: string): boolean {
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
    const before = at === 0 ? '' : text[at - 1]!;
    const after = text[at + name.length] ?? '';
    if (!NAME_CHAR.test(before) && !NAME_CHAR.test(after)) return true;
  }
  return false;
}

/** The markup up to the names of its ids, or why it cannot be read so. */
export function readIdNames(markup: string): IdReading {
  const names = new Map<string, string>();
  for (const tag of markup.match(TAG) ?? []) {
    for (const [, , attribute, value] of tag.matchAll(ATTRIBUTE)) {
      if (attribute === 'id' && !names.has(value!)) names.set(value!, `id-${String(names.size + 1)}`);
    }
  }
  if (names.size === 0) return { markup };
  const renamed = (value: string): string => names.get(value) ?? value;
  const unknownPlace = (text: string): string | undefined => [...names.keys()].find((name) => writesToken(text, name));

  for (const [, css] of markup.matchAll(STYLE_ELEMENT)) {
    const name = unknownPlace(css!);
    if (name !== undefined) return { refused: `the id "${name}" is also written inside a <style> element, which this comparison does not rename` };
  }

  let refused: string | undefined;
  const written = markup.replace(TAG, (tag) => tag.replace(ATTRIBUTE, (whole, space: string, attribute: string, value: string) => {
    if (attribute === 'id') return `${space}id="${renamed(value)}"`;
    if (IDREFS.has(attribute)) return `${space}${attribute}="${value.split(/(\s+)/).map(renamed).join('')}"`;
    if (LINKS.has(attribute) && value.startsWith('#') && names.has(value.slice(1))) return `${space}${attribute}="#${renamed(value.slice(1))}"`;
    const linked = value.replace(URL_REFERENCE, (reference, id: string) => (names.has(id) ? reference.replace(`#${id}`, `#${renamed(id)}`) : reference));
    // what is left once the known references are taken out must not name a declared id
    const left = unknownPlace(value.replace(URL_REFERENCE, (reference, id: string) => (names.has(id) ? ' ' : reference)));
    if (left !== undefined && refused === undefined) {
      refused = `the id "${left}" is also written in the ${attribute} attribute of a <${tagName(tag)}>, which this comparison does not rename`;
    }
    return linked === value ? whole : `${space}${attribute}="${linked}"`;
  }));
  return refused === undefined ? { markup: written } : { refused };
}

/** The markup up to the names of its ids; throws the refusal's sentence where it cannot be read so (tests). */
export function idNames(markup: string): string {
  const reading = readIdNames(markup);
  if ('refused' in reading) throw new Error(`markup cannot be compared up to its id names: ${reading.refused}`);
  return reading.markup;
}
