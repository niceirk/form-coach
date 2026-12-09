// Разбор подхода: сигналы из точек тела, выделение повторений, правила техники.
// Вход: кадры {t (с), lm: [{x, y, v}] в пикселях | null}. Чистые функции, без DOM.

export const P = {
  nose: 0, earL: 7, earR: 8, mouthL: 9, mouthR: 10,
  shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16,
  hipL: 23, hipR: 24, knL: 25, knR: 26, anL: 27, anR: 28,
  heelL: 29, heelR: 30, toeL: 31, toeR: 32,
};

const VIS = 0.5; // ниже — точку считаем невидимой
const DEG = 180 / Math.PI;

// ---------- геометрия ----------
const pt = (lm, k) => { const p = lm && lm[P[k]]; return p && p.v >= VIS ? p : null; };
const all = (...a) => a.every(Boolean);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// угол в точке b между лучами b→a и b→c
export function angle3(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const cos = (v1x * v2x + v1y * v2y) / (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * DEG;
}
// отклонение отрезка from→to от вертикали «вверх», 0…180
const fromUp = (from, to) => Math.atan2(Math.abs(to.x - from.x), from.y - to.y) * DEG;
// наклон линии к горизонтали, 0…90
const tilt = (a, b) => { const d = Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x)) * DEG; return d; };

// ---------- ряды ----------
function series(frames, fn) { return frames.map(f => (f.lm ? fn(f.lm) : null)); }

// заполнить короткие пропуски, убрать выбросы, сгладить
export function clean(vals, maxGap = 6) {
  const n = vals.length, out = vals.slice();
  let i = 0;
  while (i < n) {
    if (out[i] != null) { i++; continue; }
    let j = i; while (j < n && out[j] == null) j++;
    const a = i - 1, b = j;
    if (a >= 0 && b < n && j - i <= maxGap)
      for (let k = i; k < j; k++) out[k] = out[a] + (out[b] - out[a]) * (k - a) / (b - a);
    i = j;
  }
  const med = out.map((v, k) => {
    if (v == null) return null;
    const w = [out[k - 1], v, out[k + 1]].filter(x => x != null).sort((p, q) => p - q);
    return w[Math.floor(w.length / 2)];
  });
  return med.map((v, k) => {
    if (v == null) return null;
    let s = 0, c = 0;
    for (let d = -2; d <= 2; d++) { const x = med[k + d]; if (x != null) { s += x; c++; } }
    return s / c;
  });
}
const sig = (frames, fn) => clean(series(frames, fn));

function pct(vals, p) {
  const a = vals.filter(v => v != null).sort((x, y) => x - y);
  if (!a.length) return null;
  return a[Math.min(a.length - 1, Math.max(0, Math.round((a.length - 1) * p)))];
}
const median = v => pct(v, 0.5);
const at = (s, i) => (i >= 0 && i < s.length ? s[i] : null);
function around(s, i, r, pick) { // экстремум ряда в окне ±r кадров
  const w = []; for (let k = i - r; k <= i + r; k++) { const v = at(s, k); if (v != null) w.push(v); }
  return w.length ? pick(...w) : null;
}
function inRange(s, a, b, pick) {
  const w = []; for (let k = Math.max(0, a); k <= Math.min(s.length - 1, b); k++) if (s[k] != null) w.push(s[k]);
  return w.length ? pick(...w) : null;
}

