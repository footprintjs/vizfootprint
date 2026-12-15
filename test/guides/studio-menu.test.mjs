import { expect, it } from 'vitest';
import { read } from './fixture.mjs';

it('documents the menu IDs that Desk passes to the host, in order', () => {
  // The narrow time bar can place extra controls in the visible menu.
  // A host composing menu(desk, own) only receives the Desk items.
  const desk = read('./studio/src/desk/Desk.tsx');
  const items = desk.match(/const ownMenu\b[^=]*=\s*\[([\s\S]*?)\n\s*\];/)?.[1];
  expect(items).toBeDefined();
  const ids = [...items.matchAll(/\bid:\s*['"]([^'"]+)['"]/g)].map(([, id]) => id);
  expect(ids.length).toBeGreaterThan(0);
  const row = read('./studio/README.md').split('\n').find((line) => line.includes('| `menu(desk, own)`'));
  expect(row).toBeDefined();
  const documented = [...row.split('|')[1].matchAll(/`([^`]+)`/g)].map(([, id]) => id);
  expect(documented).toEqual(ids);
});
