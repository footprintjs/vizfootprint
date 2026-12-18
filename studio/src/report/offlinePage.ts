// One copy of each image serves both formats. Blog remains readable when scripting is disabled.
// The CSP pins this literal script. The reader test checks its hash in the emitted document.
export const controls = `(function () {
  const frame = document.querySelector('main');
  const articles = Array.from(frame.querySelectorAll(':scope > article'));
  const byId = id => document.getElementById(id);
  const mast = byId('mast'), blog = byId('blog'), slides = byId('slides');
  const previous = byId('previous'), next = byId('next'), position = byId('position');
  const fit = byId('fit');
  let active = 0;
  function measure() {
    if (!frame.hasAttribute('data-vzf-slide-fit')) return;
    const page = articles[active];
    const scale = Math.min(1, frame.clientWidth / (page.scrollWidth || 1),
      frame.clientHeight / (page.offsetHeight || 1));
    page.style.transformOrigin = page.scrollWidth > frame.clientWidth ? 'top left' : 'top center';
    if (scale > 0) page.style.transform = 'scale(' + scale + ')';
  }
  const observer = fit && typeof ResizeObserver !== 'undefined' && new ResizeObserver(measure);
  if (fit) {
    fit.hidden = !observer;
    fit.onclick = () => {
      fit.setAttribute('aria-pressed', String(fit.getAttribute('aria-pressed') !== 'true'));
      present(true, active);
    };
  }
  function present(sliding, index) {
    observer && observer.disconnect();
    articles[active].style.removeProperty('transform');
    articles[active].style.removeProperty('transform-origin');
    active = Math.max(0, Math.min(index, articles.length - 1));
    blog.setAttribute('aria-pressed', String(!sliding));
    slides.setAttribute('aria-pressed', String(sliding));
    byId('navigation').hidden = !sliding;
    previous.disabled = active === 0;
    next.disabled = active === articles.length - 1;
    position.textContent = (active + 1) + ' of ' + articles.length;
    articles.forEach((article, i) => { article.hidden = sliding && i !== active; });
    const current = articles[active];
    const fitted = !!observer && sliding && fit.getAttribute('aria-pressed') === 'true';
    frame.toggleAttribute('data-vzf-slide-fit', fitted);
    if (fitted) {
      observer.observe(frame);
      observer.observe(current);
      measure();
      return;
    }
    current.style.scrollMarginTop = mast.offsetHeight + 'px';
    current.scrollIntoView?.({ block: 'start' });
  }
  blog.onclick = () => present(false, active);
  slides.onclick = () => {
    const top = mast.getBoundingClientRect().bottom;
    const first = articles.findIndex(a => !a.hidden && a.getBoundingClientRect().bottom > top + 24);
    present(true, first < 0 ? active : first);
  };
  previous.onclick = () => present(true, active - 1);
  next.onclick = () => present(true, active + 1);
  document.addEventListener('keydown', event => {
    if (byId('navigation').hidden || event.defaultPrevented || event.isComposing ||
        event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    const index = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: articles.length - 1 }[event.key];
    if (typeof index !== 'number') return;
    event.preventDefault();
    if (index >= 0 && index < articles.length) present(true, index);
  });
  byId('formats').hidden = false;
})();`;

