import { useState } from 'react';
import { IconArray } from 'vizfootprint/ui/infographic';

export default function Example() {
  const [seat, pick] = useState<string | number | null>(null);
  return (
    <IconArray
      id="seats" label="Seats taken" field="taken" unit="seats"
      recordKey="today" icon="person"
      value={7} total={10}
      selectedKey={seat} onSelect={pick}
    />
  );
}
