// @vitest-environment node
/** The path over a drawing of one's own: the page of the guide, in a real browser, in every colour scheme, at phone and desk width. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** A busy computer may take its time. */
const until = <T>(read: () => T) => expect.poll(read, { timeout: 15_000 });
let browser: Browser, page: { readonly html: string; readonly script: string };

beforeAll(async () => {
  const guide = readFileSync(here('../binding/network/README.md'), 'utf8').split('\n### A whole page\n')[1]!;
  const program = [...guide.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(([, code]) => code!).join('\n');
  const bundle = await build({
    stdin: { resolveDir: here('.'), contents: `${program}
      window.session = session;
      window.view = view;
      window.longPath = () => path.render(createElement(NetworkPath, { act, first: 'The shop', frame: { ...show.frame, network: { ...show.frame.network, path: ['A department with a long name', 'Bread', 'Doughs that rest overnight', 'Rye', 'Donaudampfschifffahrtsgesellschaft'] } } }));` },
    bundle: true, write: false, format: 'esm', target: 'esnext', define: { 'process.env.NODE_ENV': '"production"' },
    alias: { 'vizfootprint/ui/binding': here('../binding/index.ts'), 'vizfootprint/ui/session': here('../adapter/sessionView.ts'), 'vizfootprint/ui': here('./NetworkPath.tsx') },
    jsx: 'automatic',
  });
  page = { html: `<!doctype html><main class="vzf">${/^```html\n([\s\S]*?)^```/m.exec(guide)![1]!}</main>`, script: bundle.outputFiles[0]!.text };
  browser = await chromium.launch({ executablePath: process.env['VZF_CHROME'] });
}, 120_000);
afterAll(() => browser?.close(), 120_000); // a busy computer takes longer than the ten seconds a hook has

/** What a person could not read or reach on the path now. */
function faults(): string[] {
  const found: string[] = [];
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
  const light = (color: string) => {
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ground = light(getComputedStyle(document.querySelector('main')!).backgroundColor);
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
  for (const part of document.querySelectorAll('.vzf-path button, .vzf-path p:not(:empty)')) {
    const { left, right, width, height } = part.getBoundingClientRect(), ink = light(getComputedStyle(part).color);
    if (left < 0 || right > innerWidth) found.push(`"${part.textContent}" leaves the page`);
    if (part.matches('button') && (width < 24 || height < 24)) found.push(`"${part.textContent}" is too small to press`);
    if ((Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05) < 4.5) found.push(`"${part.textContent}" is hard to read`);
  }
  return found;
}

it.each([
  ['light', 1200, 1], ['light', 360, 1], ['light', 360, 2], ['dark', 1200, 1], ['dark', 360, 2], ['forced', 1200, 1], ['forced', 360, 1],
] as const)('is read, pressed and walked with keys: %s, %i px, text times %i', async (look, width, text) => {
  const tab = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: look === 'dark' ? 'dark' : 'light', forcedColors: look === 'forced' ? 'active' : 'none' });
  const errors: string[] = [];
  tab.on('pageerror', ({ message }) => errors.push(message));
  try {
    await tab.setContent(page.html);
    await tab.addStyleTag({ content: `${readFileSync(here('../styles.css'), 'utf8')}\nbody { margin: 0 } main { background: var(--vzf-surface); color: var(--vzf-ink); --vzf-text-scale: ${text} }` });
    await tab.addScriptTag({ type: 'module', content: page.script });
    const steps = () => tab.locator('#path li').allTextContents();
    const focused = () => tab.evaluate(() => document.activeElement!.textContent);
    const box = (name: string) => tab.locator('#shop g', { has: tab.getByText(name) }).last();
    const ok = async () => expect(await tab.evaluate(faults)).toEqual([]);
    await until(steps).toEqual(['The shop']);
    await box('Back of house').click();
    await until(steps).toEqual(['The shop', 'Back of house']);
    await box('Bakery').click();
    await until(steps).toEqual(['The shop', 'Back of house', 'Bakery']);
    await ok();

    const step = tab.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'Back of house' });
    await tab.keyboard.press('Shift+Tab');
    await tab.keyboard.press('Shift+Tab');
    expect(await focused()).toBe('Back of house');
    const ring = await step.evaluate((element) => { const { outlineStyle, boxShadow } = getComputedStyle(element); return { outline: outlineStyle !== 'none', shadow: boxShadow !== 'none' }; });
    expect(ring).toEqual(look === 'forced' ? { outline: true, shadow: false } : { outline: false, shadow: true });
    await tab.keyboard.press('Enter');
    await until(steps).toEqual(['The shop', 'Back of house']);
    expect(await focused()).toBe('Back of house'); // the pressed step is the last one now
    expect(await step.getAttribute('aria-current')).toBe('location');
    await until(() => tab.locator('#faults li').allTextContents()).toEqual(['Too hot', 'Light is out', 'Loud']);

    const elsewhere = (viewId: string, field: string, value: unknown) => tab.evaluate(async (pick) => {
      const { session, view } = window as unknown as { session: { dispatch(action: object): Promise<unknown> }; view: { refresh(): Promise<void> } };
      await session.dispatch({ verb: 'select', ...pick, cause: { requestedBy: 'user', computedBy: 'user', intent: 'from elsewhere' } });
      await view.refresh();
    }, { viewId, field, value });
    // somebody else goes to the first map while the focus is on a step that goes away
    await elsewhere('shop~things', 'area', null);
    await until(steps).toEqual(['The shop']);
    expect(await focused()).toBe('The shop');
    await elsewhere('shop~asks', 'ask', 4);
    const notice = tab.locator('#path p', { hasText: 'The edge from mixer to oven is still selected.' });
    await notice.waitFor();
    await ok();
    await notice.getByRole('button', { name: 'Let go' }).press('Enter');
    await notice.waitFor({ state: 'detached' });
    expect(await focused()).toBe('The shop');

    await tab.evaluate(() => (window as unknown as { longPath(): void }).longPath());
    await until(steps).toEqual(['The shop', '…', 'Rye', 'Donaudampfschifffahrtsgesellschaft']);
    await ok();
    await tab.getByRole('button', { name: 'Show 3 more steps' }).press('Enter');
    expect((await steps()).length).toBe(6);
    expect(await focused()).toBe('A department with a long name');
    await ok();
    expect(errors).toEqual([]);
  } finally {
    await tab.close();
  }
}, 60_000);

