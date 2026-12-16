/**
 * One chart, taken apart. The stage is a stack of four real elements in 3D: the rows, the drawing,
 * the words and the tools. Mocha sits at the same place on every sheet, so a straight beam joins it.
 * `place(p)` is the whole film: `p` is the beat, from 0 (one chart) to 6 (one chart again).
 */
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** 0 before `from`, 1 after `to`, eased in between. */
const ease = (from: number, to: number, p: number) => {
  const t = clamp((p - from) / (to - from));
  return t * t * t * (t * (6 * t - 15) + 10);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const SHEETS = ['rows', 'drawing', 'words', 'tools'] as const;
export const LAST = 6;

export function startSheets(film: HTMLElement) {
  const $ = <T extends HTMLElement>(q: string) => film.querySelector<T>(q)!;
  const world = $('.sheets-world');
  const sheets = SHEETS.map((name) => $(`[data-sheet="${name}"]`));
  const beams = [...film.querySelectorAll<HTMLElement>('.beam')];
  const pulse = $('.pulse');
  const captions = [...film.querySelectorAll<HTMLElement>('[data-beat]')];
  const dots = [...film.querySelectorAll<HTMLButtonElement>('[data-to]')];
  const play = $<HTMLButtonElement>('[data-play]');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let lean = { x: 0, y: 0 };
  let now = { x: 0, y: 0 };
  let frame = 0;
  let playing = 0;

  const span = () => film.offsetHeight - innerHeight;
  const beatNow = () => clamp(-film.getBoundingClientRect().top / span()) * LAST;

  function place(p: number, clock: number) {
    const apart = ease(0.15, 1, p) * (1 - ease(5.25, 5.95, p));
    const telling = ease(1.2, 1.7, p) * (1 - ease(4.4, 4.8, p));
    const breath = still.matches ? 0 : Math.sin(clock / 1700) * 1.2 * apart;
    const gap = apart * Math.min(150, innerHeight * 0.17);
    const size = Math.min(innerWidth < 860 ? innerWidth / 620 : innerWidth / 1180, innerHeight / 760, 1.35);
    world.style.transform = `translateY(${mix(0, 14, apart) + telling * 8}%) scale(${size * mix(1, 0.86, apart)}) rotateX(${mix(0, 57, apart) + now.y * 5}deg) rotateZ(${mix(0, -38, apart) + breath + now.x * 7}deg)`;
    // Which sheet the words are about. Before and after, all of them.
    const about = [p > 0.9 && p < 4.6 ? clamp(1 - Math.abs(p - 2)) : 1, clamp(1 - Math.abs(p - 3)), clamp(1 - Math.abs(p - 4)), clamp(1 - Math.abs(p - 5))];
    sheets.forEach((sheet, i) => {
      const z = (i - 1) * gap;
      // The sheets above make room for the one that is being read.
      const lift = telling * (about[i]! * 12 + about.slice(0, i).reduce((sum, share) => sum + share, 0) * innerHeight * 0.13);
      sheet.style.transform = `translateZ(${z + lift}px)`;
      sheet.style.opacity = String((i === 1 ? 1 : apart) * mix(1, 0.16 + 0.84 * about[i]!, telling));
    });
    const reach = [ease(2.25, 2.95, p), ease(3.25, 3.95, p), ease(4.2, 4.7, p)];
    beams.forEach((beam, i) => {
      beam.style.transform = `translateZ(${(i - 1) * gap}px) rotateX(90deg) scaleY(${reach[i]! * apart})`;
      beam.style.height = `${gap}px`;
      beam.style.opacity = String(apart);
    });
    const down = ease(4.75, 5.3, p);
    pulse.style.transform = `translateZ(${mix(2, -1, down) * gap}px)`;
    pulse.style.opacity = String(down > 0 && down < 1 ? 1 : 0);
    film.classList.toggle('is-pressed', p > 4.72);
    film.classList.toggle('is-worded', p > 4.85);
    film.classList.toggle('is-picked', p > 4.98);
    film.classList.toggle('is-rowed', p > 5.1);
    film.classList.toggle('is-kept', p > 5.7);
    const beat = Math.round(p);
    captions.forEach((el) => el.classList.toggle('on', Number(el.dataset['beat']) === beat));
    dots.forEach((el) => el.setAttribute('aria-current', String(Number(el.dataset['to']) === beat)));
  }

  function tick(clock: number) {
    frame = requestAnimationFrame(tick);
    now = { x: mix(now.x, lean.x, 0.06), y: mix(now.y, lean.y, 0.06) };
    const p = beatNow();
    place(still.matches ? Math.round(p) : p, clock);
  }

  const goTo = (beat: number) => scrollTo({ top: film.offsetTop + (span() * beat) / LAST, behavior: still.matches ? 'auto' : 'smooth' });
  const stop = () => {
    cancelAnimationFrame(playing);
    playing = 0;
    play.textContent = 'Play';
  };
  function start() {
    const from = beatNow() > LAST - 0.1 ? 0 : beatNow();
    const began = performance.now();
    play.textContent = 'Pause';
    const step = (t: number) => {
      // Two seconds to move and a moment to read, beat by beat.
      const at = (t - began) / 3600;
      const beat = from + Math.floor(at) + ease(0, 0.62, at % 1);
      scrollTo({ top: film.offsetTop + (span() * Math.min(LAST, beat)) / LAST, behavior: 'instant' });
      if (beat >= LAST) stop();
      else playing = requestAnimationFrame(step);
    };
    playing = requestAnimationFrame(step);
  }
  play.addEventListener('click', () => (playing ? stop() : still.matches ? goTo(Math.min(LAST, Math.round(beatNow()) + 1)) : start()));
  if (still.matches) play.textContent = 'Next';
  for (const name of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(name, (event) => playing && event.target !== play && stop(), { passive: true });
  dots.forEach((dot) => dot.addEventListener('click', () => (stop(), goTo(Number(dot.dataset['to'])))));
  film.addEventListener('pointermove', ({ clientX, clientY, pointerType }) => {
    if (pointerType === 'mouse' && !still.matches) lean = { x: clientX / innerWidth - 0.5, y: 0.5 - clientY / innerHeight };
  });

  // It draws only while it is on the screen.
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry!.isIntersecting) frame = requestAnimationFrame(tick);
  }).observe(film);
}
