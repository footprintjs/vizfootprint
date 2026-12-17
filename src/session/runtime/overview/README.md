# Describe a session

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Read](read.ts) assembles a snapshot of the current session.
[Build](build.ts) projects it for the caller. [History](history.ts)
supplies commits, gaps and bookmarks.

[Voice facts](voice.ts) describe how selections reach other views.
A picture with no row binding cannot supply a filter.

Run `npm test -- src/session/runtime/overview/pictureVoice.session.test.ts` to check pictures without table rows.
