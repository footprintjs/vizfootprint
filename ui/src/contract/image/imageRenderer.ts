/**
 * THE PICTURE PANEL — a whole-chart renderer on the existing contract
 * (`Renderer.mount(el, handshake)` → `{ hello, update, unmount }`) that draws
 * one declared resource as an image. Framework-free: plain DOM, no React.
 *
 * - The bytes come from the handshake (`HostHandshake.resources`, protocol
 *   1.10), the declaration from the factory option. What it may draw is decided
 *   once at mount (`./plan.ts`); every way it cannot is said in words in the
 *   panel, never left blank.
 * - The image is an `<img draggable=false>` of an address made from the bytes
 *   with the declared media type (`./url.ts`): a `data:` URL for an SVG, so its
 *   script can never run in the page's origin, and an object URL (`blob:`) for a
 *   raster type. An SVG is never put into the page as markup. The address is
 *   made once per mount; an object URL is revoked when the browser fails to
 *   decode it and at unmount, so none outlives its panel.
 * - It fits the box the host gives: the figure is exactly `RenderState.size`,
 *   and the image takes what the caption leaves, with `object-fit: contain` — the
 *   whole picture, its proportions kept, never larger than the box.
 * - It speaks no act. Its capabilities are all false and it emits nothing; it
 *   takes `RenderState.hover` and the selection and draws neither.
 * - Its caption is one paragraph per line — the source, the version line, the
 *   moved line — so they never run together, on screen or in the figure's
 *   accessible name; the version line shows a hash short, the read time in the
 *   reader's words in a `<time datetime>`, and a shortened version's whole value
 *   is in a `<details>` disclosure, "full version", beneath it: a keyboard and a
 *   screen reader reach it, where a `title` is for a mouse alone.
 */
import type { PictureDecl } from 'vizfootprint/def';
import { RENDERER_PROTOCOL_VERSION, type RendererCapabilities, type Renderer, type RenderResource } from '../types.js';
import { movedWords, provenanceWords, type ProvenancePiece } from './caption.js';
import { planPicture, undecodedWords } from './plan.js';
import { pictureUrl, type PictureUrl } from './url.js';

export interface ImageRendererOptions {
  /** The view's picture as the definition declares it, for example `dashboard.def.pictures?.find((p) => p.viewId === 'cell')`. */
  readonly picture: PictureDecl;
  /**
   * The version of the resource the dashboard holds NOW, for example
   * `() => dashboard.resources.micrograph?.version`. Asked at every update: when
   * it differs from the version this mount drew, the panel says the resource
   * has moved since. Absent, or answering `undefined`, the panel says nothing
   * about movement, because nothing was reported.
   */
  readonly heldVersion?: () => string | undefined;
}

/** A picture selects nothing, brushes nothing and moves no camera — every flag false, no emission kind. */
const CAPABILITIES: RendererCapabilities = {
  canBrush: false,
  canPointSelect: false,
  canHighlight: false,
  canReencode: false,
  canPanZoom: false,
  emissionKinds: [],
};

const NO_OBJECT_URL = 'this environment cannot make an object URL (URL.createObjectURL), so the picture cannot be drawn here — show this view in a browser';

