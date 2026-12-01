# Compare result contract

`schema.ts` owns the draft-07 object union for the served compare result.
`check.ts` uses the same shape to check and detach a JSON value, and
`pointers.ts` accounts for each full text pointer before materializing it.
Closed wrappers retain their own fields. Only the selection value, analysis
value and entries of the prose record admit recursive JSON.

The pure export uses the logical tool name `compare`, regardless of the wire
namespace. The checked value defaults to 65,536 compact UTF-8 JSON bytes,
8,192 UTF-8 bytes for any string or key, 64 levels and 8,192 nodes. The
detached copy uses positive zero for both numeric zero signs, as compact JSON
does. The companion list is complete on success and independently limited to 1,024
pointers and 65,536 compact UTF-8 JSON bytes. A failure returns only a fixed
problem code. Pointers mark text to treat as data, including interpolated
gap details. The checker owns shape and size. The serving host owns authority,
wire framing, and the input byte ceiling before JSON parsing.
