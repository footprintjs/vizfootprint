// Keep subtraction and ordering with the chart, not in the language model.
// A grouped observation uses the common axis and always names both categories.
export function groupGaps(bars) {
  const pairs = [];
  for (const [category, group] of Map.groupBy(bars, row => row.category)) {
    if (group.length !== 2 || group.some(row => !row.group)) continue;
    const [first, second] = group.toSorted((a, b) => b.count - a.count);
    pairs.push({ category, higher: first.count === second.count ? null : first.group,
      absoluteDifference: Number((first.count - second.count).toFixed(2)) });
  }
  return pairs;
}

export function answerIssue(text, context, proposal, targets) {
  if (context.studyField && /\b(?:all|across|every) (?:the )?(?:study )?fields?\b/i.test(text)) {
    return 'Keep the main chart limited to the selected field of study. Name the field with its count.';
  }
  if (proposal && (!/\b(?:approv\w*|propos\w*|confirm\w*|would you|pending|review\w*)\b/i.test(text) ||
      /\b(?:has been|was|is now|i have|i['’]ve|already|successfully) (?:been )?(?:added|removed|deleted|restored)\b/i.test(text))) {
    return 'The requested change is pending. Ask for approval. Do not claim a completed change.';
  }
  const pairs = context.comparison?.gaps;
  if (!pairs?.length || !targets.length) return;
  const stated = pairs.filter(pair => targets.includes(pair.category));
  if (stated.length !== 1) return;
  const { higher, absoluteDifference } = stated[0];
  // For a two-group comparison supply only values, gap, and the leader.
  // Counterexamples include a correct gap paired with the wrong direction.
  const lower = higher === 'Male' ? '(?:female|women)' : '(?:male|men)';
  const wrong = new RegExp('\\b' + lower + '\\b[^.!?;]{0,46}\\b(?:outnumber(?:ed|s)?|led|exceeded|surpassed|were higher|had more|came out ahead)\\b', 'i');
  if ((higher && wrong.test(text)) || (/\bgap\b/i.test(text) &&
      !text.replaceAll(',', '').match(/\b\d+\b/g)?.includes(String(absoluteDifference)))) {
    return 'Check comparison.gaps for the cited category. Name the larger group first, both counts and the absolute difference.';
  }
}
