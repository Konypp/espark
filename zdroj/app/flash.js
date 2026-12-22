/* ===================== Pripojeni, nahravani, seriovy monitor ===================== */
const logEl = $('log');
let logTarget = null;   // druhy vystup (dialog nahravani)
function log(t, c) {
  for (const L of [logEl, logTarget]) { if (!L) continue; const s = document.createElement('span'); if (c) s.className = c; s.textContent = t + '\n'; L.append(s); L.scrollTop = L.scrollHeight }
}
$('logclr').onclick = () => logEl.textContent = '';
const term = { clean() { }, writeLine: t => log(t), write: t => { logEl.append(document.createTextNode(t)); logEl.scrollTop = logEl.scrollHeight } };

let port = null, transport = null, loader = null, chipName = '', chipMac = '', busy = false, mReader = null, mOpen = false;
function setState(t, on) { $('state').textContent = t; $('dot').classList.toggle('on', !!on) }
function ui() {
  const c = !!loader;
  $('hconn').textContent = c ? 'Odpojit' : 'Připojit'; $('hconn').disabled = !hasSerial || busy;
  $('go').disabled = busy || !files.some(f => f.on && f.data); $('erase').disabled = busy; $('rst').disabled = busy || !c;
  $('mconn').disabled = !hasSerial || mOpen || busy; $('mclose').disabled = !mOpen; $('mrst').disabled = !mOpen; $('sendb').disabled = !mOpen;
  $('fbaud').disabled = c;
}
function clearInfo() { for (const k of ['chip', 'feat', 'xtal', 'mac', 'flash', 'boot']) $('i-' + k).textContent = '–' }
function lost() { log('USB zařízení bylo odpojeno.', 'e'); port = null; transport = null; loader = null; mOpen = false; mReader = null; busy = false; setState('Nepřipojeno'); clearInfo(); ui() }
async function getPort() { if (!port) { port = await navigator.serial.requestPort(); port.addEventListener('disconnect', lost) } return port }

const BOOT = { ESP32: 0x1000, 'ESP32-S2': 0x1000, 'ESP32-P4': 0x2000, 'ESP32-C5': 0x2000 };
const bootAddr = () => { const n = chipName.replace(/\s.*/, ''); return n in BOOT ? BOOT[n] : (n ? 0 : 0x1000) };

async function closeMonitor() { if (!mOpen) return; mOpen = false; try { await mReader?.cancel() } catch { } try { await port.close() } catch { } monWrite('\n--- port zavřen kvůli nahrávání ---\n'); ui() }

/* pripoji se (kdyz uz neni) a vrati true/false */
async function connect() {
  if (loader) return true;
  if (!hasSerial) { log('Web Serial není k dispozici. Použijte Chrome nebo Edge.', 'e'); return false }
  try {
    await closeMonitor();
    await getPort(); busy = true; ui(); setState('Připojuji…');
    transport = new E.Transport(port, true);
    loader = new E.ESPLoader({ transport, baudrate: +$('fbaud').value, terminal: term, debugLogging: false });
    const desc = await loader.main();
    chipName = loader.chip.CHIP_NAME || desc;
    $('i-chip').textContent = desc;
    try { $('i-feat').textContent = (await loader.chip.getChipFeatures(loader)).join(', ') } catch { }
    try { $('i-xtal').textContent = (await loader.chip.getCrystalFreq(loader)) + ' MHz' } catch { }
    try { chipMac = await loader.chip.readMac(loader); $('i-mac').textContent = chipMac } catch { }
    try { const id = await loader.readFlashId(); const sz = loader.DETECTED_FLASH_SIZES?.[(id >> 16) & 0xff]; $('i-flash').textContent = (sz || '?') + ` (ID ${hex(id)})` } catch { }
    $('i-boot').textContent = hex(bootAddr());
    for (const f of files) if (/bootloader/i.test(f.name || f.label || '')) f.addr = bootAddr();
    renderFiles();
    setState(chipName + ' připojen', true); log('Připojeno: ' + desc, 'o');
    busy = false; ui(); return true;
  } catch (e) {
    const zrus = /No port selected|NotFoundError/i.test(e.message || e.name || '');
    log(zrus ? 'Výběr portu zrušen.' : 'Připojení selhalo: ' + (e.message || e), 'e');
    if (!zrus) log('Tip: podržte BOOT, stiskněte EN/RST, pusťte BOOT a zkuste to znovu.', 's');
    try { await transport?.disconnect() } catch { }
    loader = null; transport = null; setState('Nepřipojeno'); busy = false; ui(); return false;
  }
}
async function disconnect() { try { await transport?.disconnect() } catch { } loader = null; transport = null; setState('Nepřipojeno'); clearInfo(); log('Odpojeno.'); ui() }
$('hconn').onclick = () => loader ? disconnect() : connect();

