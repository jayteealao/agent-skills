// ---------------------------------------------------------------------------
// Schemas — force structured returns so the orchestrator gates on real fields.
// ---------------------------------------------------------------------------
export const ORIENT_RESULT = {
  type: 'object',
  required: ['ok', 'slug', 'mode', 'reviewScope', 'fileConvention', 'branch', 'slices', 'designSettled', 'priorJournal'],
  properties: {
    ok: { type: 'boolean' },
    blockReason: { type: 'string' },
    route: { type: 'string' },
    slug: { type: 'string' },
    mode: { enum: ['slug', 'slice'] },
    targetSlice: { type: ['string', 'null'] },
    // The side branches that a stopped run left with commits that HEAD lacks (wf.mjs worktree leftovers).
    leftoverBranches: { type: 'array', items: { type: 'object', properties: { branch: { type: 'string' }, kind: { type: 'string' }, slice: { type: 'string' }, ahead: { type: 'number' } } } },
    reviewScope: { enum: ['per-slice', 'slug-wide'] },
    workflowType: { type: 'string' },
    // The design gate of the slug: true when no design is needed or the design is settled. A slice
    // added during the run whose ux-impact is not none is driven only when this is true.
    designSettled: { type: 'boolean' },
    // 'done' when 07-review.md has verdict ship or ship-with-caveats and nothing but records changed
    // since its reviewed-head; the run then reviews the slug again only when it built something.
    slugReview: { enum: ['done', 'todo'] },
    // The issue keys that already have an investigation record (05i-issue-<key>.md).
    issueRecords: { type: 'array', items: { type: 'string' } },
    // single-scope workflow (a forwarded rca, or a one-slice standard workflow): 03-slice.md is absent and
    // orient synthesized a one-entry roster [selected-slice]. Stage files are un-suffixed; reviewScope is slug-wide.
    singleScope: { type: 'boolean' },
    // honored default review rubric — an rca whose recommended-next is hotfix → 'security'; empty = standard
    // dimension selection. Threaded into the review stage so yolo respects the RCA's recommended build flavor.
    reviewDimension: { type: ['string', 'null'] },
    // The run's own identity, minted by orient because it holds the clock this
    // script does not. Every later heartbeat carries it, so one run's journal entries
    // stay separable from a prior run's in the same append-only file.
    runId: { type: 'string' },
    // The PREVIOUS driver's journal, reported raw. orient() turns it into
    // idx.priorRun with judgeLiveness(): the verdict is arithmetic, so code owns it.
    priorJournal: {
      type: 'object',
      required: ['present', 'nowAt'],
      properties: {
        present: { type: 'boolean' },
        nowAt: { type: 'string' },
        entries: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              at: { type: 'string' }, run: { type: 'string' }, event: { type: 'string' },
              status: { type: 'string' }, stage: { type: 'string' }, slice: { type: 'string' },
            },
          },
        },
      },
    },
    // Open runtime-evidence-deferrals read verbatim from 00-index.md (cleared-by: null only).
    // driveVerify appends a RE-CHALLENGE clause from these so a prior run's wall is re-PROBED, never
    // inherited as fact; the hand-back rolls them into deferralPressure. Visibility, not a new gate.
    priorDeferrals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slice: { type: 'string' },
          reason: { type: 'string' },
          deferredAt: { type: 'string' },   // iso-8601 from the index
          // The brief asks for null on an open deferral, so null and a string both pass.
          clearedBy: { type: ['string', 'null'] },     // null/absent = still open
          repeatOf: { type: ['string', 'null'] },      // earlier slice with the same wall
          // The LEDGER's own classification of this wall. The index is the
          // authoritative record of what a deferral IS; when the driver's end-of-run
          // re-derivation disagrees, the ledger wins and the disagreement is reported
          // as `reconciled`, never silently re-labeled.
          ac: { type: ['string', 'null'] },              // the AC the entry names, when it names one
          wallOwnership: { type: 'string' },   // code-owned | environment-negotiable | external
          // The one-line, side-effect-free command that answers "has the
          // clearing event happened yet?". Run at the cheap moments (orientation,
          // /wf status) purely as a TRIPWIRE — a hit routes to /wf probe, it never
          // clears the deferral itself (the probe stage still owns evidence).
          clearingEvent: { type: ['string', 'null'] },
          clearingProbe: { type: ['string', 'null'] },
          clearingProbeHit: { type: 'boolean' },   // true = the event appears satisfied → route to /wf probe
        },
      },
    },
    // The charter (00-index `charter:`): the intake's 3–7 positive commitments.
    // yolo runs a cheap fidelity checkpoint every K slices asking "is the build still
    // advancing each commitment?"; a `broken` verdict is a stop. Empty/absent on
    // compressed lifecycles (no charter) → no checkpoints.
    charter: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          commitment: { type: 'string' },
          status: { type: 'string' },   // honored | at-risk | broken
        },
      },
    },
    fileConvention: { enum: ['suffixed', 'unsuffixed'] },
    branch: {
      type: 'object',
      required: ['current', 'target', 'match', 'strategy'],
      properties: {
        current: { type: 'string' },
        target: { type: 'string' },
        base: { type: 'string' },
        // 'dedicated' → yolo lands the tree on the slug branch up front, creating it
        // from base-branch if it does not exist yet (mirrors implement.md Step 0, item 11).
        // 'shared'/'none' → yolo NEVER switches; the drive runs on the checked-out
        // tree. Default 'none' if the field is somehow absent (conservative: no switch).
        strategy: { enum: ['dedicated', 'shared', 'none'] },
        // does branch.target already resolve as a local OR already-fetched remote-tracking
        // ref (no network fetch)? Informational — ensureBranch re-checks authoritatively.
        exists: { type: 'boolean' },
        match: { type: 'boolean' },
      },
    },
    slices: {
      type: 'array',
      items: {
        type: 'object',
        required: ['slice', 'stages'],
        properties: {
          slice: { type: 'string' },
          // The build of the slice, copied from the status output: the newest implement write, the
          // plan write, an issue carried in, and the first and last commit of its newest step run.
          implementAt: { type: ['string', 'null'] },
          planAt: { type: ['string', 'null'] },
          carriedAt: { type: ['string', 'null'] },
          // An implement or a verify that routed back to plan after the plan was written: the plan is written again first.
          routeBack: { type: ['string', 'null'] },
          routeBackWhy: { type: ['string', 'null'] },
          // Whether the accept of its verify closed it, judged in code by the status (settleAccepted).
          verifyAccepted: { type: ['boolean', 'null'] },
          firstStepSha: { type: ['string', 'null'] },
          lastStepSha: { type: ['string', 'null'] },
          // roster status from the roster of 03-slice.md (defined | in-progress |
          // complete | deferred | skipped). Slug-mode skips 'skipped' entries instead of
          // driving them into a HARD-STOP (Waypoint 2026-07-14: a 6.7-h run
          // died on an already-skipped slice with a conforming skip record).
          status: { type: 'string' },
          // WHY this slice still has work. The distinction decides scheduling:
          // 'new-work' (a stage was never run, or is not terminal) is the work a run
          // exists for; 'deferral-rechallenge' (every stage terminal-clean, the only
          // residue an open deferral) is BOOKKEEPING. A driver launched
          // for a slug-wide review once spent its whole life on the second kind and
          // died before starting the first, so the two are scheduled separately.
          reverifyReason: { type: 'string' },   // new-work | deferral-rechallenge | none
          // the slice's depends-on list in 03-slice.md: the walk runs a slice after these.
          dependsOn: { type: 'array', items: { type: 'string' } },
          // the slice's complexity in 03-slice.md (xs | s | m | l | xl): an xs or s slice verifies in its implement agent.
          complexity: { type: ['string', 'null'] },
          // From `wf.mjs step where`: the plan's step count, the done steps, and the
          // implement hard-stops since the slice's last complete implement or retry.
          planSteps: { type: 'number' },
          stepsCommitted: { type: 'number' },
          implementStops: { type: 'number' },
          stages: {
            type: 'object',
            // each ∈ 'done' (present + terminal-clean on disk) | 'todo' | 'n-a'
            properties: {
              plan: { type: 'string' },
              implement: { type: 'string' },
              verify: { type: 'string' },
              review: { type: 'string' },
            },
          },
        },
      },
    },
  },
}

