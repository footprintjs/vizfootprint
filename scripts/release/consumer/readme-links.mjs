import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/** A sibling in the checkout is not necessarily in the installed package. */
export function checkReadmeLinks({ root, scratch, report }) {
  for (const { name, version } of report.packs) {
    const pkg = join(scratch, 'node_modules', name);
    const text = readFileSync(join(pkg, 'README.md'), 'utf8');
    for (const [, href] of text.matchAll(/\]\(([^\s)]+)\)/g)) {
      const [path] = href.split('#');
      if (!path) continue;
      const source = path.match(/^https:\/\/(?:github\.com\/footprintjs\/vizfootprint\/blob|raw\.githubusercontent\.com\/footprintjs\/vizfootprint)\/v([^/]+)\/(.*)$/);
      if (source) {
        assert.equal(source[1], version, href);
        assert(existsSync(join(root, source[2])), href);
      } else if (!/^https?:/.test(path)) {
        const target = resolve(pkg, path);
        assert(!relative(pkg, target).startsWith('..') && existsSync(target), name + ' lacks ' + path);
      }
    }
  }
}
