// @vitest-environment jsdom
/**
 * THE SEQUENCE LOGO, FROM OUTSIDE: written and checked only through the
 * package's public exports (`vizfootprint/ui`, resolved to its built `dist`,
 * as an installed consumer resolves it), passing the layer port's own
 * conformance check, `checkLayerAdapter`.
 *
 * | case                                             | before (no logo)                         | after                                                     |
 * |--------------------------------------------------|------------------------------------------|-----------------------------------------------------------|
 * | four positions of DNA                            | refused: a sequence-logo owns its frame  | one stack per position, letters by information content    |
 * | a position all one letter / even over four       | —                                        | 2 bits / 0 bits tall                                      |
 * | a position summing to 1.009 (within tolerance)   | —                                        | divided by its sum first: 2 bits, never above the axis    |
 * | a position summing to 0.8                        | —                                        | not drawn; said in the frame's list                       |
 * | a position holding a letter outside the alphabet | —                                        | not drawn; said, naming the letter                        |
 * | a position with no row, or no frequencies        | —                                        | a gap: drawn empty, said                                  |
 * | a row with no whole-number position              | —                                        | not drawn; said                                           |
 * | a second row for a position                      | —                                        | the first draws; the second said                          |
 * | an alphabet missing, of one letter, or repeated  | —                                        | the spec refused in words                                 |
 * | each letter                                      | —                                        | the letter itself, in its colour                          |
 * | a host hover on a position                       | —                                        | outlined through the shared hover rule                    |
 * | `checkLayerAdapter` on three cases               | —                                        | every step holds                                          |
 */
import { describe, expect, it, vi } from 'vitest';
import { checkLayerAdapter, emptySelection, layeredRenderer, RENDERER_PROTOCOL_VERSION, type LayerConformanceCase, type RenderRow } from 'vizfootprint/ui';
import { logoPlan, logoWords, type LogoSpec } from './plan.js';
import { sequenceLogo } from './sequenceLogo.js';

const DNA = { kind: 'sequence-logo', alphabet: 'ACGT' };
const BIND = { x: 'position' };

/** A position of DNA, as a host hands it: its frequencies and its row id. */
const at = (position: number, frequencies: Readonly<Record<string, number | undefined>> | null): RenderRow => ({ position, frequencies, id: `p${String(position)}` });
const MOTIF: readonly RenderRow[] = [
  at(1, { A: 1 }),
  at(2, { A: 0.25, C: 0.25, G: 0.25, T: 0.25 }),
  at(3, { A: 0.1, C: 0.1, G: 0.7, T: 0.1 }),
  at(4, { C: 0.5, T: 0.5 }),
];

const specOf = (given: Readonly<Record<string, unknown>>): LogoSpec => {
  const checked = sequenceLogo.check(given as never);
  if ('refused' in checked) throw new Error(checked.refused);
  return checked.spec;
};

describe('the logo passes the layer port’s conformance check', () => {
  const cases: readonly LayerConformanceCase[] = [
    { name: 'motif', spec: DNA, rows: MOTIF, encodings: BIND, words: ['position 1 A on top, 2.00 bits', 'position 2 A, C, G and T tied, 0.00 bits', 'position 4 C and T tied, 1.00 bits'], hover: { keys: ['p3'], all: 1, some: 0 } },
    { name: 'gaps', spec: DNA, rows: [at(1, { A: 1 }), at(2, null), at(4, { G: 1 })], encodings: BIND, words: ['position 2 a gap', 'position 3 a gap'], cannotDraw: true },
    { name: 'refused', spec: DNA, rows: [at(1, { A: 0.8 }), at(2, { A: 0.5, N: 0.5 }), at(3, { T: 1 })], encodings: BIND, words: ['position 1 not drawn', 'position 2 not drawn'], cannotDraw: true },
  ];

  it('holds every step on three cases', async () => {
    const report = await checkLayerAdapter(sequenceLogo, cases);
    expect(report.steps.filter((step) => !step.ok)).toEqual([]);
    expect(report.ok).toBe(true);
  });
});

