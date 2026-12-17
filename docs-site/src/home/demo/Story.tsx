/** The steps, told as a story. The words, the order and the links all come from the record. */
import { useEffect, useRef } from 'react';
import type { SessionViewState } from 'vizfootprint/ui';
import { toStory } from 'vizfootprint/ui/story';
import { Mini } from './Mini.tsx';
import { QUESTION, plain } from './names.ts';
import { glideTo } from './glideTo.ts';
import { QUESTIONS } from './guide.ts';
import { pictureAt, type Step } from './thread.ts';

interface StoryProps {
  readonly state: SessionViewState;
  readonly steps: readonly Step[];
  readonly onSeek: (commitId: string) => void;
}

export function Story({ state, steps, onSeek }: StoryProps) {
  const { bookmarks } = toStory(state, { title: QUESTION });
  const story = useRef<HTMLElement>(null);
  useEffect(() => glideTo(story.current), []);
  return (
    <section className="desk-story" aria-label="The story so far" ref={story}>
      <h3>{QUESTION}</h3>
      <ol>
        {bookmarks.map(({ key, label, at, notes }) => {
          const step = steps.find(({ id }) => id === at);
          const answer = QUESTIONS.find(({ keeps }) => keeps === plain(label));
          return (
            <li key={key}>
              {step && <Mini chart={answer?.on ?? step.change.on} picture={pictureAt(steps, step.id)} />}
              <h4>{plain(label)}</h4>
              {notes?.map(({ id, words }) => <p key={id}>{words.caption}</p>)}
              <button type="button" className="desk-open" onClick={() => onSeek(at)}>
                Open this step
              </button>
            </li>
          );
        })}
      </ol>
      <p className="desk-small">Built from the steps above. Nothing here was written twice.</p>
    </section>
  );
}
