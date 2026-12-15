import { expect, it } from 'vitest';
import { releaseLinks } from './document.mjs';

it('keeps guide and image links on the matching tag through beta updates and promotion', () => {
  const links = tag => [
    '[Studio](https://github.com/footprintjs/vizfootprint/blob/' + tag + '/studio/README.md#workspace)',
    '![Chart](https://raw.githubusercontent.com/footprintjs/vizfootprint/' + tag + '/docs/chart.png)',
    '[Source](https://github.com/footprintjs/vizfootprint/blob/main/README.md)',
    '[Peer](https://github.com/footprintjs/other/blob/v1.0.0/README.md)',
  ].join('\n');
  let text = links('v9.4.0');
  for (const tag of ['v9.5.0-beta.0', 'v9.5.0-beta.1', 'v9.5.0']) {
    text = releaseLinks(text, tag.slice(1));
    expect(text).toBe(links(tag));
  }
});
