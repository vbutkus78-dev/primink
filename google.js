/**
 * Primink – jūsų asmeninis tarpininkas „Google“ paskyroje.
 * Saugo užduotis, kelia jas į jūsų kalendorių ir sinchronizuoja įrenginius.
 *
 * 1. Kairėje prie „Services“ paspauskite +, pasirinkite „Google Calendar API“ ir „Add“.
 * 2. Viršuje pasirinkite funkciją „paruosti“ ir paspauskite „Run“. Leiskite prieigą.
 *    Apačioje pasirodys jūsų raktas.
 * 3. „Deploy“ → „New deployment“ → „Web app“: Execute as – „Me“, Who has access – „Anyone“.
 * 4. Gautą nuorodą ir raktą įklijuokite programėlės nustatymuose.
 * 5. Kairėje „Triggers“ → „Add Trigger“: funkcija „kasKetvirti“, „Time-driven“,
 *    „Minutes timer“, „Every 15 minutes“. Be jo neveiks ryto apžvalga ir pakartotiniai priminimai.
 */

function paruosti() {
  if (typeof Calendar === 'undefined') throw new Error('Pirmiausia prie „Services“ pridėkite „Google Calendar API“.');
  Calendar.Events.list('primary', { maxResults: 1 });
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('raktas')) p.setProperty('raktas', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  console.log('JŪSŲ RAKTAS: ' + p.getProperty('raktas'));
}

function doGet() {
  return ContentService.createTextOutput('Primink veikia.');
}

function doPost(e) {
  var out;
  try {
    var q = JSON.parse(e.postData.contents), key = PropertiesService.getScriptProperties().getProperty('raktas');
    if (q.op === 'balsas') return ContentService.createTextOutput(!key || q.key !== key ? 'Raktas netinka.' : greitasIrasas(q));
    if (!key || q.key !== key) out = { err: 'raktas' };
    else if (q.op === 'sync') out = sinchronizuoti(q.tasks || [], q.tz, q);
    else if (q.op === 'darbas') out = darboKalendoriai(q);
    else if (q.op === 'stt') out = { text: atpazinti(q.audio) };
    else out = { err: 'nežinomas veiksmas' };
  } catch (x) {
    if (q && q.op === 'balsas') return ContentService.createTextOutput('Neįrašyta. ' + (x && x.message || x));
    out = { err: String(x && x.message || x) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Kas 15 min. paleidžia „Google“ laikmatis
function kasKetvirti() {
  var p = PropertiesService.getScriptProperties();
  try { darboKvietimai(); } catch (x) { console.log('Darbo kalendoriai: ' + x); }
  sinchronizuoti([], p.getProperty('tz'), { kal: 1 });
  p.setProperty('laikmatis', String(Date.now()));
}

var DIENA = 864e5, NUST = { day: '09:00', lead: 30, rytas: '07:30', vel: 60 };
function laikas(ms, tz, f) { return Utilities.formatDate(new Date(ms), tz, f); }
function akimirka(day, time, tz) { return Utilities.parseDate(day + ' ' + time, tz, 'yyyy-MM-dd HH:mm').getTime(); }
function nustatymai(props) {
  var n = JSON.parse(props.getProperty('nust') || '{}');
  Object.keys(NUST).forEach(function (k) { if (n[k] === undefined) n[k] = NUST[k]; });
  return n;
}
function visos(raw) {
  var all = {};
  Object.keys(raw).forEach(function (k) { if (k.indexOf('t_') === 0) all[k.slice(2)] = JSON.parse(raw[k]); });
  return all;
}

function sinchronizuoti(incoming, tz, q) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var props = PropertiesService.getScriptProperties(), raw = props.getProperties(), all = visos(raw), now = Date.now(), todo = {};
    tz = /^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+)*$/.test(tz || '') ? tz : raw.tz || 'Europe/Vilnius';
    if (raw.tz !== tz) props.setProperty('tz', tz);
    if (q && q.nust && q.nust.upd > (nustatymai(props).upd || 0)) props.setProperty('nust', JSON.stringify(q.nust));
    var nust = nustatymai(props);

    isKalendoriaus(all, props, tz, now).forEach(function (id) { todo[id] = 1; });
    incoming.slice(0, 200).forEach(function (t) {
      if (!/^[0-9a-v]{8,40}$/.test(t.id)) return;
      var old = all[t.id];
      if (old && old.upd >= t.upd) return;
      t.sig = old ? old.sig : '';
      if (old && old.vsig) t.vsig = old.vsig; else delete t.vsig;
      if (!(q && q.sava)) { if (old && old.isig) t.isig = old.isig; else delete t.isig; }
      t.title = String(t.title || '').slice(0, 300);
      all[t.id] = t;
      todo[t.id] = 1;
    });
    // Pakartojame tuos, kurių kalendorius anksčiau nepriėmė
    Object.keys(all).filter(function (id) { return all[id].ce && !todo[id]; }).slice(0, 5).forEach(function (id) { todo[id] = 1; });
    Object.keys(todo).forEach(function (id) {
      var t = all[id];
      try { iKalendoriu(t, tz); delete t.ce; } catch (x) { t.ce = String(x && x.message || x).slice(0, 200); }
    });
    Object.keys(all).forEach(function (id) {
      var t = all[id], was = t.vsig || '';
      try { priminkVel(t, tz, nust, now); } catch (x) { console.log('Pakartotinis priminimas: ' + x); }
      if (todo[id] || was !== (t.vsig || '')) props.setProperty('t_' + id, JSON.stringify(t));
    });
    var kal = null;
    if (q && q.kal) {
      try { kal = kitiIvykiai(tz, now); rytoApzvalga(all, kal, props, tz, nust, now); } catch (x) { console.log('Apžvalga: ' + x); }
    }
    var list = [];
    Object.keys(all).forEach(function (id) {
      var t = all[id];
      if ((t.del && now - t.upd > 30 * DIENA && !(t.src && t.date >= laikas(now, tz, 'yyyy-MM-dd'))) || (t.done && now - t.upd > 90 * DIENA)) { props.deleteProperty('t_' + id); return; }
      var c = JSON.parse(JSON.stringify(t)); delete c.sig; delete c.vsig; delete c.isig; list.push(c);
    });
    var out = { ok: 1, tasks: list, stt: !!raw.GEMINI, nust: nust, laikmatis: +raw.laikmatis || 0, darbas: darboSarasas(props) };
    if (kal) out.kal = kal;
    return out;
  } finally { lock.releaseLock(); }
}

