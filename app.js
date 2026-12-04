/* LiveTalk — free real-time voice interpreter & live captions.
   Speech-to-text: Chrome Web Speech API · Translation: free Google endpoint · Voice: device / Google voice. */
'use strict';

const $ = (id) => document.getElementById(id);

const LANGS = [
  ['ta-IN', 'ta', 'தமிழ் · Tamil'],
  ['en-IN', 'en', 'English (India)'],
  ['en-US', 'en', 'English (US)'],
  ['en-GB', 'en', 'English (UK)'],
  ['hi-IN', 'hi', 'हिन्दी · Hindi'],
  ['te-IN', 'te', 'తెలుగు · Telugu'],
  ['ml-IN', 'ml', 'മലയാളം · Malayalam'],
  ['kn-IN', 'kn', 'ಕನ್ನಡ · Kannada'],
  ['mr-IN', 'mr', 'मराठी · Marathi'],
  ['bn-IN', 'bn', 'বাংলা · Bengali'],
  ['gu-IN', 'gu', 'ગુજરાતી · Gujarati'],
  ['ur-PK', 'ur', 'اردو · Urdu'],
  ['si-LK', 'si', 'සිංහල · Sinhala'],
  ['ar-SA', 'ar', 'العربية · Arabic'],
  ['fr-FR', 'fr', 'Français · French'],
  ['de-DE', 'de', 'Deutsch · German'],
  ['es-ES', 'es', 'Español · Spanish'],
  ['pt-BR', 'pt', 'Português · Portuguese'],
  ['it-IT', 'it', 'Italiano · Italian'],
  ['ru-RU', 'ru', 'Русский · Russian'],
  ['ja-JP', 'ja', '日本語 · Japanese'],
  ['ko-KR', 'ko', '한국어 · Korean'],
  ['zh-CN', 'zh-CN', '中文 · Chinese'],
  ['ms-MY', 'ms', 'Bahasa Melayu · Malay'],
  ['id-ID', 'id', 'Bahasa Indonesia'],
  ['th-TH', 'th', 'ไทย · Thai'],
  ['vi-VN', 'vi', 'Tiếng Việt · Vietnamese']
];
const trCode = (speechCode) => (LANGS.find((l) => l[0] === speechCode) || [, speechCode.split('-')[0]])[1];

const DEFAULT_KEEP =
  'PyTorch, TensorFlow, Python, JavaScript, Java, C++, React, Node.js, HTML, CSS, SQL, API, GPU, CPU, CUDA, AI, ML, LLM, ChatGPT, Claude, Gemini, model, dataset, training, train, epoch, tensor, neural network, function, class, loop, array, code, debug, bug, deploy, server, database, cloud, Docker, Git, GitHub, Linux, Windows, laptop, mobile, app, website, browser, Wi-Fi, Bluetooth, USB, YouTube, Google, WhatsApp, Instagram, OK, okay';

/* ---------------- settings ---------------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('lt.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('lt.' + k, JSON.stringify(v)); }
};
const S = {
  langA: store.get('langA', 'ta-IN'),
  langB: store.get('langB', 'en-IN'),
  capFrom: store.get('capFrom', 'en-IN'),
  capTo: store.get('capTo', 'ta-IN'),
  speak: store.get('speak', true),
  rate: store.get('rate', 1),
  engine: store.get('engine', 'auto'),
  gender: store.get('gender', 'any'),
  keep: store.get('keep', DEFAULT_KEEP),
  flipped: store.get('flipped', false)
};
const save = (k, v) => { S[k] = v; store.set(k, v); };

/* ---------------- notice ---------------- */
function notice(msg, ms = 6000) {
  const n = $('notice');
  n.textContent = msg;
  n.hidden = !msg;
  clearTimeout(notice.t);
  if (msg && ms) notice.t = setTimeout(() => (n.hidden = true), ms);
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SR) notice('Speech recognition is not supported in this browser. Please open LiveTalk in Google Chrome or Microsoft Edge.', 0);
if (location.protocol === 'file:') notice('Tip: run start.bat (or any local web server) so the mic permission is remembered.', 9000);

