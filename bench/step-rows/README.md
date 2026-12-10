# Step-phrase read timing

Times what a note of 20 step phrases costs over a made-up 100,000-row table: twenty commits each select one group of 100 rows, and one note cites all twenty (`ui/src/linkedPhrases/README.md`, "What a phrase lights"). It times the round of reads (the note mounted until every phrase's rows are in, one `rowsAt` per cited moment) and 1,000 pointer enters and leaves across the phrases, and counts the session reads in each: the law is one read per cited moment and none per pointer move. The first round on a fresh session is reported alone, then five samples, the median reported. It runs in jsdom, so it compares one commit with another on one machine; it is not a browser frame time.

Run it on purpose, never in the suite (its work grows with the row count):

```sh
npm run bench:step-rows   # prints the result and writes bench/step-rows/last-run.json (not checked in)
```
