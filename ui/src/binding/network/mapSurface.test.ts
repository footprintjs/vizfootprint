// @vitest-environment jsdom
/** The pointer and the keys over maps that change: who moved, where the keyboard goes, and what is said. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { makeRng } from '../../../../src/fdr/rng.js';
import { locatePort } from '../../contract/locate.js';
import { recipe } from './recipe.fixture.js';
import { asks, nameOf, nodeAt, shopMap, things, THINGS, type ShopMap } from './shopMap.fixture.js';
import { networkSurface, type NetworkSurfaceState } from './surface.js';

const DONE: NetworkAnswer = { kind: 'dispatched', result: { ok: true } as never };
const KEYS = ['Home', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'Escape'];
const NONE: NetworkAnswer = { kind: 'miss' };
afterEach(() => { document.body.replaceChildren(); });

function host(path: readonly string[] = [], options: ShopMap = {}) {
  const element = document.createElement('div');
  element.style.touchAction ??= '';
  document.body.append(element);
  const acts: NetworkGesture[] = [], said: string[] = [], states: NetworkSurfaceState[] = [];
  let answer = (): Promise<NetworkAnswer> | void => Promise.resolve(DONE);
  const ports = { nodes: locatePort(), edges: locatePort() };
  const surface = networkSurface(element, { label: 'Shop', say: (words) => said.push(words), sink: undefined, onState: (state) => states.push(state), locate: ports, act: (gesture) => { acts.push(gesture); return answer(); } });
  let frame = shopMap(path, options);
  const go = (to: readonly string[], more: ShopMap = options) => { frame = shopMap(to, more); surface.show({ ...frame, nameOf }); };
  go(path);
  const key = (name: string, init: KeyboardEventInit = {}) => { const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }); element.dispatchEvent(event); return event; };
  const press = (at: { node: number } | { x: number; y: number }) => {
    const { x, y } = 'node' in at ? frame.picture.nodes[at.node]! : at;
    for (const type of ['pointerdown', 'pointerup']) element.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerId: 1, pointerType: 'mouse', isPrimary: true }));
  };
  /** Step along the keys until the keyboard is on that mark. */
  const reach = (name: string) => { const rng = makeRng(5); key('Home'); for (let step = 0; step < 300 && !said.at(-1)!.startsWith(name); step += 1) key(KEYS[Math.floor(rng.next() * KEYS.length)]!); expect(said.at(-1)).toMatch(new RegExp(`^${name}`)); };
  const on = () => { const { focused } = states.at(-1)!; return focused && 'node' in focused ? frame.network.nodes[focused.node]!.key : focused; };
  const settle = () => new Promise((resolve) => { setTimeout(resolve); });
  return { element, surface, acts, said, states, go, key, press, reach, on, settle, ports, frame: () => frame, answerWith(next: typeof answer) { answer = next; } };
}

