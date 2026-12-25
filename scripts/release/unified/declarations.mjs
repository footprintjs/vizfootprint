// Which type declarations can an installed app reach? The TypeScript compiler
// answers. From the files the manifest names it opens every file they name in
// turn. All other declarations describe internal modules.
import { realpathSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import ts from 'typescript';

const targets = value => typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(targets);
// An entry that names no types gets the declaration beside its JavaScript.
const declarationOf = target => posix.normalize(target).replace(/\.([cm]?)js$/, '.d.$1ts');

/** The declarations among `files` that no entry of `manifest` reaches. `folder` holds the package as an app gets it. */
export function unreachedDeclarations(folder, manifest, files) {
  const root = realpathSync(folder);
  const { types, main, exports, imports } = manifest;
  const named = new Set(targets([types, main, exports, imports]).map(declarationOf));
  const program = ts.createProgram(files.filter(path => named.has(path)).map(path => join(root, path)), {
    module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, noLib: true, types: [],
  });
  const reached = new Set(program.getSourceFiles().map(file => relative(root, file.fileName).split(sep).join('/')));
  return files.filter(path => /\.d\.[cm]?ts$/.test(path) && !reached.has(path));
}