export const style = `
* { box-sizing:border-box }
[hidden] { display:none !important }
body { margin:0; background:var(--paper); color:var(--ink); font:16px/1.5 system-ui,sans-serif }
h1,h2,h3,p,figure { margin:0 }
#mast { position:sticky; top:0; z-index:1; background:var(--paper); border-bottom:1px solid var(--line) }
main,.bar,nav { width:min(76rem,92%); margin:auto }
.bar,nav,#formats { display:flex; align-items:center; gap:12px }
.bar { min-height:68px; justify-content:space-between }
h1 { overflow-wrap:anywhere; font-size:16px; font-weight:550; letter-spacing:-.025em }
h1 b { padding-right:14px; margin-right:14px; border-right:1px solid var(--line); color:var(--accent); font-size:20px }
#formats { gap:3px; padding:3px; background:var(--panel); border:1px solid var(--line); border-radius:11px }
button { border:none; background:transparent; color:var(--muted); font:600 14px/1.25 system-ui,sans-serif;
  padding:9px 15px; cursor:pointer; border-radius:7px }
button:enabled:hover { color:var(--ink); background:var(--tint) }
button:focus-visible { outline:2px solid var(--accent); outline-offset:2px }
button:disabled { opacity:.45; cursor:default }
button[aria-pressed=true] { background:var(--tint); color:var(--accent) }
nav { justify-content:center; padding-bottom:8px; font-size:14px; font-variant-numeric:tabular-nums }
nav button { color:var(--accent) }
#next::after { content:' →' }
#previous::before { content:'← ' }
article { display:grid; grid-template-columns:minmax(0,1fr); gap:22px; padding:clamp(26px,4vw,48px) 0; overflow-wrap:anywhere }
article + article { border-top:1px solid var(--line) }
.summary { min-width:0 }
small { display:flex; align-items:center; gap:9px; font:650 12px/1.5 ui-monospace,monospace;
  text-transform:uppercase; letter-spacing:.09em; color:var(--accent) }
small::before { content:''; width:24px; height:2px; background:currentColor }
h2 { font-size:clamp(26px,3vw,39px); line-height:1.14; letter-spacing:-.035em; font-weight:680;
  text-wrap:balance; margin:10px 0 12px }
p { max-width:72ch; font-size:clamp(16px,1.4vw,18px); line-height:1.55 }
.focus,.linked { margin-top:10px; font-size:14px; color:var(--muted) }
.linked { color:var(--accent); font-weight:600 }
.plots { display:grid; gap:18px; min-width:0; grid-template-columns:minmax(0,1fr) }
figure { min-width:0; padding:clamp(12px,1.5vw,20px); background:var(--panel);
  border:1px solid var(--line); border-radius:13px; break-inside:avoid }
h3 { font-size:18px; letter-spacing:-.015em; line-height:1.3; margin-bottom:4px }
figcaption span,footer { color:var(--muted); font-size:14px; line-height:1.45 }
img { display:block; width:100%; height:auto; margin:14px 0 }
footer { padding-top:10px; border-top:1px solid var(--line) }
@media (min-width:54rem) {
  .single { grid-template-columns:minmax(0,2fr) minmax(0,3fr); align-items:center; gap:4% }
  .pair .plots { grid-template-columns:repeat(2,minmax(0,1fr)) }
  body:has(#slides[aria-pressed=true]) article { padding:clamp(12px,2vh,24px) 0; gap:16px }
  body:has(#slides[aria-pressed=true]) figure { padding:16px }
  body:has(#slides[aria-pressed=true]) img { margin:9px 0 }
  body:has(#slides[aria-pressed=true]) .focus { display:inline-block; margin-right:12px }
  body:has(#slides[aria-pressed=true]) .linked { display:inline-block }
}
@media (max-width:32rem) {
  h1 { font-size:14px } h1 b { display:block; border:0; font-size:16px }
  button { padding:10px 12px }
}
@media screen {
  body:has(main[data-vzf-slide-fit]) {
    height:100vh; height:100dvh; display:grid; grid-template-rows:auto minmax(0,1fr);
    overflow-anchor:none;
  }
  body:has(main[data-vzf-slide-fit]) .bar { min-height:50px }
  main[data-vzf-slide-fit] { margin:0 auto; min-height:0; overflow:clip }
  main[data-vzf-slide-fit] > article { transform-origin:top center; padding:10px 5px; gap:12px; border:0 }
  main[data-vzf-slide-fit] article article { padding:0; gap:10px }
  main[data-vzf-slide-fit] .summary h2 { font-size:clamp(23px,3.8vh,34px); margin:5px 0 }
  main[data-vzf-slide-fit] .summary p { margin:4px 0 }
  main[data-vzf-slide-fit] figure { padding:12px }
  main[data-vzf-slide-fit] figure img { max-height:clamp(170px,34dvh,380px); object-fit:contain; margin:6px auto }
  main[data-vzf-slide-fit] .plots { gap:12px }
  #navigation:has(#fit) { gap:6px; flex-wrap:wrap }
  #navigation:has(#fit) button { padding:9px clamp(5px,1vw,14px) }
}
@media print {
  main > article { transform:none !important }
  #mast { position:static }
  #formats, nav { display:none }
  main article[hidden] { display:grid !important }
  article { break-inside:avoid }
}`;
