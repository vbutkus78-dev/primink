// Paleidžia google-kodas.txt su netikromis „Google“ paslaugomis
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
const P = {}, E = {}; let down = false, writes = 0;
const nf = () => { throw new Error('API call failed: Not Found'); };
process.env.TZ = 'America/New_York'; // serverio laiko juosta tyčia kita
let clock = Date.parse('2026-12-14T08:00:00Z'); // pirmadienis, 10:00 Vilniuje
class FD extends Date { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } }
const VNO = (ms, tz = 'Europe/Vilnius') => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(+ms)).map(p => [p.type, p.value]));
const fmt = (d, tz, f) => { const p = VNO(d); return { 'yyyy-MM-dd': `${p.year}-${p.month}-${p.day}`, 'HH:mm': `${p.hour}:${p.minute}`, H: String(+p.hour), 'yyyy,M,d,H,m': [p.year, +p.month, +p.day, +p.hour, +p.minute].join() }[f] ?? assert.fail('formatas ' + f); };
const off = (ms, tz) => { const p = VNO(ms, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 6e4) * 6e4; };
const pd = (s, tz = 'Europe/Vilnius') => { const u = Date.parse(s.replace(' ', 'T') + ':00Z'); assert.ok(u, 'data ' + s); return new Date(u - off(u - off(u, tz), tz)); };
const ISO = ms => { const p = VNO(ms); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00+02:00`; };
const stamp = e => ({ ...e, updated: new Date(clock).toISOString() });
let others = [], logs = [];
const full = e => !e.start?.dateTime || /[+Z]/.test(e.start.dateTime) ? e : { ...e, start: { dateTime: e.start.dateTime + '+02:00' }, end: { dateTime: e.end.dateTime + '+02:00' } };
const ctx = vm.createContext({ console: { log: m => logs.push(m) }, JSON, Date: FD,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => P[k] ?? null, setProperty: (k, v) => { assert.equal(typeof v, 'string'); assert.ok(v.length < 9000); P[k] = v; }, deleteProperty: k => delete P[k], getProperties: () => ({ ...P }) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { getUuid: () => crypto.randomUUID(), formatDate: fmt, parseDate: (s, tz, f) => { assert.equal(f, 'yyyy-MM-dd HH:mm'); return pd(s, tz); }, DigestAlgorithm: { SHA_256: 1 }, computeDigest: (a, v) => [...createHash('sha256').update(v).digest()].map(b => b > 127 ? b - 256 : b) },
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
// Brūkšnys reiškia, kad kalbos nebuvo
assert.equal(stt({ 'flash-lite-latest': [200, { candidates: [{ content: { parts: [{ text: ' - ' }] } }] }] }).text, '');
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

// 7. Susirinkimai iš „Outlook“ kalendorių
const ics = (...ev) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VTIMEZONE', 'TZID:FLE Standard Time', 'BEGIN:STANDARD', 'DTSTART:16010101T040000', 'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10', 'END:STANDARD', 'END:VTIMEZONE', ...ev.map(e => ['BEGIN:VEVENT', ...(Array.isArray(e) ? e : Object.entries(e).map(([k, v]) => /^DT(START|END)$/.test(k) && !/Z$/.test(v) ? `${k};TZID=FLE Standard Time:${v}` : `${k}:${v}`)), 'BEGIN:VALARM', 'DESCRIPTION:REMINDER', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT'].join('\r\n')), 'END:VCALENDAR'].join('\r\n');
const M = (o = {}) => ({ UID: 'u1', SUMMARY: 'Tarybos posėdis', DTSTART: '20261216T100000', DTEND: '20261216T113000', 'X-MICROSOFT-CDO-BUSYSTATUS': 'BUSY', ...o });
const LF = 'https://outlook.office365.com/owa/calendar/abc@klubas.lt/def/calendar.ics', LT = 'https://outlook.office365.com/owa/calendar/xyz@centras.lt/def/calendar.ics', web = {};
const F7 = ctx.UrlFetchApp.fetch; ctx.UrlFetchApp.fetch = (u, o) => /^https:\/\/outlook/.test(u) ? { getResponseCode: () => web[u] ? 200 : 404, getContentText: () => web[u] || 'nėra' } : F7(u, o);
const mt = () => post({ op: 'sync' }).tasks.filter(t => t.src && !t.del).map(t => [t.title, t.date, t.time, t.dur]), one = n => post({ op: 'sync' }).tasks.find(t => t.title === n && !t.del), starts = x => [...ctx.icsSusirinkimai(ics(x), 'Europe/Vilnius', clock, clock + 30 * 864e5)].map(v => fmt(v.s, '', 'yyyy-MM-dd') + ' ' + fmt(v.s, '', 'HH:mm'));
reset(); assert.match(post({ op: 'darbas', add: 'https://blogas.lt/calendar.ics' }).err, /Outlook/); assert.match(post({ op: 'darbas', add: 'https://outlook.office365.com.blogas.lt/a/calendar.ics' }).err, /Outlook/); assert.match(post({ op: 'darbas', add: LF }).err, /neveikia/); assert.equal(P.darbas, undefined);
web[LF] = ics(M({ LOCATION: 'Salė 2\\, Telšiai' }), M({ UID: 'u2', SUMMARY: 'Teams pokalbis', DTSTART: '20261217T120000Z', DTEND: '20261217T123000Z', LOCATION: 'Microsoft Teams Meeting', DESCRIPTION: 'Prisijunkite\\n<https://teams.microsoft.com/l/meetup-join/19%3ameeting_A\r\n B%40thread.v2/0?context=%7b%22Tid%22%7d>\\nSlaptas tekstas' }),
  M({ UID: 'u3', SUMMARY: 'TERMINAS: sumokėti', DTSTART: '20261218T000000', DTEND: '20261219T000000', 'X-MICROSOFT-CDO-BUSYSTATUS': 'FREE' }), M({ UID: 'u4', SUMMARY: 'Canceled: Aptarimas' }), M({ UID: 'u5', SUMMARY: 'Praėjęs', DTSTART: '20261210T100000', DTEND: '20261210T110000' }), M({ UID: 'u6', SUMMARY: 'Tolimas', DTSTART: '20270301T100000', DTEND: '20270301T110000' }), ['UID:u7', 'SUMMARY:Atostogos', 'DTSTART;VALUE=DATE:20261220', 'DTEND;VALUE=DATE:20261222']);
r = post({ op: 'darbas', add: 'webcal://' + LF.slice(8).replace('.ics', '.html') }); assert.deepEqual(r.darbas.map(x => [x.v, x.n, x.e]), [['klubas.lt', 2, '']]); assert.ok(!JSON.stringify(r).includes('calendar/abc')); assert.ok(!JSON.stringify(post({ op: 'sync' })).includes('calendar/abc'), 'slapta nuoroda programėlei nerodoma');
assert.deepEqual(mt(), [['Tarybos posėdis', '2026-12-16', '10:00', 90], ['Teams pokalbis', '2026-12-17', '14:00', 30]]);
let g = one('Teams pokalbis'); assert.equal(g.url, 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_AB%40thread.v2/0?context=%7b%22Tid%22%7d'); assert.equal(g.isig, undefined); assert.ok(!JSON.stringify(P).includes('Slaptas'), 'laiško teksto nesaugo');
e = E['neu' + one('Tarybos posėdis').id]; assert.deepEqual([e.location, e.colorId, e.transparency, [...e.reminders.overrides].map(x => x.minutes).join()], ['Salė 2, Telšiai', '9', 'opaque', '30,0']); assert.match(E['neu' + g.id].description, /^Prisijungti: https:\/\/teams/);
w1 = writes; clock += 9e5; tick(); tick(); assert.ok(writes - w1 <= 1, 'be pakeitimų nieko neperrašo'); assert.match(live('dienos0apvalga')?.summary || '', /^$/);
// perkeltas, pervadintas, atšauktas
web[LF] = ics(M({ SUMMARY: 'Tarybos posėdis (naujas laikas)', DTSTART: '20261216T150000', DTEND: '20261216T160000' })); clock += 9e5; tick(); assert.deepEqual(mt(), [['Tarybos posėdis (naujas laikas)', '2026-12-16', '15:00', 60]]); assert.equal(live('neu' + g.id), null);
// nuoroda laikinai neveikia – susirinkimai lieka
const keep = web[LF]; web[LF] = ''; clock += 9e5; tick(); assert.equal(mt().length, 1); assert.match(post({ op: 'sync' }).darbas[0].e, /neveikia/); web[LF] = keep; clock += 9e5; tick(); assert.equal(post({ op: 'sync' }).darbas[0].e, '');
// ištrintas programėlėje nebegrįžta, programėlės pakeitimas neprarandamas
g = one('Tarybos posėdis (naujas laikas)'); clock += 6e4; post({ op: 'sync', tasks: [{ ...g, rem: 60, upd: clock }] }); clock += 9e5; tick(); assert.equal(one(g.title).rem, 60); clock += 6e4; post({ op: 'sync', tasks: [{ ...g, del: 1, upd: clock }] }); clock += 9e5; tick(); assert.equal(mt().length, 0);
// tas pats susirinkimas abiejuose kalendoriuose – vienas įrašas; jau esantis „Google“ kalendoriuje nedubliuojamas
web[LF] = web[LT] = ics(M({ UID: 'b1', SUMMARY: 'Bendras' }), M({ UID: 'b2', SUMMARY: 'Jau yra', DTSTART: '20261215T090000', DTEND: '20261215T100000' })); others = [{ id: 'g1', summary: 'Jau yra', status: 'confirmed', ...span('2026-12-15 09:00', '2026-12-15 10:00') }];
assert.equal(post({ op: 'darbas', add: LT }).darbas.length, 2); assert.deepEqual(mt().map(x => x[0]), ['Bendras']); assert.match(post({ op: 'darbas', add: LT }).err, /jau prijungtas/);
// praėjęs pažymimas pats, atjungus kalendorių būsimi dingsta
for (const x of post({ op: 'sync' }).darbas) if (x.v === 'klubas.lt') post({ op: 'darbas', del: x.id }); clock += 9e5; tick(); assert.equal(mt().length, 1, 'lieka iš kito kalendoriaus');
at('2026-12-16 11:45'); tick(); g = post({ op: 'sync' }).tasks.find(t => t.title === 'Bendras'); assert.equal(g.done, 1); assert.ok(!/Bendras/.test(live('dienos0apvalga')?.summary || '')); assert.equal(live('vel' + g.id), null);
reset(); web[LT] = ics(M()); post({ op: 'darbas', add: LT }); assert.equal(mt().length, 1); post({ op: 'darbas', del: post({ op: 'sync' }).darbas[0].id }); assert.equal(mt().length, 0); assert.equal(Object.values(E).filter(e => e.status !== 'cancelled' && /^neu/.test(e.id)).length, 0);
web[LT] = ics(M({ SUMMARY: 'Busy' })); assert.match(post({ op: 'darbas', add: LT }).darbas[0].e, /be pavadinimų/);
// pasikartojimai
clock = Date.parse('2026-12-14T08:00:00Z'); const R = (rule, st = '20260105T090000', more = {}) => starts(M({ DTSTART: st, DTEND: st.slice(0, 9) + '100000', RRULE: rule, ...more }));
assert.deepEqual(R('FREQ=WEEKLY;BYDAY=WE;INTERVAL=2;WKST=MO', '20261202T090000'), ['2026-12-16 09:00', '2026-12-30 09:00', '2027-01-13 09:00']);
assert.deepEqual(R('FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261222T070000Z'), ['2026-12-15 09:00', '2026-12-17 09:00', '2026-12-22 09:00']);
assert.deepEqual(R('FREQ=WEEKLY;COUNT=3;BYDAY=WE', '20261209T090000').length, 2, 'COUNT skaičiuoja ir praėjusius');
assert.deepEqual(R('FREQ=MONTHLY;BYDAY=3TH'), ['2026-12-17 09:00']); assert.deepEqual(R('FREQ=MONTHLY;BYDAY=-1FR'), ['2026-12-25 09:00']); assert.deepEqual(R('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'), ['2026-12-31 09:00']); assert.deepEqual(R('FREQ=MONTHLY;BYMONTHDAY=5'), ['2027-01-05 09:00']);
assert.deepEqual(R('FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=20', '20201220T090000'), ['2026-12-20 09:00']); assert.equal(R('FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR', '20261214T150000').length, 22);
const wk = { UID: 'w', SUMMARY: 'Savaitinis', RRULE: 'FREQ=WEEKLY;BYDAY=MO', DTSTART: '20261207T140000', DTEND: '20261207T150000', 'EXDATE;TZID=FLE Standard Time': '20261221T140000' };
assert.deepEqual([...ctx.icsSusirinkimai(ics(wk, { UID: 'w', SUMMARY: 'Savaitinis (perkeltas)', 'RECURRENCE-ID;TZID=FLE Standard Time': '20261228T140000', DTSTART: '20261229T160000', DTEND: '20261229T170000' }), 'Europe/Vilnius', clock, clock + 25 * 864e5)].map(v => v.t + ' ' + fmt(v.s, '', 'yyyy-MM-dd')), ['Savaitinis 2026-12-14', 'Savaitinis (perkeltas) 2026-12-29', 'Savaitinis 2027-01-04']);
assert.deepEqual(starts(['UID:z', 'SUMMARY:Berlynas', 'DTSTART;TZID="W. Europe Standard Time":20261216T100000', 'DTEND;TZID="W. Europe Standard Time":20261216T110000']), ['2026-12-16 11:00']);
assert.equal(ctx.nuotolineNuoroda('x https://eur03.safelinks.protection.outlook.com/ap/t-59584e83/?url=https%3A%2F%2Fteams.microsoft.com%2Fl%2Fmeetup-join%2Fabc&data=05 y'), 'https://teams.microsoft.com/l/meetup-join/abc'); assert.equal(ctx.nuotolineNuoroda('https://us02web.zoom.us/j/123?pwd=a.'), 'https://us02web.zoom.us/j/123?pwd=a.'); assert.equal(ctx.nuotolineNuoroda('https://teams.microsoft.com.blogas.lt/l/meetup-join/x'), '');
logs = logs.filter(x => !/Nuoroda/.test(x));

// google-kodas.txt turi būti sudėtas iš naujausių failų
const src = f => readFileSync(new URL(f, import.meta.url), 'utf8'); assert.equal(src('./google-kodas.txt'), src('./google.js') + '\n' + src('./darbas.js') + '\n/* ---------- parse.js ---------- */\n' + src('./parse.js').replace(/^export /gm, ''), 'paleiskite node sudeti.mjs');
const ver = [src('./app.js').match(/parse\.js\?v=(\d+)/), src('./app.js').match(/balsas\.js\?v=(\d+)/), src('./index.html').match(/app\.js\?v=(\d+)/), src('./index.html').match(/style\.css\?v=(\d+)/), src('./sw.js').match(/neuz-(\d+)/), ...src('./sw.js').matchAll(/\?v=(\d+)/g)].map(m => m[1]); assert.equal(new Set(ver).size, 1, 'versijos failuose nesutampa');
assert.deepEqual(logs, []);
console.log('„Google“ kodo testai gerai');
