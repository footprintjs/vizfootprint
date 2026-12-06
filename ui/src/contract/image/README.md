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
- **An SVG has a size limit: `SVG_MAX_BYTES`, 1,572,843 bytes** (`url.ts`). Chromium holds a URL to 2 MiB (`url::kMaxURLChars`), and base64 writes 4 characters per 3 bytes, so this is the largest SVG whose `data:` address still fits. A larger one is refused before the address is built, in a sentence naming its size in UTF-8 bytes.
- **The credit and the provenance are the figure's caption** (`<figure>` + `<figcaption>`): the `source` line, then which bytes are drawn in the Sources tab's words (`resource "micrograph" · version … · read …`). Each line is a paragraph of its own, so they never run together, on screen or in the figure's accessible name, and the stylesheet sets them as a caption (small, soft ink). The version line is written for a reader and loses nothing: a content hash is shown by its first 8 hex digits, `resource-sha256:4faf1a2b…` (an abbreviated hash, as Git abbreviates a commit), with the whole value in the span's `title` and `data-version`, and in a `<details>` disclosure beneath the line whose summary says "full version" (closed until asked; a `title` reaches a mouse alone, where a disclosure is a control a keyboard focuses and a screen reader announces); the read time is said in the reader's locale, to the minute, with its zone (`6 Dec 2026, 16:51 UTC`), inside `<time datetime="2026-12-06T16:51:10.646Z">`. A read time that is not an ISO 8601 instant with its zone, or names no real instant (a 30 February), is shown as given, never guessed. `caption.ts` · `provenanceWords` hands the line to the panel as pieces (words, the version, the read time). When nothing is drawn (refused, or not decoded), the version line never reads as a drawn picture's credit: it says `resource "micrograph" · version v1 could not be drawn · read … — the reason is said above`. When `heldVersion` reports a different version, the caption says so in the commit log's words: `the resource has moved since: "micrograph" was v1, now v2 — remount this view to draw it`. A 3.x version stamp is said in the commit log's own sentence, imported from its one owner (`ui/src/panels/reasonWords.ts` · `notJudgedWords`). A resource that moves is a new mount (protocol 1.10), so the panel never starts drawing new bytes under the old version. A name the caller wrote is printed with the library's one quote (`quote`, from `vizfootprint/def`), so an invisible character is escaped, never shown raw.
- **The type is declared and checked.** `type` is one of `png`, `jpeg`, `webp`, `svg`. The panel reads the first bytes (the WHATWG MIME Sniffing patterns for the three raster types; an `<svg` document for SVG, which that standard never sniffs) and refuses a mismatch in words, naming what the bytes are (`signature.ts`). It decodes nothing itself.
- **It fits the box the host gives.** The panel is exactly `RenderState.size`; the image takes what the caption leaves, with `object-fit: contain`: the whole picture, its proportions kept, never larger than the box.
- **It never shows a blank panel.** A declaration that breaks its own law, a picture declared for another view, bytes not handed over, a binary type that landed as text, no bytes at all, bytes of another type, an environment with no object URLs (for a raster type), an SVG past its size limit, or bytes the browser does not draw: each is a sentence in the panel, with the alt text and the caption whenever the declaration itself was sound (`plan.ts` holds every sentence).
- **It never blames the file for what it cannot know.** An `<img>` error event carries no reason, so when the browser does not draw bytes that passed every check here, the sentence says the browser gave no reason and names the test that tells the causes apart (`check that the file opens in an image viewer`).
- **It speaks no act, and the definition says the same.** Every capability is `false` and it declares no emission kind; it takes `hover` and the selection and draws neither. A picture view's voice is empty at its owner (`src/links/voice.ts` · `voiceOf`): the session refuses every selection on it in words (`view "cell" draws a picture — a picture has no rows, so no selection can be made on it`), the overview says `selectionKinds: []`, `canProbe: false` and `silent: { reason: 'picture' }`, the link graph mints no edge into or out of it, and a capability that declares `canProbe: true` or `encodings` for it is refused at build (`src/def/pictures.ts`). Bytes stay geometry the plane cannot see (the contract's Law 9): the panel paints the resource and computes nothing from it.

| File | One job |
| --- | --- |
| [imageRenderer.ts](imageRenderer.ts) | the mount: DOM, object URL lifecycle, size, theme, caption |
| [plan.ts](plan.ts) | whether the picture can be drawn, decided once at mount, and every sentence for why not |
| [signature.ts](signature.ts) | which picture type the bytes carry the signature of; the media type each is served as |
| [url.ts](url.ts) | the address the `<img>` draws from: `data:` for an SVG, a revocable `blob:` for a raster type; `SVG_MAX_BYTES`, the largest SVG that address can carry |
| [caption.ts](caption.ts) | the version line (its short hash and its read time in words) and the moved line |

`runConformance` is not run on this renderer: its loop drives a selection gesture and a commit, and a picture has neither. The tests here go through the real path instead (def → `buildDashboard` → session and store → `bindRenderer` → `update`).
