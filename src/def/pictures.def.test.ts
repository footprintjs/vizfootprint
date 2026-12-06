/**
 * The def door for `pictures` — a view that draws a declared resource as an image.
 *
 * | case                                                   | today                     | after                                                        |
 * |--------------------------------------------------------|---------------------------|--------------------------------------------------------------|
 * | a picture with resource, type, alt and source          | refused: unknown key      | accepted, frozen on `dashboard.def`, covered by the revision |
 * | `alt` missing, empty, blank or not a string            | refused: unknown key      | refused, the sentence names `pictures[i].alt`                |
 * | `source` missing, empty, blank or not a string         | refused: unknown key      | refused, the sentence names `pictures[i].source`             |
 * | `alt` / `source` with no visible character (NBSP, ZWSP, BOM, NUL, controls) | accepted (review #187) | refused like an empty one                  |
 * | a picture view's capability with `canProbe: true` / `encodings` | accepted (review #187) | refused: a picture makes no selection              |
 * | a picture view's capability with `canProbe: false`     | accepted                  | accepted — it agrees with the picture                        |
 * | `pictures` not an array; an entry not an object        | refused: unknown key      | refused with the shape                                       |
 * | unknown key, empty viewId or resource, unknown type    | refused: unknown key      | refused, one sentence each                                   |
 * | a view no actor declares                               | refused: unknown key      | refused: declare it in actors                                |
 * | two pictures for one view                              | refused: unknown key      | refused: one picture per view                                |
 * | a picture view that also declares an encoding          | refused: unknown key      | refused: a picture binds no channel                          |
 * | a resource no declaration carries                      | refused: unknown key      | refused: declare it in resources                             |
 * | a png, jpeg or webp on a `text` resource               | refused: unknown key      | refused: declare its format as bytes                         |
 * | an svg on a `text` or `bytes` resource                 | refused: unknown key      | accepted                                                     |
 * | a malformed resource                                   | the resource's sentences  | the resource's sentences only, no second one for the picture |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, DashboardDefError, PICTURE_TYPES, pictureFormatRefusal, pictureProblems, validateDashboardDef } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import type { DashboardDef } from './index.js';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const PICTURE = { viewId: 'cell', resource: 'micrograph', type: 'png', alt: 'A dividing cell, stained blue', source: 'Example lab, 2026' };

/** The fixture with one more view, a resource, and the pictures given. */
function defWith(pictures: unknown, resources: unknown = { micrograph: { format: 'bytes', via: 'inline', at: PNG } }): DashboardDef {
  const base = makeDashboardDef();
  return { ...base, actors: { ...base.actors, cell: { actor: 'user', label: 'Micrograph' } }, resources, pictures } as DashboardDef;
}
const problemsOf = (pictures: unknown, resources?: unknown): string[] => validateDashboardDef(defWith(pictures, resources));

