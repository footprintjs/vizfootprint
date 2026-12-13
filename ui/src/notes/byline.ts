/**
 * WHO WROTE A NOTE, IN WORDS — the one place those words are written.
 *
 * A note's record names its author: a person (`by`, as they gave it), the
 * analyst (an agent, with the model the record names), or a person's edit of
 * the analyst's words. The cell (`NoteCell`) prints the parts as tags; the
 * story (`toStory`) prints them as one line under the note. Both read them
 * here, so a reader of either sees the same words, and a model is said in
 * words, never by colour alone.
 */

/** What a note's record says about its author — the fields these words read. */
export interface NoteAuthor {
  readonly kind: 'human' | 'agent' | 'derived' | 'humanEdited';
  readonly by?: string;
  readonly model?: string;
}

// Keep one-argument formatters safe as Array.map callbacks. A callback
// index is never a display name, even when a host passes a bare function.
function agentLabel(name: unknown): string {
  return typeof name === 'string' && name.trim() ? name.trim() : 'the analyst';
}

/** The cell's tag for an agent's words: `by the analyst`, or `the analyst's words, edited`. Undefined for a person's own words, which the cell does not tag. */
export function analystTag(author: NoteAuthor): string | undefined;
export function analystTag(author: NoteAuthor, agentName?: string): string | undefined;
export function analystTag(author: NoteAuthor, agentName?: string): string | undefined {
  if (author.kind === 'agent') return `by ${agentLabel(agentName)}`;
  if (author.kind === 'humanEdited') return "the analyst's words, edited";
  return undefined;
}

/** The model the record names, as words (`model m-1`); undefined when it names none. */
export function modelTag(author: NoteAuthor): string | undefined {
  return author.model === undefined ? undefined : `model ${author.model}`;
}

/**
 * The whole byline, as a story prints it under a note:
 * `by Ada` · `by a person` · `by the analyst, model m-1` ·
 * `the analyst's words, edited by Ada, model m-1`. A person who gave no name is
 * `a person`; nothing is invented beyond that.
 */
export function noteByline(author: NoteAuthor): string;
export function noteByline(author: NoteAuthor, agentName?: string): string;
export function noteByline(author: NoteAuthor, agentName?: string): string {
  const who =
    author.kind === 'human'
      ? `by ${author.by ?? 'a person'}`
      : author.kind === 'derived'
        ? 'derived by the library'
        : `${analystTag(author, agentName)!}${author.kind === 'humanEdited' && author.by !== undefined ? ` by ${author.by}` : ''}`;
  const model = modelTag(author);
  return model === undefined ? who : `${who}, ${model}`;
}

/**
 * The author as a NAME, for a sentence that says who wrote a note (`A note by
 * …`): `Ada` · `a person` · `the library` · `the analyst (model m-1)` ·
 * `the analyst (model m-1), edited by Ada`. The model stays beside the analyst
 * it belongs to, so an edit's person is never read as the model.
 */
export function noteAuthorName(author: NoteAuthor): string;
export function noteAuthorName(author: NoteAuthor, agentName?: string): string;
export function noteAuthorName(author: NoteAuthor, agentName?: string): string {
  const who = author.kind === 'human' ? (author.by ?? 'a person') : author.kind === 'derived' ? 'the library' : author.kind === 'agent' ? agentLabel(agentName) : 'the analyst';
  const named = author.model === undefined ? who : `${who} (model ${author.model})`;
  return author.kind === 'humanEdited' ? `${named}, edited${author.by === undefined ? '' : ` by ${author.by}`}` : named;
}

/** Whether two authors are the same as a byline says them: the same kind, name and model. */
export function sameAuthor(a: NoteAuthor, b: NoteAuthor): boolean {
  return a.kind === b.kind && a.by === b.by && a.model === b.model;
}

/**
 * The byline of a note whose title and words have different authors: each
 * said, so neither is credited with the other's words —
 * `title by Ada; words by the analyst (model m-1)`.
 */
export function slotsByline(title: NoteAuthor, words: NoteAuthor, agentName?: string): string {
  return `title by ${noteAuthorName(title, agentName)}; words by ${noteAuthorName(words, agentName)}`;
}
