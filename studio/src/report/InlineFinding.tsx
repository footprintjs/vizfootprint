import { useEffect, useMemo, useReducer, useState, type JSX, type ReactNode } from 'react';
import { useEmphasis } from './emphasis.js';
import { StickySection } from './StickySection.js';
import { CitedLink } from 'vizfootprint/ui/phrases';
import { grantFor, observeNoteBookmarks, observeNoteSelections, readFinding, type Finding, type InlineFindingProps } from './inlineEvidence.js';

/** One saved finding. Focusing its words is strictly local, even while a story is being explored. */
export function InlineFinding(props: InlineFindingProps): JSX.Element {
  const { session, noteCommitId, charts, access, signal, repeat } = props;
  const grant = grantFor(props);
  const head = grant?.session.head;
  const [generation, refresh] = useReducer((n: number) => n + 1, 0);
  const request = useMemo(() => {
    const revision = grant?.revision;
    const current = () => !signal?.aborted && grant !== undefined && grantFor(props) === grant
      && grant.revision === revision && grant.session.head === head;
    return { grant, current };
  }, [session, noteCommitId, charts, access, signal, grant, head, repeat, generation, props.agentName]);
  const [answer, setAnswer] = useState<{ request: typeof request; value: Finding | string; current: () => boolean }>();
  useEffect(() => {
    const { grant, current } = request;
    if (!grant || !current()) return;
    let live = true;
    // A pointer can enter an old button before React paints the replacement.
    // Its paragraph and any pending row read must see the same retirement.
    const stillCurrent = () => live && current();
    const finish = (value: Finding | string) => {
      if (live) setAnswer({ request, value, current: stillCurrent });
    };
    const abort = () => {
      finish('The finding is closed.');
      live = false;
    };
    signal?.addEventListener('abort', abort);
    // Retire this read as soon as the frame is replaced, including inside a
    // native citation read that has not yet finished waiting for its rows.
    const scoped = { as: access.as, currentGrant: () => stillCurrent() ? grant : undefined };
    const bookmarks = new Set<string>();
    const saved = new Set<string>();
    const changed = (ids: Set<string>) => (id: string) => {
      if (live && ids.has(id)) {
        live = false;
        refresh();
      }
    };
    const stop = observeNoteBookmarks(grant.session, changed(bookmarks));
    const stopSaved = observeNoteSelections?.(grant.session, changed(saved));
    void readFinding(grant.session, { ...props, access: scoped }, bookmarks, saved).then(finish, () => finish('The saved evidence could not be read.'));
    return () => {
      live = false;
      stop?.();
      stopSaved?.();
      signal?.removeEventListener('abort', abort);
    };
  }, [request]);
  let status = 'Reading the saved evidence…';
  if (answer?.request === request) {
    if (typeof answer.value !== 'string') {
      return <Paragraph key={props.layout} finding={answer.value} current={answer.current} options={props} />;
    }
    status = answer.value;
  }
  return <p role="status">{request.current() ? status : 'The finding is unavailable for this reader.'}</p>;
}

// Grid decisions follow the actual reading column, even in a narrow panel on a wide page.
function grid(columns: number) {
  return {
    display: 'grid', gap: '1rem', alignItems: 'center',
    gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, max(19rem, (100% - ${columns - 1}rem) / ${columns})), 1fr))`,
  };
}

function Paragraph({ finding, current, options }: { finding: Finding; current: () => boolean; options: InlineFindingProps }): JSX.Element {
  // A title and a caption can have identical refs, even identical spans.
  // Point at a phrase's position in this finding, never at ref equality.
  const { active, enter, leave, dismiss, activeButton } = useEmphasis();
  if (!current()) return <p role="status">The finding is unavailable for this reader.</p>;
  const lit = active === null ? undefined : [...finding.title, ...finding.caption][active]!.evidence;
  function words(part: Finding['caption'][number], i: number) {
    if (!part.ref) return part.text;
    if (!part.evidence) {
      // Keep the visible reason with the words. A refused target must not
      // survive as a commit, bookmark or saved-selection ID in the DOM.
      return <CitedLink key={i} link={{ kind: 'broken', ref: {}, className: 'vzf-phrase vzf-phrase-plain' }} sentence={part.gap}>{part.text}</CitedLink>;
    }
    const exit = () => leave('pointer', i);
    return (
      <button key={i} type="button" className="vzf-phrase vzf-story-phrase" data-vzf="inline-phrase"
        ref={i === active ? activeButton : undefined} aria-label={part.label} title={part.label}
        data-hovered={i === active ? 'all' : undefined} aria-description={`Highlights the cited marks in ${part.evidence.chart.label}`}
        onPointerEnter={() => enter('pointer', i)} onPointerLeave={exit} onPointerCancel={exit}
        onFocus={() => enter('focus', i)} onBlur={() => leave('focus', i)}
        onClick={(e) => e.currentTarget.focus()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            dismiss();
            e.currentTarget.blur();
          }
        }}>
        {part.text}
      </button>
    );
  }

  const count = finding.figures.size;
  const beside = options.layout === 'beside' || (options.layout !== 'below' && count === 1);
  const columns = Math.min(count || 1, options.columns ?? 3);
  const figures = [...finding.figures].map(([id, { chart, citation }]) => (
    <figure key={id} data-vzf="inline-chart" style={{ minWidth: 0, margin: 0 }}>
      <figcaption>{chart.label}</figcaption>
      {chart.render({ citation, highlighted: lit?.instance === id ? lit.ids : [] })}
    </figure>
  ));
  const title = finding.title.length > 0 && <h2>{finding.title.map(words)}</h2>;
  // Split plain runs only, after resolving spans against the original text.
  const groups: ReactNode[][] = [[]];
  finding.caption.forEach((part, i) => {
    const node = words(part, i + finding.title.length);
    if (typeof node !== 'string') groups.at(-1)!.push(node);
    else node.split(/\r?\n(?:[ \t]*\r?\n)+/).forEach((line, index) => {
      if (index) groups.push([]);
      if (line) groups.at(-1)!.push(line);
    });
  });
  const body = <>
    {groups.map((parts, i) => parts.length > 0 && <p key={i}>{parts}</p>)}
    <p className="vzf-story-note-by">— {finding.byline}</p>
  </>;
  if (options.layout === 'sticky' && count) {
    return <StickySection id={options.id} title={title} body={body} figures={figures} grid={grid(columns)} inset={options.stickyTop} />;
  }
  return (
    <article id={options.id} data-vzf="inline-finding" style={grid(beside && count ? 2 : columns)}>
      <header style={{ gridColumn: beside ? 'auto' : '1 / -1', overflowWrap: 'anywhere' }}>
        {title}{body}
      </header>
      {beside && count > 1 ? <div data-vzf="inline-figures" style={grid(columns)}>{figures}</div> : figures}
    </article>
  );
}
