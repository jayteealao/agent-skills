import { readFile, writeFile } from 'node:fs/promises';

// Hands out order ids. The last id is kept in a file, so the ids go on after a restart.
export class IdSource {
  constructor(file) {
    this.file = file;
    this.last = null;
  }

  async load() {
    if (this.last === null) {
      try {
        this.last = Number(await readFile(this.file, 'utf8')) || 0;
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
        this.last = 0;
      }
    }
    return this.last;
  }

  async next() {
    const current = await this.load();
    const id = current + 1;
    await writeFile(this.file, String(id));
    this.last = id;
    return id;
  }
}
