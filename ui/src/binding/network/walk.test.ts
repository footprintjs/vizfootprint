// @vitest-environment jsdom
/** One walk through the shop on a real session, with a second table that follows: with the pointer, and with keys only. */
import { afterEach, describe, expect, it } from 'vitest';
import { openShop, REQUEST } from '../../adapter/shop.fixture.js';
import { drawingOver } from './drawing.fixture.js';
import { nameOf } from './shopMap.fixture.js';
import { networkSteps } from './steps.js';

const open: { end(): void }[] = [];
afterEach(() => { for (const one of open.splice(0)) one.end(); });

async function walk() {
  const shop = openShop();
  const drawing = drawingOver(shop.session, shop.view, REQUEST, nameOf);
  open.push(drawing);
  await drawing.draw();
  const { element, frame, said } = drawing;
  const log = () => shop.session.log.records.map(({ field, value }) => [field, value]);
  /** After a step: where the person is, what the faults are, and that it was one act. */
  async function now() {
    await drawing.draw();
    return { path: frame().network.path, faults: await shop.faults(), acts: log().length };
  }
  const press = (name: string) => {
    const at = frame().picture.nodes.find(({ key }) => nameOf(key) === name)!;
    for (const type of ['pointerdown', 'pointerup']) element.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: at.x, clientY: at.y }), { pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    return now();
  };
  const key = (name: string, more: KeyboardEventInit = {}) => { element.dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true, ...more })); };
  const onPath = (name: string) => {
    const { gesture } = networkSteps(frame()).steps.find((step) => step.name === name)!;
    void drawing.act(gesture);
    return now();
  };
  return { ...shop, ...drawing, log, now, press, key, onPath, said };
}

describe('a walk through the shop', () => {
  it('goes in twice, chooses, jumps beside, steps back in time, undoes and comes out: one act a step', async () => {
    const { press, onPath, now, session, log } = await walk();
    expect(await now()).toEqual({ path: [], faults: ['f1', 'f2', 'f3', 'f4', 'f5'], acts: 0 });
    expect(await press('Back of house')).toEqual({ path: ['back'], faults: ['f1', 'f2', 'f4', 'f5'], acts: 1 });
    expect(await press('Bakery')).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2', 'f5'], acts: 2 });
    expect(await press('oven')).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2'], acts: 3 });
    expect(await press('Front of house')).toEqual({ path: ['front'], faults: ['f3'], acts: 4 });
    expect(log()).toEqual([['area', 'back'], ['dept', 'bakery'], ['place', 'oven'], ['area', 'front']]);
    const [,, chosen, jumped] = session.log.records.map(({ id }) => id);
    session.seek(chosen!); // a step back in time is no act
    expect(await now()).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2'], acts: 4 });
    session.seek(jumped!);
    expect(await now()).toEqual({ path: ['front'], faults: ['f3'], acts: 4 });
    expect(await session.undo(jumped!)).toMatchObject({ ok: true });
    expect(await now()).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2'], acts: 5 });
    expect(await press('oven')).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2', 'f5'], acts: 6 });
    expect(await onPath('Back of house')).toEqual({ path: ['back'], faults: ['f1', 'f2', 'f4', 'f5'], acts: 7 });
    expect(await onPath('Back of house')).toMatchObject({ path: ['back'], acts: 7 }); // open already
    expect(await onPath('All')).toEqual({ path: [], faults: ['f1', 'f2', 'f3', 'f4', 'f5'], acts: 8 });
  });

  it('goes the same way with keys only', async () => {
    const { key, now, said, session } = await walk();
    /** Walk along the keys until the words name it, as a person does who hears them. */
    const to = (name: string, ...keys: string[]) => { for (const each of ['Home', ...keys]) key(each); expect(said.at(-1)).toMatch(new RegExp(`^${name}\\b`)); };
    to('Front of house');
    key('ArrowRight'); // along the line that stands for two
    expect(said.at(-1)).toBe('Front of house to Back of house, stands for 2 lines.');
    key('Enter');
    expect(await now()).toMatchObject({ path: [], acts: 0 });
    expect(said.at(-1)).toMatch(/^This line stands for 2 lines from deeper inside, so it cannot be selected\./);
    key('ArrowRight');
    key('Enter');
    expect(await now()).toEqual({ path: ['back'], faults: ['f1', 'f2', 'f4', 'f5'], acts: 1 });
    expect(said.at(-1)).toMatch(/^Back of house\. 2 boxes here, .* Bakery, 2 inside, press to open\./);
    key('Enter');
    expect(await now()).toMatchObject({ path: ['back', 'bakery'], acts: 2 });
    expect(said.at(-1)).toMatch(/ oven\. /);
    key('Enter');
    expect(await now()).toMatchObject({ faults: ['f1', 'f2'], acts: 3 });
    key('Home');
    expect(said.at(-1)).toMatch(/^Front of house, beside this map, /);
    key('Enter');
    expect(await now()).toEqual({ path: ['front'], faults: ['f3'], acts: 4 });
    expect(await session.undo(session.log.records.at(-1)!.id)).toMatchObject({ ok: true });
    expect(await now()).toMatchObject({ path: ['back', 'bakery'], faults: ['f1', 'f2'], acts: 5 });
    key('Delete');
    expect(await now()).toMatchObject({ path: ['back', 'bakery'], faults: ['f1', 'f2', 'f5'], acts: 6 });
    key('ArrowUp', { altKey: true });
    expect(await now()).toMatchObject({ path: ['back'], acts: 7 });
    expect(said.at(-1)).toMatch(/ Bakery, 2 inside, press to open\./); // the box they came from
    key('ArrowUp', { altKey: true });
    expect(await now()).toMatchObject({ path: [], faults: ['f1', 'f2', 'f3', 'f4', 'f5'], acts: 8 });
    expect(said.at(-1)).toMatch(/ Back of house, 2 inside, press to open\./);
  });

  it('keeps a chosen line through a jump, says so, and lets it go first', async () => {
    const { key, now, press, said, act, frame, log } = await walk();
    await press('Back of house');
    await press('Bakery');
    const line = frame().network.edges.find((edge) => edge.key === 'ask3')!; // mixer to oven
    await act({ kind: 'press', mark: { edge: frame().network.edges.indexOf(line) } });
    expect(await now()).toMatchObject({ path: ['back', 'bakery'], acts: 3 });
    expect(await press('Front of house')).toMatchObject({ path: ['front'], acts: 4 });
    expect(said.at(-1)).toMatch(/The edge from mixer to oven is still selected\.$/);
    expect(networkSteps(frame()).notices).toEqual([{ words: 'The edge from mixer to oven is still selected.', gesture: { kind: 'clear' } }]);
    await act(networkSteps(frame()).notices[0]!.gesture);
    expect(await now()).toMatchObject({ path: ['front'], acts: 5 });
    expect(networkSteps(frame()).notices).toEqual([]);
    key('Delete');
    expect(await now()).toMatchObject({ path: ['front'], acts: 5 }); // nothing is chosen on this map
    expect(log().at(-1)).toEqual(['ask', null]);
  });
});
