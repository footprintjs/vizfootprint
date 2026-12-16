/**
 * The two ways the film runs.
 *
 * Live pins the stage and reads the scroll position as the cursor. Still, for people who ask
 * for less motion, holds one frame under each caption in reading order. With no JavaScript
 * the page is the headline and the captions, as plain text.
 */
import { Film } from './film';
import { clamp } from './math';
import { CHAPTERS, STILLS, T, type ChapterId } from './timeline';

export interface RunningFilm {
  destroy(): void;
}

class Live implements RunningFilm {
  private readonly film: Film;
  private readonly stage: HTMLElement;
  private readonly caps: HTMLElement[];
  private readonly hero: HTMLElement | null;
  private readonly lit: HTMLElement[];
  private readonly stops: { el: HTMLElement; at: number }[];
  private readonly undo: (() => void)[] = [];
  private t = 0;
  private playing = false;
  private running = false;
  private chapter: string | null = null;
  private scrollable = 1;
  private top = 0;
  private readonly began = performance.now();
  private last = this.began;
  /** Set while a fixed frame is asked for, so a test or a recording can hold one. */
  private held = false;

  constructor(private readonly root: HTMLElement) {
    root.classList.add('is-live');
    root.style.setProperty('--beats', String(T.last));
    this.stage = root.querySelector<HTMLElement>('.film-stage')!;
    this.film = new Film(root.querySelector<HTMLCanvasElement>('.film-canvas')!);
    this.caps = [...root.querySelectorAll<HTMLElement>('.film-cap')];
    this.hero = root.querySelector<HTMLElement>('.film-hero');
    this.lit = [...root.querySelectorAll<HTMLElement>('[data-lit]')];
    this.stops = [...root.querySelectorAll<HTMLElement>('.film-stop')].map((el) => ({ el, at: Number(el.dataset.at) }));
    this.film.readTheme(root);
    this.measure();
    this.t = this.place();
    this.listen();
    const seen = new IntersectionObserver(([entry]) => {
      const on = entry?.isIntersecting ?? false;
      if (on && !this.running) {
        this.running = true;
        this.last = performance.now();
        requestAnimationFrame(this.frame);
      }
      if (!on) this.running = false;
    });
    seen.observe(this.stage);
    this.undo.push(() => seen.disconnect());
    this.words(this.t);
  }

  destroy() {
    this.running = false;
    this.undo.forEach((fn) => fn());
    this.root.classList.remove('is-live', 'is-playing');
  }

  /** Hold one exact frame. */
  hold(t: number, clock: number) {
    this.held = true;
    this.t = t;
    this.film.draw(t, clock);
    this.words(t);
  }

  private measure() {
    const W = this.stage.clientWidth;
    const H = this.stage.clientHeight;
    const pinned = parseFloat(getComputedStyle(this.stage).top) || 0;
    const portrait = W < 860 || W / H < 1.1;
    const head = portrait ? 30 : 46;
    const capZone = portrait ? clamp(H * 0.3, 168, 262) : 0;
    const gutter = clamp(W * 0.035, 14, 56);
    const capW = portrait ? 0 : clamp(W * 0.3, 290, 440);
    const style = this.stage.style;
    style.setProperty('--cap-w', `${capW}px`);
    style.setProperty('--gutter', `${gutter}px`);
    style.setProperty('--head', `${head}px`);
    this.stage.classList.toggle('is-portrait', portrait);
    this.film.resize(W, H, Math.min(window.devicePixelRatio || 1, 2), { head, capZone, gutter, capW, rail: 54, portrait });
    this.scrollable = Math.max(1, this.root.offsetHeight - H);
    this.top = this.root.getBoundingClientRect().top + window.scrollY - pinned;
  }

  private place() {
    return clamp((window.scrollY - this.top) / this.scrollable) * T.last;
  }

  seek(t: number) {
    window.scrollTo({ top: this.top + (clamp(t, 0, T.last) / T.last) * this.scrollable, behavior: 'instant' as ScrollBehavior });
  }

  private setPlaying(on: boolean) {
    if (on && this.place() > T.last - 0.05) this.seek(0);
    this.playing = on;
    this.root.classList.toggle('is-playing', on);
    this.root.querySelectorAll<HTMLElement>('[data-film-play]').forEach((button) => {
      button.setAttribute('aria-pressed', String(on));
      const label = button.querySelector('[data-play-label]');
      if (label) label.textContent = on ? 'Pause' : button.dataset.playIdle ?? 'Play';
    });
  }

