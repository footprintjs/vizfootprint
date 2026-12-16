/** The part of a snippet file that a page shows: what stands between `// show` and `// end`. */
export function shown(file: string): string {
  const from = file.indexOf('// show\n');
  const to = file.indexOf('// end');
  if (from < 0 || to < from) throw new Error('A snippet needs a "// show" line and a "// end" line.');
  return file
    .slice(from + '// show\n'.length, to)
    .replace(/^export /gm, '')
    .trim();
}