describe('a person goes through the maps', () => {
  it('hears where they are and which keys there are, once', () => {
    const { element, said } = host();
    Object.assign(element, { matches: () => true });
    element.dispatchEvent(new FocusEvent('focus'));
    expect(said.at(-1)).toBe('The first map. 2 boxes and 1 node here, 2 lines. Each edge points from from to to. Not on this map: 2 edges inside a box here. Arrow keys move along the lines and between the boxes and nodes. Enter opens a box or selects, Shift and Enter adds a node, Alt and Up goes one map up, Delete lets go. Front of house, 2 inside, press to open. 0 lines in, 1 out.');
  });

  it('is on the first mark inside after opening a box, and on that box again after going up', async () => {
    const { key, reach, acts, go, on, said, settle } = host();
    reach('Back of house');
    key('Enter');
    expect(acts.at(-1)).toMatchObject({ kind: 'press', mark: { node: 1 } });
    await settle();
    go(['back']);
    expect(on()).toBe('bakery');
    expect(said.at(-1)).toBe('Back of house. 2 boxes here, 2 beside, 3 lines. Bakery, 2 inside, press to open. 2 lines in, 1 out.');
    reach('Bakery');
    key('Enter');
    go(['back', 'bakery']); // drawn before the answer came
    expect(on()).toBe('oven');
    await settle();
    expect(key('ArrowUp', { altKey: true }).defaultPrevented).toBe(true);
    expect(acts.at(-1)).toEqual({ kind: 'open', path: ['back'] });
    await settle();
    go(['back']);
    expect(on()).toBe('bakery');
    key('ArrowUp', { altKey: true });
    key('ArrowUp', { altKey: true, repeat: true });
    expect(acts.at(-1)).toEqual({ kind: 'open', path: [] });
    expect(acts).toHaveLength(4);
    go([]);
    expect(on()).toBe('back');
    key('ArrowUp', { altKey: true });
    expect(said.at(-1)).toBe('This is the first map.');
    expect(acts).toHaveLength(4);
  });

  it('is on the node beside that was pressed, on its own map', async () => {
    const { press, frame, go, key, said, states, settle } = host(['back', 'bakery']);
    press(nodeAt(frame(), 'van'));
    await settle();
    go([], { selected: [things('id', 'van')] });
    expect(states).toEqual([]); // the pointer was used, so no key mark is shown
    expect(said.at(-1)).toBe('The first map. 2 boxes and 1 node here, 2 lines.');
    key('Enter');
    expect(said.at(-1)).toBe('The first map. 2 boxes and 1 node here, 2 lines.');
    go([]);
    expect(said.at(-1)).toMatch(/^van\./);
  });

  it('goes to the first mark inside when the box it came from is not drawn, or nothing is', () => {
    const { key, go, on } = host(['back', 'bakery']);
    key('Home');
    key('ArrowUp', { altKey: true });
    go(['back'], { rows: THINGS.filter(({ dept }) => dept !== 'bakery'), lines: [] }); // the bakery is empty by then
    expect(on()).toBe('store');
    key('ArrowUp', { altKey: true });
    go([], { rows: [], lines: [] });
    expect(on()).toBeUndefined();
  });

  it('goes to no map that the step did not ask for, also when its answer came and nothing was drawn since', async () => {
    // they stepped back in time before the page drew their step, and then somebody else opened the front
    const steps: readonly (readonly [from: readonly string[], on: string, key: string, init: KeyboardEventInit])[] = [
      [['back'], 'Bakery,', 'Enter', {}], [['back', 'bakery'], 'mixer', 'ArrowUp', { altKey: true }], [['back', 'bakery'], 'mixer', 'Enter', {}],
    ];
    for (const [from, name, pressed, init] of steps) {
      for (const early of [true, false]) {
        const { key, reach, go, on, settle } = host(from);
        reach(name);
        key(pressed, init);
        if (!early) await settle();
        go(['front'], { lines: [] });
        expect([name, pressed, early, on()]).toEqual([name, pressed, early, undefined]);
      }
    }
  });

  it('is not called back to a node that was pressed when somebody else opens a map where it is only drawn beside', () => {
    const { key, reach, go, on, frame } = host();
    reach('van');
    key('Enter');
    reach('Front of house'); // they went on
    go(['back', 'bakery']);
    expect(nodeAt(frame(), 'van').node).toBeGreaterThan(-1);
    expect(on()).toBe('front');
  });

  it('goes along with the step that was answered, before a later one that was not', async () => {
    const { reach, key, answerWith, go, on, settle } = host(['back']);
    reach('van');
    key('Enter'); // it stands on the first map
    answerWith(() => new Promise(() => {}));
    key('ArrowUp', { altKey: true }); // and that leads to the first map too
    await settle();
    go([]);
    expect(on()).toBe('van');
  });

  it('goes to no box that was asked for once its map was drawn again without that step', async () => {
    const { key, reach, go, on, settle } = host();
    reach('Back of house');
    key('Enter');
    go([]); // the step landed, and they stepped back before anything was drawn
    await settle();
    go(['back']); // somebody else
    expect(on()).toBeUndefined();
  });

  it('keeps its place while the map only changed what is chosen, and a step after it is somebody else\'s', async () => {
    const { key, reach, go, on, settle, answerWith } = host(['back', 'bakery']);
    reach('mixer');
    key('Enter');
    await settle();
    go(['back', 'bakery'], { selected: [things('id', 'mixer')] });
    expect(on()).toBe('mixer');
    go(['back']); // an undo
    expect(on()).toBeUndefined();
    // the same when the map was drawn before the answer, when nothing was recorded, and when the host answers nothing
    for (const answer of [() => Promise.resolve(DONE), () => Promise.resolve(NONE), () => Promise.resolve({ kind: 'dispatched', result: { ok: false, rejection: { detail: 'no' } } } as never), () => undefined]) {
      go(['back', 'bakery']);
      go(['back', 'bakery']);
      reach('mixer');
      answerWith(answer);
      key('Enter');
      go(['back', 'bakery'], { selected: [things('id', 'mixer')] });
      await settle();
      go([]);
      expect(on()).toBeUndefined();
    }
  });

  it('is not taken along by a later step of somebody else when nobody told how its own ended', async () => {
    const step = (answer: () => Promise<NetworkAnswer> | void) => { const all = host(['back']); all.answerWith(answer); all.reach('van'); all.key('ArrowUp', { altKey: true }); return all; };
    const failing = [() => { throw new Error('no line'); }, () => Promise.reject(new Error('no line'))];
    vi.stubGlobal('reportError', vi.fn());
    try {
      for (const answer of failing) {
        const { settle, go, on, said } = step(answer);
        await settle();
        expect(said.at(-1)).toContain('It is not known');
        go(['back', 'bakery']);
        expect(on()).toBe('van'); // over at once
      }
      for (const answer of [() => undefined, () => Promise.resolve(undefined as never)]) {
        for (const early of [true, false]) {
          const { settle, go, on } = step(answer);
          if (!early) await settle();
          go(['back'], { selected: [things('id', 'van')] }); // the next draw, whatever it shows
          await settle();
          go(['back', 'bakery']);
          expect(on()).toBe('van');
        }
        const { settle, go, on } = step(answer);
        await settle();
        go([]); // the map the step opened
        expect(on()).toBe('back');
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('goes along with the step that landed, also when a later one led nowhere before the next draw', async () => {
    const landed: NetworkAnswer = { kind: 'dispatched', result: { ok: true } as never };
    const nowhere: (() => Promise<NetworkAnswer>)[] = [() => Promise.resolve({ kind: 'miss' }), () => Promise.resolve({ kind: 'dispatched', result: { ok: false, rejection: { detail: 'no' } } as never }), () => Promise.reject(new Error('no line'))];
    vi.stubGlobal('reportError', vi.fn());
    try {
      for (const second of nowhere) {
        for (const order of [[() => Promise.resolve(landed), second], [second, () => Promise.resolve(landed)]]) {
          const { key, reach, go, on, settle, answerWith } = host();
          reach('Back');
          answerWith(order[0]!);
          key('Enter');
          answerWith(order[1]!);
          key('Enter');
          await settle();
          go(['back']);
          expect(on()).toBe('bakery');
        }
      }
      // of two that landed the last one opened the map
      const { key, reach, go, on, settle, answerWith } = host(['back']);
      answerWith(() => Promise.resolve(landed));
      reach('Bakery');
      key('Enter');
      key('ArrowUp', { altKey: true });
      await settle();
      go([]);
      expect(on()).toBe('back');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('stays out of the next map when its own step was not recorded', async () => {
    const { key, reach, go, on, settle, answerWith } = host(['back', 'bakery']);
    for (const answer of [NONE, { kind: 'dispatched', result: { ok: false, rejection: { detail: 'no' } } } as never]) {
      answerWith(() => Promise.resolve(answer));
      go(['back', 'bakery']);
      reach('mixer');
      key('Enter');
      await settle();
      go([]);
      expect(on()).toBeUndefined();
    }
  });
});

describe('a double click', () => {
  /** A press as a browser tells it. A mouse is counted before the button goes up, and a finger after. */
  function clicking(type: 'mouse' | 'touch') {
    const { element, frame, ...rest } = host();
    const { x, y } = frame().picture.nodes.find(({ key }) => key === 'back')!;
    return { ...rest, click(time: number, detail: number, away = 0) {
      const send = (name: string) => element.dispatchEvent(Object.defineProperty(Object.assign(new MouseEvent(name, { bubbles: true, clientX: x + away, clientY: y, detail }), { pointerId: 1, pointerType: type, isPrimary: true }), 'timeStamp', { value: time }));
      for (const name of type === 'mouse' ? ['pointerdown', 'mousedown', 'pointerup', 'mouseup'] : ['pointerdown', 'pointerup', 'mousedown', 'mouseup']) send(name);
    } };
  }

  it('opens one map: its second press was not meant for the next one, and is neither recorded nor said', () => {
    const { click, go, acts, said, answerWith } = clicking('mouse');
    answerWith(() => { go(['back']); });
    click(1000, 1);
    const words = said.length;
    for (const [time, detail] of [[1100, 2], [1200, 3], [2100, 4]] as const) click(time, detail); // 900 ms, as slow as the person set it
    expect([acts.length, said.length]).toEqual([1, words]);
    click(2110, 1); // another press, however quick
    expect(acts).toHaveLength(2);
  });

  it('is two presses where the map stayed', () => {
    const { click, acts } = clicking('mouse');
    click(1000, 1);
    click(1100, 2);
    expect(acts).toHaveLength(2);
  });

  it('is listened for once, however often a flat network comes between two maps', () => {
    const { element, surface, go } = host();
    const listen = vi.spyOn(element, 'addEventListener');
    for (let turn = 0; turn < 3; turn += 1) {
      surface.show(recipe());
      go(['back']);
    }
    expect(listen).not.toHaveBeenCalled();
  });

  it('is told by the time and the place where no browser counts the presses of a finger', () => {
    for (const [time, away, more] of [[1400, 5, 0], [1400, 60, 1], [1600, 0, 1]] as const) {
      const { click, go, acts, answerWith } = clicking('touch');
      answerWith(() => { go(['back']); });
      click(1000, 1);
      click(time, 1, away);
      expect(acts).toHaveLength(1 + more);
    }
  });
});

describe('somebody else changes the map', () => {
  it('keeps the keyboard on its mark while that is drawn, and else on the drawing, and says where it is now', () => {
    const { reach, go, on, said, key, element } = host(['back']);
    reach('van');
    go(['back', 'bakery']);
    expect(on()).toBe('van');
    expect(said.at(-1)).toBe('Back of house, Bakery. 2 nodes here, 3 beside, 4 lines. van, beside this map. 0 lines in, 1 out.');
    reach('oven');
    const other = document.createElement('button');
    document.body.append(other);
    other.focus();
    go(['front']);
    expect(on()).toBeUndefined();
    expect(said.at(-1)).toBe('Front of house. 1 box and 1 node here, 1 beside, 2 lines.');
    expect(document.activeElement).toBe(other);
    expect(element.isConnected).toBe(true);
    key('Home');
    expect(on()).toBe('door');
  });

  it('does not go along with a map that opens while something is let go', () => {
    const { reach, key, go, on } = host(['back']);
    reach('van');
    key('Delete'); // it opens no map, so the next one is somebody else's
    go(['back', 'bakery']);
    expect(on()).toBe('van');
  });

  it('says why the first map is shown', () => {
    const { go, said } = host(['back']);
    go([], { selected: [things('dept', 'cellar')] });
    expect(said.at(-1)).toBe('The first map. 2 boxes and 1 node here, 2 lines. cellar is not in the table now.');
  });

  it('says what is picked elsewhere and is not to be seen here, once, while the map stays', () => {
    // a page that opens with such a pick says it when the keyboard comes, and not by itself
    expect(host([], { selected: [things('dept', 'cellar')] }).said).toEqual([]);
    const { go, said, reach, on } = host();
    const quiet = said.length;
    go([], { selected: [asks('ask3')] }); // a line inside a closed box
    expect(said.slice(quiet)).toEqual(['The edge from mixer to oven is still selected.']);
    go([], { selected: [asks('ask3')] });
    go([]); // let go
    expect(said).toHaveLength(quiet + 1);
    go([], { selected: [things('dept', 'cellar')] });
    expect(said.at(-1)).toBe('cellar is not in the table now.');
    // with the keyboard here, what it is on is said after it
    go([]);
    reach('van');
    go([], { selected: [things('dept', 'attic')] });
    expect(said.at(-1)).toMatch(/^attic is not in the table now\. van\. /);
    expect(on()).toBe('van');
  });

  it('knows a box from a node with the same key, and two boxes of one name', () => {
    const rows = [{ id: 'back' }, ...THINGS, { id: 'x', area: 'front', dept: 'support' }, { id: 'y', area: 'back', dept: 'support' }];
    const lines = [['x', 'y'], ['oven', 'y'], ['back', 'x']] as const;
    const { go, on, reach, states, frame } = host([], { rows: [...rows].reverse(), lines });
    reach('Back of house, 3 inside');
    const box = states.at(-1)!.focused as { node: number };
    expect(frame().network.nodes[box.node]!.box).toBeDefined();
    go([], { rows, lines }); // the node of that name comes before the box now
    expect(frame().network.nodes[(states.at(-1)!.focused as { node: number }).node]!.box).toBeDefined();
    expect(on()).toBe('back');
  });

  it('follows a line that stands for others, and never into one of a single row', () => {
    const rows = [...THINGS, { id: 'front', area: 'front' }, { id: 'back', area: 'back' }];
    const both = [['front', 'back'], ['till', 'oven']] as const;
    const { reach, go, states, frame, said } = host([], { rows, lines: both, boxRows: true, keyed: false });
    const lifted = () => frame().network.edges.findIndex((edge) => edge.rows);
    reach('Front of house to Back of house');
    expect(states.at(-1)!.focused).toMatchObject({ edge: lifted() });
    go([], { rows, lines: [['till', 'oven'], ['front', 'back'], ['front', 'back']], boxRows: true, keyed: false });
    expect(states.at(-1)!.focused).toMatchObject({ edge: lifted() });
    go([], { rows, lines: [['front', 'back']], boxRows: true, keyed: false });
    expect(states.at(-1)!.focused).toBeUndefined();
    expect(said.at(-1)).toBe('It is no longer drawn.');
  });

  it('says so once when a walk, an area or a line is not taken', async () => {
    const { reach, key, said, answerWith, settle } = host(['back', 'bakery'], { selected: [asks('ask3')] });
    answerWith(() => Promise.resolve({ kind: 'refused', sentence: 'A walk cannot start on a map of boxes. Nothing was recorded.' }));
    reach('oven');
    key('Enter', { altKey: true });
    await settle();
    expect(said.filter((words) => words.startsWith('A walk'))).toHaveLength(1);
    expect(key('ArrowLeft', { altKey: true }).defaultPrevented).toBe(false); // the browser's own way back
  });
});

describe('where a row of a map is', () => {
  it('finds a node and an edge of one row, and says that a row inside a closed box is not drawn', () => {
    const { element, ports, go } = host();
    for (const [name, value] of Object.entries({ offsetWidth: 600, offsetHeight: 400, getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 400 }) })) Object.defineProperty(element, name, { value });
    const ask = (layer: 'nodes' | 'edges', id: string) => ports[layer].locate({ kind: 'mark', mark: { by: 'row', id } });
    expect(ask('nodes', 'van')).toMatchObject({ found: true });
    expect(ask('nodes', 'oven')).toMatchObject({ found: false, reason: 'not-drawn' });
    expect(ask('nodes', 'back')).toMatchObject({ found: false, reason: 'no-mark' }); // a box made of values is no row
    expect(ask('edges', 'ask0')).toMatchObject({ found: false, reason: 'not-drawn' });
    go(['back', 'bakery']);
    expect(ask('edges', 'ask3')).toMatchObject({ found: true });
  });
});