describe('information content, the WebLogo way', () => {
  it.each([
    { name: 'one letter only', frequencies: { A: 1 }, bits: 2, top: 'A' },
    { name: 'even over four', frequencies: { A: 0.25, C: 0.25, G: 0.25, T: 0.25 }, bits: 0, top: 'T' },
    { name: 'two letters, even', frequencies: { C: 0.5, T: 0.5 }, bits: 1, top: 'T' },
    { name: 'one letter at 0.7', frequencies: { A: 0.1, C: 0.1, G: 0.7, T: 0.1 }, bits: 2 - (0.7 * -Math.log2(0.7) + 3 * 0.1 * -Math.log2(0.1)), top: 'G' },
    // within the tolerance of 1, a row is divided by its sum first: never above log2(N)
    { name: 'one letter at 1.009', frequencies: { A: 1.009 }, bits: 2, top: 'A' },
    { name: 'two letters summing to 0.992', frequencies: { C: 0.496, T: 0.496 }, bits: 1, top: 'T' },
  ])('$name: $bits bits, $top on top', ({ frequencies, bits, top }) => {
    const [column] = logoPlan([at(1, frequencies)], BIND, specOf(DNA)).columns;
    expect(column && 'letters' in column).toBe(true);
    const drawn = column as Extract<typeof column, { letters: unknown }>;
    expect(drawn.bits).toBeCloseTo(bits, 10);
    expect(drawn.letters[drawn.letters.length - 1]!.letter).toBe(top);
    // each letter's share of the height is its frequency, and the shares sum to 1
    for (const one of drawn.letters) expect(one.bits).toBeCloseTo(one.frequency * bits, 10);
    expect(drawn.letters.reduce((sum, one) => sum + one.frequency, 0)).toBeCloseTo(1, 10);
  });
});

describe('what it cannot draw is said, never dropped', () => {
  it.each([
    { name: 'a sum of 0.8', rows: [at(1, { A: 0.8 })], says: 'position 1 is not drawn: its frequencies sum to 0.8, not 1.' },
    { name: 'a letter outside the alphabet', rows: [at(1, { A: 0.5, N: 0.5 })], says: 'position 1 is not drawn: it holds "N", outside the alphabet A, C, G, T.' },
    { name: 'a frequency below zero', rows: [at(1, { A: 1.5, C: -0.5 })], says: 'position 1 is not drawn: a frequency is not a number from 0 up.' },
    { name: 'frequencies that are not an object', rows: [{ position: 1, frequencies: 'ACGT' }], says: 'position 1 is not drawn: its "frequencies" is not an object of letter frequencies.' },
    { name: 'no frequencies', rows: [at(1, null)], says: 'position 1 has no frequencies: a gap, drawn empty.' },
    { name: 'a position with no row', rows: [at(1, { A: 1 }), at(3, { A: 1 })], says: 'position 2 has no row: a gap, drawn empty.' },
    { name: 'a position that is not a whole number', rows: [{ position: 1.5, frequencies: { A: 1 } }], says: 'row 1 is not drawn: its "position" is not a whole-number position.' },
    { name: 'a second row for a position', rows: [at(1, { A: 1 }), at(1, { C: 1 })], says: 'position 1 has a second row, which is not drawn.' },
  ])('$name', ({ rows, says }) => {
    expect(logoPlan(rows, BIND, specOf(DNA)).warnings).toEqual([says]);
  });

  it('with no x bound, it says to bind one', () => {
    expect(logoPlan(MOTIF.slice(0, 1), {}, specOf(DNA)).warnings).toEqual(['the logo binds no x: bind its position column on x.']);
  });

  it.each([
    { name: 'no alphabet', spec: { kind: 'sequence-logo' }, says: 'a sequence logo needs its alphabet: two or more single letters, such as "ACGT".' },
    { name: 'one letter', spec: { kind: 'sequence-logo', alphabet: 'A' }, says: 'a sequence logo needs its alphabet: two or more single letters, such as "ACGT".' },
    { name: 'a digit', spec: { kind: 'sequence-logo', alphabet: ['A', '1'] }, says: 'a sequence logo needs its alphabet: two or more single letters, such as "ACGT".' },
    { name: 'a letter twice', spec: { kind: 'sequence-logo', alphabet: 'ACCA' }, says: 'a sequence logo\'s alphabet names each letter once, and "ACCA" names C, A twice.' },
    { name: 'a colour that is not text', spec: { kind: 'sequence-logo', alphabet: 'AC', colors: { A: 1 } }, says: 'a sequence logo\'s colors map a letter to a colour, such as { A: "#109648" }.' },
  ])('the spec refused: $name', ({ spec, says }) => {
    expect(sequenceLogo.check(spec as never)).toEqual({ refused: says });
  });
});

