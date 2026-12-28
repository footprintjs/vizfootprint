# Packed routing boundary

`check.mjs` inspects the actual archive extracted by the existing profile package
check. It rejects a host runtime/optional/peer declaration or npm alias, either
bundle-field spelling, and an actual bundled package identity. It rejects any host name in built files
including declarations. The profile check also scans the checkout for imports in
library source and host names in local builds and debug maps.
Development dependencies remain allowed, and so does an adapter that a guide shows.
The existing locked TypeScript parser identifies source imports (including
side-effect, type-only, dynamic and require forms), without mistaking comments
or data strings for imports.

The adjacent data-only tests inject each forbidden declaration/file/import.
The actual package check also dirties one extracted built file, proves refusal,
then restores it before continuing. No sibling dist tree is substituted.
