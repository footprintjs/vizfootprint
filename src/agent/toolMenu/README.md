# Tool menu

What a host lists for the model before any call: each tool's description and
input schema, and the catalogue that names them. Nothing here reads a session.

| File | Owns |
|---|---|
| `descriptions.ts` | The authored description of each base tool, one constant per tool. |
| `schemas.ts` | The input schema of each base tool except `dispatch`, and `OPTIONAL_INTENT`, the `intent` property several schemas share. |
| `dispatchSchema.ts` | The input schema of `dispatch`. |
| `catalog.ts` | The descriptor lists (base, and base plus `selection_changes`), `catalog`, and the two public doors `vizToolDescriptors` and `vizToolNames`. |

`../vizAsTools.ts` re-exports `vizToolDescriptors`, `vizToolNames` and
`VizDescriptorOptions`. The other names are for this folder and the facade.

```ts
import { catalog } from './toolMenu/catalog.js';
const { names, served } = catalog({ namespace: 'viz' });
```
