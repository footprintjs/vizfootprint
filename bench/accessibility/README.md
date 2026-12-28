# Chart accessibility checks

The [README badge](../../docs/guide/install.md#quality-checks) counts examples exercised by the automated suite. Each example mounts a public React component and uses keyboard input in headless Chromium at 320 CSS pixels wide. At the end of each task the page must still fit that width. The checks read Chromium’s accessibility tree, including focus and exposed states, and compare chart selections with the values the host received.

The count describes the size of this sample. It gives no percentage of library coverage, WCAG conformance claim or screen reader pass rate. Chromium cannot tell us what someone hears, whether a focus ring is clear, or how easily someone can finish a task.

For the supplied examples, the browser checks text contrast on default tick labels, empty and missing value messages, map labels, table status and headers. It checks for at least 4.5:1 against the solid surface in both supplied themes. A host with its own palette, a second scale hue or text over an image needs to check those combinations separately.

## Run the benchmark

From the repository root with its locked dependencies installed and the core built, run the following commands. The first installs the browser if it is missing. Set `VZF_CHROME` to use a specific local Chromium executable instead.

```sh
npx --no-install playwright-core install chromium-headless-shell
npm test -- bench/accessibility --reporter=verbose
```

[The suite](browser.test.mjs) runs with the root tests. A separate consistency check compares the badge count, this table and the [example picker](page.fixture.jsx) against the named browser checks. A missing browser fails the run.

## What to check

Start at the **Example** picker. Choose a case and press Tab. For interactive marks, press Enter to select, then Space to clear. The focus should stay on the mark while its pressed state changes. The host records each action below the chart.

| Picker choice | Expected result |
| --- | --- |
| Bar | The North button says 8. Select and clear North. |
| Box | The North button identifies nine rows and a median of 4. Select and clear North. |
| Heatmap | The button gives the 2–5 minute range, North and eight rows. Select and clear the range and desk together. |
| Line | The first button names the North series. Select and clear the series. |
| Map | The North region says eight rows. Select and clear North. |
| Network | The North node says one link. Select and clear that node. |
| Empty | The chart explains that no rows were supplied. Tab from the category control to Clear history. |
| Missing | One count is missing. West remains reachable with zero. East has no selectable bar. This case deliberately passes a null count from JavaScript. |
| Histogram | Tab past two bins to the range control. Enter starts a preview. Right moves the lower value from 0 to 5. Tab reaches the upper value of 10. Escape restores focus without applying the preview. Space, Right, Enter applies 5–10 once. |
| Scatter | The two points at the same coordinates retain separate names with both values. Tab reaches the range control. Shift+Tab returns to the picker. |
| Table | From North, Up then Right reaches the minutes header. Check its focus outline. The browser checks the status and both header labels against their backgrounds in light and dark modes. Enter sorts. Down then Enter selects West, now first. |
| Icons | One button reports seven of twelve seats and describes the North wing. It selects and clears record 7. The decorative icons add no keyboard stops. |
| Headline | One read-only image says eight minutes and explains the units differ. Tab goes to Clear history. |
| Unavailable | From the eight-minute button, Tab to Withdraw value and press Enter. The fallback replaces the button and its annotation. Shift+Tab returns to the picker. |
| Overview | Select North. Tab three times and open View data table. Check both row labels, the orders unit, counts 8 and 3 and the selected row. Tab to Add an order to North and press Enter twice. The row and polite update report 10 orders. Focus stays on the button. Shift+Tab and Space close the table. |

## Listen with a screen reader

Create a self-contained page from the same examples. Open the file locally in a browser. No server, data access or model key is needed.

```sh
node bench/accessibility/page.mjs > chart-checks.html
```

1. Use VoiceOver with Safari on macOS and NVDA with Chrome or Firefox on Windows. Record the operating system, browser, screen reader and versions for each run.
2. Read the page by headings, controls and tables. Check chart context, units, information conveyed by colour, and the difference between missing and zero. For Scatter, navigate by image and listen for both North and West.
3. Enable keyboard navigation. Switch to interaction or focus mode when the screen reader intercepts chart keys. Repeat the table above without a pointer. Check focus visibility and a predictable way back to the example picker.
4. On Overview, navigate by table cells. Confirm that each value has the right row and column headers. Make two quick updates. Listen for the final value once, with no focus jump or repeated intermediate values.
5. Record the task, keys, expected and observed speech, focus destination and any workaround. Report untested combinations explicitly. Keep these human observations separate from the automated count.
