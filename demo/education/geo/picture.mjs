import { institutions, mapSource } from './institutions.mjs';
export const unspecified = 'Not specified';
const short = { 'Ras Al Khaimah': 'RAK', 'Umm Al Quwain': 'UAQ', [unspecified]: 'Unlisted' };
export const barLabel = name => short[name] ?? name;
export const location = label => Object.keys(institutions).find(name => barLabel(name) === label);

export function mapPicture(selected) {
  if (selected !== null && !Object.hasOwn(institutions, selected)) throw RangeError('Unknown emirate');
  const rows = Object.entries(institutions).map(([name, list]) => ({ region: name, category: barLabel(name), count: list.length }));
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const unknown = institutions[unspecified].length;
  return {
    map: true, selected, field: 'all', metric: 'institutions', school: false, name: selected ?? 'All emirates',
    label: 'Institutions', fieldName: 'Emirate', subject: 'Higher education · Oct 2026',
    title: 'Institutions by emirate', source: mapSource, rows,
    scope: 'Ministry · Geospatial dashboard',
    caveat: 'RAK = Ras Al Khaimah · UAQ = Umm Al Quwain · Unlisted = emirate not specified.',
    values: { institutions: total, located: total - unknown, unknown },
    keys: { institutions: 'All institutions', located: 'Emirate known', unknown: 'Location unknown' },
  };
}
