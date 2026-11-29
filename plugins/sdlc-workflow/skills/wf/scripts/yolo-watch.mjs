#!/usr/bin/env node
// The watch of a driven run and its journal lines (reference/yolo/_commentary.md).
//   node "<skill-dir>/scripts/yolo-watch.mjs" <projectRoot> <slug> [--once]
//   node "<skill-dir>/scripts/yolo-watch.mjs" line <projectRoot> <slug> --event e --agent a ...
// Runs the source script, scripts/yolo-watch.mjs.
import { main } from '../../../scripts/yolo-watch.mjs';

process.exitCode = await main(process.argv.slice(2));
