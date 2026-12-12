// UAE.Stat, Federal Competitiveness and Statistics Centre, FCSA:DF_HE_GRADUATES(2.3.0).
// National new higher education graduates, persons per year by field and gender.
// The catalogue lists 23 February 2026 as the update date. This snapshot covers
// 2020–2024 only. No emirate, individual programme or enrolment breakdown.
export const graduateSource = 'https://uaestat.fcsc.gov.ae/vis?df%5Bag%5D=FCSA&df%5Bds%5D=FCSC-RDS&df%5Bid%5D=DF_HE_GRADUATES&df%5Bvs%5D=2.3.0&fc=FCSC+-+Statistical+Hierarchy&fs%5B0%5D=FCSC+-+Statistical+Hierarchy%2C0%7CICT%23BUS_IT%23&lc=en&pg=0&snb=3&to%5BTIME%5D=false';
export const years = Object.freeze([2020, 2021, 2022, 2023, 2024]);

// Field ID, published label, chart label and [male, female] pairs in year order.
// Compute totals from these pairs to avoid counting the published totals twice.
const rows = [
  ['education', 'Education', 'Education',
    [[240, 1199], [479, 1402], [658, 1667], [626, 1391], [685, 1883]]],
  ['arts', 'Arts and humanities', 'Arts & humanities',
    [[937, 2276], [819, 2006], [653, 1786], [760, 2342], [755, 2498]]],
  ['social', 'Social sciences, journalism, and information', 'Social sciences',
    [[2380, 2380], [2126, 2415], [1801, 2523], [1951, 3468], [2004, 3619]]],
  ['business', 'Business, administration, and law', 'Business & law',
    [[12812, 8412], [13666, 8033], [13111, 9063], [12999, 10688], [13713, 11830]]],
  ['science', 'Natural sciences, mathematics, and statistics', 'Science & maths',
    [[575, 713], [720, 767], [727, 960], [677, 1144], [749, 1278]]],
  ['ict', 'Information and communication technologies', 'ICT',
    [[1738, 1477], [2392, 1792], [2827, 2327], [2569, 2336], [3105, 3019]]],
  ['engineering', 'Engineering, manufacturing, and construction', 'Engineering',
    [[7556, 5283], [9312, 4276], [9054, 5285], [9042, 6868], [9660, 7357]]],
  ['agriculture', 'Agriculture, forestry, fisheries, and veterinary', 'Agriculture',
    [[42, 121], [164, 164], [285, 210], [274, 154], [298, 225]]],
  ['health', 'Health and welfare', 'Health & welfare',
    [[1192, 2710], [1265, 2825], [1183, 3097], [1065, 3341], [1200, 3925]]],
  ['services', 'Services', 'Services',
    [[148, 129], [374, 416], [595, 710], [361, 464], [509, 729]]],
];

export const fields = Object.freeze(rows.map(([id, name, short]) => Object.freeze({ id, name, short })));

export function graduates(year, fieldId = 'all') {
  const index = years.indexOf(year);
  if (index < 0) throw new RangeError('Unknown graduation year');
  const selected = fieldId === 'all' ? rows : rows.filter(([id]) => id === fieldId);
  if (!selected.length) throw new RangeError('Unknown field of study');
  let male = 0;
  let female = 0;
  for (const [, , , counts] of selected) {
    const [men, women] = counts[index];
    male += men;
    female += women;
  }
  return { male, female, total: male + female };
}
