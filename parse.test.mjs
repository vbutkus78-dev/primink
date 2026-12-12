import { parse, nextDate, doneSaid, findTask, setWhen, tickOff, relDay } from './parse.js';
const now = new Date(2026, 11, 12, 14, 0); // šeštadienis
const T = [
 ['Primink man rytoj penktą valandą vakaro paskambinti Jonui', 'Paskambinti Jonui|2026-12-13|17:00'],
 ['rytoj 15 val. nupirkti pieno', 'Nupirkti pieno|2026-12-13|15:00'],
 ['rytoj 15:30 susitikimas su treneriu primink prieš valandą', 'Susitikimas su treneriu|2026-12-13|15:30|60'],
 ['pirmadienį pusę šeštos pasiimti vaikus', 'Pasiimti vaikus|2026-12-14|17:30'],
 ['kitą trečiadienį 10 valandą posėdis savivaldybėje', 'Posėdis savivaldybėje|2026-12-16|10:00|30'],
 ['gruodžio 20 dieną 18 valandą koncertas Telšiuose', 'Koncertas Telšiuose|2026-12-20|18:00|30'],
 ['gruodžio dvidešimt penktą sveikinti šeimą', 'Sveikinti šeimą|2026-12-25|'],
 ['sausio 5 d. sumokėti mokesčius', 'Sumokėti mokesčius|2027-01-05|'],
 ['po dviejų valandų išjungti orkaitę', 'Išjungti orkaitę|2026-12-12|16:00'],
 ['po valandos paskambinti mamai', 'Paskambinti mamai|2026-12-12|15:00'],
 ['po pusvalandžio išeiti', 'Išeiti|2026-12-12|14:30'],
 ['po savaitės patikrinti sąskaitą', 'Patikrinti sąskaitą|2026-12-19|'],
 ['šiandien vakare palaistyti gėles', 'Palaistyti gėles|2026-12-12|19:00'],
 ['šiandien 7 valandą treniruotė', 'Treniruotė|2026-12-12|19:00|30'],
 ['9 valandą ryto išgerti vaistus', 'Išgerti vaistus|2026-12-13|09:00'],
 ['nupirkti duonos', 'Nupirkti duonos||'],
 ['Reikia iki penktadienio parengti ataskaitą', 'Parengti ataskaitą|2026-12-18|'],
 ['kiekvieną pirmadienį 9 val. komandos pasitarimas', 'Komandos pasitarimas|2026-12-14|09:00|30|weekly'],
 ['kasdien 8 valandą ryto gerti vitaminus', 'Gerti vitaminus|2026-12-13|08:00|0|daily'],
 ['kiekvieno mėnesio 15 dieną sumokėti nuomą', 'Sumokėti nuomą|2026-12-15||0|monthly'],
 ['nuo 10 iki 12 valandos rytoj susitikimas su rėmėjais', 'Susitikimas su rėmėjais|2026-12-13|10:00|30'],
 ['be penkiolikos šešios poryt išvykti į Vilnių', 'Išvykti į Vilnių|2026-12-14|17:45'],
 ['rytoj trečią paskambinti buhalterei', 'Paskambinti buhalterei|2026-12-13|15:00'],
 ['rytoj perskaityti trečią skyrių', 'Perskaityti trečią skyrių|2026-12-13|'],
 ['Nepamiršti rytoj po pietų nuvežti automobilį į servisą', 'Nuvežti automobilį į servisą|2026-12-13|15:00'],
 ['Primink, kad antradienį 14 val. turiu vizitą pas gydytoją', 'Vizitą pas gydytoją|2026-12-15|14:00|30'],
 ['vakare 8 valandą paskambinti broliui', 'Paskambinti broliui|2026-12-12|20:00'],
 ['po treniruotės išplauti aprangą', 'Po treniruotės išplauti aprangą||'],
 ['penktadienį 19.30 rungtynės su Žalgiriu', 'Rungtynės su Žalgiriu|2026-12-18|19:30|30'],
 ['primink prieš 2 dienas gruodžio 24 dieną Kūčios', 'Kūčios|2026-12-24||2880'],
 ['po pietų 3 valandą rytoj interviu', 'Interviu|2026-12-13|15:00|30'],
 ['15 valandą 30 minučių rytoj pasiimti siuntą', 'Pasiimti siuntą|2026-12-13|15:30'],
 ['šeštadienį pirtis', 'Pirtis|2026-12-19|'],
 ['penktadienį 10:00 posėdis. Primink prieš valandą', 'Posėdis|2026-12-18|10:00|60'],
 ['Rytoj penkta valanda paskambinti Jonui.', 'Paskambinti Jonui|2026-12-13|17:00'],
 ['savaitgalį sutvarkyti garažą', 'Sutvarkyti garažą|2026-12-12|'],
 ['2026-12-31 23:00 fejerverkai', 'Fejerverkai|2026-12-31|23:00'],
 ['nupirkti 3 kg bulvių rytoj', 'Nupirkti 3 kg bulvių|2026-12-13|'],
 ['Rytoj dešimtą valandą ryto pasirašyti sutartį su Petru', 'Pasirašyti sutartį su Petru|2026-12-13|10:00'],
 ['Įrašyk į kalendorių rytoj 12 val pietūs su Ona', 'Pietūs su Ona|2026-12-13|12:00'],
];
const M = [
 ['rytoj nupirkti pieno ir dar paskambinti Jonui', ['Nupirkti pieno|2026-12-13|', 'Paskambinti Jonui|2026-12-13|']],
 ['Nupirkti pieno. Rytoj 10 val. vizitas pas gydytoją. Sumokėti už elektrą', ['Nupirkti pieno||', 'Vizitas pas gydytoją|2026-12-13|10:00', 'Sumokėti už elektrą||']],
 ['Rytoj 10 val. Paskambinti Jonui', ['Paskambinti Jonui|2026-12-13|10:00']],
];
// Kategorijos
const K = [
 ['Darbui: rytoj 10 val. paskambinti tiekėjui', 'Paskambinti tiekėjui|d|2026-12-13'], ['darbo reikalas paruošti ataskaitą iki penktadienio', 'Paruošti ataskaitą|d|2026-12-18'],
 ['Rytoj darbui paruošti sutartį', 'Paruošti sutartį|d|2026-12-13'], ['pridėk prie darbo užduočių peržiūrėti sąmatą', 'Peržiūrėti sąmatą|d|'],
 ['Asmeninis reikalas, pirmadienį pasiimti siuntą', 'Pasiimti siuntą|a|2026-12-14'], ['asmeniškai nupirkti dovaną', 'Nupirkti dovaną|a|'], ['nupirkti dovaną prie asmeninių', 'Nupirkti dovaną|a|'],
 ['Darbas: peržiūrėti laiškus', 'Peržiūrėti laiškus|d|'], ['Darbui. Paskambinti Jonui rytoj', 'Paskambinti Jonui|d|2026-12-13'],
 ['rytoj nueiti į darbą anksčiau', 'Nueiti į darbą anksčiau||2026-12-13'], ['pasiruošti darbui', 'Pasiruošti darbui||'], ['užbaigti darbo sutartį', 'Užbaigti darbo sutartį||'], ['asmens dokumentus pasiimti', 'Asmens dokumentus pasiimti||'],
];
let bad = 0;
for (const [q, w] of K) { const r = parse(q, now), g = r.map(x => [x.title, x.cat || '', x.date || ''].join('|')).join(' // '); if (g !== w) { bad++; console.log('✗', q, '\n   laukta', w, '\n   gauta ', g); } }
const eq = (a, b, m) => { if (a !== b) { bad++; console.log('✗', m, a, b); } };
eq(doneSaid('Atlikau paskambinti Jonui.'), 'paskambinti Jonui', 'doneSaid'); eq(doneSaid('Rytoj atlikau'), null, 'doneSaid null');
const L = [{ id: 1, title: 'Paskambinti Jonui', date: '2026-12-20' }, { id: 2, title: 'Paskambinti Jonui', date: '2026-12-13' }, { id: 3, title: 'Nupirkti pieno', done: 1 }];
eq(findTask(L, 'paskambinti Jonui')?.id, 2, 'findTask artimiausia'); eq(findTask(L, 'nupirkti pieno'), null, 'findTask atliktos neima');
eq(setWhen({}, '2026-12-12', '', '09:00', now).at, '15:00', 'setWhen šiandien'); eq(setWhen({}, '2026-12-13', '', '08:30', now).at, '08:30', 'setWhen rytoj');
eq(tickOff({ date: '2026-12-10', base: '2026-12-10', rep: 'daily' }, '09:00', now).date, '2026-12-13', 'tickOff serija'); eq(tickOff({ date: '2026-12-10' }, '09:00', now).done, 1, 'tickOff');
eq(relDay('2026-12-13', now), 'rytoj', 'relDay');
const s = (r, n) => r ? [r.title, r.date || '', r.time || '', r.rem, r.rep].slice(0, n).join('|') : String(r);
for (const [q, w] of T) { const r = parse(q, now), g = s(r[0], w.split('|').length); if (g !== w || r.length !== 1) { bad++; console.log('✗', q, '\n   laukta', w, '\n   gauta ', r.map(x => s(x, 5)).join(' // ')); } }
for (const [q, w] of M) { const g = parse(q, now).map((x, i) => s(x, 3)); if (g.join() !== w.join()) { bad++; console.log('✗', q, '\n  ', g); } }
const nd = [[['2026-12-12','2026-12-12','daily','2026-12-12'],'2026-12-13'],[['2026-12-11','2026-12-11','weekdays','2026-12-12'],'2026-12-14'],[['2027-01-31','2027-01-31','monthly','2027-01-31'],'2027-03-31'],[['2026-11-30','2026-11-30','weekly','2026-12-12'],'2026-12-14']];
for (const [a, w] of nd) if (nextDate(...a) !== w) { bad++; console.log('✗ nextDate', a, nextDate(...a)); }
console.log(bad ? `${bad} nepavyko` : `Visi ${T.length + M.length + K.length + nd.length + 9} testai gerai`);
process.exit(bad ? 1 : 0);
