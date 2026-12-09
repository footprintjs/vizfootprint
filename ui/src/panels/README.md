# Dashboard panels

Panels render the session view an application supplies. [ReadinessPanel](ReadinessPanel.tsx), for example, lists declared analyses, explains a minimum it cannot check and offers a run button for a ready analysis when the caller supplies `onAnalyze`.

```tsx
import { ReadinessPanel } from 'vizfootprint-ui';

<ReadinessPanel analyses={state.readiness} onAnalyze={runAnalysis} />
```

- [CommitLog](CommitLog.tsx), [FdrLedger](FdrLedger.tsx) and [GapsPanel](GapsPanel.tsx) show history, decision evidence and reported gaps. The ledger prints each p through the library's one formatter ([format](format.ts) · `pValueWords`), so a p below 0.0001 reads `p < 0.0001`, never `0.0000`.
- A commit's words are not written here. [format](format.ts) reads them from the library's one owner (`vizfootprint/session` · `commitWords`, `src/session/orderedHistory/sentence/`), which the history reader's sentence also uses, so the commit log and a reader of the record print the same words for every commit ([CommitLog.sentence.test.tsx](CommitLog.sentence.test.tsx) holds both doors to it).
- [SelectionChips](SelectionChips.tsx) describes active selections. A host that points at its controls finds a chip's remove button by `data-vzf="selection-clear"` inside the chip's `data-view`, and the clear-all button by `data-vzf="selection-clear-all"` (the other desk hooks are listed in [the locate guide](../charts/locate/README.md#desk-controls-a-host-may-point-at)). [SavedSelections](SavedSelections.tsx) shows named selections.
- [ProseText](ProseText.tsx) renders the author's text with its references. [PhraseLink](PhraseLink.tsx) renders a cited span (and, given `linked`, wears the hover voice, look and words of a linked phrase — `../linkedPhrases/README.md`; `ProseText` passes it when handed `linking`), [phraseCheck](phraseCheck.ts) interprets the supplied status, and [reasonWords](reasonWords.ts) supplies explanations shared with readiness and the time bar.

The [panel index](index.ts) lists component and prop exports. The [adapter](../adapter/README.md) describes how the in-process and polled session readers populate their inputs.
