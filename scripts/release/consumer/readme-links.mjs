import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';

/** A file of the repository, addressed at a release. */
const AT_RELEASE = /^https:\/\/(?:github\.com\/footprintjs\/vizfootprint\/blob|raw\.githubusercontent\.com\/footprintjs\/vizfootprint)\/v([^/]+)\/(.*)$/;

/**
 * The links of a package's guides that lead nowhere for a person who installed it: a sibling in the checkout is
 * not necessarily in the package. A guide links to a file that is packed with it, or to its address at this
 * release. The changelog is the repository's own story and keeps the links it was written with.
 */
export function brokenLinks({ files, version, read, inRepository }) {
  // every packed file, and every folder that holds one
  const packed = new Set(files.flatMap(file => file.split('/').map((_, at, parts) => parts.slice(0, at + 1).join('/'))));
  const leadsNowhere = (file, href) => {
    const [path] = href.split('#');
    const [, release, source] = AT_RELEASE.exec(path) ?? [];
    if (source !== undefined) return release !== version || !inRepository(source);
    if (path === '' || /^[a-z]+:/.test(path)) return false; // a heading of the guide itself, or the network's
    return !packed.has(posix.join(posix.dirname(file), path).replace(/\/$/, ''));
  };
  return files.filter(file => file.endsWith('.md') && file !== 'CHANGELOG.md').flatMap(file => {
    // The notes guides teach [words](target) syntax inside code spans and fences.
    const text = read(file).replace(/^```[\s\S]*?^```.*$|`[^`\n]*`/gm, '');
    return [...text.matchAll(/\]\(([^\s)]+)\)/g)].filter(([, href]) => leadsNowhere(file, href)).map(([, href]) => `${file}: ${href}`);
  });
}

/** The rule, on the packages as they are installed. */
export function checkReadmeLinks({ root, scratch, report }) {
  const broken = report.packs.flatMap(({ name, version }) => {
    const pkg = join(scratch, 'node_modules', name);
    return brokenLinks({
      files: readdirSync(pkg, { recursive: true }).map(file => file.split(sep).join('/')),
      version,
      read: file => readFileSync(join(pkg, file), 'utf8'),
      inRepository: path => existsSync(join(root, path)),
    }).map(link => `${name} ${link}`);
  });
  assert.deepEqual(broken, [], 'links to files outside their package');
}
