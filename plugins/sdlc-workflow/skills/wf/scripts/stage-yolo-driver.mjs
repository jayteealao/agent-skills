#!/usr/bin/env node
// Stage the driver script of a run (reference/yolo.md Step 0, reference/optimize.md).
//   node "<skill-dir>/scripts/stage-yolo-driver.mjs" <projectRoot> [--slug <slug>] [--driver yolo|optimize]
// Runs the source script, scripts/stage-yolo-driver.mjs.
import { main } from '../../../scripts/stage-yolo-driver.mjs';

process.exitCode = main(process.argv.slice(2));
