// Страница разбора: загрузка видео, поиск точек тела по кадрам, вывод итога.
import { FilesetResolver, PoseLandmarker } from './vendor/vision_bundle.mjs';
import { analyze, EXERCISES, CUES, VIS, SETUP_ALL } from './analyze.js?v=11';
import { schemeHTML } from './scheme.js?v=11';

const $ = id => document.getElementById(id);
const VERSION = 11;
const FPS = 15;                 // кадров в секунду для разбора
const EDGES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], [7, 11], [8, 12]];
const KEYJ = { depth: [23, 24, 25, 26], frontKnee: [23, 24, 25, 26, 27, 28], lean: [11, 12, 23, 24], heel: [29, 30, 31, 32], ecc: [], lockout: [25, 26], valgus: [25, 26, 27, 28], pelvis: [23, 24], chin: [9, 10, 15, 16], hang: [13, 14], kip: [25, 26], asym: [11, 12], dropEcc: [], elbow: [11, 12, 13, 14], swing: [11, 12, 23, 24], extend: [13, 14], curlEcc: [] };

const store = {
  get(k, d) { try { const v = localStorage.getItem('fc.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fc.' + k, JSON.stringify(v)); } catch {} },
};

let landmarker = null, landmarkerKind = null, tsBase = 0, fileUrl = null, last = null;

