import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';
import { repositoryPath } from '../../guides/release-links.mjs';

/** How a guide writes a link, each with its address first. */
const LINKS = [
  /\]\(\s*<?([^\s)>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g, // [words](address "title"), and an image's
  /^ {0,3}\[(?!\^)[^\]]+\]:\s*<?([^\s>]+)>?/gm, //             [words]: address (a `[^1]:` is a footnote's text)
  /\b(?:href|src)=["']([^"']+)["']/gi, //                        <a href="address">, <img src="address">
];

/**
 * The links of a package's guides that lead nowhere for a person who installed it: a sibling in the checkout is
 * not necessarily in the package, and a branch moves on. A guide links to a file that is packed with it, or to
 * its address at this release. The changelog may also point at an older release, whose files may have moved since.
 */
export function brokenLinks({ files, version, read, inRepository, guides = files.filter(file => file.endsWith('.md')) }) {
  // the package's own folder, every packed file, and every folder that holds one
  const packed = new Set(['.', ...files.flatMap(file => file.split('/').map((_, at, parts) => parts.slice(0, at + 1).join('/')))]);
  const leadsNowhere = (file, href) => {
    const [path] = href.split(/[?#]/);
    const [, ref, source] = repositoryPath(path);
    if (ref !== undefined && ref !== `v${version}`) return file !== 'CHANGELOG.md' || !/^v\d/.test(ref);
    if (ref !== undefined) return !inRepository(source);
    if (path === '' || /^[a-z]+:/i.test(path)) return false; // a heading of the guide itself, or the network's
    // a path from the root is the website's root, never the package's
    return path.startsWith('/') || !packed.has(posix.join(posix.dirname(file), path).replace(/\/$/, ''));
  };
  return guides.flatMap(file => {
    // The notes guides teach [words](target) syntax inside code spans and fences, and nobody reads a comment.
    const text = read(file).replace(/^```[\s\S]*?^```.*$|`[^`\n]*`|<!--[\s\S]*?-->/gm, '');
    return LINKS.flatMap(link => [...text.matchAll(link)]).sort((a, b) => a.index - b.index)
      .filter(([, href]) => leadsNowhere(file, href)).map(([, href]) => `${file}: ${href}`);
  });
}

/** Apply the rule to the installed package. */
export function checkReadmeLinks({ root, scratch, report }) {
  const broken = report.packs.flatMap(({ name, version }) => {
    const pkg = join(scratch, 'node_modules', name);
    return brokenLinks({
      // a dependency npm placed inside the package brings guides of its own
      files: readdirSync(pkg, { recursive: true }).map(file => file.split(sep).join('/')).filter(file => !file.startsWith('node_modules/')),
      version,
      read: file => readFileSync(join(pkg, file), 'utf8'),
      inRepository: path => existsSync(join(root, path)),
    }).map(link => `${name} ${link}`);
  });
  assert.deepEqual(broken, [], 'links to files outside their package');
}
