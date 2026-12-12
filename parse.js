// Lietuviškos frazės → užduotys. Veikia įrenginyje, be interneto.
const FOLD = { ą:'a', č:'c', ę:'e', ė:'e', į:'i', š:'s', ų:'u', ū:'u', ž:'z', '–':'-', '—':'-', '„':'"', '“':'"' };
export const fold = s => s.toLowerCase().replace(/[ąčęėįšųūž–—„“]/g, c => FOLD[c]);

const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
const hm = (h, m) => `${pad(h)}:${pad(m)}`;

const ORD = ['nulin','pirm','antr','treci','ketvirt','penkt','sest','septint','astunt','devint','desimt',
  'vienuolikt','dvylikt','trylikt','keturiolikt','penkiolikt','sesiolikt','septyniolikt','astuoniolikt','devyniolikt','dvidesimt'];
const ORDW = `(?:dvidesimt |trisdesimt )?(?:${ORD.slice(1).join('|')})(?:a|os|oji|aja|osios)|trisdesimt(?:a|os|oji|aja)`;
const ord = w => {
  if (/^trisdesimt\S*$/.test(w)) return 30;
  const p = /^(dvidesimt|trisdesimt) (.+)$/.exec(w);
  const base = p ? (p[1] === 'dvidesimt' ? 20 : 30) : 0, t = p ? p[2] : w;
  let best = -1;
  ORD.forEach((s, i) => { if (t.replace(/(a|os|oji|aja|osios)$/, '') === s) best = i; });
  return base + best;
};
const CARD = { viena:1, vieno:1, vienos:1, du:2, dvi:2, dvieju:2, tris:3, triju:3, keturis:4, keturias:4, keturiu:4, penkis:5, penkias:5, penkiu:5,
  sesis:6, sesias:6, sesiu:6, septynis:7, septynias:7, septyniu:7, astuonis:8, astuonias:8, astuoniu:8, devynis:9, devynias:9, devyniu:9,
  desimt:10, desimties:10, dvylika:12, dvylikos:12, penkiolika:15, penkiolikos:15, dvidesimt:20, dvidesimties:20, dvidesimt_penkiu:25,
  trisdesimt:30, trisdesimties:30, keturiasdesimt:40, keturiasdesimties:40, keturiasdesimt_penkiu:45, keturiasdesimt_penkias:45, penkiasdesimt:50, penkiasdesimties:50 };
const CARDW = Object.keys(CARD).sort((a, b) => b.length - a.length).map(k => k.replace('_', ' ')).join('|');
const num = w => /^\d+$/.test(w) ? +w : CARD[w.replace(' ', '_')];
const N = `(?:\\d{1,3}|${CARDW})`;

const MON = ['saus', 'vasar', 'kov', 'baland', 'geguz', 'birzel', 'liep', 'rugpjuc', 'rugsej', 'spal', 'lapkric', 'gruod'];
const MONW = '(?:saus(?:io|i)|vasar(?:io|i)|kov(?:o|a)|baland(?:zio|i)|geguz(?:es|e)|birzel(?:io|i)|liep(?:os|a)|rugpjuc(?:io)|rugpjut(?:i)|rugsej(?:o|i)|spal(?:io|i)|lapkric(?:io)|lapkrit(?:i)|gruod(?:zio|i))';
const mon = w => MON.findIndex(m => w.startsWith(m) || w.startsWith(m.replace(/c$/, 't')));
const DOW = ['sekmadien', 'pirmadien', 'antradien', 'treciadien', 'ketvirtadien', 'penktadien', 'sestadien'];
const DOWW = `(?:${DOW.join('|')})`;
const dow = w => DOW.findIndex(d => w.startsWith(d));
const EVENT = /(?<![a-z])(susitik|vizit|treniruot|rungtyn|varzyb|posed|pasitarim|koncert|paskait|seminar|konferencij|pamok|egzamin|gimtadien|spektakl|skryd|interviu|konsultacij|turnyr|sventi|svente)/;

