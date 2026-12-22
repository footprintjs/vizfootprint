import { readdirSync } from 'node:fs';
import { posix } from 'node:path';

const repo = /https:\/\/(?:github\.com\/footprintjs\/vizfootprint\/(?:blob|tree|raw)|raw\.githubusercontent\.com\/footprintjs\/vizfootprint)\//;
const source = new RegExp('^' + repo.source + '([^/]+)/?(.*)$');
const tagged = new RegExp('(' + repo.source + ')v' + /\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?(?=\/)/.source, 'g');

// A preview has matching source guides but the install link stays on the
// last stable archive. Match both copies of the version in that URL.
const archive = /(https:\/\/github\.com\/footprintjs\/vizfootprint\/releases\/download\/v)(\d+\.\d+\.\d+)\/vizfootprint-\2\.tgz(?=$|[\s"'\x60)<>?#])/g;
export function atRelease(text, version) {
  const guides = text.replace(tagged, (_, prefix) => prefix + 'v' + version);
  if (!/^\d+\.\d+\.\d+$/.test(version)) return guides;
  return guides.replace(archive, (_, prefix) => prefix + version + '/vizfootprint-' + version + '.tgz');
}
export const repositoryPath = path => source.exec(path) ?? [];
// The changelog also tells of older releases, so it is never retagged. Packing still resolves its links.
export const isGuide = file => file.endsWith('.md') && file !== 'CHANGELOG.md';

// Include every shipped guide, even files outside the navigation index such as AGENTS.md.
export function guideFiles(dir, files) {
  const paths = files.flatMap(file => {
    if (file !== 'src' && !file.endsWith('/src') && !file.startsWith('skills/')) return [file];
    const folder = new URL('../../' + posix.join(dir, file) + '/', import.meta.url);
    return readdirSync(folder, { recursive: true }).map(name => posix.join(file, name.replaceAll('\\', '/')));
  });
  return paths.filter(isGuide).map(file => posix.join(dir, file)).sort();
}

const atTag = (version, path) => ['https://github.com/footprintjs/vizfootprint/blob', 'v' + version, path].join('/');

const fenceOrHeading = /^ *```[\s\S]*?^ *```.*$|^ {0,3}##(?!#).*$/gm;
const knownHeading = /^## (?:Unreleased|(\d+)\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)? — \d{4}-\d{2}-\d{2})$/;
/**
 * The changelog as it is installed: what is unreleased, this major and the two before it. The last line links to the
 * rest, and names the table that refusals of the reader store send a host to. Nothing is cut when a heading has
 * another shape, or when no entry of those majors is found.
 */
export function recentChanges(text, version) {
  const oldest = Number.parseInt(version, 10) - 2;
  const headings = [...text.matchAll(fenceOrHeading)].filter(([block]) => !block.trimStart().startsWith('```'));
  const entries = headings.map(({ 0: heading, index }, at) => (
    { known: knownHeading.exec(heading), body: text.slice(index, headings[at + 1]?.index) }));
  if (entries.some(({ known }) => !known)) return text;
  const kept = entries.filter(({ known: [, major] }) => major === undefined || major >= oldest);
  if (kept.length === entries.length || !kept.some(({ known: [, major] }) => major)) return text;
  const recent = text.slice(0, headings[0].index) + kept.map(({ body }) => body).join('');
  return recent.trimEnd() + `\n\nThis copy leaves out the ${entries.length - kept.length} entries before ${oldest}.0.0. `
    + `They are in the [whole changelog](${atTag(version, 'CHANGELOG.md')}), with the table "Stored reader keys".\n`;
}

// Keep local examples and guides local. Link a file the archive leaves out
// to this release, preserving headings and line numbers. Code samples are literal.
const references = /^```[\s\S]*?^```.*$|`[^`\n]*`|<!--[\s\S]*?-->|(\]\(\s*<?|^ {0,3}\[(?!\^)[^\]]+\]:\s*<?|\b(?:href|src)=["'])([^\s)>"']+)/gim;
export function installGuide(file, text, files, version) {
  const installed = file === 'CHANGELOG.md' ? recentChanges(text, version) : text;
  return installed.replace(references, (match, prefix, href) => {
    if (!href || /^(?:[a-z]+:|\/|[?#])/i.test(href)) return match;
    const path = href.split(/[?#]/)[0];
    const target = posix.join(posix.dirname(file), path);
    if (files.has(target) || !/^(?!\.\.\/).+\.\w+$/.test(target)) return match;
    return prefix + atTag(version, target) + href.slice(path.length);
  });
}
