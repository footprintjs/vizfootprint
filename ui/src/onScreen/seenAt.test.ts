// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { seenAt } from './seenAt.js';

const page = document as unknown as { elementFromPoint?: (x: number, y: number) => Element | null };
afterEach(() => {
  delete page.elementFromPoint;
  document.body.innerHTML = '';
});

function chart(): { readonly target: Element; readonly inner: Element; readonly cover: Element } {
  document.body.innerHTML = '<div id="target"><span id="inner"></span></div><div id="cover"></div>';
  return { target: document.getElementById('target')!, inner: document.getElementById('inner')!, cover: document.getElementById('cover')! };
}

describe('seenAt', () => {
  it('is seen when the topmost element there is the element or inside it', () => {
    const { target, inner } = chart();
    page.elementFromPoint = () => target;
    expect(seenAt(target, { x: 10, y: 10 })).toEqual({ seen: 'yes' });
    page.elementFromPoint = () => inner;
    expect(seenAt(target, { x: 10, y: 10 })).toEqual({ seen: 'yes' });
  });

  it('names what covers it', () => {
    const { target, cover } = chart();
    page.elementFromPoint = () => cover;
    expect(seenAt(target, { x: 10, y: 10 })).toEqual({ seen: 'no', reason: 'covered', by: cover });
  });

  it.each([[-1, 10], [10, -1], [window.innerWidth, 10], [10, window.innerHeight], [Number.NaN, 10]])('a point outside the window (%s, %s) is not seen', (x, y) => {
    const { target } = chart();
    page.elementFromPoint = () => target;
    expect(seenAt(target, { x, y })).toEqual({ seen: 'no', reason: 'outside-window' });
  });

  it('an element not in the page is not seen', () => {
    expect(seenAt(document.createElement('div'), { x: 1, y: 1 })).toEqual({ seen: 'no', reason: 'not-in-page' });
  });

  it('where the page cannot hit-test, it is unknown, never yes', () => {
    const { target } = chart();
    expect(seenAt(target, { x: 1, y: 1 })).toEqual({ seen: 'unknown', reason: 'no-hit-test' });
    page.elementFromPoint = () => null;
    expect(seenAt(target, { x: 1, y: 1 })).toEqual({ seen: 'unknown', reason: 'no-hit-test' });
  });

  it('a document with no window has no window to be inside', () => {
    const detached = document.implementation.createHTMLDocument('');
    const el = detached.body.appendChild(detached.createElement('div'));
    expect(seenAt(el, { x: 1, y: 1 })).toEqual({ seen: 'no', reason: 'outside-window' });
  });
});
