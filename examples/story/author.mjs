/**
 * THE AUTHOR — an analyst's six beats, acted on a real session and recorded.
 *
 * Every act goes through the session's own doors (`dispatch`, `saveSelection`,
 * `bookmark`), exactly as a person at the desk would make it, so the log the
 * page replays is a log the library wrote. The words of each beat are the
 * dashboard's `describe`d caption, TYPED the way a person types them —
 * `[words](@[a saved selection])`, `[words](#s3)`, `[words](@[a bookmark])` —
 * and read by the library's own `parseLinks` into the text and its refs. The
 * session's describe door then judges every ref: a citation that named nothing
 * would refuse the act, and this script would stop with the session's sentence.
 *
 * Numbers in the words are READ from the session after the act that makes them
 * true, never written down here, and the counts the story leans on carry a
 * claim (`{ measure: 'rows' }`) that the library checks at every read.
 *
 * Phrases about a SET OF ROWS cite a saved selection, so a reader's tool that
 * lights the marks a phrase names can find them from the ref alone.
 */
import { buildDashboard } from 'vizfootprint/def';
import { parseLinks, wordsNumber } from 'vizfootprint/prose';
import { BRANCHES, LIMIT_DAYS } from './loans.mjs';
import { SYNTHETIC_SENTENCE, storyDef } from './def.mjs';

/** @typedef {import('vizfootprint/log').CommitRecord} CommitRecord */
/** @typedef {import('vizfootprint/def').SavedSelection} SavedSelection */
/** @typedef {import('vizfootprint/def').Bookmark} Bookmark */
/** @typedef {import('vizfootprint/session').InteractionSession} InteractionSession */
/** @typedef {import('vizfootprint/prose').ProseRef} ProseRef */

/** The beats, in story order: the bookmark names a reader sees as headings. */
export const BEATS = /** @type {const} */ (['The question', 'A first look', 'Only the late loans', 'Tool by tool, branch by branch', 'The ladders, and one long loan', 'What the record shows']);

/** The saved selections the words cite, by name — each a set of rows. */
export const SAVED = /** @type {const} */ ({ late: 'late loans', ladders: 'late ladders', harbor: 'late loans at Harbor' });

/**
 * @typedef {object} AuthoredStory
 * @property {readonly CommitRecord[]} log every commit, in the order the session holds them
 * @property {readonly Bookmark[]} bookmarks the beats
 * @property {readonly SavedSelection[]} saved the saved selections the words cite
 */

/** @param {string} intent */
const cause = (intent) => ({ requestedBy: /** @type {const} */ ('user'), computedBy: /** @type {const} */ ('user'), intent });

/**
 * Stop with the session's own sentence when it refuses — a story built past a
 * refused act would tell something that did not happen.
 *
 * @template {{ ok: boolean }} R
 * @param {string} what
 * @param {R} result
 * @returns {R}
 */
function landed(what, result) {
  if (result.ok) return result;
  throw new Error(`${what} was refused: ${JSON.stringify(result)}`);
}

/**
 * The names a typed mention may reach, read off the session as it stands —
 * the same three maps a note editor hands `parseLinks`. A commit is labelled by
 * the intent its act carried, which is what the story's citation strip prints.
 *
 * @param {InteractionSession} session
 */
function worldOf(session) {
  return {
    commits: new Map(session.commits('anywhere').map((c) => [c.id, c.cause.intent ?? c.id])),
    bookmarks: new Map(session.bookmarks().map((b) => [b.name, b.id])),
    saved: new Map(session.saved().map((s) => [s.name, s.id])),
  };
}

/**
 * Read the typed words into text + refs with the library's reader, and put a
 * `rows` claim on every commit ref whose words state one number — so in this
 * story the words of a commit ref state a number only when it is the count of
 * rows the dashboard kept at that commit, and the library checks it.
 *
 * @param {InteractionSession} session
 * @param {string} typed
 * @returns {{ text: string, refs: readonly ProseRef[] }}
 */
export function readTyped(session, typed) {
  const parsed = parseLinks(typed, worldOf(session));
  /** @type {ProseRef[]} */
  const refs = [];
  for (const link of parsed.links) {
    if (link.ref === undefined) throw new Error(`"${link.words}" cites nothing: ${link.sentence ?? 'no sentence'}`);
    const number = link.ref.commit === undefined ? undefined : wordsNumber(link.words);
    refs.push(number !== undefined && 'value' in number ? { ...link.ref, claim: { measure: /** @type {const} */ ('rows'), value: number.value } } : link.ref);
  }
  return { text: parsed.text, refs };
}

/**
 * One beat's words: describe the dashboard's caption, then name the moment.
 *
 * @param {InteractionSession} session
 * @param {string} label
 * @param {string} typed
 */
async function beat(session, label, typed) {
  const record = { ...readTyped(session, typed), author: { kind: /** @type {const} */ ('human') } };
  landed(`the words of "${label}"`, await session.dispatch({ verb: 'describe', viewId: 'dashboard', slot: 'caption', record, cause: cause('write the caption for this beat') }));
  landed(`the bookmark "${label}"`, session.bookmark(label));
}

/**
 * The commit an act landed, by id.
 *
 * @param {string} what
 * @param {{ ok: boolean, commit?: { id: string } }} result
 */
function commitOf(what, result) {
  landed(what, result);
  if (result.commit === undefined) throw new Error(`${what} landed no commit`);
  return result.commit.id;
}

/**
 * How many rows the whole dashboard keeps right now — every filter in force.
 *
 * @param {InteractionSession} session
 */
