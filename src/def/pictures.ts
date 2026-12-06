/**
 * THE PICTURE DECLARATION — a view that draws one declared RESOURCE as an
 * image (a micrograph, a structure rendering, a photograph beside the data).
 *
 * A picture is data, like every other part of a definition: which resource it
 * draws, what kind of image the bytes are, a text description of what it shows
 * and a line saying who made it and where it comes from. The last two are
 * REQUIRED. A picture nobody can read without seeing it, or whose origin is
 * unsaid, is refused at the door rather than drawn:
 *
 * - `alt` is the text alternative a screen reader speaks and a browser shows
 *   when the image cannot be drawn: HTML's `<img alt>`, WCAG 2.2 success
 *   criterion 1.1.1 (non-text content). A declared picture is part of the
 *   figure, not decoration, so an empty `alt` is refused too.
 * - `source` is the credit line printed under the picture, in the figure's
 *   caption (HTML `<figure>` + `<figcaption>`).
 *
 * ONE OWNER: {@link pictureProblems} is the rule for one entry. The def door
 * runs it on `pictures[i]`, and the image renderer runs it again on the
 * `picture` it was handed (JavaScript that crossed a boundary), so the two say
 * the same sentence with their own path.
 */
import { quote } from '../name/quote.js';
import type { ResourceFormat } from '../source/types.js';

/** The image types a picture may be. The renderer checks the bytes against the declared one. */
export const PICTURE_TYPES = ['png', 'jpeg', 'webp', 'svg'] as const;
export type PictureType = (typeof PICTURE_TYPES)[number];

/**
 * One picture view, as a def states it.
 *
 * ```ts
 * resources: { micrograph: { format: 'bytes', via: 'http', at: 'https://example.org/cell.png' } },
 * pictures: [{ viewId: 'cell', resource: 'micrograph', type: 'png', alt: 'A dividing cell, stained blue', source: 'Example lab, 2026' }],
 * ```
 */
export interface PictureDecl {
  /** The view that draws it — a declared actor with no encoding (a picture binds no channel). */
  readonly viewId: string;
  /** The declared resource whose bytes are the picture. */
  readonly resource: string;
  /** What the bytes are. The renderer checks the file signature against it and refuses a mismatch in words. */
  readonly type: PictureType;
  /** The text alternative: what the picture shows, for a reader who cannot see it. */
  readonly alt: string;
  /** Who made the picture and where it comes from, printed under it. */
  readonly source: string;
}

const PICTURE_KEYS: readonly string[] = ['viewId', 'resource', 'type', 'alt', 'source'];
const PICTURE_SHAPE = '{ viewId, resource, type, alt, source }';

/** A string holding something besides white space — enough for a name another key must match. */
const filled = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/**
 * A character a reader can SEE: not white space or a separator (`\s`, `Z*`),
 * not a control (`Cc`, NUL included), not a format character (`Cf`, such as a
 * zero-width space or a direction mark), not half of a surrogate pair (`Cs`),
 * not a mark (`M`, which only changes the character before it), not a
 * character Unicode says a renderer may draw as nothing
 * (`Default_Ignorable_Code_Point`: variation selectors, Hangul fillers), and
 * not the blank braille pattern U+2800, which draws as an empty cell.
 */
const VISIBLE = /[^\s\p{Z}\p{Cc}\p{Cf}\p{Cs}\p{M}\p{Default_Ignorable_Code_Point}\u2800]/u;
/** Words for a reader: a string with at least one visible character. A text alternative of only invisible characters is no text alternative. */
const visible = (v: unknown): v is string => typeof v === 'string' && VISIBLE.test(v);

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * What one picture entry says about ITSELF — the one owner of the alt and
 * source law. `where` is the path the sentence names (`pictures[0]` at the def
 * door, `picture` at the renderer). An empty list means the entry is a
 * {@link PictureDecl}.
 */
export function pictureProblems(raw: unknown, where: string): string[] {
  if (!isObject(raw)) return [`${where} must be an object ${PICTURE_SHAPE}`];
  const problems: string[] = [];
  for (const key of Object.keys(raw)) if (!PICTURE_KEYS.includes(key)) problems.push(`${where}: ${quote(key)} is not a picture key`);
  if (!filled(raw.viewId)) problems.push(`${where}.viewId must be a non-empty string`);
  if (!filled(raw.resource)) problems.push(`${where}.resource must name a declared resource`);
  if (!(PICTURE_TYPES as readonly unknown[]).includes(raw.type)) problems.push(`${where}.type must be one of ${PICTURE_TYPES.join('|')}`);
  if (!visible(raw.alt)) problems.push(`${where}.alt is required: a text description of what the picture shows, read where it cannot be seen (the HTML alt text, WCAG 1.1.1)`);
  if (!visible(raw.source)) problems.push(`${where}.source is required: who made the picture and where it comes from, printed under it`);
  return problems;
}

