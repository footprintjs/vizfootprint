import { useEffect, useState } from 'react';
import { waitBins, type ExampleProps } from '../cafe.ts';
import { walk } from '../walk.ts';
import { VizHistogram, useSessionView, useViewInteractions } from 'vizfootprint-ui';
import { toStory } from 'vizfootprint-ui/story';
import { StorySlides } from 'vizfootprint-ui/story/page';

export default function Example({ view, session }: ExampleProps) {
  useEffect(() => void walk(session).then(() => view.refresh()), [session, view]);
  const { bookmarks } = toStory(useSessionView(view), { title: 'Where does the time go?' });
  const chart = useViewInteractions(view, 'waits');
  const [index, show] = useState(0);
  const go = (next: number) => {
    show(next);
    void view.seek(bookmarks[next]!.at); // the slide is the step: the chart goes there
  };
  return (
    <StorySlides
      steps={bookmarks.map(({ key, label }) => ({ id: key, label }))}
      index={index}
      onIndexChange={go}
      renderStep={({ label }) => (
        <>
          <h4>{label}</h4>
          <VizHistogram viewId="waits" field="wait" height={210} ariaLabel="Wait, in minutes" data={waitBins(chart.keep)} />
        </>
      )}
    />
  );
}
