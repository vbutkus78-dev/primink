// Paleidžia google-kodas.txt su netikromis „Google“ paslaugomis
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const P = {}, E = {}; let down = false, writes = 0;
const nf = () => { throw new Error('API call failed: Not Found'); };
process.env.TZ = 'America/New_York'; // serverio laiko juosta tyčia kita
let clock = Date.parse('2026-12-14T08:00:00Z'); // pirmadienis, 10:00 Vilniuje
class FD extends Date { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } }
const VNO = ms => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vilnius', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(+ms)).map(p => [p.type, p.value]));
const fmt = (d, tz, f) => { const p = VNO(d); return { 'yyyy-MM-dd': `${p.year}-${p.month}-${p.day}`, 'HH:mm': `${p.hour}:${p.minute}`, H: String(+p.hour), 'yyyy,M,d,H,m': [p.year, +p.month, +p.day, +p.hour, +p.minute].join() }[f] ?? assert.fail('formatas ' + f); };
const off = ms => { const p = VNO(ms); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 6e4) * 6e4; };
const pd = s => { const u = Date.parse(s.replace(' ', 'T') + ':00Z'); assert.ok(u, 'data ' + s); return new Date(u - off(u - 72e5)); };
const ISO = ms => { const p = VNO(ms); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00+02:00`; };
const stamp = e => ({ ...e, updated: new Date(clock).toISOString() });
let others = [], logs = [];
const full = e => !e.start?.dateTime || /[+Z]/.test(e.start.dateTime) ? e : { ...e, start: { dateTime: e.start.dateTime + '+02:00' }, end: { dateTime: e.end.dateTime + '+02:00' } };
const ctx = vm.createContext({ console: { log: m => logs.push(m) }, JSON, Date: FD,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => P[k] ?? null, setProperty: (k, v) => { assert.equal(typeof v, 'string'); assert.ok(v.length < 9000); P[k] = v; }, deleteProperty: k => delete P[k], getProperties: () => ({ ...P }) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { getUuid: () => crypto.randomUUID(), formatDate: fmt, parseDate: pd },
  ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
  Calendar: { CalendarList: { list: () => ({ items: [{ id: 'a@b', primary: true }, { id: 'svente', selected: true }, { id: 'nerodomas' }] }) },
    Events: { list(c, o) { assert.ok(!('pageToken' in o) || o.pageToken); assert.notEqual(c, 'nerodomas'); if (o.updatedMin) return { items: Object.values(E).filter(e => e.updated >= o.updatedMin).map(full) };
        if (!o.timeMin) return {}; return { items: c === 'primary' ? [...Object.values(E).filter(e => e.status !== 'cancelled').map(full), ...others] : [{ id: 'kucios', summary: 'Kūčios', status: 'confirmed', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } }] }; },
      update(e, c, id) { if (down) throw new Error('Backend error'); if (!E[id]) nf(); assert.match(id, /^[0-9a-v]{5,}$/); writes++; E[id] = stamp(e); }, insert(e) { if (down) throw new Error('Backend error'); assert.match(e.id, /^[0-9a-v]{5,}$/); writes++; E[e.id] = stamp(e); },
      remove(c, id) { if (!E[id] || E[id].status === 'cancelled') throw new Error('Resource has been deleted'); writes++; E[id] = stamp({ id, status: 'cancelled' }); } } } });
vm.runInContext(readFileSync(new URL('./google-kodas.txt', import.meta.url), 'utf8'), ctx);
ctx.paruosti(); const key = P.raktas; assert.equal(key.length, 64);
const post = o => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ key, tz: 'Europe/Vilnius', ...o }) } }).t);
const T = (o = {}) => ({ id: 'abcdefgh12', title: 'Posėdis', kind: 'event', date: '2026-12-18', base: '2026-12-18', time: '23:50', at: null, rem: 60, rep: null, dur: 60, done: 0, upd: clock, ...o });
assert.equal(post({ op: 'sync', key: 'blogas' }).err, 'raktas'); assert.equal(Object.keys(E).length, 0);
let t = T(), r = post({ op: 'sync', tasks: [t] }), e = E.neuabcdefgh12;
assert.equal(r.tasks.length, 1); assert.equal(r.tasks[0].sig, undefined); assert.equal(r.stt, false);
assert.equal(e.start.dateTime, '2026-12-18T23:50:00'); assert.equal(e.end.dateTime, '2026-12-19T00:50:00');
assert.deepEqual([...e.reminders.overrides].map(x => x.minutes), [60, 0]);
post({ op: 'sync', tasks: [] }); assert.equal(writes, 1, 'be pakeitimų kalendoriaus neliečia');
r = post({ op: 'sync', tasks: [{ ...t, title: 'Sena', upd: t.upd - 5 }] }); assert.equal(r.tasks[0].title, 'Posėdis', 'senesnis pakeitimas neperrašo');
post({ op: 'sync', tasks: [t = { ...t, done: 1, upd: t.upd + 1 }] }); assert.equal(E.neuabcdefgh12.summary, '✓ Posėdis'); assert.equal(E.neuabcdefgh12.reminders.overrides.length, 0);
post({ op: 'sync', tasks: [t = { ...t, del: 1, upd: t.upd + 1 }] }); assert.equal(E.neuabcdefgh12.status, 'cancelled');
post({ op: 'sync', tasks: [t = { ...t, del: 0, done: 0, upd: t.upd + 1 }] }); assert.equal(E.neuabcdefgh12.status, 'confirmed', 'atšaukus trynimą grįžta');
let s = T({ id: 'serija1234', rep: 'weekdays', time: '09:00', date: '2026-12-14', base: '2026-12-14' });
post({ op: 'sync', tasks: [s] }); assert.deepEqual([...E.neuserija1234.recurrence], ['RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR']);
const w = writes; post({ op: 'sync', tasks: [{ ...s, date: '2026-12-15', upd: s.upd + 1 }] }); assert.equal(writes, w, 'pažymėjus kartą serija nejuda');
down = true; r = post({ op: 'sync', tasks: [T({ id: 'klaida1234' })] }); assert.match(r.tasks.find(x => x.id === 'klaida1234').ce, /Backend/);
down = false; r = post({ op: 'sync', tasks: [] }); assert.equal(r.tasks.find(x => x.id === 'klaida1234').ce, undefined); assert.ok(E.neuklaida1234);
post({ op: 'sync', tasks: [T({ id: 'bedatos123', date: null, base: null, time: null })] }); assert.equal(E.neubedatos123, undefined);
assert.match(post({ op: 'stt', audio: '' }).err, /GEMINI/);
// Balsas: užimtą modelį keičia kitu
P.GEMINI = 'x'; let tried = [], plan = {};
const resp = (c, o) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(o) }), busy = [503, { error: { message: 'high demand' } }], good = [200, { candidates: [{ content: { parts: [{ text: 'mintis', thought: true }, { text: ' Labas \n' }] } }] }];
ctx.UrlFetchApp = { fetch: u => { if (u.includes('pageSize')) return resp(200, { models: ['3.6-flash', '3.10-flash-lite', '3.8-flash', '3.8-flash-tts'].map(n => ({ name: 'models/gemini-' + n, supportedGenerationMethods: ['generateContent'] })) }); const m = /gemini-(.+):/.exec(u)[1]; tried.push(m); return resp(...(plan[m] || busy)); } };
const stt = p => { tried = []; plan = p; return post({ op: 'stt', audio: 'AA' }); };
assert.equal(stt({ 'flash-lite-latest': good }).text, 'Labas'); assert.deepEqual(tried, ['flash-lite-latest']);
assert.equal(stt({ 'flash-latest': good }).text, 'Labas'); assert.deepEqual(tried, ['flash-lite-latest', 'flash-latest']);
assert.equal(stt({ '3.6-flash': good }).text, 'Labas'); assert.ok(!tried.includes('3.8-flash-tts'));
assert.match(stt({}).err, /perkrautas/); assert.equal(tried.length, 5);
assert.match(stt({ 'flash-lite-latest': [400, { error: { message: 'API key not valid' } }] }).err, /not valid/); assert.equal(tried.length, 1);

/* Nauji dalykai – švari pradžia */
const reset = () => { for (const k in P) if (k !== 'raktas' && k !== 'GEMINI') delete P[k]; for (const k in E) delete E[k]; others = []; logs = []; clock = Date.parse('2026-12-14T08:00:00Z'); };
const at = s => { clock = +pd(s); }, tick = () => ctx.kasKetvirti(), task = id => post({ op: 'sync' }).tasks.find(x => x.id === id), live = id => E[id] && E[id].status !== 'cancelled' ? E[id] : null;
const W = (o = {}) => T({ id: 'darbas1234', title: 'Paskambinti Jonui', kind: 'task', date: '2026-12-14', base: '2026-12-14', time: '11:00', dur: null, rem: 0, ...o });

// 1. Priminti, kol atlikta
reset(); let j = W(); post({ op: 'sync', tasks: [j] });
at('2026-12-14 10:59'); tick(); assert.equal(live('veldarbas1234'), null, 'prieš laiką nekartoja');
at('2026-12-14 11:05'); tick(); assert.equal(live('veldarbas1234').start.dateTime, '2026-12-14T12:00:00'); assert.equal(live('veldarbas1234').summary, 'Dar neatlikta: Paskambinti Jonui'); assert.deepEqual([...live('veldarbas1234').reminders.overrides].map(x => x.minutes), [0]);
let w1 = writes; at('2026-12-14 11:20'); P.rytsig ? tick() : tick(); tick(); assert.ok(writes - w1 <= 1, 'be reikalo neperrašo');
at('2026-12-14 12:10'); tick(); assert.ok(live('veldarbas1234'), 'po priminimo tą dieną lieka');
post({ op: 'sync', tasks: [j = { ...j, done: 1, doneAt: clock, upd: clock }] }); assert.equal(live('veldarbas1234'), null, 'atlikus dingsta');
reset(); post({ op: 'sync', tasks: [j = W()] }); at('2026-12-14 11:05'); tick(); post({ op: 'sync', tasks: [{ ...j, date: '2026-12-15', base: '2026-12-15', upd: clock }] }); assert.equal(live('veldarbas1234'), null, 'atidėjus dingsta');
reset(); post({ op: 'sync', tasks: [W({ kind: 'event' })] }); at('2026-12-14 11:05'); tick(); assert.equal(live('veldarbas1234'), null, 'susitikimų nekartoja');
reset(); post({ op: 'sync', tasks: [W({ time: '21:30' })] }); at('2026-12-14 21:40'); tick(); assert.equal(live('veldarbas1234'), null, 'naktį nežadina'); assert.match(live('dienos0apvalga').summary, /Dar neatlikta: Paskambinti Jonui/);
reset(); post({ op: 'sync', tasks: [W()], nust: { rytas: '', vel: 60, day: '09:00', lead: 30, upd: clock } }); at('2026-12-14 12:30'); tick(); assert.equal(live('veldarbas1234').start.dateTime, '2026-12-15T09:00:00', 'be apžvalgos primena kitą rytą');
at('2026-12-15 09:10'); tick(); assert.equal(live('veldarbas1234').start.dateTime, '2026-12-15T09:00:00'); at('2026-12-16 00:05'); tick(); assert.equal(live('veldarbas1234').start.dateTime, '2026-12-16T09:00:00', 'ir dar kitą'); assert.equal(live('dienos0apvalga'), null);
reset(); post({ op: 'sync', tasks: [W()], nust: { rytas: '07:30', vel: 0, day: '09:00', lead: 30, upd: clock } }); at('2026-12-14 11:05'); tick(); assert.equal(live('veldarbas1234'), null, 'išjungus nekartoja');

// 3. Ryto apžvalga
reset(); tick(); assert.equal(live('dienos0apvalga'), null, 'kai nieko nėra, nekuria');
others = [{ id: 'svetimas1', summary: 'Susirinkimas', status: 'confirmed', start: { dateTime: ISO(pd('2026-12-15 09:00')) }, end: { dateTime: ISO(pd('2026-12-15 10:00')) } }];
post({ op: 'sync', tasks: [W({ title: 'Sąskaita', time: '15:00' }), W({ id: 'ritoj12345', title: 'Posėdis', date: '2026-12-15', base: '2026-12-15', time: '13:00' }), W({ id: 'ritoj22345', title: 'Nupirkti pieno', date: '2026-12-15', base: '2026-12-15', time: null, at: '09:00' })] });
tick(); let z = live('dienos0apvalga'); assert.equal(z.start.dateTime, '2026-12-15T07:30:00'); assert.equal(z.summary, 'Šiandien: 09:00 Susirinkimas, 13:00 Posėdis, Nupirkti pieno. Dar neatlikta: Sąskaita'); assert.match(z.description, /• 13:00 Posėdis/);
w1 = writes; tick(); assert.equal(writes, w1, 'nepasikeitus neperrašo');
at('2026-12-15 07:45'); post({ op: 'sync', tasks: [W({ title: 'Sąskaita', time: '15:00', done: 1, upd: clock })] }); tick(); assert.equal(live('dienos0apvalga').start.dateTime, '2026-12-15T07:30:00', 'rytą nejudina');
at('2026-12-15 12:00'); tick(); assert.equal(live('dienos0apvalga').start.dateTime, '2026-12-16T07:30:00', 'po pietų ruošia rytojų');
assert.equal(post({ op: 'sync', nust: { rytas: '06:45', vel: 60, day: '08:00', lead: 10, upd: clock } }).nust.rytas, '06:45'); assert.equal(post({ op: 'sync', nust: { rytas: '05:00', upd: 5 } }).nust.rytas, '06:45', 'senesni nustatymai neperrašo');

// 4. Kalendorius į abi puses
reset(); post({ op: 'sync', tasks: [j = W({ date: '2026-12-16', base: '2026-12-16' })] }); const edit = (id, o) => { clock += 6e4; E[id] = stamp({ ...E[id], ...o }); clock += 6e4; }, span = (s, e) => ({ start: { dateTime: ISO(pd(s)) }, end: { dateTime: ISO(pd(e)) } });
w1 = writes; post({ op: 'sync' }); assert.equal(writes, w1); assert.equal(task('darbas1234').upd, j.upd, 'savo įrašų nelaiko pakeitimais');
edit('neudarbas1234', { summary: 'Paskambinti Petrui', ...span('2026-12-17 14:00', '2026-12-17 14:45') }); w1 = writes; r = task('darbas1234');
assert.deepEqual([r.title, r.date, r.base, r.time, r.dur], ['Paskambinti Petrui', '2026-12-17', '2026-12-17', '14:00', 45]); assert.ok(r.upd > j.upd); assert.equal(writes, w1, 'atgal neberašo');
post({ op: 'sync', tasks: [{ ...r, title: 'Iš telefono', upd: clock }] }); assert.equal(E.neudarbas1234.summary, 'Iš telefono'); assert.equal(E.neudarbas1234.start.dateTime, '2026-12-17T14:00:00');
edit('neudarbas1234', { start: { date: '2026-12-18' }, end: { date: '2026-12-19' } }); r = task('darbas1234'); assert.deepEqual([r.date, r.time, r.at], ['2026-12-18', null, '09:00'], 'visos dienos įvykis'); assert.equal(E.neudarbas1234.start.dateTime, '2026-12-18T09:00:00');
clock += 6e4; E.neudarbas1234 = stamp({ id: 'neudarbas1234', status: 'cancelled' }); clock += 6e4; assert.equal(task('darbas1234').del, 1, 'ištrinta kalendoriuje'); assert.equal(live('neudarbas1234'), null);
reset(); post({ op: 'sync', tasks: [j = W({ id: 'serija1234', rep: 'weekly', date: '2026-12-21', base: '2026-12-14' })] }); edit('neuserija1234', span('2026-12-15 11:00', '2026-12-15 11:15')); r = task('serija1234'); assert.deepEqual([r.base, r.date, r.time], ['2026-12-15', '2026-12-22', '11:00'], 'perkelta serija');
reset(); post({ op: 'sync', tasks: [j = W()] }); edit('neudarbas1234', { summary: 'Kalendoriuje' }); r = post({ op: 'sync', tasks: [{ ...j, title: 'Vėliau telefone', upd: clock }] }); assert.equal(r.tasks[0].title, 'Vėliau telefone', 'laimi vėlesnis'); assert.equal(E.neudarbas1234.summary, 'Vėliau telefone');
reset(); post({ op: 'sync', tasks: [j = W()] }); down = true; post({ op: 'sync', tasks: [j = { ...j, title: 'Nauja', upd: clock += 6e4 }] }); E.neudarbas1234 = stamp(E.neudarbas1234); down = false; clock += 6e4; r = task('darbas1234'); assert.equal(r.title, 'Nauja', 'nepavykęs įrašymas neatsukamas'); assert.equal(E.neudarbas1234.summary, 'Nauja');
others = [{ id: 'sv1', summary: 'Vizitas', status: 'confirmed', htmlLink: 'https://www.google.com/calendar/event?eid=x', ...span('2026-12-14 12:00', '2026-12-14 13:00') }, { id: 'sv2', summary: 'Atmestas', status: 'confirmed', attendees: [{ self: true, responseStatus: 'declined' }], ...span('2026-12-14 12:00', '2026-12-14 13:00') }];
r = post({ op: 'sync', kal: 1 }).kal; assert.deepEqual(r.map(x => [x.t, x.d, x.h || '', x.b || 0]), [['Vizitas', '2026-12-14', '12:00', 1], ['Kūčios', '2026-12-24', '', 0]]); assert.equal(post({ op: 'sync' }).kal, undefined);

// 5. Greitas įrašymas
reset(); const quick = o => ctx.doPost({ postData: { contents: JSON.stringify({ op: 'balsas', key, ...o }) } }).t;
assert.equal(quick({ key: 'x', text: 'rytoj' }), 'Raktas netinka.'); assert.equal(Object.keys(E).length, 0);
assert.equal(quick({ text: 'Rytoj penktą valandą paskambinti Jonui, primink prieš valandą' }), 'Įrašyta: Paskambinti Jonui, rytoj 17:00'); e = Object.values(E)[0]; assert.equal(e.start.dateTime, '2026-12-15T17:00:00'); assert.deepEqual([...e.reminders.overrides].map(x => x.minutes), [60, 0]);
assert.equal(quick({ text: 'po dviejų valandų išjungti orkaitę' }), 'Įrašyta: Išjungti orkaitę, šiandien 12:00', 'Vilniaus, ne serverio laikas');
assert.equal(quick({ text: 'Atlikau paskambinti Jonui.' }), 'Atlikta: Paskambinti Jonui'); assert.match(Object.values(E)[0].summary, /^✓/); assert.match(quick({ text: 'Atlikau skristi į mėnulį' }), /Neradau/);
let mime; const F = ctx.UrlFetchApp.fetch; ctx.UrlFetchApp.fetch = (u, o) => { if (o.payload) mime = JSON.parse(o.payload).contents[0].parts[1].inline_data; return F(u, o); }; plan = { 'flash-lite-latest': [200, { candidates: [{ content: { parts: [{ text: 'Nupirkti pieno' }] } }] }] };
assert.equal(quick({ audio: 'QU\nJD' }), 'Įrašyta: Nupirkti pieno'); assert.deepEqual([mime.mime_type, mime.data], ['audio/mp4', 'QUJD']); plan = {}; assert.match(quick({ audio: 'AA' }), /^Neįrašyta\. .*perkrautas/);

// 6. Spalvos
reset(); post({ op: 'sync', tasks: [W({ cat: 'd' }), W({ id: 'asmen12345', cat: 'a' }), W({ id: 'bekat12345' })] }); assert.deepEqual(['neudarbas1234', 'neuasmen12345', 'neubekat12345'].map(i => E[i].colorId), ['9', '10', undefined]);
assert.equal(quick({ text: 'Darbui: rytoj paruošti sutartį' }), 'Įrašyta: Paruošti sutartį, rytoj'); assert.equal(Object.values(E).at(-1).colorId, '9');

// google-kodas.txt turi būti sudėtas iš naujausių failų
const src = f => readFileSync(new URL(f, import.meta.url), 'utf8'); assert.equal(src('./google-kodas.txt'), src('./google.js') + '\n/* ---------- parse.js ---------- */\n' + src('./parse.js').replace(/^export /gm, ''), 'paleiskite node sudeti.mjs');
const ver = [src('./app.js').match(/parse\.js\?v=(\d+)/), src('./index.html').match(/app\.js\?v=(\d+)/), src('./index.html').match(/style\.css\?v=(\d+)/), src('./sw.js').match(/neuz-(\d+)/), ...src('./sw.js').matchAll(/\?v=(\d+)/g)].map(m => m[1]); assert.equal(new Set(ver).size, 1, 'versijos failuose nesutampa');
assert.deepEqual(logs, []);
console.log('„Google“ kodo testai gerai');
