/**
 * The part of a snippet file that a page shows: what stands between `// show` and `// end`.
 * `export` is there for the checks, so it is left out of the page. A default export is the reader's.
 */
export function shown(file: string): string {
  const from = file.indexOf('// show\n');
  const to = file.indexOf('// end');
  if (from < 0 || to < from) throw new Error('A snippet needs a "// show" line and a "// end" line.');
  return file
    .slice(from + '// show\n'.length, to)
    .replace(/^export (?!default)/gm, '')
    .trim();
}
