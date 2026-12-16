/**
 * WHETHER A PICTURE CAN BE DRAWN, decided once at mount from what the host
 * handed over: the `picture` declaration (the factory option) and the declared
 * resource's bytes (the handshake). Pure — no DOM, no object URL.
 *
 * Every way it cannot be drawn is a sentence, in this order, and the first that
 * applies is the one said (a later check reads what an earlier one vouched for):
 *
 * 1. the declaration breaks its own law (`pictureProblems`, the def door's rule — so a
 *    missing `alt` or `source` reads the same sentence here as in the definition);
 * 2. it was declared for another view;
 * 3. the host handed over no bytes under the resource's name;
 * 4. the bytes landed as text for a binary type (`pictureFormatRefusal`, the def door's rule);
 * 5. no bytes landed at all;
 * 6. the bytes do not carry the declared type's signature (`./signature.ts`);
 * 7. an SVG is larger than its address can carry (`./url.ts` · `SVG_MAX_BYTES`), said before the address is built.
 *
 * A name the caller wrote is printed with the library's one quote (`quote`), as the def door prints it.
 */
import { pictureFormatRefusal, pictureProblems, quote, type PictureDecl, type PictureType } from 'vizfootprint/def';
import { numberText } from '../../primitives/amount.js';
import type { HostHandshake, RenderResource } from '../types.js';
import { MEDIA_TYPES, signatureOf } from './signature.js';
import { SVG_MAX_BYTES } from './url.js';

export type PicturePlan =
  | { readonly drawable: true; readonly picture: PictureDecl; readonly resource: RenderResource; readonly mediaType: string }
  /**
   * `picture` is present when the declaration itself was sound, so the reader still gets its text and its credit;
   * `resource` when the host handed bytes over under its name, so the panel still says which version it refused.
   */
  | { readonly drawable: false; readonly sentences: readonly string[]; readonly picture?: PictureDecl; readonly resource?: RenderResource };

export function planPicture(raw: unknown, handshake: HostHandshake): PicturePlan {
  const own = pictureProblems(raw, 'picture');
  if (own.length > 0) return { drawable: false, sentences: own };
  const picture = raw as PictureDecl;
  if (picture.viewId !== handshake.viewId) {
    return { drawable: false, sentences: [`picture is declared for view ${quote(picture.viewId)}, and this view is ${quote(handshake.viewId)} — hand each view its own picture`] };
  }
  const name = picture.resource;
  const said = quote(name);
  const resource = handshake.resources !== undefined && Object.hasOwn(handshake.resources, name) ? handshake.resources[name] : undefined;
  if (resource === undefined) return { drawable: false, sentences: [`resource ${said} was not handed to view ${quote(picture.viewId)} at mount — pass dashboard.resource(${said}) in bindRenderer's resources`], picture };
  const refused = (sentence: string): PicturePlan => ({ drawable: false, sentences: [sentence], picture, resource });
  const format = pictureFormatRefusal(picture.type, resource.format, name);
  if (format !== undefined) return refused(format);
  if (resource.body.length === 0) return refused(`resource ${said} is empty at version ${resource.version} — no bytes landed, so there is no picture to draw`);
  const read = signatureOf(resource.body);
  const declared = withArticle(picture.type);
  if (read === undefined) return refused(`resource ${said} was declared ${declared}, and its bytes do not start like ${declared} file — point the resource at ${declared} file`);
  if (read !== picture.type) return refused(`resource ${said} was declared ${declared}, and its bytes are ${withArticle(read)} file — declare type "${read}", or point the resource at ${declared} file`);
  if (picture.type === 'svg') {
    const size = typeof resource.body === 'string' ? new TextEncoder().encode(resource.body).length : resource.body.length;
    if (size > SVG_MAX_BYTES) return refused(`resource ${said} is an svg of ${bytes(size)} at version ${resource.version}, past the ${bytes(SVG_MAX_BYTES)} an svg can be drawn from (a data: URL, held to 2 MiB) — make the svg smaller, or export it as a png`);
  }
  return { drawable: true, picture, resource, mediaType: MEDIA_TYPES[picture.type] };
}

/**
 * What the panel says when the bytes passed every check here and the browser
 * still did not draw them. The browser gives no reason (an `<img>` error event
 * carries none), so none is invented: the file may be damaged, or the browser
 * may not support it, or it may have run out of memory — the sentence names
 * what was checked and the one test that tells them apart.
 */
export function undecodedWords(picture: PictureDecl): string {
  const declared = withArticle(picture.type);
  return `the browser did not draw resource ${quote(picture.resource)} as ${declared} and gave no reason; its bytes start like ${declared} file — check that the file opens in an image viewer`;
}

/** "1,572,843 bytes" — a size, grouped so it reads at a glance, the same on every machine (`numberText`). */
const bytes = (n: number): string => `${numberText(n)} bytes`;

/** "a png", "an svg" — the article the type's spoken name takes. */
const withArticle = (type: PictureType): string => (type === 'svg' ? `an ${type}` : `a ${type}`);
