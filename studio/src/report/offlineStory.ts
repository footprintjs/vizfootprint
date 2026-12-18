import type { ThemeMode, ThemeTokens } from 'vizfootprint/theme';
import { controls, style } from './offlinePage.js';

/** A single approved snapshot. Never pass a server address or an active chart session. */
export interface OfflineFigure {
  readonly title: string;
  readonly subject: string;
  readonly statistic: string;
  readonly scope: string;
  readonly window: string;
  readonly unit: string;
  /** PNG data URL. The host owns the image bytes and their disclosure. */
  readonly image: string;
  /** Supply a meaningful description for a reader who cannot see the plot. */
  readonly alt?: string;
}

export interface OfflineFinding {
  readonly title: string;
  readonly text: string;
  readonly focus?: string;
  readonly linked?: string;
  readonly charts: readonly OfflineFigure[];
}

const roles = { paper: 'paper', surface: 'panel', ink: 'ink', inkSoft: 'muted', line: 'line', brand: 'accent', brandTint: 'tint' };
const defaults = {
  light: { paper:'#f6f8f7', surface:'#ffffff', ink:'#142528', inkSoft:'#506368', line:'#d5dfde', brand:'#096a62', brandTint:'#dcefea' },
  dark: { paper:'#11181b', surface:'#192326', ink:'#f0f6f6', inkSoft:'#aec0c4', line:'#344447', brand:'#79dbc8', brandTint:'#203d3c' },
};

export interface OfflineStoryOptions {
  readonly title: string;
  readonly brand?: string;
  readonly theme?: ThemeMode;
  /** Optional three or six digit hex overrides. Plot colours remain as captured. */
  readonly colors?: Pick<NonNullable<ThemeTokens['colors']>, keyof typeof roles>;
  /** Offer Fit to screen, initially on in Slides. Blog and print keep natural sizing. */
  readonly fitToScreen?: boolean;
  readonly findings: readonly OfflineFinding[];
}

function text(input: string) {
  if (typeof input !== 'string' || input.length > 65_536) throw Error('Expected up to 65,536 characters of text.');
  return input.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function figure(chart: OfflineFigure) {
  const { image, title, unit } = chart;
  // Only an inline PNG produced by the caller. The signature check is not an image decoder.
  if (typeof image !== 'string' || image.length > 8_000_000 ||
      !/^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUg[a-zA-Z0-9+/]+={0,2}$/.test(image)) {
    throw Error('Expected a PNG data URL up to 8,000,000 characters.');
  }
  const description = chart.alt ?? title + ' (' + unit + ')';
  return `<figure>
    <figcaption>
      <h3>${text(title)}</h3>
      <span>${text(chart.subject)} · ${text(chart.statistic)} · ${text(unit)}</span>
    </figcaption>
    <img alt="${text(description)}" src="${image}">
    <footer>${text(chart.window)}<br>${text(chart.scope)}</footer>
  </figure>`;
}

function finding(item: OfflineFinding, index: number) {
  if (item.charts.length !== 1 && item.charts.length !== 2) throw Error('A finding needs one or two charts.');
  return `<article class="${item.charts.length === 1 ? 'single' : 'pair'}">
    <div class="summary">
      <small>Finding ${String(index + 1).padStart(2, '0')}</small>
      <h2>${text(item.title)}</h2>
      <p>${text(item.text)}</p>
      ${item.focus ? '<div class="focus">' + text(item.focus) + '</div>' : ''}
      ${item.linked ? '<div class="linked">' + text(item.linked) + '</div>' : ''}
    </div>
    <div class="plots">${item.charts.map(figure).join('')}</div>
  </article>`;
}

/** Experimental. Build a standalone Blog and Slides reader from already approved
 * findings. Recheck the grant before handing the document to the recipient.
 * No data resolver, chart actions or network access travel with the reader. */
export function renderOfflineStory(options: OfflineStoryOptions): string {
  const { findings, colors } = options;
  if (!findings.length || findings.length > 256) throw Error('Include 1 to 256 findings.');
  const title = text(options.title);
  const brand = text(options.brand ?? '');
  const theme = options.theme === 'dark' ? 'dark' : 'light';
  const palette = (Object.keys(roles) as (keyof typeof roles)[]).map(role => {
    const value = colors?.[role] ?? defaults[theme][role];
    if (typeof value !== 'string' || !/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value)) throw Error('Use a hex colour.');
    return '--' + roles[role] + ':' + value + ';';
  }).join(' ');
  let body = '';
  for (const [i, item] of findings.entries()) {
    body += finding(item, i);
    if (body.length > 32_000_000) throw Error('Story too large. Export fewer findings.');
  }
  return `<!doctype html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-uE03WOATAewBLyQVXRNTFoQv/tSqjxlD2tkLcFyT5ak='; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${brand ? brand + ' · ' : ''}${title}</title>
<style>:root { color-scheme:${theme}; ${palette} }
${style}</style>
</head>
<body>
<header id="mast">
  <div class="bar">
    <h1>${brand && '<b>' + brand + '</b>'}${title}</h1>
    <div id="formats" role="group" aria-label="Story format" hidden>
      <button id="blog" aria-pressed="true">Blog</button>
      <button id="slides" aria-pressed="false">Slides</button>
    </div>
  </div>
  <nav id="navigation" aria-label="Story slides" hidden>
    <button id="previous" aria-keyshortcuts="ArrowLeft Home">Previous</button>
    <span id="position" role="status" aria-atomic="true"></span>
    <button id="next" aria-keyshortcuts="ArrowRight End">Next</button>
    ${options.fitToScreen ? '<button id="fit" aria-pressed="true">Fit to screen</button>' : ''}
  </nav>
</header>
<main>${body}</main>
<script>${controls}</script>
</body>
</html>`;
}
