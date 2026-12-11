import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import type { StepCaption } from './captions.js';

/** The room left between the caption and what it stays clear of, in pixels. */
const GAP = 8;

/** Do two boxes leave each other alone (touching edges are apart)? */
const apart = (a: ScreenBox, b: ScreenBox): boolean =>
  a.left >= b.left + b.width || b.left >= a.left + a.width || a.top >= b.top + b.height || b.top >= a.top + a.height;

/**
 * The step caption of the default stage: a visual tag that follows motion, and ONE polite status region, mounted at
 * the first step and kept for the stage's life, whose text changes only at a new step (a region that arrives already
 * filled is often not read, so the first step's words are set on the next task; clearing a step takes the tag away and
 * leaves the status's words, which only the next step replaces). `keepClear` names what else the
 * stage draws (the arrow, its label, a note): the tag is placed where it covers none of them, nor the press target.
 */
export function captionStage(doc: Document, parent: () => Element, keepClear: () => readonly ScreenBox[] = () => []) {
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
  /** The words the status says now; while the region waits for its first task, they are held here. */
  let said = '';
  let first: ReturnType<typeof setTimeout> | undefined;
  function announce(text: string): void {
    said = text;
    if (!live.isConnected) {
      parent().append(live);
      first = setTimeout(() => { first = undefined; live.textContent = said; }, 0);
    } else if (first === undefined && live.textContent !== said) live.textContent = said;
  }
  function move(point: ScreenPoint) {
    at = point;
    if (!visual.isConnected) return;
    const { width, height } = visual.getBoundingClientRect();
    const root = doc.documentElement;
    const box = target ?? { left:point.x, top:point.y, width:0, height:0 };
    const x = Math.max(0, Math.min(point.x + 12, root.clientWidth - width));
    const candidates = [
      [x, point.y - height - GAP], [x, box.top + box.height + GAP], [x, box.top - height - GAP],
      [box.left + box.width + GAP, box.top], [box.left - width - GAP, box.top],
    ] as const;
    const others = [box, ...keepClear()];
    const fit = candidates.find(([left, top]) => left >= 0 && top >= 0 && left + width <= root.clientWidth && top + height <= root.clientHeight &&
      others.every((other) => apart({ left, top, width, height }, other)));
    visual.style.visibility = fit ? 'visible' : 'hidden';
    if (fit) visual.style.transform = `translate(${fit[0]}px, ${fit[1]}px)`;
  }
  return {
    move,
    avoid(box: ScreenBox) { target = box; move(at); },
    /** Something else the stage draws changed: place the tag again where it is. */
    refresh() { move(at); },
    show(data: StepCaption | null) {
      target = undefined;
      // a cleared step leaves the status as it is: a step that landed within its first task is still said, once
      if (data === null) {
        visual.remove();
        return;
      }
      const text = data.step ? `Step ${data.step.current} of ${data.step.total} · ${data.words}` : data.words;
      if (!visual.isConnected) parent().append(visual);
      visual.textContent = text;
      announce(text);
      move(at);
    },
    /** The stage is gone: the tag and the status region with it. */
    remove() {
      clearTimeout(first);
      first = undefined;
      said = '';
      live.textContent = '';
      visual.remove();
      live.remove();
    },
  };
}
