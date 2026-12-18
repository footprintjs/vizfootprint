// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';
import { renderOfflineStory, SlideViewport } from './index.js';

const chart = {
  title: 'Queue', scope: 'Departures', subject: 'C', window: 'May', statistic: 'Mean', unit: 'min',
  image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
};
const first = {title:'Queues', text:'Departures took longer.', charts:[chart]};
const story = { title:'Travel', findings:[first, {...first, charts:[chart,chart]}] };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function measure(frame: HTMLElement, page: HTMLElement) {
  Object.defineProperty(frame, 'clientWidth', {value:960});
  const height = vi.fn(() => 300);
  Object.defineProperty(frame, 'clientHeight', {get:height});
  Object.defineProperty(page, 'offsetHeight', {value:600});
  return height;
}

it('fits the active finding in its own frame and disconnects on exit', () => {
  let resize!: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(read: () => void) { resize = read; }
    observe() {}
    disconnect = disconnect;
  });
  const {container, unmount} = render(<SlideViewport><button>Queue</button></SlideViewport>);
  const frame = container.querySelector<HTMLElement>('[data-vzf-slide-fit]')!;
  const page = frame.firstElementChild as HTMLElement;
  const height = measure(frame, page);
  act(resize);
  expect(page.style.transform).toBe('scale(0.5)');
  height.mockReturnValue(880);
  act(resize);
  expect(page.style.transform).toBe('scale(1)');
  Object.defineProperty(page, 'scrollWidth', {value:1200});
  act(resize);
  expect(page.style.transformOrigin).toBe('top left');
  expect(page.style.transform).toBe('scale(0.8)');
  unmount();
  expect(disconnect).toHaveBeenCalled();
});

it('fits only when requested and keeps the original scroll reader without measurement support', () => {
  vi.stubGlobal('ResizeObserver', undefined);
  const {container} = render(<SlideViewport>Still visible</SlideViewport>);
  expect(container.querySelector('[data-vzf-slide-fit]')).toBeNull();
  expect(container.textContent).toBe('Still visible');
  expect(renderOfflineStory(story)).not.toContain('id="fit"');
  const doc = new DOMParser().parseFromString(renderOfflineStory({...story,fitToScreen:true}),'text/html');
  runInNewContext(doc.scripts[0]!.textContent!, {document:doc});
  doc.getElementById('slides')!.click();
  expect(doc.getElementById('fit')!.hidden).toBe(true);
  expect(doc.querySelector('[data-vzf-slide-fit]')).toBeNull();
});

it('keeps navigation outside fit, resets styles for Blog, and ignores nested articles', () => {
  const html = renderOfflineStory({...story, fitToScreen:true});
  const doc = new DOMParser().parseFromString(html,'text/html');
  const script = doc.scripts[0]!.textContent!;
  expect(html).toContain(createHash('sha256').update(script).digest('base64'));
  const frame = doc.querySelector('main')!;
  const [a,b] = doc.querySelectorAll('article');
  a!.append(doc.createElement('article'));
  const height = measure(frame, a!);
  const scroll = a!.scrollIntoView = vi.fn();
  let resize!: () => void;
  runInNewContext(script, {document:doc, ResizeObserver: class {
    constructor(read: () => void) { resize = read; }
    observe() {}
    disconnect() {}
  }});
  const click = (id:string) => doc.getElementById(id)!.click();
  expect(frame.hasAttribute('data-vzf-slide-fit')).toBe(false);
  click('slides');
  expect(scroll).not.toHaveBeenCalled();
  expect(a!.style.transform).toBe('scale(0.5)');
  height.mockReturnValue(900);
  resize();
  expect(a!.style.transform).toBe('scale(1)');
  click('next');
  expect(a!.hidden).toBe(true);
  expect(b!.hidden).toBe(false);
  expect(doc.getElementById('position')!.textContent).toBe('2 of 2');
  click('fit');
  expect(frame.hasAttribute('data-vzf-slide-fit')).toBe(false);
  expect(b!.style.transform).toBe('');
  click('fit');
  click('previous');
  expect(frame.hasAttribute('data-vzf-slide-fit')).toBe(true);
  click('blog');
  resize();
  expect(a!.style.transform).toBe('');
  expect(frame.hasAttribute('data-vzf-slide-fit')).toBe(false);
  expect([a!.hidden,b!.hidden]).toEqual([false,false]);
});
