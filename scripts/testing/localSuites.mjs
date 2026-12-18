import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { browserSuites, agentSuites, debuggerSuites } from './suites.mjs';

// chromium.executablePath() identifies the full browser. Our CI and Playwright
// launch() use the separate headless shell. Ask the installed version where it
// lives, including PLAYWRIGHT_BROWSERS_PATH and platform-specific subfolders.
function headlessShell(root) {
  try {
    const { registry } = createRequire(join(root, 'package.json'))('playwright-core/lib/coreBundle');
    return registry.registry.findExecutable('chromium-headless-shell').executablePath();
  } catch {
    // A changed Playwright registry API is not evidence of a missing browser.
    // Leave these tests enabled so an unknown or damaged install fails visibly.
    return undefined;
  }
}

export function missingSuites(root, env, exists = existsSync, shell = headlessShell) {
  const defaultBrowser = env.VZF_CHROME && env.CHROME ? undefined : shell(root);
  const browsers = browserSuites.filter(file => {
    // The lazy guide predates VZF_CHROME and uses its own override.
    const executable = (file === 'ui/lazyGuide.test.mjs' ? env.CHROME : env.VZF_CHROME) || defaultBrowser;
    return executable && !exists(executable);
  });
  const installed = name => exists(join(root, 'demo-agent', 'node_modules', name, 'package.json'));
  const demo = !installed('agentfootprint') ? agentSuites : !installed('agentthinkingui') ? debuggerSuites : [];
  return [
    { reason: 'Chromium', files: browsers, install: 'npx --no-install playwright-core install chromium-headless-shell' },
    { reason: 'private agent demo', files: demo, install: 'npm run install:demo-agent' },
  ].filter(group => group.files.length);
}

/** Check the resolved Vitest mode, including coverage enabled programmatically. */
export function localSuites(env = process.env, inspect = missingSuites, report = console.warn) {
  return {
    name: 'vizfootprint-local-suites',
    configureVitest({ vitest, project }) {
      if (env.CI !== undefined || env.GITHUB_ACTIONS !== undefined || vitest.config.coverage.enabled) {
        // Older smoke files skip a missing override. A required run must fail instead.
        if (env.VZF_CHROME !== undefined && !existsSync(env.VZF_CHROME)) throw new Error('VZF_CHROME must name an installed browser for CI and coverage');
        return;
      }
      if (env.npm_lifecycle_event !== 'test') return;
      const groups = inspect(project.config.root, env);
      if (!groups.length) return;
      const unavailable = new Set(groups.flatMap(group => group.files));
      project.config.exclude.push(...unavailable);
      report([
        `[local npm test] Missing prerequisites exclude ${unavailable.size} suites from discovery`,
        ...groups.map(({ reason, files, install }) => `${reason} — ${install}\n  ${files.join('\n  ')}`),
      ].join('\n'));
    },
  };
}
