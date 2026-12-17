# theme — the look, as data a consumer can replace

Use `VizTheme` to apply a theme to a React subtree. The
[JavaScript and D3 guide](../../../src/theme/README.md) shows how to use the
same palettes, tokens and colors directly through `vizfootprint/theme`.
The helpers remain available from `vizfootprint/ui`.

## Why it is built this way

- **One table.** `TOKEN_VARS` joins each token's two spellings: a typed field
  (`colors.brand`) and a CSS property (`--vzf-brand`). The stylesheet reads only
  the property, so a theme written as an object and a theme written in plain CSS
  are the same theme.
- **Every token is declared once, on the outermost theme root.** The stylesheet
  declares the defaults on the outermost `.vzf` or `.vzf-theme` element, and
  everything beneath inherits. A themed ancestor therefore reaches every
  component inside it. Before this layer a nested component re-declared the
  defaults on itself, so a themed cockpit did not theme a sheet placed inside it.
- **A forced mode changes the ground, not the brand.** An element that stamps
  `data-theme` re-declares only the tokens that differ between light and dark.
  The brand, fonts, radii and spacing of an ancestor's theme survive it. The
  tokens that do differ are reset to the shipped values: the ground, ink and
  lines, the accent tints, `agentDeep`, `onAgent`, `clay`, the ramp, the
  group palette, the shadows and the glass. To keep your own, restate them on the forced element:
  `<VizTheme mode="dark" tokens={{ colors: accentColors('brand', x, 'dark') }}>`.
- **The theme rules have zero specificity.** Every part of their selectors sits
  in `:where()`, so any host rule that names `.vzf` or `.vzf-theme` wins,
  whatever the load order and whichever mode is in force.
- **Three tokens follow another.** `colors.zero` follows `inkFaint`,
  `colors.onBrandTint` follows `ink` and
  `colors.mapEmpty` follows `surfaceRaised` (`FOLLOWING_TOKENS`). They have no
  value by default and are read with a fallback, so they track their source
  through a forced mode or a nested theme. A theme that names one pins it.
- **The stylesheet and the presets cannot drift.** `theme.test.tsx` reads the
  stylesheet and fails when the root block differs from `slateLight`, when a
  dark or light block differs from what `slateDark` changes, when the automatic
  dark rule leaves its media query, when any other rule declares a token, when
  a file names a property no token covers, or when a preset stops naming a token.
- **A wrong theme is refused, not ignored.** `tokensToCSSVars` and `mergeTokens`
  throw a `TypeError` naming the token for an unknown group, an unknown field,
  or a value that is not one CSS value. A misspelt field that was silently
  dropped would show the default with no reason given. `undefined` and `null`
  are omissions. The error is thrown where the theme is used, so a component
  given a wrong theme fails to render: check a theme that comes from outside
  your own code before handing it over.

## Replace the whole theme

A preset names every token, so it replaces the theme whatever the operating
system prefers.

```tsx
import { VizTheme, slateDark } from 'vizfootprint/ui';
import 'vizfootprint/ui/styles.css';

<VizTheme tokens={slateDark}>
  <Dashboard />
</VizTheme>
```

Your own complete theme has the type `CompleteThemeTokens`; the compiler tells
you which token is missing.

## Choose a higher-contrast palette

```tsx
import { VizTheme, accessibleLight, accessibleDark, mergeTokens } from 'vizfootprint/ui';

const theme = mergeTokens(dark ? accessibleDark : accessibleLight, {
  typography: { scale: '1.25' },
});
<VizTheme tokens={theme}><Dashboard /></VizTheme>
```

The two opt-in presets strengthen muted text, focus rings and group colors.
Contrast tests check text pairs at 4.5∶1, including `onAgent` over `agent`.
They also check series, focus, rules and actor marks against the four base
backgrounds at 3∶1. The `agent` color appears on branch dots, commit chip
borders and bookmark flags.
Check your own fills, transparency and overlapping marks. Keep text labels
or shapes available alongside color. A palette alone cannot establish accessibility.

Use a positive numeric string for `typography.scale`. A 1.25 multiplier turns
an 11 px label into 13.75 px. Relative headings inherit the multiplier.
Bar, line and frame category fitting and the frame warning list also use
this value to calculate room. CSS-only overrides and expressions can resize
the text after layout. Use the numeric token for layout estimates.

`colors.onBrandTint` supplies text on active tabs and Story choices. If
omitted it follows the current ink. Set `colors.onBrand` for solid buttons.
Change a dense series with `colors.groupBlue`. [Dense plots](../dense/README.md)
keep their geometry when the palette changes.

## `VizTheme` is a root

A chart, a panel or a sheet placed inside `<VizTheme>` and nothing else is
styled and laid out. Every component rule in the stylesheet is written under
`.vzf`, and the wrapper carries that class beside its own:

```tsx
<VizTheme tokens={slateDark}>
  <VizScatter data={points} />   {/* draws: no className="vzf" needed above it */}
</VizTheme>
```

It did not at first. The wrapper carried only `vzf-theme`, which declared the
tokens and matched none of the component rules, so a chart inside it was drawn
unstyled: no axis lines, the browser's default ticks and labels, no layout for
its frame. It needed `className="vzf"` written somewhere above it. An element
of your own that carries only `vzf-theme` is still not a root; give it both
classes.

