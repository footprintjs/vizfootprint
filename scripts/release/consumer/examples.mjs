import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkSkill } from './skill.mjs';

const read = path => readFileSync(path, 'utf8');
export const fixture = name => read(new URL('./' + name, import.meta.url));

export function namedImports(scratch) {
  const named = [];
  for (const dir of ['.', 'ui', 'studio', 'bridges/vega-lite']) {
    const text = read(join(scratch, 'node_modules/vizfootprint', dir, 'README.md'));
    for (const [, symbols, source] of text.matchAll(/^import \{([^}]+)\} from ['"]([^'"]+)['"]/gm)) {
      if (source.startsWith('.')) continue;
      for (const symbol of symbols.split(',').map(s => s.trim())) {
        if (symbol && !symbol.startsWith('type ')) named.push([source, symbol.split(' ')[0]]);
      }
    }
  }
  assert(named.length, 'README consumer imports disappeared');
  return named;
}

/** The example files that ship, by file name in the order a folder lists them. package.json decides which ones do. */
export const shippedExamples = files => files.flatMap(path => /^examples\/([\w-]+\.mjs)$/.exec(path)?.[1] ?? []).sort();

/** How many `// →` lines the README's script has. A line that loses its arrow is a check nobody runs, so change this on purpose only. */
const README_CHECKS = 27;

// Run the same script as test/guides/examples.test.mjs using native imports.
function readme(text) {
  const snippets = [...text.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(m => m[1]);
  let checks = 0;
  const program = snippets.join('\n').replace(/^(.*\S)\s*\/\/ → (.+)$/gm, (_, line, expected) => {
    checks++;
    return 'assert.deepEqual((' + line.replace(/;$/, '') + '),(' + expected + '));';
  });
  assert.equal(checks, README_CHECKS, 'README examples changed. Verify and update the expected count.');
  return "import assert from 'node:assert/strict';\n" + program;
}

export function examples(context) {
  const { root, scratch, full, test, run, write } = context;
  const core = join(scratch, 'node_modules/vizfootprint');
  function execute(name, source) {
    const path = name + '.mjs';
    write(path, source);
    test(name, () => run(process.execPath, [path]));
  }
  execute('readme-' + README_CHECKS, readme(read(join(core, 'README.md'))));
  const folder = join(core, 'examples');
  const programs = shippedExamples(JSON.parse(read(join(root, 'package.json'))).files);
  assert(programs.length, 'package.json ships no example');
  test('packaged-example-inventory', () => {
    const files = ['README.md', ...programs].sort();
    assert.deepEqual(readdirSync(folder).sort(), files);
    for (const path of files) {
      const expected = readFileSync(join(root, 'examples', path));
      assert(readFileSync(join(folder, path)).equals(expected), 'Stale example ' + path);
    }
  });
  for (const name of programs.map(file => file.slice(0, -'.mjs'.length))) {
    if (full || name !== 'profile-assertion') execute(name, read(join(folder, name + '.mjs')));
  }
  checkSkill(context, core);
  for (const name of ['react', 'vega', 'reader', ...(full ? ['agent'] : [])]) execute(name, fixture(name + '.mjs'));
}
