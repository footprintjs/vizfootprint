/**
 * The home film: motion graphics written as code, on one canvas.
 *
 * The one idea on screen is the library's: a chain of thought you can see. A thought is a
 * card, the chart is ten marks that never change identity, and a line joins the two. The
 * cards become a path you can walk back along, and the path becomes pages. Things carry
 * over from scene to scene: five bars hold up the word, open into five panels, and come
 * back at the end to open into the five layers.
 *
 * `draw(t, clock)` takes `t`, the place on the timeline in beats, and `clock`, seconds for
 * ambient movement. Words live in ../copy.ts, times in timeline.ts, numbers in ../flights.ts,
 * and each scene has its own file.
 */
import { Pen, type Fit } from './pen';
import { chainlist } from './scenes/chainlist';
import { connect } from './scenes/connect';
import { hook } from './scenes/hook';
import { finale } from './scenes/layers';
import { limit } from './scenes/limit';
import { opening } from './scenes/opening';
import { retrace } from './scenes/retrace';
import { tell } from './scenes/tell';
import { T } from './timeline';

export class Film {
  private readonly pen: Pen;

  constructor(canvas: HTMLCanvasElement) {
    this.pen = new Pen(canvas);
  }

  readTheme(el: Element) {
    this.pen.readTheme(el);
  }

  resize(W: number, H: number, dpr: number, fit?: Fit) {
    this.pen.resize(W, H, dpr, fit);
  }

  draw(t: number, clock: number) {
    const pen = this.pen;
    pen.begin();
    opening(pen, t, clock);
    connect(pen, t, clock);
    if (t < T.r) hook(pen, t, clock);
    retrace(pen, t);
    tell(pen, t);
    limit(pen, t);
    chainlist(pen, t);
    finale(pen, t, clock);
    pen.end();
  }
}