// The questions of a 'questions' return: of a stage, and of the self verify of an implement.
export const STAGE_QUESTIONS = {
  type: 'array',
  items: {
    type: 'object',
    required: ['key', 'question'],
    properties: {
      key: { type: 'string' }, question: { type: 'string' },
      options: { type: 'array', items: { type: 'string' } },
      recommended: { type: 'string' }, why: { type: 'string' },
    },
  },
}
export const STAGE_RESULT = {
  type: 'object',
  required: ['stage', 'status', 'artifactPath', 'terminal'],
  properties: {
    stage: { type: 'string' },
    slice: { type: 'string' },
    // 'stopped' — the agent found a stop or pause request in .control.json and did no work.
    // 'questions' — the stage met intent-bearing decisions that no live answer settles.
    // 'handover' — the agent saved its place and handed over for a fresh context; the driver
    // starts a fresh agent of the same stage at once (runStage), so the run goes on.
    // 'fanout' — a verify or review fix round with causes whose files do not overlap: the driver runs
    // one fixer per group of causes in parallel (fanout.mjs), then a fresh agent of the stage merges
    // the fix branches and checks (FAN-OUT JOIN).
    status: { enum: ['complete', 'hard-stop', 'stopped', 'questions', 'handover', 'fanout'] },
    // The step where a 'handover' (or a 'fanout') resumes, and what the fresh agent needs that the records do not hold.
    handoverAt: { type: 'string' },
    handoverNotes: { type: 'string' },
    // A 'fanout': the commit the fixers start from, and the causes to fix. files: the paths that the fix
    // changes, relative to the project root; blockedBy: the key of a held question that the fix waits for.
    fanoutHead: { type: 'string' },
    causes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'files'],
        properties: {
          id: { type: 'string' }, why: { type: 'string' }, fix: { type: 'string' }, check: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } }, blockedBy: { type: 'string' },
          changesBehaviour: { type: 'boolean' }, codeBug: { type: 'boolean' },
        },
      },
    },
    // The questions of a 'questions' return (the question contract).
    questions: STAGE_QUESTIONS,
    // An answered implement or verify that needs a new plan or new code, or one whose plan does not hold.
    routeBack: { enum: ['plan', 'implement'] },
    // The implement: HEAD before its work and HEAD when it returns. Equal ids mean it made no commit.
    headStart: { type: 'string' },
    headEnd: { type: 'string' },
    // The implement of an xs or s slice: the verify that it ran in the same session, as a verify result.
    verify: {
      type: 'object',
      required: ['status', 'terminal'],
      properties: {
        status: { enum: ['complete', 'hard-stop', 'questions'] },
        artifactPath: { type: 'string' },
        terminal: { type: 'object' },
        residual: { type: 'array' },
        questions: STAGE_QUESTIONS,
        hardStopReason: { type: 'string' },
        sliceWriteBack: { type: 'object', properties: { ok: { type: 'boolean' }, wrote: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } } },
      },
    },
    // The slice-status mirror that the verify agent did as its last step.
    sliceWriteBack: { type: 'object', properties: { ok: { type: 'boolean' }, wrote: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } } },
    stopReason: { type: 'string' },
    artifactPath: { type: 'string' },
    terminal: {
      type: 'object',
      properties: {
        statusField: { type: 'string' },   // plan/implement → complete | awaiting-input
        convergence: { type: 'string' },    // verify → not-needed | converged | escalated
        result: { type: 'string' },         // verify → pass | fail | partial | blocked-runtime-evidence-missing
        verdict: { type: 'string' },        // review → ship | ship-with-caveats | dont-ship
        blockerCount: { type: 'number' },   // review → metric-findings-blocker (OPEN)
        couldNotFixBlockers: { type: 'number' },   // review → BLOCKER findings set could-not-fix
        // verify → user-observable ACs DEFERRED because the environment genuinely
        // could not produce runtime evidence (each written as verify/_deferrals.md's
        // `interactive-verification: deferred` escape hatch + registered in
        // 00-index.md runtime-evidence-deferrals; /wf ship later blocks on them).
        // `probe` is the literal capability-probe command + one-line output tail the
        // subagent executed THIS run to establish the wall (attempt-before-declare —
        // section "Attempt before declare" of verify/_deferrals.md). A deferral with no probe is challenged by
        // probeGaps()/driveVerify with one corrective re-run before it is accepted.
        deferrals: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              ac: { type: 'string' },
              reason: { type: 'string' },
              probe: { type: 'string' },
            },
          },
        },
        // verify → TRUE if any AC still fails / is partially met for a CODE reason
        // (the behavior is wrong) after the fix round — as opposed to merely lacking
        // un-producible runtime evidence. This is the load-bearing distinction: a
        // substantive residual still HARD-STOPs; a pure-deferral residual does not.
        substantiveResidual: { type: 'boolean' },
        // verify → the failing items that a decision accepts: { item, by } where by is the id of a
        // live decision, 'delegate' for a delegate accept, or 'person' when the answer of the
        // person accepts the slice with its items. An accepted item is cleared.
        acceptedItems: {
          type: 'array',
          items: { type: 'object', required: ['item', 'by'], properties: { item: { type: 'string' }, by: { type: 'string' } } },
        },
        // verify → every item that still fails after the fix rounds, accepted or not ([] when none).
        failingItems: { type: 'array', items: { type: 'string' } },
        // verify → the verify record as it stands when the agent returns: its status, result,
        // accepted-by and accepted-items, and acceptHeld (record stage-done verify ran with no
        // refusal, so the decision store holds the accept). The driver falls back to it when the
        // terminal does not clear (recordAccepted).
        record: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            result: { type: 'string' },
            acceptedBy: { type: 'string' },
            acceptedItems: { type: 'array', items: { type: 'string' } },
            acceptHeld: { type: 'boolean' },
          },
        },
      },
    },
    // Recorded autonomous calls. Every entry MUST carry a `class` stamp
    // (implementation-detail | intent-bearing) per _decision-classes.md; an entry
    // that resolves a specific AC also carries { ac, classification }, and THAT
    // classification is canonical over anything the driver would re-derive.
    decisions: {
      type: 'array',
      items: {
        type: 'object',
        // class is required (rules.js, _decision-classes.md): an unstamped decision cost a corrective
        // classify agent (verify.mjs classifyDecisions), which now serves results of older drivers only.
        required: ['decision', 'class'],
        properties: {
          decision: { type: 'string' },
          class: { enum: ['implementation-detail', 'intent-bearing'] },
          // A doubtful decision that the stage settled because it can be undone inside the packet.
          contested: { type: 'boolean' },
          ac: { type: 'string' },
          classification: { type: 'string' },
          // The standing key whose answer settled a held question with no ask (decide hold --class).
          standingKey: { type: 'string' },
          slice: { type: 'string' },
        },
      },
    },
    // Deferred / could-not-fix notes that are NOT deferrals. A deferral lives
    // in terminal.deferrals[] once, with its probe; duplicating it here is what the
    // one-writer-per-fact rule now forbids (the driver still tolerates the old shape
    // when it appears, so a stale subagent can't false-stop a compliant slice).
    residual: {
      type: 'array',
      items: {
        type: 'object',
        required: ['reason'],
        properties: {
          ac: { type: 'string' },
          reason: { type: 'string' },
          probe: { type: 'string' },
          slice: { type: 'string' },
        },
      },
    },
    // Errors this subagent hit AND RECOVERED FROM (tool errors, rejected
    // writes, schema retries). Self-reported because the script cannot see a
    // subagent's tool history. A run that says "0 errors" while its agents were
    // quietly retrying is lying, and this is the field that stops it.
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: { what: { type: 'string' }, recovered: { type: 'boolean' } },
      },
    },
    hardStopReason: { type: 'string' },
    // A stop caused by a fault of wf itself (a command that fails against its own docs, a missing
    // option), not by the project: the run end files it as a report of wf.
    wfBug: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' } } },
    // Standing steering — the stage artifact's `steering-honored:` list, returned so the
    // hand-back can show it, and the entry a steering stop names.
    steeringHonored: { type: 'array', items: { type: 'string' } },
    steeringConflict: { type: 'string' },
  },
}

