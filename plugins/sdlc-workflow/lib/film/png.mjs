// Reads a PNG screenshot into bytes. Node has inflate, so no package and no trip to the browser is needed.
import { inflateSync } from 'node:zlib';

const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** The pixels of an 8-bit PNG with no interlace: `{ width, height, channels, data }`. */
export function decodePng(file) {
  if (file.length < 33 || file.readUInt32BE(0) !== 0x89504E47) throw new Error('not a PNG');
  const width = file.readUInt32BE(16), height = file.readUInt32BE(20), channels = CHANNELS[file[25]];
  if (file[24] !== 8 || !channels || file[28] !== 0) throw new Error('only an 8-bit PNG with no palette and no interlace is read');
  const parts = [];
  for (let at = 8; at < file.length;) {
    const size = file.readUInt32BE(at), type = file.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + size));
    if (type === 'IEND') break;
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = width * channels;
  const data = new Uint8Array(row * height);
  for (let y = 0; y < height; y += 1) {
    const kind = raw[y * (row + 1)], from = y * (row + 1) + 1, to = y * row;
    for (let x = 0; x < row; x += 1) {
      const left = x >= channels ? data[to + x - channels] : 0, up = y ? data[to + x - row] : 0;
      let add = 0;
      if (kind === 1) add = left;
      else if (kind === 2) add = up;
      else if (kind === 3) add = (left + up) >> 1;
      else if (kind === 4) {
        const corner = x >= channels && y ? data[to + x - row - channels] : 0;
        const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
        add = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      data[to + x] = raw[from + x] + add;
    }
  }
  return { width, height, channels, data };
}

/** The picture at another, smaller size: each new pixel is the mean of the ones that it covers. */
export function shrink(picture, width, height) {
  const { data, channels } = picture, out = new Uint8Array(width * height * 3);
  const edges = (from, to) => Array.from({ length: to + 1 }, (_, i) => Math.round(i * from / to));
  const xs = edges(picture.width, width), ys = edges(picture.height, height);
  for (let y = 0, o = 0; y < height; y += 1) for (let x = 0; x < width; x += 1, o += 3) {
    let r = 0, g = 0, b = 0;
    for (let v = ys[y]; v < ys[y + 1]; v += 1) for (let u = xs[x], i = (v * picture.width + u) * channels; u < xs[x + 1]; u += 1, i += channels) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
    const n = (ys[y + 1] - ys[y]) * (xs[x + 1] - xs[x]) || 1;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  return { width, height, channels: 3, data: out };
}
