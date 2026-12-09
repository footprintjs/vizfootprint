// @vitest-environment jsdom
/**
 * PROTOCOL 2.2 — `RenderState.hoverPartly`: rows hovered only IN PART, drawn by
 * the first-party renderers through the hover owner (`hoverPort`), plain view
 * and frame alike. The rows are in `hover.coverage.helpers.ts` (East = r1 r2 r3;
 * scatter one point per row; bins 0–2 = r1 r2).
 *
 * | case | before (2.1) | after (2.2) |
 * |---|---|---|
 * | a bar of three rows, r1 in part, r2 r3 whole | `hover` held r2 r3 alone: `some`, "2 of 3 rows hovered" — r1 counted as not hovered | `some`, "3 of 3 rows hovered, 1 of them only in part" |
 * | a point whose one row is in part | dark (its row was not in `hover`) | `some`, "hovered only in part" — never `all` |
 * | a line dot (r1 r2) with r1 in part | dark | `some`, "2 of 2 rows hovered, 1 of them only in part"; its path `some` |
 * | a bin (r1 r2) with r1 in part, r2 whole | `some`, "1 of 2 rows hovered" | `some`, "2 of 2 rows hovered, 1 of them only in part" |
 * | a frame's layers | each layer read `hover` alone | each layer reads the frame's one `hoverPartly` too |
 * | `hoverPartly` absent, `null` or `[]` | — | the markup of a 2.1 host, to the byte |
 * | the protocol version | 2.1 | 2.2 (a minor: a 2.1 renderer still binds and ignores the field) |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { layeredRenderer } from './renderers.js';
import { ENCODINGS, RENDERERS, mount, openDashboard, spies, stackState, stateOf, viewRows, type Kind } from './hover.coverage.helpers.js';
import { RENDERER_PROTOCOL_VERSION, type RenderState } from './types.js';

afterEach(() => {
  document.body.replaceChildren();
});

const DRAWN: Readonly<Record<Kind, string>> = { scatter: 'circle.vzf-dot', line: 'path.vzf-line-path, circle.vzf-line-dot', bars: '.vzf-barrect', hist: '.vzf-histbar' };
const NAMED: Readonly<Record<Kind, string>> = { scatter: 'circle.vzf-dot > title', line: 'circle.vzf-line-dot > title', bars: '.vzf-barrect', hist: '.vzf-hist-hit' };
const shown = (el: HTMLElement, kind: Kind): string[] => [...el.querySelectorAll(DRAWN[kind])].map((m) => m.getAttribute('data-hovered') ?? '-');
const said = (el: HTMLElement, kind: Kind): string => {
  const m = el.querySelector(NAMED[kind])!;
  const name = m.tagName === 'title' ? m.textContent! : m.getAttribute('aria-label')!;
  return /(?:·|—) ([^·—]*hovered[^·—]*)$/.exec(name)?.[1] ?? '';
};

async function view(kind: Kind) {
  const { session } = await openDashboard(false);
  const rows = (await viewRows(session))[kind];
  const v = mount(RENDERERS[kind](), kind, spies());
  const paint = (hover: readonly string[] | null, extra: Partial<RenderState> = {}): string => {
    v.mounted.update(stateOf(kind, rows, ENCODINGS[kind], hover, extra));
    return v.el.innerHTML;
  };
  return { el: v.el, paint };
}

describe('RenderState.hoverPartly — rows hovered in part, drawn `some`', () => {
  it.each([
    ['bars', ['r2', 'r3'], ['r1'], ['some', '-', '-'], '3 of 3 rows hovered, 1 of them only in part'],
    ['scatter', [], ['r1'], ['some', '-', '-', '-', '-', '-'], 'hovered only in part'],
    ['line', [], ['r1', 'r2'], ['some', 'some', '-', '-', '-', '-', '-'], '2 of 2 rows hovered, 2 of them only in part'],
    ['line', ['r2'], ['r1'], ['some', 'some', '-', '-', '-', '-', '-'], '2 of 2 rows hovered, 1 of them only in part'],
    ['hist', ['r2'], ['r1'], ['some', '-', '-'], '2 of 2 rows hovered, 1 of them only in part'],
  ] as const)('%s: whole %j, in part %j', async (kind, whole, partly, marks, words) => {
    const { el, paint } = await view(kind);
    paint(whole, { hoverPartly: partly });
    expect(shown(el, kind)).toEqual(marks);
    expect(said(el, kind)).toBe(words);
  });

  it.each(['bars', 'scatter', 'line', 'hist'] as const)('%s: hoverPartly absent, null or [] draws what a 2.1 host draws, to the byte', async (kind) => {
    const { paint } = await view(kind);
    const before = paint(['r2']);
    expect([paint(['r2'], { hoverPartly: null }), paint(['r2'], { hoverPartly: [] })]).toEqual([before, before]);
  });

  it('a frame: every layer reads the frame’s one hoverPartly', async () => {
    const { session, store } = await openDashboard(false);
    const { layers, frame } = await stackState(session, store);
    const { el, mounted } = mount(layeredRenderer({ layers: { pts: { kind: 'point' }, trend: { kind: 'line' } } }), 'stack', spies(), { pts: spies(), trend: spies() });
    mounted.update(stateOf('stack', [], {}, null, { layers, frame, hoverPartly: ['r1'] }));
    expect([...el.querySelectorAll('[data-hovered]')].map((m) => `${m.getAttribute('class')}:${m.getAttribute('data-hovered')}`)).toEqual([
      'vzf-dot vzf-hovered:some',
      'vzf-line-path vzf-hovered:some',
      'vzf-line-dot vzf-hovered:some',
    ]);
  });

  it.each(['bars', 'scatter', 'line', 'hist'] as const)('%s: the renderer that draws hoverPartly says the protocol this build speaks', (kind) => {
    expect(mount(RENDERERS[kind](), 'v', spies()).mounted.hello.protocolVersion).toBe(RENDERER_PROTOCOL_VERSION);
  });
});
