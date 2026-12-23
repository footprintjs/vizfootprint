/**
 * THE TEXT TOOL — a note on the dashboard as a cockpit cell.
 *
 * A note is words with an author and refs: the chart text layer's `note:<id>`
 * subject. Reading it shows the title, the body with each cited phrase as its
 * own link (a click seeks the commit or the bookmark; pointing never does), and
 * whether the words went stale.
 * Editing it is typing: `#s12`, `@coastal` or `@[Formal wear]` become links
 * when the note is saved, `[your words](#s12)` ties your own words to a point
 * in the record (the brackets and the target leave the text; one ref spans
 * the words), and the picker inserts a mention for anything the session
 * holds. A link to a commit whose words state one number offers "check this
 * number" (`./NumberChecks.tsx`). Opening a stored note writes its refs back
 * in that notation (`vizfootprint/prose` · `unparseLinks`), so an agent's
 * links open the same way, and a mention-shaped word the note leaves unlinked
 * opens escaped (`\#1`), so a note that opens can be saved unchanged, except
 * for what the cell named when it opened: a link whose target no typed name
 * reaches (a commit the log does not hold, a bookmark gone or renamed past
 * what a link can type) opens as plain words with a line naming it, and a
 * check the door refuses (`./storedCheck.ts`) is named the same way. A note
 * the notation cannot say (overlapping refs, a link across a line) opens not
 * at all, with the sentence. A mention that resolves to nothing is refused
 * with its sentence — the words are never saved with a link silently missing.
 * Saving is a describe: one commit with a cause, like every other act — and
 * the editor stays open, words intact, until the session says it landed.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';
import { readLinks, resolveLinks } from 'vizfootprint/prose';
import type { MentionWorld, ProseRef, TypedText } from 'vizfootprint/prose';
import type { NoteView, ProseRefView, ProseStatusView } from '../adapter/types.js';
import type { PhraseLinking } from '../linkedPhrases/savedRows.js';
import { ProseText } from '../panels/ProseText.js';
import { analystTag, modelTag } from './byline.js';
import type { Linkable } from './linkables.js';
import { followMarks, openDraft, refsToSave } from './linkMarks.js';
import type { DroppedLink, LinkMark } from './linkMarks.js';
import { NumberChecks } from './NumberChecks.js';
import { heardWrite } from '../primitives/unknownWrite.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

/** What a save came back with: landed, refused with the session's sentence, or (`status`) an answer that never came, so the words may be saved. */
export type NoteSaveOutcome = { readonly ok: true } | { readonly ok: false; readonly sentence: string; readonly status?: 'unknown' };

export interface NoteCellProps {
  readonly note: NoteView;
  /** The mention grammar's world (see `mentionWorldOf`). */
  readonly world: MentionWorld;
  /** The picker's list (see `linkablesOf`). */
  readonly linkables: readonly Linkable[];
  /**
   * The tables the dashboard holds at the cursor (`state.tables`, by name).
   * A check must name a table on a dashboard with several, which a note
   * cannot do yet, so there the cell offers no box. Absent = not known (an
   * older wire): the boxes are offered and the save's answer says.
   */
  readonly tables?: readonly string[];
  /** Who is writing — stamped as the record's `by`. */
  readonly by?: string;
  /** Save one slot (null = back to nothing; a note whose slots are all nothing is gone). The answer decides whether the editor closes. */
  readonly onDescribe: (noteId: string, slot: 'title' | 'caption', record: Readonly<Record<string, unknown>> | null) => Promise<NoteSaveOutcome> | NoteSaveOutcome;
  /** A note not yet saved: it opens writing, and Cancel discards it (see `onDiscard`) — nothing is committed until the first Save. */
  readonly fresh?: boolean;
  /** Cancel on a fresh note: the host drops the unsaved cell. */
  readonly onDiscard?: () => void;
  /** A ref to a commit: go there. A refusal it answers (`{ ok: false, sentence }`, as `view.seek` does) is shown under the words (`ProseText`). */
  readonly onSeek?: (commitId: string) => unknown;
  /** A ref to a bookmark, by its ID (`b1`, …) — never its name, so a renamed bookmark keeps working. The host resolves the id and goes to the moment. */
  readonly onBookmark?: (bookmarkId: string) => unknown;
  /**
   * A ref to a saved selection, by its ID (`p1`, …) — never its name, so a
   * renamed picture keeps working. Clicking it APPLIES the saved logic (the
   * same act the panel's apply button performs, `view.applySaved(id)`); it
   * never seeks, because a picture is logic, not a moment.
   */
  readonly onSaved?: (savedId: string) => unknown;
  readonly describeCommit?: (commitId: string) => string | undefined;
  /** The one ref the note's words point at, on each change (pointer, else focus, else `null` — `ProseText`'s rule). Never an act — the cursor does not move. */
  readonly onPoint?: (ref: ProseRefView | null) => void;
  /**
   * Link the note's phrases to the charts, both ways (`../linkedPhrases`): pointing at (or focusing) a phrase that cites
   * a saved selection lights its rows on the dashboard's hover, and the hover marks every phrase holding any of them.
   * Never an act. Absent = the words link by click only, as before.
   */
  readonly linking?: PhraseLinking;
  /** Present mode: the words stay, the doors close. */
  readonly readOnly?: boolean;
  readonly className?: string;
}

