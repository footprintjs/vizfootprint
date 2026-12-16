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
    expect(place).toMatchObject({ placed: true, placement: { target: { name: 'the title of the x axis' }, words: 'Change the x axis to "size".' } });
    // a channel the host named itself is outside text, so anything but a plain word is quoted
    const own = { ...host, fieldControls: ['row:1', 'category'] };
    expect(act({ verb: 'reencode', channel: 'category', field: 'region' }, own)).toMatchObject({ placement: { target: { name: 'the title of the category axis' }, words: 'Change the category axis to "region".' } });
    expect(act({ verb: 'reencode', channel: 'row:1', field: 'region' }, own)).toMatchObject({ placement: { target: { name: 'the title of the "row:1" axis' }, words: 'Change the "row:1" axis to "region".' } });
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
  const OFF = 'the title of the x axis cannot be pressed: it is switched off.';
  const ABSENT = 'the title of the x axis has no place on screen: it is not on the page.';
  it.each([
    ['a real button', '<button data-axis-channel="x">Split by</button>', undefined],
    ['an element that says it is one', '<g role="button" data-axis-channel="x"></g>', undefined],
    ['a title nobody can press', '<text data-axis-channel="x">airline</text>', ABSENT],
    ['a button that is off', '<button data-axis-channel="x" disabled>Split by</button>', OFF],
    ['a control that says it is off', '<div role="button" aria-disabled="true" data-axis-channel="x">Split by</div>', OFF],
    ['a control that says it is on', '<div role="button" aria-disabled="false" data-axis-channel="x">Split by</div>', undefined],
  ])('a field is changed on the control that carries the channel: %s', (_, control, refused) => {
    document.body.innerHTML = `<div id="view">${control}</div><button data-axis-channel="x">another view</button>`;
    const drawn = document.querySelector('#view')!.firstElementChild!;
    drawn.getBoundingClientRect = () => ({ left: 10, top: 10, width: 60, height: 20 }) as DOMRect;
    document.elementFromPoint = () => drawn;
    const place = act({ verb: 'reencode', channel: 'x', field: 'airport' });
    if (!place.placed) throw new Error('expected a control');
    expect(whereOnPage()(place.placement, 'first')).toMatchObject(refused === undefined ? { found: true, to: { x: 40, y: 20 } } : { found: false, status: 'no-place', says: refused });
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  });
  it('a NUL cannot select a replacement character; a null key cannot name a row', () => {
    const nul = String.fromCharCode(0);
    expect(act({ verb: 'navigate', sort: [{ field: nul, dir: 'asc' }] }, { ...host, sortableHeaders: [nul] })).toMatchObject({ reason: 'no-place-known' });
    expect(act({ verb: 'reencode', channel: nul, field: 'value' }, { ...host, fieldControls: [nul] })).toMatchObject({ reason: 'no-place-known' });
    expect(act({ verb: 'select', field: 'id', values: ['x', null] })).toMatchObject({ placed: false });
  });
  it.each([
    ['no sort list', null],
    ['a list that is not one', { length: 1, 0: { field: 'date', dir: 'asc' } }],
    ['a null key', [null]],
    ['a key that is not an object', ['date']],
    ['a key with no field', [{ dir: 'asc' }]],
    ['a key with no direction', [{ field: 'date' }]],
    ['an unknown direction', [{ field: 'date', dir: 'sideways' }]],
    ['an inherited direction', [{ field: 'date', dir: 'toString' }]],
  ])('an unprepared sort has no place, never a throw: %s', (_, sort) => {
    expect(act({ verb: 'navigate', sort })).toMatchObject({ placed: false, reason: 'no-place-known' });
  });
  it('a known direction is said as itself', () => {
    expect(act({ verb: 'navigate', sort: [{ field: 'date', dir: 'asc' }] })).toMatchObject({ placed: true, placement: { words: 'Sort by "date", ascending.' } });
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
    expect(await play).toMatchObject({ landed: true, status: 'pressed', says: 'Showing 0 of 5 selected rows. 5 not shown: "b", "a", "c", "d", "e". Pressed 5 of 5 rows individually.' });
    expect(land).toHaveBeenCalledTimes(1);
    expect(asks).toEqual(['b', 'a', 'c', 'd', 'e'].flatMap(id => ['first ' + id, 'again ' + id]));
    expect(stage.log.filter(s => s.startsWith('press '))).toHaveLength(5);
  });
  it('an animated custom stage presses both rows, then shows its actual closing picture', async () => {
    const frames = handFrames();
    const stage = recordingStage();
    const announce = vi.fn();
    const land = vi.fn();
    const pointer = createPointer({ frames, stage, announce, reducedMotion: () => false, where: () => found });
    const playing = pointer.play(rows(['a', 'b']), land, { landOn: ['pressed'] });
    await runFrames(frames);
    const result = await playing;
    const says = 'Showing 0 of 2 selected rows. 2 not shown: "a", "b". Pressed 2 of 2 rows individually.';
    expect(stage.log.filter(s => s.startsWith('press '))).toHaveLength(2);
    expect(stage.drawn.highlight).toEqual({ box: null, text: says });
    expect(result).toMatchObject({ landed: true, status: 'pressed', says });
    expect(announce.mock.calls).toEqual([[says]]);
    expect(land).toHaveBeenCalledTimes(1);
  });
  it('counts only completed presses when a custom stage cannot locate a row', async () => {
    const frames = handFrames();
    const stage = recordingStage();
    const land = vi.fn();
    const pointer = createPointer({ frames, stage, reducedMotion: () => false, where: ({ target }) =>
      target.on === 'chart' && target.question.kind === 'mark' && target.question.mark.by === 'row' && target.question.mark.id === 'gone' ? missing : found });
    const playing = pointer.play(rows(['here', 'gone']), land, { landOn: ['pressed'] });
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'not-seen', landed: false,
      says: 'Showing 0 of 2 selected rows. 2 not shown: "here", "gone". Pressed 1 of 2 rows individually.' });
    expect(stage.log.filter(s => s.startsWith('press '))).toHaveLength(1);
    expect(land).not.toHaveBeenCalled();
  });
  it('names an unshown row and respects the host landing policy', async () => {
    let asks = 0;
    const stage = domStage(), land = vi.fn(), pointer = createPointer({ frames: null, stage, where: () => ++asks === 1 ? missing : found });
    const result = await pointer.play(rows(['gone', 'here']), land, { landOn: ['pressed'] });
    expect(result).toMatchObject({ landed: false, status: 'not-seen', says: 'Showing 1 of 2 selected rows. 1 not shown: "gone".' });
    expect(land).not.toHaveBeenCalled();
    stage.remove();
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
  it('with no glide, several rows on a stage that cannot light a group are counted as not shown', async () => {
    const stage = recordingStage(), said: string[] = [];
    const result = await createPointer({ stage, where: () => found, frames: null, announce: text => said.push(text) }).play(rows(['a', 'b']), vi.fn());
    expect(result).toMatchObject({ status: 'not-seen', says: 'Showing 0 of 2 selected rows. 2 not shown: "a", "b".' });
    expect(stage.log.filter(line => line.startsWith('press '))).toHaveLength(0);
    expect(said).toEqual([result.says]);
  });
  it('reports no drawn rows if a host stage cannot light a group', async () => {
    const result = await createPointer({ stage: recordingStage(), where: () => found, frames: null }).play(rows(['0', '1', '2', '3', '4', '5']), vi.fn());
    expect(result.says).toContain('0 of 6 selected rows. 6 not shown: "0", "1", "2", "3", "4" and more');
  });
  it('writes the rows of a long pick as people do: every count in its summary is grouped', async () => {
    const ids = Array.from({ length: 2400 }, (_, i) => `r${i}`);
    const half = ({ target }: Placement) => (target.on === 'chart' && target.question.kind === 'mark' && target.question.mark.by === 'row' && Number(target.question.mark.id.slice(1)) % 2 === 0 ? found : missing);
    const stage = domStage();
    const result = await createPointer({ stage, where: half, frames: null }).play(rows(ids), vi.fn());
    stage.remove();
    expect(result.says).toContain('Showing 1,200 of 2,400 selected rows. 1,200 not shown: "r1", "r3", "r5", "r7", "r9" and more.');
  });
});

