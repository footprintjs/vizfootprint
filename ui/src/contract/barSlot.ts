/**
 * THE CHANNEL A BAR'S SLOTS ARE BOUND ON, one owner: `category`, as a bar is
 * declared, or `x` where the definition bound its x instead (a layer declared
 * `channels: ['x', 'y']`). The bar reads its slots from it, and its adapter's
 * facts name it as the bar's x, so the axis the frame draws is the column the
 * bars stand on.
 */
export function barSlotChannel(encodings: Readonly<Record<string, string>>): 'category' | 'x' {
  return encodings['category'] === undefined && encodings['x'] !== undefined ? 'x' : 'category';
}
