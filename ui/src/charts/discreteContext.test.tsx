// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { selectionForView } from '../contract/selection.js';
import { hoverPort } from './hover/index.js';
import { VizMap, type GeoFeature } from './VizMap.js';
import { VizNetwork } from './VizNetwork.js';
import { VizTable } from './VizTable.js';

afterEach(cleanup);

function dashboard() {
  const context = createDashboardContext();
  return {
    wrap: (child: ReactNode) => <DashboardContextProvider context={context}>{child}</DashboardContextProvider>,
    chart: () => context.read().charts[0]!,
  };
}

describe('chart descriptions without quantitative axes', () => {
  it('counts real map paths, preserves neutral regions, and withdraws the legend range with no measured values', () => {
    const { wrap, chart } = dashboard();
    const region = (name: string, x: number): GeoFeature => ({
      type: 'Feature', properties: { name },
      geometry: { type: 'Polygon', coordinates: [[[x, 1], [x + 1, 1], [x + 1, 2], [x, 1]]] },
    });
    const geo = { type: 'FeatureCollection', features: [region('East', 3), region('West', 1), region('Lost', NaN)] } as const;
    const data = [{ region: 'East', value: 5 }, { region: 'West', value: NaN }];
    const { container, rerender } = render(wrap(
      <VizMap geo={geo} data={data} regionField="area" valueLabel="days" selected="East" onEmit={vi.fn()} />,
    ));
    expect(container.querySelectorAll('path')).toHaveLength(2);
    expect(chart()).toMatchObject({
      viewId: 'map', kind: 'map', title: 'days by area', marks: 2, omitted: 2, actions: ['select'],
      channels: { region: { field: 'area' }, color: { label: 'days', domain: [0, 5], scale: 'quantized' } },
      details: { missingGeometry: 1, coordinates: 'lonlat' },
    });
    expect(chart().outline).toEqual({ values: ['East'], exclude: false });
    rerender(wrap(<VizMap geo={geo} data={[]} regionField="district" ariaLabel="Map" coordinates="planar" />));
    expect(chart()).toMatchObject({
      title: 'Map', marks: 2, omitted: 1, actions: [],
      channels: { region: { field: 'district' } }, details: { coordinates: 'planar' },
    });
    expect(chart().channels.color?.domain).toBeUndefined();
    expect(chart().outline).toEqual({ values: [], exclude: false });
  });

  it('separates network hover, emitted selection and walk, and forgets hover as the node disappears', () => {
    const { wrap, chart } = dashboard();
    const nodes = [{ id: 'a', x: 0, y: 5 }, { id: 'b', x: 2, y: 3 }, { id: 'c', x: NaN, y: 0 }];
    const link = { source: 'a', target: 'b', sx: 0, sy: 5, tx: 2, ty: 3 };
    const edges = [link, { ...link, sy: NaN }];
    const onEmit = vi.fn(), walk = { field: 'from', emit: vi.fn() };
    const edgeSelection = selectionForView([{ viewId: 'trees', kind: 'point', field: 'from', value: 'a' }], 'edges');
    const { container, rerender } = render(wrap(
      <VizNetwork nodes={nodes} edges={edges} keyField="vertex" walk={walk} onEmit={onEmit} edgeSelection={edgeSelection} />,
    ));
    expect(chart()).toMatchObject({
      kind: 'network', marks: 3, omitted: 2, hovered: 0, actions: ['hover', 'select', 'walk'],
      channels: { node: { field: 'vertex' }, walk: { field: 'from' } },
      details: { nodes: 2, edges: 1, edgeClauses: 1 },
    });
    fireEvent.mouseOver(container.querySelector('[data-node="a"]')!);
    expect(chart()).toMatchObject({ hovered: 1, selections: [] });
    expect(onEmit).not.toHaveBeenCalled();
    expect(walk.emit).not.toHaveBeenCalled();
    rerender(wrap(<VizNetwork nodes={nodes.slice(1)} edges={[]} keyField="vertex" />));
    expect(chart()).toMatchObject({ marks: 1, hovered: 0, actions: ['hover'] });
    expect(chart().channels.walk).toBeUndefined();
    rerender(wrap(<VizNetwork nodes={[]} edges={[]} keyField="vertex" />));
    expect(chart()).toMatchObject({ marks: 0, omitted: 0, actions: [] });
  });

  it('publishes the actual row order and match count while keeping the cells out of context', () => {
    const { wrap, chart } = dashboard();
    const data = [{ id: 'a', group: 'west', cost: 8, extra: 'private value' }, { id: 'b', group: 'east', cost: 2 }];
    const columns = ['group', 'cost'];
    const selection = selectionForView([{ viewId: 'places', kind: 'point', field: 'group', value: 'east' }], 'table');
    const { getByRole, container, rerender } = render(wrap(
      <VizTable data={data} columns={columns} labels={{ cost: 'Price' }} selection={selection}
        onEmit={vi.fn()} hover={hoverPort(['a'], vi.fn())} />,
    ));
    expect(chart()).toMatchObject({
      kind: 'table', marks: 2, hovered: 1, actions: ['sort', 'select', 'hover'],
      channels: { id: { field: 'id' }, column1: { field: 'group' }, column2: { field: 'cost', label: 'Price' } },
      details: { columns: 2, matchingRows: 1, sortKeys: 0 },
    });
    expect(JSON.stringify(chart())).not.toContain('private value');
    fireEvent.click(getByRole('columnheader', { name: 'sort by Price' }));
    expect(container.querySelector('tbody tr')!.textContent).toBe('east2');
    expect(chart().details).toMatchObject({ sortKeys: 1, sortField: 'cost', direction: 'asc' });
    rerender(wrap(<VizTable data={data} columns={columns} sort={[
      { field: 'group', dir: 'desc' }, { field: 'cost', dir: 'asc' },
    ]} />));
    expect(chart()).toMatchObject({
      actions: [], hovered: 0,
      details: { sortKeys: 2, sortField: 'group', direction: 'desc', order: container.querySelector('.vzf-table-order')!.textContent },
    });
    rerender(wrap(<VizTable data={data} columns={columns} sort={{ field: 'missing', dir: 'asc' }} />));
    expect(chart().details).toMatchObject({ matchingRows: 2, sortKeys: 0, sortNotice: getByRole('status').textContent });
    expect(chart().details?.sortField).toBeUndefined();
    rerender(wrap(<VizTable data={[]} columns={columns} />));
    expect(chart()).toMatchObject({ marks: 0, actions: [] });
  });

  it('keeps the full column count and bounds the table description even for a wide table', () => {
    const { wrap, chart } = dashboard();
    const columns = Array.from({ length: 30 }, (_, i) => `field${i}`);
    render(wrap(<VizTable data={[{ id: 'a' }]} columns={columns} />));
    expect(chart()).toMatchObject({ partial: true, details: { columns: 30 } });
    expect(chart().channels.column12).toMatchObject({ field: 'field11' });
    expect(chart().channels.column13).toBeUndefined();
  });
});
