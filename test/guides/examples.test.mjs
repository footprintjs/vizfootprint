import { beforeAll, describe, expect, it } from 'vitest';
import { pages, read } from './fixture.mjs';

/** What an example may import, by the name a consumer types, resolved to source. */
const MODULES = {
  foottrace: () => import('foottrace'),
  vizfootprint: () => import('vizfootprint'),
  'vizfootprint/calculations': () => import('vizfootprint/calculations'),
  'vizfootprint/record': () => import('vizfootprint/record'),
  'vizfootprint/ui': () => import('../../ui/src/index.ts'),
  'vizfootprint/ui/story': () => import('../../ui/src/story/index.ts'),
};

const CHECK = /^(.*\S)\s*\/\/ → (.+)$/;
const IMPORT = /^import \{([^}]+)\} from '([^']+)';$/;

const guide = pages.get('docs/guide/examples.md');
const blocks = [...guide.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);
const lines = blocks.join('\n').split('\n');
const checks = lines.filter((line) => CHECK.test(line));

/** The script as an async function body: imports become lookups, checks report what they found. */
function compile() {
  const body = lines.map((line) => {
    const imported = IMPORT.exec(line);
    if (imported) return `const {${imported[1]}} = await __import(${JSON.stringify(imported[2])});`;
    const check = CHECK.exec(line);
    if (!check) return line;
    const expression = check[1].replace(/;$/, '');
    return `__check(${JSON.stringify(line)}, (${expression}), (${check[2]}));`;
  });
  const AsyncFunction = (async () => {}).constructor;
  return new AsyncFunction('__import', '__check', body.join('\n'));
}

describe('docs/guide/examples.md: the examples are one script, and it runs', () => {
  const found = new Map();
  let failure;

  beforeAll(async () => {
    try {
      await compile()(
        (name) => {
          if (!(name in MODULES)) throw new Error(`an example imports "${name}", which examples.test.mjs cannot resolve — add it to MODULES`);
          return MODULES[name]();
        },
        (line, actual, expected) => found.set(line, { actual, expected }),
      );
    } catch (error) {
      failure = error;
    }
    // The first import transforms the library and the ui source. On a loaded machine that
    // alone passed the 10 s a hook gets by default, and every check then failed for no reason.
  }, 120_000);

  it('runs from the first line to the last without throwing', () => {
    expect(failure, failure?.stack).toBeUndefined();
  });

  it('holds exactly the checks it was written with — one that loses its arrow or its line is a check nobody runs', () => {
    expect(checks.length, 'a `// →` line was added or removed: change this number on purpose').toBe(27);
    expect(new Set(checks).size, 'two identical check lines would share one result').toBe(checks.length);
    const afterCode = lines.filter((line) => /\S.*\/\/ /.test(line) && !line.trim().startsWith('//') && !CHECK.test(line));
    expect(afterCode, 'a comment after an expression must be a `// →` check; put any other comment on its own line').toEqual([]);
  });

  for (const line of checks) {
    it(line.trim(), () => {
      const result = found.get(line);
      expect(result, 'the script stopped before this line ran').toBeDefined();
      expect(result.actual).toEqual(result.expected);
    });
  }

  it('says what to install beside the library', () => {
    expect(lines.some((line) => line.includes("from 'vizfootprint/ui"))).toBe(true); // the entries that draw need React
    expect(guide).toContain('install `footprintjs`, `react` and `react-dom` beside VizFootprint.');
  });

  it('imports only by package name — the names a consumer outside this checkout can resolve', () => {
    const imports = lines.filter((line) => line.startsWith('import '));
    expect(imports.length).toBeGreaterThan(0);
    for (const line of imports) expect(line, 'an import the script runner does not understand').toMatch(IMPORT);
    const ui = JSON.parse(read('./ui/package.json')).exports;
    expect(Object.keys(ui)).toEqual(expect.arrayContaining(['.', './story']));
  });
});
