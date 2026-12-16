import { useState } from 'react';
import { VizCandlestick, type Candle } from 'vizfootprint-ui/candlestick';

const beans: readonly Candle[] = [
  { period: 'Mon', open: 24, high: 33, low: 23, close: 30 },
  { period: 'Tue', open: 30, high: 32, low: 25, close: 26 },
  { period: 'Wed', open: 26, high: 28, low: 22, close: 26 },
  { period: 'Thu', open: 26, high: 35, low: 26, close: 34 },
];

export default function Example() {
  const [day, pick] = useState<string | null>(null);
  return (
    <VizCandlestick
      viewId="beans" title="Price of beans" unit="USD"
      width={360} height={230}
      data={beans} selected={day} onSelect={pick}
    />
  );
}
