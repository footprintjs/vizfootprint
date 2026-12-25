// Which type declarations does a public entry reach? The TypeScript compiler
// answers. From the files the manifest names it opens every file they name in
// turn. All other declarations describe internal modules.
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import ts from 'typescript';

const targets = value => typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(targets);
const isDeclaration = path => /\.d\.[cm]?ts$/.test(path);
// An entry that names no types gets the declaration beside its JavaScript.
const declarationOf = target => target.replace(/\.([cm]?)js$/, '.d.$1ts');
// A `*` in an entry stands for any text, folders too.
const names = (target, path) => target.includes('*')
  ? path.startsWith(target.slice(0, target.indexOf('*'))) && path.endsWith(target.slice(target.lastIndexOf('*') + 1))
  : path === target;

/**
 * The declarations among `files` that no entry of `manifest` reaches. `folder` holds the package as an app gets it.
 * It refuses a package whose entries or reached declarations name a declaration of its own that is not there,
 * as after a half-done build. All that lies behind such a name would be left out too, without a word.
 */
export function unreachedDeclarations(folder, manifest, files) {
  const root = realpathSync(folder);
  const { name, types, main, exports, imports } = manifest;
  const entries = targets([types, main, exports, imports]).map(target => posix.normalize(target));
  const missing = entries.filter(entry => isDeclaration(entry) && !files.some(path => names(entry, path)));
  const starts = files.filter(path => entries.some(entry => names(declarationOf(entry), path)));

  const options = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, noLib: true, types: [] };
  const host = ts.createCompilerHost(options);
  const isOwn = module => /^[.#]/.test(module) || module === name || module.startsWith(`${name}/`);
  host.resolveModuleNameLiterals = (literals, from, _redirect, _options, source) => literals.map(literal => {
    const mode = ts.getModeForUsageLocation(source, literal, options);
    const answer = ts.resolveModuleName(literal.text, from, options, host, undefined, undefined, mode);
    const found = answer.resolvedModule?.extension;
    if (isOwn(literal.text) && (!found || /^\.[cm]?jsx?$/.test(found))) missing.push(`${relative(root, from)}: ${literal.text}`);
    return answer;
  });
  const program = ts.createProgram(starts.map(path => join(root, path)), options, host);
  assert(missing.length === 0, `The package names declarations it does not hold: ${missing.join(', ')}`);

  const reached = new Set(program.getSourceFiles().map(file => relative(root, file.fileName).split(sep).join('/')));
  return files.filter(path => isDeclaration(path) && !reached.has(path));
}
