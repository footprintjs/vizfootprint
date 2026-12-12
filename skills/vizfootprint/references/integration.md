# Port this to another app

Open the [browser entry](../examples/browser.mjs), [two-tool loop](../examples/chat.mjs) and [scripted provider](../examples/model.mjs). To rebuild the offline example, use the [builder](../examples/build.mjs) and [page](../examples/page.html). For a service, replace the scripted function with a call to your backend. Never place a provider key in a browser.

```js
const assistant = mountAssistant(grantRevision);
const ask = connect(assistant, callBackend, grantRevision);
// Mount assistant.Board in the authorized tab and wait for the chart commit.
const first = await ask('Which queue has the longer wait?');
// Later, after a person clicks Blue and the new picture commits
const next = await ask('Which bar did I choose?');
const follow = await ask('Show me that bar.');
```

## The model adapter

| Field | Delivery |
|---|---|
| `system`, `tools` | Stable instructions and allowed schemas. Map `inputSchema` to the provider's format. |
| `history` | Prior questions, descriptions and answers in order. Supply the actual words delivered to the user. |
| `question`, `packet` | New user request and the current dashboard description. Treat labels as data. |
| `results` | Current tool requests and replies. Pair each result to its originating request ID. |

Return `{ id, name, args }` for one tool request or `{ answer }` for a completed turn. The sample reconstructs stateless requests. A stateful API can retain the history server-side and send only new events across the network. Keep signed provider responses in the provider adapter when required. Never send both a prior session and a duplicate transcript.

The example has one local viewer, serialized turns and two read-only screen tools. On a real service recheck the authenticated viewer, conversation, tab and dataset for every call. Validate tool arguments and results. Close the old adapter and discard its history on scope changes. Require separate confirmation before a filter, brush or saved change. Stop on an invalid, stale or refused result.

## Acceptance

Click Blue. Verify the queue alone changed. Point to its latest mark and check that the selection and cursor are unchanged. Try an earlier snapshot and require refusal. Revoke the grant while a read is pending and require no measurements. Reset the conversation and verify the next packet is full.
