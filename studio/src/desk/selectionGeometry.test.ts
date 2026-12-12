// @vitest-environment node
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { it } from 'vitest';

// Run the same Chromium checks as an installed consumer, resolving the
// desk and UI from source so a stale Studio build cannot mask a regression.
it('keeps chart geometry while selecting, brushing, disclosing, clearing and replaying', async () => {
  await promisify(execFile)(process.execPath, ['test/native-mark-browser/selection.mjs', '--source'], {
    cwd: new URL('../../../', import.meta.url),
  });
});
