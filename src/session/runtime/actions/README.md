# Dispatch an action

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Dispatch](dispatch.ts) selects the handler for the requested verb.
[Capabilities](capabilities.ts) check whether a mounted view can take an action.
A rejected request returns a [typed gap](../changes/refusal.ts).

[Encoding changes](encoding.ts) validate all channel bindings together.
A swap records one commit, so a seek cannot recover only half of it.

Run `npm test -- src/session/runtime/actions/encodingSet.session.test.ts` to check encoding swaps.
