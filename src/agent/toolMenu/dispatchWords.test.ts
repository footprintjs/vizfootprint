/** The words of `dispatch` ride with every call of a model. A new rule is said once, at its parameter, and the whole stays small. */
import { expect, it } from 'vitest';
import { vizToolDescriptors } from './catalog.js';

const lettersOf = (directedWalks: boolean): number => {
  const { description, inputSchema } = vizToolDescriptors({ directedWalks }).find(({ name }) => name === 'viz.dispatch')!;
  return description.length + JSON.stringify(inputSchema).length;
};

it('stays under 11,500 letters, and under 12,100 with the two walks along the edges', () => {
  expect(lettersOf(false)).toBeLessThan(11_500); // 14,898 in 13.0.0
  expect(lettersOf(true)).toBeLessThan(12_100);
});
