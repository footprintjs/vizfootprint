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
 * | names a node per instance and refers to it where the check does not rename (`data-for`), in an update or in a fresh mount / renames the node on update but not its quoted `url("#…")` | a reference that names nothing, unseen | `lifecycle` refuses in words / fails |
 * | names a node per instance and renames every reference to it, `url("#…")` included | — | every step passes |
 * | unmount throws / a timer it set throws         | swallowed by the frame; "no hook threw" | `draws` fails, naming it           |
 * | emits on pointermove, mousemove, pointerenter, mouseleave or focus | not driven: passed | `callbacks` fails: on a pointer hover |
 * | emits on a hover from a timer (0 ms, 30 ms, nested) or a frame; from a timer or microtask as it drew; from a timer set at unmount | misnamed, or passed | `callbacks` fails, saying what deferred it and when |
 * | emits from a promise (one turn, or several after a hover)             | "while it was drawn" / "on a pointer hover": guessed | `callbacks` fails: deferred work the check could not tie to a phase |
 * | writes outside its `<g>` from a microtask / sets a timer with a string handler | passed / "mount threw" | `lifecycle` fails / `draws` names the string handler |
 * | an interval left running / an animation loop never stopped | unseen          | `lifecycle` fails                                 |
 * | no words, or an unbound channel, or a missing fact, only on the update | `draws` failed, `words` "did not draw" | `words` / `facts` fails, naming the update |
 * | facts throws only on the update                | —                          | `draws` fails with the frame's sentence           |
 * | a report, an emission or a console line that throws or cannot be printed | the check threw | the owning step fails in words   |
 * | a window listener left by a click / a node or attribute written outside its `<g>` on a hover or from a click's timer | "left nothing behind" | `lifecycle` fails |
 */
import { describe, expect, it } from 'vitest';
import type { LayerAdapter } from '../types.js';
import { CASES, dots, FACTS, idsOf, SVG } from './conformance.coverage.helpers.js';
import { checkLayerAdapter } from './index.js';
import type { LayerConformanceStepName } from './types.js';

const failing = (report: Awaited<ReturnType<typeof checkLayerAdapter>>) => report.steps.filter((step) => !step.ok);

/**
 * A layer that names a node of its own per draw, as React's `useId` names one per instance (`:r1:`, `:r2:`, …),
 * and writes a reference to it with `refer`: `own` is the name this mount first drew, `now` the name of this draw.
 */
function named(refer: (rect: SVGRectElement, names: { readonly own: string; readonly now: string }) => void): LayerAdapter {
  let count = 0;
  let own: string | undefined;
  return dots({
    mount: () => { own = undefined; },
    paint: (g) => {
      const now = `:r${String(count += 1)}:`;
      own ??= now;
      const text = document.createElementNS(SVG, 'text');
      text.setAttribute('id', now);
      const rect = document.createElementNS(SVG, 'rect');
      refer(rect, { own, now });
      g.append(text, rect);
    },
  });
}
const boom = (): never => {
  throw new Error('boom');
};

