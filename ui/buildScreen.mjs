// Build the two stateless server formats from the very same entry. A pointer
// may use pure functions from core, never a second live session or renderer.
import { screen } from './chartEntries.mjs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

export async function buildScreen(base) {
  for (const format of ['esm', 'cjs']) {
    const { metafile } = await build({
      ...base,
      entryPoints: [screen.source],
      outfile: format === 'esm' ? screen.output : screen.commonJS,
      format, platform: 'neutral', mainFields: ['module', 'main'], metafile: true,
    });
    for (const output of Object.values(metafile.outputs)) {
      assert.deepEqual(output.imports, [], 'Screen must load without runtime dependencies');
      for (const [source, detail] of Object.entries(output.inputs)) {
        if (!detail.bytesInOutput || source.startsWith('src/')) continue;
        assert.match(source, /\/dist\/(?:name\/(?:quote|isolate|visible)|data\/rowId|encoding\/amount)\.js$/, 'Unexpected code in the server entry');
      }
    }
  }
}
