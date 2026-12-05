# Table header sorting

`useTableSort.ts` owns the header cycle. A standalone table draws its local order. A bound table draws the order supplied by the host and uses outstanding requests to interpret subsequent gestures. A frame matching the last request closes the sequence. An intermediate match consumes the prefix through that order. A frame outside the sequence resets the cycle to the supplied order. A saved table without a writer exposes the column name and its sort direction.

The [renderer wiring](../../contract/arrangement/README.md) shows how the host records each request. [The component](../VizTable.tsx) orders rows and draws the headers.
