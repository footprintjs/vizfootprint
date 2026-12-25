// Which type declarations can an installed app reach? The TypeScript compiler
// answers. From the files the manifest names it opens every file they name in
// turn. All other declarations describe internal modules.
import { realpathSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import ts from 'typescript';

const targets = value => typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(targets);
// An entry that names no types gets the declaration beside its JavaScript.
const declarationOf = target => posix.normalize(target).replace(/\.([cm]?)js$/, '.d.$1ts');
// A `*` in an entry stands for any text, folders too.
const names = (target, path) => target.includes('*')
  ? path.startsWith(target.slice(0, target.indexOf('*'))) && path.endsWith(target.slice(target.lastIndexOf('*') + 1))
  : path === target;

/** The declarations among `files` that no entry of `manifest` reaches. `folder` holds the package as an app gets it. */
export function unreachedDeclarations(folder, manifest, files) {
  const root = realpathSync(folder);
  const { types, main, exports, imports } = manifest;
  const entries = targets([types, main, exports, imports]).map(declarationOf);
  const starts = files.filter(path => entries.some(entry => names(entry, path)));
  const program = ts.createProgram(starts.map(path => join(root, path)), {
    module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, noLib: true, types: [],
  });
  const reached = new Set(program.getSourceFiles().map(file => relative(root, file.fileName).split(sep).join('/')));
  return files.filter(path => /\.d\.[cm]?ts$/.test(path) && !reached.has(path));
}
