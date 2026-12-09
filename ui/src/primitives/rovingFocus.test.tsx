// @vitest-environment jsdom
/**
 * ROVING FOCUS — a list that is one tab stop (the WAI-ARIA roving `tabindex`).
 *
 * | case                                    | what is checked                                                     |
 * |-----------------------------------------|---------------------------------------------------------------------|
 * | the stop                                | exactly one item has tabIndex 0: the first, until focus lands       |
 * | every moving key, vertical              | Up, Down, Home, End, Page Up, Page Down; no wrap; scroll prevented   |
 * | every moving key, horizontal            | Left, Right, Home, End; Up/Down and the page keys are not its        |
 * | a key that is not a moving key          | left alone: not handled, not prevented                               |
 * | a modified key                          | Alt, Ctrl or Meta with an arrow is the browser's or the host's       |
 * | focus memory                            | the stop stays on the item that last held focus, by key, across a    |
 * |                                         | re-sort; when that item leaves, the item at its place takes the stop |
 * | the focused item leaves                 | focus goes with the stop; focus not in the list is never taken       |
 * | focus taken elsewhere while it leaves   | another part of the page takes focus in the same draw: not taken back|
 * | a blur that reaches another item        | the item holding focus is still the one remembered                   |
 * | an empty list                           | no stop, and no key moves                                            |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { rovingTarget, useRovingFocus } from './rovingFocus.js';

afterEach(cleanup);

function List({ keys, orientation, stray }: { readonly keys: readonly string[]; readonly orientation?: 'vertical' | 'horizontal'; readonly stray?: string }): JSX.Element {
  const roving = useRovingFocus({ keys, ...(orientation === undefined ? {} : { orientation }), pageSize: 3 });
  return (
    <div>
      <button type="button">before</button>
      <ul data-active={roving.active ?? 'none'}>
        {keys.map((key) => {
          const props = roving.itemProps(key);
          return (
            <li key={key} data-key={key} tabIndex={props.tabIndex} ref={props.ref} onFocus={props.onFocus} onBlur={props.onBlur} onKeyDown={(e) => roving.onKeyDown(e)}>
              {key}
            </li>
          );
        })}
      </ul>
      {stray !== undefined && <span data-stray={stray} tabIndex={-1} onFocus={roving.itemProps(stray).onFocus}>{stray}</span>}
      <button type="button" onClick={() => roving.focusKey('nope')}>after</button>
    </div>
  );
}

/** Another part of the page that takes focus while the page is drawn (as an opening dialog or an autofocus field does). */
function Elsewhere({ takeFocus }: { readonly takeFocus: boolean }): JSX.Element {
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (takeFocus) field.current!.focus();
  }, [takeFocus]);
  return <input ref={field} aria-label="elsewhere" />;
}

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const stops = (c: HTMLElement): string[] => [...c.querySelectorAll('li[tabindex="0"]')].map((li) => li.getAttribute('data-key')!);
const item = (c: HTMLElement, key: string): HTMLElement => c.querySelector(`li[data-key="${key}"]`)!;
/** Focus an element as a person would, with React's state settled after it. */
const focusOn = (el: HTMLElement): void => act(() => el.focus());

describe('one tab stop', () => {
  it('focus on an element the list does not hold leaves the stop where it was', () => {
    const { container } = render(<List keys={KEYS} stray="z" />);
    focusOn(item(container, 'c'));
    focusOn(container.querySelector<HTMLElement>('[data-stray]')!);
    expect(stops(container)).toEqual(['c']);
  });

  it('only the first item is in the tab order before focus lands anywhere', () => {
    const { container } = render(<List keys={KEYS} />);
    expect(stops(container)).toEqual(['a']);
    expect(container.querySelectorAll('li[tabindex="-1"]')).toHaveLength(KEYS.length - 1);
  });

  it('an empty list has no stop, and no key moves', () => {
    const { container } = render(<List keys={[]} />);
    expect(container.querySelector('ul')!.getAttribute('data-active')).toBe('none');
  });
});