// ---------- настройки ----------
$('ex').value = store.get('ex', 'smith');
$('view').value = store.get('view', 'auto');
$('heavy').checked = store.get('heavy', false);
for (const id of ['ex', 'view']) $(id).addEventListener('change', () => { store.set(id, $(id).value); renderSetup(); });
// как поставить камеру — под выбранное упражнение
function renderSetup() {
  const ex = EXERCISES[$('ex').value];
  $('scheme').innerHTML = schemeHTML($('ex').value);
  $('setupList').innerHTML = ex.setup.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  $('setupAll').textContent = SETUP_ALL;
}
$('setupBox').open = store.get('setupOpen', true);
$('setupBox').addEventListener('toggle', () => store.set('setupOpen', $('setupBox').open));
$('heavy').addEventListener('change', () => store.set('heavy', $('heavy').checked));
let chosen = null; // видео из галереи или только что снятое
for (const id of ['file', 'cam']) $(id).addEventListener('change', () => {
  const f = $(id).files[0]; if (!f) return;
  chosen = f;
  $('fname').textContent = id === 'cam' ? 'Снятое видео' : f.name;
  $('go').disabled = false;
  if (id === 'cam') run().catch(err => fail(err)); // снятое — разбираем сразу
});
$('go').addEventListener('click', () => run().catch(err => fail(err)));
$('clearHist').addEventListener('click', () => { store.set('hist', []); renderHist(); });
$('saveData').addEventListener('click', () => { // точки тела по кадрам — для настройки правил, без самого видео
  if (!last) return;
  const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  const blob = new Blob([JSON.stringify({ version: VERSION, ex: last.res.exId, view: last.res.view, W: last.W, H: last.H, ua: navigator.userAgent, frames: last.frames })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `razbor-${last.res.exId}-${stamp}.json`;
  document.body.appendChild(a); a.click(); a.remove();
});

function progress(title, frac, text) {
  $('prog').hidden = false; $('progTitle').textContent = title;
  $('progBar').style.width = Math.round(frac * 100) + '%'; $('progText').textContent = text || '';
}
function fail(err) {
  console.error(err);
  progress('Не получилось', 0, String(err && err.message || err));
  $('go').disabled = false;
}

// ---------- модель ----------
async function fetchWithProgress(url, label) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Не загрузилась модель: ' + r.status);
  const total = +r.headers.get('content-length') || 0;
  const reader = r.body.getReader(); const parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    parts.push(value); got += value.length;
    progress(label, total ? got / total : 0, `${(got / 1048576).toFixed(1).replace('.', ',')} МБ${total ? ' из ' + (total / 1048576).toFixed(0) : ''}`);
  }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  return buf;
}
async function getLandmarker(kind) {
  if (landmarker && landmarkerKind === kind) return landmarker;
  if (landmarker) { landmarker.close(); landmarker = null; }
  const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
  const model = await fetchWithProgress(new URL(`./models/pose_landmarker_${kind}.task`, import.meta.url).href, 'Загрузка модели');
  progress('Запуск модели', 1, '');
  const opts = d => ({ baseOptions: { modelAssetBuffer: model, delegate: d }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { landmarker = await PoseLandmarker.createFromOptions(files, opts('GPU')); }
  catch (e) { console.warn('GPU недоступен', e); landmarker = await PoseLandmarker.createFromOptions(files, opts('CPU')); }
  landmarkerKind = kind;
  return landmarker;
}

// ---------- кадры ----------
function seek(v, t) {
  return new Promise((res, rej) => {
    const done = () => { v.removeEventListener('seeked', done); clearTimeout(to); res(); };
    const to = setTimeout(() => { v.removeEventListener('seeked', done); rej(new Error('Видео не перематывается')); }, 8000);
    v.addEventListener('seeked', done); v.currentTime = t;
  });
}
function loadVideo(v, url) {
  return new Promise((res, rej) => {
    v.onloadeddata = () => res(); v.onerror = () => rej(new Error('Браузер не открыл это видео. Попробуйте снять в формате H.264 (MP4).'));
    v.src = url; v.load();
  });
}

async function run() {
  const f = chosen; if (!f) return;
  $('go').disabled = true; $('out').hidden = true;
  const lm = await getLandmarker($('heavy').checked ? 'heavy' : 'full');
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = URL.createObjectURL(f);
  const v = $('work');
  await loadVideo(v, fileUrl);
  const W = v.videoWidth, H = v.videoHeight, dur = v.duration;
  if (!isFinite(dur) || !W) throw new Error('Не удалось прочитать длительность видео');
  const frames = [], n = Math.floor(dur * FPS);
  const t0 = performance.now();
  for (let i = 0; i <= n; i++) {
    const t = Math.min(dur - 0.001, i / FPS);
    await seek(v, t);
    tsBase += 1000 / FPS;
    const r = lm.detectForVideo(v, Math.round(tsBase));
    const p = r.landmarks && r.landmarks[0];
    const w = r.worldLandmarks && r.worldLandmarks[0]; // точки в метрах, начало — центр таза
    frames.push({ t, lm: p ? p.map(q => ({ x: q.x * W, y: q.y * H, v: q.visibility ?? 1 })) : null,
      w: p && w ? w.map(q => ({ x: q.x, y: q.y, z: q.z })) : null });
    if (i % 3 === 0) {
      const el = (performance.now() - t0) / 1000, left = el / (i + 1) * (n - i);
      progress('Разбор видео', (i + 1) / (n + 1), `Кадр ${i + 1} из ${n + 1} · осталось около ${Math.max(1, Math.round(left))} с`);
    }
  }
  const res = analyze(frames, $('ex').value, $('view').value, { W, H });
  last = { res, frames, W, H };
  await render(res, frames, W, H);
  saveHist(res);
  $('prog').hidden = true; $('go').disabled = false;
}

// ---------- рисование ----------
const WHITE = '#ffffff', GREEN = '#2fd16a', RED = '#ff3b30';
// base — цвет всего скелета, hi — точки, которые выделить красным
function drawSkeleton(ctx, lm, scale, hi = [], base = WHITE) {
  if (!lm) return;
  const vis = i => lm[i].v >= VIS;
  const sure = (a, b) => Math.min(lm[a].v, lm[b].v) >= 0.5; // уверенные точки — толще
  ctx.lineCap = 'round';
  for (const [a, b] of EDGES) {
    if (!vis(a) || !vis(b)) continue;
    const on = hi.includes(a) && hi.includes(b);
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 7 * scale;
    ctx.beginPath(); ctx.moveTo(lm[a].x, lm[a].y); ctx.lineTo(lm[b].x, lm[b].y); ctx.stroke();
    ctx.strokeStyle = on ? RED : base; ctx.lineWidth = (on ? 4.5 : 3) * scale * (sure(a, b) ? 1 : 0.55);
    ctx.beginPath(); ctx.moveTo(lm[a].x, lm[a].y); ctx.lineTo(lm[b].x, lm[b].y); ctx.stroke();
  }
  for (let i = 7; i < 33; i++) {
    if (!vis(i) || (i > 10 && i < 11)) continue;
    const on = hi.includes(i);
    ctx.fillStyle = on ? RED : base; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2 * scale;
    ctx.beginPath(); ctx.arc(lm[i].x, lm[i].y, (on ? 6 : 4) * scale, 0, 7); ctx.fill(); ctx.stroke();
  }
}
const nearest = (frames, t) => { let b = frames[0]; for (const f of frames) if (Math.abs(f.t - t) < Math.abs(b.t - t)) b = f; return b; };

async function keyframe(frames, W, H, idx, keys) {
  const v = $('work'); const f = frames[idx];
  await seek(v, f.t);
  const max = 900, k = Math.min(1, max / Math.max(W, H));
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, c.width, c.height);
  ctx.save(); ctx.scale(k, k); drawSkeleton(ctx, f.lm, 1 / k * 1.2 * Math.max(W, H) / 1000 * k, keys); ctx.restore();
  return c;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };

async function render(res, frames, W, H) {
  $('out').hidden = false;
  $('outTitle').textContent = `${EXERCISES[res.exId].name} · ${res.view === 'front' ? 'спереди' : 'сбоку'}`;
  $('nReps').textContent = res.n; $('nClean').textContent = res.clean;
  $('warns').innerHTML = res.warns.map(w => `<div class="warn">${esc(w)}</div>`).join('')
    + (res.n === 0 ? '<div class="warn">Повторения не найдены: проверьте упражнение и что всё тело в кадре.</div>' : '');

  const box = $('cues'); box.innerHTML = '';
  if (res.n && !res.cues.length) box.innerHTML = '<div class="ok">Замечаний нет — техника в пределах норм.</div>';
  $('passed').textContent = res.passed.length ? 'В норме: ' + res.passed.join(', ') + '.' : '';
  for (const c of res.cues.slice(0, 3)) {
    const d = document.createElement('div'); d.className = 'cue';
    d.innerHTML = `<div><b><span class="dot"></span>${esc(c.cue)}</b><div class="mute">${c.count} ${plural(c.count, 'повторение', 'повторения', 'повторений')} из ${res.n} (№ ${c.reps.join(', ')}). Хуже всего в № ${c.worst.i + 1}: ${esc(c.worst.text)}.</div></div>`;
    box.appendChild(d);
    const rep = res.reps[c.worst.i];
    const idx = ['ecc', 'dropEcc', 'curlEcc'].includes(c.key) ? rep.bottom : (c.key === 'hang' || c.key === 'extend') ? Math.min(frames.length - 1, rep.restB) : (c.key === 'lockout' ? rep.restA : rep.bottom);
    if (!['ecc', 'dropEcc', 'curlEcc'].includes(c.key)) { try { d.appendChild(await keyframe(frames, W, H, idx, KEYJ[c.key])); } catch (e) { console.warn('стоп-кадр', e); } }
  }

  const cols = res.columns;
  $('tbl').innerHTML = `<thead><tr><th>№</th>${cols.map(c => `<th>${esc(c[1])}</th>`).join('')}</tr></thead><tbody>`
    + res.reps.map((r, i) => {
      const say = r.flags.length ? r.flags.map(f => esc(f.text)).join('; ') : 'без замечаний';
      const note = (r.notes || []).length ? `<div class="mute">${r.notes.map(esc).join('; ')}</div>` : '';
      return `<tr class="has"><td>${r.flags.length ? '<span class="dot"></span>' : ''}${i + 1}</td>${cols.map(c => `<td>${esc(r.m[c[0]] == null ? '—' : c[2](r.m[c[0]]))}</td>`).join('')}</tr>`
        + `<tr class="fl"><td colspan="${cols.length + 1}"><span class="${r.flags.length ? '' : 'mute'}">${say}</span>${note}</td></tr>`;
    }).join('') + '</tbody>';

  drawChart(res, frames);
  const p = $('player'); p.src = fileUrl;
  p.onloadedmetadata = () => { const o = $('overlay'); o.width = p.videoWidth; o.height = p.videoHeight; paintOverlay(); };
}

function paintOverlay() {
  const p = $('player'), o = $('overlay'), ctx = o.getContext('2d');
  if (!last) return;
  ctx.clearRect(0, 0, o.width, o.height);
  const f = nearest(last.frames, p.currentTime), i = last.frames.indexOf(f);
  // внутри повторения: зелёный — без замечаний, красным — суставы с ошибкой;
  // ошибка темпа — весь скелет красный на той фазе, где она есть
  let base = WHITE, hi = [];
  const rep = last.res.reps.find(r => i >= r.restA && i <= r.restB);
  if (rep) {
    base = GREEN;
    for (const fl of rep.flags) {
      const into = fl.key === 'ecc', out = fl.key === 'dropEcc' || fl.key === 'curlEcc';
      if (into || out) { if (into ? i <= rep.bottom : i >= rep.bottom) base = RED; }
      else hi = hi.concat(KEYJ[fl.key] || []);
    }
  }
  drawSkeleton(ctx, f.lm, Math.max(o.width, o.height) / 900, hi, base);
  if (!p.paused && !p.ended) requestAnimationFrame(paintOverlay);
}
$('player').addEventListener('play', paintOverlay);
$('player').addEventListener('seeked', paintOverlay);

function drawChart(res, frames) {
  const s = $('chart');
  const key = res.mainSignal;
  const ser = key && res.signals[key] ? res.signals[key] : res.seg.norm.map(v => (v == null ? null : v * 100));
  const label = { thigh: 'Бедро к горизонтали, °', knee: 'Угол в колене, °', elbow: 'Угол в локте, °' }[key] || 'Ход движения, %';
  $('chartTitle').textContent = label;
  $('chartNote').textContent = 'Точки — рабочая точка каждого повторения; красные — с замечаниями.';
  const draw = () => {
    const Wd = s.clientWidth, Hd = s.clientHeight, pl = 40, pr = 10, pt = 10, pb = 26;
    const vals = ser.filter(v => v != null); if (!vals.length) { s.innerHTML = ''; return; }
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 1) { hi += 1; lo -= 1; }
    const T = frames[frames.length - 1].t || 1;
    const X = t => pl + (Wd - pl - pr) * t / T, Y = v => pt + (Hd - pt - pb) * (1 - (v - lo) / (hi - lo));
    let d = '', pen = false;
    ser.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(frames[i].t).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; });
    const ticks = [lo, (lo + hi) / 2, hi];
    const step = T > 40 ? 10 : 5;
    let g = ticks.map(v => `<line x1="${pl}" x2="${Wd - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${Math.round(v)}</text>`).join('');
    for (let t = 0; t <= T; t += step) g += `<text x="${X(t)}" y="${Hd - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">${t} с</text>`;
    const dots = res.reps.map(r => { const v = ser[r.bottom]; return v == null ? '' : `<circle cx="${X(frames[r.bottom].t)}" cy="${Y(v)}" r="5" fill="${r.flags.length ? 'var(--bad)' : 'var(--ink)'}"/>`; }).join('');
    s.innerHTML = g + `<path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2"/>` + dots;
  };
  if (!s._ro) { s._ro = new ResizeObserver(() => s._draw && s._draw()); s._ro.observe(s); }
  s._draw = draw; draw();
}

