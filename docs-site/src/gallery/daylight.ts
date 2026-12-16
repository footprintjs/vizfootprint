/** Hours of daylight on the 21st of a month (0 is January), worked out from the latitude alone. */
export function daylight(latitude: number, month: number) {
  const day = month * 30.44 + 21;
  const sun = (-23.44 * Math.PI) / 180 * Math.cos(((2 * Math.PI) / 365.25) * (day + 10));
  const half = Math.acos(Math.max(-1, Math.min(1, -Math.tan((latitude * Math.PI) / 180) * Math.tan(sun))));
  return Math.round((24 / Math.PI) * half * 10) / 10;
}

const SHORT = [58, 48, 140];
const EVEN = [236, 233, 240];
const LONG = [244, 170, 20];
/** Days of twelve hours are pale. Shorter ones go to a dark sky, longer ones to a bright one. */
export function shade(hours: number) {
  const far = Math.min(1, Math.abs(hours - 12) / 6);
  return `rgb(${EVEN.map((c, i) => Math.round(c + ((hours < 12 ? SHORT : LONG)[i]! - c) * far)).join(' ')})`;
}
export const LEGEND: readonly (readonly [hours: number, label: string])[] = [[6, '6 or less'], [9, '9'], [12, '12 hours'], [15, '15'], [18, '18 or more']];
