/** Plays the film in its stage: the clock, the words, the sky and the buttons. The film itself is in scene.ts. */
import { BEATS, SAYS, T } from './script.ts';
import { clamp } from '../film/math.ts';

export async function play(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!;
  const button = root.querySelector<HTMLButtonElement>('[data-play]')!;
  const label = button.querySelector('span')!;
  const beats = [...root.querySelectorAll<HTMLElement>('[data-beat]')];
  const bubbles = [...root.querySelectorAll<HTMLElement>('[data-bubble]')];
  const stops = [...root.querySelectorAll<HTMLButtonElement>('[data-at]')];
  const line = root.querySelector<HTMLElement>('.journey-done')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // The 3D part is heavy, so the words are on the page before it is asked for.
  const { Film, skyAt } = await import('./scene.ts');
  let film: InstanceType<typeof Film>;
  try {
    film = new Film(canvas);
  } catch {
    root.classList.add('is-words'); // no WebGL: the headline stays, without a stage around it
    return;
  }
  let t = still.matches ? T.run - 0.5 : 0; // with less motion it opens on a still, and plays when asked
  let clock = t;
  let running = !still.matches;
  let seen = true;
  let last = 0;
  let frame = 0;

  const say = () => {
    const ended = t >= T.end;
    label.textContent = running && !ended ? 'Pause' : ended ? 'Watch again' : 'Play';
    button.dataset['state'] = running && !ended ? 'playing' : 'paused';
  };
  const draw = () => {
    film.draw(t, clock);
    const { colour, dark } = skyAt(t);
    root.style.setProperty('--sky', colour);
    root.classList.toggle('is-dark', dark);
    const now = BEATS.findLastIndex(({ from }) => t >= from);
    beats.forEach((beat, i) => beat.classList.toggle('on', i === now && t <= BEATS[i]!.to));
    stops.forEach((stop, i) => stop.setAttribute('aria-current', String(i === now)));
    bubbles.forEach((bubble, i) => {
      const { who, from, to, side } = SAYS[i]!;
      const on = t >= from && t < to;
      bubble.classList.toggle('on', on);
      if (!on) return;
      const [p, a] = [film.above('person', t), film.above('agent', t)];
      const { x, y, clear } = who === 'both' ? { x: (p.x + a.x) / 2, y: Math.min(p.y, a.y), clear: Math.min(p.clear, a.clear) } : who === 'person' ? p : a;
      const { offsetWidth: w, offsetHeight: h } = bubble;
      const { clientWidth: wide } = canvas;
      // beside the head where there is room for it, or else over it, clear of the chart
      const reach = who === 'agent' ? x + 52 + w : x - 52 - w;
      const beside = side && wide > 1000 && reach > 12 && reach < wide - 12;
      bubble.dataset['side'] = beside ? (who === 'agent' ? 'right' : 'left') : 'over';
      const left = beside ? Math.min(reach, x + 52) : clamp(x - w / 2, 12, wide - w - 12);
      const top = beside ? y : Math.max(12, clear - h - 18);
      const gap = y - top - h - 4;
      bubble.style.translate = `${left.toFixed(1)}px ${top.toFixed(1)}px`;
      bubble.style.setProperty('--tail', `${clamp(x - left, 30, w - 30).toFixed(1)}px`);
      bubble.style.setProperty('--long', `${(gap > 130 || t > T.fold ? 18 : Math.max(14, gap)).toFixed(1)}px`);
    });
    line.style.transform = `scaleX(${clamp(t / T.end)})`;
  };
  const tick = (at: number) => {
    frame = seen ? requestAnimationFrame(tick) : 0;
    const dt = Math.min(0.05, (at - last) / 1000 || 0);
    last = at;
    if (running && t < T.end) {
      t = Math.min(T.end, t + dt);
      clock = Math.max(clock + dt, t);
      if (t === T.end) say();
    } else if (!still.matches && t >= T.end && running) clock += dt;
    draw();
  };
  const go = (to: number, on = running) => {
    t = clock = to;
    running = on;
    say();
    if (!frame) draw();
  };

  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    film.resize(w, h, Math.min(devicePixelRatio, w < 700 ? 2 : 1.75));
    draw();
  };
  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry!.isIntersecting;
    if (seen && !frame) frame = requestAnimationFrame(tick);
  }).observe(root);

  button.addEventListener('click', () => {
    if (t >= T.end) return go(0, true);
    running = !running;
    say();
  });
  stops.forEach((stop) => stop.addEventListener('click', () => {
    const { from, to } = BEATS[Number(stop.dataset['at'])]!;
    // with less motion each stop is a still: the moment the beat is about
    go(still.matches ? Math.min(T.end, from + (Math.min(to, T.end) - from) * 0.8) : from);
  }));
  root.addEventListener('film:to', (event) => go((event as CustomEvent<number>).detail, false));
  fit();
  say();
  root.classList.add('is-live');
}
