# name — one content name that holds against intent

A **content name** is a short string computed from content alone, so two
holders of equal content get one name without asking anyone, and a reader can
check a name by computing it again. Until now the library named answers,
definitions, bodies and rows with a 32-bit check (FNV-1a), and ten characters
chosen in one free text (a bookmark label, a title, a row's label) gave another
content the same name in about 50 ms. A SHA-256 name cannot be matched that
way: a chosen collision costs about 2^128 tries.

This folder is that name, its one canonical text and its one hash. It is a
leaf: it imports nothing from any other folder, no Node builtin and no platform
crypto, and every API is synchronous, so the synchronous paths that name things
(`buildDashboard`, the delta door, one row at a time) stay synchronous.

```ts
import { contentName, contentNameOfText, contentNameOfBytes, contentNameFold, canonicalText } from 'vizfootprint/def';

contentName('answer', { b: 1, a: [2, 3] });   // 'a-sha256:…' (64 hex), the same for { a: [2, 3], b: 1 }
canonicalText({ b: 1, a: [2, 3] });           // '{"a":[2,3],"b":1}'
contentNameOfText('data', body);              // a served body: the text itself is the content
contentNameOfBytes('data', bytes);            // the same content as bytes: the same name

const fold = contentNameFold('resource');     // a body that is never held whole
fold.text('first piece, ');
fold.text('second piece');
fold.name();                                  // === contentNameOfText('resource', 'first piece, second piece')
```

**Who calls it.** The answer and each landed row of a growing source use the
value door. The definition's revision uses the text door over
`canonicalDefinitionText` (rule 8). HTTP tables and resources without a server
validator use the received bytes. Inline table text uses the text door, while
structured table payloads use the value door. Inline resources name text or the
visible bytes under the resource kind. Offer stamps carry the cursor directly. The architecture test checks that only
this folder implements the content digest. The checkpoint writer retains its
existing platform digest for its own stored bytes. The PNG codec uses CRC-32 to
write and check its standard chunk checksums. The guard checks those two private
uses separately from content naming.

## The name

`<prefix>-sha256:<64 lowercase hex>`, never truncated. The hex is the SHA-256 of

    the UTF-8 of `vizfootprint:<kind>`, one U+0000 byte, then the content's bytes

| kind | prefix | names |
|---|---|---|
| `answer` | `a` | a served answer, without its delivery keys |
| `revision` | `r` | a dashboard definition, as far as it is data |
| `data` | `data` | the body a data source read, when no ETag or Last-Modified vouches for it |
| `resource` | `resource` | a resource body, as the bytes or the text that arrived |
| `row` | `row` | one landed row of a growing source |
| `inline` | `inline` | an inline table's payload, written in the definition |

Only `answer` and `revision` keep a one-letter prefix: readers already tell
those names apart by `a-` and `r-` (against an `asOf` stamp `o-…` and a commit
id `s7`). A kind outside the list is refused with a sentence that lists them.

The kind is hashed before the content, so one text named as two kinds gives two
names (Git hashes `blob <length>\0` before a file for the same reason). The
algorithm is written in the name, so the function can change again without one
string having two meanings (Subresource Integrity writes `sha256-`).

**Three doors, and the caller says which.** No door guesses from the
JavaScript type whether it was handed content or a value: if it did, a party
who can choose whether a caller sees the string `'5'` or the number `5` (or the
string `'{"a":1}'` or the object `{ a: 1 }`) could make two different things
share a name.

| door | the content's bytes |
|---|---|
| `contentName(kind, value)` | always the UTF-8 of the value's canonical text, a string value included (quoted and escaped, so `'5'` and `5` have two names). Bytes of any kind and from any realm (a typed array, a `DataView`, an `ArrayBuffer`, a `SharedArrayBuffer`) are refused with a sentence naming `contentNameOfBytes`, never written as an object of indexes |
| `contentNameOfText(kind, text)` | the text itself (a served body, or a canonical text the caller already holds), as UTF-8; a lone surrogate, which UTF-8 cannot carry, is written as the three bytes its code unit would take (never U+FFFD, which would give two strings one name) |
| `contentNameOfBytes(kind, bytes)` | the bytes of a `Uint8Array`, as they are |

**Bytes are known by what they are.** The bytes door and the fold's `bytes()`
take a `Uint8Array` from any realm (a `vm` context, another frame) and a Node
`Buffer`. They ask the engine's own getters (`%TypedArray%.prototype`'s
`Symbol.toStringTag`, `ArrayBuffer.prototype.byteLength`), never `instanceof`
and never what the object says of itself, so an own `toStringTag`, a `length`
getter or a `subarray` override changes nothing, and a revoked proxy is simply
not bytes (`./binary.ts`). Only a `Uint8Array`: a `DataView`, another typed
array, an `ArrayBuffer` or a `SharedArrayBuffer` is refused with the way to
wrap it in one (`new Uint8Array(buffer)`, or `new Uint8Array(view.buffer,
view.byteOffset, view.byteLength)`), so no bytes are read under a reading the
caller did not choose. A `Uint8Array` whose bytes are gone is refused with a
plain sentence, at the bytes door and at the fold: one over a detached
(transferred) buffer, and one left out of bounds after its resizable buffer
shrank past it. Bytes that are gone are not empty content, so they get no name,
and certainly not the name of empty content. A view that tracks a resizable
buffer and still fits is named by the bytes it holds now.

