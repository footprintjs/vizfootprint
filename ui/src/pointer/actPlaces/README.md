# Field changes, sorts and row picks

Pass the mounted view or layer to the pointer’s view lookup. In its `fieldControls`, list the channels with an interactive field picker (for example, `x` on a scatter; a bar's is the channel its slots are bound on, `category` or `x`). A host’s own control is found the same way: a `<button data-axis-channel="x">`, or any element with `role="button"` and that attribute, inside the view. In `sortableHeaders`, list columns with a live sort control. The pointer checks the actual element inside the view and uses the new field or sort direction in its words. One binding or one sort key has one control. A hidden header or read-only table cannot receive a press.

Set `rowField` to the column whose values identify marks on that view’s locate port. A pick of up to five distinct keys visits each place in request order. A table can reveal each row before the pointer measures it. After the visits the pointer measures the visited rows again and lights them together under the summary. The recorded pick lands once, subject to the host’s landing policy.

With no glide (reduced motion, or no frames) a visit is only a highlight, and the next one would replace it. So a pick of several rows with no glide, and any pick of more than five rows, is measured at the current scroll position and every visible place is lit together. A custom stage can implement `highlightMany(boxes, words)` to draw these rings. Without it an animated pick still visits the rows. Its closing summary reports how many it pressed and zero rows lit together. The host’s landing policy applies to the gestures it performed. The words never count more rows than the picture lights: the summary counts every missing row and names up to five. A pick is announced once, by its summary. A refusal or stop during a sequence does not commit a partial selection.

A sort that is not one `{ field, dir }` with `dir` `asc` or `desc` has no place: `placementOf` answers `no-place-known` for an act a host did not prepare.

Start in `controls.ts` for element locators and `rows.ts` for the row sequence. The pointer’s usual play owns each gesture and the lifetime of the whole act.
