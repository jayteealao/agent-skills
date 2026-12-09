export const meta = {
  name: 'wf-yolo',
  description: 'Autonomous SDLC lifecycle driver. Drives an already-intaked slug through plan→implement→verify→review. Each stage agent gets a brief built by code (the stage card, the slice, the plan section, the decisions in scope), settles implementation detail itself, and returns an intent-bearing decision as a question: the run stops, the main session asks and records the answer, and the next run carries it. Stops before ship, unless the person said yes at the start that a clean run ships on its own (merge and release). Runs on Claude Code (Workflow), pi (SubagentWorkflow) and Codex (wf.mjs drive).',
  phases: [
    { title: 'Orient', detail: 'read 00-index + roster; resolve scope, file convention, branch posture (create/switch dedicated), resume point' },
    { title: 'Drive', detail: 'sequential plan→implement→verify[→review] per slice; questions stop the run' },
    { title: 'Review', detail: 'default: parallel per-dimension scouts + a refuter for every finding, merged into the findings ledger (reviewFanout: false opts out)' },
    { title: 'Ship', detail: 'only with a ship-unattended yes of the person for this run: one agent ships a clean run; a hard stop routes to /wf ship' },
  ],
}
