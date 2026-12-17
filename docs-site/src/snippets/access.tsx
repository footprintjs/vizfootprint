// show
import { useState } from 'react';
import { createDashboardContext, DashboardContextProvider, VizBar } from 'vizfootprint/ui';
import { ChartAccess, createChartAccess } from 'vizfootprint/ui/accessibility';
import 'vizfootprint/ui/styles.css';

export default function Orders() {
  const [context] = useState(createDashboardContext);
  const [access] = useState(() => createChartAccess(context, { viewId: 'orders', unit: 'orders' }));

  return (
    <DashboardContextProvider context={context}>
      <div className="vzf">
        <VizBar
          viewId="orders"
          field="desk"
          ariaLabel="Orders by desk"
          markScreen={access.screen}
          data={[{ category: 'North', count: 8 }, { category: 'West', count: 3 }]}
        />
        <ChartAccess access={access} announce />
      </div>
    </DashboardContextProvider>
  );
}
// end
