import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

export const tasks = [...readFileSync(new URL('./README.md', import.meta.url), 'utf8')
  .matchAll(/^\| (\w+) \| (.+) \|$/gm)].map(([, name, task]) => [name, task]);

// Keep the manual page and the browser checks on the same public entry points.
// Resolve the UI to this checkout even if the last UI build predates the edit.
export async function pageHTML() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('./page.fixture.jsx', import.meta.url))],
    alias: {
      'vizfootprint-ui': fileURLToPath(new URL('../../ui/src/index.ts', import.meta.url)),
      'vizfootprint-ui/accessibility': fileURLToPath(new URL('../../ui/src/accessibility/index.ts', import.meta.url)),
      'vizfootprint-ui/infographic': fileURLToPath(new URL('../../ui/src/infographic/index.ts', import.meta.url)),
    },
    bundle: true, write: false, format: 'esm', jsx: 'automatic', minify: true,
    define: { 'process.env.NODE_ENV': '"production"', TASKS: JSON.stringify(Object.fromEntries(tasks)) },
  });
  const css = readFileSync(new URL('../../ui/src/styles.css', import.meta.url), 'utf8');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>VizFootprint accessibility checks</title>
    <style>${css}
      body { padding: clamp(0rem, 3vw, 2rem); margin: 0; }
      main.vzf-card { max-width: 36rem; margin: auto; padding: clamp(.75rem, 4vw, 2rem); }
      h1 { font-size: 1.6rem; line-height: 1.2; margin: .4rem 0; }
      label { display: flex; align-items: center; gap: .75rem; font-weight: 600; }
      select { min-height: 2.5rem; flex: auto; font: inherit; color: inherit; background: var(--vzf-surface); }
      #task { padding: .75rem; border-inline-start: 3px solid var(--vzf-brand); background: var(--vzf-surface-2); }
      footer { margin-top: 1rem; border-top: 1px solid var(--vzf-line); padding-top: 1rem; }
      footer button { float: right; }
      pre { white-space: pre-wrap; overflow-wrap: anywhere; }
    </style><body class="vzf"><main class="vzf-card"></main>
    <script type="module">${outputFiles[0].text}</script></body></html>`;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.stdout.write(await pageHTML());
}
