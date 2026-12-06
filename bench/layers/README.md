# Layer render timing

Times the first render of 10,000 points through the four doors the layer port (`ui/src/contract/layers/`) touches: a scatter and a line on their single-mark renderers, and a point layer and a line layer on the frame (`layeredRenderer`). One fresh mount per sample, one warm-up per case, nine samples in rotating order, the median reported. It runs in jsdom, so it compares one commit with another on one machine; it is not a browser frame time.

Run it on purpose, never in the suite (its work grows with the point count):

```sh
npm run bench:layers   # prints the result and writes bench/layers/last-run.json (not checked in)
```

To compare two commits, run it on each on the same machine and compare the medians.
