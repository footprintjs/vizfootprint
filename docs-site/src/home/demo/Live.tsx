/** Loads the charts when the reader gets near them, so the film at the top of the page starts at once. */
import { Suspense, lazy, useEffect, useState } from 'react';

const Desk = lazy(() => import('./Desk.tsx'));
const WAIT = <p className="desk-wait">Two linked charts load here. They need JavaScript.</p>;

export default function Live() {
  const [near, setNear] = useState(false);
  useEffect(() => setNear(true), []);
  return near ? (
    <Suspense fallback={WAIT}>
      <Desk />
    </Suspense>
  ) : (
    WAIT
  );
}