describe('drawn through the frame', () => {
  function draw(rows: readonly RenderRow[], hover: readonly string[] | null = null, spec: Readonly<Record<string, unknown>> = DNA) {
    const el = document.createElement('div');
    document.body.append(el);
    const callbacks = { emit: vi.fn(), hover: () => {}, navigate: () => {}, reencodeRequest: () => {} };
    const mounted = layeredRenderer({ layers: { logo: spec as never }, adapters: [sequenceLogo] }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks });
    mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover, theme: {}, size: { width: 480, height: 320 }, layers: [{ layerId: 'logo', table: 't', rows, encodings: BIND }] });
    return { el, emit: callbacks.emit, close: () => { mounted.unmount(); el.remove(); } };
  }

  it('offers the same action by pointer, Enter and Space, once per press', () => {
    const { el, emit, close } = draw(MOTIF);
    const buttons = el.querySelectorAll<SVGGElement>('[role="button"][tabindex="0"]');
    expect(buttons).toHaveLength(4);
    const target = buttons[2]!;
    target.focus();
    expect(document.activeElement).toBe(target);
    const press = (key: string, repeat = false) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key, repeat, cancelable: true }));
    target.dispatchEvent(new MouseEvent('click'));
    expect(press('Enter')).toBe(false);
    expect(press(' ')).toBe(false);
    expect(press(' ', true)).toBe(false);
    expect(press('ArrowRight')).toBe(true);
    expect(emit).toHaveBeenCalledTimes(3);
    expect(emit.mock.calls[0]![0]).toMatchObject({ rawValue: 3 });
    expect(emit.mock.calls[1]).toEqual(emit.mock.calls[0]);
    expect(emit.mock.calls[2]).toEqual(emit.mock.calls[0]);
    close();
  });

  it('each letter is the letter itself in its colour, and the mount is named position by position', () => {
    const { el, close } = draw(MOTIF);
    const letters = [...el.querySelectorAll('.sequence-logo-letter')].map((text) => [text.textContent, text.getAttribute('fill')]);
    expect(letters).toEqual([
      ['A', '#109648'],
      ['A', '#109648'], ['C', '#255c99'], ['G', '#f7b32b'], ['T', '#d62839'],
      ['A', '#109648'], ['C', '#255c99'], ['T', '#d62839'], ['G', '#f7b32b'],
      ['C', '#255c99'], ['T', '#d62839'],
    ]);
    expect(el.querySelector('svg.vzf-layer-mount')!.getAttribute('aria-label')).toBe(logoWords(logoPlan(MOTIF, BIND, specOf(DNA)), specOf(DNA)));
    close();
  });

  it('a colour the spec names wins; a letter with none is grey', () => {
    const { el, close } = draw([{ position: 1, frequencies: { K: 0.5, R: 0.5 } }], null, { kind: 'sequence-logo', alphabet: 'KR', colors: { K: '#0000ff' } });
    expect([...el.querySelectorAll('.sequence-logo-letter')].map((text) => text.getAttribute('fill'))).toEqual(['#0000ff', '#5f6b7a']);
    close();
  });

  it('a host hover outlines its position, solid', () => {
    const { el, close } = draw(MOTIF, ['p3']);
    const hovered = [...el.querySelectorAll('[data-hovered]')];
    expect(hovered.map((node) => [node.getAttribute('data-position'), node.getAttribute('data-hovered')])).toEqual([['3', 'all']]);
    expect(hovered[0]!.getAttribute('aria-label')).toBe('position 3: G 70%, T 10%, C 10%, A 10%, 0.64 bits — hovered');
    close();
  });

  it('its warnings are in the frame’s list, not in the picture', () => {
    const { el, close } = draw([at(1, { A: 1 }), at(3, { A: 0.8 })]);
    const listed = [...el.querySelectorAll('.vzf-frame-warnings li')].map((li) => li.textContent);
    expect(listed).toEqual(['logo — position 2 has no row: a gap, drawn empty.', 'logo — position 3 is not drawn: its frequencies sum to 0.8, not 1.']);
    expect(el.querySelector('svg.vzf-layer-mount')!.textContent).not.toContain('not drawn');
    close();
  });
});