export const FINDINGS_SCHEMA = {
  type: 'object',
  required: ['findings'],
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'severity', 'file', 'issue', 'scenario'],
        // The finding shape of the findings ledger (_findings-ledger.md), plus a run-local id.
        properties: {
          id: { type: 'string' },
          dimension: { type: 'string' },
          severity: { enum: ['BLOCKER', 'HIGH', 'MED', 'LOW', 'NIT'] },
          file: { type: 'string' },
          line: { type: 'string' },
          issue: { type: 'string' },
          confidence: { type: 'string' },
          evidence: { type: 'string' },
          // The failing input or interleaving and its path, with file:line. A finding without it is dropped.
          scenario: { type: 'string' },
          fix: { type: 'string' },
          preExisting: { type: 'boolean' },
          changesAcceptance: { type: 'boolean' },
          // The key of the project rule whose check the line breaks: the project-rules rubric only.
          rule: { type: 'string' },
        },
      },
    },
    // What the scout worked through, and what it could not check: an empty list of findings with an
    // empty checked list reads as "did not look".
    checked: { type: 'array', items: { type: 'string' } },
    notChecked: { type: 'array', items: { type: 'object', properties: { what: { type: 'string' }, why: { type: 'string' } } } },
    // The open findings of its dimension that the scout checked again and found gone, with the reason.
    cleared: { type: 'array', items: { type: 'object', required: ['id', 'reason'], properties: { id: { type: 'string' }, reason: { type: 'string' } } } },
  },
}

