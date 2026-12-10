# Field changes, sorts and row picks

Pass the mounted view or layer to the pointer’s view lookup. In its `fieldControls`, list the channels with an interactive field picker (for example, `x` on a scatter or `category` on a bar). In `sortableHeaders`, list columns with a live sort control. The pointer checks the actual element inside the view and uses the new field or sort direction in its words. One binding or one sort key has one control. A hidden header or read-only table cannot receive a press.

Set `rowField` to the column whose values identify marks on that view’s locate port. A pick of up to five distinct keys visits each place in request order. A table can reveal each row before the pointer measures it. Reduced motion uses highlights. The recorded pick lands once, subject to the host’s landing policy.

For longer picks the pointer measures at the current scroll position and lights every visible place together. A custom stage can implement `highlightMany(boxes, words)` to draw these rings. Without it the pointer reports zero shown. The summary counts every missing row and names up to five. A refusal or stop during a sequence does not commit a partial selection.

Start in `controls.ts` for element locators and `rows.ts` for the row sequence. The pointer’s usual play owns each gesture and the lifetime of the whole act.
