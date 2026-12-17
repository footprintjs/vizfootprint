// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { encodeStoryPayload, storyPayloadScript } from 'vizfootprint/ui/story/payload';
import { contrast } from '../../../../ui/src/theme/accent.js';

function rgb(css: string) {
  const channels = css.match(/\d+/g)!.map(Number);
  expect(channels).toHaveLength(3);
  return [channels[0]!, channels[1]!, channels[2]!] as const;
}

it('keeps Desk proposals, workspace tabs and Story lenses readable through a theme change', async () => {
  const payload = await encodeStoryPayload({ log: [], bookmarks: [], meta: { builtAt: '2026-09-05', data: { via: 'inline' } } });
  if (!payload.ok) throw new Error(payload.sentence);
  const { vizfootprintAliases } = await import(new URL('../../../../vitest.alias.mjs', import.meta.url).href);
  const bundle = await build({
    stdin: { loader: 'tsx', resolveDir: fileURLToPath(new URL('.', import.meta.url)), contents: `
      import { createRoot } from 'react-dom/client';
      import { VizTheme } from 'vizfootprint/ui';
      import { Workspace } from './Workspace.tsx';
      import { StoryPage } from '../../story/StoryPage.tsx';
      import { Desk } from '../../desk/Desk.tsx';
      import { openLibrary, twoCells } from '../../desk/desk.fixture.tsx';
      const { view } = openLibrary();
      await view.propose('dashboard', 'caption', {
        text: 'Compare the shelves', author: { kind: 'agent' }, basis: { columns: ['shelf'] },
      });
      await view.refresh();
      createRoot(document.querySelector('main')).render(<VizTheme mode="light">
        <Workspace activeId="books" onActivate={() => {}} sheets={[{ id: 'books', label: 'Books' }]}
          tools={<StoryPage open={() => openLibrary().session} figure={() => null} explore={() => null} />}
          renderSheet={() => <Desk view={view} charts={twoCells} />} />
      </VizTheme>);
    ` },
    bundle: true, write: false, format: 'esm', jsx: 'automatic', external: ['@duckdb/duckdb-wasm'],
    plugins: [{ name: 'source', setup(ctx) {
      ctx.onResolve({ filter: /^vizfootprint\// }, ({ path }) => ({
        path: vizfootprintAliases.find((a: { find: RegExp }) => a.find.test(path)).replacement,
      }));
    } }],
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({ executablePath: process.env['VZF_CHROME'] });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.setContent('<main style="height:650px"></main>' + storyPayloadScript(payload.text));
    await page.addStyleTag({ content: readFileSync(new URL('../../../../ui/src/styles.css', import.meta.url), 'utf8') });
    await page.addScriptTag({ type: 'module', content: bundle.outputFiles[0]!.text });
    const tab = page.getByRole('tab', { selected: true, name: 'Books' });
    const lens = page.getByRole('button', { pressed: true, name: /Story/ });
    const draft = page.getByRole('note', { name: 'dashboard summary' }).locator('> span');
    await lens.waitFor();
    for (const mode of ['light', 'dark', 'custom', 'forced']) {
      await page.emulateMedia({ forcedColors: mode === 'forced' ? 'active' : 'none' });
      if (mode !== 'forced') {
        await page.locator('.vzf-theme').evaluate((el, mode) => {
          if (mode === 'custom') {
            el.style.setProperty('--vzf-brand-tint', '#ffeedd');
            el.style.setProperty('--vzf-on-brand-tint', '#331100');
          } else el.setAttribute('data-theme', mode);
        }, mode);
        for (const target of [tab, lens, draft, draft.getByRole('button', { name: 'accept' })]) {
          const { fg, bg } = await target.evaluate(el => {
            const style = getComputedStyle(el);
            return { fg: style.color, bg: style.backgroundColor };
          });
          if (mode === 'custom' && (target === tab || target === lens)) expect(rgb(fg)).toEqual([51, 17, 0]);
          expect(contrast(rgb(fg), rgb(bg)), `${mode} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      await page.locator('main').evaluate(el => { el.tabIndex = -1; el.focus(); });
      for (const target of [tab, lens]) {
        await page.keyboard.press('Tab');
        const focus = await target.evaluate(el => {
          const style = getComputedStyle(el);
          return [el.matches(':focus-visible'), style.outlineStyle, style.outlineWidth, style.textDecorationLine];
        });
        expect(focus.slice(0, 3)).toEqual([true, 'solid', '2px']);
        if (mode === 'forced') expect(focus[3]).toBe('underline');
      }
    }
  } finally {
    await browser.close();
  }
});
