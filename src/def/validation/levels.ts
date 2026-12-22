/**
 * WHAT A ROW IS INSIDE OF, AS THE DEFINITION SAYS IT: `levels` and `boxRows` of
 * one table, judged beside its `key`. A column that the definition cannot vouch
 * for, because the table declares no columns, is judged where the key is:
 * `../build/lint.ts` · `lintData`. The law is in `../README.md`, "Levels".
 */
const isName = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

export function validateLevels(table: string, src: Readonly<Record<string, unknown>>, declared: ReadonlySet<string> | undefined, problems: string[]): void {
  const { levels, boxRows, key } = src;
  const where = `data["${table}"]`;
  if (boxRows !== undefined && typeof boxRows !== 'boolean') problems.push(`${where}.boxRows must be true or false`);
  if (levels === undefined) {
    if (boxRows === true) problems.push(`${where}.boxRows needs ${where}.levels: a row can only stand for a box when the columns that make the boxes are named; name them, or leave boxRows out`);
    return;
  }
  if (!Array.isArray(levels) || levels.length === 0 || !levels.every(isName)) {
    problems.push(`${where}.levels must be a list of at least one column name, outermost first, such as ["area", "dept"]; without levels, leave it out`);
    return;
  }
  if (key === undefined) problems.push(`${where}.levels needs ${where}.key: levels say what each row is inside of, so name the column that identifies a row`);
  const named = new Set(levels);
  if (named.size === 1 && named.has(key as string)) {
    problems.push(`${where}.levels names only the key "${String(key)}", and a row is not inside itself; name the columns that say what a row is inside of, or leave out both levels and boxRows`);
    return;
  }
  for (const level of named) {
    if (levels.indexOf(level) !== levels.lastIndexOf(level)) problems.push(`${where}.levels names "${level}" more than once; name each column once, outermost first`);
    else if (level === key) problems.push(`${where}.levels names the key "${level}", and a row is not inside itself; take it out of levels, and set boxRows to true if the table has a row for each box`);
    else if (declared !== undefined && !declared.has(level)) problems.push(`${where}.levels "${level}" is not a declared column; declare it under columns, or take it out of levels`);
  }
}
