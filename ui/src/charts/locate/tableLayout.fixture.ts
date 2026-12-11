/** A real table DOM with deterministic viewport, sticky headers, cells and scroll offsets. */
export function layTable(container: HTMLElement, widths: readonly number[], scrollLeft = 0, height = 100): HTMLElement {
  const frame = container.querySelector<HTMLElement>('.vzf-table-scroll')!;
  frame.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height }) as DOMRect;
  for (const [name, value] of [['clientLeft', 0], ['clientTop', 0], ['clientWidth', 200], ['clientHeight', height]] as const) Object.defineProperty(frame, name, { value, configurable: true });
  const total = widths.reduce((a, b) => a + b, 0);
  container.querySelector('thead')!.getBoundingClientRect = () => ({ left: 10 - scrollLeft, top: 20 - frame.scrollTop, width: total, height: 24 }) as DOMRect;
  [...container.querySelectorAll('thead th')].forEach((th, j) => {
    const left = 10 - scrollLeft + widths.slice(0, j).reduce((a, b) => a + b, 0);
    th.getBoundingClientRect = () => ({ left, top: 20, width: widths[j]!, height: 24 }) as DOMRect;
  });
  [...container.querySelectorAll('tbody tr')].forEach((tr, i) => {
    const top = (): number => 20 + 24 + i * 30 - frame.scrollTop;
    tr.getBoundingClientRect = () => ({ left: 10 - scrollLeft, top: top(), width: total, height: 30 }) as DOMRect;
    [...tr.querySelectorAll('td')].forEach((td, j) => {
      const left = 10 - scrollLeft + widths.slice(0, j).reduce((a, b) => a + b, 0);
      td.getBoundingClientRect = () => ({ left, top: top(), width: widths[j]!, height: 30 }) as DOMRect;
    });
  });
  return frame;
}
