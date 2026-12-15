import { institutions } from './institutions.mjs';

export const unspecified = 'Not specified';
const short = { 'Ras Al Khaimah': 'RAK', 'Umm Al Quwain': 'UAQ', [unspecified]: 'Unlisted' };
const keys = Object.keys(institutions);
export const barLabel = name => short[name] ?? name;
export const location = label => keys.find(name => barLabel(name) === label);
export const groupLabel = names => names.length > 2 ? names.length + ' groups' : names.join(' + ');

// Keep full directory keys in saved selections. Use the same validation
// for newly decoded gestures and for the independent server read.
function checked(names) {
  if (!Array.isArray(names) || !names.length || names.length > keys.length ||
      new Set(names).size !== names.length || !names.every(name => keys.includes(name))) {
    throw RangeError('Unknown emirate');
  }
  return names;
}

export function areas(selected) {
  if (selected === null) return [];
  if (typeof selected === 'string') return checked([selected]);
  if (Object.keys(selected ?? {}).some(key => key !== 'values')) throw RangeError('Invalid area match');
  return checked(selected?.values);
}

export const regions = selected => areas(selected).filter(name => name !== unspecified);

export function areaChoice({ encoding, rawValue }, { map = false, previous = null } = {}) {
  const decode = map ? name => name : location;
  const names = [];
  if (encoding.kind === 'match') {
    if (rawValue !== null) {
      if (!Array.isArray(rawValue?.values) || !rawValue.values.length || rawValue.exclude) {
        throw RangeError('Invalid area match');
      }
      names.push(...rawValue.values.map(decode));
    }
    // The map toggles only the known regions. A modified click there
    // must not silently discard a separate choice of the Unlisted bar.
    if (map && areas(previous).includes(unspecified)) names.push(unspecified);
  } else if (encoding.kind === 'point') {
    if (rawValue !== null) names.push(decode(rawValue));
  } else throw RangeError('Invalid area selection');
  if (!names.length) return null;
  checked(names);
  return names.length === 1 ? names[0] : { values: names };
}
