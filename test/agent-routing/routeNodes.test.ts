import { describe, it, expect } from 'vitest';
import { routeNodes } from '../../src/links/route.js';
import { views, does } from './views.fixture.js';

describe('routeNodes', () => {
  it('one node per VIEW with a sentence and a voice; an encoding-only view and a silent view are not nodes', () => {
    const nodes = routeNodes(views, does);
    expect(nodes.map((n) => n.id)).toEqual(['map', 'weeks', 'diseases']);
    expect(nodes[0]).toEqual({ id: 'map', viewId: 'map', kinds: ['point', 'match'], does: does.map });
  });
});
