// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import { setup } from './mount.mjs';

afterEach(cleanup);

it('uses the released tool schema and never points from the previous picture', async () => {
  const app = setup();
  const first = app.prepare();
  expect(first.tools.map(t => t.name)).toEqual(['chart_context', 'point_at_mark']);
  const picture = await first.call('chart_context', {});
  expect(picture).toMatchObject({ ok: true, charts: [{ unit: 'ms' }, { unit: 'ms' }] });
  expect(picture.marks[0]).toMatchObject({ label: 'Blue', measure: 18 });
  app.click();
  const args = { snapshot: picture.snapshot, mark: picture.marks[0].mark };
  expect(await first.call('point_at_mark', args)).toEqual({ ok: false, reason: 'refresh_context' });
  const next = app.prepare();
  const fresh = await next.call('chart_context', {});
  expect(fresh.snapshot).not.toBe(picture.snapshot);
  expect(await next.call('point_at_mark', args)).toMatchObject({ ok: false });
  app.dispose();
});

it('revocation or disposal withholds measurements even for an already prepared turn', async () => {
  const app = setup();
  const pending = app.prepare();
  const result = pending.call('chart_context', {});
  app.revoke();
  expect(await result).toEqual({ ok: false, reason: 'refresh_context' });
  expect(() => app.prepare()).toThrow(/unavailable/);
  app.dispose();
  expect(await pending.call('chart_context', {})).toMatchObject({ ok: false });
});
