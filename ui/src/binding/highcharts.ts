import { attachHighcharts, type HighchartsBars, type MarkFrame } from '../contract/locate.js';
import { counted, visibleFrame } from './svgFrame.js';
import type { BoundDescription, ChartContextAdapter } from './types.js';

/**
 * Bind after the first settled Highcharts draw. Supply the same metadata
 * the host rendered, including any filter clauses. Selecting a point changes
 * its live outline independently of those clauses. Call chart.redraw() when
 * the description changes. Individual line and scatter markers need 'points'.
 */
export function highchartsAdapter(
  chart: HighchartsBars,
  addEvent: Parameters<typeof attachHighcharts>[2],
  describe: () => BoundDescription,
  options?: Parameters<typeof attachHighcharts>[3],
): ChartContextAdapter {
  return sink => {
    let read!: () => MarkFrame | undefined;
    let revision = 0;
    function publish() {
      const drawing = ++revision;
      try {
        const frame = visibleFrame(read());
        if (drawing !== revision) return;
        if (!frame) return sink.invalidate();
        const description = counted(describe(), frame.marks.length, frame.omitted);
        // A host callback could have redrawn or destroyed this chart.
        if (drawing === revision) sink.commit(description, () => {
          if (drawing !== revision) return;
          const live = visibleFrame(read());
          if (drawing === revision) return live;
        });
      } catch (error) {
        if (drawing === revision) sink.invalidate();
        throw error;
      }
    }
    const stop = attachHighcharts({
      attach(reader) {
        read = reader;
        return () => {
          revision++;
          sink.dispose();
        };
      },
      changed: publish,
    }, chart, addEvent, options);
    try {
      publish();
      return stop;
    } catch (error) {
      stop();
      throw error;
    }
  };
}
