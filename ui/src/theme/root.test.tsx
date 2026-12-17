// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { tokensToCSSVars } from 'vizfootprint/theme';
import { VizCockpit } from '../layout/VizCockpit.js';
import { rendererTextScale } from './TextScale.js';
import { VizTheme } from './VizTheme.js';

it('keeps the wrapper and cockpit root classes, mode and host style precedence', () => {
  const tokens = { colors: { brand: '#115599', ink: '#213244' } };
  const style = { background: 'transparent', '--vzf-brand': '#229955' };
  const view = render(
    <VizTheme mode="light" tokens={tokens} className="outer">
      <VizCockpit mode="dark" theme={tokens} style={style} className="inner" />
    </VizTheme>,
  );
  const wrapper = view.container.firstElementChild as HTMLElement;
  const cockpit = wrapper.firstElementChild as HTMLElement;
  expect(wrapper.className).toBe('vzf vzf-theme outer');
  expect(wrapper.dataset.vzf).toBe('theme');
  expect(wrapper.dataset.theme).toBe('light');
  expect(cockpit.className).toBe('vzf vzf-cockpit-root inner');
  expect(cockpit.dataset.theme).toBe('dark');
  expect(wrapper.style.getPropertyValue('--vzf-brand')).toBe('#115599');
  expect(cockpit.style.getPropertyValue('--vzf-brand')).toBe('#229955');
  expect(cockpit.style.getPropertyValue('--vzf-ink')).toBe('#213244');
  expect(cockpit.style.background).toBe('transparent');
  view.unmount();
});

it('reads the renderer scale from flat theme variables and defaults to one', () => {
  expect(rendererTextScale(tokensToCSSVars({ typography: { scale: '1.25' } }))).toBe(1.25);
  expect(rendererTextScale({})).toBe(1);
});
