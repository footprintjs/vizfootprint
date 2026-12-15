// Hit an actual polygon. Its bounding-box centre can be at sea.
export function inside(region) {
  return region.evaluate(shape => {
    const bounds = shape.getBoundingClientRect();
    for (let y = Math.ceil(bounds.top); y < bounds.bottom; y += 2) {
      for (let x = Math.ceil(bounds.left); x < bounds.right; x += 2) {
        if (document.elementFromPoint(x, y) === shape) return { x, y };
      }
    }
    throw Error('No visible point on ' + shape.dataset.region);
  });
}
