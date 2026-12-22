// The words of a film: the subtitle file and the transcript. Both take the data of `window.film`.

const stamp = (t) => { const ms = Math.round(t * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** The captions as an SRT file. Empty text when the film has none. */
export function captionsSrt(film) {
  // An empty line ends an entry, and "-->" is the mark of a time line, so neither can be in the text.
  const clean = (s) => String(s).replace(/\s*\n\s*/g, ' ').replace(/-->/g, '→').trim();
  return (film.captions ?? []).map((c, i) => `${i + 1}\n${stamp(c.at)} --> ${stamp(c.end)}\n${clean(c.text)}\n`).join('\n');
}

/** The film as text: each scene with its time, the words on the screen and the caption. `texts` is `{ <scene>: [lines] }` from filmFacts; without it the cues give the words. */
export function transcript(film) {
  return `${(film.scenes ?? []).map((s) => {
    const end = s.start + s.dur;
    const lines = film.texts?.[s.id] ?? [...new Set((film.cues ?? []).filter((c) => c.scene === s.id && c.kind !== 'sfx' && c.text).map((c) => c.text))];
    const said = (film.captions ?? []).filter((c) => c.at >= s.start - 1e-6 && c.at < end - 1e-6).map((c) => c.text);
    const shown = lines.filter((l) => l !== s.title && !said.includes(l));
    return [`[${clock(s.start)}–${clock(end)}] ${s.title}`, ...shown.map((l) => `On screen: ${l}`), ...said.filter((l) => l !== s.title)].join('\n');
  }).join('\n\n')}\n`;
}