// ---------- история ----------
function saveHist(res) {
  const h = store.get('hist', []);
  h.unshift({ at: Date.now(), ex: res.exId, view: res.view, n: res.n, clean: res.clean, cues: res.cues.slice(0, 3).map(c => `${c.cue} (${c.count} из ${res.n})`) });
  store.set('hist', h.slice(0, 30)); renderHist();
}
function renderHist() {
  const h = store.get('hist', []);
  $('histSec').hidden = !h.length;
  $('hist').innerHTML = h.map(x => {
    const d = new Date(x.at);
    const when = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    return `<li><b>${esc(EXERCISES[x.ex]?.name || x.ex)}</b> · ${esc(when)} · ${x.n} повт., без замечаний ${x.clean}<div class="mute">${esc(x.cues.join('; ') || 'замечаний нет')}</div></li>`;
  }).join('');
}
renderHist();
renderSetup();

// для отладки в консоли
window.__fc = { get last() { return last; }, CUES };

// ---------- живой режим ----------
// Камера на странице, облегчённая модель на лету, голосовой счёт и подсказки,
// автоостановка после 8 с неподвижности, затем обычный разбор записи.
const LIVE = { stream: null, rec: null, chunks: [], frames: [], on: false, recording: false, t0: 0, lastTs: 0,
  spoken: 0, lastCheck: 0, lastRepAt: 0, wake: null, roll: null, flash: null, res: null };
