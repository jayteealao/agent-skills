#!/usr/bin/env node
// The pages, charts, films and decks of wf (reference/artifact.md): publish a version, read the
// comments of the person, answer them, and export a file.
//   node "<skill-dir>/scripts/artifact.mjs" <command> <projectRoot> ...
// Runs the source script, scripts/artifact.mjs.
import { main } from '../../../scripts/artifact.mjs';

process.exitCode = await main(process.argv.slice(2));
