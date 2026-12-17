import { createPointIndex, type Point, type PointIndex, type PointSearchStrategy } from 'vizfootprint/interaction';
import { comparison } from './compare.ts';
import { gestures } from './gestures.ts';
import { layer, overlay, plot, reach } from './plot.ts';
import { read, strategies, type Pick } from './query.ts';
import { scaled, type Tool } from './region.ts';
import { results } from './results.ts';
import { distance, fmt, id, px, sample, type Distribution, type Scene } from './sample.ts';

export function mount(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>('#' + name)!;
  const chart = get<HTMLCanvasElement>('cursor'), paper = get<HTMLCanvasElement>('points');
  const minus = get<HTMLButtonElement>('minus'), plus = get<HTMLButtonElement>('plus');
  const probe = get('probe');
  const compare = comparison(root);
  let scene: Scene, points: Point[], index: PointIndex;
  let background: CanvasRenderingContext2D, foreground: CanvasRenderingContext2D;
  let pin: number | undefined = 0, k = 5;
  let pick: Pick | undefined, hits: readonly number[] = [];

  const report = results(root, index => {
    choose(index);
    chart.focus({ preventScroll: true });
  });
  function choose(next?: number) {
    pin = next;
    pick = next === undefined ? undefined : { pin: next, k };
    refresh();
  }
  function refresh() {
    hits = pick ? read(index, points, pick) : [];
    const region = !!pick && 'tool' in pick;
    get('used').textContent = pick ? strategies[index.lastStrategy] : '—';
    get<HTMLOutputElement>('k').value = String(k);
    minus.disabled = region || k === 1;
    plus.disabled = region || k === 20;
    report(points, pick, hits);
    plot(background, scene, points, pick, hits);
    compare(pick ? { points, pick, expected: hits } : undefined);
  }

  const nearby = (at: Point) => index.nearest(at, { maxDistance: reach });
  const reset = gestures(chart, {
    tool: () => get<HTMLSelectElement>('tool').value as Tool,
    home: () => points[pin ?? 0]!,
    clear: () => choose(),
    preview(cursor, region, keys) {
      probe.setAttribute('aria-live', keys ? 'polite' : 'off');
      if (region || !cursor) {
        overlay(foreground, scene, cursor, region);
        probe.textContent = region ? keys ? 'Press Space to finish the region.' : 'Release to select the points inside.'
          : fmt(scene.count) + ' points · Hover within ' + reach + ' px of a dot';
        return;
      }
      const ids = nearby(cursor);
      const target = points[ids[0]!];
      const label = ids.slice(0, 3).map(id).join(' / ') + (ids.length > 3 ? ' +' + (ids.length - 3) : '');
      probe.textContent = strategies[index.lastStrategy] + ' · ' + (target
        ? label + ' · ' + px(distance(target, cursor)) + ' away' : 'No point within ' + reach + ' px');
      overlay(foreground, scene, cursor, undefined, target, target && !ids.includes(pin ?? -1) ? id(ids[0]!) : undefined);
    },
    select(at, region) {
      if (region) {
        pin = undefined;
        pick = region;
        refresh();
      } else {
        const ids = nearby(at);
        if (ids.length) choose(ids[(ids.indexOf(pin ?? -1) + 1) % ids.length]!);
      }
    },
  });

  function rebuild() {
    const { width, height } = chart.getBoundingClientRect();
    if (!width || !height) return;
    const count = Number(get<HTMLSelectElement>('count').value);
    const distribution = get<HTMLSelectElement>('density').value as Distribution;
    if (pick && 'tool' in pick) pick = scaled(pick, width / scene.width, height / scene.height);
    scene = { count, distribution, width, height };
    points = sample(scene);
    index = createPointIndex(points, { strategy: get<HTMLSelectElement>('strategy').value as PointSearchStrategy });
    background = layer(paper, scene);
    foreground = layer(chart, scene);
    reset();
    if (pin !== undefined) choose(pin >= count ? 0 : pin);
    else refresh();
  }

  minus.onclick = () => { k--; choose(pin); };
  plus.onclick = () => { k++; choose(pin); };
  get('overlap').onclick = () => { k = 1; choose(6); };
  get('clear').onclick = () => { reset(); choose(); };
  root.querySelectorAll<HTMLSelectElement>('select:not(#tool)').forEach(select => { select.onchange = rebuild; });
  get('tool').onchange = () => reset();
  new MutationObserver(() => { reset(); plot(background, scene, points, pick, hits); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  new ResizeObserver(([entry]) => {
    const { width, height } = entry!.contentRect;
    if (width !== scene?.width || height !== scene?.height) rebuild();
  }).observe(chart);
  rebuild();
}