function iKalendoriu(t, tz) {
  var id = 'neu' + t.id, time = t.time || t.at, day = t.base || t.date, want = !t.del && day && time;
  var sig = want ? JSON.stringify([t.title, day, time, t.dur, t.rem, t.rep, !!t.done, tz, t.cat || ''].concat(t.loc || t.url ? [t.loc || '', t.url || ''] : [])) : '';
  if (sig === (t.sig || '')) return;
  if (!want) { istrinti(id); t.sig = ''; return; }
  var ev = ivykis(id, (t.done ? '✓ ' : '') + t.title, day, time, t.dur, tz, t.done ? [] : t.rem > 0 ? [Math.min(t.rem, 40320), 0] : [0]);
  if (t.kind === 'event') ev.transparency = 'opaque';
  if (t.loc || t.url) ev.location = t.loc || t.url;
  if (t.url) ev.description = 'Prisijungti: ' + t.url + '\n\n' + ev.description;
  if (t.cat) ev.colorId = t.cat === 'd' ? '9' : '10';
  var R = { daily: 'DAILY', weekdays: 'WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' }[t.rep];
  if (R) ev.recurrence = ['RRULE:FREQ=' + R];
  irasyti(ev);
  t.sig = sig;
}
function ivykis(id, summary, day, time, dur, tz, rems) {
  var a = new Date(day + 'T' + time + ':00Z'), b = new Date(a.getTime() + (dur || 15) * 6e4);
  return {
    id: id, status: 'confirmed', summary: summary, description: 'Įrašyta programėle „Primink“',
    start: { dateTime: a.toISOString().slice(0, 19), timeZone: tz }, end: { dateTime: b.toISOString().slice(0, 19), timeZone: tz }, transparency: 'transparent',
    reminders: { useDefault: false, overrides: rems.map(function (m) { return { method: 'popup', minutes: m }; }) }
  };
}
function irasyti(ev) {
  try { Calendar.Events.update(ev, 'primary', ev.id); }
  catch (x) { if (!/not found|404/i.test(x.message)) throw x; Calendar.Events.insert(ev, 'primary'); }
}
function istrinti(id) {
  try { Calendar.Events.remove('primary', id); } catch (x) { if (!/not found|deleted|404|410/i.test(x.message)) throw x; }
}

