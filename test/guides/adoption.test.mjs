import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { here, read, readme, section } from './fixture.mjs';

it('shows the install from npm, the same version as a file, a first chart and a question before anything else', () => {
  const { name, version } = JSON.parse(read('./package.json'));
  const first = readme.slice(readme.indexOf('## Quick start'), readme.indexOf('## Choose a starting point'));
  // The major stands in the command, because a bare name gives whatever the registry calls the default.
  expect(first).toContain(`\`\`\`sh\nnpm install ${name}@${parseInt(version, 10)}\n\`\`\``);
  expect(first).toMatch(/npm install https:\/\/github.com\/footprintjs\/vizfootprint\/releases\/download\/v[\w.-]+\/vizfootprint-[\w.-]+\.tgz/);
  expect(first).toContain('function FirstChart');
  expect(first).not.toContain('field="drink"');
  expect(first).toContain('Which desk');
  expect(first).toContain('turns.svg');
});

it('keeps the front page short, and leads from it to every guide page', () => {
  expect(readme.split('\n').length).toBeLessThanOrEqual(200);
  for (const file of readdirSync(here('./docs/guide'))) expect(section('Guides')).toContain(`](docs/guide/${file})`);
});

it('keeps the starter list limited and pairs each example with a real public entry', () => {
  const entries = JSON.parse(read('./package.json')).exports;
  const starter = section('Choose a starting point');
  const rows = [...starter.matchAll(/^\| [^|]+ \| ([^|]+) \| `vizfootprint(\/[^\x60]+)` \|$/gm)];
  expect(rows.flatMap(([, names]) => names.split(', '))).toHaveLength(10);
  for (const [, names, path] of rows) {
    expect(entries['.' + path]?.types).toBeDefined();
    for (const name of names.split(', ')) expect(read('./docs-site/src/content/docs/start.mdx')).toContain(name);
  }
});

it('keeps project shorthand out of public API comments', () => {
  const issues = [];
  for (const root of ['src', 'ui/src', 'studio/src', 'bridges/vega-lite/src']) {
    for (const file of readdirSync(root, { recursive: true })) {
      if (!/\.tsx?$/.test(file) || /\.(?:test|fixture|helpers)\./.test(file)) continue;
      const text = readFileSync(join(root, file), 'utf8');
      const docs = text.match(/\/\*\*[\s\S]*?\*\//g) ?? [];
      if (docs.some(doc => /\bRP-[123]\b|prose plane|the one rule/i.test(doc))) issues.push(join(root, file));
    }
  }
  expect(issues).toEqual([]);
});
