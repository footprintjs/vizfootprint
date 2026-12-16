/** A picture that scrolling moves. The section is tall and its stage stays put, so how far it has passed is how far the story is. */
import { clamp } from './film/math.ts';

/** What is drawn. `p` counts in stops; `facing` is 1 onwards and -1 back; `going` is 1 while the page moves. */
export interface Picture {
  resize(w: number, h: number, dpr: number): void;
  draw(p: number, facing: number, going: number, clock: number): void;
}
export interface Story {
  /** The number of the last stop. */
  readonly last: number;
  readonly open: () => Promise<new (canvas: HTMLCanvasElement) => Picture>;
  readonly sky: (p: number) => string;
  /** 1 where words on the sky must be light. */
  readonly dark: (p: number) => number;
}
/** The stop whose card is shown, or -1 between two. */
export const cardAt = (p: number) => (Math.abs(p - Math.round(p)) < 0.3 ? Math.round(p) : -1);

export async function play(root: HTMLElement, { last: LAST, open, sky, dark }: Story) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // the cards alone, as a list
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!;
  const cards = [...root.querySelectorAll<HTMLElement>('[data-card]')];
  const stops = [...root.querySelectorAll<HTMLAnchorElement>('[data-stop]')];
  const here = root.querySelector<SVGElement>('[data-here]')!;
  const Scene = await open(); // heavy, so the words are on the page before it is asked for
  let picture: Picture;
  try {
    picture = new Scene(canvas);
  } catch {
    root.classList.add('is-flat'); // no WebGL: the cards alone
    return;
  }

  const stage = root.querySelector<HTMLElement>('.road-stage')!;
  let [long, stick] = [1, 0];
  const target = () => clamp((stick - root.getBoundingClientRect().top) / long) * LAST;
  const measure = () => {
    long = Math.max(1, root.offsetHeight - stage.offsetHeight);
    stick = parseFloat(getComputedStyle(stage).top) || 0;
  };
  measure();

  let p = target();
  let facing = 1;
  let going = 0;
  let clock = 0;
  let last = 0;
  let frame = 0;
  let seen = true;
  let shown = -2;
  let nearest = -1;

  const draw = () => {
    picture.draw(p, facing, going, clock);
    root.style.setProperty('--sky', sky(p));
    root.style.setProperty('--along', String(p / LAST));
    here.style.translate = `${(p / LAST) * 100}% 0`;
    const near = Math.round(p);
    if (near !== nearest) cards.forEach((card, i) => card.classList.toggle('at', i === (nearest = near)));
    const now = cardAt(p);
    if (now === shown) return;
    shown = now;
    root.classList.toggle('is-dark', dark(p) > 0.5);
    cards.forEach((card, i) => card.classList.toggle('on', i === now));
    stops.forEach((stop, i) => (i === Math.round(p) ? stop.setAttribute('aria-current', 'step') : stop.removeAttribute('aria-current')));
  };
  const tick = (at: number) => {
    frame = seen ? requestAnimationFrame(tick) : 0;
    const dt = Math.min(0.05, (at - last) / 1000 || 0);
    last = at;
    clock += dt;
    const before = p;
    p += (target() - p) * (1 - Math.exp(-dt * 6));
    if (Math.abs(target() - p) < 0.0005) p = target();
    const speed = dt ? (p - before) / dt : 0;
    // turns round to walk back, and stands when the page stands
    if (Math.abs(speed) > 0.02) facing = clamp(facing + Math.sign(speed) * dt * 7, -1, 1);
    going += (clamp(Math.abs(speed) * 12) - going) * (1 - Math.exp(-dt * 10));
    draw();
  };
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    measure();
    picture.resize(w, h, Math.min(devicePixelRatio, w < 700 ? 2 : 1.75));
    draw();
  };
  const walkTo = (i: number) => scrollTo({ top: scrollY + root.getBoundingClientRect().top - stick + (i / LAST) * long, behavior: 'smooth' });

  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry!.isIntersecting;
    if (seen && !frame) frame = requestAnimationFrame(tick);
  }).observe(root);
  stops.forEach((stop, i) => stop.addEventListener('click', (event) => {
    event.preventDefault();
    walkTo(i);
  }));
  // with the keyboard, the walk goes to the card whose link is reached
  cards.forEach((card, i) => card.addEventListener('focusin', () => i !== Math.round(target()) && walkTo(i)));
  fit();
  root.classList.add('is-live');
}
