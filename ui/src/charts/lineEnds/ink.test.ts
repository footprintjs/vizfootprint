// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { measureEndInk } from './ink.js';

it('measures each order and restores an inherited or explicit group direction', () => {
  const host = document.createElement('div');
  host.innerHTML = '<svg><g><text>A</text></g></svg>';
  document.body.append(host);
  const group = host.querySelector('g')!;
  const text = host.querySelector('text')!;
  Object.defineProperty(text, 'getBBox', { value: () => ({
    x: group.style.direction === 'rtl' ? -1 : 0, y: 0, width: 6, height: 10,
  }) });
  try {
    for (const dir of ['ltr', 'rtl']) {
      host.dir = dir;
      group.style.direction = dir;
      measureEndInk(group, { left: 0, right: 6, top: 0, bottom: 10 });
      expect(group.style.direction).toBe(dir);
      expect(text.getAttribute('visibility')).toBe(dir === 'rtl' ? 'hidden' : 'inherit');
      expect(text.getAttribute('data-end-on-switch')).toBe(dir === 'rtl' ? 'show-ltr' : 'hide-rtl');
    }
  } finally { host.remove(); }
});
