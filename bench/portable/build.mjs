// Build one transferable page from the same public entry a consumer imports.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = new URL('.', import.meta.url);
const template = await readFile(new URL('page.html', here), 'utf8');
const { version } = JSON.parse(await readFile(new URL('../../package.json', here), 'utf8'));
const { outputFiles: [entry] } = await build({
  stdin: { contents: "export { createPointIndex } from 'vizfootprint/interaction';", resolveDir: fileURLToPath(here) },
  bundle: true, minify: true, format: 'esm', platform: 'browser', write: false,
});
const sha = data => createHash('sha256').update(data).digest('hex');
const bundle = { version, moduleSHA256: sha(entry.contents), pageTemplateSHA256: sha(template), code: entry.text };
const page = template.replace('__BUILD__', () => JSON.stringify(bundle).replaceAll('<', '\\u003c'));
const out = new URL('dist/index.html', here);
await mkdir(new URL('.', out), { recursive: true });
await writeFile(out, page);
console.log(fileURLToPath(out), version, bundle.moduleSHA256);
