// Прогон разбора в безголовом Chromium: node tools/run-test.mjs <видео> <упражнение> [ракурс] [heavy]
import { chromium } from '/home/nikita/.nvm/versions/node/v22.22.0/lib/node_modules/playwright/index.mjs';
const [,, file, ex = 'smith', view = 'auto', heavy = ''] = process.argv;
const port = process.env.PORT || 4100;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 900 } });
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[консоль]', m.text().slice(0, 300)); });
await p.goto(process.env.BASE || `http://127.0.0.1:${port}/`);
console.log('H264:', await p.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"')));
await p.selectOption('#ex', ex); await p.selectOption('#view', view);
if (heavy) await p.check('#heavy');
await p.setInputFiles('#file', file);
const t0 = Date.now();
await p.click('#go');
await p.waitForFunction(() => !document.getElementById('out').hidden || document.getElementById('progTitle').textContent === 'Не получилось', null, { timeout: 600000 });
console.log('время', ((Date.now() - t0) / 1000).toFixed(0), 'с');
const r = await p.evaluate(() => {
  const L = window.__fc.last; if (!L) return { err: document.getElementById('progText').textContent };
  const x = L.res;
  return { view: x.view, det: x.detected, seen: x.seen, n: x.n, clean: x.clean, warns: x.warns, cues: x.cues.map(c => c.cue + ' ' + c.count + ' / ' + c.worst.text),
    reps: x.reps.map(r => ({ t: L.frames[r.bottom].t.toFixed(1), m: Object.fromEntries(Object.entries(r.m).map(([k, v]) => [k, v == null ? null : +v.toFixed(2)])), f: r.flags.map(f => f.key) })) };
});
console.log(JSON.stringify(r, null, 1));
if (process.env.DUMP) {
  const fr = await p.evaluate(() => JSON.stringify(window.__fc.last.frames));
  (await import('fs')).writeFileSync(process.env.DUMP, fr); console.log('кадры', process.env.DUMP);
}
const out = process.env.SHOT || '/tmp/claude-1000/s/734989932154/scratchpad/shot.png';
await p.screenshot({ path: out, fullPage: true });
console.log('снимок', out);
await b.close();