// голос — заранее записанные фразы (voice/*.wav): встроенного русского голоса на многих телефонах нет
const VOICE = { ctx: null, buf: {}, queue: Promise.resolve(), loading: null };
const VOICE_KEYS = [...Array.from({ length: 20 }, (_, i) => 'count' + (i + 1)), ...Array.from({ length: 20 }, (_, i) => 'card' + (i + 1)),
  'cd1', 'start', 'done', 'rep1', 'rep2', 'rep5', 'main', 'clean', 'test', ...Object.keys(CUES)];
function voiceInit() { // только по нажатию кнопки: браузер разрешает звук после касания
  try {
    if (!VOICE.ctx) VOICE.ctx = new (window.AudioContext || window.webkitAudioContext)();
    VOICE.ctx.resume();
  } catch { return Promise.resolve(); }
  if (!VOICE.loading) VOICE.loading = Promise.all(VOICE_KEYS.map(k => fetch(`voice/${k}.wav?v=${VERSION}`)
    .then(r => r.arrayBuffer()).then(a => VOICE.ctx.decodeAudioData(a)).then(b => { VOICE.buf[k] = b; }).catch(() => {})));
  return VOICE.loading;
}
function clip(k) {
  return new Promise(res => {
    const b = VOICE.buf[k]; if (!b || !VOICE.ctx) return res();
    const src = VOICE.ctx.createBufferSource(); src.buffer = b; src.connect(VOICE.ctx.destination);
    src.onended = res; src.start(); setTimeout(res, b.duration * 1000 + 300);
  });
}
function play(keys) { VOICE.queue = VOICE.queue.then(() => keys.reduce((p, k) => p.then(() => clip(k)), Promise.resolve())); }
const liveMsg = t => { $('liveMsg').textContent = t; };

