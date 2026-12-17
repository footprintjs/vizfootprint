/** A window's default size (placeholder): a page a grid can hold without holding the table. */
export const VIEW_QUERY_DEFAULT_LIMIT = 200;

/**
 * The most cells `countRows` reads back to judge a column on an engine that does not run SQL (the memory engine,
 * where a NaN or an invalid Date stays in the row and no clause can name it). A hover is asked often: past this
 * many rows under the view's clauses the column is not judged (`notJudged: 'over-limit'`, with the words), never
 * read in part. An engine that runs SQL is asked two counts instead and reads no cell: the landing writes NaN and
 * an invalid Date as NULL there (`../../../data/landing.ts`), so its IS NULL count is the rule.
 */
export const COUNT_ROWS_READ_LIMIT = 100_000;
