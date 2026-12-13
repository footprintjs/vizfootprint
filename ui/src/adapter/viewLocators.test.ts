import { expect, it } from 'vitest';
import { createViewLocators } from './viewLocators.js';

it('keeps a chart answer scoped to one instance, layer, mount and row', () => {
  const question = { kind: 'mark', mark: { by: 'row', id: 'r7' } } as const;
  const ids = ['scatter', 'scatter~points'];
  const ports = createViewLocators(ids);
  const port = ports.get(ids[1]!)!;
  const place = { found: true, kind: 'box', box: { left: 1, top: 2, width: 3, height: 4 } } as const;
  const off = port.attach(() => place);
  expect(port.locate(question)).toEqual(place);
  expect(ports.get('scatter')!.locate(question)).toMatchObject({ reason: 'not-mounted' });
  expect(createViewLocators(ids).get(ids[1]!)!.locate(question)).toMatchObject({ reason: 'not-mounted' });
  expect(ports.get('other')).toBeUndefined();
  off();
  expect(port.locate(question)).toMatchObject({ reason: 'not-mounted' });
  expect(() => createViewLocators([''])).toThrow();
  expect(() => createViewLocators(['a', 'a'])).toThrow();
});
