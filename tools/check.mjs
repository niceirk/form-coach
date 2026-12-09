// Проверка подсчёта повторений на сохранённых записях (testdata, не в git): node tools/check.mjs
import fs from 'fs';
import { analyze } from '../web/analyze.js';
const cases = [['testdata/wiki1.frames.json', 'smith', 2], ['testdata/smith1.frames.json', 'smith', 7]];
let bad = 0;
for (const [f, ex, want] of cases) {
  if (!fs.existsSync(f)) { console.log('нет записи', f); continue; }
  const n = analyze(JSON.parse(fs.readFileSync(f)), ex, 'auto').n;
  console.log(n === want ? 'ок ' : 'ОШИБКА', f, 'повторений', n, 'ожидалось', want); if (n !== want) bad++;
}
process.exit(bad ? 1 : 0);