// ---------- повторения ----------
// d: ряд, где больше — ближе к рабочей точке (низ приседа, верх подтягивания).
// Повторение — пик, от которого ряд и до и после уходит вниз хотя бы на minRange.
// Уровень покоя считается рядом с каждым пиком (окно win с), поэтому подход к стойкам
// и уход из кадра в начале и в конце видео не мешают.
export function segmentReps(d, t, minRange, win = 3) {
  const ext = [];
  let mx = -Infinity, mn = Infinity, mxi = -1, mni = -1, lookMax = true;
  d.forEach((v, i) => {
    if (v == null) return;
    if (v > mx) { mx = v; mxi = i; }
    if (v < mn) { mn = v; mni = i; }
    if (lookMax && v < mx - minRange) {
      if (!ext.length && mni >= 0 && mni < mxi && mx - d[mni] >= minRange) ext.push({ i: mni, max: false }); // покой в начале видео
      ext.push({ i: mxi, max: true }); mn = v; mni = i; lookMax = false;
    }
    else if (!lookMax && v > mn + minRange) { ext.push({ i: mni, max: false }); mx = v; mxi = i; lookMax = true; }
  });
  if (!lookMax && mni >= 0) ext.push({ i: mni, max: false }); // спад после последнего пика
  const dt = t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) : 1 / 15;
  const W = Math.round(win / dt);
  const minIn = (a, b) => { let k = -1; for (let i = Math.max(0, a); i <= Math.min(d.length - 1, b); i++) if (d[i] != null && (k < 0 || d[i] < d[k])) k = i; return k; };
  const reps = [];
  for (let e = 1; e < ext.length - 1; e++) {
    if (!ext[e].max || ext[e - 1].max || ext[e + 1].max) continue;
    const p = ext[e].i, a = ext[e - 1].i, b = ext[e + 1].i;
    const la = minIn(Math.max(a, p - W), p), rb = minIn(p, Math.min(b, p + W));
    const top = d[p], L = d[la], R = d[rb];
    if (top - L < minRange * 0.7 || top - R < minRange * 0.7) continue;
    if (Math.abs(L - R) > 0.5 * (top - Math.max(L, R))) continue; // покой до и после разный — это не повторение, а вход в кадр или уход
    const lvl = (base, f) => base + (top - base) * f;
    let i10 = p; while (i10 > la && !(d[i10] != null && d[i10] <= lvl(L, 0.1))) i10--;
    let i90 = i10; while (i90 < p && !(d[i90] != null && d[i90] >= lvl(L, 0.9))) i90++;
    let j10 = p; while (j10 < rb && !(d[j10] != null && d[j10] <= lvl(R, 0.1))) j10++;
    let j90 = j10; while (j90 > p && !(d[j90] != null && d[j90] >= lvl(R, 0.9))) j90--;
    reps.push({ start: i10, bottom: p, end: j10, restA: i10, restB: j10, into: t[i90] - t[i10], out: t[j10] - t[j90], rest: (L + R) / 2 });
  }
  // общая шкала 0…1 для графика и поиска кадров покоя
  const lo = reps.length ? median(reps.map(r => r.rest)) : pct(d, 0.05);
  const hi = reps.length ? median(reps.map(r => d[r.bottom])) : pct(d, 0.95);
  const norm = d.map(v => (v == null || hi == null || hi - lo <= 0 ? null : (v - lo) / (hi - lo)));
  return { reps, norm };
}

// ---------- ракурс ----------
export function detectView(frames) {
  const r = series(frames, lm => {
    const a = pt(lm, 'shL'), b = pt(lm, 'shR'), c = pt(lm, 'hipL'), d = pt(lm, 'hipR');
    if (!all(a, b, c, d)) return null;
    const torso = dist(mid(a, b), mid(c, d));
    return torso ? (Math.abs(a.x - b.x) + Math.abs(c.x - d.x)) / 2 / torso : null;
  });
  const m = median(r);
  if (m == null) return { view: 'side', ratio: null };
  return { view: m < 0.28 ? 'side' : m > 0.45 ? 'front' : 'angle', ratio: m };
}

// ближняя к камере сторона — лучше видна
function nearSide(frames) {
  let L = 0, R = 0;
  for (const f of frames) if (f.lm) for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) {
    L += f.lm[P[k + 'L']].v; R += f.lm[P[k + 'R']].v;
  }
  return L >= R ? 'L' : 'R';
}

const fmt = (x, d = 0) => (x == null ? '—' : x.toFixed(d).replace('.', ','));
const sec = x => fmt(x, 1) + ' с';

