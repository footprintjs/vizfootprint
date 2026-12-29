import { expect, it } from 'vitest';
import { listChangesAt } from './changes.js';
import { click, dashboard } from './madeUpList.coverage.helpers.js';

it('says of a dashboard that stands before its first step that nothing is there', async () => {
  const session = dashboard().createSession();
  await session.dispatch(click('Mon'));
  const changes = listChangesAt(session.commits('anywhere'), null, 'viz');
  expect(Object.entries(changes)).toEqual([['viz:commit', undefined], ['viz:selection:bars', undefined]]);
});