describe('an adapter that keeps every law', () => {
  it('names its nodes per instance and refers to them in every form the check renames: every step passes', async () => {
    const report = await checkLayerAdapter(named((rect, { now }) => {
      rect.setAttribute('aria-describedby', now);
      rect.setAttribute('style', `clip-path: url("#${now}")`);
      rect.setAttribute('mask', `url(#${now})`);
    }), CASES);
    expect(failing(report)).toEqual([]);
  });

  it('writes the same id on every draw, also where the check renames nothing (a class, a data attribute): the same markup is the same drawing', async () => {
    const report = await checkLayerAdapter(dots({
      paint: (g) => {
        const text = document.createElementNS(SVG, 'text');
        text.setAttribute('id', 'tip');
        const rect = document.createElementNS(SVG, 'rect');
        rect.setAttribute('class', 'tip');
        rect.setAttribute('data-for', 'tip');
        g.append(text, rect);
      },
    }), CASES);
    expect(failing(report)).toEqual([]);
  });

  it('passes every step, in words that count what was judged', async () => {
    const report = await checkLayerAdapter(dots(), CASES);
    expect(failing(report)).toEqual([]);
    expect(report.ok).toBe(true);
    expect(Object.fromEntries(report.steps.map((step) => [step.step, step.detail]))).toEqual({
      draws: '2 cases drew, and no hook threw (unmount and the timers, frames and microtasks it set included)',
      callbacks: 'on 2 cases, nothing acted while it was drawn, hovered or unmounted, nor from a timer, frame or microtask it set then, nor, until the check finished, from work it could not tie to a phase, and a click on every element emitted 3 emissions, each of a kind its facts declare',
      warnings: "on 2 cases, every report was a list of sentences, none went to the console or into its box, and the one case holding a value it cannot draw was said in the frame's list",
      words: 'on 2 cases, its description was words, the same each time, held every word the case asked for, and named its mount',
      facts: 'on 2 cases, its facts were whole and stable, named channels it binds, and claimed the same capabilities without rows',
      hover: 'on one case, the host\'s hover reached the elements the case names through data-hovered, and cleared (not judged: "gap" names no hover)',
      lifecycle: "on 2 cases, through its hooks, a reader's hover (pointer and mouse over, enter, move, out and leave; focus and blur) and click (down, up, click) on every element, and the timers, animation frames and microtasks it set in them, it wrote only inside its <g>; an update drew what a fresh mount draws; and unmount left no node in its <g>, no listener on the page and no timer running",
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
  // an id is compared as a name only where the check can tell it is one; anywhere else it refuses, in words
  { name: 'a per-instance id written in an attribute the check does not rename', step: 'lifecycle', adapter: named((rect, { now }) => rect.setAttribute('data-for', now)), says: 'case "run": its markup could not be compared with a fresh mount\'s up to the names of its ids: the id ":r4:" is also written in the data-for attribute of a <rect>, which this comparison does not rename.' },
  { name: 'a fresh mount alone writing a per-instance id where the check does not rename', step: 'lifecycle', adapter: named((rect, { own, now }) => { if (now === own) rect.setAttribute('data-for', now); }), says: 'case "run": its markup could not be compared with a fresh mount\'s up to the names of its ids: the id ":r5:" is also written in the data-for attribute of a <rect>, which this comparison does not rename.' },
  { name: 'an update that renames its node and not the quoted url() reference to it', step: 'lifecycle', adapter: named((rect, { own }) => rect.setAttribute('style', `clip-path: url("#${own}")`)), says: 'an update to the next rows drew other markup than a fresh mount of them' },
  // finding 1: a throw the frame swallows is still the check's
  { name: 'unmount throws', step: 'draws', adapter: dots({ unmount: (g) => { g.replaceChildren(); boom(); } }), says: 'case "run": the dot adapter\'s unmount threw "boom".' },
  { name: 'a timer it set throws', step: 'draws', adapter: dots({ mount: () => void setTimeout(boom, 0) }), says: 'case "run": a timer it set threw "boom".' },
  // finding 2: every event of a reader's hover is a hover
  ...(['pointermove', 'mousemove', 'pointerenter', 'mouseleave', 'focus'] as const).map((type) => ({
    name: `emits on ${type}`, step: 'callbacks' as const, adapter: dots({ paint: (g, d) => g.firstElementChild?.addEventListener(type, () => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } })) }), says: 'case "run": it called emit on a pointer hover',
  })),
  // finding 3: an act deferred by a timer or a frame is caught, and said as what it was
  ...([
    { name: 'a timer at 0 ms', defer: (act: () => void) => void setTimeout(act, 0), from: 'a timer' },
    { name: 'a timer at 30 ms', defer: (act: () => void) => void setTimeout(act, 30), from: 'a timer' },
    { name: 'an animation frame', defer: (act: () => void) => void requestAnimationFrame(act), from: 'an animation frame' },
    { name: 'a timer a timer set', defer: (act: () => void) => void setTimeout(() => setTimeout(act, 5), 5), from: 'a timer' },
  ]).map(({ name, defer, from }) => ({
    name: `emits on a hover from ${name}`, step: 'callbacks' as const, adapter: dots({ paint: (g, d) => g.firstElementChild?.addEventListener('pointerover', () => defer(() => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } }))) }), says: `case "run": it called emit from ${from} it set on a pointer hover`,
  })),
  { name: 'emits from a timer set as it drew', step: 'callbacks', adapter: dots({ paint: (_g, d) => void setTimeout(() => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } }), 100) }), says: 'it called emit from a timer it set while it was drawn' },
  // finding 3 again: a microtask is watched like a timer; work the check did not see begin is never tied to a phase
  { name: 'emits from a microtask as it drew', step: 'callbacks', adapter: dots({ paint: (_g, d) => queueMicrotask(() => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } })) }), says: 'case "run": it called emit from a microtask it set while it was drawn' },
  { name: 'a write outside its <g> from a microtask', step: 'lifecycle', adapter: dots({ mount: () => queueMicrotask(() => document.body.setAttribute('data-later', 'yes')) }), says: 'case "run": it wrote the attribute "data-later" of <body>, outside its <g>.' },
  { name: 'emits from a promise as it drew', step: 'callbacks', adapter: dots({ paint: (_g, d) => void Promise.resolve().then(() => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } })) }), says: 'case "run": it called emit from deferred work the check could not tie to a phase (a promise, or a timer set outside its watch) — act in a reader\'s gesture, or from a timer, frame or microtask set in one.' },
  { name: 'emits from a promise several turns after a hover', step: 'callbacks', adapter: dots({ paint: (g, d) => g.firstElementChild?.addEventListener('pointerover', () => void (async () => { for (let i = 0; i < 5; i += 1) await null; d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } }); })()) }), says: 'case "run": it called emit from deferred work the check could not tie to a phase' },
  { name: 'a timer with a string handler', step: 'draws', adapter: dots({ mount: () => void setTimeout('1' as never, 0) }), says: 'case "run": it set a timer with a handler that is not a function ("1") — the check runs only a function, so it was not run.' },
  { name: 'emits from a timer set as it unmounted', step: 'callbacks', adapter: dots({ unmount: (g) => { g.replaceChildren(); setTimeout(() => g.dispatchEvent(new Event('gone')), 0); } , paint: (g, d) => g.addEventListener('gone', () => d.callbacks.emit({ rawValue: 1, encoding: { kind: 'point', field: 'x' } })) }), says: 'it called emit from a timer it set as it was unmounted' },
  { name: 'an interval left running', step: 'lifecycle', adapter: dots({ mount: () => void setInterval(() => {}, 1000) }), says: 'case "run": unmount left an interval it set running — clear it at unmount.' },
  { name: 'an animation loop never stopped', step: 'lifecycle', adapter: dots({ mount: () => { const loop = (): void => void requestAnimationFrame(loop); loop(); } }), says: 'case "run": after unmount, work it set (an animation frame) kept setting more — stop it at unmount.' },
  // finding 4: words are judged on the update too, and an update the frame refuses for them is theirs
  { name: 'no words on update', step: 'words', adapter: dots({ describe: (rows) => (rows.length === 3 ? '3 dots' : '') }), says: 'case "run": its describe gave no words on update (for the next rows) — the frame refuses a layer with no sentence for a reader who cannot see it.' },
  { name: 'an unbound channel on update', step: 'facts', adapter: dots({ facts: (rows) => (rows.length === 2 ? { ...FACTS, channels: { x: 'when', y: 'y' } } : FACTS) }), says: 'case "run": on update (the next rows), facts put its x on channel "when", and the layer binds its x on "x" — name "x".' },
  // finding 5: what it hands back is read once, guarded
  { name: 'a report whose reading throws', step: 'warnings', adapter: dots({ report: (c) => { try { c.report(new Proxy([], { get: boom }) as never); } catch { /* the frame reads it too */ } } }), says: 'it reported a list whose reading threw "boom", which is not a list of sentences' },
  { name: 'an emission that is not one', step: 'callbacks', adapter: dots({ click: (d) => d.callbacks.emit(null as never) }), says: 'it emitted null, which is not an emission' },
  { name: 'an emission whose reading throws', step: 'callbacks', adapter: dots({ click: (d) => d.callbacks.emit(new Proxy({}, { ownKeys: boom }) as never) }), says: 'it emitted an emission whose reading threw "boom", which is not an emission' },
  { name: 'a console line of no text', step: 'warnings', adapter: dots({ report: () => console.warn(Object.create(null), 2n) }), says: 'it wrote "{} 2" to the console' },
  { name: 'a report that cannot be printed', step: 'warnings', adapter: dots({ report: (c) => { try { c.report(new Proxy({}, { get: boom }) as never); } catch { /* the frame reads it too */ } } }), says: 'it reported a value that cannot be read as text, which is not a list of sentences' },
  { name: 'a missing fact on update', step: 'facts', adapter: dots({ facts: (rows) => (rows.length === 2 ? { ...FACTS, legendInBox: 'no' } : FACTS) }), says: 'case "run": on update (the next rows), facts.legendInBox' },
  { name: 'an emission with no kind', step: 'callbacks', adapter: dots({ click: (d) => d.callbacks.emit({ rawValue: 1, encoding: null } as never) }), says: 'it emitted {"rawValue":1,"encoding":null}, which is not an emission' },
  { name: 'facts throws on update', step: 'draws', adapter: dots({ facts: (rows) => (rows.length === 2 ? boom() : FACTS) }), says: 'case "run": layer "run" is not drawn: the dot adapter\'s facts threw "boom".' },
  // finding 6: a reader's hover and click are watched like its hooks
  { name: 'a window listener left by a click', step: 'lifecycle', adapter: dots({ click: () => window.addEventListener('resize', () => {}) }), says: 'case "run": unmount left a "resize" listener on the window.' },
  { name: 'a node outside its <g> on a hover', step: 'lifecycle', adapter: dots({ paint: (g) => g.firstElementChild?.addEventListener('pointerover', () => document.body.append(document.createElement('i'))) }), says: 'case "run": it wrote the content of <body>, outside its <g>.' },
  { name: 'a write outside its <g> from a click\'s timer', step: 'lifecycle', adapter: dots({ click: () => void setTimeout(() => document.body.setAttribute('data-clicked', 'yes'), 50) }), says: 'it wrote the attribute "data-clicked" of <body>, outside its <g>' },
];

describe('a broken adapter fails exactly the step of the law it breaks', () => {
  it.each(BROKEN)('$name → $step', async ({ step, adapter, says }) => {
    const report = await checkLayerAdapter(adapter, CASES);
    expect(report.ok).toBe(false);
    expect(failing(report).map((one) => one.step)).toEqual([step]);
    expect(failing(report)[0]!.detail).toContain(says);
  });
});
