/* ===================== Kreslici editor animaci ===================== */
const TOOLS = [['pen', 'Štětec'], ['eraser', 'Guma'], ['line', 'Čára'], ['rect', 'Obdélník'], ['ellipse', 'Kruh'], ['fill', 'Výplň'], ['text', 'Text'], ['pick', 'Kapátko']];
const SWATCH = ['#ffffff', '#000000', '#ff3030', '#ff8a00', '#ffd000', '#3be36a', '#00ffff', '#2f6bff', '#b04dff', '#ff5fbf', '#8a5a2b', '#808080'];
const bgCol = () => paint.scr?.bg || '#000000';
const paint = { tool: 'pen', color: '#00ffff', size: 8, filled: true, onion: true, cur: 0, playing: false, scr: null, undo: new Map(), onChange: null };

function ensureCanvas(f) {
  if (f.canvas) return f.canvas;
  const cv = el('canvas', { width: 240, height: 240 }), g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = bgCol(); g.fillRect(0, 0, 240, 240);
  if (f.src) { const im = new Image(); im.onload = () => { g.drawImage(im, 0, 0, 240, 240); paintRedraw(); paintThumbs() }; im.src = f.src }
  f.canvas = cv; return cv;
}
const blankFrame = ms => { const f = { ms: ms || 100 }; ensureCanvas(f); return f };
function frameToSrc(f) { if (f.canvas) f.src = f.canvas.toDataURL('image/png'); return { src: f.src, ms: f.ms } }

let pv, pg, drag = null;
function paintRedraw(overlay) {
  if (!pv || !paint.scr) return;
  const F = paint.scr.frames, f = F[paint.cur];
  pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalAlpha = 1;
  pg.fillStyle = '#000'; pg.fillRect(0, 0, 240, 240);
  if (f) pg.drawImage(ensureCanvas(f), 0, 0);
  if (paint.onion && paint.cur > 0 && !paint.playing) { pg.globalAlpha = .3; pg.drawImage(ensureCanvas(F[paint.cur - 1]), 0, 0); pg.globalAlpha = 1 }
  if (overlay) overlay(pg);
}
function paintThumbs() {
  const st = $('pt-strip'); if (!st || !paint.scr) return;
  st.textContent = '';
  paint.scr.frames.forEach((f, i) => {
    const c = el('canvas', { width: 64, height: 64 }); c.getContext('2d').drawImage(ensureCanvas(f), 0, 0, 64, 64);
    st.append(el('div', { class: 'fr' + (i === paint.cur ? ' on' : ''), role: 'button', tabindex: '0', 'aria-label': 'Snímek ' + (i + 1), onclick: () => paintSelect(i), onkeydown: e => { if (e.key === 'Enter') paintSelect(i) } }, c, `${i + 1} · ${f.ms} ms`));
  });
  st.children[paint.cur]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('pt-ms').value = paint.scr.frames[paint.cur]?.ms ?? 100;
  $('pt-count').textContent = `Snímek ${paint.cur + 1} z ${paint.scr.frames.length}`;
}
function paintSelect(i) { paint.cur = Math.max(0, Math.min(i, paint.scr.frames.length - 1)); paintRedraw(); paintThumbs() }
function changed() { paintThumbs(); paint.onChange && paint.onChange() }
function pushUndo() {
  const f = paint.scr.frames[paint.cur]; if (!f) return;
  const st = paint.undo.get(f) || []; st.push(ensureCanvas(f).getContext('2d').getImageData(0, 0, 240, 240)); if (st.length > 30) st.shift(); paint.undo.set(f, st);
}
function undo() { const f = paint.scr?.frames[paint.cur], st = f && paint.undo.get(f); if (st?.length) { ensureCanvas(f).getContext('2d').putImageData(st.pop(), 0, 0); paintRedraw(); changed() } }

