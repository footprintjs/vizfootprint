/**
 * The continuations one registration holds (`./continuations.ts`).
 *
 * | case                                                   | held                                              |
 * |--------------------------------------------------------|---------------------------------------------------|
 * | a fifth cut is opened                                  | the oldest cut and every continuation of it go    |
 * | a cut is issued its 1,025th continuation               | the oldest continuation of that cut goes          |
 * | a page is served (`renew`, then `hold`)                | its own continuation and the next are the newest  |
 * | a continuation for a cut that is no longer held        | not held                                          |
 * | the store is cleared                                   | nothing                                           |
 */
import { describe, expect, it } from 'vitest';
import { continuationsPerCut, continuationStore, cutsHeld } from './continuations.js';

const cut = name => ({ name });

describe('the continuation store', () => {
  it('states its two bounds', () => {
    expect({ cutsHeld, continuationsPerCut }).toEqual({ cutsHeld: 4, continuationsPerCut: 1024 });
  });

  it('finds a held continuation and the one already issued for a position', () => {
    const store = continuationStore();
    const a = cut('a');
    store.open(a);
    store.hold(a, 0, 't0');
    expect(store.at('t0')).toEqual({ cut: a, from: 0 });
    expect(store.issuedAt(a, 0)).toBe('t0');
    expect(store.issuedAt(a, 20)).toBeUndefined();
    expect(store.at('never issued')).toBeUndefined();
    expect(store.size()).toEqual({ cuts: 1, continuations: 1 });
  });

  it('drops the oldest cut, with every continuation of it, when a fifth is opened', () => {
    const store = continuationStore();
    const cuts = ['a', 'b', 'c', 'd', 'e'].map(cut);
    for (const [index, one] of cuts.slice(0, 4).entries()) {
      store.open(one);
      store.hold(one, 0, 'first-' + index);
      store.hold(one, 20, 'second-' + index);
    }
    expect(store.size()).toEqual({ cuts: 4, continuations: 8 });
    store.open(cuts[4]);
    expect(store.size()).toEqual({ cuts: 4, continuations: 6 });
    expect(store.at('first-0')).toBeUndefined();
    expect(store.at('second-0')).toBeUndefined();
    expect(store.at('first-1')).toEqual({ cut: cuts[1], from: 0 });
    expect(store.issuedAt(cuts[0], 0)).toBeUndefined();
  });

  it('keeps the newest 1,024 continuations of a cut, whatever the number issued', () => {
    const store = continuationStore();
    const a = cut('a');
    store.open(a);
    for (let from = 0; from < 5000; from++) store.hold(a, from, 't' + from);
    expect(store.size()).toEqual({ cuts: 1, continuations: 1024 });
    expect(store.at('t3975')).toBeUndefined();
    expect(store.at('t3976')).toEqual({ cut: a, from: 3976 });
    expect(store.at('t4999')).toEqual({ cut: a, from: 4999 });
    expect(store.issuedAt(a, 3975)).toBeUndefined();
  });

  it('a renewed continuation is the newest, so serving its page never drops it', () => {
    const store = continuationStore();
    const a = cut('a');
    store.open(a);
    for (let from = 0; from < continuationsPerCut; from++) store.hold(a, from, 't' + from);
    // the page that `t0` opens is served again with another size: `t0` is renewed, then the new position is held
    store.renew(a, 0);
    store.hold(a, 5000, 'new');
    expect(store.at('t0')).toEqual({ cut: a, from: 0 });
    expect(store.at('new')).toEqual({ cut: a, from: 5000 });
    expect(store.at('t1')).toBeUndefined();
    expect(store.size()).toEqual({ cuts: 1, continuations: 1024 });
  });

  it('holds and renews nothing for a cut or a position it does not hold', () => {
    const store = continuationStore();
    const [a, gone] = [cut('a'), cut('gone')];
    store.open(a);
    store.hold(gone, 0, 'late');
    store.renew(gone, 0);
    store.renew(a, 40);
    expect(store.at('late')).toBeUndefined();
    expect(store.size()).toEqual({ cuts: 1, continuations: 0 });
  });

  it('holds nothing once cleared', () => {
    const store = continuationStore();
    const a = cut('a');
    store.open(a);
    store.hold(a, 0, 't0');
    store.clear();
    expect(store.size()).toEqual({ cuts: 0, continuations: 0 });
    expect(store.at('t0')).toBeUndefined();
  });
});