The inline resource reader shares this folder’s `asUint8Array` check. A foreign view over part of a buffer can therefore land with the same visible bytes the revision names.

At the value door a `Proxy` around a `Uint8Array` is not bytes (nothing here
runs a proxy's traps to find out what is behind it) and not data: it is refused
as an object that is not plain, a sentence that names "a proxy of anything but
a plain object or an array" and says to pass the bytes themselves to
`contentNameOfBytes`.

The three laws, each a test in `./contentName.test.ts` ("the three laws"):
`contentName(k, v) === contentNameOfText(k, canonicalText(v))`; a text and the
bytes of its UTF-8 have one name; the value door never takes a string as the
text it spells.

**One door per kind.** Within one kind the value door and the text door share
names by law 1: `contentName(k, v)` IS `contentNameOfText(k, canonicalText(v))`,
so a value named at one door and its canonical text named at the other match,
and nothing else crosses. A caller that names a value and a caller that names a
text of the same kind get two different names for what they think is one
thing. So all callers of one kind use one door, and the callers' pull requests
of 4.0.0 fix one door per kind.

`contentNameFold(kind)` takes `text(piece)` and `bytes(chunk)` in arrival order
and gives the name the whole content would: `contentNameOfText` and
`contentNameOfBytes` are the fold run to the end. A surrogate pair split between two pieces is joined. After `name()`
the fold refuses more input with a sentence; asked again, `name()` gives the
same name.

## The canonical text — one rule

[The canonical writer](canonicalWriter.ts) uses an explicit stack and checks
[the shared limits](canonicalMessages.ts) before expanding large containers.
Use `canonicalText` for ordinary values. Reserve `canonicalDefinitionText`
for the definition revision, which also admits the two tokens in rule 8.
Run `canonical.test.ts` and `definition.test.ts` together after changes.

1. JSON data is written as RFC 8785 writes it: no whitespace, keys sorted by
   their UTF-16 code units, a number as ECMAScript prints it (so `-0` is `0`),
   a string as `JSON.stringify` quotes it (a lone surrogate is escaped).
2. Beyond JSON: a key whose value is `undefined` is dropped; a hole or
   `undefined` in an array is `null`; a value with `toJSON` is what `toJSON`
   returns (called once, with its key; the result is written by this rule
   without asking for its own `toJSON`, and refused if it has no text, such as
   a `Date` or a function); `NaN`, `Infinity` and `-Infinity` are those bare
   tokens (the text is only hashed, so it need not be JSON, and a string is
   always quoted).
3. Only plain objects (prototype exactly this realm's `Object.prototype` or
   `null`) and arrays are containers. A bigint, a symbol, a function, a cycle,
   any other object (`Map`, `Set`, a class instance, a typed array or other
   bytes, a proxy of anything but a plain object or an array, a plain object
   made in another realm…) and `undefined` as the whole
   value are refused with a sentence that names the path (`$.rows[3].when`).
   A function and bytes are refused here; only a definition's reading writes
   them (rule 8).
4. What is read is what property reads see: own enumerable string keys, each
   read once. `__proto__`, `constructor` and `toString` are ordinary keys.
5. Up to 10,000 nested objects and arrays are written (the walk keeps its own
   stack, so the call stack cannot overflow); one more level is refused.
6. A text longer than 2^26 = 67,108,864 UTF-16 units is refused (see
   "Ceilings" below).
7. Caller code that throws while it is read (a getter, a proxy trap, a revoked
   proxy, a `toJSON`) is refused with a `TypeError` naming the path and what
   was being done, quoting the thrown message (at most 200 units, invisible
   characters escaped). No raw error leaves the folder.
8. **A definition's reading** (`canonicalDefinitionText`, called only by
   `../def/revision.ts`, and not on any public door) is rules 1 to 7 and two
   tokens more, because a dashboard definition holds analysis functions and
   inline bytes resources: a function is `[function "<name>"]` (its `name`,
   read once and quoted as a string is; its body is never read; a name that is
   not a string is refused), and a `Uint8Array` from any realm, a Node `Buffer`
   included, is `[bytes <lowercase hex>]` of the bytes it holds, read before
   any `toJSON` (one over a detached buffer is refused; any other bytes are
   refused with the way to wrap them in a `Uint8Array`; bytes whose hex would
   pass the ceiling are refused before the hex is made). Both tokens are bare,
   so neither meets a string (always quoted), an array (`[` then a value) or
   the other. Every refusal names `the definition's revision` in place of
   `canonicalText`. Tested in `./definition.test.ts`.

