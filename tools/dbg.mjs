// Отладка разбора по сохранённым кадрам: node tools/dbg.mjs <frames.json> <упражнение> [ракурс]
import fs from 'fs';
import { analyze } from '../web/analyze.js';
const [,, f, ex = 'smith', view = 'auto'] = process.argv;
const frames = JSON.parse(fs.readFileSync(f));
const r = analyze(frames, ex, view);
if (process.env.SIG) { // ряд таза по времени
  const hip = frames.map(fr => fr.lm ? ((fr.lm[23].y + fr.lm[24].y) / 2).toFixed(0) + (fr.lm[23].v < .5 ? '?' : '') : '-');
  for (let i = 0; i < frames.length; i += 5) console.log(frames[i].t.toFixed(1), hip[i], r.seg.norm[i]?.toFixed(2));
}
console.log(JSON.stringify({ view: r.view, det: r.detected, n: r.n, warns: r.warns, cues: r.cues.map(c => c.cue + ' ' + c.count), reps: r.reps.map(x => ({ t: frames[x.bottom].t, into: x.into, out: x.out, m: x.m, f: x.flags.map(q => q.key) })) }, null, 0));