// Teksto kopija, iš kurios „išpjaunamos“ suprastos vietos. Raidžių skaičius sutampa, todėl išsaugomos lietuviškos raidės.
class Cut {
  constructor(s) { this.o = s; this.f = fold(s); }
  take(src, fn) {
    const m = new RegExp(`(?<![a-z0-9])(?:${src})(?![a-z0-9])`).exec(this.f);
    if (!m) return false;
    if (fn && fn(m) === false) return false;
    const gap = ' '.repeat(m[0].length);
    this.o = this.o.slice(0, m.index) + gap + this.o.slice(m.index + m[0].length);
    this.f = this.f.slice(0, m.index) + gap + this.f.slice(m.index + m[0].length);
    return true;
  }
}

const UNIT = { min: 1, val: 60, d: 1440, sav: 10080 };
const unit = u => /^min/.test(u) ? 'min' : /^val|^h/.test(u) ? 'val' : /^sav/.test(u) ? 'sav' : /^men/.test(u) ? 'men' : 'd';
const UNITW = '(?:minuciu|minutes|minute|min\\.?|valandu|valandas|valandos|valanda|val\\.?|h|dienu|dienas|dienos|diena|d\\.?|savaiciu|savaites|savaite|sav\\.?|menesiu|menesius|menesio|menesi)';

