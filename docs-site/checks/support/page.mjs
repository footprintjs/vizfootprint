/**
 * Lets Node read the snippets the way the site's bundler does: a stylesheet is empty, a `.tsx`
 * file is compiled, and there is one React, the site's own.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const REACT = /^react(-dom)?(\/|$)/;

registerHooks({
  resolve(name, context, next) {
    if (name.endsWith('.css')) return { url: 'data:text/javascript,//.css', shortCircuit: true };
    return next(name, REACT.test(name) ? { ...context, parentURL: import.meta.url } : context);
  },
  load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    if (!url.endsWith('.tsx')) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, rewriteRelativeImportExtensions: false },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});

export const snippet = (file) => import(`../../src/snippets/${file}`);