/** A person's record for the note's words: a human edit of the agent's words keeps the agent's basis and model; fresh words are the person's. */
export function noteRecord(text: string, refs: readonly ProseRef[], current: ProseStatusView | undefined, by: string | undefined): Record<string, unknown> {
  const fromAgent = current?.author.kind === 'agent' || current?.author.kind === 'humanEdited';
  return {
    text,
    author: { kind: fromAgent ? 'humanEdited' : 'human', ...(by !== undefined ? { by } : {}), ...(fromAgent && current?.author.model !== undefined ? { model: current.author.model } : {}) },
    ...(refs.length > 0 ? { refs } : {}),
    ...(current !== undefined && current.levels.length > 0 ? { levels: current.levels } : {}),
    ...(fromAgent && current?.basis !== undefined ? { basis: current.basis } : {}),
  };
}

const GLYPH: Record<Linkable['kind'], string> = { saved: '💾', bookmark: '⚑', selection: '◎', commit: '#' };

/** The last two readings of the draft by its string: a change reads the new draft once, and the render after it reads none. */
function lastReads(): (typed: string) => TypedText {
  const kept = new Map<string, TypedText>();
  return (typed) => {
    const known = kept.get(typed);
    if (known !== undefined) return known;
    const read = readLinks(typed);
    kept.set(typed, read);
    if (kept.size > 2) kept.delete(kept.keys().next().value!);
    return read;
  };
}

