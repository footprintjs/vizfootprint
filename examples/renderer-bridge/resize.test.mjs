import { afterEach, expect, it, vi } from 'vitest';
import { resizeCharts } from './resize.mjs';

afterEach(() => vi.unstubAllGlobals());

// Chromium can deliver resize during setViewportSize, or after layout already fits.
function viewport() {
  const listeners = new Set();
  const move = ({ width, height }) => Object.assign(window, { innerWidth: width, innerHeight: height });
  const deliver = (isTrusted = true) => listeners.forEach(fn => fn({ isTrusted }));
  let widths = [];
  const draw = (...sizes) => { widths = sizes; };
  vi.stubGlobal('window', {
    addEventListener(name, fn) { expect(name).toBe('resize'); listeners.add(fn); },
    removeEventListener(name, fn) { expect(name).toBe('resize'); listeners.delete(fn); },
  });
  vi.stubGlobal('document', { querySelectorAll: () => widths.map(width => ({ getBoundingClientRect: () => ({ width }) })) });
  const page = {
    evaluateHandle(fn, args) {
      const watch = fn(args);
      return { watch, evaluate: fn => fn(watch), dispose() {} };
    },
    setViewportSize: move,
  };
  return { page, move, deliver, draw, listeners };
}

it('waits for the actual resize even when both SVGs already fit the phone', async () => {
  const { page, move, deliver, draw, listeners } = viewport();
  const phone = { width: 375, height: 812 };
  page.setViewportSize = target => {
    move({ ...target, height: 810 });
    deliver();
    move(target);
    draw(333, 333);
    deliver(false);
  };
  page.waitForFunction = (ready, { watch }, options) => {
    expect(options.timeout).toBe(3000);
    expect(ready(watch)).toBe(false);
    deliver();
    expect(ready(watch)).toBe(true);
    return { dispose() {} };
  };
  await resizeCharts(page, phone, 333, 3000);
  expect(listeners.size).toBe(0);
});

it('retains an early desktop resize and waits for the second chart too', async () => {
  const { page, move, deliver, draw, listeners } = viewport();
  page.setViewportSize = target => { move(target); deliver(); };
  page.waitForFunction = (ready, { watch }, options) => {
    expect(options.timeout).toBeUndefined();
    draw(380);
    expect(ready(watch)).toBe(false);
    draw(380, 333);
    expect(ready(watch)).toBe(false);
    draw(380, 380);
    expect(ready(watch)).toBe(true);
    return { dispose() {} };
  };
  await resizeCharts(page, { width: 1050, height: 810 }, 380);
  expect(listeners.size).toBe(0);
});

it('removes the observer on a failed viewport change and preserves the failure', async () => {
  const { page, listeners } = viewport();
  page.setViewportSize = () => { throw Error('closed'); };
  await expect(resizeCharts(page, { width: 375, height: 812 }, 333, 3000)).rejects.toThrow('closed');
  expect(listeners.size).toBe(0);
});
