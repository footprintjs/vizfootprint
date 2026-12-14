import { mapPicture } from './geo/picture.mjs';
import { graduates, years, fields, graduateSource } from './graduates.mjs';
import { schools, sectors, schoolSource } from './schools.mjs';

export const format = n => n.toLocaleString('en-US');
export const percent = (n, total) => (100 * n / total).toFixed(1) + '%';
export const categories = {
  schools: { students: 'Students', teachers: 'Teachers', schools: 'Schools' },
  graduates: { total: 'All graduates', female: 'Female graduates', male: 'Male graduates' },
};
export const initial = tab => ({
  tab, field: 'all', cursor: 0, extra: null, metric: tab === 'map' ? 'institutions' : tab === 'schools' ? 'students' : 'total', selected: null,
});

// A new population or approved panel needs a fresh description, even when
// the chart IDs and local revision numbers happen to match.
export const screenVersion = ({ tab, metric, field, extra }, layout = 'base') =>
  ['education-1', tab, metric, field, extra ?? '', layout].join('/');

// Layout comes from the host's panel and map controls, independently of
// the registry. A compact screen really can display just the primary bars.
export function expectedViews(state, layout) {
  if (layout === 'extra' && state.extra) return ['comparison', 'extra'];
  if (layout === 'map' && state.tab === 'map') return ['comparison', 'emirate-map'];
  if (layout === 'compact' && (state.extra || state.tab === 'map')) return ['comparison'];
  if (state.tab !== 'map' && layout === (state.extra ? 'original' : 'base')) return ['comparison'];
  throw RangeError('Unexpected chart layout');
}

export function picture({ tab, metric, field, selected }) {
  if (tab === 'map') return mapPicture(selected);
  const school = tab === 'schools';
  const keys = categories[tab];
  if (!Object.hasOwn(keys, metric)) throw RangeError('Unknown measure');
  const year = Number(selected ?? years.at(-1));
  const values = school ? schools(selected ?? 'all') : graduates(year, field);
  const name = school ? selected ?? 'Both sectors' : String(year);
  const subject = school ? 'All UAE schools' : fields.find(f => f.id === field)?.name ?? 'All fields of study';
  const label = keys[metric];
  const rows = school ?
    sectors.map(row => ({ category: row.sector, count: row[metric] })) :
    years.map(y => ({ category: String(y), count: graduates(y, field)[metric] }));
  return {
    school, name, label, keys, metric, subject, selected, values, rows, field, year,
    fieldName: school ? 'Sector' : 'Year',
    title: school ? label + ' by sector' : label + ' by year',
    source: school ? schoolSource : graduateSource,
    scope: school ? 'Ministry of Higher Education and Scientific Research · School Explorer' :
      'Federal Competitiveness and Statistics Centre · UAE.Stat · New higher education graduates',
    caveat: school ? 'The page does not specify an academic year. These figures are a snapshot.' :
      'Annual national counts for 2020–2024. These figures count new graduates, not enrolments.',
  };
}
