import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
export const source = Object.freeze({
  commit: git('rev-parse', 'HEAD'),
  dirty: git('status', '--porcelain').length !== 0,
});

export function record(row) {
  console.log(JSON.stringify({ ...row, ...source }));
}
