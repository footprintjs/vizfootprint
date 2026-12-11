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
 * | a `// →` line loses its arrow or is deleted   | one check fewer, unseen| fails: the count is exact, by name   |
 * | a count written as a word drifts ("nine")     | README reads fine     | fails, with the sentence it expected  |
 * | a third file imports foottrace                | "two places" is stale | fails, naming the files               |
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { buildDashboard, vizAsTools, vizToolDescriptors } from 'vizfootprint';
import { BUILTIN_ANALYSES } from 'vizfootprint/def';
import { LENS_MEMO_DEPTH } from './src/agent/overviewReader.ts';
import { ENCODING_RESPONSES, LINK_RESPONSES } from './src/links/index.ts';
import { createSessionView, sessionSource } from './ui/src/adapter/index.ts';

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

/** A count the way the README writes it: as a word. */
const word = (count) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][count] ?? String(count);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const person = (intent, who = 'user') => ({ requestedBy: who, computedBy: who, intent });
/** A dashboard of one chart over three rows, for the proofs that need a live session. */
const smallSession = () =>
  buildDashboard({ data: { t: { rows: [{ a: 1 }, { a: 2 }, { a: 3 }] } }, defaultTable: 't', actors: { chart: { actor: 'user', label: 'Chart' } } }).createSession();
/** Every non-test source file under a folder: its path from the repository root, and its text. */
const sources = (folder) =>
  readdirSync(here(folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|tsx|mjs|js)$/.test(entry.name) && !/\.(test|fixture|helpers)\.[a-z]+$/.test(entry.name))
    .map((entry) => `${entry.parentPath}/${entry.name}`)
    .filter((path) => !/\/(node_modules|dist)\//.test(path))
    .map((path) => ({ path: path.slice(here('./').pathname.length), text: readFileSync(path, 'utf8') }));
const importsFoottrace = ({ text }) => /(from|import\(|require\()\s*['"]foottrace/.test(text);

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

  it('holds exactly the checks it was written with — one that loses its arrow or its line is a check nobody runs', () => {
    expect(checks.length, 'a `// →` line was added or removed: change this number on purpose').toBe(25);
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
      'Notes that cite the record, and a story from bookmarks and notes',
    ]);
  });

  for (const text of capabilities) {
    const name = text.split('\n')[0];
    it(`"${name}" has an example and links a folder README`, () => {
      expect(text, 'no ```js example').toMatch(/```js\n/);
      expect(text, 'no link to a README').toMatch(/\]\([^)#]*README\.md\)/);
    });
  }

  it('a definition that breaks a rule is refused with a sentence', () => {
    expect(capabilities[0]).toContain('A definition that breaks a rule is refused with a sentence, and nothing is built.');
    const broken = { data: { t: { rows: [{ a: 1 }] } }, defaultTable: 'nope', actors: { chart: { actor: 'user', label: 'Chart' } } };
    expect(() => buildDashboard(broken)).toThrow('invalid DashboardDef: defaultTable "nope" is not a declared data table');
  });

  it('the tool table names exactly the tools a default port serves', () => {
    const table = [...capabilities[3].matchAll(/^\| `(viz\.[a-z_]+)` \|/gm)].map((m) => m[1]);
    expect(table).toEqual(vizToolDescriptors().map((tool) => tool.name));
  });

  it('names the one tool `notes: true` adds, and says it is off by default', () => {
    const added = vizToolDescriptors({ notes: true }).map((tool) => tool.name).filter((name) => !vizToolDescriptors().some((tool) => tool.name === name));
    expect(added).toEqual(['viz.note']);
    expect(capabilities[3]).toContain('One more tool is off by default. With `vizAsTools(session, { notes: true })` the host adds `viz.note`.');
    expect(capabilities[3]).toContain(`A host that turns it on serves ${word(vizToolDescriptors({ notes: true }).length)} tools.`);
    expect(capabilities[3]).toContain('`mcpServer(session, { notes: true })` serves `viz.note` too.');
  });

  it('"Eleven kinds of analysis" is the count the definition door knows, and the four it names are among them', () => {
    expect(capabilities[4]).toContain('Eleven kinds of analysis can be declared by name');
    expect(BUILTIN_ANALYSES).toHaveLength(11);
    for (const name of ['groupBy', 'regression', 'formula', 'rank']) {
      expect(capabilities[4]).toContain(`\`${name}\``);
      expect(BUILTIN_ANALYSES).toContain(name);
    }
  });

  it('the response table names exactly the responses a link can declare, and the sixth is the one a settings link adds', () => {
    const table = [...capabilities[1].matchAll(/^\| `([a-z]+)` \|/gm)].map((m) => m[1]);
    expect(table).toEqual([...LINK_RESPONSES]);
    expect(word(LINK_RESPONSES.length + 1)).toBe('six');
    expect(capabilities[1]).toContain('There is a sixth response, `follow`.');
    expect(ENCODING_RESPONSES).toContain('follow');
  });

  it('says "off by default" of `selectionActors`, and a default port does not name who made a selection', async () => {
    expect(capabilities[3]).toContain('// `selectionActors` lets the answer name who made each selection; it is off by default.');
    const session = smallSession();
    await session.dispatch({ verb: 'select', viewId: 'chart', field: 'a', value: 1, cause: person('pick one') });
    const selectionOf = async (options) => (await vizAsTools(session, { as: 'agent', ...options }).call('viz.whats_here')).activeSelections[0];
    expect(await selectionOf({})).not.toHaveProperty('requestedBy');
    expect(await selectionOf({ selectionActors: true })).toHaveProperty('requestedBy', 'user');
  });
});

