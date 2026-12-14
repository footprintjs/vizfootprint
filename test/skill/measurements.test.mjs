// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import { screenForServer } from '../../skills/vizfootprint/examples/server.mjs';
import { setup } from './mount.mjs';

afterEach(cleanup);

it('delivers two independent measurement packets through the same server adapter', async () => {
  const client = setup();
  const server = screenForServer();
  try {
    const first = await client.prepareWithMeasurements();
    const old = server.rebuildMeasurements(undefined, JSON.parse(JSON.stringify(first.measurements)));
    expect(old.marks.every(mark => mark.outline === 'none')).toBe(true);
    first.acknowledge();
    client.click();
    const follow = await client.prepareWithMeasurements(true);
    const delta = JSON.parse(JSON.stringify(follow.measurements));
    expect(delta.kind).toBe('delta');
    expect(server.rebuildMeasurements(undefined, delta)).toBeUndefined();
    const now = server.rebuildMeasurements(old, delta);
    expect(now.marks.map(mark => mark.mark)).toEqual(delta.markIds);
    expect(now.marks.filter(mark => mark.outline === 'selected').map(mark => mark.label)).toEqual(['Blue']);
    expect(old.marks.every(mark => mark.outline === 'none')).toBe(true);
    client.revoke();
    expect(follow.current()).toBe(false);
  } finally {
    client.dispose();
  }
});
