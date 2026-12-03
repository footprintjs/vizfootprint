import { forwardRef } from 'react';

/** `forwardRef<R, P>` with the props typed inline: filed under the component. */
export const ForwardRefField = forwardRef<HTMLInputElement, { readonly onCommit: (text: string) => void }>((props, ref) => (
  <input ref={ref} onChange={(event) => props.onCommit(event.target.value)} />
));
