// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createRecordLinks } from './index.js';

afterEach(() => document.body.replaceChildren());

function example() {
  const onChange = vi.fn();
  const links = createRecordLinks({ onChange });
  const mark = (id: number) => {
    const button = document.body.appendChild(document.createElement('button'));
    links.bind('chart', id)!(button);
    return button;
  };
  const a = mark(1), b = mark(2);
  const bin = document.body.appendChild(document.createElement('button'));
  links.bindGroup('bins', 4, { target: 'chart', count: 2, members: [1, 2] })!(bin);
  const event = (target: Element, name: string) => target.dispatchEvent(new Event('pointer' + name));
  const drawn = () => [a, b, bin].map(el => el.dataset.vzfPreview ?? '-').join(' ');
  return { links, a, b, bin, onChange, event, drawn };
}

it('reveals the focused mark after the pointer leaves and after a guide finishes', () => {
  const { links, a, b, bin, event, drawn } = example();
  a.focus();
  event(b, 'enter');
  expect(drawn()).toBe('- viewer -');
  event(b, 'leave');
  expect(drawn()).toBe('viewer - -');
  expect(links.point('bins', 4)).toBe(true);
  expect(drawn()).toBe('guide guide guide');
  links.endPoint();
  expect(drawn()).toBe('viewer - -');
  event(bin, 'enter');
  links.endPoint();
  expect(drawn()).toBe('viewer viewer viewer');
  a.blur();
  expect(drawn()).toBe('viewer viewer viewer');
  event(bin, 'leave');
  expect(drawn()).toBe('- - -');
  links.dispose();
});

it('retains an independent guide while the user leaves, then forgets retired bindings', () => {
  const { links, a, b, event, drawn } = example();
  event(a, 'enter');
  links.point('chart', 2);
  event(a, 'leave');
  expect(drawn()).toBe('- guide -');
  links.endPoint();
  expect(drawn()).toBe('- - -');
  event(a, 'enter');
  b.focus();
  expect(drawn()).toBe('viewer - -');
  links.point('bins', 4);
  window.dispatchEvent(new Event('resize'));
  links.endPoint();
  event(a, 'leave');
  expect(drawn()).toBe('- - -');
  links.dispose();
});

it('does not leave stale evidence when a grouped target disappears under the guide', () => {
  const { links, a, bin, drawn } = example();
  bin.focus();
  links.point('chart', 2);
  a.remove();
  links.endPoint();
  expect(drawn()).toBe('- - -');
  links.dispose();
});

it('forgets a hidden group if a member binding is replaced during a guide', () => {
  const { links, bin, event, drawn } = example();
  const replacement = document.body.appendChild(document.createElement('button'));
  const add = links.bind('chart', 1)!;
  bin.focus();
  event(bin, 'enter');
  links.point('chart', 2);
  add(replacement);
  add(null);
  expect(drawn()).toBe('- guide -');
  links.endPoint();
  expect(drawn()).toBe('- - -');
  links.dispose();
});
