/**
 * readme.test.mjs — THE FRONT DOOR'S EXAMPLES RUN, AND ITS "NOT YET" LIST IS STILL TRUE.
 *
 * `README.md` tells the library's idea to a newcomer and then shows it working.
 * An example that does not run is worse than none, and a "Not yet" line that
 * has shipped tells a reader to go build what is already there
 * (`src/source/notYet.test.ts` is the precedent for the second half).
 *
 * THE CONVENTION, for whoever edits the README next:
 *
 *   - every ```js block in `README.md` is part of ONE script, in the order the
 *     blocks appear. A reader can paste them into one `.mjs` file and run it;
 *     this file does the same thing, with the package names resolved to source
 *     (the same choice `vitest.alias.mjs` makes, for the same two reasons);
 *   - a line that ends `// → <value>` is a CHECK: the expression before the
 *     comment must equal the JavaScript value written after the arrow. One
 *     line, one expression. This is the result-comment convention of a
 *     doctest (the npm package readme-assert writes it `add(1, 2); //=> 3`),
 *     spelled with the arrow this repository's READMEs already use;
 *   - the ```ts blocks further down are fragments of older sections, kept as
 *     they were, and are not run here.
 *
 * The cases, as the table the rules ask for:
 *
 * | case                                          | before this file      | now                                   |
 * |-----------------------------------------------|-----------------------|---------------------------------------|
 * | an example calls a name the library dropped   | README reads fine     | the script throws; every check fails  |
 * | a `// →` value no longer matches              | README reads fine     | that one line fails, by its own text  |
 * | a capability section loses its example/link   | nobody notices        | fails, naming the section             |
 * | a relative link or `#anchor` points nowhere   | a dead link on GitHub | fails, naming the link                |
 * | the tool table drifts from the served tools   | README reads fine     | fails, with both lists                |
 * | an eleventh analysis kind can be named        | "Ten kinds" is stale  | fails on the count                    |
 * | a "Not yet" gap is closed in the code         | the list lies         | the pinned proof fails                |
 * | a pinned "Not yet" line is deleted or reworded| the proof tests nothing| fails: the line must still be named  |
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { buildDashboard, vizToolDescriptors } from 'vizfootprint';
import { BUILTIN_ANALYSES } from 'vizfootprint/def';

const here = (path) => new URL(path, import.meta.url);
const read = (path) => readFileSync(here(path), 'utf8');
const readme = read('./README.md');

/** One `## ` section of the README, heading excluded, up to the next `## `. */
function section(heading) {
  const from = readme.indexOf(`\n## ${heading}\n`);
  if (from < 0) throw new Error(`README.md has no "## ${heading}" section`);
  const body = readme.slice(from + heading.length + 5);
  const end = body.indexOf('\n## ');
  return end < 0 ? body : body.slice(0, end);
}

// ── the examples are one script ────────────────────────────────────────────────

/** What an example may import, by the name a consumer types, resolved to source. */
const MODULES = {
  vizfootprint: () => import('vizfootprint'),
  'vizfootprint-ui': () => import('./ui/src/index.ts'),
  'vizfootprint-ui/story': () => import('./ui/src/story/index.ts'),
};

const CHECK = /^(.*\S)\s*\/\/ → (.+)$/;
const IMPORT = /^import \{([^}]+)\} from '([^']+)';$/;

const blocks = [...readme.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);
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

