// @vitest-environment jsdom
/**
 * THE PICTURE PANEL, through the real path: def → `buildDashboard` → session and
 * store → `bindRenderer(imageRenderer({ picture: dashboard.def.pictures[0] }), el,
 * { resources: { micrograph: dashboard.resource('micrograph') } })` → `update`.
 *
 * | case                                                  | today                      | after                                                                   |
 * |-------------------------------------------------------|----------------------------|-------------------------------------------------------------------------|
 * | png, jpeg, webp bytes                                 | no picture kind            | `<figure>`: `<img alt draggable=false src="blob:…">`, the media type; revoked at unmount |
 * | an svg (bytes or text) carrying a script              | no picture kind            | `src` is a `data:image/svg+xml;base64,` URL, never `blob:`; no `<svg>`/`<script>` in the page |
 * | an svg where no object URL can be made; a large svg   | no picture kind            | still drawn; encoded whole                                               |
 * | the caption                                           | no picture kind            | one paragraph each: the source line, then `resource "…" · version … · read …` (`caption.test.ts`) |
 * | the box                                               | no picture kind            | exactly the host's size; the image `object-fit: contain` in what is left |
 * | the resource moved since (a real refresh)             | no picture kind            | "the resource has moved since: … was v1, now v2 — remount …"            |
 * | remounted after the move                              | no picture kind            | draws v2, says nothing about movement                                   |
 * | the held version is a 3.x stamp                       | no picture kind            | "named with the 3.x check, not comparable (not judged)"                 |
 * | hover or a selection pushed                           | no picture kind            | the same markup; no verb called                                         |
 * | a host asks it to navigate                            | no picture kind            | the typed `navigate-unsupported` gap (all capabilities false)           |
 * | theme tokens                                          | no picture kind            | set as CSS variables on the panel, dropped when the host drops them      |
 * | many updates, then unmount                            | no picture kind            | one object URL per mount, revoked at unmount; a later update is ignored  |
 * | the browser cannot decode the bytes                   | no picture kind            | the URL revoked; a sentence blaming nothing, the alt text, "could not be drawn" |
 * | refusals (bad declaration, missing bytes, wrong type) | no picture kind            | `imageRefusals.test.ts`                                                 |
 * | which bytes are which type                            | no picture kind            | `signature.test.ts`                                                     |
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RENDERER_PROTOCOL_VERSION } from '../types.js';
import { imageRenderer } from './imageRenderer.js';
import { readerDates, shortVersion } from './caption.js';
import { JPEG, PICTURE, PNG, SVG, WEBP, installObjectUrls, mountPicture, movingDashboard, openBuilt, openPicture, pictureDef, stateOf } from './image.coverage.helpers.js';

let urls: ReturnType<typeof installObjectUrls>;
beforeEach(() => {
  urls = installObjectUrls();
});
afterEach(() => {
  urls.uninstall();
  document.body.replaceChildren();
});

/** A blob's bytes, through jsdom's FileReader (its Blob has no arrayBuffer). */
const bytesOf = (blob: Blob): Promise<Uint8Array> =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
const img = (el: Element): HTMLImageElement => el.querySelector('figure img') as HTMLImageElement;

