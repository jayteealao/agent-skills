// The two parts of the checks and the exports that the server needs. Both modules drive a browser
// and load the server themselves, so the server loads them only when the person asks for a file.
import { createHash } from 'node:crypto';

/** The mark of a look in the name of a picture: a picture shows one version in one look. */
export const lookMark = (look) => createHash('sha256').update(JSON.stringify({ ...look, mode: undefined })).digest('hex').slice(0, 8);
export const startExportOf = () => import('./artifact-export.mjs');