export const RUBRIC_SELECTION = {
  type: 'object',
  required: ['rubrics'],
  properties: {
    rubrics: {
      type: 'array',
      items: {
        type: 'object',
        required: ['rubric', 'file'],
        properties: {
          rubric: { type: 'string' },
          file: { type: 'string' },   // relative to the reference root: review/<name>.md or design/<audit|critique>.md
          focus: { type: 'string' },  // alias section to read; empty = the whole rubric
          reason: { type: 'string' },
        },
      },
    },
    // true iff the store held a live steer entry when this agent read it — the driver then adds the
    // steering-compliance scout. Read at review time, so a mid-run edit counts.
    steeringPresent: { type: 'boolean' },
    // The stop-request check runs here, at the review boundary, before any scout starts.
    stopped: { type: 'boolean' },
    stopReason: { type: 'string' },
    // The files of the work packet: the changed files, and the files that call, import or test
    // the changed code. The scouts look only there, and the merge drops a finding elsewhere.
    affectedFiles: { type: 'array', items: { type: 'string' } },
    // The leads of the verify records for the correctness scout: the flaky count, the adversarial
    // failures and the friction notes, one short line each.
    verifyLeads: { type: 'array', items: { type: 'string' } },
  },
}

export const VERDICT_SCHEMA = {
  type: 'object',
  required: ['refuted'],
  properties: { refuted: { type: 'boolean' }, reason: { type: 'string' } },
}
// The verdicts of one grouped refuter.
export const REFUTE_GROUP = {
  type: 'object',
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'array',
      items: { type: 'object', required: ['id', 'refuted'], properties: { id: { type: 'string' }, refuted: { type: 'boolean' }, reason: { type: 'string' } } },
    },
  },
}

