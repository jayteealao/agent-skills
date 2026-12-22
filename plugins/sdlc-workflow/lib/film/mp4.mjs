// Writes an MP4: one H.264 track and one optional AAC track, with the index before the pictures so
// that a player can start at once. Pure: chunks in, a Buffer out.

const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const zero = (n) => Buffer.alloc(n);
const box = (type, ...parts) => {
  const body = Buffer.concat(parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p, 'latin1'))));
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]);
};
const full = (type, version, flags, ...parts) => box(type, u32((version << 24) | flags), ...parts);
const MATRIX = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));
const MOVIE_SCALE = 48000;

// The numbers of ISO/IEC 23091-2 for the names that WebCodecs uses.
const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 };
const TRANSFER = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13 };
const MATRICES = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };

/** The sample entry of an H.264 track. `space` is the colorSpace of the encoder: without it, players shift the colours. */
export function avcEntry(width, height, avcC, space = {}) {
  const colr = box('colr', 'nclx', u16(PRIMARIES[space?.primaries] ?? 1), u16(TRANSFER[space?.transfer] ?? 1), u16(MATRICES[space?.matrix] ?? 1), Buffer.from([space?.fullRange ? 0x80 : 0]));
  return box('avc1', zero(6), u16(1), zero(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), zero(32), u16(24), u16(0xffff), box('avcC', avcC), colr, box('pasp', u32(1), u32(1)));
}

/** The sample entry of an AAC track. `config` is the AudioSpecificConfig of the encoder. */
export function aacEntry(rate, channels, config, bitrate = 128000) {
  const tag = (id, body) => Buffer.concat([Buffer.from([id, body.length]), body]);
  const decoder = tag(4, Buffer.concat([Buffer.from([0x40, 0x15, 0, 0, 0]), u32(bitrate), u32(bitrate), tag(5, config)]));
  const es = tag(3, Buffer.concat([u16(1), Buffer.from([0]), decoder, tag(6, Buffer.from([2]))]));
  return box('mp4a', zero(6), u16(1), zero(8), u16(channels), u16(16), u32(0), u32(rate * 65536), full('esds', 0, 0, es));
}

const length = (t) => t.samples.reduce((n, s) => n + s.dur, 0);

function trak(id, t, offsets, movie) {
  const video = t.kind === 'video';
  const runs = [];
  for (const s of t.samples) { const last = runs.at(-1); if (last && last[1] === s.dur) last[0] += 1; else runs.push([1, s.dur]); }
  const keys = t.samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const table = box('stbl',
    full('stsd', 0, 0, u32(1), t.entry),
    full('stts', 0, 0, u32(runs.length), ...runs.flatMap((r) => r.map(u32))),
    ...(video ? [full('stss', 0, 0, u32(keys.length), ...keys.map(u32))] : []),
    full('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)),
    full('stsz', 0, 0, u32(0), u32(t.samples.length), ...t.samples.map((s) => u32(s.data.length))),
    full('stco', 0, 0, u32(offsets.length), ...offsets.map(u32)));
  // An audio encoder puts silence before the first sound (`skip` samples). The edit list takes it off, so sound and picture start together.
  const shown = Math.min(movie, Math.round((length(t) - (t.skip ?? 0)) / t.scale * MOVIE_SCALE));
  return box('trak',
    full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(shown), zero(8), u16(0), u16(0), u16(video ? 0 : 0x100), u16(0), MATRIX, u32((t.width ?? 0) * 65536), u32((t.height ?? 0) * 65536)),
    box('edts', full('elst', 0, 0, u32(1), u32(shown), u32(t.skip ?? 0), u32(0x10000))),
    box('mdia',
      full('mdhd', 0, 0, u32(0), u32(0), u32(t.scale), u32(length(t)), u16(0x55c4), u16(0)),
      full('hdlr', 0, 0, u32(0), video ? 'vide' : 'soun', zero(12), video ? 'Video\0' : 'Sound\0'),
      box('minf', video ? full('vmhd', 0, 1, zero(8)) : full('smhd', 0, 0, zero(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table)));
}

/**
 * The bytes of an MP4. A track is `{ kind: 'video'|'audio', scale, entry, samples: [{ data, dur, key }], width?, height?, skip? }`,
 * with `dur` and `skip` in units of `scale` a second. The video track gives the length of the film.
 */
export function mp4(tracks) {
  if (!tracks.some((t) => t.kind === 'video' && t.samples.length)) throw new Error('an MP4 needs a video track with frames');
  const ftyp = box('ftyp', 'isom', u32(512), 'isom', 'iso2', 'avc1', 'mp41');
  // Picture and sound of one moment lie side by side, so a player that streams needs no jump.
  const order = tracks.flatMap((t, k) => { let at = 0; return t.samples.map((s, i) => { const r = { k, i, time: at / t.scale, data: s.data }; at += s.dur; return r; }); }).sort((a, b) => a.time - b.time || a.k - b.k);
  const lead = tracks.find((t) => t.kind === 'video');
  const movie = Math.round(length(lead) / lead.scale * MOVIE_SCALE);
  const index = (base) => {
    const offsets = tracks.map(() => []);
    let at = base;
    for (const o of order) { offsets[o.k][o.i] = at; at += o.data.length; }
    return box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(MOVIE_SCALE), u32(movie), u32(0x10000), u16(0x100), zero(10), MATRIX, zero(24), u32(tracks.length + 1)), ...tracks.map((t, i) => trak(i + 1, t, offsets[i], movie)));
  };
  const size = index(0).length;
  const media = order.reduce((n, o) => n + o.data.length, 0);
  if (ftyp.length + size + media > 0xfffffff0) throw new Error('the film is over 4 GB: export a part with from and to');
  return Buffer.concat([ftyp, index(ftyp.length + size + 8), u32(media + 8), Buffer.from('mdat'), ...order.map((o) => o.data)]);
}

const HOLDS = new Set(['moov', 'trak', 'edts', 'mdia', 'minf', 'dinf', 'stbl']);
/** The boxes of an MP4 as a tree, for the checks: `[{ type, at, size, body, children }]`. */
export function readBoxes(file, from = 0, to = file.length) {
  const out = [];
  for (let at = from; at + 8 <= to;) {
    const size = file.readUInt32BE(at), type = file.toString('latin1', at + 4, at + 8);
    if (size < 8 || at + size > to) throw new Error(`the box "${type}" at ${at} has a wrong size: ${size}`);
    out.push({ type, at, size, body: file.subarray(at + 8, at + size), children: HOLDS.has(type) ? readBoxes(file, at + 8, at + size) : [] });
    at += size;
  }
  return out;
}
