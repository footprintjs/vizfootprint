/**
 * READS THE HATCH OFF A SCREENSHOT, in the page. One function, handed to
 * `page.evaluate` by `highlight.smoke.test.ts`: it closes over nothing, so the
 * browser can run it as it is written.
 *
 * Why a screenshot and not the markup: the markup of a hatch is the same
 * wherever the chart stands, and its pixels were not. A hatch at 45° was faint
 * on a chart half a pixel down and of two strengths on a chart drawn at 0.998
 * of its size (`src/charts/share/hatch.ts`).
 *
 * For every chart the selector finds: where it stands on the page, how far
 * from its own size it is drawn, and for each mark that carries a highlighted
 * part the mean luma (0.2126 R + 0.7152 G + 0.0722 B, of 255) of its area, two
 * pixels inside its box, apart for hatched marks and plain ones.
 */
export interface HatchRead {
  /** The chart's top on the page, in CSS pixels. */
  readonly top: number;
  /** Its drawn width over the width of its `viewBox`: 1 when it is drawn at its own size. */
  readonly scale: number;
  /** Mean luma of each mark under a hatch. */
  readonly hatched: readonly number[];
  /** Mean luma of each mark with a share and no hatch (a known zero is the muted fill alone). */
  readonly plain: readonly number[];
}

/** `png`: a full-page screenshot, base64. `selector`: the chart svgs to read. */
export async function readHatches([png, selector]: readonly [png: string, selector: string]): Promise<HatchRead[]> {
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const pixels = canvas.getContext('2d', { willReadFrequently: true })!;
  pixels.drawImage(image, 0, 0);
  const perCss = window.devicePixelRatio;
  return [...document.querySelectorAll(selector)].map((svg) => {
    const box = svg.getBoundingClientRect();
    const hatched: number[] = [];
    const plain: number[] = [];
    for (const context of svg.querySelectorAll('.vzf-share-context')) {
      const mark = context.getBoundingClientRect();
      const [x0, y0] = [Math.ceil((mark.left + window.scrollX + 2) * perCss), Math.ceil((mark.top + window.scrollY + 2) * perCss)];
      const [x1, y1] = [Math.floor((mark.right + window.scrollX - 2) * perCss), Math.floor((mark.bottom + window.scrollY - 2) * perCss)];
      const data = pixels.getImageData(x0, y0, x1 - x0, y1 - y0).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
      (context.parentElement!.querySelector('.vzf-share-unknown') === null ? plain : hatched).push(sum / (data.length / 4));
    }
    return { top: box.top + window.scrollY, scale: box.width / Number(svg.getAttribute('viewBox')!.split(' ')[2]), hatched, plain };
  });
}
