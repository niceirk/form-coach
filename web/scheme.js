// Схемы «как поставить камеру»: вид сверху и вид сбоку для каждого упражнения.
// Возвращают строку SVG; цвета — из CSS-переменных страницы.

const S = {
  smith: { equip: 'smith', cam: { x: 176, y: 212 }, second: { x: 286, y: 88 }, h: 135, hLabel: '80–100 см', dist: '2,5–3 м', pose: 'bar', note: 'Камера чуть впереди оси грифа — стойка не закрывает ноги' },
  bulgarian: { equip: 'bench', cam: { x: 150, y: 212 }, second: { x: 286, y: 88 }, h: 140, hLabel: '70–90 см', dist: '2,5–3 м', pose: 'split', note: 'Камера со стороны передней ноги' },
  pullup: { equip: 'pullbar', cam: { x: 286, y: 88 }, second: null, h: 96, hLabel: '130–150 см', dist: '3–4 м', pose: 'hang', note: 'Камера спереди, на уровне груди в висе' },
  curl: { equip: null, cam: { x: 150, y: 212 }, second: null, h: 118, hLabel: 'около 110 см', dist: '2 м', pose: 'curl', note: 'Рабочая рука — ближе к камере' },
};

const P = { x: 150, y: 88 }; // человек на виде сверху, смотрит вправо

function camera(x, y, toX, toY, dashed) {
  const a = Math.atan2(toY - y, toX - x) * 180 / Math.PI;
  // конус обзора к человеку
  const d = Math.hypot(toX - x, toY - y), w = 34;
  const nx = -(toY - y) / d * w, ny = (toX - x) / d * w;
  const cone = `<polygon points="${x},${y} ${toX + nx},${toY + ny} ${toX - nx},${toY - ny}" fill="var(--acc)" opacity="${dashed ? 0.06 : 0.13}"/>`;
  const body = `<g transform="translate(${x} ${y}) rotate(${a})" ${dashed ? 'opacity=".55"' : ''}>
    <rect x="-11" y="-8" width="16" height="16" rx="3" fill="var(--bg)" stroke="var(--acc)" stroke-width="2"/>
    <path d="M5 -5 L13 -8 L13 8 L5 5 Z" fill="var(--acc)"/></g>`;
  return cone + body;
}

function top(s) {
  let g = '';
  if (s.equip === 'smith') {
    g += `<line x1="${P.x}" y1="30" x2="${P.x}" y2="146" stroke="var(--mute)" stroke-width="5" stroke-linecap="round"/>`;
    g += [34, 142].map(y => `<rect x="${P.x - 7}" y="${y - 7}" width="14" height="14" rx="2" fill="var(--mute)"/>`).join('');
    g += `<text x="${P.x + 14}" y="30" font-size="12" fill="var(--mute)">гриф и стойки</text>`;
  } else if (s.equip === 'bench') {
    g += `<rect x="86" y="72" width="34" height="32" rx="4" fill="none" stroke="var(--mute)" stroke-width="2"/><text x="86" y="66" font-size="12" fill="var(--mute)">скамья</text>`;
  } else if (s.equip === 'pullbar') {
    g += `<line x1="${P.x}" y1="34" x2="${P.x}" y2="142" stroke="var(--mute)" stroke-width="5" stroke-linecap="round"/><text x="${P.x + 14}" y="34" font-size="12" fill="var(--mute)">перекладина</text>`;
  }
  // человек сверху: плечи, голова, направление взгляда
  g += `<ellipse cx="${P.x}" cy="${P.y}" rx="9" ry="24" fill="var(--soft)" stroke="var(--ink)" stroke-width="2"/>
    <circle cx="${P.x + 2}" cy="${P.y}" r="9" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>
    <path d="M${P.x + 16} ${P.y} l12 0 m-5 -5 l5 5 l-5 5" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
  if (s.second) g += camera(s.second.x, s.second.y, P.x, P.y, true) + `<text x="296" y="${s.second.y - 18}" font-size="11" fill="var(--mute)" text-anchor="end">2-й подход</text>`;
  g += camera(s.cam.x, s.cam.y, P.x, P.y, false);
  // расстояние до основной камеры
  const mx = (s.cam.x + P.x) / 2, my = (s.cam.y + P.y) / 2;
  const side = s.cam.x > 250 ? { x: mx, y: my - 30, a: 'middle' } : { x: mx - 14, y: my + 30, a: 'end' };
  g += `<text x="${side.x}" y="${side.y}" font-size="13" font-weight="600" fill="var(--ink)" text-anchor="${side.a}">${s.dist}</text>`;
  return `<svg viewBox="0 0 300 230" role="img" aria-label="Вид сверху">${g}</svg>`;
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
  return `<div class="scheme"><figure>${top(s)}<figcaption>Сверху</figcaption></figure><figure>${side(s)}<figcaption>Сбоку</figcaption></figure></div>
    <p class="mute" style="margin:0 0 10px">${s.note}</p>`;
}
