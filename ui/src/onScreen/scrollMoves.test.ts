// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scrollMoves } from './scrollMoves.js';

describe('scrollMoves', () => {
  let heard: Event[] = [];
  const hear = (event: Event): void => void heard.push(event);
  beforeEach(() => {
    heard = [];
    window.addEventListener('scroll', hear, true);
    document.body.innerHTML = '<main id="page"><section id="frame"><svg id="chart"></svg></section><ul id="chat"></ul></main>';
  });
  afterEach(() => {
    window.removeEventListener('scroll', hear, true);
    document.body.replaceChildren();
  });
  const at = (id: string): Element => document.getElementById(id)!;
  const scroll = (target: EventTarget): Event => {
    target.dispatchEvent(new Event('scroll'));
    return heard.at(-1)!;
  };

  it('the window, the document and every box the element lies in carry it along', () => {
    for (const target of [window, document, at('page'), at('frame'), at('chart')]) expect(scrollMoves(scroll(target), at('chart'))).toBe(true);
  });

  it('a box beside it does not', () => {
    expect(scrollMoves(scroll(at('chat')), at('chart'))).toBe(false);
    expect(scrollMoves(scroll(at('chart')), at('frame'))).toBe(false);
  });

  it('an element in a shadow tree is carried by the boxes around its host', () => {
    const inner = at('frame').attachShadow({ mode: 'closed' }).appendChild(document.createElement('div'));
    expect(scrollMoves(scroll(at('page')), inner)).toBe(true);
    expect(scrollMoves(scroll(at('chat')), inner)).toBe(false);
  });

  it('a scroll told by nobody is the page’s', () => {
    expect(scrollMoves(new Event('scroll'), at('chart'))).toBe(true);
  });
});
