import { session } from './connect.ts';
import { step } from './hook.ts';

if (!step['ok']) throw new Error('The step did not land.');
export const lines: string[] = [];
const console = { log: (...words: unknown[]) => void lines.push(words.join(' ')) };

// show
for (const { id, cause } of session.commits('path')) {
  console.log(id, cause.requestedBy, cause.intent);
}
// s1 agent where America West flies most

session.seek('s1');
// The next step starts a second path. Both are kept.
// end