function floodFill(g, x, y, hexc) {
  const im = g.getImageData(0, 0, 240, 240), d = im.data, i0 = (y * 240 + x) * 4, t = [d[i0], d[i0 + 1], d[i0 + 2]];
  const v = parseInt(hexc.slice(1), 16), nc = [v >> 16, v >> 8 & 255, v & 255];
  if (Math.abs(t[0] - nc[0]) + Math.abs(t[1] - nc[1]) + Math.abs(t[2] - nc[2]) < 4) return;
  const same = i => Math.abs(d[i] - t[0]) + Math.abs(d[i + 1] - t[1]) + Math.abs(d[i + 2] - t[2]) < 60;
  const stack = [[x, y]], seen = new Uint8Array(240 * 240);
  while (stack.length) {
    let [cx, cy] = stack.pop(); let i = cy * 240 + cx;
    while (cx >= 0 && !seen[i] && same(i * 4)) { cx--; i-- } cx++; i++;
    let up = false, dn = false;
    while (cx < 240 && !seen[i] && same(i * 4)) {
      seen[i] = 1; d[i * 4] = nc[0]; d[i * 4 + 1] = nc[1]; d[i * 4 + 2] = nc[2]; d[i * 4 + 3] = 255;
      if (cy > 0) { const u = i - 240; if (!seen[u] && same(u * 4)) { if (!up) { stack.push([cx, cy - 1]); up = true } } else up = false }
      if (cy < 239) { const w = i + 240; if (!seen[w] && same(w * 4)) { if (!dn) { stack.push([cx, cy + 1]); dn = true } } else dn = false }
      cx++; i++;
    }
  }
  g.putImageData(im, 0, 0);
}
function shape(g, t, a, b) {
  g.strokeStyle = g.fillStyle = paint.tool === 'eraser' ? bgCol() : paint.color; g.lineWidth = paint.size; g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (t === 'line') { g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); return }
  if (t === 'rect') g.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  if (t === 'ellipse') g.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, 7);
  paint.filled ? g.fill() : g.stroke();
}
function pos(e) { const r = pv.getBoundingClientRect(); return { x: Math.max(0, Math.min(239, (e.clientX - r.left) / r.width * 240)), y: Math.max(0, Math.min(239, (e.clientY - r.top) / r.height * 240)) } }