// ── a count written as a word is the count in the code ─────────────────────────

describe('README.md: a count written as a word is the count in the code', () => {
  it('the number of tools, in each of the three places it is written', () => {
    const count = word(vizToolDescriptors().length);
    for (const sentence of [`a fixed list of ${count} tools`, `${capital(count)} tools for an agent`, `The same ${count} tools can be served over MCP`]) {
      expect(readme).toContain(sentence);
    }
  });

  it('the number of positions `since` works from', () => {
    expect(section('Not yet')).toContain(`\`since\` works from the last ${word(LENS_MEMO_DEPTH)} positions the agent read`);
  });

  it('the number of packages, in both places it is written', () => {
    const count = word(1 + JSON.parse(read('./package.json')).workspaces.length);
    expect(section('Not yet')).toContain(`The ${count} packages in this repository are marked \`private\``);
    expect(section('Status and install')).toContain(`Its ${count} packages are`);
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

  it('a navigate with no window is accepted and lands no commit (a zoom by hand on a line over dates is not yet)', async () => {
    expect(notYet).toContain('**A line over dates cannot be zoomed by hand.**');
    const session = smallSession();
    const moved = await session.dispatch({ verb: 'navigate', viewId: 'chart', cause: person('zoom in') });
    expect(moved.ok).toBe(true);
    expect(session.commits('anywhere')).toHaveLength(0);
  });

  describe('going back, bookmarking and renaming a path', () => {
    const reasons = ['go back and try again', 'worth keeping'];
    let session, commits, kept, events;

    beforeAll(async () => {
      session = smallSession();
      const first = await session.dispatch({ verb: 'select', viewId: 'chart', field: 'a', value: 1, cause: person('pick one') });
      const second = await session.dispatch({ verb: 'select', viewId: 'chart', field: 'a', value: 2, cause: person('pick two') });
      commits = session.commits('anywhere').length;
      const sought = [session.seek(first.commit.id, 'agent').ok, session.seek(second.commit.id, 'agent').ok];
      expect(sought).toEqual([true, true]);
      const back = await session.dispatch({ verb: 'fork', fromCommitId: first.commit.id, cause: person(reasons[0], 'agent') });
      const named = await session.dispatch({ verb: 'bookmark', label: 'A moment', cause: person(reasons[1], 'agent') });
      const renamed = session.renamePath('main', 'first-try', 'agent');
      const created = session.newPathAt(first.commit.id, 'second-try', 'agent');
      const switched = session.switchPath('first-try', 'agent');
      expect([back.ok, named.ok, renamed.ok, created.ok, switched.ok]).toEqual([true, true, true, true, true]);
      const overview = await session.overview({ selectionActors: true });
      events = overview.paths.events;
      kept = JSON.stringify([overview, session.bookmarks(), session.commits('anywhere')]);
    });

    it('none of them lands a commit', () => {
      expect(notYet).toContain('**Going back, bookmarking and renaming a path are not commits.**');
      expect(commits).toBe(2);
      expect(session.commits('anywhere')).toHaveLength(commits);
    });

    it('a bookmark keeps who made it, and the reason given for either act is kept nowhere', () => {
      expect(notYet).toContain('A bookmark is kept beside the log with who made it; the reason given is not kept.');
      expect(notYet).toContain('By default nothing keeps who went back, or why.');
      expect(session.bookmarks().map((bookmark) => [bookmark.name, bookmark.by])).toEqual([['A moment', 'agent']]);
      for (const reason of reasons) expect(kept).not.toContain(reason);
    });

    it('a switch, a rename and a new path are journaled without an author — the two sentences that say so', () => {
      expect(notYet).toContain('A path rename is written to a journal of path events, without who did it or why.');
      expect(section('Named paths over your analysis history')).toContain('A switch, a rename and a new path\n  are each written to a journal in order, without the name of who made it.');
      const keysOf = (type, pick = () => true) => Object.keys(events.filter((event) => event.type === type && pick(event)).at(-1)).sort();
      expect(keysOf('rename')).toEqual(['from', 'to', 'ts', 'type']);
      expect(keysOf('switch')).toEqual(['at', 'to', 'ts', 'type']);
      expect(keysOf('create', (event) => event.auto === false)).toEqual(['at', 'auto', 'name', 'ts', 'type']);
      // going back by `fork` is journaled as a switch to no path: the same shape, so no author either
      expect(events.some((event) => event.type === 'switch' && event.to === null)).toBe(true);
    });
  });

  it('distinguishes a standalone table sort from the table and sheet sorts a host records', async () => {
    expect(notYet).toContain('**A standalone table keeps its sort locally.**');
    expect(notYet).toContain('wiring `onArrange` to `setLayoutNote`');
    expect(notYet).toContain('A `Sheet` host records its sort with `setSheetSort`');
    expect(readme).toContain('A host can record table header sorts.');

    const session = smallSession();
    const view = createSessionView(sessionSource(session));
    const sort = [{ field: 'a', dir: 'asc' }];
    const value = JSON.stringify(sort);
    try {
      expect(await view.setLayoutNote({ scope: 'table:chart', prop: 'sort', value, words: 'Sort by a' })).toEqual({ ok: true });
      expect(session.commits('anywhere')).toHaveLength(1);
      expect(await view.setSheetSort('chart', sort)).toEqual({ ok: true });
      expect(session.commits('anywhere')).toHaveLength(2);
      expect((await session.overview()).layouts).toMatchObject({
        'table:chart': { sort: value },
        'sheet:chart': { sort: value },
      });
    } finally {
      view.dispose();
    }
  });

  it('foottrace is imported in the two places the line names, and nowhere else in the source of the four packages', () => {
    expect(notYet).toContain('**The record is this library\'s own format.**');
    const importers = ['./src', './ui/src', './studio/src', './bridges'].flatMap(sources).filter(importsFoottrace).map(({ path }) => path).sort();
    expect(importers).toEqual(['src/analysis/scalarProvenance/index.ts', 'src/why/resolvers.ts']);
    expect(notYet).toContain(`Today foottrace is used in ${word(importers.length)} places, \`src/why\` and \`src/analysis/scalarProvenance\``);
  });

  it('intent routing is behind no package door', () => {
    expect(notYet).toContain('**Intent routing has no package entry.**');
    expect(notYet).toContain('can be imported only by a file path, never by a package name.');
    // the file path: the function's module is a file of the package, in a checkout and in the packed file alike
    expect(read('./src/links/route.ts')).toMatch(/export (async )?function routeIntent\b/);
    expect(JSON.parse(read('./package.json')).files).toEqual(expect.arrayContaining(['dist', 'src']));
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
