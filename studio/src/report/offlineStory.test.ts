// @vitest-environment jsdom
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { renderOfflineStory, type OfflineFinding } from './index.js';

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const figure = { title: 'Arrivals', subject: 'Terminal C', statistic: 'Average', scope: 'All arrivals', window: 'May', unit: 'minutes', image };
const two = { ...figure, title: 'Departures', scope: 'All departures', alt: 'Departures averaged six minutes.' };
const findings: OfflineFinding[] = [
  { title: 'Arrivals took longer', text: 'The average wait rose.', charts: [figure] },
  { title: 'Compare both lines', text: 'The gap narrowed.', focus: 'May', linked: 'Two lines', charts: [figure, two] },
];
const title = 'Trip report';
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

it('writes a complete article that also works without script, with one copy of each figure', () => {
  const doc = parse(renderOfflineStory({ title, findings }));
  expect(doc.title).toBe(title);
  expect(doc.documentElement.dataset.theme).toBe('light');
  expect(doc.querySelectorAll('article:not([hidden])')).toHaveLength(2);
  expect(doc.querySelectorAll('figure')).toHaveLength(3);
  expect(doc.querySelectorAll('img')[2]!.alt).toBe(two.alt);
  expect(doc.querySelector('img')!.alt).toContain(figure.unit);
  for (const key of ['subject', 'scope', 'statistic', 'window', 'unit'] as const)
    expect(doc.body.textContent).toContain(figure[key]);
  expect(doc.querySelector('#formats')!.hasAttribute('hidden')).toBe(true);
  expect(doc.querySelector('link,[href],script[src],form,iframe,object')).toBeNull();
  const policy = doc.querySelector('meta[http-equiv]')!.getAttribute('content')!;
  const digest = createHash('sha256').update(doc.scripts[0]!.textContent!).digest('base64');
  expect(policy).toContain("default-src 'none'");
  expect(policy).toContain("script-src 'sha256-" + digest + "'");
});

it('uses the same images in both modes, with bounded slide navigation and a local theme', () => {
  const doc = parse(renderOfflineStory({ title, findings, theme: 'dark', brand: 'Travel', colors: { brand: '#fafafa' } }));
  expect(doc.title).toBe('Travel · Trip report');
  expect(doc.documentElement.dataset.theme).toBe('dark');
  expect(doc.querySelector('style')!.textContent).toContain('#fafafa');
  // Execute only the constant, hash-checked navigation code in a detached document.
  const script = doc.scripts[0]!.textContent!;
  runInNewContext(script, { document: doc });
  const click = (id: string) => doc.getElementById(id)!.click();
  const key = (key: string, ctrlKey = false) => doc.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey }));
  const visible = () => [...doc.querySelectorAll('article:not([hidden]) h2')].map(e => e.textContent);
  const [a, b] = findings.map(f => f.title);
  const original = doc.querySelector('img');
  key('ArrowRight');
  expect(visible()).toEqual([a, b]);
  click('slides');
  key('ArrowRight', true);
  expect(visible()).toEqual([a]);
  click('next');
  key('ArrowRight');
  expect(visible()).toEqual([b]);
  key('Home');
  expect(visible()).toEqual([a]);
  key('End');
  click('previous');
  expect(visible()).toEqual([a]);
  key('ArrowRight');
  expect(visible()).toEqual([b]);
  key('ArrowLeft');
  click('blog');
  expect(visible()).toEqual([a, b]);
  expect(doc.querySelector('img')).toBe(original);
});

it('keeps all host labels as text and refuses external assets and non-colour overrides', () => {
  const raw = '</title><script>unwanted()</script><img src="bad" onerror="bad()">&\'';
  const entry = { title: raw, text: raw, focus: raw, linked: raw, charts: [
    { title: raw, subject: raw, statistic: raw, scope: raw, window: raw, unit: raw, alt: raw, image },
  ] };
  const doc = parse(renderOfflineStory({title: raw, brand: raw, findings: [entry]}));
  expect(doc.querySelector('h2')!.textContent).toBe(raw);
  expect(doc.scripts).toHaveLength(1);
  expect(doc.images).toHaveLength(1);
  expect(doc.images[0]!.alt).toBe(raw);
  expect(doc.querySelector('[onerror]')).toBeNull();
  expect(doc.scripts[0]!.textContent).not.toContain('unwanted');
  for (const src of ['', 'https://example.invalid/plot', 'data:image/svg+xml;base64,AAAA', image + '" onerror="bad()', 'data:image/png;base64,ABCD']) {
    expect(() => renderOfflineStory({ title, findings: [{...entry, charts:[{...figure,image:src}]}] })).toThrow();
  }
  expect(() => renderOfflineStory({title, findings, colors: { ink: '</style>' }})).toThrow();
});

it('refuses empty and oversized reports instead of dropping findings', () => {
  expect(() => renderOfflineStory({title, findings: []})).toThrow();
  expect(() => renderOfflineStory({title, findings: [{...findings[0]!, charts: []}]})).toThrow();
  expect(() => renderOfflineStory({title, findings: [{...findings[0]!, charts: [figure, figure, figure]}]})).toThrow();
  expect(() => renderOfflineStory({title, findings: [{...findings[0]!, text:'a'.repeat(65537)}]})).toThrow();
  expect(() => renderOfflineStory({title, findings: Array(257).fill(findings[0])})).toThrow();
  const large = image.slice(0, 58) + 'A'.repeat(6500000);
  expect(() => renderOfflineStory({title, findings: Array(5).fill({ ...findings[0], charts: [{...figure, image:large}] })})).toThrow(/large/);
});
