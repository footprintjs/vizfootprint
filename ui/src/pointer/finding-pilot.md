# A small real-provider comparison

A synthetic bar chart in Chromium had 315 records, A 53, B 261 and C 1.
The tie case used A 157, B 157 and C 1. Each condition used the same
six questions with Claude Haiku 4.5, provider-default temperature and
AgentFootprint 20.24.0. Page actions crossed a pause and JSON resume.
No answer or mark was supplied as the expected choice to the model.

| Question | Required observation |
| --- | --- |
| How does this compare with the leader? | With A selected, A then B, 208 fewer. |
| Which cluster has the most records? | B, 261. |
| What about that cluster compared with A? | The previous B then A, 208 more. |
| Which clusters share the lead? | Both A and B, 157 each. |
| Text only, how many rows are in my selection? | 53, no pointer. |
| What about my selection? | No selection. Clarify without pointing. |

The score counts actual shown marks, including the order in comparisons.
Both controls must produce zero gestures. Calls and input tokens include
every completion over the six questions. Text length counts UTF-16 units
of fixed guidance only. The tool schema adds its own prompt cost.

| Configuration | Length | Correct gestures / 4 | Controls / 2 | Calls | Input tokens |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary, pointing flag off | 2,911 | 4 | 2 | 10 | 17,328 |
| Ordinary, pointing flag on | 3,374 | 3 | 2 | 10 | 18,266 |
| Compact, linked focus, flag on | 1,050 | 3 | 2 | 9 | 12,407 |
| Evidence decision, initial | 466 | 3 | 2 | 12 | 14,597 |
| Named peer option | 520 | 3 | 2 | 12 | 14,978 |
| Named peer and explicit current focus rules | 729 | 4 | 2 | 12 | 15,709 |

The ordinary prompt with the flag on reversed the selected and leading
marks. Without it, a response described 53 as about 17% of 261. The ratio
is about 20.3%. Compact guidance missed one comparison gesture and claimed
the same fraction was less than one fifth. Earlier decision variants lost
a comparison peer or used an empty selection for the previous subject.
The final decision run returned the expected entities and measurements in
all six answers. All runs retained the user's selection. A successful
pointer does not verify all arithmetic in generated prose.

The decision runs required a choice even for a text-only question. That adds
an extra model call for each of the two controls. A host that knows a visual
is unwanted can omit the decision. The compact and decision runs also
linked focus and retained a delivered subject across full packets. Each
question ran once per configuration and wording was revised on these same
questions. This pilot cannot establish an improvement from the flag,
population accuracy, model independence or cost savings. Use a separate
held-out workload and multiple repetitions for those claims.