/* MD5 pro overeni zapisu */
function md5(d) {
  const K = new Uint32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;
  const n = d.length, L = ((n + 8 >> 6) + 1) * 16, w = new Uint32Array(L);
  for (let i = 0; i < n; i++) w[i >> 2] |= d[i] << (i % 4 * 8);
  w[n >> 2] |= 0x80 << (n % 4 * 8); w[L - 2] = (n * 8) >>> 0; w[L - 1] = Math.floor(n / 0x20000000) >>> 0;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let j = 0; j < L; j += 16) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g; const r = i >> 4;
      if (r === 0) { F = (B & C) | (~B & D); g = i } else if (r === 1) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16 } else if (r === 2) { F = B ^ C ^ D; g = (3 * i + 5) % 16 } else { F = C ^ (B | ~D); g = (7 * i) % 16 }
      const s = S[r * 4 + i % 4]; F = (F + A + K[i] + w[j + g]) >>> 0; A = D; D = C; C = B; B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  return [a0, b0, c0, d0].map(x => [0, 8, 16, 24].map(s => ((x >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('');
}

/* spolecny zapis; prog(pct, text) */
async function writeParts(arr, opts, prog) {
  arr = arr.slice().sort((a, b) => a.address - b.address);
  for (let i = 1; i < arr.length; i++) { const p = arr[i - 1]; if (p.address + p.data.length > arr[i].address) throw new Error(`soubory se překrývají na adrese ${hex(arr[i].address)}`) }
  const total = arr.reduce((a, s) => a + s.data.length, 0), done = arr.map(() => 0), t0 = performance.now();
  log(`Nahrávám ${arr.length} část(i), celkem ${fmtSize(total)}…`, 's');
  await loader.writeFlash({
    fileArray: arr, flashMode: opts.mode || 'keep', flashFreq: opts.freq || 'keep', flashSize: opts.size || 'keep', eraseAll: !!opts.eraseAll, compress: true,
    reportProgress: (i, w, t) => { done[i] = w / t * arr[i].data.length; const p = Math.min(100, done.reduce((a, b) => a + b, 0) / total * 100); prog(p, `Nahráno ${p.toFixed(0)} %  (část ${i + 1}/${arr.length} na ${hex(arr[i].address)})`) },
    calculateMD5Hash: d => md5(d)
  });
  const s = ((performance.now() - t0) / 1000).toFixed(1);
  log(`Hotovo za ${s} s, kontrolní součty sedí.`, 'o');
  if (opts.reset !== false) { await loader.after('hard_reset'); log('ESP restartováno, program běží.', 'o'); await disconnect() }
  return s;
}

/* ---------- rucni nahrani ---------- */
let files = [], fid = 0;
const prog = (p, t) => { $('bar').style.width = p + '%'; $('pct').textContent = t };
function guessAddr(name) {
  const n = name.toLowerCase();
  if (/merged|factory|full|combined/.test(n)) return 0;
  if (/bootloader/.test(n)) return bootAddr();
  if (/partition/.test(n)) return 0x8000;
  if (/boot_app0|ota_data/.test(n)) return 0xE000;
  if (/spiffs|littlefs/.test(n)) return 0x290000;
  return 0x10000;
}
function parseAddr(v) { v = v.trim(); const n = /^0x/i.test(v) || /[a-f]/i.test(v) ? parseInt(v.replace(/^0x/i, ''), 16) : parseInt(v, 10); return isNaN(n) || n < 0 ? null : n }
function renderFiles() {
  const box = $('files'); box.textContent = ''; $('nofiles').hidden = files.length > 0;
  for (const f of files) {
    const cb = el('input', { type: 'checkbox', checked: f.on, 'aria-label': 'Použít soubor', onchange: () => { f.on = cb.checked; ui() } });
    const nm = el('div', { class: 'nm' });
    if (f.data) nm.append(f.name, el('small', {}, f.hex ? `Intel HEX, ${f.hex.length} úsek(y), adresy ze souboru` : fmtSize(f.data.length)));
    else { const i = el('input', { type: 'file', accept: '.bin', 'aria-label': f.label || 'Vybrat soubor', onchange: async () => { if (i.files[0]) { await loadInto(f, i.files[0]); renderFiles() } } }); nm.append(el('span', { class: 'pick' }, el('button', { type: 'button', tabindex: '-1' }, f.label || 'Vybrat soubor…'), i)) }
    const ad = el('input', { type: 'text', value: f.hex ? 'z HEX' : hex(f.addr), disabled: !!f.hex, 'aria-label': 'Adresa' });
    ad.onchange = () => { const v = parseAddr(ad.value); if (v == null) ad.style.borderColor = 'var(--err)'; else { ad.style.borderColor = ''; f.addr = v; ad.value = hex(v) } };
    box.append(el('div', { class: 'file' }, cb, nm, ad, el('button', { type: 'button', 'aria-label': 'Odebrat', onclick: () => { files = files.filter(x => x !== f); renderFiles() } }, '×')));
  }
  ui();
}
async function loadInto(f, file) {
  f.name = file.name;
  if (/\.i?hex$/i.test(file.name)) { f.hex = E.parseIntelHex(await file.text()); f.data = new Uint8Array(f.hex.reduce((a, s) => a + s.data.length, 0)) }
  else { f.data = new Uint8Array(await file.arrayBuffer()); f.hex = null }
  f.on = true;
}
async function addFiles(list) {
  for (const file of list) {
    const f = { id: ++fid, on: true, addr: guessAddr(file.name) };
    try { await loadInto(f, file); files.push(f); log(`Přidán ${file.name} (${fmtSize(f.data.length)})`) } catch (e) { log(`Soubor ${file.name} nejde načíst: ${e.message}`, 'e') }
  }
  files.sort((a, b) => (a.addr || 0) - (b.addr || 0)); renderFiles();
}
$('pick').onchange = e => { addFiles([...e.target.files]); e.target.value = '' };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault(); const fl = [...e.dataTransfer.files]; if (!fl.length) return;
  if (fl.every(f => /^image\//.test(f.type)) && !$('v-ed').hidden) { dropImages(fl); return }
  show('flash'); addFiles(fl.filter(f => /\.(bin|i?hex)$/i.test(f.name)));
});
$('pre1').onclick = () => { files = [{ id: ++fid, on: true, addr: 0, label: 'Vybrat sloučený .bin…' }]; renderFiles() };
$('pre4').onclick = () => {
  files = [{ id: ++fid, on: true, addr: bootAddr(), label: 'bootloader.bin…' }, { id: ++fid, on: true, addr: 0x8000, label: 'partitions.bin…' },
  { id: ++fid, on: true, addr: 0xE000, label: 'boot_app0.bin…' }, { id: ++fid, on: true, addr: 0x10000, label: 'firmware / aplikace .bin…' }]; renderFiles()
};
const manualParts = () => { const arr = []; for (const f of files.filter(f => f.on && f.data)) { if (f.hex) arr.push(...f.hex); else arr.push({ data: f.data, address: f.addr }) } return arr };
$('go').onclick = async () => {
  const arr = manualParts(); if (!arr.length) { log('Žádný vybraný soubor s daty.', 'e'); return }
  if (!await connect()) return;
  busy = true; ui();
  try { const s = await writeParts(arr, { mode: $('fmode').value, freq: $('ffreq').value, size: $('fsize').value, eraseAll: $('erall').checked, reset: $('resetaf').checked }, prog); prog(100, `Hotovo za ${s} s, kontrolní součty sedí`) }
  catch (e) { prog(0, 'Nahrávání selhalo'); log('Chyba při nahrávání: ' + (e.message || e), 'e') }
  busy = false; ui();
};
$('erase').onclick = async () => {
  if (!await ask('Smazat celou flash?', 'Smaže se program i všechna data v desce. Nejde to vrátit.', 'Smazat', 'Zrušit')) return;
  if (!await connect()) return;
  busy = true; ui(); prog(30, 'Mažu celou flash, může to trvat i minutu…');
  try { const t0 = performance.now(); await loader.eraseFlash(); prog(100, 'Flash smazána'); log(`Flash smazána za ${((performance.now() - t0) / 1000).toFixed(1)} s.`, 'o') } catch (e) { prog(0, 'Mazání selhalo'); log('Chyba při mazání: ' + (e.message || e), 'e') }
  busy = false; ui();
};
$('rst').onclick = async () => { busy = true; ui(); try { await loader.after('hard_reset'); log('ESP restartováno.', 'o') } catch (e) { log('Restart selhal: ' + (e.message || e), 'e') } busy = false; await disconnect() };

/* ---------- seriovy monitor ---------- */
const mon = $('mon'); let pending = '', lineStart = true, flushT = 0; const dec = new TextDecoder();
function monWrite(t) { pending += t; if (!flushT) flushT = requestAnimationFrame(flush) }
function flush() {
  flushT = 0; let t = pending; pending = '';
  if ($('mts').checked) { let o = ''; for (const ch of t) { if (lineStart && ch !== '\n') o += '[' + new Date().toLocaleTimeString('cs-CZ', { hour12: false }) + '] '; o += ch; lineStart = ch === '\n' } t = o }
  mon.append(document.createTextNode(t.replace(/\r(?!\n)/g, '').replace(/\x1b\[[0-9;]*m/g, '')));
  if (mon.textContent.length > 400000) mon.textContent = mon.textContent.slice(-300000);
  if ($('mauto').checked) mon.scrollTop = mon.scrollHeight;
}
$('mconn').onclick = async () => {
  try {
    if (loader) await disconnect();
    await getPort(); await port.open({ baudRate: +$('mbaud').value, bufferSize: 65536 });
    mOpen = true; setState('Monitor ' + $('mbaud').value + ' Bd', true); ui();
    monWrite(`--- port otevřen, ${$('mbaud').value} Bd ---\n`);
    while (mOpen && port?.readable) {
      mReader = port.readable.getReader();
      try { for (; ;) { const { value, done } = await mReader.read(); if (done) break; monWrite(dec.decode(value, { stream: true })) } }
      catch (e) { if (mOpen) monWrite(`\n--- chyba čtení: ${e.message} ---\n`) }
      finally { try { mReader.releaseLock() } catch { } }
    }
  } catch (e) { monWrite(`--- port nejde otevřít: ${e.message || e} ---\n`); mOpen = false; setState('Nepřipojeno') }
  ui();
};
$('mclose').onclick = async () => { mOpen = false; try { await mReader?.cancel() } catch { } try { await port.close() } catch { } monWrite('\n--- port zavřen ---\n'); setState('Nepřipojeno'); ui() };
$('mrst').onclick = async () => { try { await port.setSignals({ dataTerminalReady: false, requestToSend: true }); await new Promise(r => setTimeout(r, 120)); await port.setSignals({ requestToSend: false }); monWrite('\n--- restart ---\n') } catch (e) { monWrite('--- restart selhal: ' + e.message + ' ---\n') } };
$('mclr').onclick = () => { mon.textContent = ''; lineStart = true };
$('sendf').onsubmit = async e => {
  e.preventDefault(); if (!mOpen) return;
  const eol = $('eol').value.replace('\\r', '\r').replace('\\n', '\n'), w = port.writable.getWriter();
  try { await w.write(new TextEncoder().encode($('msg').value + eol)); monWrite('> ' + $('msg').value + '\n'); $('msg').value = '' } catch (er) { monWrite('--- odeslání selhalo: ' + er.message + ' ---\n') }
  finally { w.releaseLock() }
};

/* ===================== Vestaveny firmware a obsah pro nej ===================== */
const FW = window.OKA_FW;   // {version, parts:[{address, b64}]}
const DATA_ADDR = 0x210000, DATA_MAX = 0x1E0000;
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let fwParts = null;
const firmwareParts = () => fwParts || (fwParts = FW.parts.map(p => ({ address: p.address, data: b64(p.b64) })));

/* RLE snimku: [pocet u16][barva565 u16], little endian */
function encodeFrame(cv) {
  const d = cv.getContext('2d').getImageData(0, 0, 240, 240).data, out = [];
  let cur = -1, n = 0;
  const push = () => { if (n) out.push(n & 255, n >> 8, cur & 255, cur >> 8) };
  for (let i = 0; i < d.length; i += 4) {
    const c = ((d[i] & 0xf8) << 8) | ((d[i + 1] & 0xfc) << 3) | (d[i + 2] >> 3);
    if (c === cur && n < 65535) n++; else { push(); cur = c; n = 1 }
  }
  push(); return new Uint8Array(out);
}
async function frameCanvas(f) {
  if (f.canvas) return f.canvas;
  const im = new Image(); im.src = f.src; await im.decode();
  const cv = el('canvas', { width: 240, height: 240 }); cv.getContext('2d').drawImage(im, 0, 0, 240, 240); return cv;
}
/* sestavi obraz dat: "OKA1" + delka JSON + delka dat + JSON + snimky */
async function buildImage(project) {
  const bins = [], screens = []; let off = 0;
  for (const s0 of project.screens) {
    const s = full(s0), o = clone(Object.assign({}, s, { frames: undefined }));
    delete o.id;
    if (s.type === 'text') o.lines = (s.lines || []).map(r => ({ t: bezDiakritiky(r.t), s: r.s, c: r.c }));
    if (s.type === 'weather' || s.type === 'btc' || s.type === 'cal') o.label = bezDiakritiky(s.label);
    if (s.type === 'anim') {
      o.frames = [];
      for (const f of s.frames || []) { const b = encodeFrame(await frameCanvas(f)); o.frames.push({ o: off, n: b.length, ms: f.ms || 100 }); bins.push(b); off += b.length }
    }
    screens.push(o);
  }
  const json = new TextEncoder().encode(JSON.stringify({ settings: Object.assign(deviceSettings(), project.auto != null ? { auto: project.auto } : {}), screens }));
  const size = 12 + json.length + off, img = new Uint8Array(size), dv = new DataView(img.buffer);
  img.set([79, 75, 65, 49]); dv.setUint32(4, json.length, true); dv.setUint32(8, off, true); img.set(json, 12);
  let p = 12 + json.length; for (const b of bins) { img.set(b, p); p += b.length }
  return img;
}
async function projectSize(project) { try { return (await buildImage(project)).length } catch { return 0 } }

/* dialog nahrani vytvoru */
async function flashProject(project) {
  const fm = $('fm'), mac = () => chipMac;
  $('fm-t').textContent = 'Nahrát „' + project.name + '“';
  $('fm-what').textContent = 'Připojte ESP32-C3 kabelem USB, nebo obsah pošlete přes Bluetooth. ' + (SET.ssid ? '' : 'Tip: WiFi pro čas a teplotu nastavíte v záložce Nastavení desky.');
  $('fm-log').textContent = ''; logTarget = $('fm-log');
  const known = ls.get('fwOn', {});
  $('fm-only').checked = !!(chipMac && known[chipMac] === FW.version);
  $('fm-bar').style.width = '0'; $('fm-pct').textContent = 'Připraveno';
  $('fm-go').disabled = !hasSerial; $('fm-close').disabled = false; fm.hidden = false; $('fm-go').focus();
  $('fm-ble').hidden = $('fm-blehint').hidden = false; $('fm-ble').disabled = !hasBle;
  $('fm-ble').onclick = () => sendBle(project, p);
  const p = (x, t) => { $('fm-bar').style.width = x + '%'; $('fm-pct').textContent = t };
  $('fm-close').onclick = () => { fm.hidden = true; logTarget = null };
  $('fm-go').onclick = async () => {
    $('fm-go').disabled = $('fm-close').disabled = true;
    try {
      p(2, 'Připravuji obsah…');
      const img = await buildImage(project);
      if (img.length > DATA_MAX) throw new Error(`obsah má ${fmtSize(img.length)}, do desky se vejde ${fmtSize(DATA_MAX)}. Zkraťte animace.`);
      log(`Obsah: ${fmtSize(img.length)} z ${fmtSize(DATA_MAX)}.`);
      p(4, 'Připojuji desku…');
      if (!await connect()) throw new Error('deska se nepřipojila');
      if (!/ESP32-C3/i.test(chipName)) throw new Error(`připojený čip je ${chipName}. Hotové programy jsou pro ESP32-C3. Pro jiné desky použijte vlastní .bin programy.`);
      const only = $('fm-only').checked && known[chipMac] === FW.version;
      if ($('fm-only').checked && !only) log('Firmware v desce neznám, nahrávám ho celý.', 's');
      const parts = only ? [] : firmwareParts().slice();
      parts.push({ address: DATA_ADDR, data: img });
      busy = true; ui();
      const macNow = chipMac;
      const s = await writeParts(parts, {}, p);
      known[macNow] = FW.version; ls.set('fwOn', known);
      p(100, `Hotovo za ${s} s. Deska se restartovala a ukazuje „${project.name}“.`);
    } catch (e) { p(0, 'Nahrávání se nepovedlo'); log('Chyba: ' + (e.message || e), 'e') }
    busy = false; ui(); $('fm-go').disabled = false; $('fm-close').disabled = false; $('fm-go').textContent = 'Nahrát znovu';
  };
  $('fm-go').textContent = 'Nahrát přes USB';
}

/* nahrani ulozeneho .bin programu */
async function flashBin(item) {
  $('fm-t').textContent = 'Nahrát „' + item.name + '“';
  $('fm-what').textContent = `${item.parts.length} soubor(y), ${fmtSize(item.parts.reduce((a, x) => a + x.data.length, 0))}.` + (item.chip ? ' Pro ' + item.chip + '.' : '');
  $('fm-onlyl').hidden = true; $('fm-ble').hidden = $('fm-blehint').hidden = true; $('fm-log').textContent = ''; logTarget = $('fm-log');
  $('fm-bar').style.width = '0'; $('fm-pct').textContent = 'Připraveno'; $('fm-go').textContent = 'Nahrát přes USB';
  $('fm-go').disabled = !hasSerial; $('fm-close').disabled = false; $('fm').hidden = false;
  const p = (x, t) => { $('fm-bar').style.width = x + '%'; $('fm-pct').textContent = t };
  $('fm-close').onclick = () => { $('fm').hidden = true; $('fm-onlyl').hidden = false; logTarget = null };
  $('fm-go').onclick = async () => {
    $('fm-go').disabled = $('fm-close').disabled = true;
    try {
      if (!await connect()) throw new Error('deska se nepřipojila');
      if (item.chip && !chipName.toUpperCase().startsWith(item.chip.toUpperCase())) log(`Pozor: program je pro ${item.chip}, připojen je ${chipName}.`, 'e');
      const parts = item.parts.map(x => ({ address: x.boot ? bootAddr() : x.address, data: x.data }));
      busy = true; ui();
      const s = await writeParts(parts, {}, p); p(100, `Hotovo za ${s} s.`);
    } catch (e) { p(0, 'Nahrávání se nepovedlo'); log('Chyba: ' + (e.message || e), 'e') }
    busy = false; ui(); $('fm-go').disabled = false; $('fm-close').disabled = false;
  };
}

/* ===================== Bluetooth (Web Bluetooth) ===================== */
const hasBle = !!navigator.bluetooth;
const BLE = { svc: '7b1e0001-5e5a-4d8b-9c3a-2f6d0e5a7a01', cmd: '7b1e0002-5e5a-4d8b-9c3a-2f6d0e5a7a01', data: '7b1e0003-5e5a-4d8b-9c3a-2f6d0e5a7a01', info: '7b1e0004-5e5a-4d8b-9c3a-2f6d0e5a7a01' };
const BLE_ERR = { 0xE1: 'špatný kód z displeje', 0xE2: 'obsah se do desky nevejde', 0xE3: 'deska nemohla smazat paměť', 0xE4: 'data mimo rozsah', 0xE5: 'zápis do paměti selhal', 0xE6: 'kontrolní součet nesedí, data se poškodila' };
let bleDev = null;
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })();
function crc32(d) { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC_T[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 }
function le(...parts) { const out = []; for (const [v, n] of parts) for (let i = 0; i < n; i++) out.push((v >>> (8 * i)) & 255); return new Uint8Array(out) }

async function sendBle(project, p) {
  const btns = [$('fm-go'), $('fm-ble'), $('fm-close')];
  btns.forEach(b => b.disabled = true);
  let server = null;
  try {
    p(2, 'Připravuji obsah…');
    const img = await buildImage(project);
    log(`Obsah: ${fmtSize(img.length)}.`);
    p(4, 'Vyberte desku ESPark v okně prohlížeče…');
    bleDev = await navigator.bluetooth.requestDevice({ filters: [{ services: [BLE.svc] }, { namePrefix: 'ESPark' }], optionalServices: [BLE.svc] });
    log('Připojuji ' + (bleDev.name || 'desku') + '…', 's');
    server = await bleDev.gatt.connect();
    const svc = await server.getPrimaryService(BLE.svc);
    const [cmd, data, info] = await Promise.all([svc.getCharacteristic(BLE.cmd), svc.getCharacteristic(BLE.data), svc.getCharacteristic(BLE.info)]);
    const inf = JSON.parse(new TextDecoder().decode(await info.readValue()));
    log(`Deska ${inf.name}, firmware ${inf.fw}, místo ${fmtSize(inf.max)}.`);
    if (img.length > inf.max) throw new Error(`obsah má ${fmtSize(img.length)}, do desky se vejde ${fmtSize(inf.max)}`);
    let waiter = null;
    cmd.addEventListener('characteristicvaluechanged', e => { const v = new Uint8Array(e.target.value.buffer); if (waiter) { const w = waiter; waiter = null; w(v) } });
    await cmd.startNotifications();
    const wait = ms => new Promise((res, rej) => { const t = setTimeout(() => { waiter = null; rej(new Error('deska neodpověděla')) }, ms); waiter = v => { clearTimeout(t); res(v) } });
    p(6, 'Opište kód z displeje');
    let ok = false;
    for (let pokus = 0; pokus < 3 && !ok; pokus++) {
      const inp = el('input', { type: 'text', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', 'aria-label': 'Kód z displeje' });
      if (!await ask(pokus ? 'Kód nesedí, zkuste znovu' : 'Kód z displeje', el('div', { style: 'display:grid;gap:10px' }, el('p', { style: 'margin:0' }, 'Na displeji desky je teď čtyřmístný kód. Opište ho sem.'), inp), 'Pokračovat')) throw new Error('zrušeno');
      const kod = parseInt(inp.value, 10) || 0;
      const odp = wait(60000);
      await cmd.writeValueWithResponse(new Uint8Array([1, ...le([kod, 2], [img.length, 4])]));
      const v = await odp;
      if (v[0] === 0x10) ok = true;
      else if (v[0] !== 0xE1) throw new Error(BLE_ERR[v[0]] || 'chyba ' + v[0]);
    }
    if (!ok) throw new Error('kód se nepodařilo ověřit');
    const CH = 496, offs = [];
    for (let o = CH; o < img.length; o += CH) offs.push(o);
    offs.push(0);   // zacatek s hlavickou posilame posledni
    const t0 = performance.now(); let sent = 0;
    for (const o of offs) {
      const kus = img.subarray(o, Math.min(img.length, o + CH)), buf = new Uint8Array(4 + kus.length);
      buf.set(le([o, 4])); buf.set(kus, 4);
      await data.writeValueWithResponse(buf);
      sent += kus.length;
      const pct = 8 + sent / img.length * 88, s = (performance.now() - t0) / 1000;
      p(pct, `Posláno ${fmtSize(sent)} z ${fmtSize(img.length)}` + (s > 2 ? `, zbývá asi ${Math.ceil(s / sent * (img.length - sent))} s` : ''));
    }
    p(97, 'Deska kontroluje data…');
    const odp = wait(30000);
    await cmd.writeValueWithResponse(new Uint8Array([2, ...le([crc32(img), 4])]));
    const v = await odp;
    if (v[0] !== 0x11) throw new Error(BLE_ERR[v[0]] || 'chyba ' + v[0]);
    const s = ((performance.now() - t0) / 1000).toFixed(1);
    log(`Hotovo za ${s} s, deska se restartuje.`, 'o');
    p(100, `Hotovo za ${s} s. Deska se restartovala a ukazuje „${project.name}“.`);
  } catch (e) {
    const msg = e.name === 'NotFoundError' ? 'výběr desky zrušen' : e.message || String(e);
    p(0, 'Odeslání přes Bluetooth se nepovedlo'); log('Chyba: ' + msg, 'e');
    if (/GATT|Bluetooth|service/i.test(msg)) log('Tip: deska musí mít ESPark firmware verze 1.1 nebo novější. Nahrajte ho jednou kabelem.', 's');
    try { await server?.device.gatt.connected && bleDev.gatt.disconnect() } catch { }
  }
  btns.forEach(b => b.disabled = false); $('fm-go').disabled = !hasSerial; $('fm-ble').disabled = !hasBle;
  try { if (bleDev?.gatt.connected) bleDev.gatt.disconnect() } catch { }
}
