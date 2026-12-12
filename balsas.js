/* Balso skyrimas pačiame įrenginyje: palieka šeimininko žodžius, nutildo kitus balsus ir tylesnį foną.
 * Garsas – Float32Array, 16 kHz. Niekas niekur nesiunčiama. */
const R = 16000, N = 512, H = 160, M = 24, C = 13;
const cos = Array.from({ length: N }, (_, i) => Math.cos(2 * Math.PI * i / N)), sin = Array.from({ length: N }, (_, i) => Math.sin(2 * Math.PI * i / N)), win = cos.map(c => .5 - .5 * c);
const rev = Array.from({ length: N }, (_, i) => { let r = 0; for (let b = N >> 1, x = i; b; b >>= 1, x >>= 1) if (x & 1) r |= b; return r; });
function power(x, at) {
  const re = new Float64Array(N), im = new Float64Array(N), P = new Float64Array(N / 2 + 1);
  for (let i = 0; i < N; i++) re[rev[i]] = (x[at + i] || 0) * win[i];
  for (let n = 2; n <= N; n *= 2) for (let i = 0; i < N; i += n) for (let j = 0; j < n / 2; j++) {
    const c = cos[j * N / n], s = -sin[j * N / n], a = i + j, b = a + n / 2, tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
    re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
  }
  for (let i = 0; i <= N / 2; i++) P[i] = re[i] * re[i] + im[i] * im[i];
  return P;
}
const mel = f => 2595 * Math.log10(1 + f / 700), hz = m => 700 * (10 ** (m / 2595) - 1);
const edge = Array.from({ length: M + 2 }, (_, i) => hz(mel(100) + (mel(7000) - mel(100)) * i / (M + 1)) * N / R);
const bank = Array.from({ length: M }, (_, m) => { const o = []; for (let i = Math.ceil(edge[m]); i < edge[m + 2]; i++) o.push([i, i < edge[m + 1] ? (i - edge[m]) / (edge[m + 1] - edge[m]) : (edge[m + 2] - i) / (edge[m + 2] - edge[m + 1])]); return o; });
const med = (a, q = .5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
// Balso aukštis (Hz) arba 0, kai kadras neskambus
function pitch(x, at) {
  const L = 800, lo = 40, hi = 250, s = new Float64Array(L); let m = 0;
  for (let i = 0; i < L; i++) m += s[i] = x[at - 144 + i] || 0; m /= L; for (let i = 0; i < L; i++) s[i] -= m;
  const c = new Float64Array(hi + 1); let best = 0;
  for (let l = lo; l <= hi; l++) { let a = 0, b = 0, d = 0; for (let i = 0; i + l < L; i++) { a += s[i] * s[i + l]; b += s[i] * s[i]; d += s[i + l] * s[i + l]; } c[l] = a / Math.sqrt(b * d + 1e-12); if (c[l] > best) best = c[l]; }
  if (best < .6) return 0;
  for (let l = lo + 1; l < hi; l++) if (c[l] > .88 * best && c[l] >= c[l - 1] && c[l] >= c[l + 1]) return R / l;
  return 0;
}
function kadrai(x) {
  const n = Math.max(0, Math.floor((x.length - N) / H) + 1), P = [], db = new Float64Array(n);
  for (let k = 0; k < n; k++) { const p = power(x, k * H); P.push(bank.map(b => b.reduce((a, [i, w]) => a + p[i] * w, 0))); let e = 0; for (let i = 0; i < N; i++) e += x[k * H + i] ** 2; db[k] = 10 * Math.log10(e / N + 1e-10); }
  return { n, db, P, f: new Float64Array(n).fill(-1), tyla: n ? med(db, .1) : -100, garsu: n ? med(db, .95) : -100, fonas: Array.from({ length: M }, (_, m) => n ? med(P.map(p => p[m]), .1) : 0) };
}
// Skambūs ir pakankamai garsūs kadrai bei jų garsumas
function skambus(x, K, from, to) {
  const top = med(K.db.slice(from, to), .95), at = [];
  for (let k = from; k < to; k++) { if (K.db[k] < top - 18) continue; if (K.f[k] < 0) K.f[k] = pitch(x, k * H); if (K.f[k]) at.push(k); }
  return { at, g: at.length ? at.reduce((s, k) => s + K.P[k].reduce((a, v) => a + v, 0), 0) / at.length : 1 };
}
// Aukštis ir tembras. slopa – kito įrašo fonas: pridėjus jį abiem pusėms, triukšmas nebeiškreipia palyginimo
function pozymiai(K, { at, g }, slopa) {
  const c = at.map(k => { const L = K.P[k].map((v, m) => Math.log(v / g + slopa[m] + 1e-5)), v = []; for (let j = 1; j < C; j++) { let s = 0; for (let m = 0; m < M; m++) s += L[m] * Math.cos(Math.PI * j * (m + .5) / M); v.push(s * Math.sqrt(2 / M)); } return v; });
  const mean = Array.from({ length: C - 1 }, (_, j) => c.reduce((a, v) => a + v[j], 0) / c.length);
  return { f0: med(at.map(k => Math.log2(K.f[k]))), mean, sd: mean.map((m, j) => Math.sqrt(c.reduce((a, v) => a + (v[j] - m) ** 2, 0) / c.length)) };
}
// Kuo mažiau, tuo panašesni balsai; null – per mažai kalbos, kad būtų galima spręsti
export function skirtumas(A, B, from = 0, to = B.K.n) {
  const a = A.s ||= skambus(A.x, A.K, 0, A.K.n), b = skambus(B.x, B.K, from, to);
  if (a.at.length < 60 || b.at.length < 15) return null;
  const p = pozymiai(A.K, a, B.K.fonas.map(v => v / b.g)), q = pozymiai(B.K, b, A.K.fonas.map(v => v / a.g));
  return { f: Math.abs(p.f0 - q.f0), t: Math.sqrt(p.mean.reduce((s, m, j) => s + (m - q.mean[j]) ** 2 / ((p.sd[j] ** 2 + q.sd[j] ** 2) / 2 + .1), 0) / p.mean.length), n: b.at.length };
}
export const balsas = x => ({ x, K: kadrai(x) });
// Kiek sekundžių skambios kalbos yra įraše
export const kiekKalbos = A => (A.s ||= skambus(A.x, A.K, 0, A.K.n)).at.length / 100;
// Kalbos gabalai tarp pauzių: [nuo, iki) kadrais
function gabalai(K) {
  const on = Math.max(K.tyla + 7, K.garsu - 30), out = []; let st = -1, last = -1;
  const add = (a, b) => { // ilgą kalbą be pauzių dalija tyliausioje vietoje, nes kalbantysis gali pasikeisti ir be pauzės
    if (b - a <= 280) { if (b - a >= 12) out.push([a, b]); return; }
    let c = a + 100; for (let k = c; k <= Math.min(b - 80, a + 260); k++) if (K.db[k] < K.db[c]) c = k;
    add(a, c); add(c, b);
  };
  for (let k = 0; k <= K.n; k++) { if (k < K.n && K.db[k] > on) { if (st < 0) st = k; last = k; } else if (st >= 0 && (k === K.n || k - last > 18)) { add(st, last + 1); st = -1; } }
  return out;
}
/* Iš įrašo palieka tik šeimininko balsą. Neaiškūs gabalai paliekami: geriau užrašyti per daug, negu prarasti užduotį.
 * Grąžina { x } – išvalytą garsą arba null, jei šeimininkas nekalbėjo; kiti – kiek gabalų nutildyta */
export function tikMano(x, pavyzdys) {
  const A = pavyzdys.K ? pavyzdys : balsas(pavyzdys), B = balsas(x), g = gabalai(B.K).map(([a, b]) => { const s = skirtumas(A, B, a, b); return { a, b, s: s && s.t + s.f, n: s ? s.n : 0, db: med(B.K.db.slice(a, b), .8) }; });
  const sp = g.filter(r => r.s != null); if (!sp.length) return { x, kiti: 0, g };
  const best = Math.min(...sp.filter(r => r.n >= 30).map(r => r.s), 9), mine = sp.find(r => r.s === best);
  for (const r of sp) r.ne = r.s > (r.n >= 60 ? .85 : 1) || best < .5 && r.s > .6 && r.s > best + .25 && r.n >= 30 || mine && r.s > .5 && r.db < mine.db - 15;
  g.forEach((r, i) => { if (r.s == null) { const near = sp.reduce((p, q) => Math.abs(g.indexOf(q) - i) < Math.abs(g.indexOf(p) - i) ? q : p); r.ne = near.ne; } });
  const kiti = g.filter(r => r.ne).length; if (!kiti) return { x, kiti, g }; if (kiti === g.length) return { x: null, kiti, g };
  const out = new Float32Array(x.length); let end = 0;
  g.forEach((r, i) => { if (r.ne) return; const lo = i ? Math.max(g[i - 1].b, r.a - 20) : r.a - 20, hi = i + 1 < g.length ? Math.min(g[i + 1].a, r.b + 20) : r.b + 20; for (let k = Math.max(0, lo * H, end); k < Math.min(x.length, hi * H + N); k++) out[k] = x[k]; end = Math.min(x.length, hi * H + N); });
  return { x: out, kiti, g };
}