describe('README.md: the examples are one script, and it runs', () => {
  const found = new Map();
  let failure;

  beforeAll(async () => {
    try {
      await compile()(
        (name) => {
          if (!(name in MODULES)) throw new Error(`a README example imports "${name}", which readme.test.mjs cannot resolve — add it to MODULES`);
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

  it('holds checks to check — an edit that strips every `// →` line would otherwise pass', () => {
    expect(checks.length).toBeGreaterThanOrEqual(20);
    expect(new Set(checks).size, 'two identical check lines would share one result').toBe(checks.length);
  });

  for (const line of checks) {
    it(line.trim(), () => {
      const result = found.get(line);
      expect(result, 'the script stopped before this line ran').toBeDefined();
      expect(result.actual).toEqual(result.expected);
    });
  }

  it('imports only by package name — the names a consumer outside this checkout can resolve', () => {
    const imports = lines.filter((line) => line.startsWith('import '));
    expect(imports.length).toBeGreaterThan(0);
    for (const line of imports) expect(line, 'an import the script runner does not understand').toMatch(IMPORT);
    const ui = JSON.parse(read('./ui/package.json')).exports;
    expect(Object.keys(ui)).toEqual(expect.arrayContaining(['.', './story']));
  });
});

// ── every capability has its reason, its example and its link ───────────────────

describe('README.md: "What you can do today" keeps one example and one README link per capability', () => {
  const capabilities = section('What you can do today').split('\n### ').slice(1);

  it('has the six capabilities', () => {
    expect(capabilities.map((text) => text.split('\n')[0])).toEqual([
      'A dashboard is data',
      'Linked views',
      'The record, named paths and branches',
      'What an agent can read and do',
      'Analyses and new columns without writing code',
      'Notes that cite the record, and a story from bookmarks',
    ]);
  });

  for (const text of capabilities) {
    const name = text.split('\n')[0];
    it(`"${name}" has an example and links a folder README`, () => {
      expect(text, 'no ```js example').toMatch(/```js\n/);
      expect(text, 'no link to a README').toMatch(/\]\([^)#]*README\.md\)/);
    });
  }

  it('the tool table names exactly the tools a default port serves', () => {
    const table = [...capabilities[3].matchAll(/^\| `(viz\.[a-z_]+)` \|/gm)].map((m) => m[1]);
    expect(table).toEqual(vizToolDescriptors().map((tool) => tool.name));
  });

  it('"Ten kinds of analysis" is the count the definition door knows, and the four it names are among them', () => {
    expect(capabilities[4]).toContain('Ten kinds of analysis can be declared by name');
    expect(BUILTIN_ANALYSES).toHaveLength(10);
    for (const name of ['groupBy', 'regression', 'formula', 'rank']) {
      expect(capabilities[4]).toContain(`\`${name}\``);
      expect(BUILTIN_ANALYSES).toContain(name);
    }
  });
});

// ── no link points nowhere ─────────────────────────────────────────────────────

describe('README.md: every link resolves', () => {
  const links = [...readme.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
  /** GitHub's heading anchor: lower-case, punctuation dropped, spaces to hyphens. */
  const anchors = new Set(
    [...readme.matchAll(/^#{1,6} (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-')),
  );

  it('finds links to check', () => {
    expect(links.length).toBeGreaterThan(20);
  });

  for (const link of new Set(links)) {
    if (/^https?:/.test(link)) continue; // the network is not this test's to reach
    it(link, () => {
      if (link.startsWith('#')) expect(anchors, `no heading makes the anchor ${link}`).toContain(link.slice(1));
      else expect(existsSync(here(`./${link.split('#')[0]}`)), `${link} is not a file in this repository`).toBe(true);
    });
  }
});

// ── the "Not yet" list is what is not yet ──────────────────────────────────────

describe('README.md: each pinned "Not yet" line is still a gap in the code', () => {
  const notYet = section('Not yet');
  /** Every non-test source file under a folder, as text. */
  const sources = (folder) =>
    readdirSync(here(folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.ts$/.test(entry.name) && !/\.(test|fixture|helpers)\.ts$/.test(entry.name))
      .map((entry) => readFileSync(`${entry.parentPath}/${entry.name}`, 'utf8'));

  it('a pan or zoom is accepted and lands no commit', async () => {
    expect(notYet).toContain('**A pan or zoom is not recorded.**');
    const session = buildDashboard({ data: { t: { rows: [{ a: 1 }] } }, defaultTable: 't', actors: { chart: { actor: 'user', label: 'Chart' } } }).createSession();
    const moved = await session.dispatch({ verb: 'navigate', viewId: 'chart', cause: { requestedBy: 'user', computedBy: 'user', intent: 'zoom in' } });
    expect(moved.ok).toBe(true);
    expect(session.commits('anywhere')).toHaveLength(0);
  });

  it('the plain table says its sort is unrecorded, and the session view still has the door that records the sheet\'s', () => {
    expect(notYet).toContain('**A sort in the plain table is not recorded.**');
    expect(read('./ui/src/charts/VizTable.tsx')).toContain('THE SORT IS LOCAL AND UNRECORDED');
    expect(read('./ui/src/adapter/sessionView.ts')).toContain('async setSheetSort(viewId, sort)');
  });

  it('no module of the interaction record imports foottrace', () => {
    expect(notYet).toContain('**The record is this library\'s own format.**');
    for (const folder of ['./src/log', './src/branches', './src/session', './src/agent', './src/cause', './src/selection']) {
      const importers = sources(folder).filter((text) => /from 'foottrace/.test(text));
      expect(importers, `${folder} now imports foottrace — reword the "Not yet" line`).toHaveLength(0);
    }
  });

  it('intent routing is behind no package door', () => {
    expect(notYet).toContain('**Intent routing has no package entry.**');
    const doors = Object.values(JSON.parse(read('./package.json')).exports).map((door) => door.default ?? door);
    expect(doors.filter((path) => path.includes('route'))).toEqual([]);
    for (const barrel of ['./src/agent/index.ts', './src/links/index.ts', './src/session/index.ts']) expect(read(barrel)).not.toContain('routeIntent');
  });

  it('all four packages are private, so none can be published to npm', () => {
    expect(notYet).toContain('**Not on npm.**');
    for (const manifest of ['./package.json', './ui/package.json', './studio/package.json', './bridges/vega-lite/package.json']) {
      expect(JSON.parse(read(manifest)).private, manifest).toBe(true);
    }
    expect(JSON.parse(read('./package.json')).workspaces).toEqual(['ui', 'studio', 'bridges/vega-lite']);
  });
});
