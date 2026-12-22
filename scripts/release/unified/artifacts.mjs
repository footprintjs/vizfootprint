import { transformSync } from 'esbuild';

// Debug maps belong to the matching checkout. Remove only the compiler's
// trailing directive. Do not change comments in declarations or string data.
export function installCode(path, text) {
  const code = text.replace(/(^|\r?\n)\/\/# sourceMappingURL=[\w.-]+\.map\r?\n?$/, '$1');
  if (!path.startsWith('dist/') || !path.endsWith('.js')) return code;
  // These comments are instructions for the host bundler. Dropping them
  // makes an unused initializer part of every chart that imports a sibling.
  if (/[#@]__(?:PURE|NO_SIDE_EFFECTS)__/.test(code)) return code;
  // An ignore hint inside import() tells the host's bundler to leave that import
  // alone. Compact whitespace drops it. Without it only that one comment stays.
  const hinted = /@vite-ignore|webpackIgnore/.test(code);
  // Compact each core ESM module independently. Preserve identifiers, dynamic
  // imports, module boundaries, optional peer loading and legal notices.
  return transformSync(code, {
    sourcefile: path, target: 'esnext', charset: 'utf8', legalComments: 'inline',
    minifyWhitespace: !hinted, treeShaking: false,
  }).code;
}
