import type { FC } from 'react';
import type { BadgeProps } from './props.js';

/** `FC<P>`, with `P` declared in a `.ts` file. */
export const FcBadge: FC<BadgeProps> = (props) => <button onClick={props.onPress}>{props.label}</button>;
