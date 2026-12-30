import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools, vizToolDescriptors } from 'vizfootprint';
import { BUILTIN_ANALYSES } from 'vizfootprint/calculations';
import { ENCODING_RESPONSES, LINK_RESPONSES } from '../../src/links/index.ts';
import { section, word, smallSession, person } from './fixture.mjs';

describe('docs/guide/examples.md: "What you can do today" keeps one example and one README link per capability', () => {
  const capabilities = section('What you can do today').split('\n## ').slice(1);

  it('has the seven capabilities', () => {
    expect(capabilities.map((text) => text.split('\n')[0])).toEqual([
      'A dashboard is data',
      'Linked views',
      'The record, named paths and branches',
      'What an agent can read and do',
      'Analyses and new columns without writing code',
      'Notes that cite the record, and a story from bookmarks and notes',
      'What led to an answer',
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
    expect(capabilities[3]).toContain('`vizAgentTools(session, { notes: true })` has `viz.note` too.');
  });

  it('"Twelve kinds of analysis" is the count the definition door knows, and the four it names are among them', () => {
    expect(capabilities[4]).toContain('Twelve kinds of analysis can be declared by name');
    expect(BUILTIN_ANALYSES).toHaveLength(12);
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
