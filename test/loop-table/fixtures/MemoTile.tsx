import { memo } from 'react';
import type { TileProps } from './props.js';

/** `memo` of an arrow, with `P` declared in a `.ts` file. */
export const MemoTile = memo((props: TileProps) => <div onClick={() => props.onPick('a')} />);

/** `memo` of a named function, with the props typed inline. */
export const MemoNamed = memo(function MemoNamed(props: { readonly onToggle: () => void }) {
  return <button onClick={props.onToggle} />;
});
