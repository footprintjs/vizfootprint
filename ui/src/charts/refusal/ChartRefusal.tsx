import { LayerWarnings } from '../frameWarnings/markWarnings.js';

/**
 * A chart that cannot be drawn: its sentence in its place, and the same sentence in the warning collection
 * above it. `forSize`: the chart is refused for its size alone (`plotRoom.ts`), so the sentence goes once
 * the view is given the size it names, and the view's layout leaves it out when it finds that size.
 */
export function ChartRefusal({ sentence, forSize }: { readonly sentence: string; readonly forSize?: boolean }): JSX.Element {
  return (
    <>
      <LayerWarnings texts={[sentence]} forSize={forSize} />
      <p className="vzf-chart-refusal">{sentence}</p>
    </>
  );
}
