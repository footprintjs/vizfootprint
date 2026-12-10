import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import type { StepCaption } from './captions.js';

/** The visual follows motion; the separate status region changes only at a new step. */
export function captionStage(doc: Document, parent: () => Element) {
  const visual = doc.createElement('div');
  visual.className = 'vzf-step-caption';
  visual.setAttribute('aria-hidden', 'true');
  visual.style.pointerEvents = 'none';
  const live = doc.createElement('div');
  live.className = 'vzf-step-announcement';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');
  let at: ScreenPoint = { x:0, y:0 };
  let target: ScreenBox | undefined;
  function move(point: ScreenPoint) {
    at = point;
    if (!visual.isConnected) return;
    const { width, height } = visual.getBoundingClientRect();
    const root = doc.documentElement;
    const x = Math.max(0, Math.min(point.x + 12, root.clientWidth - width));
    const box = target ?? { left:point.x, top:point.y, width:0, height:0 };
    const bottom = box.top + box.height;
    const right = box.left + box.width;
    const y = Math.max(0, Math.min(point.y + 20, root.clientHeight - height));
    const candidates = [[x,y], [x,bottom + 8], [x,box.top - height - 8], [right + 8,y], [box.left - width - 8,y]] as const;
    const fit = candidates.find(([l,t]) => l >= 0 && t >= 0 && l + width <= root.clientWidth && t + height <= root.clientHeight &&
      (l > right || t > bottom || l + width < box.left || t + height < box.top));
    visual.style.visibility = fit ? 'visible' : 'hidden';
    if (fit) visual.style.transform = `translate(${fit[0]}px, ${fit[1]}px)`;
  }
  return { move, avoid(box: ScreenBox) { target = box; move(at); }, show(data: StepCaption | null) {
    target = undefined;
    if (data === null) { visual.remove(); live.remove(); return; }
    if (!visual.isConnected) parent().append(visual, live);
    const text = data.step ? `Step ${data.step.current} of ${data.step.total} · ${data.words}` : data.words;
    visual.textContent = text;
    live.replaceChildren(doc.createTextNode(text));
    move(at);
  } };
}
