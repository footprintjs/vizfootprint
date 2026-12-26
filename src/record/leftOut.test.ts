import { describe, expect, it } from 'vitest';
import { RESERVED_PROBE_FIELDS } from '../session/namespaces.js';
import { Dashboard } from './dashboard.js';
import { leftOut } from './leftOut.js';
import { logOf, picked, ran, said, SHOPS, type HandStep } from './logs.coverage.helpers.js';

const whyOut = (step: HandStep): string | undefined => leftOut(logOf(step)[0]!, new Dashboard(SHOPS));

describe('a pick or a clear that no session counts', () => {
  it.each(['pie', 'map~pie'])('is one on a chart that the definition lacks: %s', (viewId) => {
    for (const value of ['Mon', null]) expect(whyOut(picked(viewId, 'day', value))).toBe(`The definition has no chart "${viewId}", so a session shows nothing of this step.`);
  });

  it.each([...RESERVED_PROBE_FIELDS])('is one on a name that a session keeps for itself: %s', (name) => {
    for (const viewId of ['bars', 'map~sales']) for (const value of ['Mon', null]) expect(whyOut(picked(viewId, name, value))).toBe(`A session keeps the name "${name}" for itself, so it does not count this step.`);
    // both are so here: the chart is asked about first, as the live fold does
    expect(whyOut(picked('pie', name, 'Mon'))).toBe('The definition has no chart "pie", so a session shows nothing of this step.');
  });
});

describe('any other step', () => {
  const clears = (['bars', 'pie'] as const).map((viewId) => ({ viewId, kind: 'point' as const, field: 'day' }));

  it.each([
    ['a pick', picked('bars', 'day', 'Mon')],
    ['a pick on a layer', picked('map~shops', 'city', 'Rome')],
    ['a clear', picked('bars', 'day', null)],
    ['a clear of every pick', picked('selections:clear', '*', null, { clears })],
    ['a test', ran('own', { lands: [] }, { field: 'pValue' })],
    ['a note', { viewId: 'annotation:kim', field: 's1', value: 'look' }],
    ['an axis of a chart that the definition lacks', { viewId: 'encoding:pie', field: 'x', value: 'day' }],
    ['words on such a chart', said('pie', null)],
  ] as const)('is not asked about here: %s', (_, step) => {
    expect(whyOut(step)).toBeUndefined();
  });
});
