// Схемы «как поставить камеру»: вид сверху и вид сбоку для каждого упражнения.
// Возвращают строку SVG; цвета — из CSS-переменных страницы.

const S = {
  smith: { camIso: [0.4, 2.4], secondIso: [2.3, 0], camH: 0.9, equip: 'smith', cam: { x: 176, y: 212 }, second: { x: 286, y: 88 }, h: 135, hLabel: '80–100 см', dist: '2,5–3 м', pose: 'bar', note: 'Камера чуть впереди оси грифа — стойка не закрывает ноги' },
  bulgarian: { camIso: [0.2, 2.4], secondIso: [2.3, 0], camH: 0.8, equip: 'bench', cam: { x: 150, y: 212 }, second: { x: 286, y: 88 }, h: 140, hLabel: '70–90 см', dist: '2,5–3 м', pose: 'split', note: 'Камера со стороны передней ноги' },
  pullup: { camIso: [2.3, 0], secondIso: null, camH: 1.4, equip: 'pullbar', cam: { x: 286, y: 88 }, second: null, h: 96, hLabel: '130–150 см', dist: '3–4 м', pose: 'hang', note: 'Камера спереди, на уровне груди в висе' },
  curl: { camIso: [0, 2.2], secondIso: null, camH: 1.1, equip: null, cam: { x: 150, y: 212 }, second: null, h: 118, hLabel: 'около 110 см', dist: '2 м', pose: 'curl', note: 'Рабочая рука — ближе к камере' },
};

