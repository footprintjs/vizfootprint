/**
 * The agent sets and reads a view's window (`session/viewWindow.ts`).
 *
 * | case                                                   | answer                                        |
 * |--------------------------------------------------------|-----------------------------------------------|
 * | `viz.dispatch`'s schema and description                | `window` is a property; "filters nothing" said |
 * | `viz.dispatch` navigate with `window`                  | one commit; `viz.whats_here` shows the window  |
 * | a refused window                                       | the session's sentence on `gap`                |
 * | `prepare`, then the caller edits its arguments          | the window prepare read is the one that lands |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import { windowDef } from '../session/viewWindow.fixture.js';

type Answer = Record<string, unknown>;
type View = { readonly viewId: string; readonly window?: unknown };
const fresh = () => buildDashboard(windowDef()).createSession({ as: 'agent' });
const windowOn = async (port: ReturnType<typeof vizAsTools>, viewId: string): Promise<unknown> =>
  (((await port.call('viz.whats_here')) as Answer)['views'] as View[]).find((v) => v.viewId === viewId)!.window;

describe('the dispatch tool offers a window', () => {
  it('declares `window` and says it is the range the view is asked to show and filters nothing', () => {
    const tool = vizAsTools(fresh()).tools().find((t) => t.name === 'viz.dispatch')!;
    const properties = (tool.inputSchema as { properties: Record<string, { description: string }> }).properties;
    expect(properties['window']).toEqual(expect.objectContaining({ type: 'object', additionalProperties: false }));
    expect(properties['window']!.description).toContain('filters nothing');
    expect(properties['window']!.description).toContain('the view is ASKED to show');
    expect(properties['window']!.description).not.toContain('changes what is shown');
    expect(properties['window']!.description).toContain('a view that cannot draw it says so');
    expect(tool.description).toContain('with window or sort, set the range or the row order the view is asked to show, filtering nothing');
    const here = vizAsTools(fresh()).tools().find((t) => t.name === 'viz.whats_here')!;
    expect(here.description).toContain('its `window`');
  });
});

describe('an agent zooms a view', () => {
  it('lands one commit and reads the window back on the view', async () => {
    const session = fresh();
    const port = vizAsTools(session);
    const res = (await port.call('viz.dispatch', { verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-05', '2020-01-15'] }, intent: 'look at the second week' })) as Answer;
    expect(res['ok']).toBe(true);
    expect(res['navigatedTo']).toBe('trend');
    expect(session.log.records).toHaveLength(1);
    expect(await windowOn(port, 'trend')).toEqual({ x: ['2020-01-05', '2020-01-15'] });
    expect(await windowOn(port, 'scatter')).toBeUndefined();
    await port.call('viz.dispatch', { verb: 'navigate', viewId: 'trend', window: { x: null } });
    expect(await windowOn(port, 'trend')).toBeUndefined();
  });

  it('a refused window answers with the session’s sentence', async () => {
    const session = fresh();
    const res = (await vizAsTools(session).call('viz.dispatch', { verb: 'navigate', viewId: 'bar', window: { y: [60, 80] } })) as Answer;
    expect(res['ok']).toBe(false);
    expect((res['gap'] as { detail: string }).detail).toContain('a bar is read from zero');
    const malformed = (await vizAsTools(session).call('viz.dispatch', { verb: 'navigate', viewId: 'scatter', window: [60, 80] })) as Answer;
    expect((malformed['gap'] as { detail: string }).detail).toContain('a window names x and/or y');
    // `null` for the whole window is refused where every closed argument refuses it: at the door's reading of the arguments
    const none = (await vizAsTools(session).call('viz.dispatch', { verb: 'navigate', viewId: 'scatter', window: null })) as Answer;
    expect(none).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'viz.dispatch takes window as a plain object and received null. The call was refused and nothing was changed.' });
    expect(session.log.records).toHaveLength(0);
  });

  it('prepare holds the window it read: an edit to the arguments after prepare lands nothing of it', async () => {
    const session = fresh();
    const port = vizAsTools(session);
    const args = { verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] as number[] } };
    const prepared = await port.prepare('viz.dispatch', args);
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    args.window.x[0] = 0;
    (args.window as Record<string, unknown>)['y'] = [1, 2];
    expect(prepared.act).toEqual(expect.objectContaining({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] } }));
    await prepared.land();
    expect(await windowOn(port, 'scatter')).toEqual({ x: [60, 80] });
  });
});
