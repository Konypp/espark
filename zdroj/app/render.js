/* ===================== Vykreslovani obrazovek (stejna logika jako firmware) ===================== */
const DNY = { cs: ['Neděle','Pondělí','Úterý','Středa','Čtvrtek','Pátek','Sobota'], en: ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'] };
const MESICE = { cs: ['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'], en: ['January','February','March','April','May','June','July','August','September','October','November','December'] };
const jaz = b => b && b.lang === 'en' ? 'en' : 'cs';
const datumText = (d, l, kratce) => l === 'en' ? (kratce ? `${MESICE.en[d.getMonth()].slice(0, 3)} ${d.getDate()}` : `${MESICE.en[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`) : (kratce ? `${d.getDate()}. ${d.getMonth() + 1}.` : `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`);
const MOODS = [['happy','veselá'],['sleepy','ospalá'],['angry','naštvaná'],['surprised','překvapená']];
const FONT = ['', '18px Arial, Helvetica, sans-serif', 'bold 23px Arial, Helvetica, sans-serif', 'bold 46px Arial, Helvetica, sans-serif'];
const VYSKA = [0, 22, 30, 52];
const SEDA = '#404040';
// znaky, ktere umi pismo v desce (ASCII + ISO-8859-2); ostatni jako v firmwaru
const LATIN2 = new Set(new TextDecoder('iso-8859-2').decode(Uint8Array.from({ length: 96 }, (_, i) => 0xA0 + i)));
const naDisplej = s => Array.from(String(s ?? '')).map(c => { const k = c.codePointAt(0); return k >= 0x20 && k < 0x7f || LATIN2.has(c) ? c : k === 0x2013 || k === 0x2014 ? '-' : k === 0x201E || k === 0x201C || k === 0x201D ? '"' : k === 0x2018 || k === 0x2019 || k === 0x201A ? "'" : k === 0x2026 ? '.' : k < 0x2000 ? '?' : '' }).join('');
const bezDiakritiky = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '?');

/* barva tak, jak ji ukaze displej (RGB565) */
const q565 = {};
function q(hex) {
  if (q565[hex]) return q565[hex];
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#000000';
  const v = parseInt(m[1], 16), r = (v >> 16) & 0xf8, g = (v >> 8) & 0xfc, b = v & 0xf8;
  const e = (r | r >> 5) << 16 | (g | g >> 6) << 8 | (b | b >> 5);
  return q565[hex] = '#' + e.toString(16).padStart(6, '0');
}
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a));

/* vychozi hodnoty kazdeho typu obrazovky (stejne jako ve firmware) */
const DEF = {
  eyes: { bg: '#000000', color: '#00ffff', angry: '#ffa500', pupilColor: '#000000', w: 62, h: 86, gap: 44, y: 115, round: 1, pupil: 'round', pupilR: 16, glint: true, look: true, blink: true, sleep: true, moodEvery: 8, moods: ['happy', 'sleepy', 'angry', 'surprised'] },
  clock: { bg: '#000000', color: '#ffffff', accent: '#00ffff', accent2: '#ffff00', ring: true, date: true, day: true, alarm: true, lang: 'cs' },
  analog: { bg: '#000000', color: '#ffffff', accent: '#00ffff', accent2: '#ff3030', ring: true, date: true, day: true, lang: 'cs' },
  weather: { bg: '#000000', accent: '#00ffff', label: 'Venku' },
  text: { bg: '#000000', blink: false, lang: 'cs', lines: [{ t: 'Ahoj!', s: 3, c: '#ffff00' }, { t: '{cas}', s: 2, c: '#ffffff' }] },
  anim: { bg: '#000000', frames: [] },
  cal: { bg: '#000000', color: '#ffffff', accent: '#00ffff', accent2: '#ffd000', style: 'next', label: '' },
  btc: { bg: '#000000', color: '#ffffff', accent: '#f7931a', up: '#2ee66b', down: '#ff4d4d', currency: 'usd', chart: true, label: 'Bitcoin' },
};
const full = s => Object.assign({}, DEF[s.type] || {}, s);

