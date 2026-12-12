// Paleidžia google-kodas.txt su netikromis „Google“ paslaugomis
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const P = {}, E = {}; let down = false, writes = 0;
const nf = () => { throw new Error('API call failed: Not Found'); };
const ctx = vm.createContext({ console: { log() {} }, JSON, Date,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => P[k] ?? null, setProperty: (k, v) => { assert.equal(typeof v, 'string'); P[k] = v; }, deleteProperty: k => delete P[k], getProperties: () => ({ ...P }) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { getUuid: () => crypto.randomUUID() },
  ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
  Calendar: { Events: { list() {}, update(e, c, id) { if (down) throw new Error('Backend error'); if (!E[id]) nf(); writes++; E[id] = e; }, insert(e) { if (down) throw new Error('Backend error'); writes++; E[e.id] = e; }, remove(c, id) { if (!E[id] || E[id].status === 'cancelled') throw new Error('Resource has been deleted'); writes++; E[id] = { status: 'cancelled' }; } } } });
vm.runInContext(readFileSync(new URL('./google-kodas.txt', import.meta.url), 'utf8'), ctx);
ctx.paruosti(); const key = P.raktas; assert.equal(key.length, 64);
const post = o => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ key, tz: 'Europe/Vilnius', ...o }) } }).t);
const T = (o = {}) => ({ id: 'abcdefgh12', title: 'Posėdis', kind: 'event', date: '2026-12-18', base: '2026-12-18', time: '23:50', at: null, rem: 60, rep: null, dur: 60, done: 0, upd: Date.now(), ...o });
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
console.log('„Google“ kodo testai gerai');
