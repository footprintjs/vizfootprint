/** The path of a map as steps, with the words for what is picked and not on it. */
import { networkOf, networkPicture, type Network } from 'vizfootprint/interaction';
import { describe, expect, it } from 'vitest';
import { asks, nameOf, shopMap, things } from './shopMap.fixture.js';
import { networkSteps } from './steps.js';

describe('the steps of a path', () => {
  it('goes from the first map to the open one, by the names a person knows', () => {
    const frame = { ...shopMap(['back', 'bakery']), nameOf };
    expect(networkSteps(frame)).toEqual({ notices: [], steps: [
      { name: 'All', gesture: { kind: 'open', path: [] } },
      { name: 'Back of house', gesture: { kind: 'open', path: ['back'] } },
      { name: 'Bakery', gesture: { kind: 'open', path: ['back', 'bakery'] } },
    ] });
    expect(networkSteps(shopMap([]), 'The shop').steps).toEqual([{ name: 'The shop', gesture: { kind: 'open', path: [] } }]);
  });

  it('writes a date and an empty name as the surface says them', () => {
    const day = new Date('2026-03-01');
    const rows = [{ id: 'a', area: day, dept: '' }, { id: 'b', area: day, dept: 'x' }];
    expect(networkSteps(shopMap([day], { rows, lines: [] })).steps[1]!.name).toBe('2026-03-01');
    expect(networkSteps({ ...shopMap([day], { rows, lines: [] }), nameOf: () => '' }).steps[1]!.name).toBe('a node with an empty name');
  });

  it('is one step for a network without boxes', () => {
    const network = networkOf([{ id: 'a' }], [], { key: 'id', source: 'from', target: 'to' }) as Network;
    expect(networkSteps({ network, columns: { key: 'id', source: 'from', target: 'to' }, picture: networkPicture(network, [undefined]) })).toEqual({ steps: [{ name: 'All', gesture: { kind: 'open', path: [] } }], notices: [] });
  });

  it('names what is picked and not here, each with the gesture that lets it go', () => {
    const gone = { ...shopMap([], { selected: [things('dept', 'cellar'), asks('ask3')] }), nameOf };
    expect(networkSteps(gone).notices).toEqual([
      { words: 'cellar is not in the table now.', gesture: { kind: 'open', path: [] } },
      { words: 'The edge from mixer to oven is still selected.', gesture: { kind: 'clear' } },
    ]);
  });
});
