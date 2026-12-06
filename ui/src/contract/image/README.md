# The picture panel

A scientific figure often puts a picture beside the data: a micrograph, a structure rendering, a photograph. `imageRenderer` draws one declared resource as an image, on the same whole-chart contract every other renderer uses (`mount(el, handshake)` → `{ hello, update, unmount }`). It is plain DOM, with no React.

The definition declares the picture as data, beside the resource it draws. The text description (`alt`) and the credit line (`source`) are required, and the def door refuses a picture without them in a sentence that names the path (`src/def/pictures.ts`, the one owner of that rule).

```ts
const def = {
  // …data, actors: { cell: { actor: 'user' } }…
  resources: { micrograph: { format: 'bytes', via: 'http', at: 'https://example.org/cell.png' } },
  pictures: [{ viewId: 'cell', resource: 'micrograph', type: 'png', alt: 'A dividing cell, stained blue', source: 'Example lab, 2026' }],
};
const dashboard = await buildDashboardAsync(def, { sources: [httpSource()] });
const micrograph = dashboard.resource('micrograph');
const view = bindRenderer(
  imageRenderer({
    picture: dashboard.def.pictures!.find((p) => p.viewId === 'cell')!,
    heldVersion: () => dashboard.resources.micrograph?.version,
  }),
  el,
  { viewId: 'cell', callbacks, resources: micrograph === undefined ? {} : { micrograph } },
);
```

What it does, and the convention each part follows:

- **The image is an `<img alt>`** (HTML's text alternative, WCAG 2.2 success criterion 1.1.1), with `draggable=false`, drawn from the bytes with the declared media type. An SVG is never put into the page as markup.
- **Security: an SVG is drawn from a `data:` URL, never a `blob:` URL** (`url.ts`). An SVG can carry script. In an `<img>` the script never runs. But a `blob:` URL is same-origin: "open image in new tab", or any navigation to it, renders the SVG as a document in the page's origin, and its script runs there (stored XSS). So an SVG's `src` is `data:image/svg+xml;base64,…`: browsers block top-level navigation to a `data:` URL, and a `data:` document gets an opaque origin. A png, a jpeg or a webp cannot carry script, so it uses an object URL (`blob:`). That URL is made once per mount and revoked when the browser cannot decode the bytes and at unmount.
- **The credit and the provenance are the figure's caption** (`<figure>` + `<figcaption>`): the `source` line, then which bytes are drawn in the Sources tab's words (`resource "micrograph" · version … · read …`). When `heldVersion` reports a different version, the caption says so in the commit log's words: `the resource has moved since: micrograph was v1, now v2 — remount this view to draw it`. A resource that moves is a new mount (protocol 1.10), so the panel never starts drawing new bytes under the old version.
- **The type is declared and checked.** `type` is one of `png`, `jpeg`, `webp`, `svg`. The panel reads the first bytes (the WHATWG MIME Sniffing patterns for the three raster types; an `<svg` document for SVG, which that standard never sniffs) and refuses a mismatch in words, naming what the bytes are (`signature.ts`). It decodes nothing itself.
- **It fits the box the host gives.** The panel is exactly `RenderState.size`; the image takes what the caption leaves, with `object-fit: contain`: the whole picture, its proportions kept, never larger than the box.
- **It never shows a blank panel.** A declaration that breaks its own law, a picture declared for another view, bytes not handed over, a binary type that landed as text, no bytes at all, bytes of another type, an environment with no object URLs (for a raster type), or bytes the browser cannot decode: each is a sentence in the panel, with the alt text and the caption whenever the declaration itself was sound (`plan.ts` holds every sentence).
- **It speaks no act.** Every capability is `false` and it declares no emission kind; it takes `hover` and the selection and draws neither. Bytes stay geometry the plane cannot see (the contract's Law 9): the panel paints the resource and computes nothing from it.

| File | One job |
| --- | --- |
| [imageRenderer.ts](imageRenderer.ts) | the mount: DOM, object URL lifecycle, size, theme, caption |
| [plan.ts](plan.ts) | whether the picture can be drawn, decided once at mount, and every sentence for why not |
| [signature.ts](signature.ts) | which picture type the bytes carry the signature of; the media type each is served as |
| [url.ts](url.ts) | the address the `<img>` draws from: `data:` for an SVG, a revocable `blob:` for a raster type |
| [caption.ts](caption.ts) | the version line and the moved line |

`runConformance` is not run on this renderer: its loop drives a selection gesture and a commit, and a picture has neither. The tests here go through the real path instead (def → `buildDashboard` → session and store → `bindRenderer` → `update`).
