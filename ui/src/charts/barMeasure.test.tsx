// @vitest-environment jsdom
/**
 * A BAR THAT MEASURES SOMETHING OTHER THAN ROWS (`VizBar` · `measure`) says so wherever it says a number.
 *
 * | what the host said                      | over the bar | the bar's name                  | the chart's name     |
 * |-----------------------------------------|--------------|---------------------------------|----------------------|
 * | nothing                                 | `3,775`      | `select Alaska (3,775)`         | `count by Airline`   |
 * | a field alone                           | `13.3`       | `select Alaska (13.3)`          | `rate by Airline`    |
 * | a label and a sign (`%`)                | `13.3%`      | `select Alaska (13.3%)`         | `Delayed by Airline` |
 * | a label and a word (`flights`)          | `3,775`      | `select Alaska (3,775 flights)` | `Flights by Airline` |
 * | a sign with words (`% of flights`)      | `13.3%`      | `select Alaska (13.3% of …)`    | `Delayed by Airline` |
 * | a label, or a field, nobody can see     | —            | —                               | the field, or `count` |
 * | an `ariaLabel` of its own               | —            | —                               | the host's words     |
 * | a sign that makes a label too wide      | no value is drawn over any bar; the names keep theirs            ||
 *
 * The same sign is written in a grouped bar, a highlighted part and a histogram's bin. A bar that measures
 * something says the amount in its tooltip too: a word of a unit is drawn nowhere else in the picture.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VizBar, type VizBarProps } from './VizBar.js';
import { VizHistogram } from './VizHistogram.js';
import { VALUE_CHAR_PX } from './tickFit.js';

afterEach(cleanup);

const FLIGHTS = [{ category: 'Alaska', count: 3775 }, { category: 'America West', count: 7225 }];
const RATES = [{ category: 'Alaska', count: 13.3 }, { category: 'America West', count: 10.9 }];
const RATE = { field: 'rate', label: 'Delayed', unit: '%' } as const;

function draw(props: Partial<VizBarProps> & Pick<VizBarProps, 'data'>) {
  const { container } = render(<VizBar field="airline" label="Airline" width={480} {...props} />);
  return {
    chart: container.querySelector('svg')!.getAttribute('aria-label'),
    over: [...container.querySelectorAll('.vzf-barval')].map((value) => value.textContent),
    names: [...container.querySelectorAll('.vzf-barrect')].map((bar) => bar.getAttribute('aria-label')),
    tips: [...container.querySelectorAll('.vzf-barrect title')].map((tip) => tip.textContent),
  };
}

describe('a bar says what it measures, and in which unit', () => {
  it('counts when the host says nothing', () => {
    expect(draw({ data: FLIGHTS })).toMatchObject({
      chart: 'count by Airline',
      over: ['3,775', '7,225'],
      names: ['select Alaska (3,775)', 'select America West (7,225)'],
      tips: ['click to select Alaska', 'click to select America West'],
    });
  });

  it('takes the name of the measured field when it has no label', () => {
    expect(draw({ data: RATES, measure: { field: 'rate' } })).toMatchObject({ chart: 'rate by Airline', over: ['13.3', '10.9'] });
  });

  it('writes a sign against every value it draws and says', () => {
    expect(draw({ data: RATES, measure: RATE })).toMatchObject({
      chart: 'Delayed by Airline',
      over: ['13.3%', '10.9%'],
      names: ['select Alaska (13.3%)', 'select America West (10.9%)'],
    });
  });

  it('says a word in the names and keeps it out of the picture', () => {
    expect(draw({ data: FLIGHTS, measure: { field: 'flights', label: 'Flights', unit: 'flights' } })).toMatchObject({
      chart: 'Flights by Airline',
      over: ['3,775', '7,225'],
      names: ['select Alaska (3,775 flights)', 'select America West (7,225 flights)'],
      tips: ['click to select Alaska · 3,775 flights', 'click to select America West · 7,225 flights'],
    });
  });

  it('draws the sign alone over a bar when words follow it, and says them in the name and the tooltip', () => {
    expect(draw({ data: RATES, measure: { ...RATE, unit: '% of flights' } })).toMatchObject({
      over: ['13.3%', '10.9%'],
      names: ['select Alaska (13.3% of flights)', 'select America West (10.9% of flights)'],
      tips: ['click to select Alaska · 13.3% of flights', 'click to select America West · 10.9% of flights'],
    });
  });

  it.each([
    ['a blank label', { field: 'rate', label: '  ' }, 'rate by Airline'],
    ['a label of one invisible character', { field: 'rate', label: '\u200b' }, 'rate by Airline'],
    ['a blank field', { field: ' ' }, 'count by Airline'],
    ['a field and a label nobody can see', { field: '', label: '\u200b' }, 'count by Airline'],
  ])('is not named by words nobody can see: %s', (_what, measure, name) => {
    expect(draw({ data: RATES, measure }).chart).toBe(name);
  });

  it('leaves the band of a missing bar without a tooltip: a frame’s empty slot measures nothing', () => {
    const { tips, names } = draw({ data: RATES.slice(0, 1), measure: RATE, domain: { categories: ['Alaska', 'Delta'] } });
    expect([names, tips]).toEqual([['select Alaska (13.3%)'], ['click to select Alaska · 13.3%']]);
  });

  it('keeps the name a host wrote itself', () => {
    expect(draw({ data: RATES, measure: RATE, ariaLabel: 'Share of delayed flights' }).chart).toBe('Share of delayed flights');
  });

  it('measures a label with its sign: one that no longer fits its bar is dropped from every bar', () => {
    const width = (chars: number): number => 2 * chars * VALUE_CHAR_PX + 60;
    const fits = (data: VizBarProps['data'], measure: VizBarProps['measure'], at: number) => draw({ data, measure, width: at }).over.length > 0;
    // the narrowest chart whose bars still hold `13.3`, found rather than worked out from the margins
    let at = width(3);
    while (!fits(RATES, undefined, at)) at += 1;
    expect(draw({ data: RATES, measure: RATE, width: at })).toMatchObject({ over: [], names: ['select Alaska (13.3%)', 'select America West (10.9%)'] });
  });

  it('writes the sign in a highlighted part and its tooltip', () => {
    const { over, names, tips } = draw({ data: RATES, measure: RATE, highlight: [{ category: 'Alaska', count: 2 }, { category: 'America West', count: 0 }] });
    expect(over).toEqual(['2 of 13.3%', '0 of 10.9%']);
    expect(names).toEqual(['select Alaska (2 of 13.3% highlighted)', 'select America West (0 of 10.9% highlighted)']);
    expect(tips[0]).toBe('click to select Alaska · 2 of 13.3% highlighted');
  });

  it('writes the sign in a grouped bar', () => {
    const data = [{ category: 'Phoenix', group: 'Alaska', count: 5.2 }, { category: 'Phoenix', group: 'America West', count: 7.9 }];
    const { over, names } = draw({ data, measure: RATE, groupField: 'airline' });
    expect(over).toEqual(['5.2%', '7.9%']);
    expect(names).toEqual(['Phoenix, Alaska: 5.2% — selects Phoenix', 'Phoenix, America West: 7.9% — selects Phoenix']);
  });
});

describe('a histogram bin writes its count the same way', () => {
  const bins = [{ x0: 0, x1: 10, count: 3775 }, { x0: 10, x1: 20, count: 12 }];
  const over = (countLabel?: string): (string | null)[] => {
    const { container } = render(<VizHistogram field="delay" data={bins} width={480} {...(countLabel === undefined ? {} : { countLabel })} />);
    return [...container.querySelectorAll('.vzf-barval')].map((value) => value.textContent);
  };

  it('groups the thousands, keeps a word out of the picture and writes a sign', () => {
    expect(over()).toEqual(['3,775', '12']);
    cleanup();
    expect(over('flights')).toEqual(['3,775', '12']);
    cleanup();
    expect(over('%')).toEqual(['3,775%', '12%']);
    cleanup();
    expect(over('% of flights')).toEqual(['3,775%', '12%']);
  });
});
