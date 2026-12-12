// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import { applyUpdate, conversation } from '../../skills/vizfootprint/examples/turns.mjs';
import { setup } from './mount.mjs';

afterEach(cleanup);

it('a real click updates only the affected chart and invalidates the old turn', async () => {
  const app = setup();
  const first = app.prepare();
  expect(first.packet.kind).toBe('full');
  expect(first.packet.charts).toHaveLength(2);
  first.acknowledge();
  app.click();
  const next = app.prepare(true);
  expect(next.packet.kind).toBe('delta');
  expect(next.packet.changed).toHaveLength(1);
  expect(JSON.stringify(next.packet).length).toBeLessThan(JSON.stringify(first.packet).length);
  expect(applyUpdate(first.packet, next.packet)).toEqual(app.prepare().packet);
  expect(() => applyUpdate(undefined, next.packet)).toThrow(/full snapshot/);
  expect(() => applyUpdate({ ...first.packet, charts: [] }, next.packet)).toThrow(/full snapshot/);
  expect(await first.call('chart_context', {})).toMatchObject({ ok: false });
  app.dispose();
});

it('a lost base or dataset update requires a new complete description', () => {
  const app = setup();
  const pending = app.prepare();
  pending.acknowledge();
  const compacted = app.prepare(false);
  expect(compacted.packet.kind).toBe('full');
  compacted.acknowledge();
  app.changeData();
  expect(app.prepare(true).packet.kind).toBe('full');
  expect(app.prepare(true).packet.kind).toBe('full');
  app.dispose();
});

it('ignores delayed acknowledgements after a reset or a later turn', () => {
  const ctx = conversation({ read: () => 'snapshot', forTurn: prior => prior ?? 'all' });
  const a = ctx.prepare();
  ctx.reset();
  a.acknowledge();
  const b = ctx.prepare(true);
  expect(b.packet).toBe('all');
  ctx.prepare(true);
  b.acknowledge();
  expect(ctx.prepare(true).packet).toBe('all');
});

it('refreshes in full across a grant change even when the caller retained the conversation', async () => {
  const app = setup();
  const old = app.prepare();
  old.acknowledge();
  app.reauthorize();
  expect(await old.call('chart_context', {})).toEqual({ ok: false, reason: 'refresh_context' });
  expect(app.prepare(true).packet.kind).toBe('full');
  app.dispose();
});
