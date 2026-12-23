/** Samples drawn, pressed and taken away again. No browser here: `live.browser.mjs` has one. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { snippet } from './support/page.mjs';

// React looks for a page when it is loaded, so the page comes first. The page takes only signals of its own kind.
const { window } = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
Object.assign(globalThis, { window, document: window.document, AbortController: window.AbortController, IS_REACT_ACT_ENVIRONMENT: true });
const { StrictMode, act, createElement } = await import('react');
const { createRoot } = await import('react-dom/client');

/** Draws a sample, and hands back what a person can read and press in it. */
async function open(Sample) {
  const root = createRoot(document.body.appendChild(document.createElement('main')));
  after(() => act(() => root.unmount()));
  await act(async () => root.render(createElement(Sample)));
  const named = (name) => [...document.querySelectorAll('[role="button"], button')].filter((control) => name.test(control.getAttribute('aria-label') ?? control.textContent));
  return {
    names: (name) => named(name).map((control) => control.getAttribute('aria-label')),
    press: (name) => act(async () => named(name)[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true }))),
  };
}

test('the first dashboard does what its page says: press North, press South, step back', async () => {
  const { default: Dashboard } = await snippet('start.tsx');
  const page = await open(Dashboard);
  const products = () => page.names(/^select (Tea|Coffee)/);
  assert.deepEqual(products(), ['select Tea (52)', 'select Coffee (46)']);
  await page.press(/^select North/);
  const north = ['select Tea (12)', 'select Coffee (30)'];
  assert.deepEqual(products(), north);
  await page.press(/^select South/);
  assert.deepEqual(products(), ['select Tea (25)', 'select Coffee (16)']);
  await page.press(/^Step back/);
  assert.deepEqual(products(), north);
});

test('a press on the grouped chart is a person’s step', async () => {
  const { session } = await snippet('connect.ts');
  const { NumberOfFlights } = await snippet('adjust.tsx');
  const before = session.commits('path').length;
  const page = await open(NumberOfFlights);
  await page.press(/Seattle/);
  const steps = session.commits('path');
  assert.equal(steps.length, before + 1);
  assert.deepEqual([steps.at(-1).value, steps.at(-1).cause.requestedBy], ['Seattle', 'user']);
});

test('a map of boxes stops listening when it leaves the page, in strict mode too', async () => {
  const [{ openKitchen }, { default: Inside }] = await Promise.all(['kitchen.ts', 'examples/inside.tsx'].map((file) => snippet(`../gallery/${file}`)));
  const { session, view } = openKitchen();
  let listening = 0;
  const counted = {
    ...view,
    subscribe(listener) {
      const stop = view.subscribe(listener);
      listening += 1;
      return () => { listening -= 1; stop(); };
    },
  };
  const root = createRoot(document.body.appendChild(document.createElement('main')));
  await act(async () => root.render(createElement(StrictMode, null, createElement(Inside, { session, view: counted }))));
  assert.equal(document.querySelectorAll('main:last-child [data-node]').length > 0, true);
  assert.equal(listening > 0, true);
  await act(async () => root.unmount());
  assert.equal(listening, 0);
});
