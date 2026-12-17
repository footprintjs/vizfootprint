import { expect, it } from 'vitest';
import { contrast } from './accent.js';
import { accessibleDark, accessibleLight, slateDark, slateLight } from 'vizfootprint/theme';

const rgb = (hex: string) => {
  expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
  const n = parseInt(hex.substring(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255] as const;
};

function check(a: string, b: string, minimum = 4.5) {
  expect(contrast(rgb(a), rgb(b)), a + ' on ' + b).toBeGreaterThanOrEqual(minimum);
}

it('keeps active tab and story text legible on the tint in every shipped theme', () => {
  for (const { colors: c } of [slateLight, slateDark, accessibleLight, accessibleDark]) {
    check(c.onBrandTint ?? c.ink, c.brandTint);
  }
});

for (const [name, preset] of Object.entries({ accessibleLight, accessibleDark })) {
  it(name + ' pairs its text, focus, actor marks, axes and groups with the shipped surfaces', () => {
    const c = preset.colors;
    for (const bg of [c.surface, c.surfaceRaised, c.surfaceSunken, c.paper]) {
      for (const text of [c.ink, c.inkSoft, c.inkFaint, c.clay, c.scaleLeft, c.scaleRight]) check(text, bg);
      for (const [key, value] of Object.entries(c)) if (key.startsWith('group')) check(value, bg, 3);
      // Branch dots and commit chip borders use the base colors directly.
      check(c.user, bg, 3);
      check(c.agent, bg, 3);
      check(c.line, bg, 3);
      check(preset.elevation.focus.split(' ').pop()!, bg, 3);
    }
    check(c.brandDeep, c.brandTint);
    check(c.userDeep, c.userTint);
    check(c.agentDeep, c.agentTint);
    check(c.okDeep, c.okTint);
    check(c.dangerDeep, c.dangerTint);
    for (const [text, bg] of [[c.onBrand, c.brand], [c.onBrand, c.brandDeep], [c.onUser, c.user],
      [c.onAgent, c.agent], [c.onOk, c.ok], [c.onDanger, c.danger]] as const) check(text, bg);
  });
}