/* ---------------- translation (free) ---------------- */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function mask(text) {
  const saved = [];
  const put = (m) => { saved.push(m); return ` [${saved.length - 1}] `; };
  const terms = S.keep.split(/[,\n]/).map((t) => t.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  let out = text;
  if (terms.length) out = out.replace(new RegExp('(?<![\\w])(?:' + terms.map(esc).join('|') + ')(?![\\w])', 'gi'), put);
  out = out.replace(/(?<![\w\[])(?:[A-Za-z]+[A-Z][A-Za-z0-9]*|[A-Z]{2,}[a-z]?|\w+_\w+|[\w-]+\.(?:py|js|ts|json|csv|txt|html|com|org|io|ai))(?![\w\]])/g, put);
  out = out.replace(/\b(?:the|a|an)\s+(?=\[\s*\d+\s*\])/gi, ''); // stray articles get transliterated (e.g. "தி")
  return { out, saved };
}
const unmask = (t, saved) =>
  String(t || '').replace(/\[\s*(\d+)\s*\]/g, (m, i) => (saved[+i] !== undefined ? saved[+i] : m)).replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();

const ENDPOINTS = [
  (sl, tl, q) => `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${q}`,
  (sl, tl, q) => `https://translate.googleapis.com/translate_a/single?client=dict-chrome-ex&sl=${sl}&tl=${tl}&dt=t&q=${q}`,
  (sl, tl, q) => `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${sl}&tl=${tl}&q=${q}`
];
let epIndex = 0;
const trCache = new Map();

async function translate(text, from, to) {
  text = text.trim();
  if (!text) return '';
  const sl = trCode(from), tl = trCode(to);
  if (sl === tl) return text;
  const key = sl + '|' + tl + '|' + text;
  if (trCache.has(key)) return trCache.get(key);
  const useMask = sl === 'en' || /[A-Za-z]{3}/.test(text);
  const { out, saved } = useMask ? mask(text) : { out: text, saved: [] };
  let lastErr;
  for (let tries = 0; tries < ENDPOINTS.length; tries++) {
    const ep = ENDPOINTS[(epIndex + tries) % ENDPOINTS.length];
    try {
      const r = await fetch(ep(sl, tl, encodeURIComponent(out)));
      if (r.status === 429 || r.status >= 500) throw new Error('busy ' + r.status);
      const j = await r.json();
      let t;
      if (Array.isArray(j[0]) && Array.isArray(j[0][0])) t = j[0].filter((x) => x && x[0]).map((x) => x[0]).join('');
      else if (Array.isArray(j[0])) t = j[0][0];
      else t = j[0];
      epIndex = (epIndex + tries) % ENDPOINTS.length; // stick with the endpoint that works
      const res = unmask(t, saved);
      trCache.set(key, res);
      if (trCache.size > 500) trCache.delete(trCache.keys().next().value);
      return res;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Translation failed');
}

/* ---------------- speech output ---------------- */
let voices = [];
const loadVoices = () => (voices = speechSynthesis.getVoices());
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

// Known voice names → gender (Microsoft Edge natural voices + common Windows/Google voices)
const FEMALE = /pallavi|saranya|kani|venba|neerja|swara|shruti|sobhana|gagan|aarti|heera|kalpana|aria|jenny|zira|ava|emma|sonia|libby|natasha|clara|denise|elvira|nanami|sunhi|xiaoxiao|female/i;
const MALE = /valluvar|kumar|surya|anbu|prabhat|madhur|mohan|midhun|hemant|ravi|guy|david|mark|andrew|brian|ryan|william|henri|conrad|alvaro|keita|injoon|yunxi|male/i;
const isNatural = (v) => /natural|neural|online/i.test(v.name);

function pickVoice(lang, onlyNatural = false) {
  const base = lang.split('-')[0].toLowerCase();
  let list = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(base));
  if (onlyNatural) list = list.filter(isNatural);
  if (!list.length) return null;
  const g = S.gender;
  const score = (v) =>
    (v.lang.toLowerCase().replace('_', '-') === lang.toLowerCase() ? 4 : 0) +
    (isNatural(v) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1) +
    (g === 'F' && FEMALE.test(v.name) ? 6 : 0) + (g === 'M' && MALE.test(v.name) ? 6 : 0);
  return list.sort((a, b) => score(b) - score(a))[0];
}

// free Google voice: 2 hosts, rest 60 s after a 429/blocked response
const gVoice = { restUntil: 0, host: 0 };
const G_HOSTS = [
  (tl, q) => `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${q}`,
  (tl, q) => `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${q}`
];

function chunk(text, max = 180) {
  const out = [];
  let cur = '';
  for (const w of text.split(/(?<=[.!?।,;:])\s+|\s+/)) {
    if ((cur + ' ' + w).trim().length > max) { if (cur) out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  return out;
}

let audioEl = null;
let speakToken = 0;
function stopSpeaking() {
  speakToken++;
  try { speechSynthesis.cancel(); } catch {}
  if (audioEl) { audioEl.pause(); audioEl = null; }
}

function speakDevice(text, voice, resolve) {
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; u.lang = voice.lang; u.rate = S.rate;
  u.onend = u.onerror = () => resolve();
  speechSynthesis.speak(u);
}

/* Order: natural device voice (Edge) → free Google voice → any device voice. Never fails silently. */
function speak(text, lang) {
  stopSpeaking();
  const my = speakToken;
  return new Promise((resolve) => {
    if (!text) return resolve();
    const natural = S.engine === 'google' ? null : pickVoice(lang, true);
    const anyVoice = pickVoice(lang);
    if (S.engine === 'device' || (natural && S.engine === 'auto')) {
      const v = S.engine === 'device' ? anyVoice : natural;
      if (v) return speakDevice(text, v, resolve);
      if (S.engine === 'device') { notice('No device voice for this language. Try Microsoft Edge, or the Google voice.'); return resolve(); }
    }
    const fallback = () => {
      if (my !== speakToken) return resolve();
      if (anyVoice) speakDevice(text, anyVoice, resolve);
      else { notice('Google voice is busy right now and no device voice exists for this language. Try again in a minute, or use Microsoft Edge.'); resolve(); }
    };
    if (Date.now() < gVoice.restUntil) return fallback();
    const parts = chunk(text);
    const tl = trCode(lang);
    const next = (i, hostTry = 0) => {
      if (my !== speakToken || i >= parts.length) return resolve();
      const h = (gVoice.host + hostTry) % G_HOSTS.length;
      const a = (audioEl = new Audio(G_HOSTS[h](tl, encodeURIComponent(parts[i]))));
      a.preservesPitch = true;
      a.playbackRate = S.rate;
      let failed = false;
      const fail = () => {
        if (failed || my !== speakToken) return;
        failed = true;
        if (hostTry + 1 < G_HOSTS.length) return next(i, hostTry + 1);
        gVoice.restUntil = Date.now() + 60000; // both hosts refused (usually 429) → rest, use device voice
        fallback();
      };
      a.onended = () => next(i + 1);
      a.onerror = fail;
      a.onplaying = () => (gVoice.host = h);
      a.play().catch(fail);
    };
    next(0);
  });
}

/* ---------------- speech input ---------------- */
/* One recognizer at a time. opts: { lang, continuous, onInterim, onFinal, onStop } */
let rec = null;
let recOpts = null;
let keepAlive = false;

function startListening(opts) {
  if (!SR) return;
  stopListening();
  recOpts = opts;
  keepAlive = !!opts.continuous;
  const r = (rec = new SR());
  r.lang = opts.lang;
  r.interimResults = true;
  r.continuous = !!opts.continuous;
  r.maxAlternatives = 1;
  r.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) opts.onFinal && opts.onFinal(res[0].transcript.trim());
      else interim += res[0].transcript;
    }
    opts.onInterim && opts.onInterim(interim.trim());
  };
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      keepAlive = false;
      notice('Microphone permission denied. Allow the mic in the address bar and try again.', 0);
    } else if (e.error === 'network') notice('Speech recognition needs an internet connection.');
    else if (e.error !== 'no-speech' && e.error !== 'aborted') notice('Mic error: ' + e.error);
  };
  r.onend = () => {
    if (rec !== r) return;
    if (keepAlive) { setTimeout(() => { if (rec === r && keepAlive) try { r.start(); } catch {} }, 150); return; }
    rec = null;
    const o = recOpts;
    recOpts = null;
    o && o.onStop && o.onStop();
  };
  try { r.start(); } catch (e) { notice('Could not start the mic: ' + e.message); }
}

