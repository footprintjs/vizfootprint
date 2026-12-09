/**
 * ONE TRANSIENT HOVER PER ACTOR — whose hover the dashboard's store holds.
 *
 * | case | `get()` (what the views are drawn under) | `of('user')` |
 * |---|---|---|
 * | the agent lights rows while the person's hover stands | the agent's | the person's |
 * | the agent then clears | the person's again, never wiped | the person's |
 * | the person moves off during the agent's light, then the agent clears | the agent's, then nothing | nothing |
 * | the person's hover set after the agent's | the person's | the person's |
 * | a pin under the agent's rows | the agent's, then the pinned rows | the pinned rows |
 * | a pin under both | the one set last; as each ends, the other, then the pin | the person's, then the pinned rows |
 * | the same rows again from one actor | no change, nobody told, and it does not go on top | — |
 * | no actor named, or a second argument that is not an actor | the person's voice | — |
 * | one actor only, any run of `set` and `pin` | what a store with one transient hover answers, told as often | — |
 *
 * Made-up rows only.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Actor } from 'vizfootprint/cause';
import { hoverPortOn, type HoverState } from '../charts/hover/index.js';
import type { OnScreenOptions } from '../pointer/index.js';
import { createDashboardHover, type DashboardHover, type HoverPin } from './dashboardHover.js';

const books = (...ids: string[]): HoverState => ({ table: 'books', ids });
const pinOf = (...ids: string[]): HoverPin => ({ owner: PRESS, key: 'coastal', rows: { table: 'books', ids } });
const PRESS = {};
/** What the store answers now: what is drawn, and each actor's own. */
const seen = (hover: DashboardHover) => ({ drawn: hover.get(), user: hover.of('user'), agent: hover.of('agent') });

describe('the agent\'s lit rows and the person\'s hover are two hovers', () => {
  it('the agent lights rows while the person\'s hover stands; when it clears, the person\'s shows again', () => {
    const hover = createDashboardHover();
    hover.set(books('b2'));
    hover.set(books('b7'), 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: books('b2'), agent: books('b7') });
    hover.set(null, 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b2'), user: books('b2'), agent: null });
  });

  it('the person moves off during the agent\'s light, then the agent clears: nothing is left', () => {
    const hover = createDashboardHover();
    hover.set(books('b2'));
    hover.set(books('b7'), 'agent');
    hover.set(null);
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: null, agent: books('b7') });
    hover.set(null, 'agent');
    expect(seen(hover)).toEqual({ drawn: null, user: null, agent: null });
  });

  it('the hover set last is the one drawn: the person\'s after the agent\'s, and the agent\'s after that', () => {
    const hover = createDashboardHover();
    hover.set(books('b7'), 'agent');
    hover.set(books('b2'));
    expect(seen(hover)).toEqual({ drawn: books('b2'), user: books('b2'), agent: books('b7') });
    hover.set(books('b8'), 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b8'), user: books('b2'), agent: books('b8') });
    hover.set(books('b3'));
    expect(seen(hover).drawn).toEqual(books('b3'));
    // the person's ends: the agent's still stands and shows again
    hover.set(null);
    expect(seen(hover)).toEqual({ drawn: books('b8'), user: null, agent: books('b8') });
  });

  it('a pin under the agent\'s rows: the pin is the person\'s, and shows again when the agent clears', () => {
    const hover = createDashboardHover();
    hover.pin(pinOf('b1'));
    hover.set(books('b7'), 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: books('b1'), agent: books('b7') });
    expect(hover.pinned()).toEqual(pinOf('b1'));
    hover.set(null, 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b1'), user: books('b1'), agent: null });
  });

  it('a pin under both: as each transient hover ends the other shows, then the pin; the agent\'s own is never the pin', () => {
    const hover = createDashboardHover();
    hover.pin(pinOf('b1'));
    hover.set(books('b2'));
    hover.set(books('b7'), 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: books('b2'), agent: books('b7') });
    hover.set(null, 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b2'), user: books('b2'), agent: null });
    hover.set(null);
    expect(seen(hover)).toEqual({ drawn: books('b1'), user: books('b1'), agent: null });
    // and the other way round
    hover.set(books('b7'), 'agent');
    hover.set(books('b2'));
    hover.set(null);
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: books('b1'), agent: books('b7') });
    hover.pin(null);
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: null, agent: books('b7') });
  });

  it('the same rows again from one actor is no change: nobody is told, and it does not go on top', () => {
    const hover = createDashboardHover();
    hover.set(books('b2'));
    hover.set(books('b7'), 'agent');
    const heard = vi.fn();
    hover.subscribe(heard);
    // the pointer moves inside the same mark
    hover.set(books('b2'));
    hover.set(books('b2'), 'user');
    hover.set(books('b7'), 'agent');
    hover.set(null, 'system');
    expect(heard).not.toHaveBeenCalled();
    expect(seen(hover).drawn).toEqual(books('b7'));
  });

  it('a hover with no ids ends that actor\'s hover, and only that one', () => {
    const hover = createDashboardHover();
    hover.set(books('b2'));
    hover.set(books('b7'), 'agent');
    hover.set(books(), 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b2'), user: books('b2'), agent: null });
  });

  it('listeners are told once for each change of what is drawn or of an actor\'s own hover, and never otherwise', () => {
    const hover = createDashboardHover();
    const heard = vi.fn();
    hover.subscribe(heard);
    const steps: readonly [string, () => void, number][] = [
      ['the person hovers', () => hover.set(books('b2')), 1],
      ['the agent lights rows over it', () => hover.set(books('b7'), 'agent'), 1],
      ['the agent lights the same rows', () => hover.set(books('b7'), 'agent'), 0],
      ['the person moves to another mark under the agent\'s rows: their own hover changed, and is now the one drawn', () => hover.set(books('b3')), 1],
      ['the agent clears', () => hover.set(null, 'agent'), 1],
      ['the agent clears again', () => hover.set(null, 'agent'), 0],
      ['the person moves off', () => hover.set(null), 1],
      ['the person moves off again', () => hover.set(null), 0],
      ['a clear from an actor that lit nothing', () => hover.set(null, 'system'), 0],
    ];
    for (const [name, step, told] of steps) {
      heard.mockClear();
      step();
      expect(heard, name).toHaveBeenCalledTimes(told);
    }
  });
});