// ---------------------------------------------------------------------------
// BOUNDED RE-VERIFY. A terminal-clean slice whose only residue is an open deferral
// gets a WALL PROBE: `wf.mjs defer check` runs the recorded clearing-probes in code,
// nothing else. If a wall fell, the evidence is now producible and a full verify is
// warranted — with a reason the driver can name. If the walls still stand, the slice
// needs no further work this run.
// ---------------------------------------------------------------------------
export const WALL_PROBE_RESULT = {
  type: 'object',
  required: ['walls'],
  properties: {
    walls: {
      type: 'array',
      items: {
        type: 'object',
        required: ['ac', 'stands'],
        properties: {
          ac: { type: 'string' },
          stands: { type: 'boolean' },   // false = the wall fell; the evidence is producible now
          probe: { type: 'string' },     // literal command + one-line output tail, run THIS round
          note: { type: 'string' },
        },
      },
    },
    // The driver escalates to a full re-verify only for a reason it can NAME. A
    // subagent that finds the artifacts contradict the index says so here.
    escalateReason: { type: 'string' },
  },
}

// The plan check of a slice whose plan was written before code changed under it: a read-only agent.
export const PLAN_CHECK_RESULT = {
  type: 'object',
  required: ['stale'],
  properties: {
    stale: {
      type: 'array',
      items: { type: 'object', required: ['slice', 'reason'], properties: { slice: { type: 'string' }, reason: { type: 'string' } } },
    },
  },
}