// Kas pakeista pačiame kalendoriuje: perkelta, pervadinta ar ištrinta
function isKalendoriaus(all, props, tz, now) {
  var from = +props.getProperty('kalnuo') || 0, changed = [], token = '';
  try {
    if (from) do {
      var opt = { updatedMin: new Date(Math.max(from - 6e4, now - 20 * DIENA)).toISOString(), showDeleted: true, maxResults: 250 };
      if (token) opt.pageToken = token;
      var r = Calendar.Events.list('primary', opt);
      (r.items || []).forEach(function (ev) {
        var m = /^neu([0-9a-v]{8,40})$/.exec(ev.id), t = m && all[m[1]];
        if (!t || !t.sig || t.ce) return;
        var upd = Math.max(t.upd + 1, Date.parse(ev.updated) || 0), last = JSON.parse(t.sig);
        if (ev.status === 'cancelled') { t.del = 1; t.sig = ''; t.upd = upd; changed.push(t.id); return; }
        var allDay = !ev.start.dateTime, s = allDay ? 0 : Date.parse(ev.start.dateTime);
        var title = String(ev.summary || '').replace(/^✓\s*/, '').trim() || last[0], day = allDay ? ev.start.date : laikas(s, tz, 'yyyy-MM-dd'), time = allDay ? null : laikas(s, tz, 'HH:mm');
        var dur = allDay ? last[3] : Math.round((Date.parse(ev.end.dateTime) - s) / 6e4), durWas = last[3] || 15;
        if (title === last[0] && day === last[1] && time === last[2] && dur === durWas) return;
        t.title = title.slice(0, 300);
        if (day !== last[1]) { t.date = t.rep && t.date ? addDays(t.date, Math.round((toDate(day) - toDate(last[1])) / DIENA)) : day; t.base = day; }
        if (allDay) { t.time = null; t.at = t.at || NUST.day; }
        else if (time !== last[2]) { t.time = time; t.at = null; }
        if (!allDay && dur !== durWas) t.dur = dur;
        t.upd = upd;
        t.sig = allDay ? 'visa diena' : JSON.stringify([t.title, t.base || t.date, t.time || t.at, t.dur, last[4], last[5], last[6], last[7], last[8] || ''].concat(last.slice(9)));
        changed.push(t.id);
      });
      token = r.nextPageToken || '';
    } while (token);
    props.setProperty('kalnuo', String(now));
  } catch (x) {
    if (/updatedMin|410/i.test(String(x))) props.setProperty('kalnuo', String(now));
    console.log('Pakeitimai kalendoriuje: ' + x);
  }
  return changed;
}

// Neatlikta užduotis primenama dar kartą; vėlesnius rytus ją kartoja ryto apžvalga
function kadaVel(t, tz, nust, now) {
  var time = t.time || t.at, was = +(t.vsig || '').split('|')[0] || 0;
  if (!+nust.vel || t.del || t.done || t.kind === 'event' || !t.date || !time) return 0;
  var due = akimirka(t.date, time, tz), d = laikas(now, tz, 'yyyy-MM-dd');
  if (due > now) return 0;
  var n = due + nust.vel * 6e4, h = +laikas(n, tz, 'H');
  if (h >= 7 && h < 22 && (n > now + 18e4 || (n === was && laikas(n, tz, 'yyyy-MM-dd') === d))) return n;
  if (nust.rytas) return 0;
  var m = akimirka(d, nust.day, tz);
  return m > now + 18e4 || m === was ? m : akimirka(addDays(d, 1), nust.day, tz);
}
function priminkVel(t, tz, nust, now) {
  var n = kadaVel(t, tz, nust, now), sig = n ? n + '|' + t.title : '';
  if (sig === (t.vsig || '')) return;
  if (n) irasyti(ivykis('vel' + t.id, 'Dar neatlikta: ' + t.title, laikas(n, tz, 'yyyy-MM-dd'), laikas(n, tz, 'HH:mm'), 15, tz, [0]));
  else istrinti('vel' + t.id);
  t.vsig = sig;
}

