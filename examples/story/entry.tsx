/**
 * THE PAGE ENTRY — the loans story as one file, through the library's story page.
 *
 * `StoryPage` (`vizfootprint-studio/story`) reads the payload block the build
 * wrote, and walks the one ordered boot (`vizfootprint-ui/story/page`): the saved
 * selections first, then the log replayed verbatim, then the bookmarks, then
 * `toStory`. This file does only what the page cannot: build the dashboard from
 * the payload's data (the definition is this example's, so only it can), and
 * draw the charts in both lenses — under the page's one dashboard hover
 * (`lens.hover`), the hover the beat words' linked phrases set and read.
 */
import { createRoot } from 'react-dom/client';
import { buildDashboard } from 'vizfootprint/def';
import { parseCSVTyped } from 'vizfootprint/data';
import { StoryPage, type StoryLens } from 'vizfootprint-studio/story';
import { TimeTravelBar, useTimeTravel } from 'vizfootprint-ui';
import type { StoryPageSession } from 'vizfootprint-ui/story/page';
import type { StoryPayload } from 'vizfootprint-ui/story/payload';
import 'vizfootprint-ui/styles.css';
import 'storydeck/storydeck.css';
import './page.css';
import { DECLARED, storyDef } from './def.mjs';
import { LoanCharts, type LoanDesk } from './charts.js';

/** What the build puts in the payload's `data` slot: the loans and the picture, as text. */
export interface StoryData {
  readonly csv: string;
  readonly sketch: string;
}

/** Set by `open` before either lens is drawn — the page shows its replaying state until the boot resolves. */
let desk: LoanDesk | null = null;

function open(payload: StoryPayload<StoryData>): StoryPageSession {
  const data = payload.data;
  if (data === undefined) throw new Error('this page carries no loans, so there is no dashboard to build');
  const dashboard = buildDashboard(storyDef(data.csv, data.sketch));
  const session = dashboard.createSession({ as: 'user' });
  const picture = dashboard.def.pictures?.[0];
  if (picture === undefined) throw new Error('the definition declares no picture');
  desk = { rows: parseCSVTyped(data.csv).rows, session, sketch: { picture, resource: dashboard.resource(picture.resource) } };
  return session as unknown as StoryPageSession;
}

/** The explore lens: the time strip to move through the record, and the same charts, live. */
function Explore({ lens }: { readonly lens: StoryLens }): JSX.Element {
  const time = useTimeTravel(lens.view);
  return (
    <div className="story-explore">
      <TimeTravelBar compact {...time} />
      <LoanCharts view={lens.view} desk={desk!} lens="explore" hover={lens.hover} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StoryPage<StoryData>
    open={open}
    story={{ declared: DECLARED, author: 'the vizfootprint story example' }}
    figure={(lens) => <LoanCharts view={lens.view} desk={desk!} lens="story" hover={lens.hover} />}
    explore={(lens) => <Explore lens={lens} />}
  />,
);
