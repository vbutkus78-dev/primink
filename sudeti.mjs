// Iš google.js, darbas.js ir parse.js sudeda google-kodas.txt – vieną failą, kurį žmogus įklijuoja į „Apps Script“
import { readFileSync, writeFileSync } from 'node:fs';
const r = f => readFileSync(new URL(f, import.meta.url), 'utf8');
writeFileSync(new URL('google-kodas.txt', import.meta.url), r('google.js') + '\n' + r('darbas.js') + '\n/* ---------- parse.js ---------- */\n' + r('parse.js').replace(/^export /gm, ''));