// ---------- упражнения ----------
// Пороги — стартовые, подстраиваются по записям. key — вид ошибки, w — вес для сортировки.
export const EXERCISES = {
  smith: { name: 'Присед в Смите', views: ['side', 'front'], run: squatLike('smith') },
  bulgarian: { name: 'Болгарские приседания', views: ['side', 'front'], run: squatLike('bulgarian') },
  pullup: { name: 'Подтягивания', views: ['front'], run: pullup },
  curl: { name: 'Сгибания с гантелями', views: ['side'], run: curl },
};

export const CUES = {
  depth: { w: 3, cue: 'Садись глубже', unit: 'бедро выше параллели' },
  frontKnee: { w: 3, cue: 'Опускайся ниже', unit: 'угол в колене передней ноги' },
  lean: { w: 2, cue: 'Держи корпус ровнее', unit: 'наклон корпуса' },
  heel: { w: 2, cue: 'Не отрывай пятку', unit: 'пятка поднимается' },
  ecc: { w: 1, cue: 'Опускайся медленнее', unit: 'опускание' },
  lockout: { w: 1, cue: 'Разгибайся до конца вверху', unit: 'колени не выпрямлены' },
  valgus: { w: 3, cue: 'Не своди колени внутрь', unit: 'колени внутрь' },
  pelvis: { w: 1, cue: 'Держи таз ровно', unit: 'перекос таза' },
  chin: { w: 3, cue: 'Тянись подбородком выше перекладины', unit: 'не хватает высоты' },
  hang: { w: 2, cue: 'Выпрямляй руки внизу', unit: 'угол в локте внизу' },
  kip: { w: 2, cue: 'Не помогай ногами', unit: 'колени подтягиваются' },
  asym: { w: 2, cue: 'Тяни ровно обеими руками', unit: 'перекос плеч' },
  dropEcc: { w: 1, cue: 'Опускайся подконтрольно', unit: 'опускание' },
  elbow: { w: 3, cue: 'Держи локоть у корпуса', unit: 'локоть уходит вперёд' },
  swing: { w: 3, cue: 'Не раскачивай корпус', unit: 'раскачка корпуса' },
  extend: { w: 2, cue: 'Разгибай руку внизу до конца', unit: 'угол в локте внизу' },
  curlEcc: { w: 1, cue: 'Опускай гантель медленнее', unit: 'опускание' },
};

