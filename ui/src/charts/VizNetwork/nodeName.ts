/**
 * WHAT A NODE IS CALLED, in its box and in every sentence: its label, or its key where the label is missing or shows
 * nothing. The caption beside a circle is another matter: there an empty label hides it, in every drawing.
 */
import { blank, plainName } from '../../binding/network/words.js';
import { keyCell } from '../../contract/rowValues.js';
import type { NetworkNode } from './types.js';

/** A node's key as text: its id, and a date as the words beside the chart say it. */
export function keyText({ id, cell }: Pick<NetworkNode, 'id' | 'cell'>): string {
  const key = keyCell(cell).cell;
  return key instanceof Date ? plainName(key) : id;
}

export const nodeName = (node: NetworkNode): string => (node.label === undefined || blank(node.label) ? keyText(node) : node.label);
