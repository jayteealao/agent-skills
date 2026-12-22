// The runtime of a film: a plain HTML page whose picture depends only on the time.
//
// The page holds `<main data-film="1920x1080">` with one `<section data-scene data-dur>` for each
// scene. This script reads the attributes, takes the clock away from the page, and sets
// `window.film`. `film.seek(t)` draws the picture at t, and nothing else moves it: the picture is
// the same however t was reached. Play, scrub and export all use that one path.
//
// It loads before the scripts of the film, because it replaces the clock, the random numbers and
// the timers. A script that needs the real ones (the bridge of the viewer) takes them from
// `film.real`. With `window.filmSoundOnly = true` it gives only the sound, for the export.
//
// The word cues and the reset of the random numbers on each seek follow HyperFrames (Apache-2.0);
// scenes with an own length and the four transitions follow Open Artifacts (Apache-2.0).
// See skills/wf/artifact/CREDITS.md.
(() => {
  'use strict';

  /* ---------- sound: six effects and an optional pad, drawn as audio graphs ---------- */

  // The same function feeds the speakers and the offline render of an export.
  const EFFECTS = {
    tick: (k, at) => { k.tone({ at, type: 'square', from: 2100, to: 1500, dur: .035, level: .07 }); },
    pop: (k, at) => { k.tone({ at, type: 'sine', from: 260, to: 620, dur: .11, level: .28 }); },
    whoosh: (k, at) => { k.noise({ at, dur: .5, from: 300, to: 2600, q: 1.1, level: .26, peak: .45 }); },
    thud: (k, at) => { k.tone({ at, type: 'sine', from: 130, to: 44, dur: .34, level: .55 }); k.noise({ at, dur: .06, from: 900, to: 200, q: .7, level: .12, peak: .05 }); },
    chime: (k, at) => { [[784, .2], [1175, .13], [1568, .08]].forEach(([f, level], i) => k.tone({ at: at + i * .06, type: 'sine', from: f, to: f, dur: 1.3 - i * .2, level })); },
    // A riser ends at its time: it leads up to the thing that it announces.
    riser: (k, at) => { k.noise({ at: at - 1.2, dur: 1.2, from: 200, to: 3200, q: 2.2, level: .2, peak: .96 }); k.tone({ at: at - 1.2, type: 'triangle', from: 150, to: 520, dur: 1.2, level: .07, peak: .95 }); },
  };
  const LEAD = { riser: 1.2 };
  const CHORDS = [[196, 247, 294], [165, 247, 330], [131, 196, 330], [147, 220, 294]];
  const CHORD_S = 4;
  /** Put the events that start at or after `from` (film seconds) on `ctx`, so that film time `from` is heard at `when`. */
  function schedule(ctx, out, events, from = 0, when = 0) {
    const on = (t) => when + t - from;
    let hiss = null;
    const noiseBuffer = () => {
      if (hiss) return hiss;
      hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      // An own generator: the noise is the same on each run, and it takes no random number from the film.
      let s = 12345;
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; d[i] = s / 2147483648 - 1; }
      return hiss;
    };
    const envelope = (g, a, dur, level, peak) => {
      g.gain.setValueAtTime(.0001, a);
      g.gain.exponentialRampToValueAtTime(level, a + Math.max(.004, dur * peak));
      g.gain.exponentialRampToValueAtTime(.0001, a + dur);
    };
    const kit = {
      tone({ at, type, from: f0, to, dur, level, peak = .04 }) {
        const o = ctx.createOscillator(), g = ctx.createGain(), a = on(at);
        o.type = type; o.frequency.setValueAtTime(f0, a); o.frequency.exponentialRampToValueAtTime(to, a + dur);
        envelope(g, a, dur, level, peak); o.connect(g).connect(out); o.start(a); o.stop(a + dur + .02);
      },
      noise({ at, dur, from: f0, to, q, level, peak }) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), a = on(at);
        s.buffer = noiseBuffer(); s.loop = true; f.type = 'bandpass'; f.Q.value = q;
        f.frequency.setValueAtTime(f0, a); f.frequency.exponentialRampToValueAtTime(to, a + dur);
        envelope(g, a, dur, level, peak); s.connect(f).connect(g).connect(out); s.start(a); s.stop(a + dur + .02);
      },
    };
    for (const e of events) {
      if (e.kind === 'music') {
        for (let i = 0, t = e.at; t < e.end - .5; i += 1, t = e.at + i * CHORD_S) {
          if (t < from - 1e-6) continue;
          const dur = Math.min(CHORD_S + 1, e.end - t);
          for (const f of CHORDS[i % CHORDS.length]) kit.tone({ at: t, type: e.name === 'pulse' ? 'triangle' : 'sine', from: f, to: f, dur, level: .035, peak: e.name === 'pulse' ? .02 : .4 });
        }
      } else if (EFFECTS[e.name] && e.at - (LEAD[e.name] ?? 0) >= from - 1e-6) EFFECTS[e.name](kit, e.at);
      // A riser near the start has less room than it needs: it is heard only when all of it fits.
    }
  }
  if (window.filmSoundOnly) { window.filmSound = { schedule }; return; }

  /* ---------- the clock, the random numbers and the timers belong to the film ---------- */

  const real = {
    now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), cancelRaf: window.cancelAnimationFrame.bind(window),
    setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window), setInterval: window.setInterval.bind(window), clearInterval: window.clearInterval.bind(window),
    Date: window.Date, random: Math.random.bind(Math),
  };
  const EPOCH = Date.UTC(2026, 0, 1, 12);
  let now = 0;
  const filmDate = () => EPOCH + Math.round(now * 1000);
  window.Date = new Proxy(real.Date, {
    construct: (D, a, to) => Reflect.construct(D, a.length ? a : [filmDate()], to),
    apply: (D) => new D(filmDate()).toString(),
    get: (D, k) => (k === 'now' ? filmDate : Reflect.get(D, k)),
  });
  performance.now = () => now * 1000;

  // mulberry32: small, quick, and good enough for a scatter of dots.
  const mulberry = (seed) => { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = (text) => { let h = 0x811C9DC5; for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 0x01000193); return h >>> 0; };
  let draw = mulberry(1);
  // The seed comes from the name of the scene and the time, so a random number at t does not depend on the frames before it.
  const reseed = (name) => { draw = mulberry(Math.imul(hash(name) ^ Math.round(now * 1000), 2654435761)); };
  Math.random = () => draw();
  try {
    crypto.getRandomValues = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i += 1) b[i] = draw() * 256; return a; };
    crypto.randomUUID = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(draw() * 16).toString(16));
  } catch { /* a browser that does not allow it: only a film that draws from crypto can see it */ }

  const problems = [];
  const said = new Set();
  /** Note a problem once. `message` names the cue or the scene as it is written in the file; `fix` says what to write. */
  const say = (kind, { at = null, scene = null, message, fix, line = null, source = null }) => {
    const key = `${kind}|${scene}|${message}`;
    if (said.has(key)) return;
    said.add(key);
    problems.push({ kind, at, scene, message, fix, blocks: false, ...(line ? { line } : {}), ...(source ? { source } : {}) });
  };
  for (const name of ['requestAnimationFrame', 'setTimeout', 'setInterval']) {
    window[name] = (...a) => {
      // Code of a tool that drives the browser has no address: it gets the real function.
      const calls = String(new Error().stack ?? 'file:').split('\n');
      if (!/(?:https?|file|blob|data|about):/.test(calls.slice(calls[0].startsWith('Error') ? 2 : 1).join())) return real[name === 'requestAnimationFrame' ? 'raf' : name](...a);
      say('timer', { message: `${name}() does nothing in a film: the picture depends only on the time.`, fix: `Draw with film.at('<scene>', (t, { p }) => { … }): t is the seconds in the scene.`, source: `${name}(` });
      return 0;
    };
  }
  addEventListener('error', (e) => {
    if (e.target && e.target !== window) return;
    say('script', { message: `A script of the film stopped: ${e.message}${e.lineno ? ` (line ${e.lineno})` : ''}.`, fix: 'Repair the script. Code that draws goes inside film.at().', line: e.lineno || null });
  });

  /* ---------- the moves ---------- */

  const OUT = 'cubic-bezier(.23,1,.32,1)', INOUT = 'cubic-bezier(.77,0,.175,1)', OVER = 'cubic-bezier(.34,1.45,.64,1)';
  // How a style moves. dur, min, max: the seconds of one entrance. step: seconds between two words
  // or items. go: how far a thing travels, 1 = 48 px in a frame of 1080. scene: the shortest scene.
  const PACES = {
    still: { dur: .5, min: .3, max: 1.2, step: .03, go: 0, scene: 2.5 },
    conveyed: { dur: .5, min: .25, max: 1, step: .08, go: 1.4, scene: 1.5 },
    measured: { dur: .6, min: .3, max: 1.2, step: .07, go: .7, scene: 2 },
    crisp: { dur: .3, min: .12, max: .6, step: .04, go: .5, scene: 1.2 },
    stamped: { dur: .25, min: .1, max: .5, step: .1, go: .8, scene: 1, over: true },
    cinematic: { dur: .9, min: .4, max: 1.8, step: .09, go: 1, scene: 2.5 },
    printed: { dur: .4, min: .2, max: .9, step: .1, go: .4, scene: 1.5 },
    focused: { dur: .8, min: .4, max: 1.5, step: .08, go: .4, scene: 2.5 },
    hand: { dur: .5, min: .2, max: 1, step: .09, go: .8, scene: 1.5, over: true },
    springy: { dur: .45, min: .2, max: .9, step: .07, go: 1.2, scene: 1.2, over: true },
  };
  // `translate` and `scale` are used and not `transform`: the author's own transform stays in force.
  // A missing end means "as the page draws it", so the author's own opacity stays too.
  const MOVES = {
    fade: () => ({ opacity: 0 }),
    rise: (d) => ({ opacity: 0, translate: `0 ${d}px` }),
    fall: (d) => ({ opacity: 0, translate: `0 ${-d}px` }),
    left: (d) => ({ opacity: 0, translate: `${d}px 0` }),
    right: (d) => ({ opacity: 0, translate: `${-d}px 0` }),
    pop: () => ({ opacity: 0, scale: '.86' }),
    blur: () => ({ opacity: 0, filter: 'blur(10px)' }),
    wipe: () => ({ clipPath: 'inset(-10% 100% -10% -10%)' }),
    grow: () => ({ scale: '0 1' }),
    draw: () => ({ strokeDashoffset: 1.004 }),
  };
  // The end of the moves that cannot run to "as the page draws it".
  const ENDS = { wipe: { clipPath: 'inset(-10% -10% -10% -10%)' }, draw: { strokeDashoffset: 0 }, blur: { filter: 'blur(0px)' } };
  const TRANSITIONS = ['fade', 'push', 'push-right', 'push-up', 'push-down', 'wipe', 'wipe-left', 'wipe-up', 'wipe-down', 'iris'];
  const GEOMETRY = 'path,line,polyline,polygon,circle,ellipse,rect';
  const easeInOut = (x) => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const easeOut = (x) => 1 - (1 - x) ** 3;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const round = (x, n = 3) => Number(Number(x).toFixed(n));

  /* ---------- reading the attributes ---------- */

  const NUM = '(?:\\d+\\.?\\d*|\\.\\d+)';
  const TIME = `(-?${NUM}|end(?:-${NUM})?)`;
  const CUE = new RegExp(`^([a-z-]+)(?:@${TIME})?(?:/(${NUM}))?$`);
  const SPAN = new RegExp(`^@?${TIME}(?:/(${NUM}))?$`);
  const COUNT = new RegExp(`^(-?${NUM})(?:@${TIME})?(?:/(${NUM}))?$`);
  const SAY = new RegExp(`^@${TIME}(?:/(${NUM}))?\\s+([\\s\\S]+)$`);
  const timeOf = (s, dur) => (s.startsWith('end') ? dur - Number(s.slice(4) || 0) : Number(s));
  /** The words of an element on one line. A line break in the page is a space here. */
  const wordsOf = (el) => { let t = ''; const walk = (n) => { if (n.nodeType === 3) t += n.data; else if (n.nodeName === 'BR') t += ' '; else for (const c of n.childNodes) walk(c); }; walk(el); return t.trim().replace(/\s+/g, ' '); };
  const brief = (el) => { const t = wordsOf(el); return `<${el.tagName.toLowerCase()}>${t ? ` "${t.length > 40 ? `${t.slice(0, 39)}…` : t}"` : ''}`; };
  const written = (el, name) => `data-${name}="${el.getAttribute(`data-${name}`)}"`;

  let root = null;
  let pace = PACES.measured;
  let paceName = 'measured';
  let motion = 'full';
  let all = [];          // every scene of the file: { id, title, el, fileDur, enter, iris, hooks }
  let live = [];         // the scenes of the present cut, in time order, with start and dur
  let shared = [];       // the children of the film that are in no scene: they show in every scene
  const hooks = new Map();
  let sfx = [];
  let bar = null;        // the caption bar
  let clock = null;      // the running play, or null
  let ticks = new Set();
  let mute = false;
  let built = false;
  let atPoster = false;
  const values = new Map();
  const params = new URLSearchParams(location.search);
  const exporting = params.has('export');
  const reduced = !exporting && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The JSON of `<script type="application/json" data-<name>>`, or of the attribute of the film. */
  const dataOf = (name, empty) => {
    const node = document.querySelector(`script[type="application/json"][data-${name}]`);
    const text = node ? node.textContent : root.getAttribute(`data-${name}`);
    if (!text || !text.trim()) return empty;
    try { return JSON.parse(text); } catch (e) { say('format', { message: `data-${name} is not JSON: ${e.message}.`, fix: `Write data-${name} as one JSON value with double quotes and no comma at the end.`, source: `data-${name}` }); return empty; }
  };

  function readKnobs() {
    const list = dataOf('knobs', []);
    const types = ['range', 'switch', 'choice', 'colour'];
    for (const k of Array.isArray(list) ? list : []) {
      const type = k.type === 'color' ? 'colour' : k.type ?? (Array.isArray(k.options) ? 'choice' : typeof k.value === 'boolean' ? 'switch' : 'range');
      const bad = !/^[a-z][a-z0-9-]*$/.test(k.id ?? '') ? 'its id is not small letters, digits and "-"' : !types.includes(type) ? `the type "${type}" is not one of ${types.join(', ')}` : film.knobs.some((x) => x.id === k.id) ? 'the id is used twice' : type === 'range' && !(Number(k.max) > Number(k.min)) ? 'a range needs min and max, with max above min' : type === 'choice' && !(k.options?.length > 1) ? 'a choice needs two options or more' : null;
      if (bad) { say('knob', { message: `The knob ${JSON.stringify(k.id ?? k)} is left out: ${bad}.`, fix: 'Write {"id":"glow","label":"Glow","type":"range","min":0,"max":1,"step":0.1,"value":0.5}.', source: `"${k.id}"` }); continue; }
      const knob = { id: k.id, label: k.label ?? k.id, type };
      if (type === 'range') Object.assign(knob, { min: Number(k.min), max: Number(k.max), step: Number(k.step) > 0 ? Number(k.step) : round((k.max - k.min) / 100, 6) });
      if (type === 'choice') knob.options = k.options.map((o) => (o && typeof o === 'object' ? { value: String(o.value), label: String(o.label ?? o.value) } : { value: String(o), label: String(o) }));
      knob.value = knobValue(knob, k.value) ?? (type === 'range' ? knob.min : type === 'switch' ? false : type === 'choice' ? knob.options[0].value : '#808080');
      film.knobs.push(knob);
      applyKnob(knob);
    }
  }
  /** The value as the knob allows it: a number moves into the range and onto a step. Undefined when it does not fit at all. */
  function knobValue(knob, v) {
    if (knob.type === 'range') { const n = Number(v); if (v === null || v === undefined || v === '' || !Number.isFinite(n)) return undefined; return round(clamp(knob.min + Math.round((n - knob.min) / knob.step) * knob.step, knob.min, knob.max), 6); }
    if (knob.type === 'switch') return v === true || v === 'true' || v === 1 ? true : v === false || v === 'false' || v === 0 ? false : undefined;
    if (knob.type === 'choice') return knob.options.some((o) => o.value === String(v)) ? String(v) : undefined;
    return /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : undefined;
  }
  function applyKnob(knob) {
    values.set(knob.id, knob.value);
    root.style.setProperty(`--knob-${knob.id}`, typeof knob.value === 'boolean' ? Number(knob.value) : knob.value);
    root.setAttribute(`data-knob-${knob.id}`, String(knob.value));
  }

  // Each word gets its own box. The markup inside the line stays, and so does its text.
  function splitWords(el, by) {
    const cjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
    const parts = (text) => {
      if (by === 'letter') return [...text];
      if (cjk.test(text) && typeof Intl.Segmenter === 'function') return [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].map((x) => x.segment);
      return text.split(/(\s+)/);
    };
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const bits = parts(node.data).filter(Boolean).map((x) => {
        if (!x.trim()) return document.createTextNode(x);
        const s = document.createElement('span');
        s.dataset.filmWord = ''; s.style.display = 'inline-block'; s.textContent = x;
        return s;
      });
      node.replaceWith(...bits);
    }
    return [...el.querySelectorAll('[data-film-word]')];
  }
  const isSvg = (el) => el.namespaceURI === 'http://www.w3.org/2000/svg' && el.tagName !== 'svg';
  // A scale turns round the corner of the drawing in SVG. A group round the shape gives it an own
  // centre, and leaves the transform of the author as it is.
  function wrapSvg(el, origin) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.style.transformBox = 'fill-box'; g.style.transformOrigin = origin;
    el.replaceWith(g); g.append(el);
    return g;
  }

  /** The parts that a cue moves. Made once: a new cut uses them again. */
  function targetsOf(el, move, scene) {
    el.filmTargets ??= (() => {
      const by = el.dataset.split;
      if (by && isSvg(el)) { say('cue', { scene: scene.id, message: `${written(el, 'split')} on ${brief(el)} in scene "${scene.id}" does nothing: SVG text cannot be split.`, fix: 'Write one <text> for each word inside a <g>, and put data-in and data-stagger on the <g>.', source: written(el, 'split') }); return [el]; }
      if (by && by !== 'word' && by !== 'letter') say('cue', { scene: scene.id, message: `${written(el, 'split')} on ${brief(el)} in scene "${scene.id}" is not known.`, fix: 'Write data-split="word" or data-split="letter".', source: written(el, 'split') });
      if (by) return splitWords(el, by);
      return el.dataset.stagger !== undefined ? [...el.children] : [el];
    })();
    if (move === 'draw') return el.filmTargets.flatMap((x) => (x.matches(GEOMETRY) ? [x] : [...x.querySelectorAll(GEOMETRY)]));
    if (move === 'pop' || move === 'grow') {
      el.filmTargets = el.filmTargets.map((x) => {
        if (!isSvg(x) || x.dataset.filmWrap !== undefined) return x;
        const g = wrapSvg(x, move === 'grow' ? '0% 50%' : '50% 50%');
        g.dataset.filmWrap = '';
        return g;
      });
    }
    return el.filmTargets;
  }

  /* ---------- the scenes of a cut ---------- */

  function readScenes() {
    for (const el of root.children) {
      if (el.matches('[data-scene]')) continue;
      if (!/^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) shared.push(el);
    }
    for (const el of root.querySelectorAll('[data-scene]')) {
      const id = el.dataset.scene || `scene-${all.length + 1}`;
      const dur = Number(el.dataset.dur);
      if (el.parentElement !== root) { say('format', { scene: id, message: `The scene "${id}" is inside another element.`, fix: 'Put each <section data-scene> directly in <main data-film>.', source: written(el, 'scene') }); continue; }
      if (all.some((s) => s.id === id)) { say('format', { scene: id, message: `Two scenes have the id "${id}"; the second is left out.`, fix: 'Give each scene its own data-scene.', source: written(el, 'scene') }); el.remove(); continue; }
      if (!(dur > 0)) say('format', { scene: id, message: `The scene "${id}" has no length: ${el.hasAttribute('data-dur') ? written(el, 'dur') : 'data-dur is missing'}. It gets 4 s.`, fix: 'Write data-dur="4": seconds, above 0.', source: `data-scene="${id}"` });
      const heading = el.querySelector('h1,h2,h3');
      const title = el.dataset.title || (heading && wordsOf(heading)) || id;
      all.push({ id, title, el, fileDur: dur > 0 ? dur : 4, anims: new Set() });
    }
    if (!all.length) say('format', { message: 'The film has no scene.', fix: 'Write <section data-scene="ask" data-dur="4"> … </section> inside <main data-film="1920x1080">.', source: 'data-film' });
  }

  function readCuts() {
    const list = dataOf('cuts', []);
    const rows = Array.isArray(list) ? list : Object.entries(list).map(([id, scenes]) => ({ id, ...(Array.isArray(scenes) ? { scenes } : scenes) }));
    const full = rows.find((c) => c.id === 'full');
    const cuts = [{ id: 'full', title: full?.title ?? 'Full', scenes: all.map((s) => ({ id: s.id, dur: s.fileDur })) }];
    for (const c of rows) {
      if (c.id === 'full') continue;
      const seen = new Set();
      const scenes = (c.scenes ?? []).flatMap((entry) => {
        const [id, d] = String(entry).split('/');
        const s = all.find((x) => x.id === id);
        if (!s || seen.has(id) || (d !== undefined && !(Number(d) > 0))) {
          say('cut', { message: `The cut "${c.id}" names "${entry}": ${!s ? 'no scene has that id' : seen.has(id) ? 'that scene is in the cut twice' : 'the seconds after "/" are not above 0'}.`, fix: `Use the scenes ${all.map((x) => x.id).join(', ')}, once each, as "ask" or with other seconds as "ask/2.5".`, source: `"${entry}"` });
          return [];
        }
        seen.add(id);
        return [{ id, dur: d === undefined ? s.fileDur : Number(d) }];
      });
      if (scenes.length) cuts.push({ id: String(c.id), title: c.title ?? String(c.id), scenes });
    }
    film.cuts = cuts.map((c) => ({ ...c, duration: round(c.scenes.reduce((n, s) => n + s.dur, 0)) }));
  }

  /** The transition into a scene: `{ kind, dur }`. A quiet film gets a fade in place of a move. */
  function readEnter(s, before) {
    const text = s.el.dataset.enter;
    if (!text) return null;
    const m = CUE.exec(text.trim());
    if (!m || !TRANSITIONS.includes(m[1]) || m[2]) { say('transition', { scene: s.id, at: s.start, message: `${written(s.el, 'enter')} of scene "${s.id}" is not a transition.`, fix: `Write data-enter="wipe/.6": one of ${TRANSITIONS.join(', ')}, then "/" and the seconds.`, source: written(s.el, 'enter') }); return null; }
    let dur = Number(m[3] ?? .6);
    const most = Math.min(1.5, s.dur, before ? before.dur : s.dur);
    if (dur > most) { say('transition', { scene: s.id, at: s.start, message: `${written(s.el, 'enter')} of scene "${s.id}" is too long: at most ${round(most)} s here.`, fix: `Write data-enter="${m[1]}/${round(most)}".`, source: written(s.el, 'enter') }); dur = most; }
    const travels = !['fade'].includes(m[1]);
    const kind = motion === 'off' || (motion === 'calm' && /^push/.test(m[1])) ? 'fade' : m[1];
    return dur > 0 ? { kind: travels ? kind : 'fade', dur } : null;
  }

  function addCue(s, el, name) {
    const text = el.getAttribute(`data-${name}`).trim();
    const source = written(el, name);
    const where = `${source} on ${brief(el)} in scene "${s.id}"`;
    let move, startText, seconds;
    if (name === 'draw') { const m = text ? SPAN.exec(text) : ['', '0']; if (m) [move, startText, seconds] = ['draw', m[1], m[2]]; } else { const m = CUE.exec(text); if (m) [move, startText, seconds] = [m[1], m[2], m[3]]; }
    if (!move || !MOVES[move]) {
      say('cue', { scene: s.id, at: s.start, message: `${where} is not a cue${move ? `: there is no move "${move}"` : ''}.`, fix: name === 'draw' ? 'Write data-draw=".4/2": the start in the scene, "/", the seconds.' : `Write data-${name}="rise@.4/.6": a move, "@" and the start in the scene, "/" and the seconds. Moves: ${Object.keys(MOVES).join(', ')}.`, source });
      return;
    }
    const leaving = name === 'out';
    const step = el.dataset.stagger !== undefined && el.dataset.stagger !== '' ? Number(el.dataset.stagger) : el.dataset.split || el.dataset.stagger !== undefined ? pace.step : 0;
    if (!Number.isFinite(step)) { say('cue', { scene: s.id, message: `${written(el, 'stagger')} on ${brief(el)} in scene "${s.id}" is not a number.`, fix: 'Write data-stagger=".07": the seconds between two items.', source: written(el, 'stagger') }); return; }
    const parts = targetsOf(el, move, s);
    if (!parts.length) { say('cue', { scene: s.id, message: `${where} moves nothing: ${move === 'draw' ? 'it holds no path, line, circle or other shape' : 'the element has no children'}.`, fix: move === 'draw' ? 'Put data-draw on an SVG <path> with a stroke, or on a <g> of them.' : 'Take data-stagger off, or put the items in the element.', source }); return; }
    let dur = Number(seconds ?? (move === 'draw' ? 1.2 : leaving ? pace.dur * .6 : pace.dur));
    if (!(dur > 0)) dur = .01;
    const shape = !['draw', 'grow'].includes(move);
    if (seconds !== undefined && shape && !leaving && motion !== 'off' && (dur < pace.min - 1e-9 || dur > pace.max + 1e-9)) {
      const good = clamp(dur, pace.min, pace.max);
      say('pace', { scene: s.id, at: round(s.start + (startText ? timeOf(startText, s.dur) : 0)), message: `${where} takes ${round(dur)} s: the pace "${paceName}" enters in ${pace.min} to ${pace.max} s.`, fix: `Write data-${name}="${move}@${startText ?? 0}/${round(good)}".`, source });
    }
    if (motion === 'calm' && shape) dur = Math.max(dur, Math.min(.5, pace.max));
    const last = step * (parts.length - 1);
    const start = startText === undefined ? (leaving ? s.dur - dur - last : 0) : timeOf(startText, s.dur);
    const end = start + dur + last;
    // A cut can make a scene shorter than the file says, so the message gives the length that counts.
    if (end > s.dur + 1e-6) say('cue', { scene: s.id, at: round(s.start + start), message: `${where} ends at ${round(end)} s, after its scene (${round(s.dur)} s${film.cut !== 'full' ? ` in the cut "${film.cut}"` : ''}).`, fix: end - start <= s.dur ? `Start it at ${round(s.dur - (end - start))} or sooner, or give the scene data-dur="${round(Math.ceil(end * 10) / 10 + .5)}".` : `Give the scene data-dur="${round(Math.ceil(end * 10) / 10 + .5)}", or make data-stagger smaller.`, source });
    const travel = 48 * pace.go * (Math.min(film.width, film.height) / 1080) * (motion === 'calm' ? .4 : 1);
    const real = motion === 'off' && move !== 'draw' ? 'fade' : motion === 'calm' && move === 'pop' ? 'fade' : pace.go === 0 && ['rise', 'fall', 'left', 'right'].includes(move) ? 'fade' : move;
    const easing = leaving ? INOUT : pace.over && motion === 'full' && (move === 'pop' || move === 'rise') ? OVER : move === 'draw' ? INOUT : OUT;
    parts.forEach((part, i) => {
      // An inline box cannot be moved.
      if (!isSvg(part) && !['fade', 'draw'].includes(real) && getComputedStyle(part).display === 'inline') part.style.display = 'inline-block';
      if (real === 'draw') {
        part.setAttribute('pathLength', '1');
        // The gap is longer than the line, so a round cap shows no dot before the start.
        part.style.strokeDasharray = '1.002 2.1';
      }
      const away = { ...MOVES[real](travel), offset: leaving ? 1 : 0 };
      const home = ENDS[real] ? [{ ...ENDS[real], offset: leaving ? 0 : 1 }] : [];
      const a = part.animate(leaving ? [...home, away] : [away, ...home], { duration: dur * 1000, delay: (start + i * step) * 1000, easing, fill: leaving ? 'forwards' : 'both' });
      a.pause();
      s.own.push(a);
      if (real === 'draw') part.filmDraw = a.filmLine = { done: 0 };
    });
    film.cues.push({ scene: s.id, kind: name, name: move, at: round(s.start + start), end: round(s.start + end), text: wordsOf(el).slice(0, 60) });
    el.filmStart = start;
  }

  // The first number in the text of a count, with its form: groups, decimals, and the words round it.
  function numberOf(text) {
    const m = /[-−]?\d[\d.,'’\u00a0\u202f ]*\d|[-−]?\d/.exec(text);
    if (!m) return null;
    const raw = m[0];
    const mark = /([.,])(\d+)$/.exec(raw);
    const others = mark ? raw.slice(0, -mark[0].length) : raw;
    // "1,240" is a whole number and "1.5" is not. "1.240,5" ends in decimals.
    const decimal = mark && !(mark[2].length === 3 && (mark[1] === ',' || others.includes(mark[1]))) ? mark : null;
    const whole = decimal ? others : raw;
    const group = /[.,'’\u00a0\u202f ]/.exec(whole)?.[0] ?? '';
    const value = Number(`${whole.replace(/[^\d]/g, '')}${decimal ? `.${decimal[2]}` : ''}`) * (/^[-−]/.test(raw) ? -1 : 1);
    const digits = decimal ? decimal[2].length : 0;
    const show = (n) => {
      const [w, f] = Math.abs(n).toFixed(digits).split('.');
      return `${n < 0 && Number(Math.abs(n).toFixed(digits)) !== 0 ? '-' : ''}${group ? w.replace(/\B(?=(\d{3})+$)/g, group) : w}${f ? `${decimal[1]}${f}` : ''}`;
    };
    return { value, write: (n) => text.slice(0, m.index) + show(n) + text.slice(m.index + raw.length) };
  }

  function addCount(s, el) {
    const source = written(el, 'count');
    const where = `${source} on ${brief(el)} in scene "${s.id}"`;
    el.filmText ??= el.textContent;
    const m = COUNT.exec(el.dataset.count.trim().replace(/(\d),(?=\d{3})/g, '$1')), n = numberOf(el.filmText);
    if (!m || !n || el.children.length) {
      say('cue', { scene: s.id, at: s.start, message: `${where} cannot count: ${!m ? 'it is not <from>@<start>/<seconds>' : !n ? 'the text holds no number to count to' : 'the element holds other elements'}.`, fix: 'Write <b data-count="540@.6/1.4">41</b>: it counts from 540 to the number in the text, and the element holds only that text.', source });
      return;
    }
    const start = m[2] === undefined ? 0 : timeOf(m[2], s.dur), dur = Number(m[3] ?? 1.4) || .01;
    if (start + dur > s.dur + 1e-6) say('cue', { scene: s.id, at: round(s.start + start), message: `${where} ends at ${round(start + dur)} s, after its scene (${round(s.dur)} s).`, fix: `Write data-count="${m[1]}@${round(Math.max(0, s.dur - dur - .5))}/${round(Math.min(dur, s.dur - .5))}", or make the scene longer.`, source });
    el.style.fontVariantNumeric = 'tabular-nums';
    s.counts.push({ el, from: Number(m[1]), to: n.value, write: n.write, final: el.filmText, start, dur });
    film.cues.push({ scene: s.id, kind: 'count', name: 'count', at: round(s.start + start), end: round(s.start + start + dur), text: el.filmText.trim().slice(0, 60) });
    el.filmStart = start;
  }

  function addSounds(s, el) {
    const source = written(el, 'sfx');
    for (const bit of el.dataset.sfx.trim().split(/[\s,]+/)) {
      const m = CUE.exec(bit);
      if (!m || !EFFECTS[m[1]] || m[3]) { say('sound', { scene: s.id, at: s.start, message: `"${bit}" in ${source} in scene "${s.id}" is not a sound.`, fix: `Write data-sfx="pop@1.2": one of ${Object.keys(EFFECTS).join(', ')}, then "@" and the time in the scene. Put a space between two sounds.`, source }); continue; }
      const start = m[2] === undefined ? Math.max(0, el.filmStart ?? 0) : timeOf(m[2], s.dur);
      if (start > s.dur || start < 0) { say('sound', { scene: s.id, at: s.start, message: `"${bit}" in ${source} is outside its scene "${s.id}" (${round(s.dur)} s).`, fix: `Give it a time from 0 to ${round(s.dur)}, or "end".`, source }); continue; }
      const at = round(s.start + start);
      if (at < (LEAD[m[1]] ?? 0)) { say('sound', { scene: s.id, at, message: `"${bit}" in ${source} is not heard: a ${m[1]} starts ${LEAD[m[1]]} s before its time.`, fix: `Give it a time of ${LEAD[m[1]]} s of the film or later.`, source }); continue; }
      sfx.push({ kind: 'sfx', name: m[1], at });
      film.cues.push({ scene: s.id, kind: 'sfx', name: m[1], at, end: at, text: m[1] });
    }
  }

  // The caption lines of a scene: "First line. | Second line." shares the scene by words, and
  // "@1.2/2.5 A line." gives the start and the seconds.
  function addCaptions(s) {
    const text = s.el.dataset.say;
    if (!text || !text.trim()) return;
    const lines = text.split('|').map((x) => x.trim()).filter(Boolean).map((x) => { const m = SAY.exec(x); return m ? { at: timeOf(m[1], s.dur), dur: m[2] === undefined ? null : Number(m[2]), text: m[3].trim() } : { at: null, dur: null, text: x }; });
    const words = (x) => x.text.split(/\s+/).length + 1;
    const total = lines.reduce((n, l) => n + words(l), 0);
    let t = 0;
    lines.forEach((l, i) => {
      const at = l.at ?? t;
      const next = lines.slice(i + 1).find((x) => x.at !== null)?.at ?? s.dur;
      const end = Math.min(l.dur ? at + l.dur : l.at === null ? at + s.dur * words(l) / total : next, s.dur);
      t = end;
      if (!(end > at)) { say('caption', { scene: s.id, at: round(s.start + at), message: `The caption "${l.text}" of scene "${s.id}" has no time: it starts at ${round(at)} s of ${round(s.dur)} s.`, fix: 'Give it an earlier start, or make the scene longer.', source: 'data-say=' }); return; }
      film.captions.push({ at: round(s.start + at), end: round(s.start + end), text: l.text.replace(/\s+/g, ' ') });
    });
  }

  /** Lay the scenes of a cut on the time line, and make its cues. */
  function build(cutId) {
    const cut = film.cuts.find((c) => c.id === cutId) ?? film.cuts[0];
    unwrite();
    for (const s of all) { for (const a of s.own ?? []) a.cancel(); s.own = []; s.counts = []; s.follows = []; }
    film.cut = cut.id; film.scenes = []; film.cues = []; film.captions = []; sfx = [];
    let at = 0;
    live = cut.scenes.map(({ id, dur }) => { const s = all.find((x) => x.id === id); s.start = round(at, 6); s.dur = dur; at += dur; return s; });
    film.duration = round(at, 6);
    live.forEach((s, i) => {
      s.enter = readEnter(s, live[i - 1]);
      s.before = live[i - 1] ?? null;
      if (s.dur < pace.scene) say('pace', { scene: s.id, at: s.start, message: `The scene "${s.id}" lasts ${round(s.dur)} s: the pace "${paceName}" holds a scene for ${pace.scene} s or longer.`, fix: `Write data-dur="${pace.scene}", or join it to the next scene.`, source: `data-scene="${s.id}"` });
      const els = [s.el, ...s.el.querySelectorAll('*')];
      for (const el of els) {
        if (el === s.el && (el.dataset.in !== undefined || el.dataset.out !== undefined)) { say('cue', { scene: s.id, message: `The scene "${s.id}" itself has data-in or data-out.`, fix: 'Use data-enter="fade/.5" for a scene, and put data-in on the things in it.', source: `data-scene="${s.id}"` }); continue; }
        for (const name of ['in', 'draw', 'out']) if (el.dataset[name] !== undefined) addCue(s, el, name);
        if (el.dataset.count !== undefined) addCount(s, el);
        if ((el.dataset.split !== undefined || el.dataset.stagger !== undefined) && el.dataset.in === undefined && el.dataset.out === undefined && el.dataset.draw === undefined) say('cue', { scene: s.id, message: `${brief(el)} in scene "${s.id}" has data-split or data-stagger and no cue.`, fix: 'Add data-in="rise@.2/.5", or take the attribute off.', source: written(el, el.dataset.split !== undefined ? 'split' : 'stagger') });
        if (el.dataset.follow !== undefined) {
          let line = null;
          try { line = s.el.querySelector(el.dataset.follow); } catch { /* not a selector: said below */ }
          if (line?.filmDraw && isSvg(el)) s.follows.push({ el, line });
          else say('cue', { scene: s.id, message: `${written(el, 'follow')} on ${brief(el)} in scene "${s.id}" finds no drawn line.`, fix: 'Name an SVG shape of the same scene that comes before it and has data-draw, as data-follow="#route". The element that follows is an SVG shape too.', source: written(el, 'follow') });
        }
      }
      for (const el of els) if (el.dataset.sfx !== undefined) addSounds(s, el);
      addCaptions(s);
      film.scenes.push({ id: s.id, title: s.title, start: s.start, dur: s.dur });
    });
    film.cues.sort((a, b) => a.at - b.at);
    const music = root.dataset.music;
    if (music && music !== 'off') {
      if (['pad', 'pulse'].includes(music)) sfx.push({ kind: 'music', name: music, at: 0, end: film.duration });
      else say('sound', { message: `${written(root, 'music')} is not known.`, fix: 'Write data-music="pad" or data-music="pulse", or leave it out: a film has no music by default.', source: written(root, 'music') });
    }
    film.sounds = sfx.slice();
    // Every animation stands still from the start, also in a scene that was not shown yet.
    for (const s of live) hold(s.el.getAnimations({ subtree: true }), s.own, s.anims, 0);
    film.poster = readPoster();
    for (const s of all) hide(s);
  }

  // The still that stands for the film: "scene@seconds", or the moment when the first scene has all its things in.
  function readPoster() {
    const text = root.dataset.poster;
    const m = text ? new RegExp(`^([^@]+)@${TIME}$`).exec(text.trim()) : null;
    const s = m && live.find((x) => x.id === m[1]);
    if (text && !m) say('format', { message: `${written(root, 'poster')} is not a moment.`, fix: 'Write data-poster="ask@2.5": a scene, "@" and the seconds in it.', source: written(root, 'poster') });
    else if (m && !all.some((x) => x.id === m[1])) say('format', { message: `${written(root, 'poster')} names no scene.`, fix: `Use one of ${all.map((x) => x.id).join(', ')}.`, source: written(root, 'poster') });
    if (s) return round(s.start + clamp(timeOf(m[2], s.dur), 0, s.dur - .001));
    const first = live[0];
    if (!first) return 0;
    const settled = Math.max(0, ...film.cues.filter((c) => c.scene === first.id && !['out', 'sfx'].includes(c.kind)).map((c) => c.end));
    const leaves = Math.min(first.dur, ...film.cues.filter((c) => c.scene === first.id && c.kind === 'out').map((c) => c.at));
    return round(clamp(settled + .1, 0, Math.max(0, leaves - .05)));
  }

  /* ---------- drawing one moment ---------- */

  const hide = (s) => { const st = s.el.style; st.visibility = 'hidden'; st.opacity = '0'; st.clipPath = ''; st.translate = ''; s.on = false; };
  function show(s, look = {}) {
    const st = s.el.style;
    st.visibility = 'visible'; st.opacity = look.opacity ?? ''; st.clipPath = look.clipPath ?? ''; st.translate = look.translate ?? ''; s.on = true;
  }
  const seeThrough = (s) => { s.clear ??= /^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(s.el).backgroundColor) && getComputedStyle(s.el).backgroundImage === 'none'; return s.clear; };
  const pct = (x) => `${round(x * 100, 4)}%`;

  /** The looks of two scenes at the part `p` of a transition. A scene with no ground of its own also takes the old one away. */
  function transition(s, p) {
    const e = easeInOut(p), off = 1 - e, clear = seeThrough(s);
    const cut = (top, right, bottom, left) => `inset(${pct(top)} ${pct(right)} ${pct(bottom)} ${pct(left)})`;
    switch (s.enter.kind) {
      case 'push': return [{ translate: `${pct(-e)} 0` }, { translate: `${pct(off)} 0` }];
      case 'push-right': return [{ translate: `${pct(e)} 0` }, { translate: `${pct(-off)} 0` }];
      case 'push-up': return [{ translate: `0 ${pct(-e)}` }, { translate: `0 ${pct(off)}` }];
      case 'push-down': return [{ translate: `0 ${pct(e)}` }, { translate: `0 ${pct(-off)}` }];
      case 'wipe': return [clear ? { clipPath: cut(0, 0, 0, e) } : {}, { clipPath: cut(0, off, 0, 0) }];
      case 'wipe-left': return [clear ? { clipPath: cut(0, e, 0, 0) } : {}, { clipPath: cut(0, 0, 0, off) }];
      case 'wipe-up': return [clear ? { clipPath: cut(0, 0, e, 0) } : {}, { clipPath: cut(off, 0, 0, 0) }];
      case 'wipe-down': return [clear ? { clipPath: cut(e, 0, 0, 0) } : {}, { clipPath: cut(0, 0, off, 0) }];
      case 'iris': {
        const [x, y] = (s.el.dataset.iris ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
        const cx = Number.isFinite(x) ? x : film.width / 2, cy = Number.isFinite(y) ? y : film.height / 2;
        const far = Math.hypot(Math.max(cx, film.width - cx), Math.max(cy, film.height - cy));
        return [clear ? { opacity: round(off, 4) } : {}, { clipPath: `circle(${round(far * e, 2)}px at ${cx}px ${cy}px)` }];
      }
      default: return [clear ? { opacity: round(off, 4) } : {}, { opacity: round(e, 4) }];
    }
  }

  const hookOf = (name, t, ctx) => {
    for (const fn of hooks.get(name) ?? []) {
      reseed(name);
      try { fn(t, ctx); } catch (e) {
        // One scene that fails leaves the rest of the film.
        const line = /:(\d+):\d+\)?\s*$/m.exec(String(e?.stack ?? ''))?.[1];
        say('script', { scene: name === '*' ? null : name, at: round(now), message: `film.at('${name}') stops at ${round(t)} s: ${e?.message ?? e}${line ? ` (line ${line})` : ''}.`, fix: 'Repair the function. It runs for each frame, at any t from 0 to the end of the scene and through the next transition.', line: line ? Number(line) : null });
      }
    }
  };
  const timings = new WeakMap();
  /**
   * Hold one animation at `ms` of its own time. It always stands at its end, and its number of rounds
   * is what has passed: 0.4 rounds end at the picture of 40 %. So no animation is ever under way.
   */
  function freeze(a, ms) {
    if (a.playState !== 'paused') a.pause();
    const effect = a.effect;
    if (!effect) return false;
    if (!timings.has(a)) timings.set(a, effect.getTiming());
    const o = timings.get(a), length = Number(o.duration) || 0, start = o.delay ?? 0;
    const passed = length ? (ms - start) / length : ms >= start ? o.iterations : -1;
    const before = passed < 0, after = passed >= o.iterations;
    let rounds = clamp(passed, 0, o.iterations);
    // The end of a round that is not the last is the start of the next.
    if (!before && !after && rounds > 0 && Number.isInteger(rounds)) rounds += 1e-7;
    const shows = before ? ['backwards', 'both'].includes(o.fill) : after ? ['forwards', 'both'].includes(o.fill) : true;
    effect.updateTiming({ delay: 0, endDelay: 0, duration: length || 1, iterations: rounds, fill: shows ? 'both' : 'none' });
    a.currentTime = (length || 1) * rounds + 1;
    if (a.filmLine) a.filmLine.done = effect.getComputedTiming().progress ?? 0;
    return shows;
  }
  // A browser gives each animated thing a layer of its own, drawn once at some place and size and
  // then moved, so its edges depend on the frame before by a shade. In an export the value of the
  // animation is written into the style of the element, and the animation itself is taken off.
  let inked = [];
  const unwrite = () => { for (const [el, prop, value] of inked.reverse()) el.style.setProperty(prop, value); inked = []; };
  function writeOut(list) {
    const done = list.filter((a) => {
      const el = a.effect.target;
      if (!el || a.effect.pseudoElement) return false;
      const names = new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((n) => !['offset', 'computedOffset', 'easing', 'composite'].includes(n)));
      for (const n of names) { const prop = n.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`); inked.push([el, prop, el.style.getPropertyValue(prop)]); }
      try { a.commitStyles(); return true; } catch { return false; /* an element that is not drawn has no style to write */ }
    });
    for (const a of done) a.effect.updateTiming({ fill: 'none' });
  }
  /** Hold every animation of a part of the film at the local time `t`: those that the page made, then the film's own. */
  function hold(found, own, seen, t) {
    for (const a of found) if (!own.includes(a)) seen.add(a);
    const on = [];
    for (const a of seen) { if (a.playState === 'idle') seen.delete(a); else if (freeze(a, t * 1000)) on.push(a); }
    for (const a of own) if (freeze(a, t * 1000)) on.push(a);
    if (exporting && built) writeOut(on);
  }
  const sharedAnims = new Set();
  function drawScene(s, t) {
    hookOf(s.id, t, { p: clamp(t / s.dur), dur: s.dur, el: s.el, scene: film.scenes.find((x) => x.id === s.id), film });
    hold(s.el.getAnimations({ subtree: true }), s.own, s.anims, t);
    for (const c of s.counts) {
      // The number changes 12 times a second. At each frame, large digits flicker, and nobody reads them.
      const p = clamp(Math.floor((t - c.start) * 12 + 1e-6) / 12 / c.dur);
      const text = t >= c.start + c.dur - 1e-6 || motion === 'off' ? c.final : c.write(c.from + (c.to - c.from) * easeOut(p));
      if (c.el.textContent !== text) c.el.textContent = text;
    }
    for (const { el, line } of s.follows) {
      const p = clamp(line.filmDraw.done), len = line.getTotalLength(), at = line.getPointAtLength(len * p);
      // The element is drawn round 0 0 and moves to the end of the line.
      el.style.translate = `${round(at.x)}px ${round(at.y)}px`;
      el.style.visibility = p > 0 ? '' : 'hidden';
    }
  }

  function render(t) {
    now = clamp(Math.round((Number(t) || 0) * 1e6) / 1e6, 0, film.duration);
    paintAll();
    unwrite();
    film.time = now;
    atPoster = false;
    if (!live.length) return now;
    let i = live.length - 1;
    while (i > 0 && live[i].start > now + 1e-9) i -= 1;
    const s = live[i], local = now - s.start;
    const p = s.enter ? local / s.enter.dur : 1;
    const old = p < 1 ? s.before : null;
    for (const x of all) if (x.on && x !== s && x !== old) hide(x);
    if (p < 1) { const [a, b] = transition(s, p); if (old) show(old, a); show(s, b); } else show(s);
    hookOf('*', now, { p: now / film.duration, dur: film.duration, el: root, scene: film.scenes[i], film });
    // The old scene goes on while it leaves, so that nothing in it freezes.
    if (old) drawScene(old, now - old.start);
    drawScene(s, local);
    if (shared.length) hold(shared.flatMap((el) => el.getAnimations({ subtree: true })), [], sharedAnims, now);
    if (bar) { const c = film.captions.find((x) => now >= x.at && now < x.end); bar.hidden = !c; if (c && bar.firstChild.textContent !== c.text) bar.firstChild.textContent = c.text; }
    return now;
  }
  // A browser paints only the part that changed and keeps the rest of the old picture. The edge of
  // that part then depends on the frame before, by a shade that nobody sees but that a comparison
  // does. So in an export a picture of nothing changes on each scene, and all of it is painted again.
  let odd = false;
  function paintAll() {
    if (!exporting) return;
    odd = !odd;
    root.style.setProperty('--film-paint', `linear-gradient(${odd ? 90 : 0}deg,transparent,transparent)`);
  }
  function paintRules() {
    if (!exporting) return;
    const rules = document.createElement('style');
    const image = (el) => { const i = getComputedStyle(el).backgroundImage; return i === 'none' ? '' : `${i},`; };
    // The picture of nothing comes last, so the sizes and places of the author's own pictures keep their order.
    rules.textContent = `[data-film]{background-image:${image(root)}var(--film-paint)}${all.map((s) => `[data-film]>[data-scene="${CSS.escape(s.id)}"]{background-image:${image(s.el)}var(--film-paint)}`).join('')}`;
    document.head.append(rules);
  }
  const tell = () => { for (const fn of ticks) { try { fn(film.time, { playing: film.playing, duration: film.duration }); } catch { /* a listener that fails does not stop the film */ } } };

  /* ---------- play ---------- */

  let audio = null;
  function speakers() {
    if (!film.sounds.length) return null;
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audio) { try { audio = { ctx: new Ctx() }; } catch { return null; } audio.master = audio.ctx.createGain(); audio.master.connect(audio.ctx.destination); }
    audio.master.gain.value = mute ? 0 : 1;
    return audio;
  }
  function silence() { if (audio?.bus) { audio.bus.disconnect(); audio.bus = null; } }
  function startSound(me) {
    const a = speakers();
    if (!a) return;
    const go = () => {
      if (clock !== me || a.ctx.state !== 'running') return;
      silence();
      a.bus = a.ctx.createGain(); a.bus.connect(a.master);
      const from = (real.now() - me.zero) / 1000;
      // A sound lands one frame after its picture: together, it is heard as early.
      schedule(a.ctx, a.bus, film.sounds, from, a.ctx.currentTime + 1 / film.fps);
      me.audio = { at: a.ctx.currentTime, from };
    };
    // A browser gives sound only after a press in the page. With none, the film plays and is silent.
    if (a.ctx.state === 'running') go(); else a.ctx.resume().then(go, () => {});
  }
  function start(from) {
    const me = { zero: real.now() - from * 1000, audio: null, last: from };
    clock = me;
    silence();
    startSound(me);
    const tick = () => {
      if (clock !== me) return;
      let t = (real.now() - me.zero) / 1000;
      if (me.audio) {
        // The sound card has its own clock: the picture goes with it.
        const heard = me.audio.from + audio.ctx.currentTime - me.audio.at;
        if (Math.abs(heard - t) > .05) { me.zero = real.now() - heard * 1000; t = heard; }
      }
      // The picture waits for the sound; it never goes back.
      t = me.last = Math.max(me.last, t);
      render(t);
      if (t >= film.duration) { clock = null; tell(); return; }
      tell();
      real.raf(tick);
    };
    real.raf(tick);
  }

  /* ---------- the page ---------- */

  // The page sheet of a style stands in the layers wf and wf-kit. It lays a <section> on the columns
  // of a page, which is wrong in a film, so this layer comes after them. Any rule of the page itself
  // has no layer and is stronger than all three.
  // --film-u is one hundredth of the short side of the frame, so the type fits each frame size.
  const SHEET = `@layer wf,wf-kit,film;@layer film{
:root{--ground:#080706;--surface:#12100f;--ink:#efeae6;--quiet:#8f847c;--line:#24211f;--accent:#ffb161;--on-accent:#15110d;--series-1:#d48101;--series-2:#16a1e9;--series-3:#58ac6d}
html,body{height:100%}body{display:block;margin:0;padding:0;background:var(--ground)}
[data-film]{display:block;font:400 calc(var(--film-u)*4.6*var(--text-scale,1))/1.35 var(--font-body,system-ui,sans-serif);color:var(--ink);background:var(--ground)}
[data-scene]{box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:calc(var(--film-u)*3.4*var(--space-scale,1));padding:var(--film-top) var(--film-side);background:var(--ground)}
[data-scene]>*{position:relative;max-width:100%}
[data-scene]>:is(figure,table,.cols,.stats,.wide){align-self:stretch}
[data-scene]>:is(svg,canvas){position:absolute;inset:0;width:100%;height:100%;max-width:none}
[data-film] :is(h1,h2,h3,p,ul,ol,figure){margin:0}
[data-film] :is(h1,h2,h3){font-family:var(--font-head,inherit);font-weight:var(--head-weight,800);line-height:1.06;letter-spacing:-.015em;text-transform:var(--head-case,none);text-wrap:balance}
[data-film] h1{font-size:calc(var(--film-u)*11*var(--head-scale,1))}
[data-film] h2{font-size:calc(var(--film-u)*8*var(--head-scale,1))}
[data-film] h3{font-size:calc(var(--film-u)*5.4*var(--head-scale,1))}
[data-film] :is(p,li){font-size:inherit;line-height:1.35}
[data-scene]>:is(p,ul,ol){max-width:30em}
[data-film] :is(small,figcaption){font-size:calc(var(--film-u)*3)}
[data-scene]>b{font-family:var(--font-head,inherit);font-weight:var(--head-weight,800);font-size:calc(var(--film-u)*24);line-height:1;letter-spacing:-.03em;color:var(--accent)}
}
html,body{overflow:hidden!important}
[data-film]{position:absolute!important;box-sizing:border-box!important;margin:0!important;padding:0!important;border:0!important;max-width:none!important;max-height:none!important;overflow:hidden!important;transform-origin:0 0!important;contain:strict}
[data-film]>[data-scene]{position:absolute!important;inset:0!important;margin:0!important;max-width:none!important;overflow:hidden}
[data-film],[data-film] *,[data-film] *::before,[data-film] *::after{transition:none!important;animation-play-state:paused!important;caret-color:transparent}
[data-film-captions]{position:absolute;left:8%;right:8%;bottom:5%;text-align:center;z-index:2147483000;pointer-events:none}
[data-film-captions][hidden]{display:none}
[data-film-captions] span{display:inline-block;padding:.32em .7em;border-radius:.3em;background:color-mix(in srgb,var(--ground) 88%,transparent);color:var(--ink);font-family:var(--font-body,system-ui,sans-serif);font-weight:500;line-height:1.3;text-wrap:balance}`;

  let size = 1;
  function fit() {
    const k = exporting ? size : Math.min(innerWidth / film.width, innerHeight / film.height) || 1;
    Object.assign(root.style, { width: `${film.width}px`, height: `${film.height}px`, left: `${exporting ? 0 : (innerWidth - film.width * k) / 2}px`, top: `${exporting ? 0 : (innerHeight - film.height * k) / 2}px`, transform: k === 1 ? 'none' : `scale(${k})` });
  }

  const film = {
    ready: null, duration: 0, fps: 30, width: 1920, height: 1080, scenes: [], cues: [], captions: [], knobs: [], cuts: [], cut: 'full', sounds: [], time: 0, poster: 0,
    problems, real, reduced, wordsOf,
    get playing() { return clock !== null; },
    get muted() { return mute; },
    /** Draw the picture at `t` seconds. It is the whole of the drawing: when it returns, the picture is right. */
    seek(t) { if (!built) return 0; const at = render(t); if (clock) start(at); tell(); return at; },
    play() { if (!built || clock || !live.length) return; const from = atPoster || film.time >= film.duration - 1e-3 ? 0 : film.time; render(from); start(from); tell(); },
    pause() { if (!clock) return; clock = null; silence(); tell(); },
    /** Set a knob. Returns the value as the knob allows it, or undefined when there is no such knob or the value does not fit. */
    setKnob(id, value) {
      const knob = film.knobs.find((k) => k.id === id);
      const v = knob ? knobValue(knob, value) : undefined;
      if (v === undefined) return undefined;
      knob.value = v; applyKnob(knob);
      if (built) redraw();
      return v;
    },
    knob: (id) => { if (!values.has(id)) say('knob', { message: `film.knob('${id}') finds no knob.`, fix: `Add it to data-knobs, or use one of: ${[...values.keys()].join(', ') || 'none yet'}.`, source: `knob('${id}')` }); return values.get(id); },
    /** Show a cut. The film goes to the same moment of the same scene, or to the start when the cut leaves that scene out. */
    setCut(id) {
      if (!film.cuts.some((c) => c.id === id)) return undefined;
      const s = live.findLast((x) => film.time >= x.start - 1e-9), local = s ? film.time - s.start : 0;
      const was = clock !== null; if (was) { clock = null; silence(); }
      const poster = atPoster;
      build(id);
      const same = live.includes(s) ? s.start + Math.min(local, s.dur - .001) : 0;
      if (poster) { render(film.poster); atPoster = true; } else render(same);
      if (was) start(film.time);
      tell();
      return film.cut;
    },
    onTick(fn) { ticks.add(fn); return () => ticks.delete(fn); },
    /** Draw a scene by hand: `fn(t, { p, dur, el, scene, film })`, t in seconds of the scene. '*' runs in every scene, with the time of the film. */
    at(id, fn) { if (!hooks.has(id)) hooks.set(id, []); hooks.get(id).push(fn); if (built) { checkHooks(); redraw(); } },
    /** A generator of random numbers that is the same at every t: for a scatter that must not jump. Make it inside film.at. */
    rng: (name) => mulberry(hash(name)),
    setMuted(on) { mute = !!on; if (audio) audio.master.gain.value = mute ? 0 : 1; return mute; },
    setCaptions(on) {
      if (on && !bar) { bar = document.createElement('div'); bar.dataset.filmCaptions = ''; bar.append(document.createElement('span')); bar.style.fontSize = `${Math.round(Math.min(film.width, film.height) * .038)}px`; root.append(bar); }
      if (!on && bar) { bar.remove(); bar = null; }
      film.captionsOn = !!on;
      if (built) redraw();
    },
    captionsOn: false,
    /** For an export: draw at `k` times the size of the film. The layout stays the same, so every size shows the same picture. */
    setSize(k) { size = k; fit(); },
  };
  function redraw() { const poster = atPoster; render(film.time); atPoster = poster; tell(); }
  function checkHooks() {
    for (const id of hooks.keys()) if (id !== '*' && !all.some((s) => s.id === id)) say('script', { message: `film.at('${id}') names no scene.`, fix: `Use one of ${all.map((s) => s.id).join(', ')}, or '*' for the whole film.`, source: `film.at('${id}'` });
  }
  window.film = film;

  const waitFor = (promise, ms) => Promise.race([promise, new Promise((ok) => real.setTimeout(() => ok('late'), ms))]);
  async function begin() {
    root = document.querySelector('[data-film]');
    if (!root) { say('format', { message: 'The page has no film.', fix: 'Put the scenes in <main data-film="1920x1080" data-fps="30">.' }); return false; }
    const frame = /^(\d{2,4})x(\d{2,4})$/.exec(root.dataset.film || '1920x1080');
    if (frame) { film.width = Number(frame[1]); film.height = Number(frame[2]); } else say('format', { message: `${written(root, 'film')} is not a size.`, fix: 'Write data-film="1920x1080": the width, "x", the height.', source: written(root, 'film') });
    const fps = Number(root.dataset.fps ?? 30);
    if (fps >= 10 && fps <= 60) film.fps = fps; else say('format', { message: `${written(root, 'fps')} is not from 10 to 60.`, fix: 'Write data-fps="30".', source: written(root, 'fps') });
    const html = document.documentElement;
    motion = ['off', 'calm', 'full'].includes(html.dataset.motion) ? html.dataset.motion : 'full';
    if (PACES[html.dataset.pace]) { paceName = html.dataset.pace; pace = PACES[paceName]; }
    film.motion = motion; film.pace = { name: paceName, ...pace };
    const sheet = document.createElement('style');
    sheet.textContent = SHEET;
    document.head.prepend(sheet);
    // The room at the edges that every player leaves free: 7 % of each side.
    for (const [name, px] of [['u', Math.min(film.width, film.height) / 100], ['top', film.height * .07], ['side', film.width * .07]]) root.style.setProperty(`--film-${name}`, `${round(px, 2)}px`);
    fit();
    addEventListener('resize', fit);
    readScenes();
    readKnobs();
    readCuts();
    checkHooks();
    for (const el of root.querySelectorAll('video,audio,iframe,animate,animateTransform,animateMotion')) say('format', { message: `The film holds a <${el.tagName.toLowerCase()}>: it has its own clock, so the picture would not depend on the time alone.`, fix: 'Draw it with data-in, a CSS @keyframes, or film.at().', source: `<${el.tagName}` });
    const pictures = [...root.querySelectorAll('img')].map((i) => { i.loading = 'eager'; return i.decode().catch(() => { say('image', { message: `The image ${i.getAttribute('src')?.slice(0, 80)} did not load.`, fix: 'Point src at a file of the artifact, or draw it as SVG.', source: i.getAttribute('src')?.slice(0, 80) }); }); });
    if (await waitFor(Promise.all([document.fonts?.ready, ...pictures]), 8000) === 'late') say('image', { message: 'A font or an image did not load in 8 s.', fix: 'Keep the files of the film in the artifact, and make them smaller.' });
    for (const s of all) seeThrough(s);
    paintRules();
    build(film.cuts.some((c) => c.id === params.get('cut')) ? params.get('cut') : 'full');
    if (root.dataset.captions === 'on') film.setCaptions(true);
    built = true;
    render(reduced ? film.poster : 0);
    atPoster = reduced;
    return true;
  }
  film.ready = new Promise((ok, no) => {
    const go = () => begin().then(ok, no);
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', go, { once: true }); else go();
  });
})();