describe('the moving keys', () => {
  it.each([
    ['ArrowDown', 'c', 'd'],
    ['ArrowUp', 'c', 'b'],
    ['Home', 'c', 'a'],
    ['End', 'c', 'g'],
    ['PageDown', 'c', 'f'],
    ['PageUp', 'c', 'a'],
    ['PageDown', 'f', 'g'], // clamped, no wrap
    ['ArrowDown', 'g', 'g'],
    ['ArrowUp', 'a', 'a'],
  ])('vertical: %s from %s lands on %s', (key, from, to) => {
    const { container } = render(<List keys={KEYS} />);
    focusOn(item(container, from));
    const event = fireEvent.keyDown(item(container, from), { key });
    expect(event).toBe(false); // handled: the browser's scroll is prevented
    expect(document.activeElement).toBe(item(container, to));
    expect(stops(container)).toEqual([to]);
  });

  it.each([
    ['ArrowRight', 'b', 'c'],
    ['ArrowLeft', 'b', 'a'],
    ['Home', 'd', 'a'],
    ['End', 'b', 'g'],
  ])('horizontal: %s from %s lands on %s', (key, from, to) => {
    const { container } = render(<List keys={KEYS} orientation="horizontal" />);
    focusOn(item(container, from));
    fireEvent.keyDown(item(container, from), { key });
    expect(document.activeElement).toBe(item(container, to));
  });

  it.each(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'])('horizontal: %s is not this list’s key', (key) => {
    const { container } = render(<List keys={KEYS} orientation="horizontal" />);
    focusOn(item(container, 'c'));
    expect(fireEvent.keyDown(item(container, 'c'), { key })).toBe(true); // not prevented
    expect(document.activeElement).toBe(item(container, 'c'));
  });

  it.each(['Enter', ' ', 'Tab', 'x'])('the key %j is left to the item', (key) => {
    const { container } = render(<List keys={KEYS} />);
    focusOn(item(container, 'b'));
    expect(fireEvent.keyDown(item(container, 'b'), { key })).toBe(true);
    expect(document.activeElement).toBe(item(container, 'b'));
  });

  it.each([{ altKey: true }, { ctrlKey: true }, { metaKey: true }])('a modified arrow is not the list’s: %o', (mod) => {
    const { container } = render(<List keys={KEYS} />);
    focusOn(item(container, 'b'));
    expect(fireEvent.keyDown(item(container, 'b'), { key: 'ArrowDown', ...mod })).toBe(true);
    expect(document.activeElement).toBe(item(container, 'b'));
  });

  it('rovingTarget answers null for a key that moves nothing', () => {
    expect(rovingTarget('Escape', 2, 5, 'vertical', 10)).toBeNull();
  });
});

