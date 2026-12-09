// Имитация живого режима на сохранённых кадрах: когда звучит счёт и когда автостоп
import fs from 'fs';
import { analyze, CUES } from '../web/analyze.js';
const [,, f, ex = 'smith', W = 720, H = 1280] = process.argv;
const all = JSON.parse(fs.readFileSync(f));
let spoken = 0, lastRepAt = 0, last = -1;
for (let i = 0; i < all.length; i++) {
  const t = all[i].t; if (t - last < 0.5) continue; last = t;
  const fr = all.slice(0, i + 1), res = analyze(fr, ex, 'auto', { W: +W, H: +H });
  for (let k = spoken; k < res.n; k++) {
    const w = res.reps[k].flags.slice().sort((a, b) => CUES[b.key].w - CUES[a.key].w)[0];
    console.log(`${t.toFixed(1)} с: «${k + 1}${w ? ', ' + CUES[w.key].say : ''}» (низ был в ${fr[res.reps[k].bottom].t.toFixed(1)} с)`);
    spoken = k + 1; lastRepAt = t;
  }
  if (spoken < res.n) {} 
  const win = fr.filter(x => x.t > t - 8), seen = win.filter(x => x.lm);
  if (t >= 8 && spoken) {
    let still = seen.length < win.length * 0.3;
    if (!still) { const tor = Math.abs(seen[0].lm[11].y - seen[0].lm[23].y) || 1; const rng = j => { const ys = seen.map(x => x.lm[j].y); return (Math.max(...ys) - Math.min(...ys)) / tor; }; still = Math.max(rng(23), rng(24), rng(15), rng(16)) < 0.25; }
    if (still && t - lastRepAt > 8) { console.log(`${t.toFixed(1)} с: автостоп`); break; }
  }
}
console.log('итого объявлено', spoken);
