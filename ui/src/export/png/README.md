# Single-chart PNG

Start with `raster.ts`. The browser decodes the self-contained SVG from the current paint at the requested output resolution and encodes the canvas as PNG. It releases the temporary image URL on success and failure. The writer rechecks the original paint after image decode and again at completion. An update, disposal or observed drawing change while encoding withholds the file.

`metadata.ts` embeds the original SVG provenance record and the requested scale in a versioned PNG `tEXt` entry with the keyword `vizfootprint/chart-export`. JSON Unicode escapes preserve non-ASCII names and warnings in printable ASCII. `chunks.ts` reads the signature, chunk boundaries and CRC-32 checksums. The reader validates the saved record without mounting a chart or decoding its pixels. Hosts supply the provenance for the paint. The checksum detects byte damage and makes no claim about the host’s identity.

The format follows the [PNG specification for textual data](https://www.w3.org/TR/png-3/#11tEXt). The chart export uses the same standalone vector-to-image convention as Vega’s `toImageURL`.