export const ROSTER_NOW = {
  type: 'object',
  required: ['slices'],
  properties: {
    // The number of slices that the status output gives: fewer copied rows make the read unusable.
    total: { type: ['integer', 'null'] },
    slices: {
      type: 'array',
      items: {
        type: 'object',
        required: ['slice'],
        properties: {
          slice: { type: 'string' },
          roster: { type: ['string', 'null'] },
          dependsOn: { type: 'array', items: { type: 'string' } },
          // A slice added during the run is driven only when it has no stage record yet (fresh)
          // and its design gate holds (uxImpact none, or the design of the slug is settled).
          fresh: { type: 'boolean' },
          uxImpact: { type: ['string', 'null'] },
          complexity: { type: ['string', 'null'] },
          estimatedSteps: { type: ['integer', 'null'] },
          // An issue carried into the slice, or a change of its criteria (a split, a merge), after
          // its plan: the plan is refreshed before the implement.
          carriedAt: { type: ['string', 'null'] },
          planAt: { type: ['string', 'null'] },
          // A change set or the person added or removed the slice during the run (`change set 3`).
          changedBy: { type: ['string', 'null'] },
        },
      },
    },
    // The open issues of the talk (talk read --issues): the placer of the run is this driver.
    issues: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }, by: { type: 'string' }, text: { type: 'string' },
          refs: { type: 'array', items: { type: 'string' } },
          placed: { type: ['object', 'null'] },
          refused: { type: 'array' },
          // The person answered the question held for it: it is placed again now.
          answered: { type: 'boolean' },
          // Its kind, and the stage that it blocks: the queue takes them first (issues.mjs issueOrder).
          issueKind: { type: 'string' },
          blockingStage: { type: 'string' },
        },
      },
    },
    // The stop-request check between two slices: the driver starts no further stage on a stop.
    stop: { type: 'boolean' },
    stopReason: { type: 'string' },
  },
}
// FIDELITY_RESULT — the fidelity look of a slice after its implement (stages.mjs fidelityLook).
export const FIDELITY_RESULT = {
  type: 'object',
  required: ['onTrack'],
  properties: {
    onTrack: { type: 'boolean' },
    items: {
      type: 'array',
      items: { type: 'object', properties: { item: { type: 'string' }, evidence: { type: 'string' }, action: { type: 'string' }, unsure: { type: 'boolean' } } },
    },
    // The talk post that told the stage of the drift, when there was one.
    posted: { type: ['string', 'null'] },
  },
}
export const INVESTIGATED = {
  type: 'object',
  required: ['ok'],
  properties: { ok: { type: 'boolean' }, record: { type: 'string' }, note: { type: 'string' } },
}
export const PLACED = {
  type: 'object',
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }, status: { type: ['string', 'null'] }, rung: { type: ['string', 'number', 'null'] },
          target: { type: ['string', 'null'] }, action: { type: ['string', 'null'] }, why: { type: ['string', 'null'] },
          already: { type: 'boolean' }, waiting: { type: ['string', 'null'] }, error: { type: ['string', 'null'] },
        },
      },
    },
  },
}

