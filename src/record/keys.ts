/** A table's name inside a key. The colon ends it there, so one in the name is written as `%3A`, and the sign that does this as `%25`. */
const part = (table: string): string => table.replace(/[%:]/g, encodeURIComponent);

/** What every key of a column of this table begins with. */
export const columnsOf = (table: string): string => `column:${part(table)}:`;

/** The key of a column that a calculation made on a table. */
export const columnKey = (table: string, name: string): string => `${columnsOf(table)}${name}`;

/** The key of a table whose rows a calculation made. */
export const tableKey = (name: string): string => `table:${name}`;
