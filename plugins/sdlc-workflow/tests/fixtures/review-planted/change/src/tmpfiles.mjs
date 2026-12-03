import { unlinkSync } from 'node:fs';

// Removes a temporary file. A file that is already gone is not an error.
export function removeTemp(file) {
  try {
    unlinkSync(file);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}