class Player {
  constructor(cv, project, opts = {}) {
    this.cv = cv; this.g = cv.getContext('2d'); this.p = project; this.o = opts;
    this.idx = 0; this.nalada = 'normal'; this.px = 0; this.py = 0; this.cx = 0; this.cy = 0;
    this.nextLook = 0; this.nextMood = 4000; this.nextBlink = 1500; this.blinkAt = 0;
    this.frame = 0; this.nextFrame = 0; this.nextSwitch = 0; this.t0 = performance.now();
  }
  set(project) { this.p = project; if (this.idx >= this.screens().length) this.idx = 0; this.frame = 0; }
  screens() { return this.p.screens || []; }
  settings() { return this.o.settings ? this.o.settings() : {}; }
  next() { const n = this.screens().length; if (n) { this.idx = (this.idx + 1) % n; this.frame = 0; this.nextFrame = 0; this.nextSwitch = 0 } }
  draw(now) {
    const t = now - this.t0, g = this.g, S = this.settings();
    g.setTransform(this.cv.width / 240, 0, 0, this.cv.height / 240, 0, 0);
    const list = this.screens();
    if (this.o.cycle && list.length > 1) {
      if (!this.nextSwitch) this.nextSwitch = t + this.o.cycle;
      if (t > this.nextSwitch) { this.next(); this.nextSwitch = t + this.o.cycle }
    }
    const s = full(list[this.o.only ?? this.idx] || { type: 'text', lines: [{ t: 'zadna obrazovka', s: 1, c: '#888888' }] });
    g.fillStyle = q(s.bg); g.fillRect(0, 0, 240, 240);
    const f = { cal: this.cal, btc: this.btc, eyes: this.eyes, clock: this.clock, analog: this.analog, weather: this.weather, text: this.text, anim: this.anim }[s.type];
    if (f) f.call(this, s, t, S);
  }
  /* --- primitiva jako Adafruit GFX --- */
  circ(x, y, r, c) { const g = this.g; g.fillStyle = q(c); g.beginPath(); g.arc(x + .5, y + .5, r + .5, 0, 7); g.fill() }
  rrect(x, y, w, h, r, c) { const g = this.g; g.fillStyle = q(c); g.beginPath(); g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); g.fill() }
  tri(a, b, c, d, e, f, col) { const g = this.g; g.fillStyle = q(col); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(e, f); g.closePath(); g.fill() }
  txt(text, y, vel, c, x = 120) {
    const g = this.g; text = naDisplej(text);
    g.font = FONT[vel]; g.fillStyle = q(c); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const m = g.measureText(text), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    g.fillText(text, x - w / 2 + m.actualBoundingBoxLeft, y - h / 2 + m.actualBoundingBoxAscent);
    return w;
  }
  now() { return this.o.time ? this.o.time() : new Date() }
  noc(S) {
    if (!(S.night?.on ?? true)) return false;
    const h = this.now().getHours(), a = S.night?.from ?? 22, b = S.night?.to ?? 6;
    return a > b ? (h >= a || h < b) : (h >= a && h < b);
  }
  /* --- oci --- */
  oko(b, x, y, ot, druh, leve, barva) {
    const T = Math.trunc;
    if (druh === 'happy') { const r = T(b.w * 34 / 62); this.circ(x, y + 10, r, barva); this.circ(x, y + 22, r, b.bg); return }
    if (druh === 'sleep') { this.rrect(x - T(b.w / 2) + 1, y + 14, b.w - 2, 8, 4, barva); return }
    let w = b.w, h = b.h;
    if (druh === 'surprised') { w = T(w * 74 / 62); h = T(h * 98 / 86) }
    h = Math.max(6, T(h * ot));
    this.rrect(x - T(w / 2), y - T(h / 2), w, h, T((Math.min(w, h) / 2 - 1) * b.round), barva);
    if (h > 40 && b.pupil !== 'none') {
      const zx = T(x + this.px * .35), zy = T(y + this.py * .35); let zr = b.pupilR;
      if (druh === 'surprised') zr = T(zr * 3 / 4);
      if (b.pupil === 'round') this.circ(zx, zy, zr, b.pupilColor);
      else { const v = Math.min(T(zr * 3 / 2), T(h / 2) - 8); this.rrect(zx - T(zr / 3), zy - v, T(zr * 2 / 3), 2 * v, T(zr / 3), b.pupilColor) }
      if (b.glint) this.circ(zx + T(zr * 6 / 16), zy - T(zr * 6 / 16), Math.max(2, T(zr * 5 / 16)), '#ffffff');
    }
    if (druh === 'sleepy') this.g.fillStyle = q(b.bg), this.g.fillRect(x - T(w / 2) - 8, y - T(h / 2) - 9, w + 16, T(h / 2) + 3);
    if (druh === 'angry') {
      const t = y - T(h / 2) - 7, d = y - 4, a = x - T(w / 2) - 8, e = x + T(w / 2) + 8;
      leve ? this.tri(a, t, e, t, e, d, b.bg) : this.tri(a, t, e, t, a, d, b.bg);
    }
  }
  eyes(b, t, S) {
    const lx = 120 - b.gap, rx = 120 + b.gap;
    if ((b.sleep && this.noc(S) && !this.o.awake) || this.o.forceSleep) {
      const d = Math.trunc(4 * Math.sin(t / 900));
      this.oko(b, lx, b.y + d, 1, 'sleep', true, b.color); this.oko(b, rx, b.y + d, 1, 'sleep', false, b.color);
      const k = Math.floor(t / 700) % 4, g = this.g; g.fillStyle = q(b.color); g.textBaseline = 'top';
      for (let i = 0; i < k; i++) { g.font = `bold ${(i + 2) * 8}px monospace`; g.fillText('z', 140 + i * 18, 80 - i * 22) }
      return;
    }
    if (b.look && t > this.nextLook) { this.cx = rnd(-22, 23); this.cy = rnd(-14, 15); this.nextLook = t + rnd(900, 3000) }
    if (!b.look) this.cx = this.cy = 0;
    this.px += (this.cx - this.px) * .25; this.py += (this.cy - this.py) * .25;
    const moods = b.moods || [];
    if (this.o.mood) this.nalada = this.o.mood();
    else if (t > this.nextMood) {
      if (this.nalada === 'normal' && moods.length) { this.nalada = moods[rnd(0, moods.length)]; this.nextMood = t + rnd(2000, 3500) }
      else { this.nalada = 'normal'; this.nextMood = t + rnd(b.moodEvery * 600, b.moodEvery * 1250) }
    }
    if (!moods.length && !this.o.mood) this.nalada = 'normal';
    let ot = 1;
    if (b.blink) {
      if (t > this.nextBlink) { this.blinkAt = t; this.nextBlink = t + rnd(2000, 5500) }
      const m = t - this.blinkAt; if (this.blinkAt > 0 && m < 240) ot = Math.abs(m - 120) / 120;
    }
    const c = this.nalada === 'angry' ? b.angry : b.color;
    this.oko(b, Math.trunc(lx + this.px), Math.trunc(b.y + this.py), ot, this.nalada, true, c);
    this.oko(b, Math.trunc(rx + this.px), Math.trunc(b.y + this.py), ot, this.nalada, false, c);
  }
  /* --- hodiny --- */
  clock(b, t, S) {
    const d = this.now(), g = this.g;
    if (b.ring) for (let i = 0; i < 60; i++) { const u = i * Math.PI / 30 - Math.PI / 2; this.circ(Math.trunc(120 + 111 * Math.cos(u)), Math.trunc(120 + 111 * Math.sin(u)), i % 5 ? 2 : 4, i <= d.getSeconds() ? b.accent : SEDA) }
    this.txt(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, 112, 3, b.color);
    if (b.day) this.txt(DNY[jaz(b)][d.getDay()], 62, 2, b.accent);
    if (b.date) this.txt(datumText(d, jaz(b)), 157, 1, b.color);
    if (b.alarm) { const a = S.alarm || {}; const en = jaz(b) === 'en'; this.txt(a.on ? `${en ? 'alarm' : 'budík'} ${a.h ?? 7}:${String(a.m ?? 0).padStart(2, '0')}` : en ? 'alarm off' : 'budík vypnutý', 186, 1, a.on ? b.accent2 : SEDA) }
  }
  ruc(u, l, w, c) {
    u -= Math.PI / 2; const cx = Math.cos(u), sy = Math.sin(u), x = 120 + l * cx, y = 120 + l * sy, ox = -sy * w / 2, oy = cx * w / 2;
    this.tri(120 + ox, 120 + oy, 120 - ox, 120 - oy, x, y, c); this.circ(Math.trunc(x), Math.trunc(y), Math.max(1, w / 2 - 1), c);
  }
  analog(b) {
    const d = this.now();
    for (let i = 0; i < 60; i++) {
      const u = i * Math.PI / 30 - Math.PI / 2, x = Math.trunc(120 + 106 * Math.cos(u)), y = Math.trunc(120 + 106 * Math.sin(u));
      if (i % 5 === 0) this.circ(x, y, 4, b.color); else if (b.ring) this.circ(x, y, 1, SEDA);
    }
    if (b.day) this.txt(DNY[jaz(b)][d.getDay()], 72, 1, b.accent);
    if (b.date) this.txt(datumText(d, jaz(b), true), 172, 1, b.color);
    const h = d.getHours(), m = d.getMinutes(), s = d.getSeconds();
    this.ruc(((h % 12) + m / 60) * Math.PI / 6, 58, 10, b.color);
    this.ruc((m + s / 60) * Math.PI / 30, 86, 6, b.color);
    this.ruc(s * Math.PI / 30, 94, 2, b.accent2);
    this.circ(120, 120, 6, b.accent2);
  }
  /* --- teplota (v nahledu ukazkova) --- */
  weather(b) {
    const tp = this.o.temp ?? 12, c = tp < 5 ? '#5bb4ff' : tp < 18 ? '#00ffff' : tp < 27 ? '#ffff00' : '#ff0000';
    this.txt(b.label, 58, 2, b.accent);
    const txt = `${Math.round(tp)} C`, w = this.txt(txt, 118, 3, c), k = 120 + Math.trunc(w / 2), g = this.g;
    g.strokeStyle = q(c); g.lineWidth = 2; g.beginPath(); g.arc(k - 40 + .5, 105 + .5, 4.5, 0, 7); g.stroke();
    g.lineWidth = 1; g.strokeStyle = q(SEDA); g.beginPath(); g.roundRect(50.5, 160.5, 139, 15, 8); g.stroke();
    this.rrect(54, 164, Math.max(8, Math.min(132, Math.trunc((tp + 15) / 55 * 132))), 8, 4, c);
  }
  /* --- kalendar (v nahledu ukazkove udalosti) --- */
  fit(text, y, w, v1, v2, c, x = 120) {
    const g = this.g; text = naDisplej(text); g.font = FONT[v1];
    const mw = t => { const m = g.measureText(t); return m.actualBoundingBoxLeft + m.actualBoundingBoxRight };
    if (mw(text) <= w) return this.txt(text, y, v1, c, x);
    g.font = FONT[v2]; let t = text;
    for (let n = text.length; n > 1 && mw(t) > w; n--) t = text.slice(0, n - 2) + '..';
    return this.txt(t, y, v2, c, x);
  }
  cal(b) {
    const d = this.now(), ev = sampleEvents(d);
    if (b.style === 'today') {
      this.txt(b.label || 'Dnes', 48, 2, b.accent);
      ev.filter(e => e.dnes).slice(0, 4).forEach((e, r) => {
        const y = [86, 116, 146, 176][r], pul = Math.trunc(Math.sqrt(118 * 118 - (y - 120) ** 2)) - 14;
        this.fit(e.cas, y, 60, 2, 1, b.accent2, 120 - pul + 30); this.fit(e.nazev, y, 2 * pul - 70, 1, 1, b.color, 155);
      });
    } else {
      const e = ev[0];
      this.txt(b.label || 'Příští událost', 52, 1, b.accent);
      this.fit(e.nazev, 95, 196, 2, 1, b.color);
      this.txt(`dnes ${e.cas}`, 132, 1, b.color);
      this.txt(e.za, 172, 2, b.accent2);
    }
  }
  /* --- bitcoin --- */
  btc(b) {
    const k = btcData(b.currency), g = this.g;
    this.txt(b.label, 52, 2, b.accent);
    const t = fmtCena(k.cena, b.currency);
    g.font = FONT[3]; const m = g.measureText(t), velke = m.actualBoundingBoxLeft + m.actualBoundingBoxRight <= 200;
    this.txt(t, velke ? 100 : 98, velke ? 3 : 2, b.color);
    const smer = k.zmena >= 0 ? b.up : b.down;
    this.txt(`${{ usd: 'USD', czk: 'Kč', eur: 'EUR' }[b.currency]}  ${k.zmena >= 0 ? '+' : ''}${k.zmena.toFixed(2)} %`, 138, 1, smer);
    if (b.chart && k.graf.length > 1) {
      const lo = Math.min(...k.graf), hi = Math.max(lo + 1, ...k.graf), n = k.graf.length;
      g.strokeStyle = q(smer); g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
      k.graf.forEach((v, i) => { const x = 48 + i * 144 / (n - 1), y = 156 + 38 - (v - lo) / (hi - lo) * 38; i ? g.lineTo(x, y + .5) : g.moveTo(x, y + .5) });
      g.stroke(); this.txt('24 h', 208, 1, SEDA);
    }
  }
  /* --- text --- */
  dosad(s, l = 'cs') {
    const d = this.now();
    return String(s).replace(/\{cas\}/g, `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`)
      .replace(/\{datum\}/g, datumText(d, l)).replace(/\{mesic\}/g, MESICE[l][d.getMonth()])
      .replace(/\{den\}/g, DNY[l][d.getDay()]).replace(/\{btc\}/g, () => { const k = btcData('usd'); return fmtCena(k.cena, 'usd') }).replace(/\{teplota\}/g, `${Math.round(this.o.temp ?? 12)} °C`);
  }
  text(b, t) {
    if (b.blink && Math.floor(t / 600) % 2) return;
    const L = (b.lines || []).slice(0, 4);
    let y = 120 - Math.trunc(L.reduce((a, r, i) => a + VYSKA[r.s || 2] + (i ? 10 : 0), 0) / 2);
    L.forEach((r, i) => { if (i) y += 10; const v = r.s || 2; this.txt(this.dosad(r.t, jaz(b)), y + VYSKA[v] / 2, v, r.c); y += VYSKA[v] });
  }
  /* --- animace --- */
  anim(b, t) {
    const F = b.frames || [];
    if (!F.length) { this.txt('prázdná animace', 120, 1, SEDA); return }
    if (this.o.frame != null) { const im = frameImg(F[this.o.frame()] || F[0]); if (im) this.g.drawImage(im, 0, 0, 240, 240); return }
    if (this.frame >= F.length) this.frame = 0;
    const im = frameImg(F[this.frame]); if (im) this.g.drawImage(im, 0, 0, 240, 240);
    if (t >= this.nextFrame) { this.nextFrame = t + (F[this.frame].ms || 100); this.frame = (this.frame + 1) % F.length }
  }
}
/* ukazkove udalosti pro nahled kalendare */
function sampleEvents(d) {
  const m = d.getHours() * 60 + d.getMinutes(), next = Math.min(23 * 60 + 30, m + 95), h = x => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  return [{ nazev: 'Schůzka s Janou', cas: h(next - next % 15), za: 'za 1 h 35 min', dnes: true }, { nazev: 'Trénink', cas: '17:30', dnes: true }, { nazev: 'Nákup na večer', cas: '19:00', dnes: true }];
}
/* cena bitcoinu pro nahled: zkusi CoinGecko, jinak ukazkova data */
const btcCache = {};
function btcData(mena = 'usd') {
  let k = btcCache[mena];
  if (!k) {
    const base = { usd: 98000, czk: 2150000, eur: 91000 }[mena] || 98000, graf = [];
    let v = base * .985; for (let i = 0; i < 48; i++) { v *= 1 + Math.sin(i * 1.7) * .002 + .0004; graf.push(v) }
    k = btcCache[mena] = { cena: graf[47], zmena: (graf[47] - graf[0]) / graf[0] * 100, graf, ukazka: true, t: 0 };
  }
  if (Date.now() - k.t > 300000) {
    k.t = Date.now();
    fetch(`https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=${mena}&days=1`).then(r => r.ok ? r.json() : null).then(j => {
      const p = j?.prices; if (!p || p.length < 2) return;
      const n = p.length, graf = Array.from({ length: 48 }, (_, i) => p[Math.round(i * (n - 1) / 47)][1]);
      Object.assign(k, { cena: p[n - 1][1], zmena: (p[n - 1][1] - p[0][1]) / p[0][1] * 100, graf, ukazka: false });
    }).catch(() => { });
  }
  return k;
}
function fmtCena(v, mena) { const t = Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return mena === 'usd' ? '$' + t : t }

/* snimky animace drzime jako dataURL (PNG); obrazky si pamatujeme */
const imgCache = new Map();
function frameImg(f) {
  if (!f) return null;
  if (f.canvas) return f.canvas;
  let im = imgCache.get(f.src);
  if (!im) { im = new Image(); im.src = f.src; imgCache.set(f.src, im) }
  return im.complete ? im : null;
}

/* smycka vsech nahledu */
const players = new Set();
(function loop(now) {
  for (const p of players) if (p.cv.isConnected && p.cv.offsetParent !== null) { try { p.draw(now) } catch (e) { console.error(e) } }
  requestAnimationFrame(loop);
})(performance.now());