window.addEventListener('deviceorientation', e => { // наклон телефона вбок, когда он стоит вертикально
  if (e.gamma != null && e.beta != null && Math.abs(e.beta) > 45) LIVE.roll = e.gamma;
});

// вписать картинку камеры в экран без искажений
function fitStage() {
  const v = $('liveCam'), box = $('stageWrap').getBoundingClientRect();
  if (!v.videoWidth || !box.width) return;
  const k = Math.min(box.width / v.videoWidth, box.height / v.videoHeight);
  Object.assign($('stage').style, { width: v.videoWidth * k + 'px', height: v.videoHeight * k + 'px' });
}

// включить камеру: выбранную (по кругу кнопкой «Камера») или заднюю по умолчанию
async function camStart() {
  if (LIVE.stream) LIVE.stream.getTracks().forEach(t => t.stop());
  const id = store.get('camId', null);
  const video = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
  if (id) video.deviceId = { exact: id }; else video.facingMode = 'environment';
  try { LIVE.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video }); }
  catch (e) {
    if (id) { store.set('camId', null); return camStart(); }
    liveMsg('Нет доступа к камере — разрешите его в настройках браузера.'); return false;
  }
  const track = LIVE.stream.getVideoTracks()[0];
  try { const c = track.getCapabilities && track.getCapabilities(); if (c && c.zoom) await track.applyConstraints({ advanced: [{ zoom: c.zoom.min }] }); } catch {}
  const v = $('liveCam'); v.srcObject = LIVE.stream; await v.play();
  const st = track.getSettings ? track.getSettings() : {};
  $('stage').classList.toggle('mirror', st.facingMode === 'user' || /front|передн/i.test(track.label));
  fitStage();
  const o = $('camOv'); o.width = v.videoWidth; o.height = v.videoHeight;
  LIVE.cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  const i = LIVE.cams.findIndex(d => d.deviceId === st.deviceId);
  const name = /front|передн/i.test(track.label) ? 'передняя' : /back|задн|rear/i.test(track.label) ? 'задняя' : 'камера';
  $('liveInfo').textContent = `${name} ${i >= 0 ? i + 1 : '?'} из ${LIVE.cams.length} · ${v.videoWidth}×${v.videoHeight}`;
  return true;
}
async function camNext() {
  if (LIVE.recording || !LIVE.cams || LIVE.cams.length < 2) return;
  const cur = LIVE.stream && LIVE.stream.getVideoTracks()[0].getSettings().deviceId;
  const i = LIVE.cams.findIndex(d => d.deviceId === cur);
  store.set('camId', LIVE.cams[(i + 1) % LIVE.cams.length].deviceId);
  await camStart();
}