// ---------- объёмная сцена (изометрия) ----------
// Метры: x — куда смотрит человек, y — вбок, z — вверх. Человек стоит в (0, 0).
const ISO = { cx: 152, cy: 165, k: 44 };
const q = (x, y, z = 0) => [ISO.cx + (x - y) * 0.866 * ISO.k, ISO.cy + (x + y) * 0.5 * ISO.k - z * ISO.k];
const L = (a, b, attr) => { const [x1, y1] = q(...a), [x2, y2] = q(...b); return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" ${attr}/>`; };
const T = (p, text, attr = '') => { const [x, y] = q(...p); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="12" ${attr}>${text}</text>`; };
const INK = 'stroke="var(--ink)" stroke-width="3" stroke-linecap="round"';
const GEAR = 'stroke="var(--mute)" stroke-width="4" stroke-linecap="round"';

function person(pose) { // человек в объёме, лицом по +x
  const hz = pose === 'hang' ? 0.45 : 0; // в висе — над полом
  const sh = 1.42 + hz, hip = 0.95 + hz, yw = 0.18;
  let g = '';
  const legs = pose === 'split'
    ? L([0, 0, hip], [0.35, yw / 2, 0.5], INK) + L([0.35, yw / 2, 0.5], [0.4, yw / 2, 0], INK) + L([0, 0, hip], [-0.35, -yw / 2, 0.5], INK) + L([-0.35, -yw / 2, 0.5], [-0.7, -yw / 2, 0.45], INK)
    : L([0, -yw, hip], [0, -yw, hz], INK) + L([0, yw, hip], [0, yw, hz], INK);
  g += legs + L([0, -yw, hip], [0, yw, hip], INK) + L([0, 0, hip], [0, 0, sh], INK) + L([0, -0.22, sh], [0, 0.22, sh], INK);
  if (pose === 'bar') g += L([0, -0.22, sh], [0.08, -0.45, 1.3], INK) + L([0.08, -0.45, 1.3], [-0.05, -0.5, 1.45], INK) + L([0, 0.22, sh], [0.08, 0.45, 1.3], INK) + L([0.08, 0.45, 1.3], [-0.05, 0.5, 1.45], INK);
  if (pose === 'hang') g += L([0, -0.22, sh], [0, -0.4, 2.3], INK) + L([0, 0.22, sh], [0, 0.4, 2.3], INK);
  if (pose === 'curl') g += L([0, -0.22, sh], [0, -0.24, 1.1], INK) + L([0, -0.24, 1.1], [0.28, -0.24, 1.22], INK) + L([0, 0.22, sh], [0, 0.24, 1.1], INK) + L([0, 0.24, 1.1], [0.28, 0.24, 1.22], INK)
    + L([0.26, -0.32, 1.22], [0.3, -0.16, 1.22], GEAR) + L([0.26, 0.16, 1.22], [0.3, 0.32, 1.22], GEAR);
  if (pose === 'split') g += L([0, -0.22, sh], [0.05, -0.25, 1.0], INK) + L([0, 0.22, sh], [0.05, 0.25, 1.0], INK);
  const [hx, hy] = q(0, 0, sh + 0.2);
  g += `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="7" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/>`;
  return g;
}

function gear(kind) {
  let g = '';
  if (kind === 'smith') { // две стойки по краям грифа, гриф на плечах
    for (const y of [-0.95, 0.95]) g += L([0.15, y, 0], [0.15, y, 2.3], GEAR) + L([-0.4, y, 0], [0.7, y, 0], GEAR);
    g += L([0.15, -0.95, 2.3], [0.15, 0.95, 2.3], GEAR) + L([-0.05, -1.15, 1.45], [-0.05, 1.15, 1.45], 'stroke="var(--ink)" stroke-width="5" stroke-linecap="round"');
    g += T([0.15, -0.95, 2.4], 'тренажёр Смита', 'fill="var(--mute)" text-anchor="middle"');
  } else if (kind === 'bench') {
    const b = [[-0.55, -0.25], [-1.0, -0.25], [-1.0, 0.25], [-0.55, 0.25]];
    for (let i = 0; i < 4; i++) g += L([...b[i], 0.45], [...b[(i + 1) % 4], 0.45], GEAR) + L([...b[i], 0], [...b[i], 0.45], 'stroke="var(--mute)" stroke-width="2"');
    g += T([-1.0, -0.25, 0.6], 'скамья', 'fill="var(--mute)" text-anchor="middle" dy="-6"');
  } else if (kind === 'pullbar') {
    for (const y of [-0.8, 0.8]) g += L([0, y, 0], [0, y, 2.35], GEAR);
    g += L([0, -0.8, 2.3], [0, 0.8, 2.3], 'stroke="var(--ink)" stroke-width="5" stroke-linecap="round"') + T([0, -0.8, 2.45], 'турник', 'fill="var(--mute)" text-anchor="middle"');
  }
  return g;
}

function phone(p, h, dashed, label) { // штатив с телефоном и луч взгляда к человеку
  const [x, y] = p, op = dashed ? 'opacity=".5"' : '';
  let g = `<g ${op}>` + L([x, y, 0], [x, y, h], 'stroke="var(--mute)" stroke-width="2"') + L([x - 0.15, y - 0.15, 0], [x, y, h * 0.6], 'stroke="var(--mute)" stroke-width="2"') + L([x + 0.15, y + 0.15, 0], [x, y, h * 0.6], 'stroke="var(--mute)" stroke-width="2"');
  const [px, py] = q(x, y, h);
  g += `<rect x="${(px - 6).toFixed(1)}" y="${(py - 10).toFixed(1)}" width="12" height="20" rx="2" fill="var(--bg)" stroke="var(--acc)" stroke-width="2.5"/>`;
  const [tx, ty] = q(0, 0, h);
  g += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="var(--acc)" stroke-width="2" stroke-dasharray="6 5"/></g>`;
  g += `<text x="${px.toFixed(1)}" y="${(py - 16).toFixed(1)}" font-size="12" font-weight="600" fill="${dashed ? 'var(--mute)' : 'var(--acc)'}" text-anchor="middle">${label}</text>`;
  return g;
}

function scene(s) {
  let g = '';
  const fl = [[-1.2, -1.2], [2.4, -1.2], [2.4, 2.6], [-1.2, 2.6]].map(([x, y]) => q(x, y).map(v => v.toFixed(1)).join(',')).join(' ');
  g += `<polygon points="${fl}" fill="var(--soft)" stroke="var(--line)"/>`;
  const cam = s.camIso, sec = s.secondIso;
  g += L([cam[0], cam[1], 0], [0, 0, 0], 'stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="2 4"');
  g += T([cam[0] / 2, cam[1] / 2, 0], s.dist, 'font-weight="600" fill="var(--ink)" text-anchor="middle" dy="16"');
  if (sec) g += phone(sec, s.camH, true, '2-й подход');
  g += gear(s.equip) + person(s.pose);
  g += T([0, 0, 0], 'вы', 'font-weight="600" fill="var(--ink)" dx="14" dy="4"');
  g += phone(cam, s.camH, false, 'камера');
  return `<svg viewBox="0 0 300 280" role="img" aria-label="Как стоят камера, тренажёр и человек">${g}</svg>`;
}

function figure(pose) {
  // человек в профиль, лицом влево — к камере
  const x = 205, st = 'fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  const head = (y) => `<circle cx="${x}" cy="${y}" r="10" fill="var(--bg)" stroke="var(--ink)" stroke-width="3"/>`;
  const gear = 'stroke="var(--mute)" stroke-width="3" stroke-linecap="round"';
  if (pose === 'hang') {
    return `<line x1="160" y1="38" x2="250" y2="38" ${gear} stroke-width="5"/>${head(74)}
      <path d="M${x - 22} 40 L${x - 16} 68 L${x} 88 L${x + 16} 68 L${x + 22} 40 M${x} 88 L${x} 142 L${x - 6} 168 L${x - 4} 194 M${x} 142 L${x + 6} 168 L${x + 4} 194" ${st}/>`;
  }
  if (pose === 'split') {
    return `<rect x="${x + 34}" y="166" width="42" height="10" rx="2" fill="none" ${gear} stroke-width="2"/>
      <path d="M${x + 40} 176 L${x + 40} 210 M${x + 70} 176 L${x + 70} 210" ${gear} stroke-width="2"/>${head(70)}
      <path d="M${x} 80 L${x + 2} 140 M${x + 2} 140 L${x - 24} 172 L${x - 26} 210 L${x - 38} 210 M${x + 2} 140 L${x + 22} 176 L${x + 46} 166 M${x} 88 L${x - 4} 118 L${x - 2} 140" ${st}/>`;
  }
  const legs = `M${x} 136 L${x - 4} 172 L${x} 210 L${x - 13} 210`;
  if (pose === 'bar') { // Смит: стойка за человеком, гриф на плечах
    return `<line x1="${x + 20}" y1="26" x2="${x + 20}" y2="210" ${gear} stroke-width="4" opacity=".5"/>
      <circle cx="${x + 3}" cy="82" r="7" fill="var(--mute)"/>${head(66)}
      <path d="M${x} 78 L${x} 136 ${legs} M${x} 84 L${x - 13} 96 L${x - 4} 82" ${st}/>`;
  }
  // сгибания: локоть у корпуса, предплечье с гантелью вверх
  return `${head(66)}<rect x="${x - 34}" y="92" width="14" height="10" rx="2" fill="var(--mute)"/>
    <path d="M${x} 76 L${x} 136 ${legs} M${x} 84 L${x + 2} 118 L${x - 24} 98" ${st}/>`;
}

function side(s) {
  const cx = 58, cy = s.h, floor = 210;
  let g = `<line x1="10" y1="${floor}" x2="295" y2="${floor}" stroke="var(--mute)" stroke-width="2"/>`;
  g += figure(s.pose);
  // штатив и телефон
  g += `<path d="M${cx} ${cy + 8} L${cx - 13} ${floor} M${cx} ${cy + 8} L${cx + 13} ${floor} M${cx} ${cy + 8} L${cx} ${floor}" stroke="var(--mute)" stroke-width="2" fill="none"/>
    <rect x="${cx - 6}" y="${cy - 12}" width="12" height="22" rx="2" fill="var(--bg)" stroke="var(--acc)" stroke-width="2.5"/>`;
  // линия взгляда
  g += `<path d="M${cx + 10} ${cy} L178 ${cy}" stroke="var(--acc)" stroke-width="2" stroke-dasharray="6 5" fill="none"/>
    <path d="M178 ${cy - 6} L188 ${cy} L178 ${cy + 6} Z" fill="var(--acc)"/>`;
  // высота
  g += `<path d="M22 ${floor} L22 ${cy} M17 ${cy} L27 ${cy}" stroke="var(--ink)" stroke-width="1.5"/>
    <text x="${cx}" y="${cy - 20}" font-size="13" font-weight="600" fill="var(--ink)" text-anchor="middle">${s.hLabel}</text>`;
  return `<svg viewBox="0 0 300 230" role="img" aria-label="Вид сбоку">${g}</svg>`;
}

export function schemeHTML(id) {
  const s = S[id]; if (!s) return '';
  return `<div class="scheme"><figure>${scene(s)}<figcaption>Общий вид</figcaption></figure><figure>${side(s)}<figcaption>Сбоку</figcaption></figure></div>
    <p class="mute" style="margin:0 0 10px">${s.note}</p>`;
}