function stopListening() {
  keepAlive = false;
  if (rec) {
    const r = rec, o = recOpts;
    rec = null; recOpts = null;
    try { r.abort(); } catch {}
    o && o.onStop && o.onStop();
  }
}

/* ---------------- language selects ---------------- */
function fillLang(sel, value, onChange) {
  for (const [code, , name] of LANGS) {
    const o = document.createElement('option');
    o.value = code; o.textContent = name;
    sel.appendChild(o);
  }
  sel.value = value;
  sel.addEventListener('change', () => onChange(sel.value));
}

/* ================= Conversation ================= */
const convo = store.get('convo', []);

function bubble(side, item) {
  // Each side sees: what they said (original) and what the other person said (translated to their language)
  const chat = $(side === 'A' ? 'chatA' : 'chatB');
  const mine = item.who === side;
  const d = document.createElement('div');
  d.className = 'msg' + (mine ? ' mine' : '');
  const t = document.createElement('div');
  t.className = 't';
  t.textContent = mine ? item.orig : item.tr;
  const o = document.createElement('div');
  o.className = 'o';
  o.textContent = mine ? item.tr : item.orig;
  if (!mine) {
    const p = document.createElement('button');
    p.className = 'play'; p.textContent = '🔊'; p.title = 'Play again';
    p.onclick = () => speak(item.tr, item.toLang);
    d.appendChild(p);
  }
  d.append(t, o);
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
}
function renderHistory() {
  $('chatA').textContent = '';
  $('chatB').textContent = '';
  for (const h of convo.slice(-60)) { bubble('A', h); bubble('B', h); }
}

