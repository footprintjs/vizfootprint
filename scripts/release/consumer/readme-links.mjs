import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';

/** A file or folder of this repository at a tag, a branch or a commit: `[, ref, path]`. */
const IN_REPOSITORY = /^https:\/\/(?:github\.com\/footprintjs\/vizfootprint\/(?:blob|tree|raw)|raw\.githubusercontent\.com\/footprintjs\/vizfootprint)\/([^/]+)\/?(.*)$/;

/** How a guide writes a link, each with its address first. */
const LINKS = [
  /\]\(\s*<?([^\s)>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g, // [words](address "title"), and an image's
  /^ {0,3}\[(?!\^)[^\]]+\]:\s*<?([^\s>]+)>?/gm, //             [words]: address (a `[^1]:` is a footnote's text)
  /\b(?:href|src)=["']([^"']+)["']/gi, //                        <a href="address">, <img src="address">
];

/**
 * The links of a package's guides that lead nowhere for a person who installed it: a sibling in the checkout is
 * not necessarily in the package, and a branch moves on. A guide links to a file that is packed with it, or to
 * its address at this release. The changelog is the repository's own story and keeps the links it was written with.
 */
export function brokenLinks({ files, version, read, inRepository }) {
  // the package's own folder, every packed file, and every folder that holds one
  const packed = new Set(['.', ...files.flatMap(file => file.split('/').map((_, at, parts) => parts.slice(0, at + 1).join('/')))]);
  const leadsNowhere = (file, href) => {
    const [path] = href.split(/[?#]/);
    const [, ref, source] = IN_REPOSITORY.exec(path) ?? [];
    if (ref !== undefined) return ref !== `v${version}` || !inRepository(source);
    if (path === '' || /^[a-z]+:/i.test(path)) return false; // a heading of the guide itself, or the network's
    // a path from the root is the website's root, never the package's
    return path.startsWith('/') || !packed.has(posix.join(posix.dirname(file), path).replace(/\/$/, ''));
  };
  return files.filter(file => file.endsWith('.md') && file !== 'CHANGELOG.md').flatMap(file => {
    // The notes guides teach [words](target) syntax inside code spans and fences, and nobody reads a comment.
    const text = read(file).replace(/^```[\s\S]*?^```.*$|`[^`\n]*`|<!--[\s\S]*?-->/gm, '');
    return LINKS.flatMap(link => [...text.matchAll(link)]).sort((a, b) => a.index - b.index)
      .filter(([, href]) => leadsNowhere(file, href)).map(([, href]) => `${file}: ${href}`);
  });
}

/** The rule, on the packages as they are installed. */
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
