# Ship-plan build — post-publish verification, rollback workflow, runbook stubs (`ship-plan/build.md` Steps 5–7)

Load this file from `build.md` Steps 3–16 when audit H, I, or J is Missing or Non-compliant (or the user selected it). Step 5, 6, or 7. Action versions (`@vN`) and runtime versions in the YAML below are illustrative; resolve them per the pinning rule in `build.md`.

# Step 5 — Implement: post-publish verification (Audit H)

Skip if `plan.post-publish-checks[]` is empty.

Add a `post-publish` job to `plan.ci-pipeline.release-workflow-file` after the publish job. If the job already exists, append only the missing check steps to it.

```yaml
# Added by wf ship-plan build — plan v<N>, <YYYY-MM-DD>
  post-publish:
    needs: <publish-job-name>
    runs-on: ubuntu-latest
    steps:
      - name: Wait for propagation
        run: sleep <plan.propagation-window-min-minutes * 60>

<for each check in plan.post-publish-checks[]:>
      - name: Check <check.kind>
        run: |
          MAX_WAIT=$(( <plan.propagation-window-max-minutes> * 60 ))
          ELAPSED=0
          while [ "$ELAPSED" -lt "$MAX_WAIT" ]; do
            if <check.cmd — substitute $VERSION with the release tag>; then
              echo "Check passed"
              exit 0
            fi
            sleep <plan.poll-interval-seconds>
            ELAPSED=$(( ELAPSED + <plan.poll-interval-seconds> ))
          done
          echo "Check timed out after <plan.propagation-window-max-minutes> minutes"
          exit 1
```

Substitute template variables in `check.cmd`:
- `$VERSION` → `${{ github.ref_name }}` (strip leading `v` when needed with `${GITHUB_REF_NAME#v}`)
- `$PACKAGE` → package name from `version-source-of-truth[0]`
- `$IMAGE` → registry image path
- `$NAMESPACE` / `$DEPLOYMENT` → from publish-cmd or plan infra data

# Step 6 — Implement: rollback workflow (Audit I)

Skip if `plan.rollback-mechanism` ∈ {`feature-flag-off`, `git-revert`, `halt-rollout`, `pause-phased-release`, `update-feed-revert`}. The first two are manual; the other three are actions in the store console or on the update feed, which the recovery playbooks of Step 7 describe. The steps below exist only for `gh-release-yank`, `redeploy-prior` and `blue-green-switch`.

> **A `workflow_dispatch` workflow cannot be dispatched from the branch that creates it.** GitHub only exposes `workflow_dispatch` for workflows registered on the **default branch**. A recovery workflow added by a PR returns `HTTP 404: workflow not found on the default branch` until that PR merges — so the escape hatch is unavailable to the very PR that builds it. This is not a bug to work around; it is a property to disclose. Whenever this step (or any step here) generates a `workflow_dispatch` workflow, **state in the plan and in the PR body that it becomes usable only after the first merge**, and name the pre-merge fallback for the failure it recovers from (a local command, a temporary record-mode commit, an admin-run job). One branch added a purpose-built golden-recovery workflow specifically to recover from golden drift, then could not dispatch it, and resolved the drift with a throwaway commit instead.

**The workflow runs the plan's own command.** Its rollback step is Block E `rollback-cmd`, never a command of its own. When `rollback-cmd` is empty, write no rollback workflow: record audit I as `skipped` and add one line to `open-items` of the compliance artifact: "no rollback command; the rollback workflow is not generated". Once `rollback-cmd` is filled in the plan, the next build writes the workflow.

**Two versions, named for what they do.** `bad-version` is the release to withdraw. `target-version` is the release to restore; when it is empty, it is the release before `bad-version`. `rollback-cmd` reads them as `$BAD_VERSION` and `$TARGET_VERSION`. The workflow never deletes a release, and it never changes the release of `target-version`.

If `.github/workflows/rollback.yml` does not exist, create it:

```yaml
name: Rollback

on:
  workflow_dispatch:
    inputs:
      bad-version:
        description: 'The release to withdraw (e.g. 1.2.3)'
        required: true
      target-version:
        description: 'The release to restore (e.g. 1.2.2); empty = the release before bad-version'
        required: false
      reason:
        description: 'Reason for rollback'
        required: true

permissions:
  contents: write

jobs:
  rollback:
    runs-on: ubuntu-latest
    environment: <plan.ship-environments[last].name or 'production'>
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Resolve the versions
        id: versions
        env:
          BAD_INPUT: ${{ inputs.bad-version }}
          TARGET_INPUT: ${{ inputs.target-version }}
        run: |
          BAD="${BAD_INPUT#v}"
          TARGET="${TARGET_INPUT#v}"
          if [ -z "$TARGET" ]; then
            TARGET=$(git tag --list 'v*' --sort=-v:refname | sed 's/^v//' \
              | awk -v bad="$BAD" 'found { print; exit } $0 == bad { found = 1 }')
          fi
          if [ -z "$TARGET" ]; then
            echo "No release before v$BAD: give target-version"
            exit 1
          fi
          if [ "$TARGET" = "$BAD" ]; then
            echo "target-version is the release to withdraw"
            exit 1
          fi
          echo "bad=$BAD" >> "$GITHUB_OUTPUT"
          echo "target=$TARGET" >> "$GITHUB_OUTPUT"
          echo "Withdraw v$BAD, restore v$TARGET"

      - name: Roll back (the plan's rollback-cmd)
        run: <plan.rollback-cmd, as the plan writes it>
        env:
          BAD_VERSION: ${{ steps.versions.outputs.bad }}
          TARGET_VERSION: ${{ steps.versions.outputs.target }}
<for each secret in plan.ci-pipeline.required-secrets[]:>
          <NAME>: ${{ secrets.<NAME> }}

<then the step of plan.rollback-mechanism, when it has one:>

# gh-release-yank: withdraw the GitHub release of bad-version only
      - name: Mark the bad release withdrawn
        run: |
          TITLE=$(gh release view "v$BAD_VERSION" --json name --jq .name)
          gh release edit "v$BAD_VERSION" --prerelease --title "$TITLE (withdrawn)"
          echo "Withdrew v$BAD_VERSION; v$TARGET_VERSION is unchanged"
        env:
          BAD_VERSION: ${{ steps.versions.outputs.bad }}
          TARGET_VERSION: ${{ steps.versions.outputs.target }}
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}

# Any mechanism: record the rollback
      - name: Record rollback
        env:
          REASON: ${{ inputs.reason }}
        run: |
          echo "Withdrew ${{ steps.versions.outputs.bad }}, restored ${{ steps.versions.outputs.target }}: $REASON" \
            >> .rollback-history.txt || true
```

`redeploy-prior` and `blue-green-switch` add no step: their `rollback-cmd` is the redeploy of `$TARGET_VERSION` or the switch to its slot.

# Step 7 — Implement: runbook stubs (Audit J)

For each `{ id, triggers[], steps[] }` in `plan.recovery-playbooks[]` where `docs/runbooks/<id>.md` does not exist:

First ensure `docs/runbooks/` exists: `mkdir -p docs/runbooks`.

Create `docs/runbooks/<id>.md`:

```markdown
# Runbook: <id>

## When this fires

CI logs matching any of the following patterns trigger this runbook:

<for each trigger in triggers[]:>
- `<trigger>`

## Steps

<for each step numbered 1..N in steps[]:>
<N>. <step>

## Notes

_Seeded from ship plan `recovery-playbooks[<id>]`. Update this file as the playbook evolves._
_Last synced from plan version: <plan.plan-version>_
```
