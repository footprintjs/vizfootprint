/**
 * WHAT A NODE IS CALLED, in its box and in every sentence: its label, or its key where the label is missing or shows
 * nothing. The caption beside a circle is another matter: there an empty label hides it, in every drawing.
 */
import { blank, plainName } from '../../binding/network/words.js';
import { keyCell } from '../../contract/rowValues.js';
import { toHost } from '../../primitives/hostError.js';
import type { NetworkNode, NetworkNodeSetting, NetworkNodeSlot } from './types.js';

/** A node's key as text: its id, and a date as the words beside the chart say it. */
export function keyText({ id, cell }: Pick<NetworkNode, 'id' | 'cell'>): string {
  const key = keyCell(cell).cell;
  return key instanceof Date ? plainName(key) : id;
}

export const nodeName = (node: NetworkNode): string => (node.label === undefined || blank(node.label) ? keyText(node) : node.label);

/** All it says by itself: the words of the slot that draws it, or its name when that has none or throws. */
export function nodeWords(slot: NetworkNodeSlot | undefined, node: NetworkNode, at: NetworkNodeSetting): string {
  try {
    return slot?.words?.(node, at) ?? nodeName(node);
  } catch (error) {
    toHost(error);
    return nodeName(node);
  }
}
