import { svgRecord } from '../read.js';
import { pngFile, pngScale } from './metadata.js';

interface PaintFile { readonly svg: string; check(): void }

/** Only the self-contained SVG from the original bound paint can reach this rasterizer. */
export async function rasterize(capture: () => PaintFile, scale: number): Promise<Blob> {
  pngScale(scale);
  const file = capture();
  const root = new DOMParser().parseFromString(file.svg, 'image/svg+xml').documentElement;
  const record = svgRecord(root);
  const width = Math.round(Number(root.getAttribute('width')) * scale);
  const height = Math.round(Number(root.getAttribute('height')) * scale);
  if (width < 1 || height < 1 || width > 16384 || height > 16384 || width * height > 16777216) {
    throw new Error('PNG dimensions must fit 16,384 pixels per side and 16,777,216 pixels in total.');
  }
  // Give the SVG its destination resolution before decoding, so lines and text rasterize at this scale.
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }));
  let result: Blob;
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    file.check();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('A 2D canvas is required to export PNG.');
    context.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The canvas could not encode PNG.');
    const buffer = await blob.arrayBuffer();
    result = pngFile(buffer, record, scale);
  } finally { URL.revokeObjectURL(url); }
  file.check();
  return result;
}