async function liveOpen() {
  $('live').hidden = false; document.body.style.overflow = 'hidden';
  liveMsg('Включаю камеру…'); $('liveCount').textContent = '';
  if (!(await camStart())) return;
  window.addEventListener('resize', fitStage);
  try { LIVE.wake = await navigator.wakeLock.request('screen'); } catch {}
  liveMsg('Загружаю модель…');
  await getLandmarker('lite');
  $('prog').hidden = true;
  LIVE.on = true; $('liveStart').disabled = false;
  requestAnimationFrame(liveLoop);
}

function liveClose() {
  LIVE.on = false; LIVE.recording = false;
  try { LIVE.rec && LIVE.rec.state !== 'inactive' && LIVE.rec.stop(); } catch {}
  if (LIVE.stream) LIVE.stream.getTracks().forEach(t => t.stop());
  LIVE.stream = null; try { LIVE.wake && LIVE.wake.release(); } catch {}
  $('live').hidden = true; document.body.style.overflow = '';
  window.removeEventListener('resize', fitStage);
}

// готов ли кадр: всё тело видно, человек не мелкий, телефон ровно
function setupCheck(lm, W, H) {
  if (!lm) return 'Встаньте в кадр';
  const ex = $('ex').value;
  const keys = ex === 'pullup' ? [0, 11, 12, 15, 16, 23, 24] : ex === 'curl' ? [0, 11, 12, 13, 14, 15, 16, 23, 24] : [0, 11, 12, 23, 24, 25, 26, 27, 28];
  if (keys.some(i => lm[i].v < VIS || lm[i].x < 0 || lm[i].x > W || lm[i].y < 0 || lm[i].y > H)) return 'Встаньте целиком в кадр';
  const ys = keys.map(i => lm[i].y), h = (Math.max(...ys) - Math.min(...ys)) / H;
  if (h < 0.4) return 'Подойдите ближе или приблизьте камеру';
  if (h > 0.92) return 'Отойдите дальше';
  if (LIVE.roll != null && Math.abs(LIVE.roll) > 5) return `Телефон наклонён на ${Math.round(Math.abs(LIVE.roll))}° — поставьте ровнее`;
  return null;
}

function liveLoop() {
  if (!LIVE.on) return;
  const v = $('liveCam'), o = $('camOv'), ctx = o.getContext('2d');
  if (v.readyState >= 2 && landmarker) {
    const ts = Math.max(LIVE.lastTs + 1, performance.now()); LIVE.lastTs = ts;
    const r = landmarker.detectForVideo(v, ts);
    const W = v.videoWidth, H = v.videoHeight, p = r.landmarks && r.landmarks[0], w = r.worldLandmarks && r.worldLandmarks[0];
    const lm = p ? p.map(q => ({ x: q.x * W, y: q.y * H, v: q.visibility ?? 1 })) : null;
    ctx.clearRect(0, 0, o.width, o.height);
    let base = WHITE, hi = [];
    if (LIVE.recording) {
      const t = (performance.now() - LIVE.t0) / 1000;
      LIVE.frames.push({ t, lm, w: p && w ? w.map(q => ({ x: q.x, y: q.y, z: q.z })) : null });
      base = GREEN;
      if (LIVE.flash && performance.now() < LIVE.flash.until) { hi = LIVE.flash.joints; if (LIVE.flash.all) base = RED; }
      if (performance.now() - LIVE.lastCheck > 500) { LIVE.lastCheck = performance.now(); liveAnalyze(W, H); }
    } else if (!LIVE.counting) {
      const bad = setupCheck(lm, W, H);
      liveMsg(bad || 'Готово — нажмите «Старт»'); base = bad ? WHITE : GREEN;
    }
    drawSkeleton(ctx, lm, Math.max(W, H) / 900, hi, base);
  }
  requestAnimationFrame(liveLoop);
}

