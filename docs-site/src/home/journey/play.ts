/** Plays the film in its stage: the clock, the words, the sky and the buttons. The film itself is in scene.ts. */
import { BEATS, T } from './script.ts';
import { clamp } from '../film/math.ts';

export async function play(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!;
  const button = root.querySelector<HTMLButtonElement>('[data-play]')!;
  const label = button.querySelector('span')!;
  const beats = [...root.querySelectorAll<HTMLElement>('[data-beat]')];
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
