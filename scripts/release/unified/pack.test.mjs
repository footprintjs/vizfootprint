import { it, expect } from 'vitest';
import { forInstall } from './pack.mjs';

it('strips local build machinery only and keeps optional peer routing', () => {
  const install = { name: 'vizfootprint', imports: { '#lib': './lib.js' }, peerDependencies: { react: '>=18' } };
  const checkout = Object.freeze({ ...install, scripts: { prepare:'build' }, workspaces: ['ui'], devDependencies: { tsc: '1' } });
  expect(forInstall(checkout)).toEqual(install);
  expect(checkout.scripts.prepare).toBe('build');
});
