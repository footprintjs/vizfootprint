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
// story.sections   one section, with its heading and its words
// story.bookmarks  the same one, with the step that led to it
// end
