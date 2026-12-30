import { describe, expect, it } from 'vitest';
import { createStory, createStoryTool, validateStory, type StoryInput } from '../index.js';

function sample(): StoryInput {
  return {
    ref: 'annual/edition-7', scope: 'Example region', from: 2020, to: 2022,
    mode: 'totals', order: 'highest',
    series: ['visits', 'members', 'residents'].map((id, i) => ({
      id, title: id, unit: 'people', source: { title: id, url: 'https://example.org/' + id },
      ...(i < 2 ? { rate: { base: 'residents', scale: 100, unit: 'per hundred' } } : {}),
      rows: [10, 11, 30 - i * 5].map((value, t) => ({ year: 2020 + t, value, ids: [id + '/' + t] })),
    })),
  };
}

describe('linked annual stories', () => {
  it('orders comparable changes and attaches sentences to the same evidence as their marks', () => {
    const d = sample();
    d.series[0]!.prior = { year: 2019, value: 60, ids: ['old'] };
    const story = createStory(d);
    expect(story.leader).toBe('visits');
    expect(story.sections[0]!.paragraphs.flat().map(p => p.text).join('')).toContain('50% lower');
    const ranking = story.sections.find(s => s.chart.kind === 'bars')!;
    expect(ranking.chart.marks[0]).toMatchObject({ value: 200, ids: ['visits/0', 'visits/2'] });
    for (const section of story.sections) for (const phrase of section.paragraphs.flat()) {
      for (const key of phrase.keys ?? []) expect(section.chart.marks.find(m => m.key === key)?.ids.length).toBeGreaterThan(0);
    }
    expect(validateStory(structuredClone(story), d)).toBe(true);
    expect(createStory({ ...d, order: 'lowest' }).leader).toBe('residents');
    expect(createStory({ ...d, mode: 'rates' }).sections[0]!.chart.marks[0]).toMatchObject({
      value: 50, ids: ['visits/0', 'residents/0', 'visits/2', 'residents/2'],
    });
  });
  it('refuses edited links, dates, labels and stale observations', () => {
    const data = sample();
    const actual = createStory(data);
    const skewed = structuredClone(actual);
    skewed.sections[0]!.chart.marks[0]!.ids = ['swapped'];
    expect(validateStory(skewed, data)).toBe(false);
    expect(validateStory({ ...actual, title: 'changed' }, data)).toBe(false);
    expect(validateStory({ ...actual, ref: 'different' }, data)).toBe(false);
    expect(validateStory({ ...actual, more: true }, data)).toBe(false);
    expect(validateStory({ ...actual, sections: [] }, data)).toBe(false);
    data.series[0]!.rows[1]!.value = 50;
    expect(validateStory(actual, data)).toBe(false);
    let reads = 0;
    Object.defineProperty(actual, 'title', { enumerable: true, get() { reads++; return 'wrong'; } });
    expect(validateStory(actual, sample())).toBe(false);
    expect(reads).toBe(0);
  });
  it('no winner for a tie, zero baseline, missing endpoint or missing denominator', () => {
    const d = sample();
    d.series[0]!.rows[2]!.value = 25;
    expect(createStory(d).leader).toBeNull();
    d.series[0]!.rows[0]!.value = 0;
    expect(createStory(d).leader).toBeNull();
    d.series[0]!.rows[0]!.value = 10;
    d.series[2]!.rows[2] = { year: 2022, value: null, ids: [] };
    expect(createStory(d).leader).toBeNull();
    const missing = createStory({ ...d, mode: 'rates' });
    expect(missing.leader).toBeNull();
    expect(missing.sections[0]!.chart.marks.every(m => m.value === null && !m.ids.length)).toBe(true);
  });
  it('supports an honest single observation and missing interior year', () => {
    const d = sample();
    d.series[1]!.rows[1] = { year: 2021, value: null, ids: [] };
    const gap = createStory(d);
    expect(gap.sections.find(s => s.id === 'members-total')!.chart.marks[1]!.value).toBeNull();
    d.to = d.from;
    for (const s of d.series) s.rows.length = 1;
    expect(createStory(d).sections.every(s => s.chart.kind === 'line' && s.chart.marks.length === 1)).toBe(true);
  });
  it.each([
    (d: StoryInput) => { d.series[0]!.rows[0]!.value = NaN; },
    (d: StoryInput) => { d.series[0]!.rows[0]!.ids = []; },
    (d: StoryInput) => { d.series[0]!.source.url = 'javascript:void(0)'; },
    (d: StoryInput) => { d.series[0]!.rows[0]!.ids = ['visits/1']; },
    (d: StoryInput) => { d.series[0]!.rows.reverse(); },
    (d: StoryInput) => { d.series[0]!.id = 'members'; },
    (d: StoryInput) => { d.series[0]!.title = ' MEMbers '; },
    (d: StoryInput) => { d.series[0]!.rate!.base = 'absent'; },
    (d: StoryInput) => { d.series[0]!.rows.pop(); },
  ])('rejects unsupported evidence %#', mutate => {
    const d = sample();
    mutate(d);
    expect(() => createStory(d)).toThrow();
  });
  it('keeps equal percentages tied even with binary rounding', () => {
    const d = sample();
    d.series[0]!.rows[0]!.value = 0.8;
    d.series[0]!.rows[2]!.value = 0.9;
    d.series[1]!.rows[0]!.value = 8;
    d.series[1]!.rows[2]!.value = 9;
    d.series[2]!.rows[2]!.value = 10;
    expect(createStory(d).leader).toBeNull();
  });
  it('the same ratios with different source counts cannot be substituted', () => {
    const d = sample();
    d.mode = 'rates';
    const story = createStory(d);
    for (const s of d.series) s.rows[1]!.value! *= 2;
    expect(validateStory(story, d)).toBe(false);
  });
  it('a caller can name a report, never supply an edited answer or read a resolver error', async () => {
    const d = sample();
    const tool = createStoryTool(() => d);
    expect(await tool.execute({ ref: d.ref })).toEqual({ status: 'ready', story: createStory(d) });
    for (const args of [{ ref: 'earlier-edition' }, { ref: d.ref, story: {} }, {}, null])
      expect(await tool.execute(args)).toEqual({ status: 'unknown' });
    expect(await createStoryTool(() => { throw Error('secret'); }).execute({ ref: d.ref })).toEqual({ status: 'unknown' });
  });
});

