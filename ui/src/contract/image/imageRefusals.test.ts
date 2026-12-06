// @vitest-environment jsdom
/**
 * EVERY WAY A PICTURE CANNOT BE DRAWN IS SAID IN WORDS — never a blank panel —
 * and each sentence's advice, followed, draws.
 *
 * | case                                                     | after                                                                         |
 * |----------------------------------------------------------|-------------------------------------------------------------------------------|
 * | the host hands a picture with no alt / no source         | the def door's own sentence, with the path `picture.…`; nothing else claimed   |
 * | the picture was declared for another view                | says so; no alt or credit of another view's picture                           |
 * | no bytes offered under the resource's name               | says how to offer them; the alt text and the source line still shown          |
 * | a png handed over as text                                | the def door's format sentence; the version it refused                        |
 * | no bytes landed (an empty inline resource)               | says it is empty, at which version                                            |
 * | declared png, the bytes are a jpeg (built through the def) | names both types; declaring the type the bytes are draws                    |
 * | declared png, the bytes are no known picture             | says they do not start like a png                                             |
 * | declared svg, the bytes are a png / a text that is no svg | "an svg" — names what the bytes are, or that they are no svg                 |
 * | no object URLs in this environment                       | says so; the alt text and the caption still shown                             |
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RenderResource } from '../types.js';
import { JPEG, PICTURE, PNG, installObjectUrls, mountPicture, openPicture, pictureDef, stateOf } from './image.coverage.helpers.js';

let urls: ReturnType<typeof installObjectUrls>;
beforeEach(() => {
  urls = installObjectUrls();
});
afterEach(() => {
  urls.uninstall();
  document.body.replaceChildren();
});

const said = (el: Element): string[] => [...el.querySelectorAll('.vzf-chart-refusal')].map((p) => p.textContent!);
const alt = (el: Element): string | null => el.querySelector('.vzf-picture-alt')?.textContent ?? null;
const caption = (el: Element): (string | null)[] => [...el.querySelectorAll('figcaption > span')].map((s) => s.textContent);
const PNG_BYTES = { format: 'bytes', body: PNG, version: 'v1', retrievedAt: 't1' } as const;

describe('a picture that cannot be drawn says why', () => {
  it.each([
    ['no alt', { ...PICTURE, alt: undefined }, ['picture.alt is required: a text description of what the picture shows, read where it cannot be seen (the HTML alt text, WCAG 1.1.1)']],
    ['no source', { ...PICTURE, source: ' ' }, ['picture.source is required: who made the picture and where it comes from, printed under it']],
    ['neither, and an unknown type', { viewId: 'cell', resource: 'micrograph', type: 'gif' }, [
      'picture.type must be one of png|jpeg|webp|svg',
      'picture.alt is required: a text description of what the picture shows, read where it cannot be seen (the HTML alt text, WCAG 1.1.1)',
      'picture.source is required: who made the picture and where it comes from, printed under it',
    ]],
    ['not an object', undefined, ['picture must be an object { viewId, resource, type, alt, source }']],
  ])('a declaration with %s is refused in the def door\'s words, and draws nothing else', (_case, picture, sentences) => {
    const { el, bound } = mountPicture(picture, { micrograph: PNG_BYTES });
    bound.update(stateOf());
    expect(said(el)).toEqual(sentences);
    expect([el.querySelector('img'), el.querySelector('figcaption'), alt(el)]).toEqual([null, null, null]);
    expect(urls.create).not.toHaveBeenCalled();
  });

  it('a picture declared for another view is refused, and none of its words are shown under this one', () => {
    const { el, bound } = mountPicture({ ...PICTURE, viewId: 'other' }, { micrograph: PNG_BYTES });
    bound.update(stateOf());
    expect(said(el)).toEqual(['picture is declared for view "other", and this view is "cell" — hand each view its own picture']);
    expect([alt(el), el.querySelector('figcaption')]).toEqual([null, null]);
  });

  it('bytes not offered: says how to offer them, and keeps the text alternative and the credit; offering them draws', async () => {
    const offers: (Readonly<Record<string, RenderResource>> | undefined)[] = [undefined, {}, { logo: PNG_BYTES }];
    for (const resources of offers) {
      const { el, bound } = mountPicture(PICTURE, resources);
      bound.update(stateOf());
      expect(said(el)).toEqual(['resource "micrograph" was not handed to view "cell" at mount — pass dashboard.resource("micrograph") in bindRenderer\'s resources']);
      expect(alt(el)).toBe(`What it shows: ${PICTURE.alt}`);
      expect(caption(el)).toEqual([PICTURE.source]); // no version: no bytes were handed over to have one
    }
    // the advice, followed
    const { dashboard, mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG }));
    expect(dashboard.resource('micrograph')).toBeDefined();
    const followed = mount();
    followed.bound.update(stateOf());
    expect([said(followed.el), followed.el.querySelector('img')?.alt]).toEqual([[], PICTURE.alt]);
  });

  it('a png handed over as text is refused in the def door\'s format sentence, with the version it refused', () => {
    const { el, bound } = mountPicture(PICTURE, { micrograph: { format: 'text', body: 'x', version: 'v9', retrievedAt: 't9' } });
    bound.update(stateOf());
    expect(said(el)).toEqual(['a png is a binary file and lands as bytes — resource "micrograph" lands as text; declare its format as bytes']);
    expect(caption(el)).toEqual([PICTURE.source, 'resource "micrograph" · version v9 · read t9', '']);
  });

  it.each([
    ['empty', 'png', new Uint8Array(0), 'is empty at version', undefined],
    ['a jpeg declared png', 'png', JPEG, 'was declared a png, and its bytes are a jpeg file — declare type "jpeg", or point the resource at a png file', 'jpeg'],
    ['no picture declared png', 'png', new TextEncoder().encode('GIF89a'), 'was declared a png, and its bytes do not start like a png file — point the resource at a png file', undefined],
    ['a png declared svg', 'svg', PNG, 'was declared an svg, and its bytes are a png file — declare type "png", or point the resource at an svg file', 'png'],
    ['a text declared svg', 'svg', new TextEncoder().encode('<html></html>'), 'was declared an svg, and its bytes do not start like an svg file — point the resource at an svg file', undefined],
  ] as const)('bytes built through the def that are %s: said, with the alt text; the advice draws', async (_case, type, at, sentence, fix) => {
    const { dashboard, mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at }, { ...PICTURE, type }));
    const { el, bound } = mount();
    bound.update(stateOf());
    const version = dashboard.resources.micrograph!.version;
    expect(said(el)).toEqual([`resource "micrograph" ${sentence}${sentence.endsWith('version') ? ` ${version} — no bytes landed, so there is no picture to draw` : ''}`]);
    expect(alt(el)).toBe(`What it shows: ${PICTURE.alt}`);
    expect(el.querySelector('img')).toBeNull();
    expect(urls.create).not.toHaveBeenCalled();
    if (fix !== undefined) {
      const fixed = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at }, { ...PICTURE, type: fix }));
      const drawn = fixed.mount();
      drawn.bound.update(stateOf());
      expect([said(drawn.el), drawn.el.querySelector('img')?.alt]).toEqual([[], PICTURE.alt]);
    }
  });

  it('with no object URLs in this environment the panel says so, and keeps the alt text and the caption', async () => {
    urls.withdraw();
    const { mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG }));
    const { el, bound } = mount();
    bound.update(stateOf());
    expect(said(el)).toEqual(['this environment cannot make an object URL (URL.createObjectURL), so the picture cannot be drawn here — show this view in a browser']);
    expect(alt(el)).toBe(`What it shows: ${PICTURE.alt}`);
    expect(caption(el)[0]).toBe(PICTURE.source);
    bound.unmount(); // nothing was made, so nothing is revoked — and nothing throws
    expect(urls.revoked).toEqual([]);
  });
});
