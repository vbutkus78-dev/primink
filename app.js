import { parse, nextDate, ymd, toDate, addDays, fold } from './parse.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Nepavyko išsaugoti: naršyklės saugykla pilna arba išjungta.'); } };

let tasks = load('nz.tasks', []), cfg = Object.assign({ day: '09:00', lead: 30 }, load('nz.cfg', {})), seen = load('nz.seen', {});
let view = 'open', day = null, fresh = new Set(), sync = { state: cfg.url ? 'wait' : 'off', msg: '' };

/* ---------- Data ir tekstas ---------- */
const DAYS = ['sekmadienis', 'pirmadienis', 'antradienis', 'trečiadienis', 'ketvirtadienis', 'penktadienis', 'šeštadienis'];
const DS = ['S', 'P', 'A', 'T', 'K', 'Pn', 'Š'];
const MONTHS = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
const today = () => ymd(new Date());
const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && (n % 100 < 10 || n % 100 > 20) ? few : many;
const longDay = s => { const d = toDate(s); return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() !== new Date().getFullYear() ? `, ${d.getFullYear()}` : ''}`; };
const relDay = s => s === today() ? 'šiandien' : s === addDays(today(), 1) ? 'rytoj' : s === addDays(today(), -1) ? 'vakar' : longDay(s);
const cap = s => s[0].toUpperCase() + s.slice(1);
const remText = m => !m ? '' : m % 10080 === 0 ? `primins prieš ${m / 10080} sav.` : m % 1440 === 0 ? `primins prieš ${m / 1440} d.` : m % 60 === 0 ? `primins prieš ${m / 60} val.` : `primins prieš ${m} min.`;
const REP = { daily: 'kasdien', weekdays: 'darbo dienomis', weekly: 'kas savaitę', monthly: 'kas mėnesį', yearly: 'kasmet' };
const startOf = t => { if (!t.date) return null; const [h, m] = (t.time || t.at || '09:00').split(':'), d = toDate(t.date); d.setHours(h, m); return d.getTime(); };
const isLate = t => t.date && (t.date < today() || (t.date === today() && t.time && startOf(t) < Date.now()));

/* ---------- Užduotys ---------- */
const newId = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => '0123456789abcdefghijklmnopqrstuv'[b & 31]).join('');
// Užduočiai be laiko – kada tą dieną priminti
function atFor(date) {
  const n = new Date();
  if (date !== today() || hm(n) < cfg.day) return cfg.day;
  return n.getHours() >= 22 ? '23:55' : `${String(n.getHours() + 1).padStart(2, '0')}:00`;
}
function put(t, quiet) {
  const i = tasks.findIndex(x => x.id === t.id), old = i >= 0 ? tasks[i] : null;
  t.upd = Math.max(Date.now(), (old?.upd || 0) + 1); t.dirty = 1;
  if (i >= 0) tasks[i] = t; else tasks.push(t);
  if (!quiet) commitChange();
}
function commitChange() { save('nz.tasks', tasks); render(); queueSync(); }
function setWhen(t, date, time) { t.date = date || null; t.time = date ? time || null : null; t.at = date && !t.time ? atFor(date) : null; t.base = t.date; return t; }

function addText(text) {
  const did = /^(?:pažymėk|atlikta|atlikau|padariau|įvykdžiau|įvykdyta|padaryta)[\s,:]+(?:kaip |kad )?(?:atliktą |atlikta |padariau |atlikau )?(.+)/i.exec(text.trim());
  if (did) return finishByVoice(did[1]);
  const got = parse(text, new Date(), { lead: +cfg.lead });
  if (!got.length) { toast(text.trim() ? `Išgirdau „${text.trim()}“, bet neradau, ką įrašyti.` : 'Nieko neišgirdau. Pabandykite dar kartą.'); return false; }
  const made = got.map(g => setWhen({ id: newId(), title: g.title, kind: g.kind, rem: g.rem, rep: g.rep, dur: g.dur, done: 0, made: Date.now() }, g.date, g.time));
  made.forEach(t => { fresh.add(t.id); put(t, true); });
  day = null; view = 'open'; $('find').value = '';
  commitChange();
  const t = made[0], when = t.date ? `${relDay(t.date)}${t.time ? ' ' + t.time : ''}` : 'be datos';
  toast(made.length === 1 ? `${t.title} – ${when}` : `Pridėta: ${made.length} ${plural(made.length, 'užduotis', 'užduotys', 'užduočių')}`,
    made.length === 1 ? ['Taisyti', () => openEdit(t.id)] : null, ['Atšaukti', () => { made.forEach(x => put({ ...x, del: 1 }, true)); commitChange(); }]);
  document.querySelector('li.new')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return true;
}
function finishByVoice(said) {
  const st = s => fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 2).map(w => w.slice(0, 5)), q = st(said);
  let best = null, top = 0;
  for (const t of tasks) if (!t.done && !t.del) { const w = st(t.title), hit = q.filter(x => w.includes(x)).length / Math.max(1, q.length); if (hit > top || (hit === top && hit && (t.date || '9') < (best.date || '9'))) { top = hit; best = t; } }
  if (top < .5) { toast(`Neradau užduoties „${said}“.`); return false; }
  toggle(best.id); return true;
}
function toggle(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  const was = { ...t };
  if (t.done) { put({ ...t, done: 0, doneAt: null }); return; }
  if (t.rep) {
    const nd = nextDate(t.date, t.base, t.rep, t.date > today() ? t.date : today());
    put({ ...t, date: nd, at: t.time ? null : cfg.day });
    toast(`Atlikta: ${t.title}. Kitas kartas – ${relDay(nd)}`, ['Atšaukti', () => put(was)]);
  } else { put({ ...t, done: 1, doneAt: Date.now() }); toast(`Atlikta: ${t.title}`, ['Atšaukti', () => put(was)]); }
}
function remove(id) { const t = tasks.find(x => x.id === id), was = { ...t }; put({ ...t, del: 1 }); toast(`Ištrinta: ${t.title}`, ['Atšaukti', () => put(was)]); }
function postpone(id, how) {
  const t = tasks.find(x => x.id === id), was = { ...t };
  let date, time = t.time;
  if (how === 'hour') { const d = new Date(Date.now() + 36e5); date = ymd(d); time = hm(d); } else date = addDays(today(), 1);
  // Pasikartojančios serijos kalendoriuje nejudiname – atidedame tik šį kartą atskira užduotimi
  if (t.rep) {
    put({ ...t, date: nextDate(t.date, t.base, t.rep, today()) }, true);
    const one = setWhen({ ...t, id: newId(), rep: null, rem: 0 }, date, time); put(one);
    toast(`Atidėta: ${relDay(date)}${time ? ' ' + time : ''}`, ['Atšaukti', () => { put({ ...one, del: 1 }, true); put(was); }]);
    return;
  }
  put(setWhen({ ...t, rem: how === 'hour' ? 0 : t.rem }, date, time));
  toast(`Atidėta: ${relDay(date)}${time ? ' ' + time : ''}`, ['Atšaukti', () => put(was)]);
}

/* ---------- Vaizdas ---------- */
const SVGNS = 'http://www.w3.org/2000/svg';
function check() {
  const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '-100 -100 200 200');
  const p = document.createElementNS(SVGNS, 'circle'); p.setAttribute('class', 'p'); p.setAttribute('r', 78);
  const e = document.createElementNS(SVGNS, 'path'); e.setAttribute('class', 'e'); e.setAttribute('d', 'M-36 4L-10 30L38-26');
  s.append(p, e); return s;
}
function row(t, showDay) {
  const tick = el('button', { type: 'button', className: 'tick' }, check());
  tick.setAttribute('role', 'checkbox'); tick.setAttribute('aria-checked', !!t.done); tick.setAttribute('aria-label', `Atlikta: ${t.title}`); tick.dataset.k = 't' + t.id;
  tick.onclick = () => toggle(t.id);
  const bits = [showDay && t.date && cap(relDay(t.date)), !t.time && t.at && !t.done && t.date >= today() && `primins ${t.at}`, t.date && !t.done && remText(t.rem), REP[t.rep]].filter(Boolean);
  const open = el('button', { type: 'button', className: 'open' }, el('span', { textContent: t.title }), bits.length ? el('small', { textContent: cap(bits.join(' · ')) }) : null,
    t.ce ? el('small', { className: 'bad', textContent: 'Kalendorius nepriėmė: ' + t.ce }) : null);
  open.dataset.k = 'o' + t.id; open.onclick = () => openEdit(t.id);
  const li = el('li', { className: (t.done ? 'done ' : '') + (fresh.has(t.id) ? 'new' : '') }, tick, open, t.time ? el('span', { className: 'hr', textContent: t.time }) : null);
  return li;
}
const sortT = (a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.time || '99').localeCompare(b.time || '99') || a.made - b.made;

function render() {
  const focus = document.activeElement?.dataset?.k, live = tasks.filter(t => !t.del), open = live.filter(t => !t.done).sort(sortT), T = today(), shown = day || T;
  // Antraštė
  $('title').textContent = longDay(shown);
  const dayT = open.filter(t => t.date === shown), late = open.filter(isLate), next = dayT.find(t => t.time && startOf(t) > Date.now());
  const n = dayT.length;
  $('sum').textContent = [n ? `${n} ${plural(n, 'užduotis', 'užduotys', 'užduočių')}` : shown === T ? 'Šiandien nieko nesuplanuota' : 'Nieko nesuplanuota', next && shown === T && `artimiausia ${next.time}`, shown === T && late.some(t => t.date < T) && `${late.filter(t => t.date < T).length} iš anksčiau`].filter(Boolean).join(', ');
  // Dienos eiga, 6–24 val.
  const pos = s => { const [h, m] = s.split(':').map(Number); return Math.min(100, Math.max(0, (h + m / 60 - 6) / 18 * 100)) + '%'; };
  const line = $('line'); line.replaceChildren();
  for (let h = 6; h <= 24; h += 3) { const i = el('i', { textContent: h }); i.style.left = (h - 6) / 18 * 100 + '%'; line.append(i); }
  for (const t of dayT) if (t.time) { const b = el('button', { type: 'button', title: `${t.time} ${t.title}`, className: startOf(t) < Date.now() ? 'past' : '' }); b.setAttribute('aria-label', b.title); b.style.left = pos(t.time); b.dataset.k = 'l' + t.id; b.onclick = () => openEdit(t.id); line.append(b); }
  if (shown === T) { const b = el('b', { title: 'Dabar' }); b.style.left = pos(hm(new Date())); line.append(b); }
  // Savaitė
  $('week').replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const s = addDays(T, i), d = toDate(s), c = open.filter(t => t.date === s).length;
    const b = el('button', { type: 'button' }, el('i', { textContent: DS[d.getDay()], style: '' }), el('strong', { textContent: d.getDate() }), el('span', {}, ...Array.from({ length: Math.min(c, 3) }, () => el('u'))));
    b.firstChild.style.fontStyle = 'normal'; b.setAttribute('aria-pressed', day === s); b.setAttribute('aria-label', `${longDay(s)}, užduočių: ${c}`); b.dataset.k = 'w' + s;
    b.onclick = () => { day = day === s ? null : s; render(); }; return b;
  }));
  // Sąrašas
  $('vOpen').setAttribute('aria-pressed', view === 'open'); $('vDone').setAttribute('aria-pressed', view === 'done');
  const q = fold($('find').value.trim()), list = $('list'), match = t => (!q || fold(t.title).includes(q)) && (!day || t.date === day);
  list.replaceChildren();
  const group = (name, arr, cls, showDay) => { if (arr.length) list.append(el('h2', { className: cls || '' }, name, el('small', { textContent: arr.length })), el('ul', { className: 't ' + (cls || '') }, ...arr.map(t => row(t, showDay)))); };
  if (view === 'done') {
    const d = live.filter(t => t.done && match(t)).sort((a, b) => b.doneAt - a.doneAt);
    group('Atlikta', d.slice(0, 200), '', true);
    if (!d.length) list.append(el('div', { className: 'empty' }, el('p', { textContent: q || day ? 'Tokių atliktų užduočių nėra.' : 'Čia kaupsis tai, ką jau padarėte.' })));
  } else {
    const o = open.filter(match), lateO = o.filter(isLate), rest = o.filter(t => !isLate(t));
    group('Laukia atlikimo', lateO, 'late', true);
    const by = new Map(); rest.forEach(t => { const k = t.date || ''; by.set(k, [...(by.get(k) || []), t]); });
    for (const [k, arr] of by) group(k ? cap(relDay(k)) : 'Be datos', arr);
    if (!o.length) {
      if (q || day) list.append(el('div', { className: 'empty' }, el('p', { textContent: q ? 'Nieko neradau.' : 'Šiai dienai užduočių nėra.' })));
      else if (live.length) list.append(el('div', { className: 'empty' }, el('h2', { textContent: 'Viskas padaryta' })));
    }
    if (!cfg.url && !cfg.hide) {
      const a = el('button', { type: 'button', className: 'main', textContent: 'Prijungti kalendorių' }), b = el('button', { type: 'button', className: 'quiet', textContent: 'Vėliau' });
      a.onclick = openSettings; b.onclick = () => { cfg.hide = 1; save('nz.cfg', cfg); render(); };
      list.append(el('div', { className: 'setup' }, el('p', { textContent: 'Kol „Google“ kalendorius neprijungtas, primenu tik tada, kai ši programėlė atidaryta, o užduotys lieka šiame įrenginyje.' }), el('div', { className: 'row' }, a, b)));
    }
  }
  fresh.clear();
  const S = { off: ['Tik šiame įrenginyje', ''], wait: ['Sinchronizuoju', ''], ok: ['Kalendoriuje', 'ok'], net: ['Nėra ryšio', 'warn'], err: ['Reikia dėmesio', 'warn'] }[sync.state];
  $('status').textContent = S[0]; $('status').className = 'chip ' + S[1]; $('status').title = sync.msg;
  renderDue();
  if (focus) document.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

let toastT;
function toast(msg, ...acts) {
  const n = $('toast'); clearTimeout(toastT);
  n.replaceChildren(el('span', { textContent: msg }), ...acts.filter(Boolean).map(([l, f]) => { const b = el('button', { type: 'button', textContent: l }); b.onclick = () => { n.hidden = true; f(); }; return b; }));
  n.hidden = false; toastT = setTimeout(() => { n.hidden = true; }, acts.length ? 8000 : 5000);
}
const ask = (head, text, yes) => new Promise(r => { $('aHead').textContent = head; $('aText').textContent = text; $('aYes').textContent = yes; const d = $('ask'); d.returnValue = ''; d.onclose = () => r(d.returnValue === 'yes'); d.showModal(); });

/* ---------- Priminimai atidarytoje programėlėje ---------- */
const dueKey = (t, k) => `${k}${t.id}|${t.date}|${t.time || t.at}`;
function renderDue() {
  const now = Date.now(), t = tasks.filter(x => !x.del && !x.done && x.date).find(x => { const s = startOf(x); return s <= now && now - s < 432e5 && !seen[dueKey(x, 'd')]; });
  const n = $('due');
  if (!t) { n.hidden = true; n.dataset.id = ''; return; }
  const sig = dueKey(t, 'd') + t.title;
  if (n.dataset.id === sig && !n.hidden) return;
  n.dataset.id = sig;
  const B = (l, c, f) => { const b = el('button', { type: 'button', className: c, textContent: l }); b.onclick = f; return b; };
  n.replaceChildren(el('p', { textContent: t.time ? `Laikas, ${t.time}` : 'Šiandien' }), el('h2', { textContent: t.title }),
    el('div', { className: 'row' }, B('Atlikta', 'main', () => toggle(t.id)), B('Po valandos', 'quiet', () => postpone(t.id, 'hour')), B('Rytoj', 'quiet', () => postpone(t.id, 'day')), B('Slėpti', 'quiet', () => { seen[dueKey(t, 'd')] = now; save('nz.seen', seen); renderDue(); })));
  n.hidden = false;
}
async function notify(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const o = { body, tag, icon: 'icon-192.png', lang: 'lt' };
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.showNotification(title, o); else new Notification(title, o); } catch { /* pranešimai čia neveikia */ }
}
function checkDue() {
  const now = Date.now(); let ch = false;
  for (const t of tasks) if (!t.del && !t.done && t.date) {
    const s = startOf(t), go = (k, text) => { const key = dueKey(t, k); if (seen[key]) return; seen[key] = now; ch = true; if (!cfg.url) notify(t.title, text, key); };
    if (t.rem && now >= s - t.rem * 6e4 && now < s) go('p', `${cap(relDay(t.date))} ${t.time || ''}`.trim());
    if (now >= s && now - s < 36e5) go('n', t.time ? `Dabar, ${t.time}` : 'Šiandien');
  }
  for (const k in seen) if (now - seen[k] > 30 * 864e5) { delete seen[k]; ch = true; }
  if (ch) save('nz.seen', seen);
}
let lastMin = '';
setInterval(() => { checkDue(); const m = today() + hm(new Date()); if (m !== lastMin) { lastMin = m; render(); } }, 10000);

/* ---------- Ryšys su „Google“ ---------- */
const URL_OK = /^https:\/\/script\.google\.com\/(?:a\/)?macros\/(?:[\w.-]+\/)?s\/[\w-]+\/exec$/;
async function call(op, data, c = cfg, ms = 60000) {
  const r = await fetch(c.url, { method: 'POST', body: JSON.stringify({ key: c.key, op, ...data }), signal: AbortSignal.timeout(ms) });
  let j; try { j = await r.json(); } catch { throw Object.assign(new Error('„Google“ kodas neatsakė kaip turėtų. Patikrinkite, ar „Who has access“ nustatyta „Anyone“.'), { hard: 1 }); }
  if (j.err) throw Object.assign(new Error(j.err === 'raktas' ? 'Raktas netinka.' : j.err), { hard: 1 });
  return j;
}
let syncT, busy = false, again = false;
function queueSync(ms = 700) { if (!cfg.url) return; clearTimeout(syncT); syncT = setTimeout(doSync, ms); }
async function doSync() {
  if (!cfg.url) return; if (busy) { again = true; return; }
  busy = true; const out = tasks.filter(t => t.dirty).slice(0, 100), sent = new Map(out.map(t => [t.id, t.upd])), c = { ...cfg };
  try {
    const r = await call('sync', { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, tasks: out.map(({ dirty, ce, ...t }) => t) }, c, 120000);
    if (c.url !== cfg.url) return;
    const mine = new Map(tasks.map(t => [t.id, t])), next = [];
    for (const s of r.tasks) { const m = mine.get(s.id); mine.delete(s.id); next.push(m && m.upd > s.upd ? m : s); }
    for (const m of mine.values()) if (m.dirty && sent.get(m.id) !== m.upd) next.push(m);
    const diff = JSON.stringify(next) !== JSON.stringify(tasks);
    tasks = next; cfg.stt = r.stt; save('nz.tasks', tasks); save('nz.cfg', cfg);
    const bad = tasks.find(t => t.ce && !t.del), was = sync.state;
    sync = bad ? { state: 'err', msg: bad.ce } : { state: 'ok', msg: 'Viskas įkelta į „Google“ kalendorių' };
    if (tasks.some(t => t.dirty)) again = true;
    if (diff || was !== sync.state) render();
  } catch (e) {
    sync = e.hard ? { state: 'err', msg: e.message } : { state: 'net', msg: 'Pakeitimai išsaugoti čia ir bus išsiųsti atsiradus ryšiui.' }; render();
  } finally { busy = false; if (again) { again = false; queueSync(300); } }
}
setInterval(() => { if (!document.hidden) doSync(); }, 60000);
addEventListener('online', () => queueSync(0));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); checkDue(); queueSync(0); } });
addEventListener('storage', e => { if (e.key === 'nz.tasks') { tasks = load('nz.tasks', []); render(); } if (e.key === 'nz.cfg') { cfg = { ...cfg, ...load('nz.cfg', {}) }; render(); } });

/* ---------- Balsas ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let ear = null, noSR = false;
const HINT = 'Paspauskite ir sakykite';
function earUI(state, text) {
  const m = $('mic'); m.setAttribute('aria-pressed', state === 'on'); m.classList.toggle('auto', state === 'on' && !ear?.level); m.classList.toggle('wait', state === 'wait');
  m.setAttribute('aria-label', state === 'on' ? 'Baigti įrašymą' : 'Pasakyti užduotį balsu');
  $('hint').textContent = state === 'on' ? 'Klausau. Paspauskite, kai baigsite' : state === 'wait' ? 'Užrašau…' : HINT;
  const h = $('heard'); h.hidden = !text; h.textContent = text || '';
  if (state !== 'on') m.style.removeProperty('--lvl');
}
const noVoice = () => toast(IOS ? 'Šis „iPhone“ lietuviško balso dar nesupranta. Kaip įjungti, parašyta nustatymuose.' : 'Ši naršyklė lietuviško balso nesupranta. Atidarykite „Chrome“ arba „Edge“.', IOS ? ['Nustatymai', openSettings] : null);

function listen() {
  if (ear) { ear.stop(); return; }
  $('toast').hidden = true;
  if (cfg.url && cfg.stt && (IOS || !SR || noSR)) return record();
  if (!SR || noSR) return noVoice();
  const r = new SR(); let text = '', err = '', quiet, cancelled = false;
  r.lang = 'lt-LT'; r.interimResults = true; r.continuous = !/Android/.test(navigator.userAgent) && !IOS;
  const hush = ms => { clearTimeout(quiet); if (r.continuous) quiet = setTimeout(() => r.stop(), ms); };
  r.onresult = e => { text = [...e.results].map(x => x[0].transcript.trim()).join(' '); earUI('on', text); hush(2200); };
  r.onerror = e => { err = e.error; };
  r.onend = () => {
    clearTimeout(quiet); ear = null; earUI('off');
    if (cancelled) return;
    if (text.trim()) return addText(text);
    if (err === 'not-allowed') toast('Mikrofonas uždraustas. Leiskite jį naršyklės adreso juostoje.');
    else if (err === 'language-not-supported' || err === 'service-not-allowed') { noSR = true; noVoice(); }
    else if (err === 'network') toast('Balsui atpažinti reikia interneto. Užduotį galite parašyti.');
    else if (err === 'audio-capture') toast('Nerandu mikrofono.');
    else toast('Nieko neišgirdau. Pabandykite dar kartą.');
  };
  ear = { stop: () => r.stop(), cancel: () => { cancelled = true; r.abort(); } };
  try { r.start(); earUI('on'); hush(9000); } catch { ear = null; earUI('off'); noVoice(); }
}
async function record() {
  let stream, done = false, cancelled = false;
  ear = { level: 1, stop: () => { done = true; }, cancel: () => { done = cancelled = true; } };
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { ear = null; ac.close(); toast('Mikrofonas uždraustas arba nerastas.'); return; }
  const rec = new MediaRecorder(stream), bits = [], an = ac.createAnalyser(), buf = new Float32Array(1024);
  an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an); ac.resume();
  rec.ondataavailable = e => bits.push(e.data);
  const stopped = new Promise(r => { rec.onstop = r; });
  rec.start(); earUI('on');
  const t0 = performance.now(); let spoke = 0, last = t0;
  await new Promise(res => { const loop = setInterval(() => {
    an.getFloatTimeDomainData(buf); const v = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length), now = performance.now();
    $('mic').style.setProperty('--lvl', (1 + Math.min(.35, v * 3)).toFixed(2));
    if (v > .02) { spoke = 1; last = now; }
    if (done || now - last > (spoke ? 2200 : 8000) || now - t0 > 6e4) { clearInterval(loop); res(); }
  }, 80); });
  rec.stop(); await stopped; stream.getTracks().forEach(t => t.stop());
  if (cancelled || !spoke) { ear = null; ac.close(); earUI('off'); if (!cancelled) toast('Nieko neišgirdau. Pabandykite dar kartą.'); return; }
  earUI('wait');
  try { const a = await ac.decodeAudioData(await new Blob(bits, { type: rec.mimeType }).arrayBuffer()); const { text } = await call('stt', { audio: await wav64(a) }); ear = null; earUI('off'); addText(text || ''); }
  catch (e) { ear = null; earUI('off'); toast(e.hard ? e.message : 'Nepavyko užrašyti balso. Patikrinkite ryšį ir bandykite dar kartą.'); }
  ac.close();
}
// 16 kHz mono WAV, base64
async function wav64(a) {
  const R = 16000, oc = new OfflineAudioContext(1, Math.ceil(a.duration * R), R), s = oc.createBufferSource(); s.buffer = a; s.connect(oc.destination); s.start();
  const d = (await oc.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + d.length * 2)), w = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, d.length * 2, true);
  d.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  const u = new Uint8Array(v.buffer); let b = ''; for (let i = 0; i < u.length; i += 32768) b += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(b);
}

/* ---------- Langai ---------- */
let editing = null;
function openEdit(id) {
  const t = tasks.find(x => x.id === id); if (!t) return; editing = id;
  $('eTitle').value = t.title; $('eDate').value = t.date || ''; $('eTime').value = t.time || ''; $('eRep').value = t.rep || ''; $('eErr').hidden = true;
  const s = $('eRem'); s.querySelector('[data-x]')?.remove(); if (![...s.options].some(o => +o.value === +t.rem)) s.append(Object.assign(new Option(cap(remText(t.rem).replace('primins ', '')), t.rem))), s.lastChild.dataset.x = 1; s.value = t.rem || 0;
  const a = $('eCal'); a.hidden = !!cfg.url || !t.date;
  if (!a.hidden) { const z = ms => { const d = new Date(ms); return ymd(d).replace(/-/g, '') + 'T' + hm(d).replace(':', '') + '00'; }, b = startOf(t); a.href = 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: t.title, dates: `${z(b)}/${z(b + (t.dur || 15) * 6e4)}` }); }
  $('edit').showModal();
}
$('edit').querySelector('form').onsubmit = e => {
  e.preventDefault();
  const t = tasks.find(x => x.id === editing), title = $('eTitle').value.trim(), time = $('eTime').value, rep = $('eRep').value || null, date = $('eDate').value || (time || rep ? today() : '');
  const bad = !title ? 'Parašykite, ką reikia padaryti.' : ''; if (bad) { $('eErr').textContent = bad; $('eErr').hidden = false; return; }
  const n = { ...t, title, rem: +$('eRem').value, rep };
  if (date !== (t.date || '') || time !== (t.time || '') || rep !== (t.rep || null)) setWhen(n, date, time);
  $('edit').close(); put(n);
};
$('eDel').onclick = () => { $('edit').close(); remove(editing); };
$('eNo').onclick = () => $('edit').close();

function openSettings() {
  const on = !!cfg.url; $('sOn').hidden = !on; $('sSetup').hidden = on; $('sErr').hidden = true; $('sDay').value = cfg.day; $('sLead').value = cfg.lead;
  $('sVoice').textContent = cfg.stt ? 'Balsas „iPhone“ telefone įjungtas.' : 'Jei „iPhone“ telefone lietuviškas balsas neveikia, pasiimkite „Gemini“ raktą iš aistudio.google.com ir „Apps Script“ lange („Project Settings“, „Script Properties“) pridėkite savybę GEMINI. Tada balso įrašai bus siunčiami „Google Gemini“. „Android“ telefonui to nereikia.';
  const p = 'Notification' in window ? Notification.permission : 'none';
  $('sNotif').textContent = { granted: 'Pranešimai leidžiami', denied: 'Pranešimai uždrausti naršyklėje', default: 'Leisti pranešimus', none: 'Pranešimai čia nepalaikomi' }[p]; $('sNotif').disabled = p !== 'default';
  if (!$('set').open) $('set').showModal();
}
$('openSet').onclick = openSettings;
$('status').onclick = () => { if (sync.state === 'off') openSettings(); else { if (sync.msg) toast(sync.msg); queueSync(0); } };
$('sClose').onclick = () => $('set').close();
$('sDay').onchange = e => { if (e.target.value) { cfg.day = e.target.value; save('nz.cfg', cfg); } };
$('sLead').onchange = e => { cfg.lead = +e.target.value; save('nz.cfg', cfg); };
$('sNotif').onclick = async () => { await Notification.requestPermission(); openSettings(); };
$('sCopy').onclick = async () => { try { const t = await (await fetch('google-kodas.txt')).text(); await navigator.clipboard.writeText(t); $('sCopy').textContent = 'Kodas nukopijuotas'; } catch { $('sErr').textContent = 'Nepavyko nukopijuoti kodo.'; $('sErr').hidden = false; } };
async function connect(url, key) {
  const c = { ...cfg, url, key }; await call('sync', { tasks: [] }, c);
  cfg = c; cfg.hide = 0; save('nz.cfg', cfg); tasks.forEach(t => { t.dirty = 1; }); sync = { state: 'wait', msg: '' }; render(); await doSync();
}
$('sForm').onsubmit = async e => {
  e.preventDefault(); const url = $('sUrl').value.trim(), key = $('sKey').value.trim(), er = $('sErr'), b = $('sForm').querySelector('button'); er.hidden = true;
  if (!URL_OK.test(url)) { er.textContent = 'Nuoroda turi prasidėti https://script.google.com ir baigtis /exec.'; er.hidden = false; return; }
  if (!key) { er.textContent = 'Įklijuokite raktą.'; er.hidden = false; return; }
  b.disabled = true; b.textContent = 'Jungiu…';
  try { await connect(url, key); $('sKey').value = ''; openSettings(); toast('Kalendorius prijungtas'); } catch (x) { er.textContent = x.hard ? x.message : 'Nepavyko pasiekti nurodytos nuorodos. Patikrinkite, ar „Who has access“ nustatyta „Anyone“.'; er.hidden = false; }
  b.disabled = false; b.textContent = 'Prijungti';
};
$('sLink').onclick = async () => { try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#rysys=${btoa(JSON.stringify([cfg.url, cfg.key]))}`); $('sLink').textContent = 'Nukopijuota'; } catch { $('sLink').textContent = 'Nepavyko nukopijuoti'; } };
$('sOff').onclick = async () => { $('set').close(); if (!await ask('Atjungti kalendorių?', 'Užduotys liks šiame įrenginyje ir kalendoriuje, bet pakeitimai nebesisinchronizuos.', 'Atjungti')) return; delete cfg.url; delete cfg.key; delete cfg.stt; save('nz.cfg', cfg); sync = { state: 'off', msg: '' }; render(); };

