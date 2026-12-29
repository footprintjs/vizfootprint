import { expect, it } from 'vitest';
import { vizToolDescriptors } from './catalog.js';
import { DISPATCH_FORK_WORDS } from './descriptions.js';
import { withoutFork } from './withoutFork.js';

const dispatch = vizToolDescriptors({ directedWalks: true, levels: true, meanings: true }).find(({ name }) => name === 'viz.dispatch')!;
const propertiesOf = ({ inputSchema }: typeof dispatch) => inputSchema['properties'] as Record<string, { enum?: string[] }>;

it('leaves out the fork, in the words and in the schema, and nothing else', () => {
  const its = withoutFork(dispatch);
  expect(JSON.stringify(its)).not.toMatch(/fork|fromCommitId/i);
  expect(its.description).toBe(dispatch.description.split(DISPATCH_FORK_WORDS).join(''));
  const [{ verb: verbs, ...others }, { verb, fromCommitId, ...rest }] = [propertiesOf(its), propertiesOf(dispatch)];
  expect([others, verb!.enum!.filter((each) => !verbs!.enum!.includes(each))]).toEqual([rest, ['fork']]);
  expect(fromCommitId).toBeDefined();
});
