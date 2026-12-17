import type { Point } from 'vizfootprint/interaction';
import { distance, fmt, id, px } from './sample.ts';
import type { Pick } from './query.ts';
import { tools } from './region.ts';

const size = 6;
export function results(root: HTMLElement, pin: (index: number) => void) {
  const list = root.querySelector<HTMLElement>('#list')!;
  const previous = root.querySelector<HTMLButtonElement>('#prev')!;
  const next = root.querySelector<HTMLButtonElement>('#next')!;
  const text = (selector: string, value: string) => { root.querySelector(selector)!.textContent = value; };

  return (points: Point[], pick: Pick | undefined, hits: readonly number[]) => {
    const chosen = pick && 'pin' in pick ? points[pick.pin]! : undefined;
    text('#role', pick ? 'pin' in pick ? 'Pinned point' : tools[pick.tool] + ' selection' : 'Explore');
    text('#heading', pick ? 'pin' in pick ? id(pick.pin) : fmt(hits.length) + ' selected' : 'No pin');
    text('#hit-key', pick && !chosen ? 'Selected' : 'Neighbor');
    text('#detail', !pick ? 'Pick a dot to see its neighbors.' : !('pin' in pick)
      ? 'Includes every center on or inside the outline.'
      : hits.length > pick.k ? hits.length + ' neighbors for k = ' + pick.k + '. Tied distances included.'
        : pick.k + ' nearest other ' + (pick.k === 1 ? 'point.' : 'points.'));
    const gap = chosen ? distance(chosen, points[hits[0]!]!) : Infinity;
    text('#hint', gap === 0
      ? 'Several points share a location. Tap the pin again to cycle through their IDs.'
      : gap < 8 ? 'Some marks overlap at this scale. Pick a neighbor by ID.'
      : !hits.length ? 'Try overlap to see three points at one location.'
        : chosen ? 'Pick a result to move the pin. Ties keep all IDs.' : 'Pick a result to see its neighbors.');

    const show = (page: number) => {
      const start = size * page;
      const rows = hits.slice(start, start + size);
      list.replaceChildren(...rows.map(index => {
        const button = document.createElement('button');
        const label = document.createElement('span');
        label.textContent = chosen ? px(distance(points[index]!, chosen)) : 'Pin ↗';
        button.textContent = id(index);
        button.append(label);
        button.setAttribute('aria-label', 'Pin ' + id(index) + (chosen ? ', distance ' + label.textContent : ''));
        button.onclick = () => pin(index);
        return button;
      }));
      root.querySelector<HTMLElement>('#pager')!.hidden = hits.length <= size;
      previous.disabled = !page;
      next.disabled = start + size >= hits.length;
      text('#page', fmt(start + 1) + '–' + fmt(start + rows.length) + ' of ' + fmt(hits.length));
      previous.onclick = () => show(page - 1);
      next.onclick = () => show(page + 1);
    };
    show(0);
  };
}
