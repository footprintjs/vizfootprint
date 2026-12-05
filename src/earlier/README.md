# Reading earlier wire spellings

A saved 3.x log can still be replayed. Its names have different rules from the
ones written today. The reader of each field calls its own predicate in
`index.ts`, so an offer stamp cannot be mistaken for an answer name.

| Field | Earlier spelling |
| --- | --- |
| HTTP fallback version | `hash:` and eight hex digits, either case |
| Inline fallback version | `inline:`, a decimal length, a hyphen and eight lowercase hex digits. Zero is allowed, leading zeroes are excluded, and the length field has no digit cap. |
| Answer name | `a-`, one to sixteen decimal digits starting at one through nine, a hyphen and eight lowercase hex digits |
| Definition revision | `r-` and eight lowercase hex digits |
| Offer stamp | `o-` and eight lowercase hex digits |

For example, comparing `hash:DEADBEEF` with itself yields `not-judged`.
An ordinary server validator outside the two source spellings keeps its usual
comparison. Revision refusals name the value that carried the revision and
give the next action for that reader. A checkpoint can be reopened with 3.x,
while a caller holding a delta can ask its port for the whole answer again.
