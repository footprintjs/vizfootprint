import type { ReactElement } from 'react';
import { currentNoteCitationGrant } from 'vizfootprint/session';
import { paragraphProps } from './paragraph.js';
import type { FindingReportProps } from './FindingReport.js';
import { observeNoteBookmarks, observeNoteSelections, readFinding, type Finding } from './inlineEvidence.js';

function PrintedFinding({ read, check }: { read: () => Finding | string; check: () => void }) {
  const finding = read();
  if (typeof finding === 'string') return <p>{finding}</p>;
  const figures = [...finding.figures.values()];
  function parts(words: Finding['caption']) {
    return words.map(({ text, evidence, gap }, i) => {
      if (evidence) return <span key={i}>{text}<sup>[{figures.indexOf(evidence) + 1}]</sup></span>;
      return gap ? <span key={i}>{text} ({gap})</span> : text;
    });
  }
  function draw({ chart, citation, ids }: (typeof figures)[number]) {
    check();
    return chart.render({ citation, highlighted: ids });
  }
  return <article>
    {finding.title.length > 0 && <h2>{parts(finding.title)}</h2>}
    <p style={{ whiteSpace: 'pre-wrap' }}>{parts(finding.caption)}</p>
    <p>— {finding.byline}</p>
    {figures.map((figure, i) =>
      <figure key={figure.instance}>
        <figcaption>[{i + 1}] {figure.chart.label}</figcaption>
        {draw(figure)}
      </figure>)}
  </article>;
}

/**
 * Make a static, noninteractive copy for a separately authorized export.
 * Supply React's renderToStaticMarkup to avoid bundling the server renderer
 * with the interactive reader. Each verified citation gets its own figure.
 */
export async function renderStaticReport(
  props: FindingReportProps, render: (element: ReactElement) => string,
): Promise<string> {
  const { session, access, signal, paragraphs } = props;
  const grant = currentNoteCitationGrant(session, access);
  if (!grant) throw new Error('The report is unavailable for this reader.');
  const { revision } = grant;
  const { head } = grant.session;
  const cursor = grant.session.cursor();
  const bookmarks = new Set<string>();
  const saved = new Set<string>();
  let live = true;
  const retire = (ids: Set<string>) => (id: string) => { if (ids.has(id)) live = false; };
  const stop = observeNoteBookmarks(grant.session, retire(bookmarks));
  const stopSaved = observeNoteSelections?.(grant.session, retire(saved));
  const check = () => {
    if (currentNoteCitationGrant(session, access) !== grant || !live || signal?.aborted ||
         grant.revision !== revision || grant.session.head !== head || grant.session.cursor() !== cursor) {
      throw new Error('The report changed while it was being prepared.');
    }
    return grant;
  };
  try {
    const elements = [];
    for (const [index, paragraph] of paragraphs.entries()) {
      check();
      const finding = await readFinding(grant.session, {
        ...paragraphProps(props, paragraph), repeat: 'citation',
        access: { as: access.as, currentGrant: check },
      }, bookmarks, saved);
      // Keep private rows out of the element props. A retained element must
      // requalify at evaluation time, including before each figure callback.
      const read = () => { check(); return finding; };
      elements.push(<PrintedFinding key={index} read={read} check={check} />);
    }
    check();
    const html = render(<div data-vzf="static-report">{elements}</div>);
    check();
    return html;
  } finally {
    live = false;
    stop?.();
    stopSaved?.();
  }
}
