import { expect, it } from 'vitest';
import { dispatchVerbs } from '../validate.js';
import { DEFAULT_INTENTS } from './intents.js';

it('every dispatch verb has exactly one default role', () => {
  expect(Object.keys(DEFAULT_INTENTS).sort()).toEqual([...dispatchVerbs()].sort());
});
