/**
 * THE PROP READER, READ AGAINST ONE COMPONENT OF EACH FORM. `fixtures/` holds a small
 * component written each way a React component is written; none of them is in the table's
 * registries. The reader must list every handler prop of every form it reads, and name, with
 * its file, every component it cannot read, so that a form it misses fails a test instead of
 * dropping its props out of the table unseen.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { handlerProps } from './registries.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = handlerProps(join(HERE, 'fixtures'), join(HERE, '..', '..', 'ui', 'tsconfig.json'));

describe('the prop reader reads every way a component is written', () => {
  it.each([
    ['FC<P>, with P declared in a .ts file', 'BadgeProps.onPress'],
    ['FunctionComponent<P>', 'CardProps.onOpen'],
    ['forwardRef<R, P>, with P inline', 'ForwardRefField.onCommit'],
    ['memo of an arrow, with P declared in a .ts file', 'TileProps.onPick'],
    ['memo of a named function, with P inline', 'MemoNamed.onToggle'],
    ['a class, Component<P> with P inline', 'ClassSwitch.onFlip'],
    ['a .ts file that calls createElement', 'PanelProps.onShut'],
  ])('%s', (_form, prop) => {
    expect(read.props).toContain(prop);
  });

  it('reads no other handler prop than those', () => {
    expect([...read.props].sort()).toEqual(['BadgeProps.onPress', 'CardProps.onOpen', 'ClassSwitch.onFlip', 'ForwardRefField.onCommit', 'MemoNamed.onToggle', 'PanelProps.onShut', 'TileProps.onPick']);
  });

  it('names, with its file, the one component it cannot read, and says why', () => {
    expect(read.unreadable).toEqual(['test/loop-table/fixtures/Untyped.tsx · Untyped: its props are typed `any` or `unknown`, so their handlers cannot be listed']);
  });
});
