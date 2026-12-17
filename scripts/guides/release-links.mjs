import { readdirSync } from 'node:fs';
import { posix } from 'node:path';

const repo = /https:\/\/(?:github\.com\/footprintjs\/vizfootprint\/(?:blob|tree|raw)|raw\.githubusercontent\.com\/footprintjs\/vizfootprint)\//;
const source = new RegExp('^' + repo.source + '([^/]+)/?(.*)$');
const tagged = new RegExp('(' + repo.source + ')v' + /\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?(?=\/)/.source, 'g');

// Keep branches and commit IDs visible to the installed link check. Only release tags move.
export const atRelease = (text, version) => text.replace(tagged, (_, prefix) => prefix + 'v' + version);
export const repositoryPath = path => source.exec(path) ?? [];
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
