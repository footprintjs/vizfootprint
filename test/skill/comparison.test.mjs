// @vitest-environment jsdom
import { afterEach, it, expect } from 'vitest';
import { cleanup } from '@testing-library/react';
import { setup } from './mount.mjs';
import { applyUpdate } from '../../skills/vizfootprint/examples/turns.mjs';
import { comparison } from '../../scripts/guides/comparison.mjs';
import { checkedFile, document } from '../../scripts/guides/document.mjs';

afterEach(cleanup);

it('reconstructs the measured example before generating or checking its guide', async () => {
  const app = setup();
  try {
    const first = app.prepare();
    first.acknowledge();
    app.click();
    const second = app.prepare(true);
    const after = await second.call('chart_context', {});
    expect(after.ok).toBe(true);
    expect(after.marks[0]).toMatchObject({ label: 'Blue', measure: 18, outline: 'selected' });
    expect(second.packet.changed.map(c => c.chart.viewId)).toEqual(['queues']);
    const fresh = app.prepare(false).packet;
    expect(applyUpdate(first.packet, second.packet)).toEqual(fresh);
    const page = comparison(first.packet, second.packet, fresh, after);
    const write = process.env.VIZ_WRITE_GUIDES === '1';
    const folder = 'skills/vizfootprint/';
    document(folder + 'references/comparison.md', page, write);
    const packets = { first: first.packet, delta: second.packet, full: fresh };
    for (const [name, packet] of Object.entries(packets)) {
      checkedFile(folder + 'payloads/' + name + '.json', JSON.stringify(packet, null, 2) + '\n', write);
    }
  } finally {
    app.dispose();
  }
});
