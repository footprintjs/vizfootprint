import { readFileSync } from 'node:fs';
import { buildDashboard } from 'vizfootprint';

const here = (path) => new URL(path, new URL('../../', import.meta.url));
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

export { here, read, readme, section, word, capital, person, smallSession };
