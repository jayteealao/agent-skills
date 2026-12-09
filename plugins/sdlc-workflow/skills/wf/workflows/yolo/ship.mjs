// shipRun() — the person said yes at the start of this run that a clean run ships on its own
// (the steer ship-unattended): one agent runs /wf ship by its reference, merge and release. It
// settles each question of ship by a live answer, a standing answer or the recommended option,
// and stops at the first hard stop, which no steer overrides.

// The stops that end an unattended ship. Each one leaves the route /wf ship <slug>.
export const SHIP_HARD_STOPS = [
  'ship merge or ship finish refuses (an open runtime-evidence deferral, a dont-ship findings ledger, a handoff that is not ready)',
  'a merge conflict',
  'ship merge exits 3 (a merge queue or a required review)',
  'a red CI check',
  'a recovery playbook (a failed publish or tag)',
  'the infra gate: the preview of an apply lists a destroy or a replace, or its stack has no destroy pattern (Kubernetes, Kustomize)',
]

export async function shipRun() {
  return await spawnAgent(
    `UNATTENDED SHIP of slug '${slug}'. The person said yes at the start of this run that a clean run ships on ` +
    `its own: merge and release (their steer ship-unattended). Project root ${projectRoot} is ABSOLUTE; run git ` +
    `as \`${GIT} …\`. Read ${referenceRoot}/ship.md with ${READ_TOOL} and run /wf ship ${slug} by it exactly, ` +
    `with its PR phase (handoff.md) and the release that .ai/ship-plan.md describes: the version, the tag, the ` +
    `publish, and the push of the base after a release.\n\n` +
    `The person is away, so you never ask. Settle each question of ship in this order: a live answer of this ` +
    `workflow (${wf(`${WF_CMD} decide answered "${projectRoot}" ${slug} --key <key>`)}), else a standing answer ` +
    `(${wf(`${WF_CMD} standing check "${projectRoot}" <key>`)}), else the recommended option. That covers the ` +
    `question round before the run (the version, the rollout, the window, the base push), the plan gates ` +
    `(ship-plan-gate), the merge (ship-merge), the pre-push checks (pre-push-checks) and the Go/No-Go: Go only ` +
    `because verify and review of this run ended clean. The destroy gate of an infra apply (infra-destroy) is ` +
    `never settled: it is the person's alone, and no answer of any key covers it. Record each other with ` +
    `${wf(`${WF_CMD} decide add "${projectRoot}" ${slug} --kind answer --key <key> --stage ship --by delegate --question "<q>" --answer "<a>"`)}, ` +
    `and return each as one entry of choices. A repo with no remote ships on its local base: ship merge merges ` +
    `there (ship.md, the verdict local-ready). Your heartbeat start line opens the Ship phase of the run: ` +
    `only while it is open do ship merge and ship finish run with no prompt, so write it before anything else.\n\n` +
    `HARD STOPS: no steer, standing answer or recommended option overrides them. At the first one, stop, write ` +
    `the ship run as ship.md says for a paused run (status awaiting-input), and return shipped: false with ` +
    `stoppedAt and reason:\n- ${SHIP_HARD_STOPS.join('\n- ')}\n` +
    `Never force a push, never retry a refused merge with another method, and never clear a deferral or a finding ` +
    `to get past a stop.\n\n` +
    `Return { shipped, stoppedAt, reason, choices: [{ key, answer, by }], done: [<each step that ran>], mergeSha, releaseTag }.` +
    steer('context') +
    heartbeatClause('ship', 'Ship', 'ship', null),
    { schema: SHIP_RESULT, label: 'ship', phase: 'Ship', ...stageModel('ship') }
  )
}