async function placeText(p) {
  const inp = el('input', { type: 'text', value: 'Ahoj', 'aria-label': 'Text' }), sz = el('input', { type: 'range', min: 12, max: 120, value: 40, 'aria-label': 'Velikost' });
  if (!await ask('Vložit text', el('div', { style: 'display:grid;gap:10px' }, el('label', {}, 'Text', inp), el('label', {}, 'Velikost písma', sz)), 'Vložit')) return;
  pushUndo(); const g = ensureCanvas(paint.scr.frames[paint.cur]).getContext('2d');
  g.font = `bold ${sz.value}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = paint.color; g.fillText(inp.value, p.x, p.y);
  paintRedraw(); changed();
}

function paintDown(e) {
  if (paint.playing || !paint.scr.frames.length) return;
  const p = pos(e), f = paint.scr.frames[paint.cur], g = ensureCanvas(f).getContext('2d');
  if (paint.tool === 'pick') { const d = g.getImageData(p.x | 0, p.y | 0, 1, 1).data; paint.color = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''); $('pt-color').value = paint.color; paint.tool = 'pen'; paintTools(); return }
  if (paint.tool === 'text') { placeText(p); return }
  pushUndo();
  if (paint.tool === 'fill') { floodFill(g, p.x | 0, p.y | 0, paint.color); paintRedraw(); changed(); return }
  pv.setPointerCapture(e.pointerId);
  drag = { a: p, last: p };
  if (paint.tool === 'pen' || paint.tool === 'eraser') { shape(g, 'line', p, { x: p.x + .01, y: p.y }); paintRedraw() }
}
function paintMove(e) {
  if (!drag) return;
  const p = pos(e), g = ensureCanvas(paint.scr.frames[paint.cur]).getContext('2d');
  if (paint.tool === 'pen' || paint.tool === 'eraser') { shape(g, 'line', drag.last, p); drag.last = p; paintRedraw() }
  else { drag.last = p; paintRedraw(o => shape(o, paint.tool, drag.a, p)) }
}
function paintUp() {
  if (!drag) return;
  const g = ensureCanvas(paint.scr.frames[paint.cur]).getContext('2d');
  if (!['pen', 'eraser'].includes(paint.tool)) shape(g, paint.tool, drag.a, drag.last);
  drag = null; paintRedraw(); changed();
}
function paintTools() { for (const b of document.querySelectorAll('#pt-tools button')) b.setAttribute('aria-pressed', b.dataset.t === paint.tool) }

/* import obrazku nebo animovaneho GIFu jako snimku */
async function importImages(list) {
  if (!paint.scr) return;
  let added = 0;
  for (const file of list) {
    const draws = [];
    try {
      if ('ImageDecoder' in window && /gif|webp|png/.test(file.type)) {
        const dec = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type }); await dec.tracks.ready;
        const n = Math.min(dec.tracks.selectedTrack?.frameCount || 1, 120);
        for (let i = 0; i < n; i++) { const r = await dec.decode({ frameIndex: i }); draws.push({ img: r.image, ms: Math.max(20, Math.round((r.image.duration || 100000) / 1000)) }) }
      } else { const bm = await createImageBitmap(file); draws.push({ img: bm, ms: 500 }) }
    } catch (e) { const bm = await createImageBitmap(file).catch(() => null); if (bm) draws.push({ img: bm, ms: 500 }) }
    for (const d of draws) {
      const f = blankFrame(d.ms), g = f.canvas.getContext('2d'), w = d.img.displayWidth || d.img.width, h = d.img.displayHeight || d.img.height, k = Math.max(240 / w, 240 / h);
      g.drawImage(d.img, (240 - w * k) / 2, (240 - h * k) / 2, w * k, h * k); d.img.close?.();
      paint.scr.frames.splice(paint.cur + 1 + added, 0, f); added++;
    }
  }
  if (added) { paint.cur = Math.min(paint.cur + 1, paint.scr.frames.length - 1); if (paint.scr.frames.length > added && !paint.scr.frames[0]) paint.cur = 0; paintRedraw(); changed() }
}
/* otoceni a zrcadleni snimku (o libovolny uhel, kolem stredu) */
function transformFrame(f, deg, fx, fy) {
  const cv = ensureCanvas(f), tmp = el('canvas', { width: 240, height: 240 });
  tmp.getContext('2d').drawImage(cv, 0, 0);
  const g = cv.getContext('2d');
  g.save(); g.fillStyle = bgCol(); g.fillRect(0, 0, 240, 240);
  g.translate(120, 120); g.rotate(deg * Math.PI / 180); g.scale(fx ? -1 : 1, fy ? -1 : 1);
  g.drawImage(tmp, -120, -120); g.restore();
}
function transformFrames(deg, fx, fy) {
  const all = $('pt-all')?.checked, F = all ? paint.scr.frames : [paint.scr.frames[paint.cur]];
  for (const f of F) { if (f === paint.scr.frames[paint.cur]) pushUndo(); else paint.undo.delete(f); transformFrame(f, deg, fx, fy) }
  paintRedraw(); changed();
}
/* zmena pozadi: prebarvi plochy v barve stareho pozadi na vsech snimcich */
function recolorBg(scr, from, to) {
  const a = parseInt(from.slice(1), 16), b = parseInt(to.slice(1), 16), A = [a >> 16, a >> 8 & 255, a & 255], B = [b >> 16, b >> 8 & 255, b & 255];
  for (const f of scr.frames) {
    const g = ensureCanvas(f).getContext('2d'), im = g.getImageData(0, 0, 240, 240), d = im.data;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - A[0]) + Math.abs(d[i + 1] - A[1]) + Math.abs(d[i + 2] - A[2]) < 40) { d[i] = B[0]; d[i + 1] = B[1]; d[i + 2] = B[2] }
    g.putImageData(im, 0, 0); paint.undo.delete(f);
  }
}
function dropImages(fl) { if (paint.scr) importImages(fl); else ask('Obrázky jdou vložit do animace', 'Nejdřív vyberte nebo přidejte obrazovku typu Kreslená animace.', 'OK', '') }

/* vykresli UI kresleni do stage a panelu */
function paintMount(scr, stage, props, onChange) {
  paint.scr = scr; paint.onChange = onChange; paint.cur = Math.min(paint.cur, Math.max(0, scr.frames.length - 1)); paint.playing = false;
  if (!scr.frames.length) scr.frames.push(blankFrame(100));
  scr.frames.forEach(ensureCanvas);
  pv = el('canvas', { id: 'pc', width: 240, height: 240, 'aria-label': 'Plátno snímku' }); pg = pv.getContext('2d');
  pv.onpointerdown = paintDown; pv.onpointermove = paintMove; pv.onpointerup = pv.onpointercancel = paintUp;
  const play = el('button', { id: 'pt-play', onclick: () => { paint.playing = !paint.playing; play.textContent = paint.playing ? 'Zastavit' : 'Přehrát'; if (paint.playing) playLoop(); else paintRedraw() } }, 'Přehrát');
  stage.append(el('div', { class: 'paint' },
    el('div', { class: 'pwrap' }, pv, el('div', { class: 'mask' })),
    el('div', { class: 'row' }, play, el('button', { onclick: undo, title: 'Ctrl+Z' }, 'Zpět'), el('span', { id: 'pt-count', class: 'hint', style: 'margin:0' })),
    el('div', { class: 'strip', id: 'pt-strip' })));
  const tools = el('div', { class: 'tools', id: 'pt-tools' }, TOOLS.map(([t, n]) => el('button', { 'data-t': t, onclick: () => { paint.tool = t; paintTools() } }, n)));
  const col = el('input', { type: 'color', id: 'pt-color', value: paint.color, 'aria-label': 'Barva', oninput: () => paint.color = col.value });
  const sw = el('div', { class: 'tools' }, SWATCH.map(c => el('button', { 'aria-label': 'Barva ' + c, style: `background:${c};min-width:32px;min-height:32px;padding:0;border-radius:50%`, onclick: () => { paint.color = c; col.value = c } })));
  const size = el('input', { type: 'range', min: 1, max: 60, value: paint.size, 'aria-label': 'Tloušťka', oninput: () => { paint.size = +size.value; so.value = size.value } }), so = el('output', {}, String(paint.size));
  const ms = el('input', { type: 'number', id: 'pt-ms', min: 20, max: 10000, step: 10, 'aria-label': 'Délka snímku v ms', onchange: () => { const f = scr.frames[paint.cur]; if (f) { f.ms = Math.max(20, +ms.value || 100); changed() } } });
  const act = (t, fn) => el('button', { class: 's', onclick: fn }, t);
  const cur = () => scr.frames[paint.cur];
  props.append(
    el('h3', {}, 'Kreslení'), tools,
    el('div', { class: 'field' }, el('label', {}, 'Barva'), el('div', { class: 'row' }, col, sw)),
    el('div', { class: 'field' }, el('label', {}, 'Tloušťka'), el('div', { class: 'row' }, size, so)),
    el('div', { class: 'row' },
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: paint.filled, onchange: e => paint.filled = e.target.checked }), 'Vyplněné tvary'),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: paint.onion, onchange: e => { paint.onion = e.target.checked; paintRedraw() } }), 'Prosvítat předchozí snímek')),
    el('h3', {}, 'Snímky'),
    el('div', { class: 'row' },
      act('Nový prázdný', () => { pushUndo(); scr.frames.splice(paint.cur + 1, 0, blankFrame(cur()?.ms)); paint.cur++; paintRedraw(); changed() }),
      act('Zkopírovat', () => { const f = blankFrame(cur().ms); f.canvas.getContext('2d').drawImage(ensureCanvas(cur()), 0, 0); scr.frames.splice(paint.cur + 1, 0, f); paint.cur++; paintRedraw(); changed() }),
      act('◀ Posunout', () => { if (paint.cur > 0) { const F = scr.frames;[F[paint.cur - 1], F[paint.cur]] = [F[paint.cur], F[paint.cur - 1]]; paint.cur--; paintRedraw(); changed() } }),
      act('Posunout ▶', () => { const F = scr.frames; if (paint.cur < F.length - 1) { [F[paint.cur + 1], F[paint.cur]] = [F[paint.cur], F[paint.cur + 1]]; paint.cur++; paintRedraw(); changed() } }),
      act('Vyčistit', () => { pushUndo(); const g = ensureCanvas(cur()).getContext('2d'); g.fillStyle = bgCol(); g.fillRect(0, 0, 240, 240); paintRedraw(); changed() }),
      el('button', { class: 's d', onclick: () => { if (scr.frames.length > 1) { scr.frames.splice(paint.cur, 1); paint.cur = Math.min(paint.cur, scr.frames.length - 1); paintRedraw(); changed() } } }, 'Smazat snímek')),
    el('h3', {}, 'Otočit a zrcadlit'),
    el('div', { class: 'row' },
      act('↺ 90°', () => transformFrames(-90)), act('↻ 90°', () => transformFrames(90)), act('180°', () => transformFrames(180)),
      act('Zrcadlit ↔', () => transformFrames(0, true, false)), act('Převrátit ↕', () => transformFrames(0, false, true))),
    el('div', { class: 'row' },
      (() => { const a = el('input', { type: 'number', min: -180, max: 180, value: 15, style: 'width:90px', 'aria-label': 'Úhel ve stupních' }); return el('label', { class: 'chk' }, 'O úhel', a, act('Otočit', () => transformFrames(+a.value || 0)), '°') })(),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', id: 'pt-all', checked: true }), 'všem snímkům')),
    el('div', { class: 'two' },
      el('label', {}, 'Délka snímku (ms)', ms),
      el('label', {}, 'Všem snímkům', el('button', { class: 's', onclick: () => { for (const f of scr.frames) f.ms = Math.max(20, +ms.value || 100); changed() } }, 'Nastavit stejně'))),
    el('div', { class: 'field' }, el('label', {}, 'Vložit obrázek nebo animovaný GIF jako snímky'),
      el('span', { class: 'pick' }, el('button', { tabindex: '-1' }, 'Vybrat obrázky…'), el('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': 'Vybrat obrázky', onchange: e => { importImages([...e.target.files]); e.target.value = '' } }))),
    el('p', { class: 'hint' }, 'Kreslí se jen do kruhu, rohy displej neukáže. Obrázky můžete i přetáhnout sem do okna.'));
  paintTools(); paintRedraw(); paintThumbs();
}
function playLoop() {
  if (!paint.playing || !pv?.isConnected) { paint.playing = false; return }
  const f = paint.scr.frames[paint.cur];
  paintRedraw();
  setTimeout(() => { if (!paint.playing) return; paint.cur = (paint.cur + 1) % paint.scr.frames.length; paintThumbs(); playLoop() }, f?.ms || 100);
}
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && paint.scr && pv?.isConnected && !$('v-ed').hidden && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); undo() } });