$('vOpen').onclick = () => { view = 'open'; render(); }; $('vDone').onclick = () => { view = 'done'; render(); };
$('find').oninput = render;
$('mic').onclick = listen;
$('typed').onsubmit = e => { e.preventDefault(); const i = $('text'); if (!i.value.trim()) { i.focus(); return; } if (addText(i.value)) i.value = ''; };
addEventListener('keydown', e => { if (e.key === 'Escape' && ear) ear.cancel(); if (e.key.toLowerCase() === 'b' && !e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); listen(); } });

/* ---------- Pradžia ---------- */
render(); checkDue(); queueSync(0);
navigator.serviceWorker?.register('sw.js').catch(() => {});
navigator.storage?.persist?.();
const link = /^#rysys=([\w+/=]+)$/.exec(location.hash);
if (location.hash) history.replaceState(null, '', location.pathname);
if (link) (async () => {
  let u, k; try { [u, k] = JSON.parse(atob(link[1])); } catch { /* sugadinta nuoroda */ }
  if (!URL_OK.test(u || '') || !k) return toast('Prijungimo nuoroda sugadinta. Nukopijuokite ją iš naujo.');
  if (u === cfg.url && k === cfg.key) return;
  if (await ask('Prijungti šį įrenginį?', 'Visos čia esančios užduotys bus siunčiamos į „Google“ paskyrą, iš kurios gavote nuorodą. Tęskite tik jei nuorodą nusikopijavote patys.', 'Prijungti')) try { await connect(u, k); toast('Prijungta'); } catch (x) { toast(x.hard ? x.message : 'Nepavyko prisijungti. Patikrinkite internetą.'); }
})();
