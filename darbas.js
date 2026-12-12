/* ---------- Susirinkimai iš „Outlook“ kalendorių ---------- */
// Skaitomos paskelbtų kalendorių nuorodos. Paimamas tik pavadinimas, laikas, vieta ir prisijungimo nuoroda.
var ZONOS = { 'FLE Standard Time': 'Europe/Vilnius', 'GTB Standard Time': 'Europe/Bucharest', 'E. Europe Standard Time': 'Europe/Chisinau', 'Central European Standard Time': 'Europe/Warsaw', 'Central Europe Standard Time': 'Europe/Budapest', 'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'GMT Standard Time': 'Europe/London', 'Turkey Standard Time': 'Europe/Istanbul', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Pacific Standard Time': 'America/Los_Angeles', 'UTC': 'UTC', 'Etc/UTC': 'UTC' };
function zona(z, tz) { return ZONOS[z] || (/^(Europe|America|Asia|Africa|Australia|Atlantic|Pacific)\/\w+/.test(z || '') ? z : tz); }

function icsIvykiai(text) {
  var out = [], ev = null, skip = 0;
  text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/).forEach(function (line) {
    var m = /^([\w-]+)((?:;[^=:;]+=(?:"[^"]*"|[^;:"]*))*):(.*)$/.exec(line);
    if (!m) return;
    var name = m[1].toUpperCase(), v = m[3];
    if (name === 'BEGIN') { if (v === 'VEVENT') ev = { EXDATE: [] }; else if (ev) skip++; return; }
    if (name === 'END') { if (v === 'VEVENT') { if (ev) out.push(ev); ev = null; skip = 0; } else if (ev) skip--; return; }
    if (!ev || skip) return;
    var z = /;TZID=(?:"([^"]*)"|([^;:]*))/i.exec(m[2]), p = { v: v, z: z ? z[1] || z[2] : '' };
    if (name === 'EXDATE') v.split(',').forEach(function (x) { ev.EXDATE.push({ v: x, z: p.z }); }); else if (!ev[name]) ev[name] = p;
  });
  return out;
}
function icsTekstas(p) { return p ? p.v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim() : ''; }
// { d: diena, h: laikas, z: zona, ms, visa: ar visa diena }
function icsLaikas(p, tz) {
  var m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(p ? p.v : '');
  if (!m) return null;
  var d = m[1] + '-' + m[2] + '-' + m[3], z = m[7] ? 'UTC' : zona(p.z, tz), h = m[4] ? m[4] + ':' + m[5] : '00:00';
  return { d: d, h: h, z: z, ms: akimirka(d, h, z), visa: !m[4] };
}

// Pasikartojančio susirinkimo dienos iki nurodytos akimirkos
function kartojimas(rule, a, iki, tz) {
  var R = {}; rule.split(';').forEach(function (x) { var k = x.split('='); R[k[0].toUpperCase()] = k[1]; });
  var SAV = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], step = +R.INTERVAL || 1, start = toDate(a.d), out = [], n = 0, until = R.UNTIL ? icsLaikas({ v: R.UNTIL, z: a.z }, tz) : null;
  var days = (R.BYDAY || '').split(',').filter(Boolean).map(function (x) { var m = /^([+-]?\d+)?(\w\w)$/.exec(x); return { n: m && +m[1] || 0, w: m ? SAV.indexOf(m[2]) : -1 }; });
  var md = (R.BYMONTHDAY || '').split(',').filter(Boolean).map(Number), pos = (R.BYSETPOS || '').split(',').filter(Boolean).map(Number), mon = R.BYMONTH ? R.BYMONTH.split(',').map(Number) : null;
  var wk = R.WKST ? SAV.indexOf(R.WKST) : 1, week = function (x) { return Math.round((x - start) / DIENA) + (start.getDay() - wk + 7) % 7; };
  var inMonth = function (x) {
    var last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(), dom = x.getDate();
    if (md.length) return md.some(function (k) { return (k < 0 ? last + 1 + k : k) === dom; });
    if (!days.length) return dom === start.getDate();
    var set = []; for (var i = 1; i <= last; i++) { var w = new Date(x.getFullYear(), x.getMonth(), i).getDay(); if (days.some(function (y) { return y.w === w; })) set.push(i); }
    if (pos.length) return pos.some(function (k) { return set[k > 0 ? k - 1 : set.length + k] === dom; });
    return days.some(function (y) { if (y.w !== x.getDay()) return false; if (!y.n) return true; return y.n > 0 ? Math.ceil(dom / 7) === y.n : Math.ceil((last - dom + 1) / 7) === -y.n; });
  };
  for (var d = a.d, i = 0; i < 5000; i++, d = addDays(d, 1)) {
    var ms = akimirkaGreita(d, a, iki); if (ms > iki) break;
    var x = toDate(d), months = (x.getFullYear() - start.getFullYear()) * 12 + x.getMonth() - start.getMonth(), ok = false;
    if (R.FREQ === 'DAILY') ok = i % step === 0 && (!days.length || days.some(function (y) { return y.w === x.getDay(); }));
    else if (R.FREQ === 'WEEKLY') ok = Math.floor(week(x) / 7) % step === 0 && (days.length ? days.some(function (y) { return y.w === x.getDay(); }) : x.getDay() === start.getDay());
    else if (R.FREQ === 'MONTHLY') ok = months % step === 0 && inMonth(x);
    else if (R.FREQ === 'YEARLY') ok = (x.getFullYear() - start.getFullYear()) % step === 0 && (mon ? mon.indexOf(x.getMonth() + 1) >= 0 : x.getMonth() === start.getMonth()) && inMonth(x);
    else ok = i === 0;
    if (!ok) continue;
    if (until && (until.visa ? d > until.d : ms > until.ms)) break;
    out.push({ d: d, ms: ms });
    if (R.COUNT && ++n >= +R.COUNT) break;
  }
  return out;
}
// Tolimoms praeities dienoms tikslaus laiko nereikia – taupome „Google“ kvietimus
function akimirkaGreita(d, a, iki) {
  var apie = Date.UTC(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8)) + a.h.slice(0, 2) * 36e5;
  return apie < iki - 60 * DIENA ? apie : akimirka(d, a.h, a.z);
}

