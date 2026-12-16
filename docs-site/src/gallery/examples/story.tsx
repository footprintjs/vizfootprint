import { useEffect } from 'react';
import { waitBins, type ExampleProps } from '../cafe.ts';
import { walk } from '../walk.ts';
import { VizHistogram, useSessionView, useViewInteractions } from 'vizfootprint-ui';
import { toStory } from 'vizfootprint-ui/story';

export default function Example({ view, session }: ExampleProps) {
  useEffect(() => void walk(session).then(() => view.refresh()), [session, view]);
  const story = toStory(useSessionView(view), { title: 'Where does the time go?' });
  const chart = useViewInteractions(view, 'waits');
  return (
    <>
      <h4>{story.meta.title}</h4>
      <ol>
        {story.bookmarks.map(({ key, label, at }) => (
          <li key={key}>
            <button type="button" className="vzf-btn" onClick={() => void view.seek(at)}>{label}</button>
          </li>
        ))}
      </ol>
      <VizHistogram viewId="waits" field="wait" height={210} ariaLabel="Wait, in minutes" data={waitBins(chart.keep)} />
    </>
  );
}
