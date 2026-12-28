import { readFileSync, readdirSync } from 'node:fs';
import { buildDashboard } from 'vizfootprint';

const here = (path) => new URL(path, new URL('../../', import.meta.url));
const read = (path) => readFileSync(here(path), 'utf8');
const readme = read('./README.md');

/** The README and the guide pages it leads to, each path with its text. */
const pages = new Map(['README.md', ...readdirSync(here('./docs/guide')).sort().map((file) => `docs/guide/${file}`)].map((path) => [path, read(path)]));

/** One section of a page, heading excluded, up to the next heading that is not below it. A page's own title gives the whole page. */
function section(heading) {
  const found = [...pages].flatMap(([path, text]) => [1, 2].flatMap((level) => {
    const line = `\n${'#'.repeat(level)} ${heading}\n`;
    const from = `\n${text}`.indexOf(line);
    return from < 0 ? [] : [{ path, level, body: `\n${text}`.slice(from + line.length - 1) }];
  }));
  if (found.length !== 1) throw new Error(`${found.length} pages have a "${heading}" section, not one: ${found.map(({ path }) => path).join(', ')}`);
  const [{ level, body }] = found;
  const end = body.search(new RegExp(`\\n#{1,${level}} `));
  return end < 0 ? body : body.slice(0, end);
}

/** A count the way the README writes it: as a word. */
const word = (count) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][count] ?? String(count);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const person = (intent, who = 'user') => ({ requestedBy: who, computedBy: who, intent });
/** A dashboard of one chart over three rows, for the proofs that need a live session. */
const smallSession = () =>
  buildDashboard({ data: { t: { rows: [{ a: 1 }, { a: 2 }, { a: 3 }] } }, defaultTable: 't', actors: { chart: { actor: 'user', label: 'Chart' } } }).createSession();

export { here, read, readme, pages, section, word, capital, person, smallSession };
