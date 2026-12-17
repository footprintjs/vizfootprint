// Bundle the installed lazy chart exactly as documented, alongside an unopened report.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const readme = readFileSync('node_modules/vizfootprint/README.md', 'utf8');
const example = [...readme.matchAll(/^```tsx\n([\s\S]*?)^```/gm)][1]?.[1];
assert(example, 'The README must show how to defer a chart');
const { metafile: { outputs } } = await build({
  stdin: {
    contents: example + "\nexport const report = () => import('vizfootprint/studio/report');",
    loader: 'tsx', resolveDir: process.cwd(),
  },
  jsx: 'automatic', bundle: true, format: 'esm', platform: 'browser',
  write: false, splitting: true, outdir: 'chunks', metafile: true, logLevel: 'silent',
  external: ['react', 'react-dom'],
});
const entry = Object.values(outputs).find(out => out.entryPoint === '<stdin>');
assert(outputs[entry.cssBundle]?.bytes > 0, 'The example stylesheet was removed');
const dynamic = entry.imports.filter(item => item.kind === 'dynamic-import').map(item => item.path);
const startup = new Set();
function collectEager(output) {
  for (const source of Object.keys(output.inputs)) {
    assert(!/node_modules\/vizfootprint\/.*\.js$/.test(source), 'Lazy README example eagerly bundled ' + source);
  }
  for (const item of output.imports) {
    if (item.external || item.kind === 'dynamic-import' || startup.has(item.path)) continue;
    startup.add(item.path);
    collectEager(outputs[item.path]);
  }
}
collectEager(entry);
for (const name of ['vizfootprint/ui/bar', 'vizfootprint/studio/report']) {
  const source = relative(process.cwd(), fileURLToPath(import.meta.resolve(name))).split(sep).join('/');
  const chunk = dynamic.find(path => outputs[path]?.entryPoint === source);
  assert(chunk && outputs[chunk].bytes > 0, name + ' must produce a lazy chunk');
  assert(!startup.has(chunk), name + ' was also loaded eagerly');
}