it('accepts a question only when the host resolves one, never accepts supplied facts', async () => {
  const ask = createStoryTool(() => undefined, question => question === 'example' ? sample() : undefined);
  expect(await ask.execute({ question: 'example' })).toEqual({ status: 'ready', story: createStory(sample()) });
  for (const args of [{ question: 'unsupported' }, { question: ' ' }, { question: 'example', ref: 'a' }])
    expect(await ask.execute(args)).toEqual({ status: 'unknown' });
});

it('keeps a positive rate rounded to zero by underflow unknown, but accepts a measured zero', () => {
  const d = sample();
  d.mode = 'rates';
  const visits = d.series[0]!;
  visits.rate!.scale = 1;
  visits.rows[2]!.value = Number.MIN_VALUE;
  const tiny = createStory(d);
  expect(tiny.sections.find(s => s.id === 'visits-rate')!.chart.marks[2]).toMatchObject({ value: null, ids: [] });
  expect(tiny.leader).toBeNull();
  visits.rows[2]!.value = 0;
  expect(createStory(d).leader).toBe('members');
});

it('rejects inherited replacement content without executing it on revalidation', () => {
  const d = sample();
  const story = createStory(d);
  let called = false;
  Object.setPrototypeOf(story.sections, { toJSON() { called = true; return []; } });
  expect(validateStory(story, d)).toBe(false);
  expect(called).toBe(false);
});

const body = (data: StoryInput) => createStory(data).sections.flatMap(s => s.paragraphs.flat().map(p => p.text)).join('');

it('distinguishes missing snapshots, small real values, millions and a single adjusted series', () => {
  const d = sample();
  d.to = d.from;
  for (const s of d.series) s.rows.length = 1;
  d.series[0]!.rows[0] = {year: 2020, value: null, ids: []};
  d.series[1]!.rows[0]!.value = 12e6;
  d.series[2]!.rows[0]!.value = 0.0001;
  expect(body(d)).toContain('No figure is available');
  expect(body(d)).toContain('12 million');
  expect(body(d)).toContain('1.00e-4');
  d.series.shift();
  d.mode = 'rates';
  expect(createStory(d).title).toContain('members on a common scale');
});

it('describes falls, ties and a steady result without calling a fall growth', () => {
  const d = sample();
  for (const [i,s] of d.series.entries()) s.rows[2]!.value = i + 2;
  expect(createStory(d).title).toContain('highest percentage change');
  d.order = 'lowest';
  expect(createStory(d).title).toContain('fell furthest');
  expect(body(d)).toContain(' lower than in 2020');
  d.series[1]!.rows[2]!.value = 2;
  expect(body(d)).toContain('share the lowest');
  for (const s of d.series) for (const row of s.rows) row.value = 10;
  d.series[0]!.prior = {year:2019,value:10,ids:['prior']};
  expect(body(d)).toContain('the final figure was unchanged');
  expect(body(d)).toContain('the total was unchanged');
  expect(body(d)).not.toContain('largest percentage swing');
  d.series[0]!.prior.value = 0;
  expect(body(d)).not.toContain('the final figure');
});

it('omits unsupported context if a rate conversion exceeds numeric bounds', () => {
  const d = sample();
  for (const s of d.series.slice(0, 2)) s.rate!.scale = Number.MAX_VALUE;
  expect(createStory(d).sections.some(s => s.chart.kind === 'paths')).toBe(false);
  expect(createStory({...d,mode:'rates'}).leader).toBeNull();
});
