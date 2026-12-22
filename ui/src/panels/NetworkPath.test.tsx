// @vitest-environment jsdom
/** The path on top: its steps, one act for a press, what it says, and where the focus is when steps go away. */
import { act as settled, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { asks, nameOf, shopMap, things, type ShopMap } from '../binding/network/shopMap.fixture.js';
import { NetworkPath } from './NetworkPath.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const frame = (path: readonly unknown[], options: ShopMap = {}) => ({ ...shopMap(path, options), nameOf });
const DONE = { kind: 'dispatched', result: { ok: true } } as NetworkAnswer;
const steps = () => screen.getAllByRole('listitem').map(({ textContent }) => textContent);
const step = (name: string) => screen.getByRole('button', { name });
const status = () => screen.getByRole('status').textContent;
const press = (name: string) => settled(async () => { step(name).focus(); fireEvent.click(step(name)); await Promise.resolve(); });

/** The path over a drawing whose answers the test gives. */
function host(path: readonly unknown[], options?: ShopMap) {
  const acts: NetworkGesture[] = [];
  let answer: () => Promise<NetworkAnswer> | void = () => Promise.resolve(DONE);
  const act = (gesture: NetworkGesture) => { acts.push(gesture); return answer(); };
  const view = render(<NetworkPath frame={frame(path, options)} act={act} />);
  return { acts, view, answerWith(next: typeof answer) { answer = next; }, go(to: readonly unknown[], more?: ShopMap) { view.rerender(<NetworkPath frame={frame(to, more)} act={act} />); } };
}

/** Three rows so deep that the path is six steps long. */
const DEEP = ['a', 'b', 'c', 'd', 'e'];
const deep = () => {
  const levels = shopMap(DEEP.slice(0, 1), { rows: [{ id: 'x', area: 'a', dept: 'b' }], lines: [] });
  return (length: number) => ({ ...levels, network: { ...levels.network, path: DEEP.slice(0, length) } });
};

describe('what it shows', () => {
  it('is a list in a navigation with the last step marked', () => {
    host(['back', 'bakery']);
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).querySelector('ol')).not.toBeNull();
    expect(steps()).toEqual(['All', 'Back of house', 'Bakery']);
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-current'))).toEqual([null, null, 'location']);
    expect(status()).toBe('');
  });

  it('takes a name for the first step and a class', () => {
    render(<NetworkPath frame={frame([])} act={() => undefined} first="The shop" className="mine" />);
    expect(steps()).toEqual(['The shop']);
    expect(step('The shop').getAttribute('aria-current')).toBe('location');
    expect(screen.getByRole('navigation').className).toBe('vzf vzf-path mine');
  });

  it('is one step over a network without boxes', () => {
    const flat = shopMap([]).network.whole;
    render(<NetworkPath frame={{ ...frame([]), network: flat }} act={() => undefined} />);
    expect(steps()).toEqual(['All']);
  });

  it('keeps the first step and the last two of a long path, and opens it in full for good', () => {
    const at = deep();
    const { rerender } = render(<NetworkPath frame={at(3)} act={() => undefined} />);
    expect(steps()).toEqual(['All', 'a', 'b', 'c']);
    rerender(<NetworkPath frame={at(5)} act={() => undefined} />);
    expect(steps()).toEqual(['All', '…', 'd', 'e']);
    step('Show 3 more steps').focus();
    fireEvent.click(step('Show 3 more steps'));
    expect(steps()).toEqual(['All', ...DEEP]);
    expect(document.activeElement).toBe(step('a')); // the first of the steps it opened
    rerender(<NetworkPath frame={at(4)} act={() => undefined} />);
    expect(steps()).toEqual(['All', 'a', 'b', 'c', 'd']);
  });
});

