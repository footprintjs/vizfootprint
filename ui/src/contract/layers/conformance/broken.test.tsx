// @vitest-environment jsdom
/**
 * THE CHECK CATCHES EACH BROKEN LAW, AND ONLY THAT ONE.
 *
 * `dots` below keeps every law: a plain-DOM layer, no React, that places one
 * `<circle>` per row, asks the shared hover owner whether each is hovered,
 * emits a point on a click and says a row it cannot draw. Each broken adapter
 * is `dots` with one thing wrong, and the check must fail exactly the step
 * that law belongs to, in a sentence that names what it did.
 *
 * | case                                          | before (no check)          | after                                             |
 * |-----------------------------------------------|----------------------------|---------------------------------------------------|
 * | a hook throws (check, facts, describe, mount, update, seriesKey), also only under a hover, as it clears, or once | a frame sentence nobody reads | `draws` fails with the frame's sentence; the check never throws |
 * | `check` refuses the case's spec               | —                          | `draws` fails with the refusal                    |
 * | no case                                       | —                          | `draws` fails: pass at least one case             |
 * | emits while drawn / on a pointer hover        | a commit nobody gestured   | `callbacks` fails                                 |
 * | emits a kind its facts do not declare, or a third key | the host's gap      | `callbacks` fails                                 |
 * | reports a value that is not a list of sentences (one JSON cannot print too) | dropped by the frame | `warnings` fails                  |
 * | warns on the console / draws its warning in its box | missed by the list    | `warnings` fails                                  |
 * | rows it cannot draw, said nowhere             | a silent drop              | `warnings` fails                                  |
 * | describe with no words                        | the layer refused          | `words` fails (not `draws`)                       |
 * | describe unstable / missing the case's words  | an untrue name             | `words` fails                                     |
 * | facts missing a field / naming an unbound channel | the layer refused      | `facts` fails (not `draws`)                       |
 * | facts unstable / capabilities depend on rows / extent unreadable / a stray kind | a wrong hello or axis | `facts` fails |
 * | its own hover attribute / "all" for a partial hover / a hover left standing | a host hover unseen, overstated or stale | `hover` fails |
 * | writes an attribute, a node or a text outside its `<g>` / leaves nodes or a listener / update ignores the rows | leaks, stale pictures | `lifecycle` fails |
 */
import { describe, expect, it } from 'vitest';
import type { LayerAdapter } from '../types.js';
import { CASES, dots, FACTS, idsOf, SVG } from './conformance.coverage.helpers.js';
import { checkLayerAdapter } from './index.js';
import type { LayerConformanceStepName } from './types.js';

const failing = (report: Awaited<ReturnType<typeof checkLayerAdapter>>) => report.steps.filter((step) => !step.ok);
const boom = (): never => {
  throw new Error('boom');
};

describe('an adapter that keeps every law', () => {
  it('passes every step, in words that count what was judged', async () => {
    const report = await checkLayerAdapter(dots(), CASES);
    expect(failing(report)).toEqual([]);
    expect(report.ok).toBe(true);
    expect(Object.fromEntries(report.steps.map((step) => [step.step, step.detail]))).toEqual({
      draws: '2 cases drew, and no hook threw',
      callbacks: 'on 2 cases, nothing acted while it was drawn or hovered, and a click on every element emitted 3 emissions, each of a kind its facts declare',
      warnings: "on 2 cases, every report was a list of sentences, none went to the console or into its box, and the one case holding a value it cannot draw was said in the frame's list",
      words: 'on 2 cases, its description was words, the same each time, held every word the case asked for, and named its mount',
      facts: 'on 2 cases, its facts were whole and stable, named channels it binds, and claimed the same capabilities without rows',
      hover: 'on one case, the host\'s hover reached the elements the case names through data-hovered, and cleared (not judged: "gap" names no hover)',
      lifecycle: 'on 2 cases, it drew only inside its <g>, an update drew what a fresh mount draws, and unmount left nothing behind',
    });
  });
});