### Ceilings

`MAX_TEXT_LENGTH` = 2^26 = 67,108,864 UTF-16 units, an eighth of the longest
string V8 holds. Chosen from a measurement of the walk before the ceiling was
added (Node 24, one run each, a laptop under a load of about 6; time is the
canonical text alone):

| input | characters written | time | resident memory |
|---|---|---|---|
| an array of 4,194,304 holes | 20,971,521 | 0.36 s | 0.6 GB |
| an array of 16,777,216 holes | 83,886,081 | 1.5 s | 1.7 GB |
| an array of 16,777,216 numbers | 139,883,835 | 2.6 s | 2.2 GB |
| 4,194,304 three-key rows | 162,466,747 | 5.3 s | 4.1 GB |
| an array of 67,108,864 holes | — | V8 fails with a raw `RangeError` | — |

So the ceiling keeps one call near a second and a gigabyte at worst, and well
inside every engine's string limit. Every token is counted as it is written;
an array is refused **before any item is read** when its shortest possible
text (one character an item, a comma between, two brackets) would already pass
the ceiling, so `{ rows: new Array(2 ** 27) }` is refused at once; a string or
a key is measured before it is quoted. Time and memory are therefore linear in
what the walk reads and bounded in what it writes: an object reached many
times (identity is not a cycle) stops at the ceiling, not at its size times its
count.

**Which different values share a text, and so a name at the value door** —
the complete list, all of it the canonical rule's own merging:
(a) the order of an object's keys; (b) `-0` and `0`; (c) a key holding
`undefined` and no key; (d) in an array, a hole, `undefined` and `null`; (e) a
value with `toJSON` and what its `toJSON` returns (a `Date` and its ISO
string); (f) what property reads do not see: symbol keys, non-enumerable
properties, what `Object.prototype` holds, an array's non-index properties,
which of the two plain prototypes an object has, an array subclass against an
array, a getter against the value it returns, a proxy against the object its
traps describe, and identity (one object reached twice against two equal
copies). Under a definition's reading (rule 8) two more, and (e) never
reaches bytes: (g) two functions of one name: only `name` is read, never the
body (the revision's stated limit), the function's other own properties or its
prototype (a function that carries a callable `toJSON` is what that returns,
by (e)); (h) two `Uint8Array`s that hold the same bytes: their realm, a Node
`Buffer` against a `Uint8Array`, a view into a larger buffer against a copy,
their own non-index properties and any `toJSON` are not read. Every other
difference changes the text, and so the name.

On JSON data with finite numbers the text equals RFC 8785, foottrace's
`canonicalizeJson`, and the library's older `stableJson` (all three are tested
as properties in `./canonical.test.ts`).