function squatLike(kind) {
  return (frames, view) => {
    const t = frames.map(f => f.t);
    const torso = median(series(frames, lm => {
      const a = pt(lm, 'shL') || pt(lm, 'shR'), b = pt(lm, 'hipL') || pt(lm, 'hipR');
      return all(a, b) ? dist(a, b) : null;
    })) || 1;
    const hipY = sig(frames, lm => {
      const a = pt(lm, 'hipL'), b = pt(lm, 'hipR');
      return a && b ? (a.y + b.y) / 2 : (a || b)?.y ?? null;
    });
    const seg = segmentReps(hipY, t, 0.2 * torso);
    const s = nearSide(frames);
    const J = k => k + s;
    // передняя нога в болгарском — та, чья лодыжка ниже в кадре
    let F = s;
    if (kind === 'bulgarian') {
      const dy = median(series(frames, lm => {
        const a = pt(lm, 'anL'), b = pt(lm, 'anR'); return all(a, b) ? a.y - b.y : null;
      }));
      F = dy != null && dy < 0 ? 'R' : 'L';
    }
    const S = {}; const out = { seg, signals: S, side: s, front: F };

    if (view !== 'front') {
      const side = kind === 'bulgarian' ? F : s;
      const hip = 'hip' + side, kn = 'kn' + side, an = 'an' + side;
      S.thigh = sig(frames, lm => { // бедро к горизонтали: + выше параллели
        const h = pt(lm, hip), k = pt(lm, kn);
        return all(h, k) ? Math.atan2(k.y - h.y, Math.abs(k.x - h.x)) * DEG : null;
      });
      S.knee = sig(frames, lm => { const h = pt(lm, hip), k = pt(lm, kn), a = pt(lm, an); return all(h, k, a) ? angle3(h, k, a) : null; });
      S.lean = sig(frames, lm => { const h = pt(lm, J('hip')), sh = pt(lm, J('sh')); return all(h, sh) ? fromUp(h, sh) : null; });
      S.heel = sig(frames, lm => {
        const he = pt(lm, 'heel' + side), to = pt(lm, 'toe' + side), k = pt(lm, kn), a = pt(lm, an);
        return all(he, to, k, a) ? (to.y - he.y) / dist(k, a) : null;
      });
    } else {
      S.kneeRatio = sig(frames, lm => {
        const a = pt(lm, 'knL'), b = pt(lm, 'knR'), c = pt(lm, 'anL'), d = pt(lm, 'anR');
        return all(a, b, c, d) && Math.abs(c.x - d.x) > 1 ? Math.abs(a.x - b.x) / Math.abs(c.x - d.x) : null;
      });
      S.valgus = sig(frames, lm => { // уход колена передней ноги внутрь от линии таз–стопа
        const h = pt(lm, 'hip' + F), k = pt(lm, 'kn' + F), a = pt(lm, 'an' + F), o = pt(lm, 'hip' + (F === 'L' ? 'R' : 'L'));
        if (!all(h, k, a, o) || Math.abs(a.y - h.y) < 1) return null;
        const xl = h.x + (a.x - h.x) * (k.y - h.y) / (a.y - h.y);
        return (k.x - xl) * Math.sign(o.x - h.x) / (dist(h, k) + dist(k, a));
      });
      S.pelvis = sig(frames, lm => { const a = pt(lm, 'hipL'), b = pt(lm, 'hipR'); return all(a, b) ? tilt(a, b) : null; });
    }
    const restMed = (sr) => median(sr.filter((_, i) => seg.norm[i] != null && seg.norm[i] < 0.2));
    const heelBase = S.heel ? restMed(S.heel) : null;
    const valgusBase = S.valgus ? restMed(S.valgus) : null;

    out.reps = seg.reps.map(r => {
      const b = r.bottom, m = {}, flags = [];
      if (view !== 'front') {
        m.knee = around(S.knee, b, 2, Math.min);
        m.lean = at(S.lean, b);
        m.tempo = r.into;
        if (kind === 'smith') {
          m.thigh = around(S.thigh, b, 2, Math.min);
          if (m.thigh != null && m.thigh > 15) flags.push({ key: 'depth', val: m.thigh, text: `бедро выше параллели на ${fmt(m.thigh)}°` });
          if (m.lean != null && m.lean > 55) flags.push({ key: 'lean', val: m.lean, text: `наклон корпуса ${fmt(m.lean)}°` });
          const top = inRange(S.knee, r.restA - 8, r.restA, Math.max);
          if (top != null && top < 158) flags.push({ key: 'lockout', val: top, text: `вверху колено ${fmt(top)}°` });
        } else {
          if (m.knee != null && m.knee > 110) flags.push({ key: 'frontKnee', val: m.knee, text: `колено передней ноги ${fmt(m.knee)}°, цель около 90°` });
          if (m.lean != null && m.lean > 50) flags.push({ key: 'lean', val: m.lean, text: `наклон корпуса ${fmt(m.lean)}°` });
        }
        if (heelBase != null) {
          const h = at(S.heel, b); m.heel = h == null ? null : h - heelBase;
          if (m.heel != null && m.heel > 0.1) flags.push({ key: 'heel', val: m.heel, text: 'пятка отрывается внизу' });
        }
        if (r.into < 1.2) flags.push({ key: 'ecc', val: r.into, text: `опускание ${sec(r.into)}, лучше 1,5–2 с` });
      } else {
        if (kind === 'smith') {
          m.kneeRatio = around(S.kneeRatio, b, 2, Math.min);
          if (m.kneeRatio != null && m.kneeRatio < 0.85) flags.push({ key: 'valgus', val: m.kneeRatio, text: `колени уже стоп: ${fmt(m.kneeRatio * 100)}% ширины стоп` });
        } else if (valgusBase != null) {
          const v = around(S.valgus, b, 2, Math.max); m.valgus = v == null ? null : v - valgusBase;
          if (m.valgus != null && m.valgus > 0.07) flags.push({ key: 'valgus', val: m.valgus, text: 'колено передней ноги уходит внутрь' });
        }
        m.pelvis = at(S.pelvis, b);
        if (m.pelvis != null && m.pelvis > 8) flags.push({ key: 'pelvis', val: m.pelvis, text: `таз перекошен на ${fmt(m.pelvis)}°` });
        m.tempo = r.into;
        if (r.into < 1.2) flags.push({ key: 'ecc', val: r.into, text: `опускание ${sec(r.into)}, лучше 1,5–2 с` });
      }
      return { ...r, m, flags };
    });
    out.columns = view !== 'front'
      ? (kind === 'smith'
        ? [['thigh', 'Бедро к параллели', v => fmt(v) + '°'], ['knee', 'Колено', v => fmt(v) + '°'], ['lean', 'Наклон', v => fmt(v) + '°'], ['tempo', 'Опускание', sec]]
        : [['knee', 'Колено передней', v => fmt(v) + '°'], ['lean', 'Наклон', v => fmt(v) + '°'], ['tempo', 'Опускание', sec]])
      : (kind === 'smith'
        ? [['kneeRatio', 'Колени / стопы', v => fmt(v * 100) + '%'], ['pelvis', 'Таз', v => fmt(v) + '°'], ['tempo', 'Опускание', sec]]
        : [['valgus', 'Колено внутрь', v => fmt(v * 100) + '%'], ['pelvis', 'Таз', v => fmt(v) + '°'], ['tempo', 'Опускание', sec]]);
    out.mainSignal = view !== 'front' ? (kind === 'smith' ? 'thigh' : 'knee') : null;
    return out;
  };
}

