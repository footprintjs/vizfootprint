# Explanation contracts

Start with requests to name the target and records for the evidence. The result describes gaps as well as matches. The host supplies only the sources it authorizes.

[records](records.ts) · [requests](requests.ts) · [result](result.ts) · [sources](sources.ts)

## Joining evidence

`why(target)` returns structured identities and roles. Use the target union in [requests.ts](requests.ts) for the current variants, including a materialized column, a hypothesis, view prose, a selection and a picture.

- Viz commits carry a cause. The correlation key is `CommitRecord.correlationId`. The commit ID identifies the commit itself.
- An agent anchor uses the persisted `runId` and `toolCallId`. Supply the typed `AgentEventFrame` record shape. The resolver has no runtime dependency on a particular agent package.
- For analysis evidence, follow the anchor key through Foottrace's `sliceForKey` on the flowchart's commit log.

Report missing evidence as a gap. An absent selection at a cursor cannot anchor a claim about a live selection.
