import type { FunctionComponent } from 'react';
import type { CardProps } from './props.js';

/** `FunctionComponent<P>`. */
export const FunctionComponentCard: FunctionComponent<CardProps> = ({ onOpen }) => <div onClick={onOpen} />;