describe('a press', () => {
  it('is one act, and none while the same one is under way', async () => {
    const { acts, answerWith, go } = host(['back', 'bakery']);
    let finish = (_: NetworkAnswer) => {};
    answerWith(() => new Promise((resolve) => { finish = resolve; }));
    await press('Back of house');
    await press('Back of house');
    go(['back']); // drawn before the answer
    await press('Back of house');
    expect(acts).toEqual([{ kind: 'open', path: ['back'] }]);
    await press('All'); // another act
    expect(acts).toHaveLength(2);
    await settled(async () => { finish(DONE); });
    await press('All');
    expect(acts).toHaveLength(3);
  });

  it('says a refusal in its words, until the next press or the next map', async () => {
    const { answerWith, go } = host(['back', 'bakery']);
    answerWith(() => Promise.resolve({ kind: 'dispatched', result: { ok: false, rejection: { detail: 'column "area" is not yours' } } } as never));
    await press('Back of house');
    expect(status()).toBe('column "area" is not yours');
    answerWith(() => undefined);
    await press('Back of house');
    expect(status()).toBe('');
    answerWith(() => Promise.resolve({ kind: 'miss' }));
    await press('Bakery');
    expect(status()).toBe('This map is open already.');
    go(['back', 'bakery'], { selected: [things('id', 'oven')] });
    expect(status()).toBe('This map is open already.');
    go(['front']);
    expect(status()).toBe('');
    // the words are over, also when the person comes back to where they were said
    go(['back', 'bakery']);
    expect(status()).toBe('');
  });

  it('says that nobody knows when it failed, hands the error on, and may be pressed again', async () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    const { acts, answerWith } = host(['back']);
    const lost = new Error('the line is down');
    for (const fail of [() => Promise.reject(lost), () => { throw lost; }]) {
      answerWith(fail);
      await press('All');
      expect(status()).toBe('Something went wrong. It is not known whether this step was recorded.');
    }
    expect(report.mock.calls).toEqual([[lost], [lost]]);
    expect(acts).toHaveLength(2);
  });
});

describe('what is picked and not here', () => {
  it('is named, and one press lets it go', async () => {
    const { acts, go } = host([], { selected: [things('dept', 'cellar'), asks('ask3')] });
    const nav = screen.getByRole('navigation');
    expect([...nav.querySelectorAll('p')].map(({ textContent }) => textContent)).toEqual(['cellar is not in the table now. Let go', 'The edge from mixer to oven is still selected. Let go', '']);
    const [gone, line] = screen.getAllByRole('button', { name: 'Let go' });
    await settled(async () => { fireEvent.click(gone!); fireEvent.click(line!); fireEvent.click(line!); });
    expect(acts).toEqual([{ kind: 'open', path: [] }, { kind: 'clear' }]);
    line!.focus();
    go([]);
    expect(screen.queryByRole('button', { name: 'Let go' })).toBeNull();
    expect(document.activeElement).toBe(step('All'));
  });
});

describe('the focus', () => {
  it('stays on the step that was pressed, which is the last one now', async () => {
    const { go } = host(['back', 'bakery']);
    await press('Back of house');
    go(['back']);
    expect(steps()).toEqual(['All', 'Back of house']);
    expect(document.activeElement).toBe(step('Back of house'));
    expect(step('Back of house').getAttribute('aria-current')).toBe('location');
  });

  it('goes to the last step when somebody else takes its step away, and is taken from nobody', () => {
    const { go } = host(['back', 'bakery']);
    step('Bakery').focus();
    go(['front']);
    expect(document.activeElement).toBe(step('Front of house'));
    step('Front of house').blur();
    go([]);
    expect(document.activeElement).toBe(document.body);
  });

  it('goes to the last step when a long path gets short under the button that would open it', () => {
    const at = deep();
    for (const [length, last] of [[0, 'All'], [2, 'b']] as const) {
      const { rerender, unmount } = render(<NetworkPath frame={at(5)} act={() => undefined} />);
      step('Show 3 more steps').focus();
      rerender(<NetworkPath frame={at(length)} act={() => undefined} />);
      expect(document.activeElement).toBe(step(last));
      unmount();
    }
  });

  it('goes to the last step when the path is opened and gets short at once', () => {
    const at = deep();
    const { rerender } = render(<NetworkPath frame={at(5)} act={() => undefined} />);
    step('Show 3 more steps').focus();
    settled(() => {
      step('Show 3 more steps').click();
      rerender(<NetworkPath frame={at(0)} act={() => undefined} />);
    });
    expect(document.activeElement).toBe(step('All'));
  });
});
