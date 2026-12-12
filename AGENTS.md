# VizFootprint agent index

Start with the [Viz skill](skills/vizfootprint/SKILL.md). Follow the one link that fits the task. See [imports and source guides](src/library.md) for the owner of each capability. Keep framework adapters outside chart and session code.

When changing a behavior, keep the helper, its focused test and the relevant example together. Run the changed tests and check the example from an installed package. The complete release checks live in [checks.yml](https://github.com/footprintjs/vizfootprint/blob/main/.github/workflows/checks.yml).
