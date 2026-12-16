/**
 * THE DRAWN STAGE: one arrow, one label, one growing rectangle and one
 * highlight with its words, on a layer over the page that never takes the
 * person's pointer (`pointer-events: none`) and is hidden from assistive
 * technology (`aria-hidden`, `inert`): the words are offered to the host's
 * live region instead (`announce`). Its look is the stylesheet's
 * (`.vzf-pointer…`, the theme's tokens), so a theme reaches it as it reaches
 * every component. The layer is put on the page when it first draws.
 *
 * What it shows is also written in `data-` attributes (`data-pointer`,
 * `data-at`, `data-presses`), so a test reads the facts a person sees.
 */
import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import { captionStage } from './captionStage.js';
import type { PointerStage } from './types.js';
import { wordsPlace, type Beside, type Size } from './wordsPlace.js';

/** How long a press or a highlight stays before the stage takes it away, in milliseconds. */
export const LINGER_MS = 1400;

/** The arrow: a plain cursor shape, inked by the stylesheet. */
const ARROW_PATH = 'M2 1 L2 20 L7 15.5 L10.5 24 L14 22.5 L10.5 14 L18 14 Z';
const SVG = 'http://www.w3.org/2000/svg';

/** How far, in CSS pixels, a label sits from the arrow's point (beside and below it, or above it), and a highlight's ring from its box. */
const LABEL_OFFSET = { x: 16, y: 22, above: 6 };
const RING = 3;

export interface DomStageOptions {
  /** The document to draw in. Default: the global `document`. */
  readonly document?: Document;
  /** The element the layer is put in. Default: the document's body. Put it inside a themed `.vzf` element to wear that theme. */
  readonly container?: Element;
  /** Keep the words of a highlight inside the window. Default on; `false` starts them at the mark even where the window cuts them. */
  readonly fitNote?: boolean;
  /** Keep the stage arrow at the centre of the first highlighted box. Default off. */
  readonly cursorOnHighlight?: boolean;
}

/** The drawn stage, and the way to take its layer off the page. */
export interface DomStage extends PointerStage {
  /** Take the layer off the page. It is put back when it next draws. */
  remove(): void;
}

