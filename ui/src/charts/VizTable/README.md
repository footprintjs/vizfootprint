# Table header sorting

`useTableSort.ts` owns the header cycle. A standalone table draws its local order. A bound table draws the order supplied by the host and uses outstanding requests to interpret subsequent gestures. A frame matching the last request closes the sequence. An intermediate match consumes the prefix through that order. A frame outside the sequence resets the cycle to the supplied order. A saved table without a writer exposes the column name and its sort direction.

The [renderer wiring](../../contract/arrangement/README.md) shows how the host records each request. [The component](../VizTable.tsx) orders rows and draws the headers.

A header uses the memory provider’s cell order. For example, after switching a numeric column to descending, its blank rows still come last. A table showing a saved order it cannot apply describes the reason alongside the rows and associates it with the table for screen readers.

A saved sort may refer to a hidden column. The table still sorts if any supplied row carries that field, even when individual values are blank. An ID-only projection that omits the saved field from every row keeps its supplied order and explains why.
