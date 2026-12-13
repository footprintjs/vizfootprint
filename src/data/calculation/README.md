# Measure one value and compare it

Import from `vizfootprint/data`. Try [the runnable example](../../../examples/measure-data.mjs)
after building, or run it from an installed package on Node 22.16+ or 24.
The example compares two one-minute windows with 2 and 600,000 known readings.

## Who calculates

The host authorizes the source, snapshot, selection and time window. Bind each
adapter to rows already limited to that scope. The identifiers describe the
scope and check the reply. They confer no access and apply no filters.
A model may request a named metric. A host maps that name to a trusted query
and supplies only the engines permitted for this viewer.

```ts
import { calculateMeasure, DEFAULT_ENGINE_THRESHOLDS, sqlMeasureAdapter } from 'vizfootprint/data';

const result = await calculateMeasure(query, {
  stats: { rowCountEstimate: 1_000_000 },
  thresholds: { ...DEFAULT_ENGINE_THRESHOLDS, maxWasmRows: 500_000 },
  adapters: { server: sqlMeasureAdapter(connection, query, 'authorized_window') },
  signal,
});
```

Here the service runs the query. The ceiling of 500,000 is the example host's
choice. The library imports no database driver. In a browser, use an adapter
whose `calculate(query, signal)` sends a named request to the service. Recheck
access and resolve the actual view there. Keep SQL, raw records and credentials
on the service. A custom adapter returns exactly `{query, rows, known, value}`.
The host is responsible for those counts and for honoring cancellation.

## Choosing an engine

Automatic routing uses [chooseEngine](../chooseEngine.ts) once. Provide estimates
before fetching data. Defer opening a file or connection until its adapter's
`calculate` runs if it would otherwise load unneeded data.

| Condition | First eligible engine |
| --- | --- |
| At or below 300,000 rows and inside the memory byte limit | memory |
| Above either memory limit and within both local SQL limits | wasm |
| Above either local SQL limit, or no usable estimate | server |

Only the memory row threshold is finite by default. Set byte budgets and the
WASM ceiling for your deployment. At least one supplied estimate must have a
corresponding finite memory budget. Supply a conservative row bound
as well when row count matters. Estimates are routing hints. Enforce actual
limits and authorization at the source.

A missing adapter can promote to a larger eligible engine. An explicit
`engine` pins exactly that engine, bypassing automatic sizing. A rejected
read, cancellation or invalid reply ends the request. There is no automatic
retry through a different engine. This API leaves dashboard routing unchanged.

## Adapter choices and results

- `profileMeasureAdapter(provider, query)` uses the [profile scanner](../profile/README.md).
  It checks the source, grain and field unit, then reads one projected field.
  The default scanner cap is one million rows. Use a Worker for substantial
  local scans.
- `sqlMeasureAdapter(connection, query, table)` issues one aggregate over a
  numeric SQLite or DuckDB view. Supply a single relation name. The host owns
  the connection and cancellation of a running query. Only the aggregate row
  crosses the connection. SQL and profile floats can differ by rounding.
- Use `min`, `max`, `sum` or `mean` for numeric samples. For an existing
  statistic such as one precomputed P95, use `value`. More than one row is
  refused in that mode. Calculate a population percentile at the source with
  an explicit method. Averaging percentiles changes the question.

Built-in adapters limit samples and totals used for sums and means to the
safe integer range, including when the operation is an average. Floating
results may round. SQL uses integral totals for whole samples, and a conservative
roundoff check can refuse a mixed-sign sum near zero. Both built-in adapters
refuse a nonzero total whose mean rounds to zero. Use a host-specific decimal
adapter for precision-sensitive sources and return only representable values.

The result includes the chosen engine, frozen query, row count, known count
and finite number or `null`. Missing values stay out of the denominator.
Pass that evidence to the assistant and render the numbers from the result.

`compareMeasures(current, baseline)` checks metric, source ID, unit, grain and
statistic. Different selections require one snapshot and matching windows.
One selection requires an earlier, non-overlapping window of equal duration.
Windows use UTC epoch milliseconds and exclude the end. The difference is
current minus baseline. A missing reading, zero baseline or negative baseline
carries an explicit reason for unavailable fields. A historical change alone
does not establish an anomaly.
