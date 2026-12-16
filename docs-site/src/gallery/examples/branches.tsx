import { useEffect } from 'react';
import type { ExampleProps } from '../cafe.ts';
import { BranchMap, useSessionView } from 'vizfootprint-ui';

export default function Example({ view, session }: ExampleProps) {
  const { commits, cursor, head, bookmarks, paths } = useSessionView(view);
  useEffect(() => void twoWays(session).then(() => view.refresh()), [session, view]);
  return (
    <BranchMap
      commits={commits} cursor={cursor} head={head}
      bookmarks={bookmarks} paths={paths.list}
      onSeek={(step) => void view.seek(step)}
    />
  );
}

async function twoWays(session: ExampleProps['session']) {
  if (session.commits('path').length) return;
  const pick = (value: string) =>
    session.dispatch({ verb: 'select', viewId: 'drinks', field: 'drink', value,
      cause: { requestedBy: 'user', computedBy: 'user', intent: `look at ${value}` } });
  await pick('Latte'); // s1
  await pick('Tea'); // s2
  session.seek('s1');
  await pick('Mocha'); // s3, a second way from s1
}
