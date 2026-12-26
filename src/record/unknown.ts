import { escapeQuote as q } from '../name/quote.js';

/**
 * WHAT A RECORD CANNOT SAY OF A STEP, each thing in one sentence. A sentence says only what the log and the definition
 * show, and it never says that a step used nothing.
 */

const listed = (names: readonly string[]): string => names.map(q).join(', ');

// ── a calculation ─────────────────────────────────────────────────────────────

export const handedIn = 'The page handed in the rows of this calculation. No log carries rows, so nobody can say here where they came from.';

export const noTable = 'The commit of this calculation does not name the table that it read, so nobody can say here what it used or which columns it made.';

export const unreadable = 'With this definition, this version cannot read the record that this calculation ran. So nobody can say here which columns it read or made, or whether a pick narrowed its rows.';

export const olderCode = "This step ran the page's own code, and a version before 11.8.0 recorded it. Its commit does not say what the code read, which columns it made, or whether a pick narrowed its rows.";

/** …with the columns that steps before it made on that table, because it may have read them. `orPicked`: nor does its commit say whether the picks that reach that table left some of its rows out. */
export const code = (table: string, made: readonly string[], orPicked: boolean): string =>
  `This step ran the page's own code over table ${q(table)}. Its commit does not say which columns the code read, ${orPicked ? 'whether it read another table, or whether a pick narrowed its rows' : 'or whether it read another table'}.${made.length === 0 ? '' : ` Steps before it made these columns there: ${listed(made)}.`}`;

export const tableNotHere = (table: string): string => `The definition has no table ${q(table)}, and no step of this path made one.`;

export const tableMayBeMade = (table: string): string => `The definition has no table ${q(table)}. A step before this one may have made it: one of them does not say what it made.`;

export const tableMadeAgain = (table: string): string => `After the step that made table ${q(table)}, another one may have made it again: that one does not say what it made.`;

// ── a column ──────────────────────────────────────────────────────────────────

export const columnNotHere = (table: string, column: string): string => `As far as this definition and the steps before it say, table ${q(table)} has no column ${q(column)} at this step.`;

export const columnMayBeMade = (table: string, column: string): string =>
  `The definition does not name column ${q(column)} of table ${q(table)}. A step before this one may have made it: one of them does not say which columns it made.`;

export const columnMadeAgain = (table: string, column: string): string =>
  `After the step that made column ${q(column)} of table ${q(table)}, another one may have made it again: that one does not say which columns it made.`;

export const pickMayReach = (viewId: string, table: string, column: string): string =>
  `The pick on ${q(viewId)} is on column ${q(column)}. Neither the definition nor the steps say whether table ${q(table)} has a column of that name, so nobody can say here whether the pick narrowed its rows.`;

export const pickOnNothing = (viewId: string, table: string, column: string): string =>
  `The pick on ${q(viewId)} is on column ${q(column)}. As far as this definition and the steps before it say, table ${q(table)} has no such column at this step, so nobody can say here whether the pick narrowed its rows.`;

// ── a chart ───────────────────────────────────────────────────────────────────

export const chartNotHere = (viewId: string): string => `The definition has no chart ${q(viewId)}, and this step is about it.`;

export const pickNotHere = (viewId: string): string => `The definition has no chart ${q(viewId)}, so a session does not count this step.`;

export const nameKept = (field: string): string => `A session keeps the name ${q(field)} for itself, so it does not count this step.`;

// ── words that name a step ────────────────────────────────────────────────────

export const notOnPath = (commitId: string): string => `It names commit ${q(commitId)}, which is no earlier step of this path.`;

export const leavesNothing = (commitId: string): string => `It names commit ${q(commitId)}. That step changed nothing that this record holds, so the way back does not lead to it.`;

export const overwritten = (commitId: string): string => `It names commit ${q(commitId)}. Later steps have set or cleared all that this record holds of it, so the way back does not lead to it.`;

/** …and a number of rows that words state of the step they name, under the picks that were in force there. */
export const pickThen = (commitId: string, viewId: string): string =>
  `It states a number of rows at commit ${q(commitId)}. Later steps have set or cleared the pick on ${q(viewId)} that was in force there, so the way back does not lead to it.`;

export const rowsThen = (commitId: string, table: string): string =>
  `It states a number of rows of table ${q(table)} at commit ${q(commitId)}. A later step made the rows of that table, so the way back does not lead to what was there.`;

export const savedSelection = (id: string): string => `It names the saved selection ${q(id)}. Saved selections are kept beside the log.`;

export const bookmarkOpen = (id: string): string => `It names the bookmark ${q(id)}, and its commit does not say at which step the bookmark stood.`;

// ── what words were written against ───────────────────────────────────────────

export const otherPick = (viewId: string): string => `It was written against a pick on ${q(viewId)} that is not the one in force at this step.`;

export const otherAxis = (channel: string, column: string): string => `It was written against ${q(column)} on ${q(channel)}, and that is not the column there at this step.`;

export const axisBrought = (channel: string, column: string, other: string): string =>
  `It was written against ${q(column)} on ${q(channel)}, the chart's own column there. A link brings it ${q(other)} from another chart, and no step says whether the chart took that one.`;

export const otherWords = "It is a person's edit of other words, and nothing shows that those stand there at this step.";

export const neverRan = (analysisId: string): string => `It was written against the calculation ${q(analysisId)}, which no step of this path had run.`;
