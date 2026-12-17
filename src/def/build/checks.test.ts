import { expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, type Dashboard } from '../buildDashboard.js';
import { makeNetworkDef } from '../network.fixture.js';

async function inspect(dashboard: Dashboard) {
  return Promise.all([dashboard.lintData(), dashboard.lintProse(), dashboard.lint(), dashboard.lintFrames()]);
}

it('both builders expose the same checks, with a private journal for each dashboard', async () => {
  const inline = buildDashboard(makeNetworkDef());
  const fromSources = await buildDashboardAsync(makeNetworkDef());
  try {
    expect(await inspect(fromSources)).toEqual(await inspect(inline));
    await fromSources.refresh(['nodes']);
    expect(fromSources.journal()).toHaveLength(1);
    expect(inline.journal()).toHaveLength(0);
    expect(await inspect(fromSources)).toEqual(await inspect(inline));
  } finally {
    await Promise.all([inline.close(), fromSources.close()]);
  }
});