describe('the picture panel draws a declared resource', () => {
  it.each([
    ['png', { format: 'bytes', via: 'inline', at: PNG }, 'image/png'],
    ['jpeg', { format: 'bytes', via: 'inline', at: JPEG }, 'image/jpeg'],
    ['webp', { format: 'bytes', via: 'inline', at: WEBP }, 'image/webp'],
  ] as const)('a %s is an <img> of an object URL (blob:) with its media type, its alt and its caption', async (type, resource, mediaType) => {
    const { dashboard, mount } = await openPicture(pictureDef(resource, { ...PICTURE, type }));
    const { el, bound } = mount();
    bound.update(stateOf());
    const image = img(el);
    expect([image.alt, image.draggable]).toEqual([PICTURE.alt, false]);
    expect(image.getAttribute('src')).toBe('blob:test/1');
    expect(urls.made).toHaveLength(1);
    expect(urls.made[0]!.type).toBe(mediaType);
    // the blob holds exactly the bytes the dashboard handed out
    expect([...(await bytesOf(urls.made[0]!))]).toEqual([...(dashboard.resource('micrograph')!.body as Uint8Array)]);
    const version = dashboard.resources.micrograph!;
    expect([...el.querySelectorAll('figcaption > p')].map((s) => s.textContent)).toEqual([
      PICTURE.source,
      `resource "micrograph" · version ${shortVersion(version.version)} · read ${readerDates().format(Date.parse(version.retrievedAt))}`,
      '',
    ]);
    expect(el.querySelector('.vzf-chart-refusal')).toBeNull();
    // an object URL is let go with its panel
    bound.unmount();
    expect(urls.revoked).toEqual(['blob:test/1']);
  });

  it.each([
    ['bytes', { format: 'bytes', via: 'inline', at: new TextEncoder().encode(SVG) }],
    ['text', { format: 'text', via: 'inline', at: SVG }],
  ] as const)('SECURITY: an svg landed as %s is drawn from a data: URL, never a same-origin blob:, so its script cannot run in the page', async (_format, resource) => {
    const { mount } = await openPicture(pictureDef(resource, { ...PICTURE, type: 'svg' }));
    const { el, bound } = mount();
    bound.update(stateOf());
    const image = img(el);
    const src = image.getAttribute('src')!;
    expect(src.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(src).not.toMatch(/^blob:/);
    expect(urls.create).not.toHaveBeenCalled();
    // the data: URL carries exactly the file, byte for byte
    expect(new TextDecoder().decode(Uint8Array.from(atob(src.slice('data:image/svg+xml;base64,'.length)), (c) => c.charCodeAt(0)))).toBe(SVG);
    expect([image.alt, image.draggable]).toEqual([PICTURE.alt, false]);
    // never markup of its own: an SVG enters the page only as an image
    expect(el.querySelector('svg, script, object, iframe, embed')).toBeNull();
    bound.unmount();
    expect(urls.revoked).toEqual([]); // a data: URL has nothing to revoke
  });

  it('an svg needs no object URL, so it still draws where the environment cannot make one', async () => {
    urls.withdraw();
    const { mount } = await openPicture(pictureDef({ format: 'text', via: 'inline', at: SVG }, { ...PICTURE, type: 'svg' }));
    const { el, bound } = mount();
    bound.update(stateOf());
    expect(img(el).getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it('a large svg is encoded whole, past one chunk of the base64 encoder', () => {
    const big = `<svg xmlns="http://www.w3.org/2000/svg"><desc>${'x'.repeat(100_000)}</desc></svg>`;
    const { el, bound } = mountPicture({ ...PICTURE, type: 'svg' }, { micrograph: { format: 'text', body: big, version: 'v1', retrievedAt: 't1' } });
    bound.update(stateOf());
    expect(atob(img(el).getAttribute('src')!.split(',')[1]!)).toBe(big);
  });

  it('fits the box the host gives: the panel is exactly its size, and the image is contained in what the caption leaves', async () => {
    const { mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG }));
    const { el, bound } = mount();
    bound.update(stateOf());
    const panel = el.querySelector('[data-vzf="picture"]') as HTMLElement;
    expect([panel.style.width, panel.style.height, panel.style.overflow, panel.style.boxSizing]).toEqual(['320px', '200px', 'hidden', 'border-box']);
    expect([img(el).style.width, img(el).style.height, img(el).style.objectFit]).toEqual(['100%', '100%', 'contain']);
    const box = el.querySelector('.vzf-picture-box') as HTMLElement;
    expect([box.style.minHeight, box.style.overflow]).toEqual(['0', 'hidden']);
    bound.update(stateOf(null, {}, { width: 90, height: 60 }));
    expect([panel.style.width, panel.style.height]).toEqual(['90px', '60px']);
  });

  it('says when the resource has moved since it was drawn — after a real refresh — and a remount draws the new bytes', async () => {
    const dashboard = await movingDashboard([PNG, PNG.slice()]);
    const { store, mount } = await openBuilt(dashboard);
    const first = mount();
    first.bound.update(stateOf());
    const moved = (el: Element): string => el.querySelector('.vzf-picture-moved')!.textContent!;
    expect(moved(first.el)).toBe('');
    expect(first.el.querySelector('.vzf-picture-version')!.textContent).toBe('resource "micrograph" · version v1 · read t1');

    expect((await dashboard.refresh(['micrograph'])).resources!.micrograph).toMatchObject({ changed: true, from: 'v1', to: 'v2' });
    await store.refresh();
    first.bound.update(stateOf());
    expect(moved(first.el)).toBe('the resource has moved since: "micrograph" was v1, now v2 — remount this view to draw it');
    // still the bytes it drew, under the version it drew
    expect(first.el.querySelector('.vzf-picture-version')!.textContent).toBe('resource "micrograph" · version v1 · read t1');

    first.bound.unmount();
    const second = mount();
    second.bound.update(stateOf());
    expect(second.el.querySelector('.vzf-picture-version')!.textContent).toBe('resource "micrograph" · version v2 · read t2');
    expect(moved(second.el)).toBe('');
  });

  it('a held version written by 3.x is not compared, and says so in the commit log\'s words', () => {
    const resource = { format: 'bytes', body: PNG, version: 'etag:"a"', retrievedAt: 'now' } as const;
    const { el, bound } = mountPicture(PICTURE, { micrograph: resource }, () => 'hash:0123abcd');
    bound.update(stateOf());
    expect(el.querySelector('.vzf-picture-moved')!.textContent).toBe('Resource micrograph: named with the 3.x check, not comparable (not judged)');
    // a renderer given no way to ask says nothing about movement
    const quiet = mountPicture(PICTURE, { micrograph: resource });
    quiet.bound.update(stateOf());
    expect(quiet.el.querySelector('.vzf-picture-moved')!.textContent).toBe('');
  });

  it('speaks no act: hover and a selection change nothing, no verb is called, and a navigate is the typed gap', async () => {
    const { mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG }));
    const { el, bound, callbacks } = mount();
    expect(bound.capabilities).toEqual({ canBrush: false, canPointSelect: false, canHighlight: false, canReencode: false, canPanZoom: false, emissionKinds: [] });
    bound.update(stateOf());
    const before = el.innerHTML;
    bound.update({ ...stateOf(['r1']), selection: { clauses: new Map([['other', { kind: 'point', field: 'v', value: 1, predicate: () => false }]]), resolve: 'intersect', selfClauseId: 'cell' } });
    expect(el.innerHTML).toBe(before);
    img(el).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    img(el).dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    for (const verb of [callbacks.emit, callbacks.hover, callbacks.reencodeRequest, callbacks.navigate]) expect(verb).not.toHaveBeenCalled();
    expect(bound.navigate({ x: [0, 1] })).toMatchObject({ ok: false, gap: { code: 'navigate-unsupported' } });
  });

  it('wears the host\'s theme tokens as CSS variables, and drops one the host drops', async () => {
    const { mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG }));
    const { el, bound } = mount();
    const panel = (): HTMLElement => el.querySelector('[data-vzf="picture"]') as HTMLElement;
    bound.update(stateOf(null, { '--vzf-fg': '#111', '--vzf-bg': '#fff' }));
    expect([panel().style.getPropertyValue('--vzf-fg'), panel().style.getPropertyValue('--vzf-bg')]).toEqual(['#111', '#fff']);
    bound.update(stateOf(null, { '--vzf-fg': '#222' }));
    expect([panel().style.getPropertyValue('--vzf-fg'), panel().style.getPropertyValue('--vzf-bg')]).toEqual(['#222', '']);
  });

  it('makes one object URL per mount, whatever the updates, and revokes it at unmount', async () => {
    const { mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG }));
    const { el, bound } = mount();
    for (let i = 0; i < 5; i++) bound.update(stateOf());
    const image = img(el);
    expect(urls.create).toHaveBeenCalledTimes(1);
    bound.update(stateOf(['r1']));
    expect(img(el)).toBe(image); // the same element: an update never reloads the picture
    bound.unmount();
    expect(urls.revoked).toEqual(['blob:test/1']);
    expect(el.childElementCount).toBe(0);
    bound.update(stateOf()); // after unmount: nothing drawn, nothing made
    image.dispatchEvent(new Event('error')); // nor by a load that ends late
    expect(el.childElementCount).toBe(0);
    expect(urls.create).toHaveBeenCalledTimes(1);
    expect(urls.revoked).toEqual(['blob:test/1']);
  });

  it('when the browser cannot decode the bytes, the URL is revoked and the panel says so, with the alt text and the caption', async () => {
    const { mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG.slice(0, 8) }));
    const { el, bound } = mount();
    bound.update(stateOf());
    const drawn = el.querySelector('figcaption .vzf-picture-version')!.textContent!;
    expect(drawn).toMatch(/^resource "micrograph" · version \S+ · read .+$/);
    img(el).dispatchEvent(new Event('error'));
    expect(urls.revoked).toEqual(['blob:test/1']);
    expect(img(el)).toBeNull();
    // the browser gives no reason, so none is invented: the file is not blamed
    expect(el.querySelector('.vzf-chart-refusal')!.textContent).toBe(
      'the browser did not draw resource "micrograph" as a png and gave no reason; its bytes start like a png file — check that the file opens in an image viewer',
    );
    expect(el.querySelector('.vzf-picture-alt')!.textContent).toBe(`What it shows: ${PICTURE.alt}`);
    expect(el.querySelector('figcaption .vzf-picture-source')!.textContent).toBe(PICTURE.source);
    // before the failure the caption credited a drawn picture; after it, it says which version could not be drawn
    expect(el.querySelector('figcaption .vzf-picture-version')!.textContent).toBe(`${drawn.replace(' · read', ' could not be drawn · read')} — the reason is said above`);
    bound.unmount();
    expect(urls.revoked).toEqual(['blob:test/1']); // revoked once, never twice
  });

  it('a host may mount it without bindRenderer: the hello is the protocol\'s, with no transforms', () => {
    const el = document.createElement('div');
    const mounted = imageRenderer({ picture: { ...PICTURE } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'cell', callbacks: { emit() {}, hover() {}, reencodeRequest() {}, navigate() {} } });
    expect(mounted.hello).toMatchObject({ protocolVersion: RENDERER_PROTOCOL_VERSION, transforms: [] });
    mounted.update(stateOf());
    expect(el.querySelector('.vzf-chart-refusal')!.textContent).toBe('resource "micrograph" was not handed to view "cell" at mount — pass dashboard.resource("micrograph") in bindRenderer\'s resources');
  });
});