export function NoteCell({ note, world, linkables, tables, by, onDescribe, fresh = false, onDiscard, onSeek, onBookmark, onSaved, describeCommit, onPoint, linking, readOnly = false, className }: NoteCellProps): JSX.Element {
  const title = note.prose.find((p) => p.slot === 'title');
  const caption = note.prose.find((p) => p.slot === 'caption');
  const analyst = caption === undefined ? undefined : analystTag(caption.author);
  const model = caption === undefined ? undefined : modelTag(caption.author);
  const [editing, setEditing] = useState(fresh);
  const [draftTitle, setDraftTitle] = useState('');
  const [draft, setDraft] = useState('');
  const [marks, setMarks] = useState<readonly LinkMark[]>([]);
  // the stored links the draft opened without (no typed name reaches their target): named until the save leaves them off
  const [dropped, setDropped] = useState<readonly DroppedLink[]>([]);
  const [pick, setPick] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const area = useRef<HTMLTextAreaElement | null>(null);
  const pendingCaret = useRef<number | null>(null);
  // where the writer last was IN THE WORDS — null until the textarea has been touched. Clicking Insert moves the
  // focus to the picker, so the live selection cannot be asked at insert time: it is remembered as it is made.
  const caret = useRef<{ readonly start: number; readonly end: number } | null>(null);
  const problemsId = useId();
  const remember = (e: { readonly currentTarget: HTMLTextAreaElement }): void => {
    caret.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd };
  };

  // the caret lands after an inserted mention once React has written the new value — no timer, no stale caret between two quick picks
  useIsomorphicLayoutEffect(() => {
    const at = pendingCaret.current;
    if (at === null) return;
    pendingCaret.current = null;
    caret.current = { start: at, end: at }; // a second pick with no click in between lands after the first
    const ta = area.current!; // a caret is pending only after an insert, and an insert happens only while the textarea is mounted
    ta.focus();
    ta.setSelectionRange(at, at);
  }, [draft]);

  // Present mode can start while a note is open: the doors close, so the editor closes with them — and an unsaved fresh note goes back to the host
  useEffect(() => {
    if (readOnly && editing) close();
  }, [readOnly, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  // the draft is read ONCE per change: that one reading feeds the marks (./linkMarks.ts), the checks and the save
  const [read] = useState(lastReads);
  const parsed = useMemo(() => resolveLinks(read(draft), world), [draft, world, read]);
  const setWords = (next: string): void => {
    const after = read(next);
    setMarks((before) => followMarks(read(draft), before, after));
    setDraft(next);
  };
  const begin = (): void => {
    // the stored words open in the notation, so a link an agent wrote opens the way a person types one
    const opened = caption !== undefined ? openDraft(caption.text, caption.refs ?? [], world, tables) : { ok: true as const, typed: '', marks: [], dropped: [] };
    if (!opened.ok) {
      setProblems([opened.sentence]); // the note stays as it is: nothing it holds is lost to an editor that cannot say it
      return;
    }
    setDraftTitle(title?.text ?? '');
    setDraft(opened.typed);
    setMarks(opened.marks);
    setDropped(opened.dropped);
    setProblems([]);
    setEditing(true);
  };
  const close = (): void => {
    setProblems([]);
    setEditing(false);
    if (fresh) onDiscard?.();
  };
  /** Put a mention at the caret the writer last had in the words, else at the end — a textarea never touched has no caret to go back to. */
  const insert = (mention: string): void => {
    const at = caret.current;
    const before = draft.slice(0, at !== null ? at.start : draft.length);
    const after = at !== null ? draft.slice(at.end) : '';
    const pad = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    setWords(`${before}${pad}${mention} ${after}`);
    pendingCaret.current = before.length + pad.length + mention.length + 1;
  };
  const refuse = (sentences: readonly string[]): void => {
    setProblems(sentences);
    /* v8 ignore next -- the cell unmounted while its save was in flight: there is no textarea left to put the writer back in */
    area.current?.focus(); // refused while writing: the writer's place is in the words
  };
  const save = async (): Promise<void> => {
    if (saving) return; // one save at a time — Enter in the title while the first is on its way is not a second one
    const unresolved = parsed.links.flatMap((l) => (l.sentence !== undefined ? [l.sentence] : []));
    if (unresolved.length > 0) {
      refuse(unresolved); // refused with the sentence — a link is never silently missing
      return;
    }
    if (parsed.text.trim().length === 0) {
      refuse(['a note needs words — remove it instead, if it has nothing to say']);
      return;
    }
    setSaving(true);
    try {
      const body = await heardWrite(() => onDescribe(note.id, 'caption', noteRecord(parsed.text, refsToSave(parsed, marks, tables), caption, by)));
      if (!body.ok) {
        refuse([body.sentence]); // the words stay in the editor: nothing typed is lost to a refusal
        return;
      }
      const t = draftTitle.trim();
      if (t !== (title?.text ?? '')) {
        const head = await heardWrite(() => onDescribe(note.id, 'title', t.length === 0 ? null : { text: t, author: { kind: 'human', ...(by !== undefined ? { by } : {}) } }));
        if (!head.ok) {
          refuse([`the words were saved; the title ${head.status === 'unknown' ? 'may not have been' : 'was not'} — ${head.sentence}`]);
          return;
        }
      }
      setProblems([]);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };
  // one removal at a time: the button is out while the slots go, so a second click cannot send the same null describes twice
  const remove = async (): Promise<void> => {
    setRemoving(true);
    try {
      for (const slot of ['caption', 'title'] as const) {
        if (note.prose.find((p) => p.slot === slot) === undefined) continue;
        const r = await heardWrite(() => onDescribe(note.id, slot, null));
        if (!r.ok) {
          setProblems([r.sentence]);
          return;
        }
      }
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className={`vzf vzf-note${className ? ' ' + className : ''}`} role="article" aria-label={title?.text ?? `note ${note.id}`} data-vzf="note" data-note={note.id}>
      {!editing ? (
        <>
          {title !== undefined && <h3 className="vzf-note-title">{title.text}</h3>}
          {caption !== undefined ? (
            <div className={`vzf-note-body${caption.status === 'stale' ? ' vzf-note-stale' : ''}`}>
              {/* the light marks a model writes (**bold**, `code`) are formatting here too — a reply added to the dashboard reads the way it read in the panel */}
              <ProseText markdown text={caption.text} refs={caption.refs} describeCommit={describeCommit} onSeek={onSeek} onBookmark={onBookmark} onSaved={onSaved} onPoint={onPoint} linking={linking} />
            </div>
          ) : (
            <div className="vzf-note-body vzf-soft">(no words yet)</div>
          )}
          <div className="vzf-note-meta">
            {analyst !== undefined && <span className="vzf-note-tag">{analyst}</span>}
            {/* the model the record names, in words: who decided is read, never told by colour alone */}
            {model !== undefined && (
              <span className="vzf-note-tag" data-vzf="note-model">
                {model}
              </span>
            )}
            {caption !== undefined && caption.status === 'stale' && <span className="vzf-note-tag vzf-note-tag-stale">stale · {caption.changed.join(', ')} moved</span>}
            {!readOnly && (
              <span className="vzf-note-actions">
                <button type="button" className="vzf-note-btn" onClick={begin} aria-label={`edit note ${note.id}`}>
                  Edit
                </button>
                <button type="button" className="vzf-note-btn" disabled={removing} onClick={() => void remove()} aria-label={`remove note ${note.id}`} title="Take the words off the dashboard — the steps stay">
                  {removing ? 'Removing…' : 'Remove'}
                </button>
              </span>
            )}
          </div>
        </>
      ) : (
        <form
          className="vzf-note-editor"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input className="vzf-note-title-input" aria-label="note title" placeholder="a title (optional)" value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
          <textarea
            ref={area}
            className="vzf-note-textarea"
            aria-label="note words"
            aria-invalid={problems.length > 0}
            aria-describedby={problems.length > 0 ? problemsId : undefined}
            rows={4}
            value={draft}
            onChange={(e) => setWords(e.target.value)}
            onSelect={remember}
            onKeyUp={remember}
            onClick={remember}
            onBlur={remember}
            placeholder="Write here. #s12 links a step, @[a saved selection] or @[a bookmark] links by name, [your words](#s12) links your own words — or pick one below and press Insert."
          />
          <NumberChecks links={parsed.links} marks={marks} dropped={dropped} tables={tables} onToggle={(index, checked) => setMarks((m) => m.map((mark, at) => (at === index ? { ...mark, checked } : mark)))} />
          <div className="vzf-note-linker">
            <label className="vzf-soft">
              Link{' '}
              <select aria-label="a link to insert" value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">to a selection, bookmark or step…</option>
                {linkables.map((l) => (
                  <option key={`${l.kind}:${l.mention}`} value={l.mention}>
                    {GLYPH[l.kind]} {l.label} — {l.description}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="vzf-note-btn"
              disabled={pick === ''}
              aria-label="insert the link"
              onClick={() => {
                // the pick is the MENTION, never a position in the list: a poll between the pick and this click reorders
                // the offers (a new commit shifts every one of them), and a position would then insert somebody else's link
                const row = linkables.find((l) => l.mention === pick);
                if (row === undefined) {
                  setProblems(['that link is no longer offered — pick again']);
                  setPick('');
                  return;
                }
                setProblems([]);
                insert(row.mention);
                setPick('');
              }}
            >
              Insert
            </button>
          </div>
          <div className="vzf-note-actions">
            <button type="submit" className="vzf-note-btn vzf-note-save" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="vzf-note-btn" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {problems.length > 0 && (
        <ul id={problemsId} className="vzf-note-problems" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
