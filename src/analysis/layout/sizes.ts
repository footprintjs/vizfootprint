import type { NodeSize } from './slot.js';

/** The box a definition gets when it names none: room for a short name. */
export const DEFAULT_NODE_SIZE: NodeSize = Object.freeze({ width: 128, height: 48 });

/** The free space between two nodes beside each other. */
export const NODE_GAP = 48;

/** Is this a width or a height a node can have? */
export const isNodeSide = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
