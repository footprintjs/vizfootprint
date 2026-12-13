// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { HISTORY_ACTS } from './actsOnHistory.js';
import { measure } from './measure.js';

it('the native bookmark acknowledgement preserves all four cells of the bookmark row', async () => {
  const bookmark = HISTORY_ACTS['bookmark']!;
  const original = await measure(bookmark);
  const withReply = await measure({
    ...bookmark,
    person: async ({ store }) => {
      expect(await store.tryBookmark!('first look')).toEqual({ ok: true });
    },
  });
  expect(withReply).toEqual(original);
});