function pullup(frames) {
  const t = frames.map(f => f.t);
  const arm = median(series(frames, lm => {
    const s = pt(lm, 'shL'), e = pt(lm, 'elL'), w = pt(lm, 'wrL');
    return all(s, e, w) ? dist(s, e) + dist(e, w) : null;
  })) || 100;
  const lift = sig(frames, lm => { // кисти минус плечи: растёт к верху подтягивания
    const a = pt(lm, 'wrL'), b = pt(lm, 'wrR'), c = pt(lm, 'shL'), d = pt(lm, 'shR');
    return all(a, b, c, d) ? (a.y + b.y) / 2 - (c.y + d.y) / 2 : null;
  });
  const seg = segmentReps(lift, t, 0.25 * arm);
  const S = {
    chin: sig(frames, lm => { // + рот выше линии кистей
      const a = pt(lm, 'wrL'), b = pt(lm, 'wrR'), m1 = pt(lm, 'mouthL'), m2 = pt(lm, 'mouthR');
      return all(a, b, m1, m2) ? ((a.y + b.y) / 2 - (m1.y + m2.y) / 2) / arm : null;
    }),
    high: sig(frames, lm => { // запасной признак со спины: плечи до кистей, в длинах руки
      const a = pt(lm, 'wrL'), b = pt(lm, 'wrR'), c = pt(lm, 'shL'), d = pt(lm, 'shR');
      return all(a, b, c, d) ? ((c.y + d.y) / 2 - (a.y + b.y) / 2) / arm : null;
    }),
    elbow: sig(frames, lm => {
      const v = ['L', 'R'].map(s => { const a = pt(lm, 'sh' + s), b = pt(lm, 'el' + s), c = pt(lm, 'wr' + s); return all(a, b, c) ? angle3(a, b, c) : null; }).filter(x => x != null);
      return v.length ? v.reduce((p, q) => p + q) / v.length : null;
    }),
    thigh: sig(frames, lm => {
      const v = ['L', 'R'].map(s => { const h = pt(lm, 'hip' + s), k = pt(lm, 'kn' + s); return all(h, k) ? (k.y - h.y) / dist(h, k) : null; }).filter(x => x != null);
      return v.length ? Math.min(...v) : null;
    }),
    asym: sig(frames, lm => {
      const a = pt(lm, 'shL'), b = pt(lm, 'shR'), c = pt(lm, 'wrL'), d = pt(lm, 'wrR');
      if (!all(a, b, c, d)) return null;
      const s1 = Math.atan2(b.y - a.y, b.x - a.x) * DEG, s2 = Math.atan2(d.y - c.y, d.x - c.x) * DEG;
      return Math.abs(s1 - s2);
    }),
  };
  const faceSeen = S.chin.filter(v => v != null).length > S.chin.length * 0.4;
  const reps = seg.reps.map(r => {
    const b = r.bottom, m = {}, flags = [];
    if (faceSeen) {
      m.chin = around(S.chin, b, 2, Math.max);
      if (m.chin != null && m.chin < 0) flags.push({ key: 'chin', val: m.chin, text: 'рот не поднимается выше кистей' });
    } else {
      m.high = around(S.high, b, 2, Math.min);
      if (m.high != null && m.high > 0.35) flags.push({ key: 'chin', val: m.high, text: 'плечи далеко от перекладины' });
    }
    m.hang = inRange(S.elbow, r.restB - 3, r.restB + 8, Math.max);
    if (m.hang != null && m.hang < 150) flags.push({ key: 'hang', val: m.hang, text: `внизу локоть ${fmt(m.hang)}°` });
    const th = inRange(S.thigh, r.start, r.end, Math.min);
    if (th != null && th < 0.7) flags.push({ key: 'kip', val: th, text: 'колени подтягиваются вверх' });
    m.asym = around(S.asym, b, 2, Math.max);
    if (m.asym != null && m.asym > 7) flags.push({ key: 'asym', val: m.asym, text: `перекос плеч ${fmt(m.asym)}°` });
    m.tempo = r.out;
    if (r.out < 1.0) flags.push({ key: 'dropEcc', val: r.out, text: `опускание ${sec(r.out)}` });
    return { ...r, m, flags };
  });
  return {
    seg, signals: S, reps,
    columns: [faceSeen ? ['chin', 'Рот над кистями', v => fmt(v * 100) + '%'] : ['high', 'Плечи до кистей', v => fmt(v * 100) + '%'],
      ['hang', 'Локоть внизу', v => fmt(v) + '°'], ['asym', 'Перекос', v => fmt(v) + '°'], ['tempo', 'Опускание', sec]],
    mainSignal: 'elbow', note: faceSeen ? null : 'Лицо не видно — высоту оцениваю по плечам.',
  };
}