export function domStage(options: DomStageOptions = {}): DomStage & { highlighting(): boolean } {
  const doc = options.document ?? document;
  const part = (name: string): HTMLElement => {
    const element = doc.createElement('div');
    element.className = `vzf-pointer-${name}`;
    element.hidden = true;
    return element;
  };
  const layer = doc.createElement('div');
  layer.className = 'vzf vzf-pointer';
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('inert', '');
  // stated here as well as in the stylesheet: the layer must never take the person's pointer, styled or not
  layer.style.pointerEvents = 'none';
  layer.dataset['pointer'] = 'idle';
  const band = part('band');
  const highlight = part('highlight');
  const note = part('note');
  const arrow = part('arrow');
  const shape = doc.createElementNS(SVG, 'svg');
  shape.setAttribute('viewBox', '0 0 22 26');
  shape.setAttribute('focusable', 'false');
  const path = doc.createElementNS(SVG, 'path');
  path.setAttribute('d', ARROW_PATH);
  shape.append(path);
  arrow.append(shape);
  const label = part('label');
  layer.append(band, highlight, note, arrow, label);
  // the step caption covers nothing else the stage draws: the arrow, its label, a highlighted place and its note
  const captions = captionStage(doc, () => options.container ?? doc.body, () =>
    [arrow, label, highlight, note].filter((element) => !element.hidden && element.isConnected).map((element) => element.getBoundingClientRect()));

  let linger: ReturnType<typeof setTimeout> | undefined;
  const mount = (): void => {
    if (!layer.isConnected) (options.container ?? doc.body).append(layer);
  };
  const state = (name: string): void => {
    layer.dataset['pointer'] = name;
  };
  const moveTo = (element: HTMLElement, at: ScreenPoint): void => {
    element.style.transform = `translate(${at.x}px, ${at.y}px)`;
  };
  const boxed = (element: HTMLElement, box: ScreenBox): void => {
    element.hidden = false;
    moveTo(element, { x: box.left, y: box.top });
    element.style.width = `${box.width}px`;
    element.style.height = `${box.height}px`;
  };
  const extraRings: HTMLElement[] = [];
  const hideAll = (): void => {
    for (const ring of extraRings.splice(0)) ring.remove();
    for (const element of [band, highlight, note, arrow, label]) element.hidden = true;
    delete layer.dataset['at'];
    state('idle');
  };
  const stopLinger = (): void => {
    if (linger !== undefined) clearTimeout(linger);
    linger = undefined;
  };
  const lingerThenHide = (): void => {
    stopLinger();
    linger = setTimeout(hideAll, LINGER_MS);
  };
  /** Where words of this size go beside a place, whole inside the window. */
  const placeWords = (element: HTMLElement, size: Size, beside: Beside): void => {
    const page = doc.documentElement;
    moveTo(element, wordsPlace(size, { width: page.clientWidth, height: page.clientHeight }, beside));
  };
  /** The point the arrow is at, as the label follows it; and the label's size, measured when its words change, not at every frame. */
  let at: ScreenPoint | undefined;
  let labelSize: Size = { width: 0, height: 0 };
  const placeLabel = (): void => {
    if (at !== undefined) placeWords(label, labelSize, { left: at.x + LABEL_OFFSET.x, below: at.y + LABEL_OFFSET.y, above: at.y - LABEL_OFFSET.above });
  };

  return {
    highlighting: () => layer.isConnected && layer.contains(highlight) && !layer.hidden && !highlight.hidden
      && highlight.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false,
    caption: captions.show,
    captionTarget: captions.avoid,
    arrow(point) {
      if (point === null) {
        arrow.hidden = true;
        delete layer.dataset['at'];
        return;
      }
      mount();
      at = point;
      arrow.hidden = false;
      moveTo(arrow, point);
      placeLabel();
      captions.move(point);
      layer.dataset['at'] = `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
      if (layer.dataset['pointer'] === 'idle') state('moving');
    },
    label(text) {
      if (text === null) {
        label.hidden = true;
        return;
      }
      mount();
      label.textContent = text;
      label.hidden = false;
      labelSize = label.getBoundingClientRect();
      placeLabel();
      captions.refresh();
    },
    band(box) {
      if (box === null) {
        band.hidden = true;
        return;
      }
      mount();
      state('dragging');
      boxed(band, box);
    },
    press(point) {
      mount();
      // A new filter can reflow the plot on this press. The chart owns the saved band.
      band.hidden = true;
      at = point;
      arrow.hidden = false;
      moveTo(arrow, point);
      placeLabel();
      captions.move(point);
      state('pressed');
      layer.dataset['presses'] = String(Number(layer.dataset['presses'] ?? '0') + 1);
      lingerThenHide();
    },
    highlight(box, text) {
      mount();
      stopLinger();
      hideAll();
      state('highlighted');
      note.textContent = text;
      note.hidden = false;
      if (box === null) {
        note.dataset['alone'] = '';
        note.style.transform = '';
        captions.refresh();
      } else {
        delete note.dataset['alone'];
        boxed(highlight, { left: box.left - RING, top: box.top - RING, width: box.width + 2 * RING, height: box.height + 2 * RING });
        const below = box.top + box.height + RING * 2;
        if (options.fitNote === false) moveTo(note, { x: box.left, y: below });
        else placeWords(note, note.getBoundingClientRect(), { left: box.left, below, above: box.top - RING * 2 });
        if (options.cursorOnHighlight) this.arrow({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
        captions.move({ x: box.left, y: box.top - RING });
      }
      lingerThenHide();
    },
    highlightMany(boxes, text) {
      this.highlight(boxes[0] ?? null, text);
      for (const box of boxes.slice(1)) {
        const ring = part('highlight');
        boxed(ring, { left: box.left - RING, top: box.top - RING, width: box.width + 2 * RING, height: box.height + 2 * RING });
        layer.append(ring);
        extraRings.push(ring);
      }
    },
    clear() {
      stopLinger();
      hideAll();
    },
    remove() {
      captions.remove();
      stopLinger();
      hideAll();
      layer.remove();
    },
  };
}

const nothing = (): void => undefined;

/** A stage that draws nothing: a pointer's where there is no page, and a disposed pointer's. */
export const drawsNothing: DomStage = { arrow: nothing, label: nothing, band: nothing, press: nothing, highlight: nothing, clear: nothing, remove: nothing };

/** The stage a pointer makes for itself, at first use: a `domStage()` on the global document, or, where there is none, one that draws nothing. */
export function ownStage(): DomStage {
  return typeof document === 'undefined' ? drawsNothing : domStage();
}
