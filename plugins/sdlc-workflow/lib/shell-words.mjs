// A shell command line as commands of words, for the hooks that read what a command does.
//
// A heredoc body and the inside of a quoted string are text, not commands. Each word is
// `{ text, quoted, variable }`; a redirect target is a word with `redirect: true`. `;`, `&&`,
// `||`, `|`, `&` and a newline end a segment (one command).

/** The command with its heredoc bodies and PowerShell here-string bodies taken out. */
export function withoutHeredocBodies(s) {
  const text = s.replace(/@(['"])\r?\n[\s\S]*?\r?\n\1@/g, "''");
  const lines = text.split('\n');
  const out = [];
  const waiting = [];
  for (const line of lines) {
    if (waiting.length) {
      if (line.replace(/\r$/, '').trim() === waiting[0]) waiting.shift();
      continue;
    }
    out.push(line);
    for (const m of line.matchAll(/(?<!<)<<-?(?!<)\s*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([A-Za-z_][\w.-]*))/g)) waiting.push(m[1] ?? m[2] ?? m[3]);
  }
  return out.join('\n');
}

/** The command as segments of words. */
export function segmentsOf(command) {
  const s = withoutHeredocBodies(String(command ?? ''));
  const segments = [[]];
  let word = null;
  let pendingRedirect = false;
  let dropNext = false;
  const start = () => { if (!word) word = { text: '', quoted: false, variable: false }; };
  const flush = () => {
    if (!word) return;
    const w = word;
    word = null;
    if (dropNext) { dropNext = false; return; }
    if (pendingRedirect) { w.redirect = true; pendingRedirect = false; }
    segments.at(-1).push(w);
  };
  const endSegment = () => { flush(); pendingRedirect = false; dropNext = false; if (segments.at(-1).length) segments.push([]); };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'") {
      start(); word.quoted = true;
      const j = s.indexOf("'", i + 1);
      const end = j < 0 ? s.length : j;
      word.text += s.slice(i + 1, end); i = end + 1; continue;
    }
    if (c === '"') {
      start(); word.quoted = true;
      let j = i + 1;
      while (j < s.length && s[j] !== '"') j += s[j] === '\\' && s[j + 1] === '"' ? 2 : 1;
      const inner = s.slice(i + 1, j);
      if (/\$[\w{(]/.test(inner)) word.variable = true;
      word.text += inner.replace(/\\"/g, '"'); i = j + 1; continue;
    }
    if (c === ' ' || c === '\t' || c === '\r' || c === '(' || c === ')' || c === ',') { flush(); i += 1; continue; }
    if (c === '\n' || c === ';') { endSegment(); i += 1; continue; }
    if (c === '#' && !word) { while (i < s.length && s[i] !== '\n') i += 1; continue; }
    if (c === '|' && s[i + 1] === '|') { endSegment(); i += 2; continue; }
    if (c === '&' && s[i + 1] === '>') {
      flush(); i += s[i + 2] === '>' ? 3 : 2; pendingRedirect = true; continue;
    }
    if (c === '&' && s[i + 1] === '&') { endSegment(); i += 2; continue; }
    if (c === '&') { endSegment(); i += 1; continue; }
    if (c === '|') { endSegment(); i += 1; continue; }
    if (c === '>') {
      // `2>` takes the fd number from the word; `x>f` ends the word x.
      if (word && /^\d+$/.test(word.text) && !word.quoted) word = null; else flush();
      i += 1;
      if (s[i] === '>' || s[i] === '|') i += 1;
      if (s[i] === '&') { i += 1; while (i < s.length && /[\w-]/.test(s[i])) i += 1; continue; }
      pendingRedirect = true; continue;
    }
    if (c === '<') {
      flush();
      while (s[i] === '<') i += 1;
      if (s[i] === '-') i += 1;
      // An input redirect, a heredoc delimiter or a here-string: the next word is not a target.
      if (s[i] !== '(') dropNext = true;
      continue;
    }
    start();
    if (c === '$' && !word.quoted) word.variable = true;
    word.text += c; i += 1;
  }
  flush();
  return segments.filter((seg) => seg.length);
}

const PREFIX = /^(?:sudo|command|builtin|exec|nohup|time|then|do|else|elif|if|while|until|!|\{|\}|&)$/;
const ASSIGNMENT = /^[A-Za-z_]\w*=/;

/** The index of the command word of a segment, after assignments and prefixes (`env -u X` too). */
export function commandAt(words) {
  let i = 0;
  while (i < words.length) {
    const t = words[i].text;
    if (PREFIX.test(t) || (!words[i].quoted && ASSIGNMENT.test(t))) { i += 1; continue; }
    if (t.startsWith('$') && words[i + 1]?.text === '=') { i += 2; continue; }
    if (/^env$/.test(t)) {
      i += 1;
      while (i < words.length && (/^-/.test(words[i].text) || ASSIGNMENT.test(words[i].text))) i += /^-(?:u|-unset)$/.test(words[i].text) ? 2 : 1;
      continue;
    }
    break;
  }
  return i;
}
