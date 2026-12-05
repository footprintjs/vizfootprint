# Shared test deadline

Start one deadline before setting up a multi-case workload. Pass a function to `run` so admission precedes the call. A pending call rejects when the time expires, and subsequent calls fail before entering. Use `remaining` at synchronous work boundaries and dispose of the timer during teardown. A resource owner can listen to the abort signal to stop work already in flight.

The deadline tests cover admission, pending waits and late results. The browser tests exercise ownership when a page stalls or a launch finishes late.
