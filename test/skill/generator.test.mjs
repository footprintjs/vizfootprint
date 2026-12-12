import { expect, it } from 'vitest';
import { document, snippet } from '../../scripts/guides/document.mjs';

it('refuses stale copies and ambiguous source ranges', () => {
  expect(() => document('skills/vizfootprint/README.md', 'obsolete', false)).toThrow(/stale/);
  const code = '// example:start demo\nrun()\n// example:end demo\n';
  expect(snippet(code, 'demo')).toBe('run()');
  expect(() => snippet(code, 'missing')).toThrow(/markers/);
  expect(() => snippet(code + code, 'demo')).toThrow(/markers/);
});
