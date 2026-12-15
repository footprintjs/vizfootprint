import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

/** A sibling in the checkout is not necessarily in the installed package. */
export function checkReadmeLinks({ root, scratch, report }) {
  for (const { name, version } of report.packs) {
    const pkg = join(scratch, 'node_modules', name);
    const guides = readdirSync(join(pkg, 'src'), { recursive: true })
      .filter(file => file.endsWith('README.md')).map(file => join('src', file));
    if (name === 'vizfootprint') guides.push('src/library.md', 'PACKAGING.md');
    for (const file of ['README.md', ...guides]) checkGuide(root, pkg, version, file);
  }
}

function checkGuide(root, pkg, version, file) {
  // The notes guides teach [words](target) syntax inside code spans and fences.
  const text = readFileSync(join(pkg, file), 'utf8').replace(/^```[\s\S]*?^```.*$|`[^`\n]*`/gm, '');
  for (const [, href] of text.matchAll(/\]\(([^\s)]+)\)/g)) {
    const [path] = href.split('#');
    if (!path) continue;
    const source = path.match(/^https:\/\/(?:github\.com\/footprintjs\/vizfootprint\/blob|raw\.githubusercontent\.com\/footprintjs\/vizfootprint)\/v([^/]+)\/(.*)$/);
    if (source) {
      assert.equal(source[1], version, href);
      assert(existsSync(join(root, source[2])), href);
    } else if (!/^https?:/.test(path)) {
      const target = resolve(pkg, dirname(file), path);
      assert(!relative(pkg, target).startsWith('..') && existsSync(target), file + ' points outside the package or to a missing file — ' + path);
    }
  }
}