function curl(frames, view) {
  const t = frames.map(f => f.t);
  const s = nearSide(frames);
  const sh = 'sh' + s, el = 'el' + s, wr = 'wr' + s, hip = 'hip' + s;
  // куда смотрит человек: нос относительно уха
  const face = median(series(frames, lm => { const n = pt(lm, 'nose'), e = pt(lm, 'ear' + s); return all(n, e) ? Math.sign(n.x - e.x) : null; })) || 1;
  const S = {
    elbow: sig(frames, lm => { const a = pt(lm, sh), b = pt(lm, el), c = pt(lm, wr); return all(a, b, c) ? angle3(a, b, c) : null; }),
    upper: sig(frames, lm => { // плечо от вертикали вниз, + вперёд
      const a = pt(lm, sh), b = pt(lm, el); return all(a, b) ? Math.atan2((b.x - a.x) * face, b.y - a.y) * DEG : null;
    }),
    trunk: sig(frames, lm => { // корпус от вертикали, + вперёд
      const h = pt(lm, hip), a = pt(lm, sh); return all(h, a) ? Math.atan2((a.x - h.x) * face, h.y - a.y) * DEG : null;
    }),
  };
  const flex = S.elbow.map(v => (v == null ? null : 180 - v));
  const seg = segmentReps(flex, t, 40);
  const reps = seg.reps.map(r => {
    const b = r.bottom, m = {}, flags = [];
    m.top = around(S.elbow, b, 2, Math.min);
    m.upper = around(S.upper, b, 2, Math.max);
    if (view !== 'front' && m.upper != null && m.upper > 25) flags.push({ key: 'elbow', val: m.upper, text: `плечо вперёд на ${fmt(m.upper)}°` });
    const tmax = inRange(S.trunk, r.restA, r.restB, Math.max), tmin = inRange(S.trunk, r.restA, r.restB, Math.min);
    m.swing = tmax != null ? tmax - tmin : null;
    if (view !== 'front' && m.swing != null && m.swing > 10) flags.push({ key: 'swing', val: m.swing, text: `корпус качается на ${fmt(m.swing)}°` });
    m.ext = inRange(S.elbow, r.restB - 2, r.restB + 6, Math.max);
    if (m.ext != null && m.ext < 150) flags.push({ key: 'extend', val: m.ext, text: `внизу локоть ${fmt(m.ext)}°` });
    m.tempo = r.out;
    if (r.out < 1.5) flags.push({ key: 'curlEcc', val: r.out, text: `опускание ${sec(r.out)}, лучше около 2 с` });
    return { ...r, m, flags };
  });
  return {
    seg, signals: S, reps, side: s,
    columns: [['top', 'Локоть вверху', v => fmt(v) + '°'], ['upper', 'Плечо вперёд', v => fmt(v) + '°'], ['swing', 'Раскачка', v => fmt(v) + '°'], ['ext', 'Локоть внизу', v => fmt(v) + '°'], ['tempo', 'Опускание', sec]],
    mainSignal: 'elbow',
    note: view === 'front' ? 'Снято спереди: локоть и раскачку видно только сбоку.' : 'Разбирается ближняя к камере рука.',
  };
}

