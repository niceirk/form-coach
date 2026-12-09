// Сравнение плоского и объёмного расчёта углов приседа: node tools/cmp3d.mjs <frames.json>
import fs from 'fs';
import { analyze, EXERCISES, makeGeo, detectView } from '../web/analyze.js';
const fr = JSON.parse(fs.readFileSync(process.argv[2]));
const flat = analyze(fr, 'smith', 'side');
const G = makeGeo(fr, true, 0);
const vol = EXERCISES.smith.run(fr, 'side', G);
console.log('вертикаль в объёме', Object.values(G.up).map(v => v.toFixed(2)).join(' '));
console.log('№  бедро: плоско → объём   колено   наклон');
flat.reps.forEach((r, i) => { const v = vol.reps[i]?.m || {}; const f = r.m;
  console.log(String(i + 1).padEnd(3), `${f.thigh?.toFixed(0)} → ${v.thigh?.toFixed(0)}`.padEnd(22), `${f.knee?.toFixed(0)} → ${v.knee?.toFixed(0)}`.padEnd(9), `${f.lean?.toFixed(0)} → ${v.lean?.toFixed(0)}`); });
