import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { VizBar } from 'vizfootprint-ui';

export function mount(element, viewId, rows, tools) {
  const root = createRoot(element);
  let selected = null;
  function draw(next = rows) {
    rows = next;
    const width = element.clientWidth;
    flushSync(() => root.render(
      <VizBar viewId={viewId} screen={tools?.bar(viewId)} width={width} height={260}
        data={rows} selected={selected} onEmit={({ rawValue }) => { selected = rawValue; draw(); }} />
    ));
  }
  draw();
  return { draw, resize: () => draw(), remove: () => root.unmount() };
}