let talking = null; // 'A' | 'B'
function setMicUI() {
  $('micA').classList.toggle('on', talking === 'A');
  $('micB').classList.toggle('on', talking === 'B');
  $('micALabel').textContent = talking === 'A' ? 'Listening… tap to stop' : 'Speak';
  $('micBLabel').textContent = talking === 'B' ? 'Listening… tap to stop' : 'Speak';
}

function talk(side) {
  if (talking === side) { stopListening(); return; }
  stopSpeaking();
  const from = side === 'A' ? S.langA : S.langB;
  const to = side === 'A' ? S.langB : S.langA;
  const live = $(side === 'A' ? 'liveA' : 'liveB');
  const otherLive = $(side === 'A' ? 'liveB' : 'liveA');
  let finals = [];
  let previewTimer = 0;
  talking = side;
  setMicUI();
  startListening({
    lang: from,
    continuous: false,
    onInterim: (txt) => {
      const all = (finals.join(' ') + ' ' + txt).trim();
      live.textContent = all;
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => translate(all, from, to).then((t) => { if (talking === side) otherLive.textContent = t; }).catch(() => {}), 350);
    },
    onFinal: (txt) => finals.push(txt),
    onStop: async () => {
      clearTimeout(previewTimer);
      talking = null;
      setMicUI();
      const orig = finals.join(' ').trim() || live.textContent.trim();
      live.textContent = '';
      otherLive.textContent = '';
      if (!orig) return;
      let tr;
      try { tr = await translate(orig, from, to); } catch (e) { notice('Translation failed: ' + e.message); return; }
      const item = { who: side, orig, tr, fromLang: from, toLang: to, at: Date.now() };
      convo.push(item);
      while (convo.length > 200) convo.shift();
      store.set('convo', convo);
      bubble('A', item);
      bubble('B', item);
      if (S.speak) speak(tr, to);
    }
  });
}

/* ================= Live captions ================= */
const lines = store.get('captions', []);
let capOn = false;
let capStartedAt = 0;
let capInterimTimer = 0;
let lastInterimTr = '';

const fmtClock = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function addLine(l) {
  const d = document.createElement('div');
  d.className = 'line';
  const tm = document.createElement('time');
  tm.textContent = fmtClock(l.start);
  const body = document.createElement('div');
  const t = document.createElement('div'); t.className = 't'; t.textContent = l.tr;
  body.appendChild(t);
  if ($('capOrig').checked && l.tr !== l.orig) {
    const o = document.createElement('div'); o.className = 'o'; o.textContent = l.orig;
    body.appendChild(o);
  }
  d.append(tm, body);
  const box = $('transcript');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  box.appendChild(d);
  if (atBottom) box.scrollTop = box.scrollHeight;
}
function renderLines() {
  $('transcript').textContent = '';
  lines.forEach(addLine);
}

