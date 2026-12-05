# Warnings from a mounted frame

A stock layer reports its existing outside-axis and pointer-crowding sentences. The mounted frame presents one list in declaration order. Each entry names the contributing layer IDs. For example, if two point layers each have one value outside the same bounds, both IDs accompany the original sentence. The frame groups each sentence with its original axis bounds. Different bounds or counts get separate entries. Fractional date bounds are written in milliseconds from the UTC epoch. If different given pairs normalize to the same sentence, each entry also shows its original pair. The count stays in the units the mark reported.

Start with [markWarnings.tsx](markWarnings.tsx) for the handoff from a chart after React commits it. [reports.ts](reports.ts) groups current reports and removes a mark’s entry when it unmounts. [WarningList.tsx](WarningList.tsx) places the list before the drawing, where a narrow panel can wrap the wording. The list and its enclosing area can scroll within the host’s height. The drawing keeps its coordinates and hit targets.

A standalone chart or a frame rendered to static HTML shows the original mark warnings. When React hydrates the frame, those warnings move to its list. Custom layer render callbacks keep the same arguments. Date-order notes, zero guides and the two-axis caption keep their own presentation.