// разбор накопленных кадров: новые повторения — счёт и подсказка; долго стоит — стоп
function liveAnalyze(W, H) {
  const fr = LIVE.frames;
  const res = analyze(fr, $('ex').value, $('view').value, { W, H });
  LIVE.res = res;
  for (let i = LIVE.spoken; i < res.n; i++) {
    const rep = res.reps[i], n = i + 1;
    const worst = rep.flags.slice().sort((a, b) => CUES[b.key].w - CUES[a.key].w)[0];
    play([...(n <= 20 ? ['count' + n] : []), ...(worst ? [worst.key] : [])]);
    if (worst) {
      const into = worst.key === 'ecc', all = into || worst.key === 'dropEcc' || worst.key === 'curlEcc';
      LIVE.flash = { until: performance.now() + 1500, joints: KEYJ[worst.key] || [], all };
      liveMsg(CUES[worst.key].cue);
    } else liveMsg('Хорошо');
    LIVE.spoken = n; LIVE.lastRepAt = performance.now();
  }
  $('liveCount').textContent = String(LIVE.spoken);
  // неподвижность последние 8 с: таз и кисти почти не двигаются (или человека нет)
  const now = fr.length ? fr[fr.length - 1].t : 0, win = fr.filter(f => f.t > now - 8);
  if (now < 8 || !LIVE.spoken) return;
  const seen = win.filter(f => f.lm);
  let still = seen.length < win.length * 0.3;
  if (!still) {
    const tor = Math.abs(seen[0].lm[11].y - seen[0].lm[23].y) || 1;
    const rng = i => { const ys = seen.map(f => f.lm[i].y); return (Math.max(...ys) - Math.min(...ys)) / tor; };
    still = Math.max(rng(23), rng(24), rng(15), rng(16)) < 0.25;
  }
  if (still && performance.now() - LIVE.lastRepAt > 8000) liveStop();
}

async function liveStart() {
  if (!LIVE.on || LIVE.recording || LIVE.counting) return;
  LIVE.counting = true; $('liveStart').disabled = true;
  await voiceInit();
  for (let k = 5; k >= 1; k--) { liveMsg(`Старт через ${k}`); play([k === 1 ? 'cd1' : 'card' + k]); await new Promise(r => setTimeout(r, 1000)); }
  LIVE.counting = false;
  play(['start']); liveMsg('Идёт подход');
  LIVE.frames = []; LIVE.spoken = 0; LIVE.lastRepAt = performance.now(); LIVE.chunks = [];
  const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  try {
    LIVE.rec = new MediaRecorder(LIVE.stream, type ? { mimeType: type } : undefined);
    LIVE.rec.ondataavailable = e => e.data.size && LIVE.chunks.push(e.data);
    LIVE.rec.start(1000);
  } catch { LIVE.rec = null; }
  LIVE.t0 = performance.now(); LIVE.recording = true; $('liveStop').disabled = false;
}

async function liveStop() {
  if (!LIVE.recording) return;
  LIVE.recording = false; $('liveStop').disabled = true;
  const v = $('liveCam'), W = v.videoWidth, H = v.videoHeight;
  const res = analyze(LIVE.frames, $('ex').value, $('view').value, { W, H });
  play(['done', ...(res.n >= 1 && res.n <= 20 ? ['card' + res.n, plural(res.n, 'rep1', 'rep2', 'rep5')] : []), ...(res.cues[0] ? ['main', res.cues[0].key] : ['clean'])]);
  let blob = null;
  if (LIVE.rec) {
    blob = await new Promise(r => { LIVE.rec.onstop = () => r(new Blob(LIVE.chunks, { type: LIVE.rec.mimeType })); LIVE.rec.stop(); });
  }
  const frames = LIVE.frames;
  liveClose();
  if (blob) { // запись — для стоп-кадров, видео со скелетом и точного разбора
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = URL.createObjectURL(blob);
    chosen = new File([blob], 'Живой подход.' + (blob.type.includes('mp4') ? 'mp4' : 'webm'), { type: blob.type });
    $('fname').textContent = 'Живой подход — можно разобрать точнее';
    $('go').disabled = false;
    try { await loadVideo($('work'), fileUrl); } catch {}
  }
  last = { res, frames, W, H };
  await render(res, frames, W, H);
  saveHist(res);
  $('out').scrollIntoView({ behavior: 'smooth' });
}

$('liveBtn').addEventListener('click', () => liveOpen().catch(e => liveMsg(String(e.message || e))));
$('liveClose').addEventListener('click', liveClose);
$('liveCamBtn').addEventListener('click', () => camNext());
$('liveStart').addEventListener('click', () => liveStart());
$('liveSound').addEventListener('click', () => voiceInit().then(() => play(['test'])));
$('liveStop').addEventListener('click', () => liveStop());
