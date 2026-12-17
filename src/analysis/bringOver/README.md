# Columns from related tables

[columns.ts](columns.ts) indexes the related table once per key and follows each join in original row order. [validate.ts](validate.ts) checks table references, missing columns and duplicate keys. [analysis.ts](analysis.ts) runs that work through FootPrintJS.

The row test in `columns.test.ts` distinguishes zero values from missing endpoints. `../bringOver.test.ts` checks the full analysis.
