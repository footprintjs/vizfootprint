import { useState } from 'react';
import { VizMap } from 'vizfootprint-ui';
import { town } from '../cafe.ts';

export default function Example() {
  const [reported, change] = useState(false);
  // South sold nothing. East has not sent its numbers. The map keeps those two apart.
  const data = [{ region: 'North', value: 35 }, { region: 'South', value: 0 }, ...(reported ? [{ region: 'East', value: 26 }] : [])];
  return (
    <>
      <VizMap
        viewId="gaps" geo={town} coordinates="planar" regionField="shop"
        valueKind="metric" valueLabel="cups" ariaLabel="Cups sold, by part of town" data={data}
      />
      <label>
        <input type="checkbox" checked={reported} onChange={(event) => change(event.target.checked)} /> East has sent its numbers
      </label>
      <p className="gaps" role="status">North 35 · South 0 · East {reported ? '26' : 'not reported'}</p>
    </>
  );
}
