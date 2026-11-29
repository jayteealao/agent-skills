// The names of the issue records and questions, by the talk id of the issue. lib/issue-place.mjs
// and the yolo driver use them; the build of the driver (scripts/build-drivers.mjs) inlines this
// module, so it stays pure: no import, and nothing but declarations.

/** The record of the investigation of an issue, by its talk id: `T-12` → `05i-issue-t12.md`. */
export const issueKeyOf = (talkId) => `t${String(talkId ?? '').replace(/\D/g, '')}`;
export const issueRecordOf = (key) => `05i-issue-${key}.md`;
/** The key of the question to the person about an issue. */
export const issueQuestionKey = (key) => `issue-${key}`;
