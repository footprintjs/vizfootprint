// @vitest-environment jsdom
/**
 * THE PICTURE'S CAPTION, readable: the source sentence and the provenance line are separate
 * paragraphs, styled as a caption, and the provenance keeps everything it held while a reader reads
 * it in words. A content hash is shown by its first 8 hex digits (abbreviated as Git abbreviates a
 * commit) with the whole value in `title` and `data-version`; the read time is said in the reader's
 * locale, to the minute, with its zone (`Intl.DateTimeFormat`), inside HTML's `<time datetime>`,
 * which keeps the ISO text as given.
 *
 * | case                                                  | before                                                             | after                                                                              |
 * |-------------------------------------------------------|--------------------------------------------------------------------|------------------------------------------------------------------------------------|
 * | the source and the provenance                         | two `<span>`s, no separator: `…a real place.resource "sketch" · …` | one `<p>` per line (source, version, moved), no margin; so the name reads them apart |
 * | a content-hash version (`resource-sha256:` + 64 hex)  | the 64 hex digits in full                                          | `resource-sha256:4faf1a2b…`, the whole value in `title` and `data-version`         |
 * | a version with no hash (`v1`, `etag:"a"`, a 3.x stamp) | as given                                                           | as given, in `data-version`; no `title`                                            |
 * | an ISO instant with its zone (Z or ±hh:mm)            | the ISO text                                                       | `6 Dec 2026, 16:51 UTC` in the reader's locale, in `<time datetime="…ISO…">`       |
 * | a read time that is not an ISO instant (`t1`, `now`, `Dec 6 2026`, no zone) | as given                                     | as given, no `<time>` (a text naming no one instant is never guessed)              |
 * | an ISO shape naming no instant (30 February, 24:00, zone +25:00) | as given                                                | as given, no `<time>` (`Date.parse` would roll it to another day)                  |
 * | nothing drawn (refused, not decoded)                  | `… could not be drawn · read … — the reason is said above`         | the same words, the same pieces                                                    |
 * | the moved line                                        | a third run-on `<span role=status>`                                | its own `<p role=status>`                                                          |
 * | the stylesheet                                        | no caption rule                                                    | small, soft ink; the version and moved lines smaller                               |
 * | the img's alt                                         | the declared alt                                                   | unchanged                                                                          |
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provenanceWords, readerDates, shortVersion, type ProvenancePiece } from './caption.js';
import { PICTURE, PNG, installObjectUrls, mountPicture, openPicture, pictureDef, stateOf } from './image.coverage.helpers.js';

const HASH = 'resource-sha256:4faf1a2b9c8d7e6f00112233445566778899aabbccddeeff0011223344556677';
const ISO = '2026-12-06T16:51:10.646Z';
const UTC_GB = readerDates('en-GB', 'UTC');

let urls: ReturnType<typeof installObjectUrls>;
beforeEach(() => {
  urls = installObjectUrls();
});
afterEach(() => {
  urls.uninstall();
  document.body.innerHTML = '';
});

const lines = (el: Element): Element[] => [...el.querySelectorAll('figcaption > *')];
const words = (pieces: readonly ProvenancePiece[]): string => pieces.map((p) => ('text' in p ? p.text : 'version' in p ? p.version : p.time)).join('');

describe('the caption, drawn', () => {
  it('puts the source, the version line and the moved line in paragraphs of their own, with no paragraph margin', () => {
    const { el, bound } = mountPicture(PICTURE, { micrograph: { format: 'bytes', body: PNG, version: HASH, retrievedAt: ISO } });
    bound.update(stateOf());
    expect(lines(el).map((line) => [line.tagName.toLowerCase(), line.className, (line as HTMLElement).style.margin])).toEqual([
      ['p', 'vzf-picture-source', '0px'],
      ['p', 'vzf-picture-version', '0px'],
      ['p', 'vzf-picture-moved', '0px'],
    ]);
    expect(lines(el)[2]!.getAttribute('role')).toBe('status');
    expect(lines(el)[0]!.textContent).toBe(PICTURE.source);
    // the img's own name is untouched
    expect(el.querySelector('img')!.alt).toBe(PICTURE.alt);
  });

  it('shows a hash short, keeping the whole value in its title and data attribute, and the read time in the reader\'s words in a <time datetime>', () => {
    const { el, bound } = mountPicture(PICTURE, { micrograph: { format: 'bytes', body: PNG, version: HASH, retrievedAt: ISO } });
    bound.update(stateOf());
    const hash = el.querySelector('.vzf-picture-version .vzf-picture-hash') as HTMLElement;
    expect([hash.textContent, hash.title, hash.dataset.version]).toEqual(['resource-sha256:4faf1a2b…', HASH, HASH]);
    const time = el.querySelector('.vzf-picture-version time')!;
    expect([time.getAttribute('datetime'), time.textContent]).toEqual([ISO, readerDates().format(Date.parse(ISO))]);
    expect(el.querySelector('.vzf-picture-version')!.textContent).toBe(`resource "micrograph" · version resource-sha256:4faf1a2b… · read ${readerDates().format(Date.parse(ISO))}`);
  });

  it('keeps a version with no hash and a read time naming no instant as given', () => {
    const { el, bound } = mountPicture(PICTURE, { micrograph: { format: 'bytes', body: PNG, version: 'v1', retrievedAt: 't1' } });
    bound.update(stateOf());
    const hash = el.querySelector('.vzf-picture-hash') as HTMLElement;
    expect([hash.textContent, hash.hasAttribute('title'), hash.dataset.version]).toEqual(['v1', false, 'v1']);
    expect(el.querySelector('time')).toBeNull();
    expect(el.querySelector('.vzf-picture-version')!.textContent).toBe('resource "micrograph" · version v1 · read t1');
  });

  it('through the real path, a dashboard\'s own inline resource: its sha-256 version short and its read time in words', async () => {
    const { dashboard, mount } = await openPicture(pictureDef({ format: 'bytes', via: 'inline', at: PNG }));
    const { el, bound } = mount();
    bound.update(stateOf());
    const held = dashboard.resources.micrograph!;
    expect(held.version).toMatch(/^resource-sha256:[0-9a-f]{64}$/);
    expect((el.querySelector('.vzf-picture-hash') as HTMLElement).dataset.version).toBe(held.version);
    expect(el.querySelector('.vzf-picture-hash')!.textContent).toBe(`${held.version.slice(0, 'resource-sha256:'.length + 8)}…`);
    expect(el.querySelector('time')!.getAttribute('datetime')).toBe(held.retrievedAt);
  });
});

describe('shortVersion', () => {
  it.each([
    [HASH, 'resource-sha256:4faf1a2b…'],
    ['inline-sha256:' + 'AB'.repeat(32), 'inline-sha256:ABABABAB…'],
    ['0123456789abcdef', '01234567…'],
    ['0123456789abcde', '0123456789abcde'],
    ['inline:12-1a2b3c4d', 'inline:12-1a2b3c4d'],
    ['v1', 'v1'],
    ['etag:"a"', 'etag:"a"'],
  ])('%s → %s', (version, shown) => {
    expect(shortVersion(version)).toBe(shown);
  });
});

describe('provenanceWords', () => {
  const resource = (version: string, retrievedAt: string) => ({ format: 'bytes', body: PNG, version, retrievedAt }) as const;

  it('gives the drawn line as words, the version and the read time', () => {
    expect(provenanceWords('micrograph', resource(HASH, ISO), true, UTC_GB)).toEqual([
      { text: 'resource "micrograph" · version ' },
      { version: 'resource-sha256:4faf1a2b…', full: HASH },
      { text: ' · read ' },
      { time: '6 Dec 2026, 16:51 UTC', datetime: ISO },
    ]);
  });

  it('gives the not-drawn line in the same pieces', () => {
    expect(words(provenanceWords('micrograph', resource(HASH, ISO), false, UTC_GB))).toBe('resource "micrograph" · version resource-sha256:4faf1a2b… could not be drawn · read 6 Dec 2026, 16:51 UTC — the reason is said above');
  });

  it.each([
    ['2026-12-06T16:51Z', '6 Dec 2026, 16:51 UTC'],
    ['2026-12-06T16:51:10Z', '6 Dec 2026, 16:51 UTC'],
    ['2026-12-06T22:21:10+05:30', '6 Dec 2026, 16:51 UTC'],
    ['2028-02-29T00:00:00Z', '29 Feb 2028, 00:00 UTC'],
  ])('says the ISO instant %s in the reader\'s words', (iso, said) => {
    expect(provenanceWords('m', resource('v1', iso), true, UTC_GB)[3]).toEqual({ time: said, datetime: iso });
  });

  it.each([
    ['t1'],
    ['now'],
    ['Dec 6 2026'],
    ['2026-12-06'],
    ['2026-12-06T16:51:10'],
    ['2026-02-30T00:00:00Z'],
    ['2027-02-29T00:00:00Z'],
    ['2026-12-06T24:00:00Z'],
    ['2026-12-06T16:60:00Z'],
    ['2026-12-06T16:51:60Z'],
    ['2026-13-01T00:00:00Z'],
    ['2026-12-06T16:51:10+25:00'],
    ['2026-12-06T16:51:10+05:60'],
  ])('keeps %s as given, naming no instant', (given) => {
    expect(provenanceWords('m', resource('v1', given), true, UTC_GB)[3]).toEqual({ text: given });
  });

  it('writes the read time in the reader\'s locale and zone when none is fixed', () => {
    expect(readerDates().resolvedOptions().locale).toBe(new Intl.DateTimeFormat().resolvedOptions().locale);
    expect(readerDates('en-US', 'America/New_York').format(Date.parse(ISO))).toBe('Dec 6, 2026, 11:51 AM EST');
  });
});

describe('the stylesheet', () => {
  it('styles the caption as a caption: small, in soft ink', () => {
    const css = readFileSync(process.cwd().endsWith('/ui') ? 'src/styles.css' : 'ui/src/styles.css', 'utf8');
    expect(/\.vzf-picture-caption \{[^}]*font-size: 12px;[^}]*color: var\(--vzf-ink-soft\);/.test(css)).toBe(true);
  });
});
