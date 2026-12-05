# Line-end labels

Set `lineRenderer({ endLabels: true })` to put a series name beside its last drawn end. The same option works on a stock line layer and on `<VizLine endLabels data={points} />`. Legend settings control the key independently.

The layout in `labels.tsx` uses the plotted runs and marker setting. With hidden dots, an isolated last point gives way to the last run with a drawn path. The existing scatter caption layout tries the right and then the left of each end within the plot. Earlier drawn series get first choice. A caption that cannot fit is omitted, and the chart’s accessible description retains the full name. Captions allow pointer gestures to pass through. Each line layer places its own captions.