  private on<K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, options?: AddEventListenerOptions) {
    window.addEventListener(type, fn, options);
    this.undo.push(() => window.removeEventListener(type, fn, options));
  }

  private listen() {
    const size = new ResizeObserver(() => this.measure());
    size.observe(this.stage);
    this.undo.push(() => size.disconnect());
    const stop = () => {
      if (this.playing) this.setPlaying(false);
    };
    this.on('wheel', stop, { passive: true });
    this.on('touchstart', stop, { passive: true });
    this.on('keydown', (e) => {
      if ([' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) stop();
    });

    const press = (e: Event) => {
      const el = e.target as HTMLElement;
      if (el.closest('[data-film-play]')) this.setPlaying(!this.playing);
      const to = el.closest<HTMLElement>('.film-stop');
      if (to) {
        stop();
        this.seek(Number(to.dataset.at));
      }
    };
    this.root.addEventListener('click', press);
    this.undo.push(() => this.root.removeEventListener('click', press));

    const track = this.root.querySelector<HTMLElement>('.film-track');
    if (track) {
      const seekTo = (e: PointerEvent) => {
        const r = track.getBoundingClientRect();
        this.seek((clamp(e.clientX - r.left, 0, r.width) / r.width) * T.last);
      };
      track.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement).closest('.film-stop')) return;
        track.setPointerCapture(e.pointerId);
        stop();
        seekTo(e);
      });
      track.addEventListener('pointermove', (e) => {
        if (track.hasPointerCapture(e.pointerId)) seekTo(e);
      });
    }
    const theme = new MutationObserver(() => this.film.readTheme(this.root));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    this.undo.push(() => theme.disconnect());
  }

  private readonly frame = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.held) {
      if (this.playing) {
        const next = window.scrollY + (this.scrollable / (T.last * 1.9)) * dt;
        window.scrollTo({ top: next, behavior: 'instant' as ScrollBehavior });
        if (next >= this.top + this.scrollable - 1) this.setPlaying(false);
      }
      const goal = this.place();
      this.t += (goal - this.t) * (1 - Math.exp(-dt / 0.085));
      if (Math.abs(goal - this.t) < 0.0008) this.t = goal;
      this.film.draw(this.t, (now - this.began) / 1000);
      this.words(this.t);
    }
    requestAnimationFrame(this.frame);
  };

  /** Everything that is text: captions, the lit line and the rail. */
  private words(t: number) {
    let current: string | null = null;
    let end = 1e9;
    for (const [id, a, b] of CHAPTERS) {
      if (t >= a && t < b) {
        current = id;
        end = b;
      }
    }
    if (current !== this.chapter) {
      this.chapter = current;
      this.root.dataset.chapter = current ?? '';
      this.caps.forEach((cap) => cap.classList.toggle('on', cap.dataset.chapter === current));
      this.hero?.classList.toggle('on', current === 'hero');
      this.lit.forEach((el) => el.classList.toggle('lit', (el.dataset.lit ?? '').split(' ').includes(current ?? '')));
    }
    this.caps.find((cap) => cap.dataset.chapter === current)?.classList.toggle('handoff', t > end - 0.78);
    this.root.style.setProperty('--p', (t / T.last).toFixed(4));
    this.root.style.setProperty('--t', t.toFixed(3));
    let here = -1;
    this.stops.forEach((s, i) => {
      if (t >= s.at - 0.14) here = i;
    });
    this.stops.forEach((s, i) => {
      s.el.classList.toggle('on', i === here);
      s.el.classList.toggle('past', i < here);
    });
  }
}

class Still implements RunningFilm {
  private readonly buffer = document.createElement('canvas');
  private readonly film = new Film(this.buffer);
  private readonly frames: { canvas: HTMLCanvasElement; chapter: ChapterId }[] = [];
  private readonly undo: (() => void)[] = [];

  constructor(private readonly root: HTMLElement) {
    root.classList.add('is-still');
    root.querySelectorAll<HTMLElement>('.film-cap').forEach((cap) => {
      const canvas = document.createElement('canvas');
      canvas.className = 'film-still';
      canvas.setAttribute('aria-hidden', 'true');
      cap.append(canvas);
      this.frames.push({ canvas, chapter: cap.dataset.chapter as ChapterId });
    });
    this.render();
    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => this.render(), 160);
    };
    window.addEventListener('resize', later, { passive: true });
    const theme = new MutationObserver(later);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    this.undo.push(() => window.removeEventListener('resize', later), () => theme.disconnect());
  }

  destroy() {
    this.undo.forEach((fn) => fn());
    this.frames.forEach(({ canvas }) => canvas.remove());
    this.root.classList.remove('is-still');
  }

  private render() {
    this.film.readTheme(this.root);
    const W = clamp(this.root.clientWidth || 800, 320, 980);
    const portrait = W < 620;
    const H = portrait ? W * 1.32 : W * 0.74;
    this.film.resize(W, H, Math.min(window.devicePixelRatio || 1, 2), { still: true, portrait });
    for (const { canvas, chapter } of this.frames) {
      canvas.width = this.buffer.width;
      canvas.height = this.buffer.height;
      canvas.style.aspectRatio = `${W} / ${H}`;
      this.film.draw(STILLS[chapter], 50);
      canvas.getContext('2d')?.drawImage(this.buffer, 0, 0);
    }
  }
}

export function runFilm(root: HTMLElement): RunningFilm {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const film = calm ? new Still(root) : new Live(root);
  /* A recorder, a test or a curious reader can hold a frame: vizFilm.hold(12.5, 0). */
  (window as unknown as { vizFilm?: RunningFilm }).vizFilm = film;
  return film;
}
