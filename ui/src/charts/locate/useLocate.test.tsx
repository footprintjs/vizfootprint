// @vitest-environment jsdom
import { describe, expect, it, afterEach, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { locatePort, type LocatePort, type Locator } from '../../contract/locate.js';
import { locateInPlot, useLocator, usePlotLocator } from './useLocate.js';
import type { PlotGeometry } from './answer.js';

afterEach(cleanup);

const ASK = { kind: 'value', channel: 'x', value: 1 } as const;

function Probe({ port, answer }: { port?: LocatePort; answer: Locator }): null {
  useLocator(port, answer);
  return null;
}

describe('useLocator', () => {
  it('with no port attaches nothing and never calls its locator', () => {
    const answer = vi.fn<Locator>();
    render(<Probe answer={answer} />);
    expect(answer).not.toHaveBeenCalled();
  });

  it('the newest render answers; unmounting detaches; a new port moves the answerer', () => {
    const port = locatePort();
    const view = render(<Probe port={port} answer={() => ({ found: true, kind: 'position', point: { x: 1, y: 1 } })} />);
    view.rerender(<Probe port={port} answer={() => ({ found: true, kind: 'position', point: { x: 2, y: 2 } })} />);
    expect(port.locate(ASK)).toEqual({ found: true, kind: 'position', point: { x: 2, y: 2 } });
    const next = locatePort();
    view.rerender(<Probe port={next} answer={() => ({ found: true, kind: 'position', point: { x: 3, y: 3 } })} />);
    expect(port.locate(ASK)).toMatchObject({ reason: 'not-mounted' });
    expect(next.locate(ASK).found).toBe(true);
    view.unmount();
    expect(next.locate(ASK)).toMatchObject({ reason: 'not-mounted' });
  });
});

describe('locateInPlot', () => {
  const geometry = vi.fn((): PlotGeometry => ({ plot: { left: 0, right: 10, top: 0, bottom: 10 } }));
  const laid = (width: number) => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width, height: 10 }), getAttribute: () => null });

  it('no element is no plot, an element of no size is not laid out, and neither reads the scales', () => {
    expect(locateInPlot(null, geometry, ASK)).toMatchObject({ reason: 'no-plot' });
    expect(locateInPlot(laid(0), geometry, ASK)).toMatchObject({ reason: 'not-laid-out' });
    expect(geometry).not.toHaveBeenCalled();
    expect(locateInPlot(laid(10), geometry, ASK)).toMatchObject({ reason: 'no-scale' });
    expect(geometry).toHaveBeenCalledTimes(1);
  });

  it('the plot hook reads the geometry only when asked', () => {
    const read = vi.fn((): PlotGeometry => ({ plot: { left: 0, right: 10, top: 0, bottom: 10 } }));
    const port = locatePort();
    function Chart(): null {
      usePlotLocator(port, { current: laid(10) }, read);
      return null;
    }
    const view = render(<Chart />);
    view.rerender(<Chart />);
    expect(read).not.toHaveBeenCalled();
    port.locate(ASK);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
