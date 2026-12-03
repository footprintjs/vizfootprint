import { createElement } from 'react';
import type { PanelProps } from './props.js';

/** A component in a `.ts` file: no JSX, a `createElement` call. */
export function CreatedPanel(props: PanelProps) {
  return createElement('div', { onClick: props.onShut });
}
