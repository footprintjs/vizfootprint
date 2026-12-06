// @vitest-environment jsdom
/**
 * THE LAYOUT A CHART IS DRAWN INSIDE (`viewRoom.tsx`), as the room check asks it. The plain view and the
 * frame provide it; `plotRoom.test.tsx` checks the sizes they name end to end.
 *
 * | case                          | before (the chart's own box named) | after                                                         |
 * |-------------------------------|------------------------------------|---------------------------------------------------------------|
 * | a chart used directly         | its own size                       | no layout: its own size, unchanged                            |
 * | inside one layout             | the inner box                      | the layout's size, and its `chartAt`                          |
 * | a layout inside another       | the inner box                      | the outermost size; `chartAt` asks the outer layout, then the inner |
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { useViewRoom, ViewRoomLayer, type ViewRoom } from './viewRoom.js';

function read(tree: (probe: JSX.Element) => JSX.Element): ViewRoom | undefined {
  let seen: ViewRoom | undefined;
  function Probe(): null {
    seen = useViewRoom();
    return null;
  }
  render(tree(<Probe />));
  return seen;
}

describe('useViewRoom', () => {
  it('is nothing for a chart used directly', () => {
    expect(read((probe) => probe)).toBeUndefined();
  });

  it('is the layout\'s size and chart size inside one layout', () => {
    const room = read((probe) => <ViewRoomLayer size={{ width: 300, height: 200 }} chartAt={(v) => ({ width: v.width, height: v.height - 20 })}>{probe}</ViewRoomLayer>);
    expect(room!.size).toEqual({ width: 300, height: 200 });
    expect(room!.chartAt({ width: 300, height: 120 }, 0)).toEqual({ width: 300, height: 100 });
  });

  it('hands the chart\'s entries to the layout', () => {
    const room = read((probe) => <ViewRoomLayer size={{ width: 300, height: 200 }} chartAt={(v, entries) => ({ width: v.width, height: v.height - 10 * entries })}>{probe}</ViewRoomLayer>);
    expect(room!.chartAt({ width: 300, height: 120 }, 2)).toEqual({ width: 300, height: 100 });
  });

  it('names the outermost size inside two, and asks the outer layout before the inner one', () => {
    const room = read((probe) => (
      <ViewRoomLayer size={{ width: 300, height: 200 }} chartAt={(v) => ({ width: v.width, height: v.height - 20 })}>
        <ViewRoomLayer size={{ width: 300, height: 180 }} chartAt={(v) => ({ width: v.width + 10, height: v.height + 8 })}>{probe}</ViewRoomLayer>
      </ViewRoomLayer>
    ));
    expect(room!.size).toEqual({ width: 300, height: 200 });
    expect(room!.chartAt({ width: 300, height: 120 }, 0)).toEqual({ width: 310, height: 108 });
  });
});