/**
 * Can a picture of this type land in this resource format? A png, a jpeg and a
 * webp are binary files, so they land as `bytes`; an SVG is text and may land
 * either way. `undefined` when it can, else the sentence. The def door asks it
 * of the declaration and the renderer of the resource it was handed.
 */
export function pictureFormatRefusal(type: PictureType, format: ResourceFormat, resource: string): string | undefined {
  if (type === 'svg' || format === 'bytes') return undefined;
  return `a ${type} is a binary file and lands as bytes — resource ${quote(resource)} lands as ${format}; declare its format as bytes`;
}

/**
 * THE DEF DOOR for `pictures`: each entry judged by {@link pictureProblems},
 * then against the rest of the definition — a declared view, a declared
 * resource whose format can carry the type, one picture per view, and no
 * encoding beside it (a picture binds no channel, so a channel declared for it
 * would be accepted and never drawn).
 */
export function validatePictures(def: Record<string, unknown>, problems: string[]): void {
  const raw = def.pictures;
  if (raw === undefined) return;
  if (!Array.isArray(raw)) {
    problems.push(`pictures, if present, must be an array of ${PICTURE_SHAPE}`);
    return;
  }
  const actors = isObject(def.actors) ? def.actors : {};
  const resources = isObject(def.resources) ? def.resources : {};
  const encoded = new Set(Array.isArray(def.encodings) ? def.encodings.filter(isObject).map((e) => e.viewId) : []);
  const pictured = new Map<string, number>();
  raw.forEach((entry: unknown, i) => {
    const where = `pictures[${i}]`;
    const own = pictureProblems(entry, where);
    problems.push(...own);
    if (own.length > 0) return;
    const picture = entry as PictureDecl;
    const view = quote(picture.viewId);
    if (!Object.hasOwn(actors, picture.viewId)) problems.push(`${where}.viewId ${view} is not a declared view — declare it in actors`);
    const first = pictured.get(picture.viewId);
    if (first !== undefined) problems.push(`${where}.viewId ${view} already draws pictures[${first}] — one picture per view`);
    else pictured.set(picture.viewId, i);
    if (encoded.has(picture.viewId)) problems.push(`${where}.viewId ${view} also declares an encoding — a picture binds no channel; drop the encoding or draw the picture in a view of its own`);
    const decl = Object.hasOwn(resources, picture.resource) ? resources[picture.resource] : undefined;
    if (decl === undefined) {
      problems.push(`${where}.resource ${quote(picture.resource)} is not a declared resource — declare it in resources`);
      return;
    }
    // a malformed resource is already refused in its own words; only a well-formed format is asked about
    const format = isObject(decl) ? decl.format : undefined;
    if (format !== 'bytes' && format !== 'text') return;
    const refusal = pictureFormatRefusal(picture.type, format, picture.resource);
    if (refusal !== undefined) problems.push(`${where}: ${refusal}`);
  });
  validatePictureVoices(def.capabilities, pictured, problems);
}

/**
 * A PICTURE MAKES NO SELECTION, and the definition may not say otherwise: a
 * capability entry for a picture view that declares `canProbe: true` or any
 * `encodings` is refused. `canProbe: false` (with its own `silentBecause`)
 * agrees with the picture and stands.
 */
function validatePictureVoices(capabilities: unknown, pictured: ReadonlyMap<string, number>, problems: string[]): void {
  if (!Array.isArray(capabilities)) return;
  capabilities.forEach((cap: unknown, i) => {
    if (!isObject(cap) || typeof cap.viewId !== 'string') return;
    const at = pictured.get(cap.viewId);
    if (at === undefined) return;
    const view = quote(cap.viewId);
    if (cap.canProbe === true) problems.push(`capabilities[${i}].canProbe is true for view ${view}, which draws pictures[${at}] — a picture has no rows, so it makes no selection; declare canProbe: false or drop the entry`);
    if (cap.encodings !== undefined) problems.push(`capabilities[${i}].encodings names selections for view ${view}, which draws pictures[${at}] — a picture makes no selection; drop encodings`);
  });
}

/** The views a definition's well-formed pictures draw in — what the voice of a view asks (`../links/voice.ts` · `voiceOf`). */
export function picturedViews(raw: unknown): ReadonlySet<string> {
  return new Set(Array.isArray(raw) ? raw.filter((p) => pictureProblems(p, '').length === 0).map((p) => (p as PictureDecl).viewId) : []);
}

/** What the session says to a selection addressed to a picture view. */
export function pictureSelectionRefusal(viewId: string): string {
  return `view ${quote(viewId)} draws a picture — a picture has no rows, so no selection can be made on it`;
}
