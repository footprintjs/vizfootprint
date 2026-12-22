# bench/network-picture: what one picture of a network costs

    npm run bench:network-picture                 # writes results.json and table.md here
    node bench/network-picture/run.mjs <folder>   # or the report anywhere else

[`networkPicture`](../../src/network/picture/README.md) is made when places, sizes or edges change, and asked at every pointer move and key press. So the bench times both: the picture with straight lines and with lines going around, then the first question at a point (it builds the search indexes), a later one, and a key.

The network is random from one seed: boxes of 120 by 40 px strewn over a square that gives each one 240 by 160 px, and edges between any two of them. No layout made it, so many boxes overlap and most lines are long and cross many boxes. That is the hard case for going around. A real map with a layout has shorter lines.

Quote a number from [table.md](table.md) only, with its commit. The first row is a control: a block of 40 ms must read as 40 ms. A later question and a key are the mean of 500 different ones in each run. The second table says how much of the picture could be shown, so that a fast run that drew nothing cannot pass for a good one.

The numbers belong to the computer that ran them. `NETWORK_BENCH_REPS` sets the number of runs (default 25). The work of going around is also held by a test that counts and does not time: [around.test.ts](../../src/network/picture/around.test.ts) checks that nodes far away from a line are not looked at.
