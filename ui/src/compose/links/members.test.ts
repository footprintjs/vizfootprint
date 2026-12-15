// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { createRecordLinks, type RecordGroup } from './index.js';

const el = () => document.body.appendChild(document.createElement('button'));
const marked = () => [...document.querySelectorAll('[data-vzf-preview]')];
afterEach(() => document.body.replaceChildren());

it('requires a distinct destination and one valid key for each counted row', () => {
  const links = createRecordLinks();
  const group: RecordGroup = { target: 'rows', members: ['a', 'b'], count: 2 };
  expect(links.bindGroup('', 0, group)).toBeUndefined();
  expect(links.bindGroup('bins', NaN, group)).toBeUndefined();
  for (const invalid of [
    { target: 'bins' }, { target: ' ' }, { count: 0, members: [] }, { count: 3 }, { count: 1 },
    { members: undefined }, { members: ['a', null] }, { members: ['a', undefined] },
    { members: [NaN, 'b'] }, { members: ['a', ' '] }, { members: ['a', 'a'] },
  ]) expect(links.bindGroup('bins', 0, { ...group, ...invalid })).toBeUndefined();
});

it('previews the entire declared destination only, even when keys coincide in other views', () => {
  const links = createRecordLinks(), other = createRecordLinks();
  const members = [0, '0'];
  const bin = el(), first = el(), second = el(), extra = el();
  const group = links.bindGroup('bins', 0, { target: 'rows', members, count: 2 })!;
  group(bin);
  members[1] = 'changed later';
  links.bind('rows', 0)!(first);
  other.bind('rows', '0')!(el());
  links.bind('other', 0)!(extra);
  const show = () => links.point('bins', 0);
  expect(show()).toBe(false);
  expect(marked()).toEqual([]);
  const match = links.bind('rows', '0')!;
  match(second);
  expect(show()).toBe(true);
  expect(marked()).toEqual([bin, first, second]);
  expect(links.point('rows', 0)).toBe(true);
  expect(marked()).toEqual([first, extra]);
  bin.focus();
  expect(marked()).toEqual([bin, first, second]);
  const twin = links.bind('rows', '0')!;
  twin(el());
  expect(marked()).toEqual([]);
  expect(show()).toBe(false);
  twin(null);
  expect(show()).toBe(true);
  match(null);
  expect(marked()).toEqual([]);
  match(second);
  expect(show()).toBe(true);
  const duplicate = links.bindGroup('bins', 0, { target: 'rows', members: [0], count: 1 })!;
  duplicate(el());
  expect(marked()).toEqual([]);
  expect(show()).toBe(false);
  duplicate(null);
  expect(show()).toBe(true);
  group(null);
  expect(marked()).toEqual([]);
  group(bin);
  expect(show()).toBe(true);
  links.dispose();
  other.dispose();
  expect(marked()).toEqual([]);
  group(bin);
  expect(show()).toBe(false);
});

it('refuses nested groups, detached marks and two keys mounted on one node', () => {
  const links = createRecordLinks();
  const show = () => links.point('bins', 'x');
  links.bindGroup('bins', 'x', { target: 'rows', members: [1, 2], count: 2 })!(el());
  const a = el();
  links.bind('rows', 1)!(a);
  const nested = links.bindGroup('rows', 2, { target: 'more', members: [1], count: 1 })!;
  nested(el());
  expect(show()).toBe(false);
  nested(null);
  const b = links.bind('rows', 2)!;
  b(a);
  expect(show()).toBe(false);
  b(el());
  expect(show()).toBe(true);
  a.remove();
  expect(show()).toBe(false);
  expect(marked()).toEqual([]);
  links.dispose();
});

it('retains ordinary cross-view duplicate refusal even when the source is unique', () => {
  const links = createRecordLinks();
  links.bind('rows', 'a')!(el());
  links.bind('map', 'a')!(el());
  links.bind('map', 'a')!(el());
  expect(links.point('rows', 'a')).toBe(false);
  expect(marked()).toEqual([]);
  links.dispose();
});
