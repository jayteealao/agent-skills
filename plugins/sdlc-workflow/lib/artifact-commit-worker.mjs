// Commits the files of one artifact on a worker thread, so the server answers every request while
// the commit waits for the lock of the records and runs git.
import { workerData } from 'node:worker_threads';
import { commitArtifact } from './artifacts.mjs';

try { commitArtifact(workerData.root, workerData.id, `artifacts: comments and choices on ${workerData.id}`); } catch { /* the records log says why; the files are saved */ }