Two things follow from being a root. The wrapper still takes no box
(`display: contents`), so it paints no background and changes no layout. And
what it wraps inherits the theme's ink colour and type, as under any `.vzf`:
host content you place inside `<VizTheme>` takes them too. Keep host content
outside it if it should keep the host's own.

The wrapper sets the ink and paints no ground. A dark theme inside a light page
gives light text on the page's light background unless something inside the
wrapper paints a ground of the theme (paper or surface). A cockpit, a sheet,
the selection chips and the other components that carry `vzf` on their own
root do. A bare chart and the panels `CommitLog`, `FdrLedger`, `GapsPanel`,
`ReadinessPanel` and `ProseText` do not: put those on a surface of your own
that uses `var(--vzf-paper)`.

## Override part of it

Only the tokens you name are declared. The rest keep the value already in force.

```tsx
<VizTheme tokens={{ colors: { brand: '#0a7d5a' }, radii: { sm: '2px', md: '4px', lg: '6px' } }}>
  <Dashboard />
</VizTheme>
```

Themes nest. An inner `<VizTheme>` changes what it names and inherits the rest
from the outer one.

## Force light or dark

Without a mode the operating system's preference decides. `mode` forces the
shipped values either way.

```tsx
<VizTheme mode="dark"><Dashboard /></VizTheme>
```

## One brand colour in, four tokens out

Each accent is drawn four ways: the base, a deeper shade, a tint and the ink
placed over it. `accentColors` derives the other three from one hex.

```tsx
import { accentColors } from 'vizfootprint/ui';

<VizTheme tokens={{ colors: accentColors('brand', '#0a7d5a') }}>…</VizTheme>
```

It accepts `#rgb` and `#rrggbb` and refuses anything else. Pass `'dark'` as the
third argument when the theme's ground is dark, so the tint is mixed toward it.
The ink over the base is whichever of white and the dark ink has the higher
contrast against it. That is the better of two, not a promise of 4.5:1: a
mid-tone base may reach neither, and then you should name `on…` yourself.

Naming only `colors.brand` changes only the base. The deep shade, the tint and
the ink keep their current values unless you name them or use this helper.

## Derive a variant from a preset

```ts
import { mergeTokens, slateLight } from 'vizfootprint/ui';

const compact = mergeTokens(slateLight, { spacing: { md: '12px', lg: '16px' } });
```

## Plain CSS, no React

The provider is a convenience. Put a class of your own on the outermost theme
root and set the properties there. It wins over the stylesheet whatever the
load order, and nested themes still override it.

```html
<div class="vzf vzf-theme my-theme">…the components…</div>
```

```css
.my-theme { --vzf-brand: #0a7d5a; }
```

A rule that names `.vzf` itself (`.my-app .vzf { … }`) also works, but it
matches every nested component root too, so it overrides an inner `<VizTheme>`.

A property set on an element ABOVE the outermost theme root does not reach the
components: the root declares every default on itself. Wrap the subtree in
`<VizTheme>` (or any element with the classes `vzf vzf-theme`) and set it there.

`tokensToCSSVars(theme)` gives the same properties as an object, for a host
that sets them itself or hands them to a renderer through the contract's
`RenderState.theme`.

## The cockpit

`<VizCockpit theme mode>` takes the same two inputs and declares them on its own
root.

## Token groups

| group | what it holds |
|---|---|
| `colors` | the ground and surfaces, ink, lines, the five accents (each with deep, tint and on-colour), the honesty line (`clay`), the magnitude ramp, the group palette (`groupBlue` … `groupRed`, one hue per group of a grouped bar or overlaid histogram, in that order), the two y-scale hues, the modal's glass |
| `fontFamily` | `display`, `body`, `mono` |
| `typography` | `scale`, a multiplier for theme text |
| `spacing` | `xxs` to `xxl` |
| `radii` | `sm`, `md`, `lg`, `pill` |
| `elevation` | `sm`, `md`, `lg` shadows and the `focus` ring |

## Limits, stated

- **Token values are host configuration.** Never build one from record content
  or user input. A value must be one CSS value: a `;`, `{`, `}`, backslash,
  comment mark or control character anywhere, an unclosed quote, an unmatched bracket
  or an unquoted `url(` is refused. Nothing
  else about the CSS is checked.
- **Not every size is a token yet.** Type sizes, most pixel sizes and motion are
  still written in the stylesheet. `COMPONENT_VARS` in `theme.test.tsx` lists
  the properties a component still declares or reads for itself; the list only
  shrinks.
- **Slate keeps its original colors.** Examples below 4.5∶1 include white on
  the light theme's brand, user, ok and danger fills and on the dark theme's
  agent fill. In `slateLight`, `inkFaint` and `scaleLeft` on `surface` and
  `agentDeep` on `agentTint` also fall below 4.5∶1. The translucent focus
  ring on `slateDark` can fall below 3∶1. Choose the opt-in presets above
  for stronger contrast.
- **The wrapper's `display: contents` is one class rule.** A host rule that
  sets `display` on the same element with equal or higher specificity changes it.
- **`accentColors` and the presets can disagree on ink.** Over the shipped
  user, ok and danger bases the helper picks the dark ink, which has the higher
  contrast; the Slate presets keep the white the library already shipped.
- **Host global rules still leak in.** The scoping is zero-specificity, as the
  package README explains.
