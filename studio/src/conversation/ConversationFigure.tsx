import { DashboardContextProvider, type RenderSelection } from 'vizfootprint/ui';
import type { ConversationView } from 'vizfootprint/conversation';
import { ConversationPlot } from './ConversationPlot.js';

/** A detached, authorized figure. The host resolves the pin each time
 * the article opens and invalidates it immediately on access changes. */
export function ConversationFigure({ view, emphasis }: {
  readonly view: ConversationView;
  readonly emphasis?: RenderSelection;
}) {
  return <DashboardContextProvider context={null}>
    <ConversationPlot view={view} selection={emphasis} />
  </DashboardContextProvider>;
}
