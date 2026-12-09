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

  describe('inside shadow DOM (the document answers the host, as browsers retarget a hit)', () => {
    type HitRoot = ShadowRoot & { elementFromPoint?: (x: number, y: number) => Element | null };
    function shadowed(mode: 'open' | 'closed'): { readonly host: Element; readonly root: HitRoot; readonly target: Element; readonly sibling: Element } {
      document.body.innerHTML = '<div id="host"></div>';
      const host = document.getElementById('host')!;
      const root = host.attachShadow({ mode }) as HitRoot;
      root.innerHTML = '<div id="t"><b></b></div><div id="s"></div>';
      page.elementFromPoint = () => host;
      return { host, root, target: root.getElementById('t')!, sibling: root.getElementById('s')! };
    }

    it('an element inside an open root is seen when the hit lands on it (the reviewed case: it said "covered by the host")', () => {
      const { root, target } = shadowed('open');
      root.elementFromPoint = () => target.firstElementChild;
      expect(seenAt(target, { x: 5, y: 5 })).toEqual({ seen: 'yes' });
    });

    it('a host counts what is inside its shadow tree as inside it', () => {
      const { host, root, target } = shadowed('open');
      root.elementFromPoint = () => target;
      expect(seenAt(host, { x: 5, y: 5 })).toEqual({ seen: 'yes' });
    });

    it('another element inside the same root covers it', () => {
      const { root, target, sibling } = shadowed('open');
      root.elementFromPoint = () => sibling;
      expect(seenAt(target, { x: 5, y: 5 })).toEqual({ seen: 'no', reason: 'covered', by: sibling });
    });

    it('nested open roots are walked to the deepest element', () => {
      const { root, target } = shadowed('open');
      const inner = target.attachShadow({ mode: 'open' }) as HitRoot;
      inner.innerHTML = '<i></i>';
      const deepest = inner.querySelector('i')!;
      root.elementFromPoint = () => target;
      inner.elementFromPoint = () => deepest;
      expect(seenAt(deepest, { x: 5, y: 5 })).toEqual({ seen: 'yes' });
      inner.elementFromPoint = () => null;
      expect(seenAt(deepest, { x: 5, y: 5 })).toEqual({ seen: 'no', reason: 'covered', by: target });
    });

    it('where the open root answers its own host or nothing, the host is what is there', () => {
      const { host, root, target } = shadowed('open');
      root.elementFromPoint = () => host;
      expect(seenAt(target, { x: 5, y: 5 })).toEqual({ seen: 'no', reason: 'covered', by: host });
    });

    it('a closed root cannot be entered: unknown, never covered', () => {
      const { target } = shadowed('closed');
      expect(seenAt(target, { x: 5, y: 5 })).toEqual({ seen: 'unknown', reason: 'closed-shadow-root' });
      // an element outside that host is still covered by it
      const outside = document.body.appendChild(document.createElement('p'));
      expect(seenAt(outside, { x: 5, y: 5 })).toMatchObject({ seen: 'no', reason: 'covered' });
    });

    it('an open root that cannot hit-test is unknown', () => {
      const { target } = shadowed('open');
      expect(seenAt(target, { x: 5, y: 5 })).toEqual({ seen: 'unknown', reason: 'no-hit-test' });
    });
  });
});
