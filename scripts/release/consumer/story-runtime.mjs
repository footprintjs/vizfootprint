import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { isStoryFigure } from 'storydeck';
import { mapPollState } from 'vizfootprint-ui';
import { toStory } from 'vizfootprint-ui/story';
import { StoryStage, sessionAsStoryFigure } from 'vizfootprint-studio/story';

const cause = { requestedBy: 'user' };
const state = mapPollState({
  defaultTable: 'data',
  records: [
    { id: '1', parent: null, kind: 'point', viewId: 'bar', field: 'category', value: 'Tea', cause },
    { id: '2', parent: '1', kind: 'point', viewId: 'bookmark:0', field: '__bookmark__', value: 'Sales', cause },
  ],
  bookmarks: [{ id: 'b1', label: 'Sales', commitId: '2', at: '1', ts: 1, by: 'user', madeAt: '2026-01-01T00:00:00.000Z' }],
  head: '2',
  paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip: '2', steps: 2, lastTs: 2, active: true }] },
});
const post = toStory(state, { declared: { title: 'Orders' } });
const seen = [];
const session = { getState: () => state, seek: id => { seen.push(id); return { ok: true }; } };
const html = renderToStaticMarkup(createElement(StoryStage, { post, session }, 'Orders'));
assert.match(html, /Sales/);
assert.deepEqual(seen, []);
const figure = sessionAsStoryFigure(session, () => () => {}, { post, firstBeats: [0], dwellMs: 0 });
assert(isStoryFigure(figure));
const sectionKey = post.sections[0].key;
assert.equal(await figure.seek({ sectionKey, key: sectionKey + '-0', index: 0, step: 0 }), undefined);
assert.deepEqual(seen, ['1']);
figure.dispose();
