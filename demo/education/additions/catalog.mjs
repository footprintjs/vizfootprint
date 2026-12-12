import { dashboardChartTools } from 'vizfootprint/dashboard-charts';
import { mapPicture } from '../geo/picture.mjs';
import { fields, graduates, years } from '../graduates.mjs';
import { sectors } from '../schools.mjs';

const ids = {
  schools: 'students-per-teacher',
  graduates: 'graduates-by-gender',
  map: 'institution-share',
};

export function extraChartId(tab) {
  if (typeof tab !== 'string' || !Object.hasOwn(ids, tab)) throw new RangeError('Unknown education tab');
  return ids[tab];
}

// A focused bar or measure does not narrow the peer comparison. Only the
// chosen field of study changes the population of a graduate comparison.
function comparison(tab, field) {
  if (tab === 'graduates') {
    const subject = field === 'all' ? 'All fields' : fields.find(item => item.id === field)?.short;
    if (!subject) throw new RangeError('Unknown field of study');
    return {
      title: subject + ' · Female and male graduates',
      category: { field: 'year', label: 'Year' },
      group: { field: 'gender', label: 'Gender' },
      measure: { field: 'count', label: 'Graduates', unit: 'people' },
      rows: years.flatMap(year => {
        const { female, male } = graduates(year, field);
        return [
          { year: String(year), gender: 'Female', count: female },
          { year: String(year), gender: 'Male', count: male },
        ];
      }),
    };
  }
  if (tab === 'map') {
    const { rows, values } = mapPicture(null);
    const total = values.institutions;
    return {
      title: 'Share of all ' + total + ' institutions',
      category: { field: 'emirate', label: 'Emirate' },
      measure: { field: 'share', label: 'Share of all listings', unit: '%' },
      rows: rows.map(({ category, count }) => ({ emirate: category, share: 100 * count / total })),
    };
  }
  return {
    title: 'Students per teacher by sector',
    category: { field: 'sector', label: 'Sector' },
    measure: { field: 'ratio', label: 'Ratio', unit: 'students per teacher' },
    rows: sectors.map(({ sector, students, teachers }) => ({ sector, ratio: students / teachers })),
  };
}

// One port per dashboard snapshot. The caller retires it whenever the view
// changes and checks the revision again at the actual layout write.
export function extraChartPort(state, commit = () => false, current = () => true) {
  const { tab, field, cursor, extra } = state;
  const id = extraChartId(tab);
  if (extra !== undefined && extra !== null && extra !== id) throw new RangeError('Unknown chart for this tab');
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new RangeError('Invalid dashboard cursor');
  const { rows, ...recipe } = comparison(tab, field);
  return dashboardChartTools({
    names: 'api-safe',
    recipes: [{ id, goal: 'compare', aggregate: 'observed', ...recipe }],
    current: () => current() === true && state.cursor === cursor ? {
      revision: String(cursor),
      visible: extra ? [extra] : [],
      rowsFor: requested => requested === id ? rows : undefined,
    } : undefined,
    commit,
  });
}