async function keptRows(session) {
  return (await session.selectedRows()).length;
}

/**
 * Act the story out on a fresh session over `csv` and return what the page carries.
 *
 * @param {string} csv
 * @param {string} sketchSvg
 * @returns {Promise<AuthoredStory>}
 */
export async function authorStory(csv, sketchSvg) {
  const session = buildDashboard(storyDef(csv, sketchSvg)).createSession({ as: 'user' });
  const rows = await session.selectedRows();
  const longest = Math.max(...rows.map((r) => Number(r['days'])));
  const late = /** @type {const} */ ([LIMIT_DAYS + 1, longest]);

  // The sets of rows the words will name, saved first: a saved selection is logic beside the log,
  // and the describe door judges a citation against the pictures the store holds.
  const lateDays = { viewId: 'days', kind: /** @type {const} */ ('interval'), field: 'days', value: late };
  landed('saving the late loans', session.saveSelection(SAVED.late, { conditions: [lateDays] }));
  landed('saving the late ladders', session.saveSelection(SAVED.ladders, { conditions: [lateDays, { viewId: 'tools', kind: 'point', field: 'tool', value: 'Ladder' }] }));
  landed('saving the late Harbor loans', session.saveSelection(SAVED.harbor, { conditions: [lateDays, { viewId: 'tools', kind: 'point', field: 'branch', value: 'Harbor' }] }));

  // 1 — the question
  await beat(
    session,
    BEATS[0],
    `${SYNTHETIC_SENTENCE} A tool library lent ${String(rows.length)} tools from three branches in a year. Most come back within a week, but [some are kept past the ${String(LIMIT_DAYS)}-day limit](@[${SAVED.late}]). Which loans run late: is it the tools, the branches, or the time of year?`,
  );

  // 2 — a first look: lending by branch
  const byBranch = commitOf('showing loans per branch', await session.dispatch({ verb: 'reencode', viewId: 'tools', channel: 'x', field: 'branch', cause: cause('count the loans per branch') }));
  const perBranch = BRANCHES.map((b) => `${b} ${String(rows.filter((r) => r['branch'] === b).length)}`).join(', ');
  await beat(
    session,
    BEATS[1],
    `First, volume. [Each branch lends about as many tools as the others](#${byBranch}): ${perBranch}. The histogram of days kept has a long right tail, so a few loans stay out far longer than the rest.`,
  );

  // 3 — a filter: only the late loans
  const filtered = commitOf('keeping the late loans', await session.dispatch({ verb: 'filter', viewId: 'days', field: 'days', range: late, cause: cause(`keep the loans kept more than ${String(LIMIT_DAYS)} days`) }));
  const lateCount = await keptRows(session);
  const lateRows = await session.selectedRows();
  const harborLate = lateRows.filter((r) => r['branch'] === 'Harbor').length;
  await beat(
    session,
    BEATS[2],
    `Keep only the loans kept more than ${String(LIMIT_DAYS)} days: [${String(lateCount)} loans](#${filtered}) of ${String(rows.length)}. Volume was even, but the late ones are not: [${String(harborLate)} of them went out from Harbor](@[${SAVED.harbor}]).`,
  );

  // 4 — a comparison between groups: grouped bars, overlaid histograms
  const split = commitOf('splitting each tool by branch', await session.dispatch({ verb: 'reencode', viewId: 'tools', bindings: { x: 'tool', group: 'branch' }, cause: cause('count the late loans per tool, one bar per branch') }));
  commitOf('overlaying the branches', await session.dispatch({ verb: 'reencode', viewId: 'days', channel: 'group', field: 'branch', cause: cause('overlay one histogram per branch') }));
  await beat(
    session,
    BEATS[3],
    `Split [the late loans](@[${SAVED.late}]) by tool, one bar per branch: [ladders and tents stand out, and Harbor's bars carry them](#${split}). Overlaid by branch, the histogram of days kept shows Harbor's outline reaching furthest to the right.`,
  );

  // 5 — the outlier and the season, called out by the chart's notes
  const ladders = commitOf('picking the ladders', await session.dispatch({ verb: 'select', viewId: 'tools', field: 'tool', value: 'Ladder', cause: cause('pick the ladders') }));
  const ladderCount = await keptRows(session);
  await beat(
    session,
    BEATS[4],
    `[Pick the ladders](#${ladders}). On the chart of every loan by the day it went out, [the ${String(ladderCount)} late ladders](@[${SAVED.ladders}]) gather in the shaded weeks, mid-June to August. The arrow marks one ladder kept ${String(longest)} days, the longest loan in the data.`,
  );

  // 6 — the finding
  const ladderRows = await session.selectedRows();
  const harborLadders = ladderRows.filter((r) => r['branch'] === 'Harbor').length;
  await beat(
    session,
    BEATS[5],
    `In this example data, the late loans are a Harbor pattern in summer. Of [the ${String(ladderCount)} late ladders](#${ladders}), ${String(harborLadders)} went out from Harbor, most between mid-June and August, and [the late loans at Harbor](@[${SAVED.harbor}]) are mostly ladders and tents. [It is not volume](@[${BEATS[1]}]): every branch lends about the same. The record shows where and when, not why, and here the why is known: the generator planted it. With real loans, the next step would be to ask the Harbor branch what happens in those weeks.`,
  );

  return { log: session.commits('anywhere'), bookmarks: session.bookmarks().map((b) => ({ ...b })), saved: session.saved().map((s) => ({ ...s })) };
}
