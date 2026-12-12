// School Explorer on the Ministry page. The page date is not a school year.
export const schoolSource = 'https://www.mohesr.gov.ae/EN/OpenData/Pages/home.aspx';
export const sectors = [
  { sector: 'Public', students: 287725, teachers: 23146, schools: 639 },
  { sector: 'Private', students: 793295, teachers: 46870, schools: 580 },
];

export function schools(sector = 'all') {
  const rows = sectors.filter(row => sector === 'all' || sector === row.sector);
  if (!rows.length) throw RangeError('Unknown school sector');
  const sum = key => rows.reduce((value, row) => value + row[key], 0);
  return { students: sum('students'), teachers: sum('teachers'), schools: sum('schools') };
}
