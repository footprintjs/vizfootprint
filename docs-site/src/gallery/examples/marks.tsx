import { Dot, Layer, Plot, Rule, Stem } from 'vizfootprint/ui/compose';

const onTime = [
  { id: 'n', shop: 'North', share: 73 },
  { id: 's', shop: 'South', share: 91 },
  { id: 'e', shop: 'East', share: null }, // not counted yet
];

export default function Example() {
  return (
    <Plot id="onTime" title="Ready on time" keyField="id" data={onTime} width={360} height={230} domain={[0, 100]}>
      <Layer id="share" category="shop" value="share" unit="%">
        <Stem />
        <Dot />
      </Layer>
      <Rule value={80} label="Goal" />
    </Plot>
  );
}
