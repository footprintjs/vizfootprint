/** CSS normally resolves transparent colours to rgba(). Also recognize the
 * original SVG hex notation and the slash alpha used by newer colour spaces. */
function ink(value: string) {
  if (/^(?:none|transparent|#[\da-f]{3}0|#[\da-f]{6}00)$/i.test(value)) return false;
  const alpha = /(?:^(?:rgba?|hsla?)\((?:[^,()]+,){3}|\/)\s*([+\-.\d%e]+)\s*\)$/i.exec(value);
  return !alpha || parseFloat(alpha[1]!) > 0;
}

/** A laid-out SVG mark may be only a transparent hit target. SVG defaults to
 * a solid fill and no stroke. Either paint can carry a visible mark. */
export function painted(element: Element): boolean {
  const style = getComputedStyle(element);
  const read = (name: string) => (style.getPropertyValue(name) || element.getAttribute(name) || '').trim();
  if (parseFloat(read('opacity')) === 0) return false;
  if (ink(read('fill')) && parseFloat(read('fill-opacity')) !== 0) return true;
  const stroke = read('stroke');
  return !!stroke && ink(stroke) && parseFloat(read('stroke-opacity')) !== 0 && parseFloat(read('stroke-width')) !== 0;
}
