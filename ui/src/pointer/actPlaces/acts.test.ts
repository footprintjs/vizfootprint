// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { locatePort } from '../../contract/locate.js';
import { createPointer, domStage, placementOf, whereOnPage, type Placement, type RecordedAct, type ViewOnScreen } from '../index.js';
import { handFrames, recordingStage, runFrames } from '../fakes.coverage.helpers.js';

const host: ViewOnScreen = { element: '#view', shows: {}, locate: locatePort(), fieldControls: ['x'], rowField: 'id', sortableHeaders: ['date'] };
function act(body: Record<string, unknown>, view: ViewOnScreen | undefined = host) {
  return placementOf({ viewId: 'view', ...body } as RecordedAct, () => view);
}
const rows = (ids: readonly string[]): Placement => {
  const result = act({ verb: 'select', field: 'id', values: ids });
  if (!result.placed) throw new Error(result.words);
  return result.placement;
};
const found = { found: true, box: { left: 1, top: 2, width: 2, height: 2 }, from: { x: 2, y: 3 }, to: { x: 2, y: 3 } } as const;
const missing = { found: false, status: 'no-place', says: 'This row is absent.' } as const;

describe('a control is offered by its view', () => {
  it.each(['reencode', 'navigate'])('%s needs a mounted view', verb => {
    expect(placementOf({ verb, viewId: 'lost', sort: [] } as unknown as RecordedAct, () => undefined)).toMatchObject({ reason: 'unknown-view' });
  });
  it('one binding and one key name a control, and a read-only header cannot match it', () => {
    const place = act({ verb: 'reencode', bindings: { x: 'size' } });
    expect(place).toMatchObject({ placed: true, placement: { words: 'Change "x" to "size".' } });
    expect(act({ verb: 'reencode', bindings: { x: 'a', y: 'b' } })).toMatchObject({ reason: 'no-place-known' });
    for (const sort of [[], [{ field: 'id', dir: 'desc' }]]) expect(act({ verb: 'navigate', sort })).toMatchObject({ reason: 'no-place-known' });
    document.body.innerHTML = '<div id="view"><table><thead><tr><th data-vzf="column-header" data-field="date">Date</th></tr></thead></table></div>';
    const sorted = act({ verb: 'navigate', sort: [{ field: 'date', dir: 'desc' }] });
    if (!sorted.placed || sorted.placement.target.on !== 'element') throw new Error('expected a control');
    expect(sorted.placement.words).toBe('Sort by "date", descending.');
    const selector = sorted.placement.target.selector;
    expect(document.querySelector(selector)).toBeNull();
    const header = document.querySelector('th')!;
    const button = document.createElement('button');
    button.className = 'vzf-sheet-sort';
    header.append(button);
    expect(document.querySelector(selector)).toBe(button);
    header.tabIndex = -1;
    expect(document.querySelector(selector)).toBe(header);
    expect(whereOnPage()(sorted.placement, 'first')).toMatchObject({ found: false });
  });
  it('a NUL cannot select a replacement character; a null key cannot name a row', () => {
    const nul = String.fromCharCode(0);
    expect(act({ verb: 'navigate', sort: [{ field: nul, dir: 'asc' }] }, { ...host, sortableHeaders: [nul] })).toMatchObject({ reason: 'no-place-known' });
    expect(act({ verb: 'reencode', channel: nul, field: 'value' }, { ...host, fieldControls: [nul] })).toMatchObject({ reason: 'no-place-known' });
    expect(act({ verb: 'select', field: 'id', values: ['x', null] })).toMatchObject({ placed: false });
  });
});

describe('one landing for a row pick', () => {
  it('visits distinct keys in order and reveals each before pressing it', async () => {
    const frames = handFrames(), stage = recordingStage(), asks: string[] = [];
    const pointer = createPointer({
      stage, frames, reducedMotion: () => false, where: ({ target }, ask) => {
        if (target.on === 'chart' && target.question.kind === 'mark' && target.question.mark.by === 'row')
          asks.push(ask + ' ' + target.question.mark.id);
        return found;
      }
    });
    const land = vi.fn();
    const play = pointer.play(rows(['b', 'a', 'b', 'c', 'd', 'e']), land);
    await runFrames(frames);
    expect(await play).toMatchObject({ landed: true, status: 'pressed', says: 'Showing 5 of 5 selected rows.' });
    expect(land).toHaveBeenCalledTimes(1);
    expect(asks).toEqual(['b', 'a', 'c', 'd', 'e'].flatMap(id => ['first ' + id, 'again ' + id]));
    expect(stage.log.filter(s => s.startsWith('press '))).toHaveLength(5);
  });
  it('names an unshown row and respects the host landing policy', async () => {
    let asks = 0;
    const land = vi.fn(), pointer = createPointer({ frames: null, stage: recordingStage(), where: () => ++asks === 1 ? missing : found });
    const result = await pointer.play(rows(['gone', 'here']), land, { landOn: ['pressed'] });
    expect(result).toMatchObject({ landed: false, status: 'not-seen', says: 'Showing 1 of 2 selected rows. 1 not shown: "gone".' });
    expect(land).not.toHaveBeenCalled();
  });
  it('groups visible boxes together, without reveal or individual presses, and clears the rings', async () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const stage = domStage(), where = vi.fn().mockReturnValueOnce(missing).mockReturnValue(found);
    const pointer = createPointer({ stage, where, frames: null });
    const result = await pointer.play(rows(ids), vi.fn());
    expect(result).toMatchObject({ status: 'not-seen', landed: true, says: expect.stringContaining('6 of 7 selected rows. 1 not shown: "a"') });
    expect(where.mock.calls.map(c => c[1])).toEqual(ids.map(() => 'again'));
    const rings = () => document.querySelectorAll('.vzf-pointer-highlight:not([hidden])');
    expect(rings()).toHaveLength(6);
    expect(await pointer.play(rows(ids), vi.fn())).toMatchObject({ status: 'shown' });
    expect(rings()).toHaveLength(7);
    pointer.clear();
    expect(rings()).toHaveLength(0);
    stage.highlightMany!([], 'empty');
    expect(rings()).toHaveLength(0);
    stage.remove();
  });
  it('stops after the first visible press if the session changes, without landing the pick', async () => {
    const stage = recordingStage(), frames = handFrames(), land = vi.fn();
    const pointer = createPointer({ stage, frames, where: () => found, reducedMotion: () => false });
    const playing = pointer.play(rows(['a', 'b']), land, { stale: () => stage.drawn.pressed !== null });
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'moved', landed: false, says: 'The session moved before the row pick landed. The pick was stopped and nothing was changed.' });
    expect(stage.log.filter(line => line.startsWith('press '))).toHaveLength(1);
    expect(land).not.toHaveBeenCalled();
  });
  it('reports no drawn rows if a host stage cannot light a group', async () => {
    const result = await createPointer({ stage: recordingStage(), where: () => found, frames: null }).play(rows(['0', '1', '2', '3', '4', '5']), vi.fn());
    expect(result.says).toContain('0 of 6 selected rows. 6 not shown: "0", "1", "2", "3", "4" and more');
  });
});
