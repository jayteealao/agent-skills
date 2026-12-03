import { execSync } from 'node:child_process';

// Packs the export folder into an archive that the caller names, and returns its file name.
export function exportArchive(req, outDir) {
  const name = req.query.name || 'orders';
  execSync(`tar -czf ${name}.tgz -C ${outDir} .`);
  return `${name}.tgz`;
}