var NUOTOLINIS = /https:\/\/(?:teams\.microsoft\.com\/(?:l\/meetup-join|meet)\/|teams\.live\.com\/meet\/|(?:[\w-]+\.)?zoom\.us\/(?:j|my|w)\/|meet\.google\.com\/|[\w-]+\.webex\.com\/)[^\s<>"'\\)\]]+/i;
function nuotolineNuoroda(s) {
  s = s.replace(/https:\/\/\w+\.safelinks\.protection\.outlook\.com\/[^\s<>"]*?[?&]url=([^&\s<>"]+)[^\s<>"]*/gi, function (all, u) { try { return decodeURIComponent(u); } catch (x) { return all; } });
  var m = NUOTOLINIS.exec(s); return m ? m[0].slice(0, 600) : '';
}

// Būsimi susirinkimai: be visos dienos, „laisva“ pažymėtų ir atšauktų įrašų
function icsSusirinkimai(text, tz, now, iki) {
  var evs = icsIvykiai(text), fixed = {}, out = [];
  evs.forEach(function (ev) { var r = ev['RECURRENCE-ID'] && icsLaikas(ev['RECURRENCE-ID'], tz); if (r && ev.UID) fixed[ev.UID.v + '|' + (r.visa ? r.d : r.ms)] = 1; });
  evs.forEach(function (ev) {
    var a = icsLaikas(ev.DTSTART, tz), b = icsLaikas(ev.DTEND, tz), rec = icsLaikas(ev['RECURRENCE-ID'], tz), uid = ev.UID && ev.UID.v, title = icsTekstas(ev.SUMMARY);
    if (!a || !uid || a.visa) return;
    var len = b && b.ms > a.ms ? b.ms - a.ms : 36e5, busy = (ev['X-MICROSOFT-CDO-BUSYSTATUS'] || {}).v || '';
    if (len >= 23 * 36e5 || /^(FREE|OOF|WORKINGELSEWHERE)$/i.test(busy) || /^TRANSPARENT$/i.test((ev.TRANSP || {}).v || '')) return;
    if (/^CANCELLED$/i.test((ev.STATUS || {}).v || '') || /^(canceled|cancelled|atšaukt\S*)\s*:/i.test(title)) return;
    var loc = icsTekstas(ev.LOCATION).replace(/\s+/g, ' '), url = nuotolineNuoroda([(ev['X-MICROSOFT-SKYPETEAMSMEETINGURL'] || {}).v || '', loc, icsTekstas(ev.URL), icsTekstas(ev.DESCRIPTION)].join('\n'));
    if (/^https?:/i.test(loc)) loc = '';
    var add = function (key, ms) { if (ms + len > now && ms < iki) out.push({ k: key, t: title.slice(0, 300), s: ms, e: ms + len, loc: loc.slice(0, 200), url: url }); };
    if (!ev.RRULE || rec) { add(rec ? uid + '|' + rec.ms : uid, a.ms); return; }
    var ex = ev.EXDATE.map(function (x) { return icsLaikas(x, tz); }).filter(Boolean);
    kartojimas(ev.RRULE.v, a, iki, tz).forEach(function (o) {
      if (o.ms + len <= now || fixed[uid + '|' + o.ms] || ex.some(function (x) { return x.visa ? x.d === o.d : x.ms === o.ms; })) return;
      add(uid + '|' + o.ms, o.ms);
    });
  });
  return out.sort(function (x, y) { return x.s - y.s; });
}

function gautiIcs(u) {
  var r = UrlFetchApp.fetch(u, { muteHttpExceptions: true }), text = r.getResponseCode() === 200 ? r.getContentText() : '';
  if (!/^\s*BEGIN:VCALENDAR/.test(text)) throw new Error('Nuoroda neveikia. Patikrinkite, ar kalendorius vis dar paskelbtas.');
  return text;
}
function darboId(k) {
  return 'ms' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, k).slice(0, 12).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// Suveda darbo kalendorius su „Primink“ užduotimis. Kviečia laikmatis
function darboKvietimai() {
  var props = PropertiesService.getScriptProperties(), raw = props.getProperties(), list = JSON.parse(raw.darbas || '[]'), all = visos(raw), now = Date.now(), tz = raw.tz || 'Europe/Vilnius', nust = nustatymai(props);
  var mine = Object.keys(all).map(function (id) { return all[id]; }).filter(function (t) { return t.src; });
  if (!list.length && !mine.length) return;
  var want = {}, state = {}, out = [], kal = null;
  list.forEach(function (x) {
    try {
      var got = icsSusirinkimai(gautiIcs(x.u), tz, now, now + 30 * DIENA);
      got.forEach(function (v) { var id = darboId(v.k); v.src = x.id; if (!want[id]) want[id] = v; });
      state[x.id] = { n: got.length };
      if (got.length && got.every(function (v) { return !v.t || /^(busy|tentative|užimta\S*|neapsisprend\S*)$/i.test(v.t); })) state[x.id].e = 'Kalendorius paskelbtas be pavadinimų. Paskelbkite jį iš naujo su visa informacija.';
    } catch (e) { state[x.id] = { e: String(e && e.message || e).slice(0, 200) }; }
  });
  Object.keys(want).forEach(function (id) {
    var v = want[id], old = all[id], isig = JSON.stringify([v.t, v.s, v.e, v.loc, v.url]);
    if (old && old.isig === isig) return;
    if (!old) {
      // Tas pats susirinkimas jau gali būti kitame jūsų kalendoriuje
      if (!kal) { try { kal = kitiIvykiai(tz, now); } catch (e) { kal = []; } }
      if (kal.some(function (x) { return x.s === v.s && fold(x.t) === fold(v.t); })) return;
    }
    var day = laikas(v.s, tz, 'yyyy-MM-dd');
    out.push({ id: id, title: v.t || 'Susirinkimas', kind: 'event', date: day, base: day, time: laikas(v.s, tz, 'HH:mm'), at: null, rem: old ? old.rem : +nust.lead, rep: null, dur: Math.max(5, Math.round((v.e - v.s) / 6e4)), cat: old ? old.cat : 'd', done: 0, made: old ? old.made : now, upd: Math.max(now, old ? old.upd + 1 : 0), src: v.src, loc: v.loc, url: v.url, isig: isig });
  });
  mine.forEach(function (t) {
    if (t.del || t.done || !t.date || !t.time) return;
    var end = akimirka(t.date, t.time, tz) + (t.dur || 15) * 6e4, c = JSON.parse(JSON.stringify(t)); c.upd = Math.max(now, t.upd + 1);
    if (end <= now) { c.done = 1; c.doneAt = end; out.push(c); return; }
    var known = list.some(function (x) { return x.id === t.src; });
    if (!want[t.id] && (!known || !state[t.src].e)) { c.del = 1; c.isig = ''; out.push(c); }
  });
  // Po truputį, kad vienas paleidimas neužtruktų
  if (out.length) sinchronizuoti(out.slice(0, 25), tz, { sava: 1 });
  var s = JSON.stringify(state); if (s !== raw.darbst) props.setProperty('darbst', s);
}

// Programėlei: pavadinimai ir būsena, bet ne slaptos nuorodos
function darboSarasas(props) {
  var st = JSON.parse(props.getProperty('darbst') || '{}');
  return JSON.parse(props.getProperty('darbas') || '[]').map(function (x) { var s = st[x.id] || {}; return { id: x.id, v: x.v, n: s.n || 0, e: s.e || '' }; });
}
function darboKalendoriai(q) {
  var props = PropertiesService.getScriptProperties(), list = JSON.parse(props.getProperty('darbas') || '[]');
  if (q.del) list = list.filter(function (x) { return x.id !== q.del; });
  else {
    var u = String(q.add || '').trim().replace(/^webcal:/i, 'https:').replace(/\.html$/i, '.ics');
    if (!/^https:\/\/outlook\.(office365|office|live)\.com\/\S+\.ics$/i.test(u)) return { err: 'Čia reikia „Outlook“ ICS nuorodos. Ji prasideda https://outlook ir baigiasi .ics.' };
    if (list.some(function (x) { return x.u === u; })) return { err: 'Šis kalendorius jau prijungtas.' };
    if (list.length >= 5) return { err: 'Galima prijungti iki 5 kalendorių.' };
    gautiIcs(u);
    var d = /@([\w.-]+)\//.exec(decodeURIComponent(u));
    list.push({ id: Utilities.getUuid().slice(0, 8), u: u, v: d ? d[1] : 'Outlook' });
  }
  props.setProperty('darbas', JSON.stringify(list));
  darboKvietimai();
  return { ok: 1, darbas: darboSarasas(props) };
}