function parseOne(text, now, opt, inherit) {
  const c = new Cut(text.replace(/\s+/g, ' ').trim()), today = ymd(now);
  let date = null, time = null, part = null, rem = null, rep = null, dur = null, exact = false, cat = null;
  const setDay = n => { date = addDays(today, n); };
  const nextDow = (w, nextWeek) => {
    const t = now.getDay();
    if (nextWeek) { const toMon = ((8 - t) % 7) || 7; setDay(toMon + (w + 6) % 7); }
    else setDay(((w - t + 7) % 7) || 7);
  };
  const fromNow = min => { const d = new Date(now.getTime() + min * 60000); date = ymd(d); time = hm(d.getHours(), d.getMinutes()); exact = true; };
  const addMonths = n => { const d = new Date(now.getFullYear(), now.getMonth() + n, 1), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(now.getDate(), last)); date = ymd(d); };
  const monthDay = (m, d, y) => {
    if (d < 1 || d > 31) return false;
    let yr = y || now.getFullYear(), x = new Date(yr, m, d);
    if (x.getMonth() !== m) return false;
    if (!y && ymd(x) < today) x = new Date(yr + 1, m, d);
    date = ymd(x);
  };

  // Išankstinis priminimas: „primink prieš valandą“
  c.take(`(?:ir )?(?:(?:primink|priminti|priminimas)(?: man)? )?pries (${N}) (${UNITW})`, m => { const u = unit(m[2]); if (u === 'men') return false; rem = num(m[1]) * UNIT[u]; })
    || c.take('(?:ir )?(?:(?:primink|priminti|priminimas)(?: man)? )?pries (pusvalandi|pusantros valandos|valanda|diena|savaite)', m => { rem = { p: m[1][2] === 's' ? (m[1] === 'pusvalandi' ? 30 : 90) : 0, v: 60, d: 1440, s: 10080 }[m[1][0]]; });

  // Pasikartojimas
  c.take('kiekviena darbo diena|darbo dienomis|kasdien darbo dienomis', () => { rep = 'weekdays'; })
    || c.take('kasdien|kiekviena diena|kas diena', () => { rep = 'daily'; })
    || c.take('kiekviena (ryta|vakara)|kas (ryta|vakara)', m => { rep = 'daily'; part = (m[1] || m[2])[0] === 'r' ? 'r' : 'v'; })
    || c.take(`(?:kiekviena|kas) (${DOWW}i)`, m => { rep = 'weekly'; nextDow(dow(m[1])); })
    || c.take(`(${DOWW}iais)`, m => { rep = 'weekly'; nextDow(dow(m[1])); })
    || c.take('kas savaite|kiekviena savaite', () => { rep = 'weekly'; })
    || c.take(`kiekvieno menesio (\\d{1,2}|${ORDW})(?: ?d\\.?| diena)?`, m => {
      rep = 'monthly'; const d = /^\d/.test(m[1]) ? +m[1] : ord(m[1]); if (d < 1 || d > 31) return false;
      let x = new Date(now.getFullYear(), now.getMonth(), d); if (ymd(x) < today || x.getDate() !== d) x = new Date(now.getFullYear(), now.getMonth() + 1, d); date = ymd(x); })
    || c.take('kas menesi|kiekviena menesi', () => { rep = 'monthly'; })
    || c.take('kasmet|kiekvienais metais|kas metus', () => { rep = 'yearly'; });

  // „po 2 valandų“, „už savaitės“
  c.take('(?:po|uz) pusvalandzio', () => fromNow(30))
    || c.take('(?:po|uz) pusantros valandos', () => fromNow(90))
    || c.take(`(?:po|uz) (?:(${N}) )?(minuciu|minutes|min\\.?|valandu|valandos|val\\.?|dienu|dienos|d\\.?|savaiciu|savaites|sav\\.?|menesiu|menesio)`, m => {
      const n = m[1] ? num(m[1]) : 1, u = unit(m[2]);
      if (u === 'min' || u === 'val') fromNow(n * UNIT[u]); else if (u === 'men') addMonths(n); else setDay(n * (u === 'sav' ? 7 : 1)); });

  // Datos
  const P = '(?:iki |nuo |ant )?';
  if (!date) c.take(`${P}(20\\d\\d)[-. ](\\d{1,2})[-. ](\\d{1,2})`, m => monthDay(+m[2] - 1, +m[3], +m[1]))
    || c.take(`${P}(?:(20\\d\\d) (?:m\\.? |metu )?)?(${MONW}) (?:men\\.? |menesio )?(\\d{1,2}|${ORDW})(?:-?(?:a|aja|osios))?(?: ?d\\.?| diena| dienos)?(?! ?val)`, m => monthDay(mon(m[2]), /^\d/.test(m[3]) ? +m[3] : ord(m[3]), m[1] && +m[1]))
    || c.take(`${P}(?:siandien|siandiena) (ryte|vakare|vakara)`, m => { setDay(0); part = m[1][0]; })
    || c.take(`${P}(?:siandien|siandiena|siandienos)`, () => setDay(0))
    || c.take('sivakar|si vakara', () => { setDay(0); part = 'v'; })
    || c.take('siryt|si ryta', () => { setDay(0); part = 'r'; })
    || c.take('sianakt', () => { setDay(0); part = 'n'; })
    || c.take(`${P}(?:poryt|porytoj|porytojaus)`, () => setDay(2))
    || c.take(`${P}(?:rytoj|rytojaus|rytdienos|ryt)`, () => setDay(1))
    || c.take(`${P}(?:(kita|kito|si|sio) )?(${DOWW}(?:i|io))`, m => nextDow(dow(m[2]), /^kit/.test(m[1] || '')))
    || c.take(`${P}(?:kitos savaites) (${DOWW}i)`, m => nextDow(dow(m[1]), true))
    || c.take(`${P}(?:si |sio )?(?:savaitgali|savaitgalio)`, () => { const t = now.getDay(); setDay(t === 6 || t === 0 ? 0 : 6 - t); })
    || c.take(`${P}(?:kita savaite|kitos savaites)`, () => nextDow(1, true))
    || c.take(`${P}(?:menesio pabaigos|menesio pabaigoje|menesio gale)`, () => { date = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)); })
    || c.take(`${P}(?:kita menesi|kito menesio)`, () => { date = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 1)); })
    || c.take(`${P}(\\d{1,2}|${ORDW})(?: d\\.?|d\\.?| diena| dienos)`, m => {
      const d = /^\d/.test(m[1]) ? +m[1] : ord(m[1]); if (d < 1 || d > 31) return false;
      for (let i = 0; i < 3; i++) { const x = new Date(now.getFullYear(), now.getMonth() + i, d); if (x.getDate() === d && ymd(x) >= today) { date = ymd(x); return; } }
      return false; });

  // Laikas
  let h = null, mi = 0, pm = null;
  const DP = '(?: (ryto|ryte|vakaro|vakare|po pietu|dienos|nakties|nakti))?';
  const H = `(\\d{1,2}|${ORDW})`, V = '(?: ?val\\.?| ?valandai| valandos| valanda| ?h)';
  const hr = w => /^\d/.test(w) ? +w : ord(w);
  const setPm = p => { if (p) pm = /^ryt/.test(p) ? 'r' : /^nakt/.test(p) ? 'n' : 'p'; };
  if (!exact) {
    c.take(`nuo ${H}(?:[:.](\\d\\d))?${V}? iki ${H}(?:[:.](\\d\\d))?${V}?${DP}`, m => {
      const a = hr(m[1]), b = hr(m[3]); if (a > 24 || b > 24 || a < 0 || b < 0) return false;
      h = a; mi = +(m[2] || 0); setPm(m[5]);
      let d = (b * 60 + +(m[4] || 0)) - (a * 60 + mi); if (d <= 0) d += 720; dur = d > 0 ? d : null; })
    || c.take(`(?:apie |iki )?(?:puse|pusei) (${ORDW})${DP}`, m => { h = ord(m[1]) - 1; mi = 30; setPm(m[2]); if (h === 0) h = 12; })
    || c.take(`(?:apie |iki )?be (${N})(?: minuciu| min\\.?)? (${N}|sesios|septynios|astuonios|devynios|keturios|penkios|trys|vienuolika)(?: valandos)?${DP}`, m => {
      const H2 = { sesios:6, septynios:7, astuonios:8, devynios:9, keturios:4, penkios:5, trys:3, vienuolika:11 };
      const x = H2[m[2]] || num(m[2]); if (!x || x > 24) return false; h = x - 1; mi = 60 - num(m[1]); setPm(m[3]); })
    || c.take(`(?:apie |iki |nuo )?([01]?\\d|2[0-3])[:.]([0-5]\\d)(?: ?val\\.?| valanda)?${DP}`, m => { h = +m[1]; mi = +m[2]; if (m[1][0] === '0') pm = 'x'; setPm(m[3]); })
    || c.take(`(?:apie |iki |nuo )?${H}${V}(?: (?:ir )?(${N}) ?min(?:uciu|utes|\\.)?| (puse))?${DP}`, m => { h = hr(m[1]); if (h > 24 || h < 0) return false; mi = m[2] ? num(m[2]) : 0; setPm(m[4]); })
    || c.take(`(?:apie |iki |nuo )?${H} (ryto|vakaro|po pietu|nakties)`, m => { h = hr(m[1]); if (h > 24 || h < 0) return false; setPm(m[2]); })
    || c.take('vidurdieni|per pietus|pietu metu', () => { h = 12; pm = 'x'; })
    || c.take('vidurnakti', () => { h = 23; mi = 59; pm = 'x'; });
    // „rytoj penktą paskambinti“ – kelintinis skaitvardis iškart po datos
    if (h === null && date) {
      const m = new RegExp(`(?:^|\\s{3,})(${ORDW}) (?!skyri|dali|punkt|eil|kart|klas|pusl|grup|lyg)`).exec(c.f);
      if (m && c.f.slice(0, m.index + m[0].length - m[1].length - 1).trim().length < c.f.length) c.take(m[1], () => { h = ord(m[1]); if (h > 24) { h = null; return false; } });
    }
    c.take('ryte|is ryto', () => { part = 'r'; }) || c.take('vakare|vakarop', () => { part = 'v'; }) || c.take('po pietu|popiet', () => { part = 'p'; }) || c.take('nakti', () => { part = 'n'; });
  }
  if (h !== null) {
    if (pm === null && part) pm = part === 'r' ? 'r' : part === 'n' ? 'n' : 'p';
    if (pm === 'p' && h < 12) h += 12;
    else if (pm === 'n') { if (h === 12) h = 0; else if (h >= 8 && h < 12) h += 12; }
    else if (pm === null && h >= 1 && h <= 6) h += 12;
    if (h === 24) h = 0;
    const nowHm = hm(now.getHours(), now.getMinutes());
    if ((!date || date === today) && pm === null && h < 12 && hm(h, mi) <= nowHm && hm(h + 12, mi) > nowHm) h += 12;
    time = hm(h, mi);
    if (!date && !rep) date = time > nowHm ? today : addDays(today, 1);
  } else if (part && !time) {
    time = { r: '09:00', p: '15:00', v: '19:00', n: '22:00' }[part];
    if (!date && !rep) date = time > hm(now.getHours(), now.getMinutes()) ? today : addDays(today, 1);
  }
  if (rep && !date) {
    let d = time && time <= hm(now.getHours(), now.getMinutes()) ? addDays(today, rep === 'weekly' ? 7 : 1) : today;
    if (rep === 'monthly' && d !== today) { addMonths(1); d = date; }
    if (rep === 'weekdays') while ([0, 6].includes(toDate(d).getDay())) d = addDays(d, 1);
    date = d;
  }
  if (!date && inherit) date = inherit;

  // Darbas ar asmeniniai: „darbui: …“, „asmeninis reikalas …“, „… prie darbo“
  c.take('^[\\s,.]*(?:(?:prim\\w+|prid\\w+|irasyk)(?: man)? )?(?:darbui|darbas(?= ?[:,-])|darbo (?:reikalas|reikalai|uzduotis))', () => { cat = 'd'; })
    || c.take('^[\\s,.]*(?:(?:prim\\w+|prid\\w+|irasyk)(?: man)? )?(?:asmeniskai|asmeninis(?: reikalas)?|asmeniniai(?: reikalai)?|asmenine(?: uzduotis)?)', () => { cat = 'a'; })
    || c.take('(?:prid\\w+ )?(?:prie|i) (?:darbo|darbiniu)(?: uzduociu| reikalu| sarasa)?', () => { cat = 'd'; })
    || c.take('(?:prid\\w+ )?(?:prie|i) asmenini(?:u|us)(?: uzduociu| uzduotis| reikalu| reikalus| sarasa)?', () => { cat = 'a'; });

  // Pavadinimas
  let t = c.o.replace(/\s+([,.!?])/g, '$1').replace(/\s+/g, ' ').trim();
  const lead = /^(?:[\s,.:;-]+|(?:prasau|labas|okei|gerai|na|tai|ir|dar|o|kad|man|as|mane|uzduotis|priminimas|ivykis|itrauk|irasyk|prid[eė]k|pridek|uzrasyk|sukurk|uzduoti|priminima|ivyki|primink|priminti|priminsi|nepamirsti|nepamirsk|neuzmirsti|neuzmirsk|nepamirsciau|neuzmirsciau|reikia|reikes|reiketu|turiu|turesiu|i kalendoriu|apie|del to)(?![a-z0-9]))\s*/;
  for (let m; (m = lead.exec(fold(t))) && m[0].length;) t = t.slice(m[0].length);
  t = t.replace(/[\s,.;:-]+$/, '').replace(/(^|\s)(?:ir|kad|o|,)$/i, '').replace(/\s*,\s*(?:,\s*)+/g, ', ').trim();
  if (!t) return (time || date || cat) ? { title: '', date, time, rem, rep, dur, cat } : null;
  const ev = EVENT.test(fold(t)) && !/^(nupirk|paskambin|pasiruos|parasy|uzsisak|uzregistr|suplan|organiz|sumok)/.test(fold(t));
  return { title: t[0].toUpperCase() + t.slice(1), date, time, rep, dur: dur || (ev && time ? 60 : null), kind: ev ? 'event' : 'task', cat,
    rem: rem !== null ? rem : (ev && time ? (opt.lead ?? 30) : 0) };
}

