/* ===================== Hotove programy do knihovny ===================== */
function makeFrames(n, ms, draw) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const cv = el('canvas', { width: 240, height: 240 }), g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 240, 240); draw(g, i, n);
    out.push({ src: cv.toDataURL('image/png'), ms });
  }
  return out;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function star(g, x, y, r, n) { g.beginPath(); for (let k = 0; k < n * 2; k++) { const u = k / n * Math.PI - Math.PI / 2, q = k % 2 ? r * .45 : r; g.lineTo(x + Math.cos(u) * q, y + Math.sin(u) * q) } g.fill() }
function heartPath(g, cx, cy, s) {
  g.beginPath(); g.moveTo(cx, cy + 0.9 * s);
  g.bezierCurveTo(cx - 1.6 * s, cy - 0.1 * s, cx - 0.95 * s, cy - 1.25 * s, cx, cy - 0.45 * s);
  g.bezierCurveTo(cx + 0.95 * s, cy - 1.25 * s, cx + 1.6 * s, cy - 0.1 * s, cx, cy + 0.9 * s);
  g.closePath();
}
function fireplace(g, i, n, xmas) {
  const R = mulberry(11 + i);
  g.fillStyle = xmas ? '#2a1420' : '#3a2a24'; g.fillRect(0, 0, 240, 240);                  // zed
  g.fillStyle = '#5a3a28'; g.fillRect(0, 206, 240, 34);                                       // podlaha
  g.fillStyle = '#9c4a32'; g.fillRect(32, 78, 176, 132);                                      // cihly
  g.strokeStyle = '#7a3524'; g.lineWidth = 2;
  for (let y = 78, r = 0; y < 210; y += 14, r++) { g.beginPath(); g.moveTo(32, y); g.lineTo(208, y); g.stroke(); for (let x = 32 + (r % 2) * 14; x < 208; x += 28) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 14); g.stroke() } }
  g.fillStyle = '#e8dcc8'; g.fillRect(22, 66, 196, 14);                                        // rimsa
  g.fillStyle = '#c9b89c'; g.fillRect(22, 78, 196, 4);
  g.fillStyle = '#120806'; g.beginPath(); g.moveTo(66, 206); g.lineTo(66, 128); g.quadraticCurveTo(120, 98, 174, 128); g.lineTo(174, 206); g.fill();   // ohniste
  const glow = g.createRadialGradient(120, 190, 4, 120, 180, 60); glow.addColorStop(0, 'rgba(255,140,40,.55)'); glow.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = glow; g.fillRect(66, 110, 108, 96);
  g.fillStyle = '#6b3b1f'; g.save(); g.translate(120, 196); for (const a of [-0.25, 0.25]) { g.save(); g.rotate(a); g.fillRect(-36, -6, 72, 12); g.restore() } g.restore();
  const flame = (s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(120 - 36 * s, 192); for (let x = -36; x <= 36; x += 8) { const h = (66 - Math.abs(x) * 1.3) * s * (0.75 + R() * 0.4); g.quadraticCurveTo(120 + x * s - 4, 192 - h * 0.6, 120 + x * s, 192 - h) } g.lineTo(120 + 36 * s, 192); g.fill() };
  flame(1, '#e8451c'); flame(0.7, '#ff9b21'); flame(0.4, '#ffe15c');
  g.fillStyle = '#ffb347'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(96 + R() * 48, 120 + R() * 30, 1.6, 0, 7); g.fill() }
  if (!xmas) {
    g.fillStyle = '#d9c9a6'; g.fillRect(62, 46, 10, 20); g.fillRect(168, 46, 10, 20);       // svicky
    for (const x of [67, 173]) { g.fillStyle = '#ffcf4d'; g.beginPath(); g.ellipse(x, 40 + R() * 1.5, 3, 6, 0, 0, 7); g.fill() }
    g.fillStyle = '#7d5a3c'; g.fillRect(104, 40, 32, 26); g.fillStyle = '#f2ead8'; g.beginPath(); g.arc(120, 53, 9, 0, 7); g.fill();   // hodiny na rimse
    g.strokeStyle = '#333'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(120, 53); g.lineTo(120, 47); g.moveTo(120, 53); g.lineTo(125, 55); g.stroke();
    return;
  }
  // girlanda s blikajicimi svetylky
  g.strokeStyle = '#1f8a45'; g.lineWidth = 9; g.lineCap = 'round';
  g.beginPath(); g.moveTo(26, 70); for (let k = 0; k < 4; k++) g.quadraticCurveTo(26 + k * 48 + 24, 92, 26 + (k + 1) * 47, 70); g.stroke();
  const sv = ['#ff4d4d', '#ffd34d', '#4dc3ff', '#ff8af0', '#7dff7a'];
  for (let k = 0; k < 9; k++) { const x = 34 + k * 21, y = 72 + Math.sin((x - 26) / 47 * Math.PI) * 12; g.fillStyle = (k + i) % 3 === 0 ? '#3a3a3a' : sv[k % 5]; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill() }
  // ponozky
  const pon = (x, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, 84); g.lineTo(x + 16, 84); g.lineTo(x + 16, 112); g.quadraticCurveTo(x + 16, 122, x + 4, 122); g.lineTo(x - 8, 122); g.quadraticCurveTo(x - 14, 114, x - 2, 110); g.lineTo(x, 110); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(x - 1, 82, 18, 8) };
  pon(46, '#d92b2b'); pon(184, '#2b8a3e');
  // darky a hvezda
  const dar = (x, w, h, c, s) => { g.fillStyle = c; g.fillRect(x, 206 - h, w, h); g.fillStyle = s; g.fillRect(x + w / 2 - 3, 206 - h, 6, h); g.fillRect(x, 206 - h * .6, w, 5) };
  dar(14, 30, 26, '#3c6cf0', '#ffd34d'); dar(196, 28, 34, '#d92b2b', '#ffffff'); dar(176, 20, 18, '#ffd34d', '#d92b2b');
  g.fillStyle = i % 4 < 2 ? '#ffe680' : '#ffd34d'; star(g, 120, 46, 13, 5);
}
/* ruka hrbetem k divakovi; up = vysunuti prostrednicku 0 az 1 (muze i prestrelit) */
function middleFinger(g, up) {
  const skin = '#ffc48a', line = '#5a2d12';
  g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = line;
  const box = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.stroke() };
  box(88, 186, 66, 70, 6, skin);                                                               // zapesti
  const top = 112 - 82 * up;                                                                   // prostrednicek
  box(104, top, 32, 160 - top, 16, skin);
  if (up > .5) { g.lineWidth = 3; box(112, top + 8, 16, 19, 7, '#ffe6d0'); g.beginPath(); g.moveTo(112, top + 46); g.quadraticCurveTo(120, top + 50, 128, top + 46); g.stroke(); g.lineWidth = 5 }
  box(68, 122, 114, 82, 26, skin);                                                             // hrbet ruky
  box(70, 108, 34, 48, 16, skin); box(136, 108, 32, 46, 15, skin); box(162, 118, 25, 46, 12, skin);   // sevrene prsty
  if (up <= .5) box(103, 104, 34, 50, 16, skin);
  g.fillStyle = skin; g.fillRect(76, 140, 103, 36); if (up > .5) g.fillRect(106.5, 116, 27, 30);                                            // prsty prechazeji do hrbetu
  g.save(); g.translate(66, 164); g.rotate(-.5); box(-16, -30, 30, 62, 15, skin); g.restore();   // palec
  g.fillStyle = '#2f6bff'; g.beginPath(); g.roundRect(76, 214, 90, 50, 8); g.fill(); g.stroke();   // rukav
}
const ANIMS = {
  heart: () => makeFrames(10, 80, (g, i) => {
    const k = [1, 1.14, 1.04, 1.1, 1, 1, 1, 1, 1, 1][i], s = 62 * k;
    g.fillStyle = '#e0123c'; heartPath(g, 120, 128, s); g.fill();
    g.fillStyle = '#ff6a88'; g.beginPath(); g.ellipse(120 - s * .5, 128 - s * .45, s * .2, s * .12, -0.6, 0, 7); g.fill();
    if (k > 1.05) { g.strokeStyle = '#ff9db0'; g.lineWidth = 3; for (const a of [-2.4, -0.7, 0.2, 2.9]) { g.beginPath(); g.moveTo(120 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); g.lineTo(120 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); g.stroke() } }
  }),
  orbit: () => makeFrames(24, 70, (g, i, n) => {
    const st = [[40, 70], [190, 50], [60, 180], [200, 170], [100, 30], [150, 210], [30, 120], [215, 110], [80, 110], [170, 90]];
    g.fillStyle = '#9fb3ff'; for (const [x, y] of st) g.fillRect(x, y, 2, 2);
    const a = i / n * Math.PI * 2, mx = 120 + Math.cos(a) * 84, my = 120 + Math.sin(a) * 30;
    const moon = () => { g.fillStyle = '#d9d9d9'; g.beginPath(); g.arc(mx, my, 11, 0, 7); g.fill() };
    if (Math.sin(a) < 0) moon();
    const gr = g.createRadialGradient(104, 104, 6, 120, 120, 52); gr.addColorStop(0, '#6fd3ff'); gr.addColorStop(1, '#1546c8');
    g.fillStyle = gr; g.beginPath(); g.arc(120, 120, 50, 0, 7); g.fill();
    g.fillStyle = '#2fbf62'; g.beginPath(); g.ellipse(106, 108, 18, 11, .5, 0, 7); g.fill(); g.beginPath(); g.ellipse(138, 136, 14, 9, -.4, 0, 7); g.fill();
    if (Math.sin(a) >= 0) moon();
  }),
  radar: () => makeFrames(24, 60, (g, i, n) => {
    g.strokeStyle = '#0c5a2a'; g.lineWidth = 2;
    for (const r of [35, 70, 105]) { g.beginPath(); g.arc(120, 120, r, 0, 7); g.stroke() }
    g.beginPath(); g.moveTo(15, 120); g.lineTo(225, 120); g.moveTo(120, 15); g.lineTo(120, 225); g.stroke();
    const a = i / n * Math.PI * 2;
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(40,255,120,${0.5 * (1 - k / 14)})`; g.beginPath(); g.moveTo(120, 120); g.arc(120, 120, 108, a - (k + 1) * .07, a - k * .07); g.fill() }
    for (const [bx, by] of [[160, 80], [80, 160], [150, 165]]) { const ba = Math.atan2(by - 120, bx - 120), d = ((a - ba) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); if (d < 1.6) { g.fillStyle = `rgba(160,255,190,${1 - d / 1.6})`; g.beginPath(); g.arc(bx, by, 5, 0, 7); g.fill() } }
    g.strokeStyle = '#6dffa6'; g.lineWidth = 3; g.beginPath(); g.moveTo(120, 120); g.lineTo(120 + Math.cos(a) * 108, 120 + Math.sin(a) * 108); g.stroke();
  }),
  fireplace: () => makeFrames(12, 90, (g, i, n) => fireplace(g, i, n, false)),
  fireplaceXmas: () => makeFrames(12, 110, (g, i, n) => fireplace(g, i, n, true)),
  snow: () => makeFrames(24, 90, (g, i, n) => {
    const R = mulberry(7);
    g.fillStyle = '#0b1638'; g.fillRect(0, 0, 240, 240);
    g.fillStyle = '#e8f0ff'; g.beginPath(); g.ellipse(120, 236, 150, 52, 0, 0, 7); g.fill();
    g.fillStyle = '#5a3a1e'; g.fillRect(112, 166, 16, 22);
    for (const [y, w] of [[60, 36], [96, 52], [132, 68]]) { g.fillStyle = '#1f9d4c'; g.beginPath(); g.moveTo(120, y - 22); g.lineTo(120 - w, y + 34); g.lineTo(120 + w, y + 34); g.fill() }
    g.fillStyle = '#ffd34d'; star(g, 120, 36, 11, 5);
    const sv = ['#ff4d4d', '#ffd34d', '#4dc3ff', '#ff8af0'];
    [[104, 92], [138, 112], [96, 140], [146, 150], [122, 128], [110, 162]].forEach(([x, y], k) => { g.fillStyle = sv[(k + i) % 4]; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill() });
    g.fillStyle = '#ffffff';
    for (let k = 0; k < 40; k++) { const x = R() * 240, sp = 0.6 + R() * 1.2, y = (R() * 240 + i / n * 240 * sp) % 240, r = 1 + R() * 2.2; g.beginPath(); g.arc((x + Math.sin(i / 4 + k) * 4 + 240) % 240, y, r, 0, 7); g.fill() }
  }),
  fireworks: () => makeFrames(28, 70, (g, i, n) => {
    const bursts = [[80, 80, 0, '#ff5a5a'], [165, 95, 9, '#ffd34d'], [118, 150, 18, '#5ad1ff']];
    for (const [x, y, t0, c] of bursts) {
      const t = (i - t0 + n) % n;
      if (t < 6) { g.fillStyle = '#ffe9b0'; g.beginPath(); g.arc(x, 240 - (240 - y) * t / 6, 4, 0, 7); g.fill(); continue }
      const k = (t - 6) / (n - 6), r = 10 + k * 70, a = Math.max(0, 1 - k * 1.15);
      if (a <= 0) continue;
      g.fillStyle = c; g.globalAlpha = a;
      for (let j = 0; j < 20; j++) { const u = j / 20 * Math.PI * 2; for (const z of [1, .6]) { g.beginPath(); g.arc(x + Math.cos(u) * r * z, y + Math.sin(u) * r * z + k * k * 20, Math.max(1.5, 5 - k * 3) * z, 0, 7); g.fill() } }
      g.globalAlpha = 1;
    }
  }),
  fire: () => makeFrames(12, 80, (g, i) => {
    const R = mulberry(3 + i);
    g.fillStyle = '#6b3b1f'; g.save(); g.translate(120, 190); for (const a of [-0.35, 0.35]) { g.save(); g.rotate(a); g.fillRect(-60, -9, 120, 18); g.restore() } g.restore();
    const flame = (s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(120 - 50 * s, 182); for (let x = -50; x <= 50; x += 10) { const h = (110 - Math.abs(x) * 1.6) * s * (0.8 + R() * 0.35); g.quadraticCurveTo(120 + x * s - 5, 182 - h * 0.6, 120 + x * s, 182 - h) } g.lineTo(120 + 50 * s, 182); g.fill() };
    flame(1, '#e8451c'); flame(0.72, '#ff9b21'); flame(0.42, '#ffe15c');
    g.fillStyle = '#ffb347'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(80 + R() * 80, 60 + R() * 50 - i * 3, 2, 0, 7); g.fill() }
  }),
  aquarium: () => makeFrames(30, 70, (g, i, n) => {
    g.fillStyle = '#0a4a7a'; g.fillRect(0, 0, 240, 240);
    g.fillStyle = '#d9b26f'; g.beginPath(); g.ellipse(120, 240, 150, 40, 0, 0, 7); g.fill();
    g.strokeStyle = '#2fbf62'; g.lineWidth = 5; g.lineCap = 'round';
    for (const x of [60, 75, 170, 182]) { g.beginPath(); g.moveTo(x, 220); for (let y = 220; y > 140; y -= 10) g.lineTo(x + Math.sin(y / 14 + i / n * Math.PI * 2) * 6, y); g.stroke() }
    const fish = (x, y, s, c, dir) => { g.save(); g.translate(x, y); g.scale(dir * s, s); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 22, 13, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-18, 0); g.lineTo(-34, -12); g.lineTo(-34, 12); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(10, -3, 4, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(11, -3, 2, 0, 7); g.fill(); g.restore() };
    const t = i / n;
    fish(-40 + t * 320, 90 + Math.sin(t * 12) * 6, 1, '#ff8a1e', 1);
    fish(280 - t * 320, 140 + Math.sin(t * 9) * 5, 0.75, '#ffd34d', -1);
    g.strokeStyle = '#bfe6ff'; g.lineWidth = 1.5;
    for (let k = 0; k < 6; k++) { const y = (220 - ((t * 240 + k * 40) % 220)); g.beginPath(); g.arc(150 + Math.sin(y / 15 + k) * 5, y, 2 + k % 3, 0, 7); g.stroke() }
  }),
  spiral: () => makeFrames(16, 60, (g, i, n) => {
    g.save(); g.translate(120, 120); g.rotate(i / n * Math.PI * 2 / 6);
    const cols = ['#ff4d6d', '#ffb703', '#3be36a', '#2fb4ff', '#b04dff', '#ff7ad9'];
    for (let k = 0; k < 6; k++) { g.fillStyle = cols[k]; g.beginPath(); g.moveTo(0, 0); for (let r = 0; r <= 130; r += 4) { const u = k / 6 * Math.PI * 2 + r / 38; g.lineTo(Math.cos(u) * r, Math.sin(u) * r) } for (let r = 130; r >= 0; r -= 4) { const u = (k + 0.5) / 6 * Math.PI * 2 + r / 38; g.lineTo(Math.cos(u) * r, Math.sin(u) * r) } g.fill() }
    g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.arc(120, 120, 10, 0, 7); g.fill();
  }),
  finger: () => makeFrames(24, 70, (g, i) => {
    g.fillStyle = '#3b1053'; g.fillRect(0, 0, 240, 240);
    const up = [0, 0, 0, 0, 0, 0, 0, .55, 1.08, .96, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, .7, .3, 0][i];
    if (i >= 8 && i < 21) {                                                                     // paprsky kolem prstu
      g.strokeStyle = i % 4 < 2 ? '#ffd34d' : '#ff5a5a'; g.lineWidth = 6; g.lineCap = 'round';
      const r = i % 4 < 2 ? 0 : 6;
      for (const a of [-2.95, -2.5, -2.05, -1.09, -.64, -.19]) { g.beginPath(); g.moveTo(120 + Math.cos(a) * (52 + r), 74 + Math.sin(a) * (52 + r)); g.lineTo(120 + Math.cos(a) * (74 + r), 74 + Math.sin(a) * (74 + r)); g.stroke() }
    }
    const dy = [0, 8, 0, 8, 0, 6, 12, 4, -4, 0][i] || 0, rot = i >= 10 && i < 21 ? Math.sin((i - 10) / 11 * Math.PI * 4) * .07 : 0;
    g.save(); g.translate(120, 240); g.rotate(rot); g.translate(-120, -240 + dy); middleFinger(g, up); g.restore();
  }),
  loading: () => makeFrames(12, 70, (g, i, n) => {
    for (let k = 0; k < 12; k++) { const u = k / 12 * Math.PI * 2 - Math.PI / 2, a = ((k - i + n) % n) / n; g.fillStyle = `rgba(0,229,255,${0.15 + 0.85 * (1 - a)})`; g.beginPath(); g.arc(120 + Math.cos(u) * 70, 120 + Math.sin(u) * 70, 11, 0, 7); g.fill() }
    g.fillStyle = '#e8f7ff'; g.font = 'bold 22px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Moment...', 120, 120);
  }),
};
const PRESETS = [
  { id: 'p-oci', name: 'Kulaté oči', desc: 'Váš program: oči s náladami, hodiny, teplota venku a budík. Tlačítkem přepínáte.', tags: ['oči', 'hodiny', 'teplota', 'budík'], screens: () => [{ type: 'eyes' }, { type: 'clock' }, { type: 'weather' }] },
  { id: 'p-kocka', name: 'Kočičí oči', desc: 'Zelenožluté oči se svislou zorničkou, které se rozhlížejí a občas přimhouří.', tags: ['oči'], screens: () => [{ type: 'eyes', color: '#c8ff2e', angry: '#ff7a00', w: 70, h: 80, round: .85, pupil: 'slit', pupilR: 18, moods: ['happy', 'sleepy'] }] },
  { id: 'p-robot', name: 'Robot', desc: 'Hranaté červené oči bez zorniček. Občas se zamračí nebo překvapí.', tags: ['oči'], screens: () => [{ type: 'eyes', color: '#ff3030', angry: '#ffb000', w: 74, h: 54, round: .15, gap: 48, pupil: 'none', moods: ['angry', 'surprised'], sleep: false }] },
  { id: 'p-hodiny', name: 'Digitální hodiny', desc: 'Velký čas, den, datum a vteřinový kroužek po obvodu. Čas bere z internetu.', tags: ['hodiny', 'WiFi'], screens: () => [{ type: 'clock' }] },
  { id: 'p-analog', name: 'Ručičkové hodiny', desc: 'Klasický ciferník s vteřinovou ručičkou, dnem a datem.', tags: ['hodiny', 'WiFi'], screens: () => [{ type: 'analog' }] },
  { id: 'p-hodiny-en', name: 'Hodiny anglicky', desc: 'Digitální hodiny s dnem a datem v angličtině, třeba Tuesday a December 22, 2026.', tags: ['hodiny', 'English', 'WiFi'], screens: () => [{ type: 'clock', lang: 'en', alarm: false }] },
  { id: 'p-analog-en', name: 'Ručičkové anglicky', desc: 'Ciferník s anglickým dnem v týdnu a datem (Tuesday, Dec 22).', tags: ['hodiny', 'English', 'WiFi'], screens: () => [{ type: 'analog', lang: 'en' }] },
  { id: 'p-mesic-en', name: 'Den a datum anglicky', desc: 'Velký čas, pod ním anglický den v týdnu a datum s názvem měsíce, každé jinou barvou.', tags: ['text', 'English', 'WiFi'], screens: () => [{ type: 'text', lang: 'en', lines: [{ t: '{cas}', s: 3, c: '#ffffff' }, { t: '{den}', s: 2, c: '#00ffff' }, { t: '{datum}', s: 1, c: '#ffd000' }] }] },
  { id: 'p-teplota', name: 'Teploměr venku', desc: 'Aktuální venkovní teplota z Open-Meteo pro vaše město. Barva se mění podle teploty.', tags: ['teplota', 'WiFi'], screens: () => [{ type: 'weather' }] },
  { id: 'p-vzkaz', name: 'Vzkaz a čas', desc: 'Vlastní text na displeji. Umí vložit čas, datum, den i teplotu.', tags: ['text'], screens: () => [{ type: 'text', lines: [{ t: 'Ahoj!', s: 3, c: '#ffd000' }, { t: '{den}', s: 2, c: '#00ffff' }, { t: '{cas}', s: 2, c: '#ffffff' }] }] },
  { id: 'p-btc', name: 'Cena bitcoinu', desc: 'Aktuální cena BTC, změna za 24 hodin a malý graf. Data z CoinGecko každých 5 minut. Měnu změníte v editoru.', tags: ['bitcoin', 'WiFi'], screens: () => [{ type: 'btc' }] },
  { id: 'p-btc-czk', name: 'Bitcoin v korunách', desc: 'Cena bitcoinu v Kč střídaná s hodinami, každých 10 sekund.', auto: 10, tags: ['bitcoin', 'hodiny', 'WiFi'], screens: () => [{ type: 'btc', currency: 'czk' }, { type: 'clock' }] },
  { id: 'p-kal', name: 'Příští událost', desc: 'Nejbližší událost z vašeho Google nebo Outlook kalendáře a odpočet do ní. Adresu kalendáře zadáte v Nastavení desky.', tags: ['kalendář', 'WiFi'], screens: () => [{ type: 'cal' }] },
  { id: 'p-kal-dnes', name: 'Dnešní program', desc: 'Až čtyři dnešní události s časem, střídané s hodinami každých 10 sekund.', auto: 10, tags: ['kalendář', 'hodiny', 'WiFi'], screens: () => [{ type: 'cal', style: 'today' }, { type: 'clock' }] },
  { id: 'p-srdce', name: 'Tlukoucí srdce', desc: 'Kreslená animace srdce, které tluče. Dá se otevřít v editoru a překreslit.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.heart() }] },
  { id: 'p-planeta', name: 'Planeta s měsícem', desc: 'Zeměkoule a měsíc, který kolem ní obíhá mezi hvězdami.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.orbit() }] },
  { id: 'p-radar', name: 'Radar', desc: 'Zelený radar, který otáčí paprskem a ukazuje body.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.radar() }] },
  { id: 'p-krb', name: 'Krb', desc: 'Útulný cihlový krb s praskajícím ohněm, svíčkami a hodinami na římse.', tags: ['animace'], screens: () => [{ type: 'anim', bg: '#3a2a24', frames: ANIMS.fireplace() }] },
  { id: 'p-krb-vanoce', name: 'Vánoční krb', desc: 'Krb s ohněm, girlandou s blikajícími světýlky, punčochami a dárky.', tags: ['animace', 'Vánoce'], screens: () => [{ type: 'anim', bg: '#2a1420', frames: ANIMS.fireplaceXmas() }] },
  { id: 'p-snih', name: 'Sněžení', desc: 'Vánoční stromeček s blikajícími světýlky a padajícím sněhem.', tags: ['animace', 'Vánoce'], screens: () => [{ type: 'anim', bg: '#0b1638', frames: ANIMS.snow() }] },
  { id: 'p-ohnostroj', name: 'Ohňostroj', desc: 'Tři rakety vyletí a rozprsknou se do barevných jisker.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.fireworks() }] },
  { id: 'p-tabak', name: 'Táborák', desc: 'Plápolající oheň s poletujícími jiskrami.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.fire() }] },
  { id: 'p-akvarium', name: 'Akvárium', desc: 'Dvě rybky plavou mezi vlnícími se řasami a stoupají bublinky.', tags: ['animace'], screens: () => [{ type: 'anim', bg: '#0a4a7a', frames: ANIMS.aquarium() }] },
  { id: 'p-spirala', name: 'Duhová spirála', desc: 'Otáčející se barevná spirála, trochu hypnotická.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.spiral() }] },
  { id: 'p-fakac', name: 'Fakáč', desc: 'Kreslená ruka zatřese pěstí a vztyčí prostředníček.', tags: ['animace'], screens: () => [{ type: 'anim', bg: '#3b1053', frames: ANIMS.finger() }] },
  { id: 'p-nacitani', name: 'Načítání', desc: 'Kroužek teček, který se točí kolem nápisu. Hodí se třeba při startu.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.loading() }] },
  { id: 'p-vse', name: 'Všechno dohromady', auto: 15, desc: 'Oči, oboje hodiny, teplota a vzkaz. Střídají se samy každých 15 s.', tags: ['oči', 'hodiny', 'teplota', 'text'], screens: () => [{ type: 'eyes' }, { type: 'clock' }, { type: 'analog' }, { type: 'weather' }, { type: 'text', lines: [{ t: 'Hezký den!', s: 2, c: '#ff8ad8' }] }] },
];
const presetCache = {};
function presetProject(p) { return presetCache[p.id] || (presetCache[p.id] = { id: p.id, name: p.name, auto: p.auto, preset: true, screens: p.screens().map(s => Object.assign({ id: uid() }, DEF[s.type] ? clone(DEF[s.type]) : {}, s)) }) }