**Where it differs from the old check's text** (`stableJson`), for the callers'
pull requests to name:

- a hole in an array is `null`; `stableJson` wrote nothing there (`[1,,2]`, not JSON);
- `NaN`, `Infinity` and `-Infinity` are bare tokens; `stableJson` wrote `null`,
  so `NaN` and `null` shared a text;
- a symbol, and `undefined` as the whole value, are refused; `stableJson` wrote
  `null` for both;
- a function is refused; `stableJson` wrote `"[function <name>]"`, a quoted
  string that a definition holding that string also wrote (rule 8 writes the
  bare token `[function "<name>"]` instead, for the revision only);
- a `Uint8Array` is refused; `stableJson` wrote it as an object of indexes, and
  a Node `Buffer` as what its `toJSON` returns (rule 8 writes both as
  `[bytes <hex>]`, one text);
- an object that is not plain (`Map`, `Set`, a class instance, a typed array) is
  refused; `stableJson` wrote its own enumerable keys, so a `Map` was `{}`;
- a bigint and a cycle are refused with a sentence naming the path;
  `stableJson` threw a `TypeError` without a path, or overflowed the stack;
- a throwing getter, proxy or `toJSON` is refused with a sentence naming the
  path; `stableJson` let the raw error through;
- a text past 67,108,864 units is refused; `stableJson` had no ceiling;
- `toJSON` is asked once per position; `stableJson` asked again of what it
  returned;
- and at the name, a string value is quoted (`contentName`), where today's
  callers hash a text as it is: a caller that holds a text uses
  `contentNameOfText`.

## What a strong name does not promise

A name proves content only to a reader who computes it again from the content
it holds: a name taken on someone's word (a port's `madeFrom`, a server's ETag,
a version stored in a log) is only that word. And it does not say who made
something: an exported log or checkpoint can be rewritten whole, names
included, which only a key (a MAC or a signature) would catch.

A refusal quotes caller text as JSON and escapes the remaining control and format characters and both Unicode line separators. For example, a field containing DEL is printed with the six visible characters `\u007f`. The default limit for a quoted name is 40 UTF-16 units.

## Files

| file | one job |
|---|---|
| `sha256.ts` | SHA-256 over bytes, whole or folded (FIPS 180-4) |
| `utf8.ts` | text to bytes, folded, a split surrogate pair joined |
| [canonicalWriter.ts](canonicalWriter.ts) | canonical text and definition-specific reading |
| [canonicalMessages.ts](canonicalMessages.ts) | depth and text limits plus bounded refusal messages |
| [canonical.ts](canonical.ts) | compatibility exports for the writer and limits |
| `kinds.ts` | the closed list of kinds and their prefixes |
| `contentName.ts` | the three doors and the fold |
| `binary.ts` | what is bytes, from any realm, by the engine's own getters |
| `quote.ts` | caller text in a sentence, quoted, bounded, invisible characters escaped; `quoteCharacters` bounds it in characters (code points), its note in the same unit |
| `isolate.ts` | words set among other words keep their own direction: a part holding a right-to-left letter or a direction control is wrapped in a first-strong isolate (U+2068 … U+2069, UAX #9), a stray pop dropped and an isolate left open closed so nothing leaks past it; any other text is returned byte for byte (asked by `../encoding/columnTitle.ts` and `../encoding/amount.ts`, and served as `isolate` from `vizfootprint/def` to a renderer that joins titles, as the Vega-Lite bridge joins a ranged axis's two) |
| `visible.ts` | words a reader can see: at least one character that is not white space, a control, a format character, a mark alone or one a renderer may draw as nothing (asked of a picture's `alt` and `source`); and a NAME a reader must tell apart — `nameProblem` (1 to 128 characters, no control, format, surrogate, line or paragraph separator character) and `readsAs` (NFKC, case folded, ignorable characters removed), asked of every name an agent's act introduces (`../session/names/`) |

During an asynchronous dashboard build, the definition walk passes the bytes it named to the builder. The builder can then compare a resource that lands after another adapter has run with its original byte range.
