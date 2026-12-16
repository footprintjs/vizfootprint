// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { layerAddress } from 'vizfootprint/def';
import { createRecordLinks } from '../compose/links/index.js';
import { Headline, IconArray, type IconArrayProps } from './index.js';
import { filledWidths, reading } from './model.js';

const common = { id: 'share', label: 'Completed', field: 'done', value: 13, unit: 'visits', recordKey: 7 };
const props = { ...common, total: 20 };

afterEach(cleanup);

it.each([{ id: ' ' }, { id: 'x'.repeat(161) }, { id: layerAddress('a', 'b') },
  { label: '' }, { field: ' ' }, { unit: '' }])('requires a plain address and explicit bindings %j', patch => {
  expect(() => reading({ kind: 'array', props: { ...props, ...patch } })).toThrow(/view ID/);
});

it('keeps one target, one name and a described callout for six and a half filled icons', () => {
  const onSelect = vi.fn();
  const draw = (selectedKey: string | number) =>
    <IconArray {...props} onSelect={onSelect} selectedKey={selectedKey} callout="Excludes cancellations." />;
  const app = render(draw('7'));
  const button = app.getByRole('button', {
    name: 'Completed. 13 of 20 visits.', pressed: false, description: 'Excludes cancellations.',
  });
  const icons = button.querySelectorAll('svg[viewBox]');
  expect(icons).toHaveLength(10);
  expect(Array.from(icons, icon => Number(icon.querySelector('svg')?.getAttribute('width') ?? 0)))
    .toEqual([20, 20, 20, 20, 20, 20, 10, 0, 0, 0]);
  expect(app.queryByRole('img')).toBeNull();
  fireEvent.click(icons[4]!);
  expect(onSelect.mock.calls).toEqual([[7]]);
  expect(button.getAttribute('aria-pressed')).toBe('false');
  app.rerender(draw(7));
  expect(app.getByRole('button', { pressed: true })).toBe(button);
  expect(button.textContent).toContain('Selected');
  fireEvent.click(button);
  expect(onSelect.mock.calls).toEqual([[7], [null]]);
});

it('shows exact counts for a tiny share, zero, and the whole without inventing a person', () => {
  const draw = (value: number) => <IconArray {...props} value={value} icon="person" icons={2}/>;
  const app = render(draw(0.25));
  const figure = app.getByRole('img', { name: 'Completed. 0.25 of 20 visits.' });
  expect(figure.querySelector('svg svg')?.getAttribute('width')).toBe('0.5');
  expect(figure.textContent).toContain('0.25 of 20 visits');
  app.rerender(draw(0));
  expect(figure.querySelectorAll('svg svg')).toHaveLength(0);
  expect(figure.textContent).toContain('0 of 20 visits');
  app.rerender(draw(20));
  expect(figure.querySelectorAll('svg svg[width="20"]')).toHaveLength(2);
  expect(app.queryByRole('button')).toBeNull();
});

it('keeps exact whole icons at integer boundaries and avoids intermediate overflow', () => {
  expect(filledWidths(29, { icon: 'tile', total: 100, icons: 100 })).toEqual([...Array(29).fill(1), ...Array(71).fill(0)]);
  expect(filledWidths(Number.MAX_VALUE / 2, { icon: 'tile', total: Number.MAX_VALUE, icons: 3 }))
    .toEqual([1, 0.5, 0]);
});

it.each([
  [{ value: null }, 'Value unavailable.'], [{ value: Infinity }, 'Value unavailable.'],
  [{ recordKey: ' ' }, 'Value unavailable.'], [{ total: null }, 'A positive total is required.'],
  [{ total: NaN }, 'A positive total is required.'], [{ total: 0 }, 'A positive total is required.'],
  [{ value: -1 }, 'The value is outside the total.'], [{ value: 21 }, 'The value is outside the total.'],
  [{ icons: 1.5 }, 'Use 1 to 100'], [{ icons: 0 }, 'Use 1 to 100'], [{ icons: 101 }, 'Use 1 to 100'],
  [{ icon: 'other' }, 'Use 1 to 100'],
] as const)('declines invalid shares %j with no stale note or action', (patch, words) => {
  const app = render(<IconArray {...{ ...props, ...patch } as IconArrayProps} callout="Old annotation." onSelect={vi.fn()} />);
  expect(app.container.textContent).toContain('Completed. ' + words);
  expect(app.container.textContent).not.toContain('Old annotation.');
  expect(app.container.querySelector('svg,button')).toBeNull();
});

it.each([
  [{ value: 11 }, 'Above goal (11 visits).'], [{ value: 13 }, 'Equal to goal (13 visits).'],
  [{ value: 14 }, 'Below goal (14 visits).'], [{ value: 111, unit: 'km' }, 'Comparison unavailable. Units differ.'],
  [{ value: null }, 'Comparison unavailable.'], [{ value: NaN }, 'Comparison unavailable.'],
  [{ label: '' }, 'Comparison unavailable.'],
] as const)('compares the same unit only, including %j', (patch, text) => {
  const app = render(<Headline {...common} comparison={{ label: 'goal', unit: 'visits', value: 11, ...patch }}/>);
  const headline = app.getByRole('img', { name: 'Completed. 13 visits. ' + text });
  expect(headline.textContent).toContain(text);
});

it('links the same typed observation on focus without selecting either chart', () => {
  const links = createRecordLinks();
  const onSelect = vi.fn();
  const app = render(<>
    <Headline {...common} id="count" selectedKey={7} recordRef={key => links.bind('count', key)} />
    <IconArray {...props} onSelect={onSelect} recordRef={key => links.bind('share', key)} />
  </>);
  const image = app.getByRole('img', { name: 'Completed. 13 visits. Selected.' });
  const button = app.getByRole('button');
  button.focus();
  expect(image.getAttribute('data-vzf-preview')).toBe('viewer');
  expect(onSelect).not.toHaveBeenCalled();
  button.blur();
  expect(image.hasAttribute('data-vzf-preview')).toBe(false);
  links.dispose();
});