// pairCheck() — whether the plans of two slices share a file. Code compares the lists; the
// agent only runs the command, because this script reads no file itself.
export const PAIR_CHECK = {
  type: 'object',
  required: ['known', 'shared'],
  properties: { known: { type: 'boolean' }, shared: { type: 'array', items: { type: 'string' } } },
}

// mergeSide() — the merge stage: merge the side branch of a slice with a merge commit, and remove
// the copy. A conflict is resolved so that the change of each side holds. A merge that cannot be
// made is aborted and reported: the driver stops with the branch kept, so no fix is left behind.
// `head` is the commit the checkout is on after the merge: the next verify behind starts there.
// `owed`: the names of the owed passes that step check --owe printed; `owedNone`: it owed none,
// because the slice has no check. The driver reads the owe from these alone.
// FIX_RESULT — one fixer of a fan-out: its branch and copy, and what it fixed or could not fix.
export const FIX_RESULT = {
  type: 'object',
  required: ['ok'],
  properties: {
    ok: { type: 'boolean' }, branch: { type: 'string' }, worktree: { type: 'string' }, head: { type: 'string' },
    fixed: {
      type: 'array',
      items: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, commit: { type: 'string' }, check: { type: 'string' }, method: { type: 'string' }, regressionTest: { type: 'string' } } },
    },
    couldNotFix: { type: 'array', items: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, reason: { type: 'string' } } } },
    note: { type: 'string' },
  },
}

export const MERGE_RESULT = {
  type: 'object',
  required: ['ok'],
  properties: {
    ok: { type: 'boolean' }, merged: { type: 'boolean' }, conflicts: { type: 'array', items: { type: 'string' } },
    resolved: { type: 'array', items: { type: 'string' } }, regenerate: { type: 'array', items: { type: 'string' } },
    note: { type: 'string' }, head: { type: 'string' },
    owed: { type: 'array', items: { type: 'string' } }, owedNone: { type: 'boolean' },
  },
}

// CHECKPOINT_RESULT — the charter fidelity checkpoint's structured return.
export const CHECKPOINT_RESULT = {
  type: 'object',
  required: ['commitments'],
  properties: {
    commitments: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'status'],
        properties: {
          id: { type: 'string' },
          status: { enum: ['honored', 'at-risk', 'broken'] },
          note: { type: 'string' },
        },
      },
    },
    summary: { type: 'string' },
    // Standing steering — the steer entries (read fresh by the checkpoint) that the built
    // code contradicts. A 'veto' violation stops the run; a 'preference' one is surfaced.
    steeringViolations: {
      type: 'array',
      items: {
        type: 'object',
        required: ['entry', 'kind'],
        properties: {
          entry: { type: 'string' },
          kind: { enum: ['veto', 'preference'] },
          note: { type: 'string' },
        },
      },
    },
  },
}


// SHIP_RESULT — the unattended ship agent: shipped, or the hard stop that stopped it, with each
// choice it settled for the person and each step that ran.
export const SHIP_RESULT = {
  type: 'object',
  required: ['shipped'],
  properties: {
    shipped: { type: 'boolean' },
    stoppedAt: { type: 'string' },
    reason: { type: 'string' },
    choices: { type: 'array', items: { type: 'object', required: ['key', 'answer'], properties: { key: { type: 'string' }, answer: { type: 'string' }, by: { type: 'string' } } } },
    done: { type: 'array', items: { type: 'string' } },
    mergeSha: { type: 'string' },
    releaseTag: { type: 'string' },
  },
}

export const RUN_END_RESULT = {
  type: 'object',
  required: ['ended'],
  properties: { ended: { type: 'boolean' }, worktreesKept: { type: 'array', items: { type: 'string' } } },
}
