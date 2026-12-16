import { toStory } from 'vizfootprint-ui/story';
import { session } from './connect.ts';
import './retrace.ts';
import { view } from './view.ts';

// show
session.bookmark('Where America West flies');
await view.refresh();

export const story = toStory(view.getState(), {
  title: 'Which airline is late less often?',
});
// story.sections holds one section for each bookmark.
// story.bookmarks holds the steps that led to it.
// end