export function imageRenderer(options: ImageRendererOptions): Renderer {
  return {
    mount(el, handshake) {
      const plan = planPicture(options.picture, handshake);
      const picture = plan.picture;
      const resource: RenderResource | undefined = plan.resource;
      const doc = el.ownerDocument;
      const root = doc.createElement('div');
      root.className = 'vzf vzf-picture';
      root.dataset.vzf = 'picture';
      Object.assign(root.style, { boxSizing: 'border-box', display: 'flex', flexDirection: 'column', overflow: 'hidden' });
      el.replaceChildren(root);

      let refusals: readonly string[] = plan.drawable ? [] : plan.sentences;
      let address: PictureUrl | undefined;
      if (plan.drawable) {
        address = pictureUrl(plan.picture.type, plan.resource.body, plan.mediaType);
        if (address === undefined) refusals = [NO_OBJECT_URL];
      }
      const release = (): void => {
        address?.release();
        address = undefined;
      };

      let moved: HTMLElement | undefined;
      let themed: readonly string[] = [];
      let live = true;
      /** Ask the host which version it holds now, and say whether this panel's bytes are still that version. */
      const sayMoved = (): void => {
        if (moved !== undefined) moved.textContent = movedWords(picture!.resource, resource!.version, options.heldVersion?.()) ?? '';
      };

      /** The panel's content — the picture, or what stops it — under its caption. Built once, and again only when the browser fails to decode. */
      const paint = (): void => {
        const figure = doc.createElement('figure');
        figure.className = 'vzf-picture-figure';
        Object.assign(figure.style, { margin: '0', width: '100%', height: '100%', minHeight: '0', display: 'flex', flexDirection: 'column' });
        const box = doc.createElement('div');
        box.className = 'vzf-picture-box';
        Object.assign(box.style, { flex: '1 1 auto', minHeight: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' });
        figure.append(box);
        if (address !== undefined && picture !== undefined) {
          const img = doc.createElement('img');
          img.alt = picture.alt;
          img.decoding = 'async';
          img.draggable = false;
          Object.assign(img.style, { display: 'block', width: '100%', height: '100%', objectFit: 'contain' });
          img.addEventListener('error', () => {
            if (!live) return; // a load that ends after unmount draws nothing
            release();
            refusals = [undecodedWords(picture)];
            paint();
            sayMoved();
          }, { once: true });
          img.src = address.src;
          box.append(img);
        } else {
          const words = doc.createElement('div');
          words.className = 'vzf-picture-refused';
          for (const sentence of refusals) {
            const p = doc.createElement('p');
            p.className = 'vzf-chart-refusal';
            p.setAttribute('role', 'status');
            p.textContent = sentence;
            words.append(p);
          }
          // the text alternative is exactly for a picture that cannot be seen
          if (picture !== undefined) words.append(line(doc, 'p', 'vzf-picture-alt', `What it shows: ${picture.alt}`));
          box.append(words);
        }
        moved = undefined;
        if (picture !== undefined) {
          const caption = doc.createElement('figcaption');
          caption.className = 'vzf-picture-caption';
          caption.style.flex = '0 0 auto';
          caption.append(captionLine(doc, 'vzf-picture-source', picture.source));
          if (resource !== undefined) {
            const version = captionLine(doc, 'vzf-picture-version', '');
            const pieces = provenanceWords(picture.resource, resource, address !== undefined);
            version.append(...pieces.map((piece) => pieceNode(doc, piece)));
            caption.append(version);
            const full = fullVersion(doc, pieces);
            if (full !== undefined) caption.append(full);
            moved = captionLine(doc, 'vzf-picture-moved', '');
            moved.setAttribute('role', 'status');
            caption.append(moved);
          }
          figure.append(caption);
        }
        root.replaceChildren(figure);
      };

      return {
        hello: { protocolVersion: RENDERER_PROTOCOL_VERSION, capabilities: CAPABILITIES, transforms: [] },
        update(state) {
          if (!live) return;
          root.style.width = `${state.size.width}px`;
          root.style.height = `${state.size.height}px`;
          for (const key of themed) if (!(key in state.theme)) root.style.removeProperty(key);
          for (const [key, value] of Object.entries(state.theme)) root.style.setProperty(key, value);
          themed = Object.keys(state.theme);
          if (root.firstChild === null) paint();
          sayMoved();
        },
        unmount() {
          live = false;
          release();
          root.remove();
        },
      };
    },
  };
}

function line<K extends 'p' | 'span'>(doc: Document, tag: K, className: string, text: string): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** A line of the caption: its own paragraph, so no two lines run together, with no paragraph margin whether or not the stylesheet is loaded. */
function captionLine(doc: Document, className: string, text: string): HTMLParagraphElement {
  const node = line(doc, 'p', className, text);
  node.style.margin = '0';
  return node;
}

/** One piece of the version line as the page draws it: words as text; the version as a span holding its whole value (`title`, `data-version`); the read time as a `<time datetime>`. */
function pieceNode(doc: Document, piece: ProvenancePiece): Node {
  if ('text' in piece) return doc.createTextNode(piece.text);
  if ('version' in piece) {
    const node = line(doc, 'span', 'vzf-picture-hash', piece.version);
    node.dataset.version = piece.full;
    if (piece.version !== piece.full) node.title = piece.full;
    return node;
  }
  const node = doc.createElement('time');
  node.dateTime = piece.datetime;
  node.textContent = piece.time;
  return node;
}

/**
 * THE WHOLE VERSION, where the version line shows it short: a `<details>` disclosure whose summary says
 * "full version" and whose body holds the value as given. A `title` (which the short version also keeps)
 * is shown only to a mouse hovering it; a disclosure is a control a keyboard focuses and a screen reader
 * announces, closed until asked, so the caption stays short and the value stays reachable to everyone.
 * `undefined` when the version is shown whole, so a caption with nothing shortened has no disclosure.
 */
function fullVersion(doc: Document, pieces: readonly ProvenancePiece[]): HTMLDetailsElement | undefined {
  const shortened = pieces.find((piece): piece is Extract<ProvenancePiece, { version: string }> => 'version' in piece && piece.version !== piece.full);
  if (shortened === undefined) return undefined;
  const details = doc.createElement('details');
  details.className = 'vzf-picture-full-version';
  const summary = doc.createElement('summary');
  summary.textContent = 'full version';
  details.append(summary, line(doc, 'span', 'vzf-picture-full-hash', shortened.full));
  return details;
}