// ---------- итог подхода ----------
export function analyze(frames, exId, viewWanted) {
  const ex = EXERCISES[exId];
  const det = detectView(frames);
  const view = viewWanted === 'auto' ? (det.view === 'front' ? 'front' : 'side') : viewWanted;
  const res = ex.run(frames, view);
  const seen = frames.filter(f => f.lm).length / (frames.length || 1);
  const warns = [];
  if (seen < 0.7) warns.push(`Тело найдено только на ${Math.round(seen * 100)}% кадров — встаньте целиком в кадр, без перекрытий.`);
  if (det.view === 'angle') warns.push('Камера стоит наискосок — углы могут быть неточными. Лучше строго сбоку или спереди.');
  if (!ex.views.includes(view)) warns.push(`Для этого упражнения лучше снимать ${ex.views[0] === 'side' ? 'сбоку' : 'спереди или сзади'}.`);
  if (res.note) warns.push(res.note);
  // подсказки: по видам ошибок, сколько повторений затронуто
  const by = {};
  res.reps.forEach((r, i) => r.flags.forEach(f => { (by[f.key] ||= []).push({ i, ...f }); }));
  const n = res.reps.length;
  const cues = Object.entries(by).map(([key, list]) => {
    const worst = list.reduce((a, b) => (Math.abs(b.val) > Math.abs(a.val) ? b : a));
    return { key, cue: CUES[key].cue, count: list.length, reps: list.map(x => x.i + 1), worst, score: CUES[key].w * list.length / Math.max(1, n) };
  }).filter(c => c.count >= Math.max(1, Math.ceil(n * 0.25)) || CUES[c.key].w >= 3)
    .sort((a, b) => b.score - a.score);
  const clean = res.reps.filter(r => !r.flags.length).length;
  return { ...res, exId, view, detected: det, seen, warns, cues, n, clean };
}
