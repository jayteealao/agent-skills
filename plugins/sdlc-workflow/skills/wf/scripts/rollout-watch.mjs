#!/usr/bin/env node
// The watch of one stage of a staged or canary rollout (reference/ship/_rollout.md).
//   node "<skill-dir>/scripts/rollout-watch.mjs" start <projectRoot> <slug> --run <run-id> --stage <stage>
//   node "<skill-dir>/scripts/rollout-watch.mjs" check <projectRoot> --stage <stage>
//   node "<skill-dir>/scripts/rollout-watch.mjs" show <projectRoot> <slug> --run <run-id>
// Runs the source script, scripts/rollout-watch.mjs.
import { main } from '../../../scripts/rollout-watch.mjs';

process.exitCode = await main(process.argv.slice(2));
