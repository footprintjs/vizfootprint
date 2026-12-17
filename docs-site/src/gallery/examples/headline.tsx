import { orders, type ExampleProps } from '../cafe.ts';
import { useViewInteractions } from 'vizfootprint/ui';
import { Headline } from 'vizfootprint/ui/infographic';

export default function Example({ view }: ExampleProps) {
  const { keep } = useViewInteractions(view, 'waits');
  const long = orders.filter(keep).filter((order) => order.wait > 10);
  return (
    <Headline
      id="long" label="Orders that took over 10 minutes" field="orders" unit="orders"
      recordKey="march" value={long.length}
      comparison={{ label: 'all orders', value: orders.length, unit: 'orders' }}
    />
  );
}
