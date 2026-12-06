// @vitest-environment jsdom
/**
 * HOVER IS NEVER RECORDED — proven through the session, not asserted. A host
 * wires the renderers the way the contract says: `emit` to the store (one act
 * in the session per gesture), `hover` to its own coordinated hover, pushed to
 * every view as `RenderState.hover`. The reader then hovers in and out with the
 * pointer and with the keyboard, and the session's log, its commits on every
 * path, its gaps, the ordered history's acts and the store's fold are what they
 * were. A click afterwards lands exactly one act, so the silence is not a dead rail.
 *
 * | case                                         | after                                                         |
 * |----------------------------------------------|---------------------------------------------------------------|
 * | pointer enters the East bar                  | the scatter outlines r1 r2 r3 (the coordinated hover)         |
 * | pointer leaves                               | no mark outlined                                              |
 * | keyboard focus on, then off, the North bar   | the scatter outlines r6, then nothing                         |
 * | after all of it                              | log, commits, gaps, acts, fold: unchanged, to the byte        |
 * | a click on the West bar                      | one commit, one act: the rail was live all along              |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { openOrderedHistory } from 'vizfootprint/session';
import { barRenderer, scatterRenderer } from './renderers.js';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { ENCODINGS, mount, openDashboard, spies, stateOf, viewRows } from './hover.coverage.helpers.js';
import type { RendererCallbacks } from './types.js';

polyfillPointerEvent();

afterEach(() => {
  document.body.replaceChildren();
});

describe.each([
  ['untyped inline rows', false],
  ['rows with declared column types', true],
] as const)('hover in and out records nothing — %s', (_name, typed) => {
  it('the log, the commits, the gaps, the acts and the fold are unchanged; a click still lands', async () => {
    const { session, store } = await openDashboard(typed);
    const history = openOrderedHistory(session, { stream: 'hover', generation: 'one', dataRevision: 'one' });
    const rows = await viewRows(session);

    // THE HOST: gestures to the store, the hover to its own state and back out to every view
    let hovered: readonly string[] | null = null;
    const acts: Promise<{ readonly ok: boolean }>[] = [];
    const voice = (viewId: string): RendererCallbacks => ({
      ...spies((emission) => void acts.push(store.emit(viewId, emission))),
      hover: (keys) => {
        hovered = keys;
        paint();
      },
    });
    const bars = mount(barRenderer(), 'bars', voice('bars'));
    const scatter = mount(scatterRenderer(), 'scatter', voice('scatter'));
    const paint = (): void => {
      bars.mounted.update(stateOf('bars', rows.bars, ENCODINGS.bars, hovered));
      scatter.mounted.update(stateOf('scatter', rows.scatter, ENCODINGS.scatter, hovered));
    };
    paint();
    const outlined = (): string[] => [...scatter.el.querySelectorAll('circle[data-hovered]')].map((c) => c.querySelector('title')!.textContent!.split(' ')[0]!);

    const record = async (): Promise<string> => {
      await store.refresh();
      const st = store.getState();
      return JSON.stringify({
        log: session.log.records,
        path: session.commits('path'),
        anywhere: session.commits('anywhere'),
        gaps: session.gaps(),
        acts: Array.from({ length: history.length }, (_, i) => history.at(i)),
        fold: st.selections,
        commits: st.commits,
      });
    };
    const before = await record();

    const [east, , north] = [...bars.el.querySelectorAll('.vzf-barrect')];
    fireEvent.pointerEnter(east!);
    expect(outlined()).toEqual(['r1', 'r2', 'r3']);
    fireEvent.pointerLeave(east!);
    expect(outlined()).toEqual([]);
    fireEvent.focus(north!);
    expect(outlined()).toEqual(['r6']);
    fireEvent.blur(north!);
    expect(outlined()).toEqual([]);

    expect(acts).toHaveLength(0);
    expect(await record()).toBe(before);
    expect(history.length).toBe(0);

    // the same mounts, the same host: a click is an act, and exactly one
    fireEvent.click(bars.el.querySelectorAll('.vzf-barrect')[1]!);
    expect(await Promise.all(acts)).toMatchObject([{ ok: true }]);
    expect(session.log.records).toHaveLength(1);
    expect(history.length).toBe(1);
  });
});
