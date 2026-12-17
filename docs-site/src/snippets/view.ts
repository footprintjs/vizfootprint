import { session } from './connect.ts';

// show
import { createSessionView, sessionSource } from 'vizfootprint/ui';
import 'vizfootprint/ui/styles.css';

export const view = createSessionView(sessionSource(session), {
  as: 'user',
});
// end