// Kiti jūsų kalendorių įvykiai dviem savaitėms į priekį
function kitiIvykiai(tz, now) {
  var d = laikas(now, tz, 'yyyy-MM-dd'), out = [], cals = (Calendar.CalendarList.list({ minAccessRole: 'reader' }).items || []).filter(function (c) { return c.primary || c.selected; }).slice(0, 8);
  var opt = { timeMin: new Date(akimirka(d, '00:00', tz)).toISOString(), timeMax: new Date(akimirka(addDays(d, 14), '00:00', tz)).toISOString(), singleEvents: true, orderBy: 'startTime', maxResults: 100 };
  cals.forEach(function (c) {
    var items = [];
    try { items = Calendar.Events.list(c.primary ? 'primary' : c.id, opt).items || []; } catch (x) { console.log(c.id + ': ' + x); }
    items.forEach(function (ev) {
      if (ev.status === 'cancelled' || ev.eventType === 'workingLocation' || /^(neu[0-9a-v]{8,40}(_.*)?|vel[0-9a-v]{8,40}|dienos0apvalga)$/.test(ev.id)) return;
      if ((ev.attendees || []).some(function (a) { return a.self && a.responseStatus === 'declined'; })) return;
      var x = { t: String(ev.summary || 'Be pavadinimo').slice(0, 200), u: ev.htmlLink || '' };
      if (ev.start.dateTime) {
        x.s = Date.parse(ev.start.dateTime); x.e = Date.parse(ev.end.dateTime); x.d = laikas(Math.max(x.s, akimirka(d, '00:00', tz)), tz, 'yyyy-MM-dd'); x.h = laikas(x.s, tz, 'HH:mm'); x.k = laikas(x.e, tz, 'HH:mm');
        if (ev.transparency !== 'transparent') x.b = 1;
      } else { x.d = ev.start.date; x.iki = ev.end.date; }
      out.push(x);
    });
  });
  return out.slice(0, 300);
}
function dienosIvykiai(kal, d) { return kal.filter(function (x) { return x.iki ? x.d <= d && d < x.iki : x.d === d; }); }

function rytoApzvalga(all, kal, props, tz, nust, now) {
  var ID = 'dienos0apvalga', old = props.getProperty('rytsig') || '', sig = '', ev = null;
  if (nust.rytas) {
    var d = laikas(now, tz, 'yyyy-MM-dd'), at = akimirka(d, nust.rytas, tz);
    // Šiandienos apžvalga po priminimo dar lieka kalendoriuje
    if (now >= at - 12e4) { if (old && JSON.parse(old)[0] === d && now < at + 4 * 36e5) return; d = addDays(d, 1); }
    var time = function (t) { return t.time || '99'; }, open = Object.keys(all).map(function (id) { return all[id]; }).filter(function (t) { return !t.del && !t.done && t.date; });
    var day = open.filter(function (t) { return t.date === d; }).sort(function (a, b) { return time(a) < time(b) ? -1 : 1; }), late = open.filter(function (t) { return t.date < d; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }), other = dienosIvykiai(kal, d);
    var name = function (t) { return (t.time || t.h ? (t.time || t.h) + ' ' : '') + (t.title || t.t); }, few = function (a, f) { return a.slice(0, 3).map(f).join(', ') + (a.length > 3 ? ' ir dar ' + (a.length - 3) : ''); };
    var plan = day.map(name).concat(other.filter(function (x) { return x.h; }).map(name)).sort(function (a, b) { var A = /^\d\d:/.test(a), B = /^\d\d:/.test(b); return A !== B ? (A ? -1 : 1) : a < b ? -1 : 1; }), title = function (t) { return t.title; };
    if (plan.length || late.length) {
      var head = [plan.length ? 'Šiandien: ' + few(plan, String) : '', late.length ? 'Dar neatlikta: ' + few(late, title) : ''].filter(String).join('. ');
      var text = [['Šiandien', plan], ['Visą dieną', other.filter(function (x) { return x.iki; }).map(name)], ['Dar neatlikta', late.map(title)]].filter(function (g) { return g[1].length; }).map(function (g) { return g[0] + ':\n' + g[1].map(function (s) { return '• ' + s; }).join('\n'); }).join('\n\n');
      ev = ivykis(ID, head, d, nust.rytas, 15, tz, [0]); ev.description = text;
      sig = JSON.stringify([d, nust.rytas, head, text, tz]);
    }
  }
  if (sig === old) return;
  if (ev) irasyti(ev); else istrinti(ID);
  props.setProperty('rytsig', sig);
}

