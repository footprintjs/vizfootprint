import { LayerWarnings } from '../frameWarnings/markWarnings.js';

/** A grouped chart that cannot be drawn: its sentence in its place, and the same sentence in the warning collection above it. */
export function GroupRefusal({ sentence }: { readonly sentence: string }): JSX.Element {
  return (
    <>
      <LayerWarnings texts={[sentence]} />
      <p className="vzf-chart-refusal">{sentence}</p>
    </>
  );
}