export function parse(text, now = new Date(), opt = {}) {
  const src = String(text).replace(/\b(val|min|d|sav|m|men|pvz|g|nr|kab)\.(?=\s|$)/gi, '$1').replace(/\r/g, '')
    .replace(/[.!?]\s+(?=(?:ir )?(?:primink|priminti|priminimas)(?: man)? prieš\s)/gi, ', '); // „Posėdis. Primink prieš valandą“ – viena užduotis
  const bits = src.split(/(\s*(?:[;\n]+|[.!?]+(?=\s|$)|,?\s+(?:ir|o) dar(?=\s)|,?\s+(?:ir )?taip pat(?=\s)|,?\s+ir (?=primink\s))\s*)/i);
  const out = [];
  let last = null;
  for (let i = 0; i < bits.length; i += 2) {
    if (!bits[i].trim()) continue;
    const joined = i > 0 && /dar|taip|ir/i.test(bits[i - 1]);
    const r = parseOne(bits[i], now, opt, joined ? last : null);
    if (!r) continue;
    // „Rytoj 10 val. Paskambinti Jonui“ – atskirta data priklauso gretimai užduočiai
    const prev = out[out.length - 1];
    if (!r.title && prev && !prev.date) { const { title, kind, cat } = prev; Object.assign(prev, r, { title, kind, rem: r.rem ?? prev.rem, cat: r.cat || cat }); last = r.date; continue; }
    if (prev && !prev.title) { out.pop(); r.cat = r.cat || prev.cat; if (!r.date) Object.assign(r, { date: prev.date, time: prev.time, rep: prev.rep, dur: prev.dur || r.dur }); }
    out.push(r); last = r.date || last;
  }
  return out.filter(r => r.title);
}