describe('whose voice a `set` speaks in', () => {
  it('no actor named is the person; so is a second argument that is not an actor', () => {
    const hover = createDashboardHover();
    hover.set(books('b2'), undefined);
    expect(hover.of('user')).toEqual(books('b2'));
    // a host that hands `set` to a callback of its own, which passes something else second
    (hover.set as (next: HoverState, more: unknown) => void)(books('b3'), { type: 'pointermove' });
    (hover.set as (next: HoverState, more: unknown) => void)(books('b4'), 0);
    expect(seen(hover)).toEqual({ drawn: books('b4'), user: books('b4'), agent: null });
  });

  it('each of the session\'s three actors holds its own', () => {
    const hover = createDashboardHover();
    const actors: readonly Actor[] = ['user', 'agent', 'system'];
    actors.forEach((actor, i) => hover.set(books(`b${i}`), actor));
    expect(actors.map((actor) => hover.of(actor))).toEqual([books('b0'), books('b1'), books('b2')]);
    expect(hover.get()).toEqual(books('b2'));
    hover.set(null, 'system');
    expect(hover.get()).toEqual(books('b1'));
    expect(hover.of('system')).toBeNull();
  });

  it('a chart\'s voice (`hoverPortOn` over `set`) is the person\'s', () => {
    const hover = createDashboardHover();
    hover.set(books('b7'), 'agent');
    const port = hoverPortOn(hover.get(), 'books', hover.set);
    port.say?.(['b2']);
    expect(seen(hover)).toEqual({ drawn: books('b2'), user: books('b2'), agent: books('b7') });
    port.say?.(null);
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: null, agent: books('b7') });
  });

  it('the store\'s `set` is the on-screen option as it stands: the library lights rows in the agent\'s voice', () => {
    const hover = createDashboardHover();
    hover.set(books('b2'));
    // the type a host's `onScreen({ hover })` takes, and the call the library makes on it
    const light: NonNullable<OnScreenOptions['hover']> = hover.set;
    light({ table: 'books', ids: ['b7'] }, 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: books('b2'), agent: books('b7') });
    light(null, 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b2'), user: books('b2'), agent: null });
    // a wrapper that drops the actor speaks as the person: the agent's rows overwrite the person's hover
    const dropped: NonNullable<OnScreenOptions['hover']> = (state) => hover.set(state);
    dropped({ table: 'books', ids: ['b7'] }, 'agent');
    expect(seen(hover)).toEqual({ drawn: books('b7'), user: books('b7'), agent: null });
  });
});

describe('with one actor it is the store it was', () => {
  /** The store as it was: one transient hover over a pin. Written here, from the rule, as the oracle. */
  function one(): { get(): HoverState; set(next: HoverState): boolean; pin(next: HoverPin | null): boolean } {
    let transient: HoverState = null;
    let pinned: HoverPin | null = null;
    const text = (value: unknown): string => JSON.stringify(value);
    return {
      get: () => transient ?? pinned?.rows ?? null,
      set: (next) => {
        const now = next === null || next.ids.length === 0 ? null : next;
        if (text(now) === text(transient)) return false;
        transient = now;
        return true;
      },
      pin: (next) => {
        const now = next === null || next.rows.ids.length === 0 ? null : next;
        if (text(now?.rows) === text(pinned?.rows)) return false;
        pinned = now;
        return true;
      },
    };
  }

  it.each(['user', undefined] as const)('a generated run of `set` and `pin` (actor: %s) reads and tells as the one-hover store does', (actor) => {
    // a small generator with a fixed seed, so a failing run is the same run again
    let state = 20261209;
    const pick = (most: number): number => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state % most;
    };
    const rows = (): HoverState => [null, books(), books('b1'), books('b2'), books('b1', 'b2'), { table: 'loans', ids: ['b1'] }][pick(6)]!;
    for (let round = 0; round < 40; round += 1) {
      const hover = createDashboardHover();
      const oracle = one();
      const heard = vi.fn();
      hover.subscribe(heard);
      for (let step = 0; step < 30; step += 1) {
        heard.mockClear();
        let changed: boolean;
        if (pick(3) === 0) {
          const next = rows();
          const pin = next === null ? null : { owner: PRESS, key: 'coastal', rows: next };
          hover.pin(pin);
          changed = oracle.pin(pin);
        } else {
          const next = rows();
          if (actor === undefined) hover.set(next);
          else hover.set(next, actor);
          changed = oracle.set(next);
        }
        expect(heard).toHaveBeenCalledTimes(changed ? 1 : 0);
        expect(hover.get()).toEqual(oracle.get());
        expect(hover.of('user')).toEqual(oracle.get());
        expect(hover.of('agent')).toBeNull();
      }
    }
  });
});
