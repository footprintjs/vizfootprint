// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { observeMount } from './unchangedMount.js';

it('keeps a delivered mutation invalid even after both its DOM value and the observer queue return to their initial state', async () => {
  const el = document.createElement('div');
  document.body.append(el);
  const seen = observeMount(el);
  try {
    el.textContent = 'a different paint';
    el.textContent = '';
    await Promise.resolve();
    expect(() => seen.assertUnchanged()).toThrow('changed during export');
  } finally {
    seen.disconnect();
    el.remove();
  }
});
