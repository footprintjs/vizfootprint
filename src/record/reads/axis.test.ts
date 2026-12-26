import { describe, expect, it } from 'vitest';
import type { DashboardDef, LinkDecl } from '../../def/index.js';
import { lastOf, said, uses, type HandStep } from '../logs.coverage.helpers.js';

const axes = (viewId: string, channels: readonly string[], initial: Readonly<Record<string, string>>) => ({ viewId, chartKind: 'bar', channels, initial });
/** Three charts of their own, one with a layer, and one that shows no axes. */
const charts = (...links: readonly LinkDecl[]): DashboardDef => ({
  data: { sales: { rows: [{ id: 'a', day: 'Mon', heat: 12, cups: 2 }], key: 'id' } },
  actors: Object.fromEntries(['bars', 'lines', 'dots', 'map', 'pie'].map((viewId) => [viewId, { actor: 'user', label: viewId }])),
  encodings: [
    axes('bars', ['x', 'y'], { x: 'day', y: 'cups' }),
    axes('lines', ['x', 'y', 'size'], { x: 'day', y: 'heat' }),
    axes('dots', ['x', 'y'], { y: 'id' }),
    { ...axes('map', ['x'], {}), layers: [{ layerId: 'sales', table: 'sales', chartKind: 'bar', channels: ['x'], initial: { x: 'day' } }] },
  ],
  links,
});
const follow = (source: string, target: string, more: Partial<LinkDecl> = {}): LinkDecl => ({ source, kind: 'encoding', target, response: 'follow', ...more });
const key = (source: string, target: string): string => `link:${source}:encoding→${target}`;
const linked = (link: LinkDecl, value: LinkDecl | null = link): HandStep => ({ viewId: key(link.source, link.target), field: 'response', value });
const axis = (viewId: string, channel: string, column: string): HandStep => ({ viewId: `encoding:${viewId}`, field: channel, value: column });
/** Words that say which columns they saw on the axes of a chart. */
const saw = (viewId: string, encodings: Readonly<Record<string, string>>): HandStep => said(viewId, { text: 'Cups by day', author: { kind: 'human', by: 'Kim' }, basis: { encodings } });
const brought = (own: string, other: string) => `It was written against "${own}" on "y", the chart's own column there. A link brings it "${other}" from another chart, and no step says whether the chart took that one.`;

describe('the axis that words were written against', () => {
  it('is the chart’s own', () => {
    expect(lastOf(charts(), saw('lines', { y: 'heat' }))).toEqual(uses('encoding:lines:y'));
    expect(lastOf(charts(follow('bars', 'dots')), saw('lines', { y: 'heat' }))).toEqual(uses('encoding:lines:y'));
    expect(lastOf(charts({ source: 'bars', kind: 'interval', target: 'lines', response: 'filter' }), saw('lines', { y: 'heat' }))).toEqual(uses('encoding:lines:y'));
  });

  it('is the one that a link brings from another chart: the words stand on that link and on the axis there', () => {
    expect(lastOf(charts(follow('bars', 'lines')), saw('lines', { y: 'cups' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:y'));
    expect(lastOf(charts(follow('bars', 'lines')), axis('bars', 'y', 'id'), saw('lines', { y: 'id' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:y'));
    expect(lastOf(charts(), linked(follow('bars', 'lines')), saw('lines', { y: 'cups' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:y'));
    // …also where the two have the same column
    expect(lastOf(charts(follow('bars', 'lines')), saw('lines', { x: 'day' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:x'));
  });

  it('goes from channel to channel as the link says', () => {
    const across = follow('bars', 'lines', { channels: [{ from: 'y', to: 'size' }] });
    expect(lastOf(charts(across), saw('lines', { size: 'cups', y: 'heat' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:y', 'encoding:lines:y'));
  });

  it('may be the chart’s own all the same, because its rules may turn the other one down: a sentence says so', () => {
    expect(lastOf(charts(follow('bars', 'lines')), saw('lines', { y: 'heat' }))).toEqual({ keys: ['encoding:lines:y'], says: [brought('heat', 'cups')], marks: ['silent'] });
  });

  it('is neither of them', () => {
    expect(lastOf(charts(follow('bars', 'lines')), saw('lines', { y: 'id' }))).toEqual({ keys: [], says: ['It was written against "id" on "y", and that is not the column there at this step.'], marks: ['silent'] });
  });

  it('is the chart’s own where the link is off, taken back, or brings nothing', () => {
    const off = follow('bars', 'lines', { response: 'none' });
    expect(lastOf(charts(off), saw('lines', { y: 'heat' }))).toEqual(uses('encoding:lines:y'));
    expect(lastOf(charts(follow('bars', 'lines')), linked(off), saw('lines', { y: 'heat' }))).toEqual(uses('encoding:lines:y'));
    expect(lastOf(charts(), linked(follow('bars', 'lines')), linked(follow('bars', 'lines'), null), saw('lines', { y: 'heat' }))).toEqual(uses('encoding:lines:y'));
    expect(lastOf(charts(follow('dots', 'lines')), saw('lines', { x: 'day' }))).toEqual(uses('encoding:lines:x')); // `dots` has nothing on `x`
    expect(lastOf(charts(follow('pie', 'lines')), saw('lines', { y: 'heat' }))).toEqual(uses('encoding:lines:y')); // `pie` has no axes at all
  });

  it('comes from the last of several links: the declared ones in their order, then those that steps made', () => {
    const declared = charts(follow('bars', 'lines'), follow('dots', 'lines'));
    expect(lastOf(declared, saw('lines', { y: 'id' }))).toEqual(uses(key('dots', 'lines'), 'encoding:dots:y'));
    expect(lastOf(declared, linked(follow('bars', 'lines')), saw('lines', { y: 'id' }))).toEqual(uses(key('dots', 'lines'), 'encoding:dots:y')); // an edited one keeps its place
    const byStep = charts(follow('dots', 'lines'));
    expect(lastOf(byStep, linked(follow('bars', 'lines')), saw('lines', { y: 'cups' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:y'));
    // one that was taken back and made again comes last
    const steps = [linked(follow('bars', 'lines')), linked(follow('dots', 'lines')), linked(follow('bars', 'lines'), null), linked(follow('bars', 'lines'))];
    expect(lastOf(charts(), ...steps, saw('lines', { y: 'cups' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:y'));
  });

  it('is never one that the other chart follows itself', () => {
    expect(lastOf(charts(follow('dots', 'bars'), follow('bars', 'lines')), saw('lines', { y: 'cups' }))).toEqual(uses(key('bars', 'lines'), 'encoding:bars:y'));
  });

  it('is always a layer’s own, because a layer follows no chart', () => {
    expect(lastOf(charts(follow('bars', 'map')), saw('map~sales', { x: 'day' }))).toEqual(uses('encoding:map~sales:x'));
  });
});
