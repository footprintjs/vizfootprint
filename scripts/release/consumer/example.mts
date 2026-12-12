import { buildDashboard, vizAsTools } from 'vizfootprint';
import { createElement } from 'react';
import { VizBar } from 'vizfootprint-ui';
import { ReportTemplatePicker } from 'vizfootprint-studio/report';

const session = await buildDashboard({
  data: { sales: { rows: [{ units: 2 }] } }, defaultTable: 'sales',
  actors: { sizes: { actor: 'user', label: 'Sizes' } },
}).createSession();
const agent = vizAsTools(session, { as: 'agent', notes: true });
await agent.call('viz.whats_here');
createElement(VizBar, { width: 560, height: 240, data: [{ category: 'Tea', count: 4 }], onEmit() {} });
createElement(ReportTemplatePicker, { value: 'scroll', onChange() {} });
// @ts-expect-error Invalid report layouts must remain a type error.
createElement(ReportTemplatePicker, { value: 'bogus', onChange() {} });
