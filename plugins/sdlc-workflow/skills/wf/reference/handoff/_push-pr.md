# Push and the PR (T4, T5) — handoff step 7

Load this file from [handoff.md](../handoff.md), step 7, when `branch-strategy` is `dedicated` or `shared` (`mode:pr`).

7. **Push, and create or update the PR.** Run this step when `branch-strategy` is `dedicated`.
   - **T4, push.** Check that you are on the workflow branch (`branch`); if not, run `git checkout <branch>`. Push with `git push -u origin <branch>`.
   - **T5, the PR.** Check whether a PR exists, so the step is safe to run again: `gh pr list --head <branch> --json number,url,state --limit 1`.

     | Found | Do |
     |---|---|
     | No PR | `gh pr create`, with the best title from the summary, the summary as the body, and the base `<base-branch>`. The body has the sections Summary, Problem, Solution, Affected Areas, Verification Evidence, Risks, Follow-Up Work and Reviewer Focus Areas. A batch makes the body per [handoff/_batch.md](_batch.md). Do not merge. |
     | An open PR | Refresh the body with `gh pr edit <pr-number> --body-file <tmp-file>`, and keep the title unless it no longer fits the work. Then read `gh pr view <pr-number> --json isDraft`: a campaign opens the PR of its list as a draft with a placeholder title and body, and a draft cannot merge. When `isDraft` is `true`, write the real title too (`gh pr edit <pr-number> --title "<the best title from the summary>" --body-file <tmp-file>`), then run `gh pr ready <pr-number>`, before the CI watch of step 7a. |
     | A closed or merged PR (`state` is `CLOSED` or `MERGED`) | Stop. Ask the person whether to reopen it (`gh pr reopen <pr-number>`), to open a new one (run `<wf> record set "<root>" <slug> index pr-number=null`, then run this phase again), or to treat the workflow as shipped (route to `/wf retro <slug>`). |

   - **The PR template.** When `.github/PULL_REQUEST_TEMPLATE.md` exists, tick only the checkboxes that the artifacts justify: "Tests pass" when `06-verify-*.md` is green, "Docs updated" when `docs-generated:` is not empty. Record the PR with `<wf> record set "<root>" <slug> index pr-url=<url> pr-number=<N>`.

   The other branch strategies:

   | `branch-strategy` | Do |
   |---|---|
   | `shared` | In single-slug scope, push but do not create a PR. Skip T5, T5.1 and T5.2, because a shared branch takes no force-push. T5.0 and T5.3 still run when a `pr-number` is recorded. A batch scope on a shared branch follows [handoff/_batch.md](_batch.md). |
   | `none` | Skip T4 through T5.3. The handoff document is the deliverable. |
