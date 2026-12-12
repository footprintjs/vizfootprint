import { picture, categories } from '../measurements.mjs';
import { institutions } from '../geo/institutions.mjs';
import { barLabel, location } from '../geo/picture.mjs';
import { fields, graduates } from '../graduates.mjs';
import { sectors } from '../schools.mjs';

const invalid = () => { throw new RangeError('Chart mismatch'); };
const round = value => Number(value.toFixed(2));

// Recompute every measurement from the public dataset. Never trust arbitrary
// browser-supplied tool results, instructions, mark handles or chart titles.
export function verify({ state, bars }) {
  const { tab, field, metric, selected, cursor } = state ?? {};
  if (typeof metric !== 'string' || !['schools','graduates','map'].includes(tab) || !Number.isSafeInteger(cursor) || cursor < 0 ||
      !(field === 'all' || (tab === 'graduates' && fields.some(f => f.id === field))) ||
      !(tab === 'map' ? metric === 'institutions' : Object.hasOwn(categories[tab], metric))) invalid();
  const data = picture({ tab, field, metric, selected });
  const focus = data.map && selected ? barLabel(selected) : selected;
  if (focus !== null && !data.rows.some(row => row.category === focus)) invalid();
  if (!Array.isArray(bars) || data.rows.length !== bars.length) invalid();
  const rows = data.rows.map(({ category, count }, i) => {
    const item = bars[i];
    if (item?.label !== category || item.measure !== count || item.selected !== (focus === category)) invalid();
    return { bar: category, count, ...(data.map ? { area: location(category) } : {}) };
  });
  const title = data.title + ' · ' + data.subject;
  const context = { title, dimension: data.fieldName, unit: data.label, selection: focus, bars: rows, scope: data.caveat };
  if (data.map || data.school) {
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    context.total = total;
    if (data.school) context.sectors = sectors.map(s => ({ ...s, studentsPerTeacher: round(s.students / s.teachers) }));
    else {
      context.mapped = data.values.located;
      context.unspecified = data.values.unknown;
      context.selectedInstitutions = selected ? institutions[selected] : undefined;
    }
  } else {
    context.breakdownYear = data.year;
    context.breakdownByField = Object.fromEntries(fields.map(f => [f.short, graduates(data.year, f.id)[metric]]));
    context.yearValues = rows.map(r => graduates(Number(r.bar), field));
  }
  return context;
}
