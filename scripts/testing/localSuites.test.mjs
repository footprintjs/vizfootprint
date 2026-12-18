import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { localSuites, missingSuites } from './localSuites.mjs';
import { browserSuites, agentSuites, debuggerSuites } from './suites.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const local = { npm_lifecycle_event: 'test' };
const context = (enabled = false) => ({
  vitest: { config: { coverage: { enabled } } },
  project: { config: { root, exclude: ['studio/**'] } },
});

it('reports each prerequisite and excludes only the audited files, with a shared smoke suite counted once', () => {
  const inspect = (where, env) => missingSuites(where, env, () => false, () => 'absent-shell');
  const report = vi.fn();
  const ctx = context();
  localSuites(local, inspect, report).configureVitest(ctx);
  const excluded = ctx.project.config.exclude;
  expect(excluded).toEqual(['studio/**', ...new Set([...browserSuites, ...agentSuites])]);
  const message = report.mock.calls[0][0];
  expect(message).toContain('npx --no-install playwright-core install chromium-headless-shell');
  expect(message).toContain('npm run install:demo-agent');
  for (const path of excluded.slice(1)) {
    expect(message).toContain(path);
    expect(existsSync(join(root, path)), path).toBe(true);
  }
  for (const path of [
    'test/agent-routing/routeNodes.test.ts', 'test/workload/browserDeadline.test.mjs',
    'bench/draw/draw.test.ts', 'demo-agent/src/app.coverage.test.tsx',
    'demo-agent/src/deferredFocus.test.ts', 'demo-agent/src/stepNav.test.ts',
  ]) expect(excluded).not.toContain(path);
  for (const path of browserSuites) {
    expect(readFileSync(join(root, path), 'utf8'), path).toMatch(/chromium\.launch\(|openX4\(/);
  }
});

it('keeps a working shell or override and the independent test suites when one demo package is missing', () => {
  const installed = path => path !== 'absent' && !path.includes('agentthinkingui');
  const cases = env => missingSuites(root, env, installed, () => 'absent');
  expect(cases({ VZF_CHROME: 'chrome' }).map(g => g.files)).toEqual([['ui/lazyGuide.test.mjs'], debuggerSuites]);
  expect(cases({ CHROME: 'chrome' })[0].files).toEqual(browserSuites.filter(file => file !== 'ui/lazyGuide.test.mjs'));
  expect(cases({ VZF_CHROME: 'chrome', CHROME: 'chrome' })[0].files).toEqual(debuggerSuites);
  expect(missingSuites(root, {}, path => !path.includes('agentfootprint'), () => 'installed')[0].files).toEqual(agentSuites);
  expect(missingSuites(root, {}, () => true, () => 'installed')).toEqual([]);
  expect(missingSuites(root, {}, () => true, () => undefined)).toEqual([]);
});

it('does not filter CI, coverage, direct Vitest or a fully provisioned local run', () => {
  for (const [env, coverage] of [[{ ...local, CI: 'true' }, false], [{ ...local, GITHUB_ACTIONS: 'true' }, false],
    [local, true], [{}, false], [{ npm_lifecycle_event: 'test:coverage' }, false], [local, false]]) {
    const inspect = vi.fn(() => []);
    const warn = vi.fn();
    const ctx = context(coverage);
    localSuites(env, inspect, warn).configureVitest(ctx);
    expect(inspect).toHaveBeenCalledTimes(env === local && !coverage ? 1 : 0);
    expect(warn).not.toHaveBeenCalled();
    expect(ctx.project.config.exclude).toEqual(['studio/**']);
  }
  const broken = { ...local, VZF_CHROME: join(root, 'scripts/testing/no-chromium-here') };
  expect(() => localSuites(broken).configureVitest(context(true))).toThrow('VZF_CHROME');
  expect(() => localSuites({ ...broken, CI: 'true' }).configureVitest(context())).toThrow('VZF_CHROME');
});