/** One broken adapter per row: the one step it must fail, and words its sentence must hold. */
const BROKEN: readonly { readonly name: string; readonly step: LayerConformanceStepName; readonly adapter: LayerAdapter; readonly says: string }[] = [
  { name: 'mount throws', step: 'draws', adapter: dots({ mount: boom }), says: 'case "run": layer "run" is not drawn: the dot adapter\'s mount threw "boom".' },
  { name: 'update throws', step: 'draws', adapter: dots({ update: boom }), says: 'the dot adapter\'s update threw "boom"' },
  { name: 'check throws', step: 'draws', adapter: dots({ check: boom }), says: 'the dot adapter\'s check threw "boom"' },
  { name: 'facts throws', step: 'draws', adapter: dots({ facts: boom }), says: 'the dot adapter\'s facts threw "boom"' },
  { name: 'describe throws', step: 'draws', adapter: dots({ describe: boom }), says: 'the dot adapter\'s describe threw "boom"' },
  { name: 'seriesKey throws', step: 'draws', adapter: dots({ seriesKey: boom }), says: 'the dot adapter\'s seriesKey threw "boom"' },
  { name: 'update throws under the hover', step: 'draws', adapter: dots({ update: (d) => { if (d.hover !== null) boom(); } }), says: 'case "run": layer "run" is not drawn: the dot adapter\'s update threw "boom".' },
  { name: 'update throws as the hover clears', step: 'draws', adapter: (() => { let hovered = false; return dots({ update: (d) => { if (hovered && d.hover === null) boom(); hovered = d.hover !== null; } }); })(), says: 'case "run": layer "run" is not drawn: the dot adapter\'s update threw "boom".' },
  { name: 'describe throws once', step: 'draws', adapter: (() => { let n = 0; return dots({ describe: (rows) => { n += 1; if (n === 3) boom(); return `${String(rows.length)} dots`; } }); })(), says: 'case "run": layer "run" is not drawn: the dot adapter\'s describe threw "boom".' },
  { name: 'check refuses', step: 'draws', adapter: dots({ check: () => ({ refused: 'a dot needs a radius.' }) }), says: 'case "run": layer "run": a dot needs a radius.' },
  { name: 'emits while drawn', step: 'callbacks', adapter: dots({ paint: (_g, d) => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } }) }), says: 'it called emit while it was drawn' },
  { name: 'emits on a hover', step: 'callbacks', adapter: dots({ paint: (g, d) => g.firstElementChild?.addEventListener('pointerover', () => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } })) }), says: 'it called emit on a pointer hover — an act is a reader\'s gesture, and a hover is never recorded' },
  { name: 'navigates while drawn', step: 'callbacks', adapter: dots({ paint: (_g, d) => d.callbacks.navigate({ x: [0, 1] }) }), says: 'it called navigate while it was drawn' },
  { name: 'an undeclared kind', step: 'callbacks', adapter: dots({ click: (d) => d.callbacks.emit({ rawValue: [0, 1], encoding: { kind: 'interval', field: 'x' } }) }), says: 'it emitted a interval, which its facts do not declare in emissionKinds' },
  { name: 'a third key', step: 'callbacks', adapter: dots({ click: (d) => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' }, meta: 1 } as never) }), says: 'its emission carried "meta" — an emission carries only rawValue and encoding' },
  { name: 'a report that is not sentences', step: 'warnings', adapter: dots({ report: (c) => c.report('no y' as never) }), says: 'it reported "no y", which is not a list of sentences' },
  { name: 'a report JSON cannot print', step: 'warnings', adapter: dots({ report: (c) => c.report(Symbol('no y') as never) }), says: 'it reported Symbol(no y), which is not a list of sentences' },
  { name: 'a warning on the console', step: 'warnings', adapter: dots({ report: (_c, w) => w.forEach((one) => console.warn(one)) }), says: 'it wrote "the dot at x 4 has no number for y and is not drawn." to the console — a warning goes through context.report' },
  { name: 'a warning in its box', step: 'warnings', adapter: dots({ paint: (g, _d) => g.append(Object.assign(document.createElementNS(SVG, 'text'), { textContent: 'the dot at x 4 has no number for y and is not drawn.' })) }), says: 'it drew its warning "the dot at x 4 has no number for y and is not drawn." inside its own box' },
  { name: 'says nothing', step: 'warnings', adapter: dots({ report: (c) => c.report([]) }), says: 'case "gap": these rows hold a value it cannot draw, and the frame\'s warning list says nothing for it' },
  { name: 'no words', step: 'words', adapter: dots({ describe: () => '  ' }), says: 'describe gives no words' },
  { name: 'unstable words', step: 'words', adapter: (() => { let n = 0; return dots({ describe: () => `call ${String((n += 1))}` }); })(), says: 'describe gave two different answers for the same layer' },
  { name: 'a mount named otherwise', step: 'words', adapter: (() => { let n = 0; return dots({ describe: () => `call ${String((n += 1))}` }); })(), says: 'case "run": its mount is named "call 4" and not by its description "call 1"' },
  { name: 'words the case asks for, missing', step: 'words', adapter: dots({ describe: () => 'some dots' }), says: 'case "run": its description "some dots" does not say "3 dots"' },
  { name: 'no pad', step: 'facts', adapter: dots({ facts: () => ({ ...FACTS, pad: undefined }) }), says: 'facts.pad is not four margins (l, r, t, b) of zero or more' },
  { name: 'an unbound channel', step: 'facts', adapter: dots({ facts: () => ({ ...FACTS, channels: { x: 'when', y: 'y' } }) }), says: 'facts put its x on channel "when", and the layer binds its x on "x" — name "x"' },
  { name: 'a stray kind', step: 'facts', adapter: dots({ facts: () => ({ ...FACTS, emissionKinds: ['point', 'tap'] }) }), says: 'facts.emissionKinds holds a kind the protocol does not declare' },
  { name: 'an unreadable extent', step: 'facts', adapter: dots({ facts: () => ({ ...FACTS, extent: [{ x: [Number.NaN] }] }) }), says: 'facts.extent[0].x holds a value no axis reads' },
  { name: 'unstable facts', step: 'facts', adapter: (() => { let n = 0; return dots({ facts: () => ({ ...FACTS, pad: { ...FACTS.pad, l: 30 + (n += 1) } }) }); })(), says: 'facts gave two different answers for the same layer' },
  { name: 'capabilities from rows', step: 'facts', adapter: dots({ facts: (rows) => ({ ...FACTS, brush: rows.length > 0 }) }), says: 'facts asked with no rows (as the frame asks at mount) claim other capabilities than with its rows' },
  { name: 'its own hover look', step: 'hover', adapter: dots({ look: (row, d) => (d.hover?.includes(String(row['id'])) ? { class: 'lit' } : {}) }), says: 'case "run": under the hover ["a","b"], 0 of its elements wear data-hovered="all", and the case expects 1' },
  { name: '"all" for a partial hover', step: 'hover', adapter: dots({ look: (row, d) => (idsOf(row).some((id) => d.hover?.includes(id)) ? { 'data-hovered': 'all' } : {}) }), says: 'under the hover ["a","b"], 2 of its elements wear data-hovered="all", and the case expects 1' },
  { name: 'a hover left standing', step: 'hover', adapter: (() => { let last: readonly string[] | null = null; let rows: unknown; return dots({ look: (row, d) => { const keys = d.hover ?? (d.rows === rows ? last : null); last = keys; rows = d.rows; return keys?.includes(String(row['id'])) ? { 'data-hovered': 'all' } : {}; } }); })(), says: 'case "run": after the hover cleared, 1 of its elements still wear data-hovered' },
  { name: 'a write outside its <g>', step: 'lifecycle', adapter: dots({ paint: (g) => g.ownerSVGElement!.setAttribute('data-dots', 'yes') }), says: 'it wrote the attribute "data-dots" of <svg>, outside its <g>' },
  { name: 'a node outside its <g>', step: 'lifecycle', adapter: dots({ mount: () => document.body.append(document.createElement('i')) }), says: 'it wrote the content of <body>, outside its <g>' },
  { name: 'a text outside its <g>', step: 'lifecycle', adapter: (() => { const text = document.createTextNode('dots'); return dots({ mount: () => { if (!text.isConnected) document.body.append(text); text.data += '.'; } }); })(), says: 'it wrote the content of a text node, outside its <g>' },
  { name: 'nodes left', step: 'lifecycle', adapter: dots({ unmount: () => {} }), says: 'case "run": unmount left 2 nodes in its <g>' },
  { name: 'a listener left', step: 'lifecycle', adapter: dots({ mount: () => document.addEventListener('keydown', () => {}) }), says: 'unmount left a "keydown" listener on the document' },
  { name: 'an update that ignores the rows', step: 'lifecycle', adapter: dots({ stale: true }), says: 'an update to the next rows drew other markup than a fresh mount of them' },
];

describe('a broken adapter fails exactly the step of the law it breaks', () => {
  it.each(BROKEN)('$name → $step', async ({ step, adapter, says }) => {
    const report = await checkLayerAdapter(adapter, CASES);
    expect(report.ok).toBe(false);
    expect(failing(report).map((one) => one.step)).toEqual([step]);
    expect(failing(report)[0]!.detail).toContain(says);
  });
});