function capToggle() {
  if (capOn) {
    capOn = false;
    stopListening();
    return;
  }
  stopSpeaking();
  capOn = true;
  capStartedAt = Date.now() - (lines.length ? lines[lines.length - 1].end + 2000 : 0);
  let segStart = null;
  $('capStart').classList.add('on');
  $('capStart').textContent = '■ Stop';
  startListening({
    lang: S.capFrom,
    continuous: true,
    onInterim: (txt) => {
      if (!txt) return;
      if (segStart === null) segStart = Date.now() - capStartedAt;
      $('capNowOrig').textContent = $('capOrig').checked ? txt : '';
      clearTimeout(capInterimTimer);
      capInterimTimer = setTimeout(async () => {
        try {
          const t = await translate(txt, S.capFrom, S.capTo);
          if (capOn && t !== lastInterimTr) { lastInterimTr = t; $('capNowTr').textContent = t; }
        } catch {}
      }, 250);
    },
    onFinal: async (txt) => {
      if (!txt) return;
      const start = segStart ?? Date.now() - capStartedAt;
      const end = Date.now() - capStartedAt;
      segStart = null;
      clearTimeout(capInterimTimer);
      let tr = txt;
      try { tr = await translate(txt, S.capFrom, S.capTo); } catch (e) { notice('Translation failed: ' + e.message); }
      const l = { start, end, orig: txt, tr };
      lines.push(l);
      store.set('captions', lines.slice(-2000));
      addLine(l);
      $('capNowOrig').textContent = $('capOrig').checked ? txt : '';
      $('capNowTr').textContent = tr;
      if ($('capSpeak').checked) speak(tr, S.capTo);
    },
    onStop: () => {
      capOn = false;
      $('capStart').classList.remove('on');
      $('capStart').textContent = '● Start';
    }
  });
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const srtTime = (ms) => fmtClock(ms) + ',' + String(Math.floor(ms % 1000)).padStart(3, '0');
const asText = () => lines.map((l) => `[${fmtClock(l.start)}] ${l.tr}${l.tr !== l.orig ? `\n           ${l.orig}` : ''}`).join('\n');

/* ================= wiring ================= */
document.querySelectorAll('.tabs button').forEach((b) =>
  b.addEventListener('click', () => {
    stopListening();
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + b.dataset.tab));
  })
);

fillLang($('langA'), S.langA, (v) => save('langA', v));
fillLang($('langB'), S.langB, (v) => save('langB', v));
fillLang($('capFrom'), S.capFrom, (v) => { save('capFrom', v); if (capOn) { stopListening(); capToggle(); } });
fillLang($('capTo'), S.capTo, (v) => save('capTo', v));

$('micA').onclick = () => talk('A');
$('micB').onclick = () => talk('B');
$('swap').onclick = () => {
  const a = S.langA;
  save('langA', S.langB); save('langB', a);
  $('langA').value = S.langA; $('langB').value = S.langB;
};
$('sideB').classList.toggle('flipped', S.flipped);
$('flip').onclick = () => { save('flipped', !S.flipped); $('sideB').classList.toggle('flipped', S.flipped); };

$('capStart').onclick = capToggle;
$('capBig').onclick = () => $('stage').classList.toggle('big');
$('stage').addEventListener('dblclick', () => $('stage').classList.remove('big'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('stage').classList.remove('big'); });
$('capOrig').onchange = renderLines;
$('capCopy').onclick = () => navigator.clipboard.writeText(asText()).then(() => notice('Transcript copied', 2000));
$('capTxt').onclick = () => download(`livetalk-${stamp()}.txt`, asText());
$('capSrt').onclick = () =>
  download(
    `livetalk-${stamp()}.srt`,
    lines.map((l, i) => `${i + 1}\n${srtTime(l.start)} --> ${srtTime(Math.max(l.end, l.start + 1500))}\n${l.tr}\n`).join('\n')
  );
$('capClear').onclick = () => {
  if (!lines.length || confirm('Clear the transcript?')) {
    lines.length = 0;
    store.set('captions', []);
    renderLines();
    $('capNowOrig').textContent = '';
    $('capNowTr').textContent = '';
  }
};

$('setSpeak').checked = S.speak;
$('setSpeak').onchange = (e) => save('speak', e.target.checked);
$('setRate').value = S.rate;
$('rateOut').textContent = S.rate + '×';
$('setRate').oninput = (e) => { save('rate', +e.target.value); $('rateOut').textContent = S.rate + '×'; };
$('setEngine').value = S.engine;
$('setEngine').onchange = (e) => save('engine', e.target.value);
$('setGender').value = S.gender;
$('setGender').onchange = (e) => save('gender', e.target.value);
$('testVoice').onclick = () => speak(S.gender === 'M' ? 'வணக்கம்! நான் உங்க LiveTalk ஆண் குரல்.' : 'வணக்கம்! நான் உங்க LiveTalk குரல்.', 'ta-IN');
function showVoices() {
  const ta = voices.filter((v) => /^ta/i.test(v.lang));
  $('voiceList').textContent = ta.length
    ? 'Tamil voices on this device: ' + ta.map((v) => v.name.replace(/Microsoft |Online|\(Natural\)| - Tamil.*$/g, '').trim()).join(', ')
    : 'No Tamil device voice found — using Google voice. For 8 natural Tamil voices (male & female), open LiveTalk in Microsoft Edge.';
}
if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', showVoices);
setTimeout(showVoices, 500);
$('setKeep').value = S.keep;
$('setKeep').oninput = (e) => { save('keep', e.target.value); trCache.clear(); };
$('clearAll').onclick = () => { convo.length = 0; store.set('convo', []); renderHistory(); };

renderHistory();
renderLines();
