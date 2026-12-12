// Du dirbtiniai balsai: skirtingas aukštis ir tembras
import assert from 'assert';
import { balsas, tikMano, kiekKalbos } from './balsas.js';
const R = 16000; let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
function kalba(f0, form, sek) {
  const x = new Float32Array(sek * R); let ph = 0; const st = form.map(() => [0, 0]);
  for (let i = 0; i < x.length; i++) {
    const t = i / R, vow = Math.floor(t * 5) % 3, f = f0 * (1 + .08 * Math.sin(t * 4)); ph += f / R; let e = rnd() * .02; if (ph >= 1) { ph -= 1; e += 1; }
    form.forEach((F, j) => { const w = 2 * Math.PI * F * [1, .75, 1.2][(vow + j) % 3] / R, r = .97, y = e + 2 * r * Math.cos(w) * st[j][0] - r * r * st[j][1]; st[j][1] = st[j][0]; st[j][0] = y; x[i] += y * .02 * Math.min(1, 6 * Math.abs(Math.sin(t * 8))); });
  }
  return x;
}
const sujungti = (...d) => { const x = new Float32Array(d.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of d) { x.set(p, o); o += p.length; } return x.map(v => v + rnd() * .002); };
const tyla = new Float32Array(R * .5), as = s => kalba(115, [600, 1300, 2500], s), kitas = s => kalba(215, [850, 1900, 3300], s), my = balsas(sujungti(tyla, as(6), tyla));
const en = (x, a, b) => x.slice(a * R, b * R).reduce((s, v) => s + v * v, 0);
assert.ok(kiekKalbos(my) > 3);
const vien = tikMano(sujungti(tyla, as(2), tyla), my); assert.equal(vien.kiti, 0);
const du = sujungti(tyla, as(2), tyla, kitas(2), tyla), r = tikMano(du, my);
assert.ok(en(r.x, .5, 2.5) > .95 * en(du, .5, 2.5), 'šeimininko žodžiai lieka'); assert.ok(en(r.x, 3.2, 4.8) < .02 * en(du, 3.2, 4.8), 'svetimi nutildomi');
assert.equal(tikMano(sujungti(tyla, kitas(2), tyla), my).x, null);
assert.equal(tikMano(new Float32Array(R), my).kiti, 0); assert.equal(tikMano(new Float32Array(100), my).kiti, 0);
console.log('balsas: gerai');
