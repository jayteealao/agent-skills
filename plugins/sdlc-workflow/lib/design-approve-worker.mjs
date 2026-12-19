// Records an approval of the canvas on a worker thread: the commit and the pictures take some
// seconds, and the design server answers every other request meanwhile. It posts the result of
// `approveDesign`.
import { parentPort, workerData } from 'node:worker_threads';
import { approveDesign } from './design-approve.mjs';

const { root, slug, click, options } = workerData;
try {
  parentPort.postMessage(await approveDesign(root, slug, { ...options, click }));
} catch (e) {
  parentPort.postMessage({ ok: false, reason: 'the approval stopped on an error of the design server', defect: String(e?.stack ?? e) });
}
