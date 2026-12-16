// show
import { buildDashboard } from 'vizfootprint';
import {
  TimeTravelBar,
  VizBar,
  createSessionView,
  sessionSource,
  useTimeTravel,
  useViewInteractions,
} from 'vizfootprint-ui';
import 'vizfootprint-ui/styles.css';

const orders = [
  { id: 1, region: 'North', product: 'Tea', units: 12 },
  { id: 2, region: 'North', product: 'Coffee', units: 30 },
  { id: 3, region: 'South', product: 'Tea', units: 25 },
  { id: 4, region: 'South', product: 'Coffee', units: 16 },
  { id: 5, region: 'East', product: 'Tea', units: 15 },
];

// The data, and the two charts that will show it.
const session = buildDashboard({
  data: { orders: { rows: orders, key: 'id' } },
  defaultTable: 'orders',
  actors: {
    regions: { actor: 'user', label: 'Units by region' },
    products: { actor: 'user', label: 'Units by product' },
  },
}).createSession();

// What the screen draws from. A press made through it is a person's.
const view = createSessionView(sessionSource(session), {
  as: 'user',
});

interface UnitsProps {
  viewId: 'regions' | 'products';
  field: 'region' | 'product';
}

function Units({ viewId, field }: UnitsProps) {
  const chart = useViewInteractions(view, viewId);

  // You do the counting. `keep` says which rows the other chart left in.
  const totals = new Map<string, number>();
  for (const order of orders.filter(chart.keep)) {
    const name = order[field];
    totals.set(name, (totals.get(name) ?? 0) + order.units);
  }
  const bars = [...totals].map(([category, count]) => ({ category, count }));

  return (
    <section>
      <h3>Units by {field}</h3>
      <VizBar
        viewId={viewId}
        field={field}
        data={bars}
        selection={chart.selection}
        onEmit={chart.onEmit}
      />
    </section>
  );
}

const sideBySide = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: 16,
};

export default function Dashboard() {
  const time = useTimeTravel(view);
  return (
    // The library's styles reach everything inside this class.
    <div className="vzf">
      <div style={sideBySide}>
        <Units viewId="regions" field="region" />
        <Units viewId="products" field="product" />
      </div>
      <TimeTravelBar {...time} />
    </div>
  );
}
// end