// Greitas įrašymas iš „iPhone“ spartaus klavišo: garsas → užduotis → trumpas atsakymas
function greitasIrasas(q) {
  var props = PropertiesService.getScriptProperties(), raw = props.getProperties(), tz = raw.tz || 'Europe/Vilnius', nust = nustatymai(props);
  var text = q.text || atpazinti(String(q.audio || '').replace(/\s/g, ''), q.mime || 'audio/mp4');
  if (!text) return 'Nieko neišgirdau. Pabandykite dar kartą.';
  var p = laikas(Date.now(), tz, 'yyyy,M,d,H,m').split(',').map(Number), now = new Date(p[0], p[1] - 1, p[2], p[3], p[4]), upd = Date.now(), said = doneSaid(text);
  if (said) {
    var all = visos(raw), t = findTask(Object.keys(all).map(function (id) { return all[id]; }), said);
    if (!t) return 'Neradau užduoties „' + said + '“.';
    var done = tickOff(t, nust.day, now); if (done.done) done.doneAt = upd; done.upd = Math.max(upd, t.upd + 1);
    sinchronizuoti([done], tz);
    return 'Atlikta: ' + t.title;
  }
  var made = parse(text, now, { lead: +nust.lead }).map(function (g, i) {
    return setWhen({ id: Utilities.getUuid().replace(/-/g, '').slice(0, 20), title: g.title, kind: g.kind, rem: g.rem, rep: g.rep, dur: g.dur, cat: g.cat, done: 0, made: upd + i, upd: upd }, g.date, g.time, nust.day, now);
  });
  if (!made.length) return 'Išgirdau „' + text + '“, bet neradau, ką įrašyti.';
  var bad = sinchronizuoti(made, tz).tasks.filter(function (t) { return t.ce && made.some(function (m) { return m.id === t.id; }); })[0];
  return 'Įrašyta: ' + made.map(function (t) { return t.title + (t.date ? ', ' + relDay(t.date, now) + (t.time ? ' ' + t.time : '') : ''); }).join('; ') + (bad ? '. Kalendorius kol kas nepriėmė, bandysiu vėl.' : '');
}

/**
 * Nebūtina: balsas „iPhone“ telefone. „Project Settings“ → „Script Properties“ pridėkite
 * savybę GEMINI su raktu iš aistudio.google.com. Įrašas siunčiamas tik į „Google Gemini“.
 */
function atpazinti(audio, mime) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI');
  if (!key) throw new Error('Nepridėtas GEMINI raktas.');
  var base = 'https://generativelanguage.googleapis.com/v1beta/', opt = { headers: { 'x-goog-api-key': key }, muteHttpExceptions: true };
  var body = { contents: [{ parts: [
    { text: 'Pažodžiui užrašyk lietuviškai, ką įraše sako arčiausiai mikrofono esantis, aiškiausiai girdimas žmogus. Nepaisyk kitų žmonių pokalbių, televizoriaus, radijo, muzikos ir triukšmo. Grąžink tik tekstą, be paaiškinimų. Jei kalbos nėra, grąžink tik ženklą -' },
    { inline_data: { mime_type: mime || 'audio/wav', data: audio } }] }], generationConfig: { temperature: 0 } };
  function call(model) {
    return UrlFetchApp.fetch(base + model + ':generateContent', { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), headers: opt.headers, muteHttpExceptions: true });
  }
  // Pirma greitasis modelis, o jei jis užimtas ar nerastas – kiti
  var queue = ['models/gemini-flash-lite-latest', 'models/gemini-flash-latest'], listed = false, d = null;
  for (var n = 0; n < 5 && !d; n++) {
    if (!queue.length && !listed) { listed = true; queue = kitiModeliai(base, opt); }
    if (!queue.length) break;
    var r = call(queue.shift()), code = r.getResponseCode(), x = {};
    try { x = JSON.parse(r.getContentText()); } catch (e) {}
    if (code === 200) d = x;
    else if ([404, 429, 500, 502, 503, 504].indexOf(code) < 0) throw new Error('Gemini: ' + ((x.error || {}).message || code));
  }
  if (!d) throw new Error('Balso atpažinimas dabar perkrautas. Pabandykite po minutės.');
  var parts = (((d.candidates || [])[0] || {}).content || {}).parts || [];
  return parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('').trim().replace(/^[\s\-–—.„“"]+$/, '');
}
function kitiModeliai(base, opt) {
  var models = JSON.parse(UrlFetchApp.fetch(base + 'models?pageSize=200', opt).getContentText()).models || [];
  return models.filter(function (m) {
    return /^models\/gemini-[\d.]+-flash(-lite)?$/.test(m.name) && (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0;
  }).map(function (m) { return m.name; }).sort(function (a, b) { return parseFloat(b.slice(14)) - parseFloat(a.slice(14)); });
}