// Kita pasikartojančios užduoties diena po „after“
export function nextDate(date, base, rep, after) {
  let d = date;
  const b = toDate(base || date);
  for (let i = 1; i < 4000; i++) {
    if (rep === 'daily') d = addDays(d, 1);
    else if (rep === 'weekdays') do d = addDays(d, 1); while ([0, 6].includes(toDate(d).getDay()));
    else if (rep === 'weekly') d = addDays(d, 7);
    else { const x = toDate(d), step = rep === 'yearly' ? 12 : 1; let k = 0, y;
      do { k += step; y = new Date(x.getFullYear(), x.getMonth() + k, b.getDate()); } while (y.getDate() !== b.getDate());
      d = ymd(y); }
    if (d > after) return d;
  }
  return d;
}

/* ---------- Bendra programėlei ir „Google“ kodui ---------- */
const DAYS = ['sekmadienis', 'pirmadienis', 'antradienis', 'trečiadienis', 'ketvirtadienis', 'penktadienis', 'šeštadienis'];
const MONTHS = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
export const longDay = (s, now = new Date()) => { const d = toDate(s); return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() !== now.getFullYear() ? `, ${d.getFullYear()}` : ''}`; };
export const relDay = (s, now = new Date()) => { const t = ymd(now); return s === t ? 'šiandien' : s === addDays(t, 1) ? 'rytoj' : s === addDays(t, -1) ? 'vakar' : longDay(s, now); };

// Užduočiai be laiko – kada tą dieną priminti
function atFor(date, morning, now) {
  if (date !== ymd(now) || hm(now.getHours(), now.getMinutes()) < morning) return morning;
  return now.getHours() >= 22 ? '23:55' : hm(now.getHours() + 1, 0);
}
export function setWhen(t, date, time, morning = '09:00', now = new Date()) {
  t.date = date || null; t.time = date ? time || null : null; t.at = date && !t.time ? atFor(date, morning, now) : null; t.base = t.date; return t;
}
// „Atlikau paskambinti Jonui“ → „paskambinti Jonui“
export function doneSaid(text) {
  const m = /^(?:pažymėk|atlikta|atlikau|padariau|įvykdžiau|įvykdyta|padaryta)[\s,:]+(?:kaip |kad )?(?:atliktą |atlikta |padariau |atlikau )?(.+)/i.exec(text.trim());
  return m ? m[1].replace(/[.!?]+$/, '') : null;
}
export function findTask(tasks, said) {
  const st = s => fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 2).map(w => w.slice(0, 5)), q = st(said);
  let best = null, top = 0;
  for (const t of tasks) if (!t.done && !t.del) {
    const w = st(t.title), hit = q.filter(x => w.includes(x)).length / Math.max(1, q.length);
    if (hit > top || (hit === top && hit && (t.date || '9') < (best.date || '9'))) { top = hit; best = t; }
  }
  return top < .5 ? null : best;
}
// Pažymėta atlikta: pasikartojanti užduotis persikelia į kitą kartą
export function tickOff(t, morning = '09:00', now = new Date()) {
  if (!t.rep) return { ...t, done: 1, doneAt: now.getTime() };
  const today = ymd(now);
  return { ...t, date: nextDate(t.date, t.base, t.rep, t.date > today ? t.date : today), at: t.time ? null : morning };
}
