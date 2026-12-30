/** A CALL BROKE OFF. The page hears the fault, and everybody else only that it did: a list keeps the words, and those of a fault can hold anything. */
import { quietly } from '../agent/quietly.js';

export type OnFault = ((fault: unknown) => void) | undefined;

export function brokeOff(cause: unknown, onFault: OnFault): Error {
  quietly(() => onFault?.(cause));
  return new Error('The call broke off.', { cause });
}
