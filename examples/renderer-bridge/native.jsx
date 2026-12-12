import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { VizBar } from 'vizfootprint-ui';

export function mount(element, viewId, rows, tools) {
  const root = createRoot(element);
  let selected = null;
  function draw() {
    flushSync(() => root.render(
      <VizBar viewId={viewId} screen={tools?.bar(viewId)} width={380} height={260}
        data={rows} selected={selected} onEmit={({ rawValue }) => { selected = rawValue; draw(); }} />
    ));
  }
  draw();
  return { draw, remove: () => root.unmount() };
}