describe('focus memory', () => {
  it('the item that last held focus keeps the stop after focus leaves the list', () => {
    const { container, getByText } = render(<List keys={KEYS} />);
    focusOn(item(container, 'd'));
    focusOn(getByText('before'));
    expect(stops(container)).toEqual(['d']);
  });

  it('a click (any focus) on an item moves the stop to it', () => {
    const { container } = render(<List keys={KEYS} />);
    fireEvent.focus(item(container, 'e'));
    expect(stops(container)).toEqual(['e']);
  });

  it('the stop follows its item through a re-sort, by key', () => {
    const { container, rerender } = render(<List keys={KEYS} />);
    focusOn(item(container, 'b'));
    rerender(<List keys={[...KEYS].reverse()} />);
    expect(stops(container)).toEqual(['b']);
  });

  it('when its item leaves, the item now at its place takes the stop (or the last one)', () => {
    const { container, rerender } = render(<List keys={KEYS} />);
    focusOn(item(container, 'c'));
    rerender(<List keys={['a', 'b', 'd', 'e']} />);
    expect(stops(container)).toEqual(['d']);
    focusOn(item(container, 'e'));
    rerender(<List keys={['a']} />);
    expect(stops(container)).toEqual(['a']);
  });

  it('the item holding focus leaves: focus goes to the item that takes the stop', () => {
    const { container, rerender } = render(<List keys={KEYS} />);
    focusOn(item(container, 'c'));
    act(() => rerender(<List keys={['a', 'b', 'd', 'e']} />));
    expect(document.activeElement).toBe(item(container, 'd'));
    expect(stops(container)).toEqual(['d']);
    // and again from the last item: the new last one takes focus
    focusOn(item(container, 'e'));
    act(() => rerender(<List keys={['a', 'b']} />));
    expect(document.activeElement).toBe(item(container, 'b'));
  });

  it('focus elsewhere is never taken when the remembered item leaves', () => {
    const { container, rerender, getByText } = render(<List keys={KEYS} />);
    focusOn(item(container, 'c'));
    focusOn(getByText('after'));
    act(() => rerender(<List keys={['a', 'b', 'd']} />));
    expect(document.activeElement).toBe(getByText('after'));
    expect(stops(container)).toEqual(['d']);
  });

  it('focus put down on the page before the item leaves is not taken up', async () => {
    const { container, rerender } = render(<List keys={KEYS} />);
    focusOn(item(container, 'd'));
    await act(async () => item(container, 'd').blur());
    act(() => rerender(<List keys={['a', 'b']} />));
    expect(document.activeElement).toBe(document.body);
  });

  it('focus moved elsewhere in the same turn as the item leaves is not taken back', () => {
    const { container, rerender, getByText } = render(<List keys={KEYS} />);
    focusOn(item(container, 'c'));
    act(() => {
      getByText('before').focus();
      rerender(<List keys={['a', 'b', 'd']} />);
    });
    expect(document.activeElement).toBe(getByText('before'));
  });

  it('focus another part of the page takes in the draw that removes the item is not taken back', () => {
    // no blur reaches the item here: it is off the page before the other part takes focus, so the
    // list still remembers it held focus, and must see that focus is no longer on nothing
    const { container, rerender, getByLabelText } = render(<><List keys={KEYS} /><Elsewhere takeFocus={false} /></>);
    focusOn(item(container, 'c'));
    act(() => rerender(<><List keys={['a', 'b', 'd']} /><Elsewhere takeFocus /></>));
    expect(document.activeElement).toBe(getByLabelText('elsewhere'));
    expect(stops(container)).toEqual(['d']);
  });

  it('a blur that reaches another item does not forget the item holding focus', () => {
    const { container, rerender } = render(<List keys={KEYS} />);
    focusOn(item(container, 'c'));
    fireEvent.blur(item(container, 'b'));
    act(() => rerender(<List keys={['a', 'b', 'd']} />));
    expect(document.activeElement).toBe(item(container, 'd'));
  });

  it('a host that removes the item from its own blur handler: focus went to the page, and is not taken back', () => {
    const { container, rerender } = render(<List keys={KEYS} />);
    focusOn(item(container, 'c'));
    act(() => {
      // a delivered blur is focus really leaving: the item is blurred to the page, then removed in
      // the same turn, before the effect runs
      item(container, 'c').blur();
      rerender(<List keys={['a', 'b', 'd']} />);
    });
    expect(document.activeElement).toBe(document.body);
    expect(stops(container)).toEqual(['d']);
  });

  it('a blur the removal itself fires (as some browsers do) does not stop focus following the stop', async () => {
    // Outside act(), as a host's update runs, with the browser's removal blurring the focused node as
    // it is taken off the page. React does not deliver events while it commits (react-dom 18 ·
    // prepareForCommit turns its event system off), so this blur never reaches the item's onBlur.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const actEnvironment = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    const removeChild = Node.prototype.removeChild;
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
    try {
      root.render(<List keys={KEYS} />);
      await settle();
      item(host, 'c').focus();
      await settle();
      // the browser's removal: the focused node is blurred as it is taken off the page
      Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
        const node: Node = child;
        if (node === document.activeElement) {
          node.dispatchEvent(new FocusEvent('blur'));
          node.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        }
        return removeChild.call(this, child) as T;
      };
      root.render(<List keys={['a', 'b', 'd']} />);
      await settle();
      await settle();
      expect(document.activeElement).toBe(item(host, 'd'));
    } finally {
      Node.prototype.removeChild = removeChild;
      root.unmount();
      host.remove();
      env.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
    }
  });

  it('focusing a key the list does not hold does nothing', () => {
    const { container, getByText } = render(<List keys={KEYS} />);
    focusOn(item(container, 'b'));
    fireEvent.click(getByText('after'));
    expect(stops(container)).toEqual(['b']);
  });
});
