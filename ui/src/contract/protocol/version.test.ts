// @vitest-environment node
import { expect, it } from 'vitest';
import { protocolMajor, RENDERER_PROTOCOL_VERSION, speaksSameMajor } from './version.js';

it('accepts older minors and refuses malformed or different majors', () => {
  const major = protocolMajor(RENDERER_PROTOCOL_VERSION)!;
  expect(speaksSameMajor(RENDERER_PROTOCOL_VERSION, major + '.0')).toBe(true);
  expect(speaksSameMajor(RENDERER_PROTOCOL_VERSION, (major + 1) + '.0')).toBe(false);
  expect(speaksSameMajor('unknown', 'unknown')).toBe(false);
});