it('opens one map with a double click', async () => {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  try {
    await tab.setContent(page.html);
    await tab.addScriptTag({ type: 'module', content: page.script });
    const now = () => tab.evaluate(() => ({
      steps: [...document.querySelectorAll('#path li')].map(({ textContent }) => textContent), said: document.querySelector('#said')!.textContent,
      acts: (window as unknown as { session: { commits(scope: string): readonly unknown[] } }).session.commits('anywhere').length,
    }));
    const box = tab.locator('#shop g', { has: tab.getByText('Back of house') }).last();
    const { x, y, width, height } = (await box.boundingBox())!;
    const press = async (clickCount: number) => { await tab.mouse.down({ clickCount }); await tab.mouse.up({ clickCount }); };
    await tab.mouse.move(x + width / 2, y + height / 2);
    const { acts } = await now();
    await press(1);
    await until(async () => (await now()).steps).toEqual(['The shop', 'Back of house']);
    const opened = await now();
    expect(opened.acts).toBe(acts + 1);
    await press(2);
    await tab.waitForTimeout(200);
    expect(await now()).toEqual(opened);
    // the same press by itself is heard: a line runs there
    await press(1);
    await until(async () => (await now()).said).not.toBe(opened.said);
  } finally {
    await tab.close();
  }
}, 60_000);