describe('the def door — pictures', () => {
  it('a picture with its resource, type, text and credit passes, is frozen on the dashboard, and is covered by the revision', () => {
    expect(problemsOf([PICTURE])).toEqual([]);
    const dashboard = buildDashboard(defWith([PICTURE]));
    expect(dashboard.def.pictures).toEqual([PICTURE]);
    expect(Object.isFrozen(dashboard.def.pictures![0])).toBe(true);
    // the words are data: a different text alternative is a different definition
    expect(buildDashboard(defWith([{ ...PICTURE, alt: 'A cell at rest' }])).revision).not.toBe(dashboard.revision);
    // a def that declares none is judged as before
    expect(validateDashboardDef(makeDashboardDef())).toEqual([]);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '   '],
    ['not a string', 7],
  ])('refuses a picture whose alt is %s, naming the path', (_case, alt) => {
    expect(problemsOf([{ ...PICTURE, alt }])).toEqual([
      'pictures[0].alt is required: a text description of what the picture shows, read where it cannot be seen (the HTML alt text, WCAG 1.1.1)',
    ]);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '\n'],
    ['not a string', { by: 'x' }],
  ])('refuses a picture whose source is %s, naming the path', (_case, source) => {
    expect(problemsOf([{ ...PICTURE, source }])).toEqual(['pictures[0].source is required: who made the picture and where it comes from, printed under it']);
  });

  const INVISIBLE = [
    ['a no-break space', '\u00a0'],
    ['a zero-width space', '\u200b'],
    ['a byte-order mark and a word joiner', '\ufeff\u2060'],
    ['a NUL', '\u0000'],
    ['controls', '\u0007\u001b\u007f'],
    ['a direction mark between spaces', ' \u200e '],
    ['a lone surrogate', '\ud800'],
    ['a combining mark', '\u0301'],
    ['a combining grapheme joiner', '\u034f'],
    ['a variation selector', '\ufe0f'],
    ['a supplementary variation selector', '\u{e0100}'],
    ['a Hangul filler', '\u3164'],
    ['a Hangul choseong filler', '\u115f'],
    ['a halfwidth Hangul filler', '\uffa0'],
    ['a blank braille pattern', '\u2800'],
  ] as const;

  it.each(INVISIBLE)('refuses an alt of only %s, like an empty one', (_case, alt) => {
    expect(problemsOf([{ ...PICTURE, alt }])).toEqual([
      'pictures[0].alt is required: a text description of what the picture shows, read where it cannot be seen (the HTML alt text, WCAG 1.1.1)',
    ]);
  });

  it.each(INVISIBLE)('refuses a source of only %s, like an empty one', (_case, source) => {
    expect(problemsOf([{ ...PICTURE, source }])).toEqual(['pictures[0].source is required: who made the picture and where it comes from, printed under it']);
  });

  it('a visible character among invisible ones is enough', () => {
    expect(problemsOf([{ ...PICTURE, alt: '\u200bA cell\u200b', source: '\u00a0\u00a9 Lab' }])).toEqual([]);
  });

  it.each([
    ['a letter with a combining accent', 'e\u0301'],
    ['a Hangul syllable', '\ud55c'],
    ['a braille letter', '\u2801'],
    ['an emoji with its variation selector', '\u2764\ufe0f'],
  ] as const)('accepts an alt of %s', (_case, alt) => {
    expect(problemsOf([{ ...PICTURE, alt }])).toEqual([]);
  });

  it('a picture makes no selection: a capability for its view may not say it does', () => {
    const base = makeDashboardDef();
    const withCap = (cap: object): DashboardDef => ({ ...defWith([PICTURE]), capabilities: [...base.capabilities!, cap] }) as DashboardDef;
    expect(validateDashboardDef(withCap({ viewId: 'cell', canProbe: true }))).toEqual([
      'capabilities[1].canProbe is true for view "cell", which draws pictures[0] — a picture has no rows, so it makes no selection; declare canProbe: false or drop the entry',
    ]);
    expect(validateDashboardDef(withCap({ viewId: 'cell', canProbe: false, encodings: ['point'] }))).toEqual([
      'capabilities[1].encodings names selections for view "cell", which draws pictures[0] — a picture makes no selection; drop encodings',
    ]);
    expect(() => buildDashboard(withCap({ viewId: 'cell', canProbe: true, encodings: ['point'] }))).toThrow(/canProbe is true for view "cell"[\s\S]*encodings names selections for view "cell"/);
    // saying it makes none agrees with the picture, and stands
    expect(validateDashboardDef(withCap({ viewId: 'cell', canProbe: false, silentBecause: 'a photograph' }))).toEqual([]);
    // and no declared link may name it, at either end: it has no rows — said in the picture's words, not as a declared canProbe: false
    const linked = validateDashboardDef({ ...defWith([PICTURE]), links: [{ source: 'cell', kind: 'point', target: 'bar', response: 'filter' }, { source: 'bar', kind: 'point', target: 'cell', response: 'filter' }] });
    expect(linked).toEqual([
      'links[0].source "cell" draws a picture — it has no rows, so no edge can carry a selection to or from it',
      'links[1].target "cell" draws a picture — it has no rows, so no edge can carry a selection to or from it',
    ]);
    // a malformed capability entry is the capability door's to refuse, in its own words — the picture adds none
    for (const bad of [null, { canProbe: true }, { viewId: 7, canProbe: true }]) {
      const problems = validateDashboardDef({ ...defWith([PICTURE]), capabilities: [bad] } as unknown);
      expect(problems.length).toBeGreaterThan(0);
      expect(problems.filter((p) => p.includes('draws pictures'))).toEqual([]);
    }
    // a capability for another view is not the picture's to judge
    expect(validateDashboardDef(withCap({ viewId: 'bar', canProbe: true, encodings: ['point'] }))).toEqual([]);
  });

  it('the build door raises the same sentence as the def error', () => {
    const { alt: _alt, ...noAlt } = PICTURE;
    expect(() => buildDashboard(defWith([noAlt]))).toThrow(DashboardDefError);
    expect(() => buildDashboard(defWith([noAlt]))).toThrow(/pictures\[0\]\.alt is required/);
  });

  it('refuses a malformed list or entry with one sentence per fault', () => {
    expect(problemsOf('cell')).toEqual(['pictures, if present, must be an array of { viewId, resource, type, alt, source }']);
    expect(problemsOf([null])).toEqual(['pictures[0] must be an object { viewId, resource, type, alt, source }']);
    expect(problemsOf([{ ...PICTURE, width: 3 }])).toEqual(['pictures[0]: "width" is not a picture key']);
    expect(problemsOf([{ ...PICTURE, viewId: '' }])).toEqual(['pictures[0].viewId must be a non-empty string']);
    expect(problemsOf([{ ...PICTURE, resource: '' }])).toEqual(['pictures[0].resource must name a declared resource']);
    expect(problemsOf([{ ...PICTURE, type: 'gif' }])).toEqual(['pictures[0].type must be one of png|jpeg|webp|svg']);
    expect(PICTURE_TYPES).toEqual(['png', 'jpeg', 'webp', 'svg']);
  });

  it('judges a picture against the rest of the definition', () => {
    expect(problemsOf([{ ...PICTURE, viewId: 'nobody' }])).toEqual(['pictures[0].viewId "nobody" is not a declared view — declare it in actors']);
    expect(problemsOf([PICTURE, { ...PICTURE, alt: 'again' }])).toEqual(['pictures[1].viewId "cell" already draws pictures[0] — one picture per view']);
    expect(problemsOf([{ ...PICTURE, viewId: 'bar' }])).toEqual([
      'pictures[0].viewId "bar" also declares an encoding — a picture binds no channel; drop the encoding or draw the picture in a view of its own',
    ]);
    expect(problemsOf([{ ...PICTURE, resource: 'logo' }])).toEqual(['pictures[0].resource "logo" is not a declared resource — declare it in resources']);
    // an empty resource map, and an inherited name, are both "not declared"
    expect(problemsOf([PICTURE], {})).toEqual(['pictures[0].resource "micrograph" is not a declared resource — declare it in resources']);
    expect(problemsOf([{ ...PICTURE, resource: 'toString' }])).toEqual(['pictures[0].resource "toString" is not a declared resource — declare it in resources']);
    expect(problemsOf([{ ...PICTURE, viewId: 'constructor' }])).toEqual(['pictures[0].viewId "constructor" is not a declared view — declare it in actors']);
  });

  it('a def with no resources key, or a malformed actors map, still has every picture judged', () => {
    const { resources: _none, ...noResources } = defWith([PICTURE]);
    expect(validateDashboardDef(noResources)).toEqual(['pictures[0].resource "micrograph" is not a declared resource — declare it in resources']);
    const problems = validateDashboardDef({ ...defWith([PICTURE]), actors: 'cell' } as unknown);
    expect(problems).toContain('pictures[0].viewId "cell" is not a declared view — declare it in actors');
  });

  it.each(['png', 'jpeg', 'webp'])('a %s lands as bytes: on a text resource it is refused, and the advice draws', (type) => {
    const text = { micrograph: { format: 'text', via: 'inline', at: 'x' } };
    expect(problemsOf([{ ...PICTURE, type }], text)).toEqual([
      `pictures[0]: a ${type} is a binary file and lands as bytes — resource "micrograph" lands as text; declare its format as bytes`,
    ]);
    expect(problemsOf([{ ...PICTURE, type }])).toEqual([]);
  });

  it('an svg is text and may land either way; a malformed resource is said once, in its own words', () => {
    expect(problemsOf([{ ...PICTURE, type: 'svg' }], { micrograph: { format: 'text', via: 'inline', at: '<svg/>' } })).toEqual([]);
    expect(problemsOf([{ ...PICTURE, type: 'svg' }])).toEqual([]);
    expect(problemsOf([PICTURE], { micrograph: { format: 'csv', via: 'inline', at: 'x' } })).toEqual([
      'resources["micrograph"].format must be one of bytes|text — a resource lands as bytes, never as rows',
    ]);
    expect(problemsOf([PICTURE], { micrograph: 'png' })).toEqual(['resources["micrograph"] must be an object { format, via, at?, options? }']);
  });

  it('one owner: the rule for one entry names whatever path its caller gives', () => {
    expect(pictureProblems({ ...PICTURE, alt: '' }, 'picture')).toEqual([
      'picture.alt is required: a text description of what the picture shows, read where it cannot be seen (the HTML alt text, WCAG 1.1.1)',
    ]);
    expect(pictureFormatRefusal('svg', 'text', 'r')).toBeUndefined();
    expect(pictureFormatRefusal('webp', 'bytes', 'r')).toBeUndefined();
  });
});
