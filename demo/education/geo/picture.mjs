import { institutions, mapSource } from './institutions.mjs';
import { areas, barLabel, groupLabel, unspecified } from './selection.mjs';
export { unspecified, barLabel, location } from './selection.mjs';

export function mapPicture(selected) {
  const names = areas(selected);
  const count = names.reduce((sum, area) => sum + institutions[area].length, 0);
  const rows = Object.entries(institutions).map(([name, list]) => ({ region: name, category: barLabel(name), count: list.length }));
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const unknown = institutions[unspecified].length;
  return {
    map: true, selected, names, count, field: 'all', metric: 'institutions', school: false,
    name: groupLabel(names) || 'All emirates',
    label: 'Institutions', fieldName: 'Emirate', subject: 'Higher education · Oct 2026',
    title: 'Institutions by emirate', source: mapSource, rows,
    scope: 'Ministry · Geospatial dashboard',
    caveat: 'RAK = Ras Al Khaimah · UAQ = Umm Al Quwain · Unlisted = emirate not specified.',
    values: { institutions: total, located: total - unknown, unknown },
    keys: { institutions: 'All institutions', located: 'Emirate known', unknown: 'Location unknown' },
  };
}
