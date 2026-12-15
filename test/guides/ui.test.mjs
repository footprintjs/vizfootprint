import { expect, it } from 'vitest';
import { read } from './fixture.mjs';
import { RENDERER_PROTOCOL_VERSION } from '../../ui/src/contract/types.ts';

it('describes dateOrder as part of the current renderer contract', () => {
  const contract = read('./ui/README.md').split('## The renderer contract')[1].split('**The handshake.**')[0];
  expect(contract).toContain('`' + RENDERER_PROTOCOL_VERSION + '`');
  expect(contract).toContain('dateOrder: { compared, conflicted }');
  expect(contract).not.toMatch(/unreleased/i);
});

it('keeps the two Sheet data adapters independently copyable', () => {
  const guide = read('./ui/src/sheet/README.md').split('## The laws')[0];
  const snippets = [...guide.matchAll(/^```tsx\n([\s\S]*?)^```/gm)].map(([, code]) => code);
  const adapters = snippets.filter(code => code.includes('const data ='));
  expect(adapters).toHaveLength(2);
  for (const name of ['sessionSheetData', 'httpSheetData']) {
    const snippet = adapters.find(code => code.includes(name + '('));
    expect(snippet).toContain(`import { ${name} } from 'vizfootprint-ui'`);
    expect(snippet.match(/const data =/g)).toHaveLength(1);
  }
});