describe('a row pick never claims more rows than it lights', () => {
  // Each row is at its own place; `gone` rows are never found, and `late` rows are found while visited but gone when
  // the closing picture measures them. The oracle: the count the words claim, and the rings a person sees.
  const place = (id: string) => {
    const n = Number(id.slice(1));
    const box = { left: 10 + 30 * n, top: 20, width: 20, height: 20 };
    const at = { x: box.left + 10, y: 30 };
    return { found: true, box, from: at, to: at } as const;
  };
  const cases = [
    ...[1, 2, 5, 7].flatMap(n => (['reduced motion', 'glide'] as const).map(motion => ({ motion, n, gone: [] as number[], late: [] as number[] }))),
    { motion: 'reduced motion' as const, n: 4, gone: [1], late: [] },
    { motion: 'glide' as const, n: 4, gone: [1], late: [2] },
    { motion: 'glide' as const, n: 3, gone: [0, 1, 2], late: [] },
    { motion: 'reduced motion' as const, n: 8, gone: [3], late: [] },
  ];
  it.each(cases)('$motion, $n rows, gone $gone, late $late', async ({ motion, n, gone, late }) => {
    const ids = Array.from({ length: n }, (_, i) => `r${i}`);
    const stage = domStage(), said: string[] = [], frames = handFrames(), visited = new Set<string>();
    const where = ({ target }: Placement, ask: 'first' | 'again') => {
      if (target.on !== 'chart' || target.question.kind !== 'mark' || target.question.mark.by !== 'row') throw new Error('a row');
      const id = target.question.mark.id, i = Number(id.slice(1));
      if (gone.includes(i)) return missing;
      // a late row is found through its visit (first, then again at the press), and gone at the closing measure
      if (late.includes(i) && ask === 'again' && visited.has(id)) return missing;
      if (ask === 'again') visited.add(id);
      return place(id);
    };
    const pointer = createPointer({ stage, where, frames: motion === 'glide' ? frames : null, reducedMotion: () => false, announce: text => said.push(text) });
    try {
      // a single row is reached by naming it twice: a pick of one distinct key
      const playing = pointer.play(rows(n === 1 ? [...ids, ...ids] : ids), vi.fn());
      await runFrames(frames);
      const result = await playing;
      const claimed = Number(/^Showing (\d+) of \d+ selected rows\./.exec(result.says)?.[1]);
      const lit = document.querySelectorAll('.vzf-pointer-highlight:not([hidden])').length;
      expect(lit).toBe(claimed);
      expect(claimed).toBe(n - gone.length - late.length);
      expect(said).toEqual([result.says]);
    } finally {
      pointer.dispose();
      stage.remove();
    }
  });
});
