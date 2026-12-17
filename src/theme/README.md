# Theme colors for JavaScript and D3

Import `vizfootprint/theme` to read colors or prepare CSS variables in a
browser, a worker or Node. This entry has no runtime dependencies. It does
not load React, D3 or a stylesheet, and it never changes the document.

## Draw with a palette

Choose `slateLight`, `slateDark`, `accessibleLight` or `accessibleDark`.
The same presets are available by name in `themePresets`. Each preset and
its groups are frozen. Use `mergeTokens` to make a copy with overrides.

```js
import { accentColors, mergeTokens, themePresets } from 'vizfootprint/theme'

const theme = mergeTokens(themePresets.accessibleDark, {
  colors: accentColors('brand', '#008855', 'dark'),
})

export function styleChart(svg) {
  svg.style('background-color', theme.colors.paper)
  svg.selectAll('circle').attr('fill', theme.colors.brand)
  svg.selectAll('text').attr('fill', theme.colors.ink)
}
```

Pass your existing D3 selection to `styleChart`. For a Canvas chart, assign
the same string to `context.fillStyle` before drawing a mark. The helper
`accentColors` accepts a three- or six-digit hex color and a role of
`brand`, `user`, `agent`, `ok` or `danger`. It returns the base, deeper shade,
tint and ink for that accent. Check the resulting contrast on your surfaces.

## Set CSS variables on one element

```js
import { TOKEN_VARS, tokensToCSSVars } from 'vizfootprint/theme'

export function applyTheme(element, tokens) {
  for (const [name, value] of Object.entries(tokensToCSSVars(tokens))) {
    element.style.setProperty(name, value)
  }
  element.style.color = `var(${TOKEN_VARS.colors.ink})`
}
```

`tokensToCSSVars` returns only the fields you supply. For example,
`{ colors: { ink: '#123' } }` sets only `--vzf-ink`. Existing properties
stay in place. Unknown fields and malformed CSS values throw a `TypeError`.
`FOLLOWING_TOKENS` lists optional variables that use another token as a
fallback in the [React theme adapter](../../ui/src/theme/README.md).

The named export `GROUP_TOKEN_VARS` from `vizfootprint/theme` gives a grouped chart just the eight CSS variable names in legend order. Its keys and order also define that part of `TOKEN_VARS.colors`.
