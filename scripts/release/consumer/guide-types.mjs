import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Read the actual Markdown after packing. A small host supplies the values a caller would own.
export function guideTypes({ scratch, write }) {
  const blocks = (file, pattern = /^```tsx\n([\s\S]*?)^```/gm) => {
    const text = readFileSync(join(scratch, 'node_modules', file), 'utf8');
    return Array.from(text.matchAll(pattern), match => match[1]);
  };
  const desk = blocks('vizfootprint/studio/README.md').find(code => code.includes('export function BooksDesk('));
  assert(desk, 'Studio BooksDesk example missing');
  write('books-desk.tsx', desk);

  const sheet = blocks('vizfootprint/ui/src/sheet/README.md');
  const render = sheet.find(code => code.includes('<Sheet\n'));
  assert(render, 'Sheet rendering example missing');
  const host = [
    "import type { SessionView, SheetProps } from 'vizfootprint/ui';",
    'declare const view: SessionView, presenting: boolean;',
    "declare const version: SheetProps['version'], pickedRowId: SheetProps['selectedRowId'];",
    'const state = view.getState();',
  ];
  const files = [];
  for (const [guide, file] of [
    ['vizfootprint/ui/src/history', 'history.mts'],
    ['vizfootprint/src/session/historyPages', 'history-pages.mts'],
  ]) {
    const [code] = blocks(guide + '/README.md', /^```ts\n([\s\S]*?)^```/gm);
    assert(code, guide + ' example missing');
    write(file, code);
    files.push(file);
  }
  for (const [name, input] of [
    ['sessionSheetData', 'session: Parameters<typeof sessionSheetData>[0]'],
    ['httpSheetData', "facets: Parameters<typeof httpSheetData>[0]['columns']"],
  ]) {
    const adapter = sheet.find(code => code.includes(name + '('));
    assert(adapter, name + ' example missing');
    const file = name + '.tsx';
    write(file, [...host, 'declare const ' + input + ';', adapter, render].join('\n'));
    files.push(file);
  }
  for (const guide of ['candlestick', 'reference', 'infographic', 'accessibility']) {
    const examples = blocks('vizfootprint/ui/src/' + guide + '/README.md');
    assert(examples.length, guide + ' example missing');
    examples.forEach((example, i) => {
      const file = guide + i + '.tsx';
      write(file, example);
      files.push(file);
    });
  }
  return files;
}
