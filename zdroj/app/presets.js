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
function heartPath(g, cx, cy, s) {
  g.beginPath(); g.moveTo(cx, cy + 0.9 * s);
  g.bezierCurveTo(cx - 1.6 * s, cy - 0.1 * s, cx - 0.95 * s, cy - 1.25 * s, cx, cy - 0.45 * s);
  g.bezierCurveTo(cx + 0.95 * s, cy - 1.25 * s, cx + 1.6 * s, cy - 0.1 * s, cx, cy + 0.9 * s);
  g.closePath();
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
};
const PRESETS = [
  { id: 'p-oci', name: 'Kulaté oči', desc: 'Váš program: oči s náladami, hodiny, teplota venku a budík. Tlačítkem přepínáte.', tags: ['oči', 'hodiny', 'teplota', 'budík'], screens: () => [{ type: 'eyes' }, { type: 'clock' }, { type: 'weather' }] },
  { id: 'p-kocka', name: 'Kočičí oči', desc: 'Zelenožluté oči se svislou zorničkou, které se rozhlížejí a občas přimhouří.', tags: ['oči'], screens: () => [{ type: 'eyes', color: '#c8ff2e', angry: '#ff7a00', w: 70, h: 80, round: .85, pupil: 'slit', pupilR: 18, moods: ['happy', 'sleepy'] }] },
  { id: 'p-robot', name: 'Robot', desc: 'Hranaté červené oči bez zorniček. Občas se zamračí nebo překvapí.', tags: ['oči'], screens: () => [{ type: 'eyes', color: '#ff3030', angry: '#ffb000', w: 74, h: 54, round: .15, gap: 48, pupil: 'none', moods: ['angry', 'surprised'], sleep: false }] },
  { id: 'p-hodiny', name: 'Digitální hodiny', desc: 'Velký čas, den, datum a vteřinový kroužek po obvodu. Čas bere z internetu.', tags: ['hodiny', 'WiFi'], screens: () => [{ type: 'clock' }] },
  { id: 'p-analog', name: 'Ručičkové hodiny', desc: 'Klasický ciferník s vteřinovou ručičkou, dnem a datem.', tags: ['hodiny', 'WiFi'], screens: () => [{ type: 'analog' }] },
  { id: 'p-teplota', name: 'Teploměr venku', desc: 'Aktuální venkovní teplota z Open-Meteo pro vaše město. Barva se mění podle teploty.', tags: ['teplota', 'WiFi'], screens: () => [{ type: 'weather' }] },
  { id: 'p-vzkaz', name: 'Vzkaz a čas', desc: 'Vlastní text na displeji. Umí vložit čas, datum, den i teplotu.', tags: ['text'], screens: () => [{ type: 'text', lines: [{ t: 'Ahoj!', s: 3, c: '#ffd000' }, { t: '{den}', s: 2, c: '#00ffff' }, { t: '{cas}', s: 2, c: '#ffffff' }] }] },
  { id: 'p-btc', name: 'Cena bitcoinu', desc: 'Aktuální cena BTC, změna za 24 hodin a malý graf. Data z CoinGecko každých 5 minut. Měnu změníte v editoru.', tags: ['bitcoin', 'WiFi'], screens: () => [{ type: 'btc' }] },
  { id: 'p-btc-czk', name: 'Bitcoin v korunách', desc: 'Cena bitcoinu v Kč střídaná s hodinami, každých 10 sekund.', auto: 10, tags: ['bitcoin', 'hodiny', 'WiFi'], screens: () => [{ type: 'btc', currency: 'czk' }, { type: 'clock' }] },
  { id: 'p-srdce', name: 'Tlukoucí srdce', desc: 'Kreslená animace srdce, které tluče. Dá se otevřít v editoru a překreslit.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.heart() }] },
  { id: 'p-planeta', name: 'Planeta s měsícem', desc: 'Zeměkoule a měsíc, který kolem ní obíhá mezi hvězdami.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.orbit() }] },
  { id: 'p-radar', name: 'Radar', desc: 'Zelený radar, který otáčí paprskem a ukazuje body.', tags: ['animace'], screens: () => [{ type: 'anim', frames: ANIMS.radar() }] },
  { id: 'p-vse', name: 'Všechno dohromady', auto: 15, desc: 'Oči, oboje hodiny, teplota a vzkaz. Střídají se samy každých 15 s.', tags: ['oči', 'hodiny', 'teplota', 'text'], screens: () => [{ type: 'eyes' }, { type: 'clock' }, { type: 'analog' }, { type: 'weather' }, { type: 'text', lines: [{ t: 'Hezky den!', s: 2, c: '#ff8ad8' }] }] },
];
const presetCache = {};
function presetProject(p) { return presetCache[p.id] || (presetCache[p.id] = { id: p.id, name: p.name, auto: p.auto, preset: true, screens: p.screens().map(s => Object.assign({ id: uid() }, DEF[s.type] ? clone(DEF[s.type]) : {}, s)) }) }
