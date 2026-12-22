/* ===================== Knihovna ===================== */
function previewCanvas(project, cycle = 2600) {
  const c = el('canvas', { class: 'round', width: 340, height: 340, 'aria-label': 'Náhled programu' });
  players.add(new Player(c, project, { settings: getSet, cycle, awake: true }));
  return c;
}
function card(title, desc, tags, pv, buttons) {
  const c = el('div', { class: 'card' }, el('div', { class: 'pv' }, pv), el('div', { class: 'bd' }, el('h3', {}, title), desc ? el('p', {}, desc) : null,
    tags?.length ? el('div', { class: 'tags' }, tags.map(t => el('span', { class: 'tag' }, t))) : null, el('div', { class: 'row' }, buttons)));
  c.dataset.k = (title + ' ' + (desc || '') + ' ' + (tags || []).join(' ')).toLowerCase(); c.dataset.t = (tags || []).join('|');
  return c;
}
/* hledani a filtr stitku v knihovne */
let libTag = '';
function filterLibrary() {
  const q = $('lib-q').value.trim().toLowerCase(); let n = 0;
  for (const c of $('lib-pre').children) { const ok = (!q || c.dataset.k.includes(q)) && (!libTag || c.dataset.t.split('|').includes(libTag)); c.hidden = !ok; n += ok }
  $('lib-cnt').textContent = n === PRESETS.length ? n : `${n} z ${PRESETS.length}`;
  for (const b of $('lib-tags').children) b.setAttribute('aria-pressed', b.dataset.t === libTag);
}
function buildTagFilter() {
  const count = {}; for (const p of PRESETS) for (const t of p.tags || []) count[t] = (count[t] || 0) + 1;
  const tags = Object.keys(count).filter(t => t !== 'WiFi').sort((a, b) => count[b] - count[a]);
  $('lib-tags').replaceChildren(...['', ...tags].map(t => el('button', { 'data-t': t, 'aria-pressed': 'false', onclick: () => { libTag = t; filterLibrary() } }, t || 'Vše')));
  $('lib-q').oninput = filterLibrary;
}
async function renderLibrary() {
  for (const p of [...players]) if (!p.cv.isConnected || p.cv.closest('#v-lib')) players.delete(p);
  const pre = $('lib-pre'); pre.textContent = '';
  for (const p of PRESETS) {
    const pr = presetProject(p);
    pre.append(card(p.name, p.desc, p.tags, previewCanvas(pr), [
      el('button', { class: 'p', onclick: () => flashProject(pr) }, 'Nahrát'),
      el('button', { onclick: () => openInEditor(pr) }, 'Upravit'),
      el('button', { onclick: () => exportDialog(pr) }, 'Export')]));
  }
  if (!$('lib-tags').children.length) buildTagFilter();
  filterLibrary();
  const my = $('lib-my'); my.textContent = '';
  const projects = (await db.all('projects')).sort((a, b) => (b.saved || 0) - (a.saved || 0));
  if (!projects.length) my.append(el('p', { class: 'hint' }, 'Zatím nic. Otevřete program v editoru přes Upravit, nebo začněte s prázdným.'));
  for (const p of projects) my.append(card(p.name, `${p.screens.length} obrazovk${p.screens.length === 1 ? 'a' : p.screens.length < 5 ? 'y' : 'y'} · uloženo ${new Date(p.saved).toLocaleString('cs-CZ', { dateStyle: 'short', timeStyle: 'short' })}`, [...new Set(p.screens.map(s => TYPES[s.type]))], previewCanvas(p), [
    el('button', { class: 'p', onclick: () => flashProject(p) }, 'Nahrát'),
    el('button', { onclick: () => openInEditor(p) }, 'Upravit'),
    el('button', { onclick: () => exportDialog(p) }, 'Export'),
    el('button', { class: 'd', 'aria-label': 'Smazat ' + p.name, onclick: async () => { if (await ask('Smazat výtvor?', `„${p.name}“ zmizí z knihovny.`, 'Smazat')) { await db.del('projects', p.id); renderLibrary() } } }, '×')]));
  const bins = $('lib-bin'); bins.textContent = '';
  const list = await db.all('bins');
  if (!list.length) bins.append(el('p', { class: 'hint' }, 'Zatím žádný. Tlačítkem Přidat program si uložte svůj .bin.'));
  for (const b of list) {
    const pv = b.image ? el('img', { class: 'pv2', src: b.image, alt: '' }) : el('div', { class: 'round', style: 'width:170px;height:170px;display:grid;place-items:center;color:#8fa6ff;font:600 22px Space Grotesk,sans-serif' }, b.chip || '.bin');
    bins.append(card(b.name, b.desc || `${b.parts.length} soubor(y), ${fmtSize(b.parts.reduce((a, x) => a + x.data.length, 0))}`, [b.chip || 'libovolný čip'], pv, [
      el('button', { class: 'p', onclick: () => flashBin(b) }, 'Nahrát'),
      el('button', { class: 'd', 'aria-label': 'Smazat ' + b.name, onclick: async () => { if (await ask('Smazat program?', `„${b.name}“ zmizí z knihovny.`, 'Smazat')) { await db.del('bins', b.id); renderLibrary() } } }, '×')]));
  }
}
/* ===================== Export a import vytvoru ===================== */
const safeName = s => (bezDiakritiky(s).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'vytvor').slice(0, 40);
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function projectFile(p) {
  const s = await serialize(p);
  return JSON.stringify({ espark: 1, name: s.name, auto: s.auto, screens: s.screens.map(x => { const o = Object.assign({}, x); delete o.id; return o }) });
}
/* jeden .bin od adresy 0x0: bootloader, oddily, firmware a obsah */
async function mergedBin(p) {
  const img = await buildImage(p), parts = firmwareParts().concat([{ address: DATA_ADDR, data: img }]);
  const end = Math.max(...parts.map(x => x.address + x.data.length)), out = new Uint8Array(end).fill(0xff);
  for (const x of parts) out.set(x.data, x.address);
  return out;
}
async function exportDialog(p) {
  const st = el('p', { class: 'hint', style: 'margin:0' });
  const go = async (fn, msg) => { st.textContent = 'Připravuji…'; try { await fn(); st.textContent = msg } catch (e) { st.textContent = 'Nepovedlo se: ' + (e.message || e) } };
  const body = el('div', { style: 'display:grid;gap:12px' },
    el('div', { class: 'panel z', style: 'display:grid;gap:8px;padding:14px' }, el('h3', {}, 'Soubor výtvoru (.espark)'),
      el('p', { style: 'margin:0;font-size:14px' }, 'Pro sdílení nebo přenos do jiného počítače či mobilu. Otevřete ho v ESParku tlačítkem Načíst ze souboru a dál ho upravujete.'),
      el('button', { onclick: () => go(async () => download(safeName(p.name) + '.espark', await projectFile(p), 'application/json'), 'Soubor je stažený.') }, 'Stáhnout .espark')),
    el('div', { class: 'panel z', style: 'display:grid;gap:8px;padding:14px' }, el('h3', {}, 'Hotový .bin pro desku'),
      el('p', { style: 'margin:0;font-size:14px' }, 'Firmware i obsah v jednom souboru pro ESP32-C3. Nahraje se na adresu 0x0 jakýmkoli nástrojem (esptool, ESP Web Tools) i bez ESParku. Upravovat už nejde.'),
      el('button', { onclick: () => go(async () => download(safeName(p.name) + '-esp32c3.bin', await mergedBin(p), 'application/octet-stream'), 'Soubor je stažený. Nahrajte ho na adresu 0x0.') }, 'Stáhnout .bin')),
    el('button', { class: 's', onclick: () => go(async () => { const t = await projectFile(p); await navigator.clipboard.writeText(t) }, 'Zkopírováno do schránky.') }, 'Kopírovat jako text'),
    st);
  await ask('Export „' + p.name + '“', body, 'Zavřít', '');
}
async function importFiles(list, toEditor) {
  let n = 0, last = null;
  for (const f of list) {
    try {
      const p = JSON.parse(await f.text());
      if (!Array.isArray(p.screens)) throw 0;
      const proj = { id: 'u-' + uid(), name: String(p.name || f.name.replace(/\.\w+$/, '')).slice(0, 40), auto: p.auto, saved: Date.now(),
        screens: p.screens.filter(s => DEF[s.type]).map(s => Object.assign({ id: uid() }, clone(DEF[s.type]), s, s.type === 'anim' ? { frames: (s.frames || []).filter(x => typeof x.src === 'string' && x.src.startsWith('data:image/')).map(x => ({ src: x.src, ms: Math.max(20, +x.ms || 100) })) } : {})) };
      if (!proj.screens.length) throw 0;
      last = proj; n++;
      if (!toEditor) await db.put('projects', proj);
    } catch { await ask('Soubor nejde načíst', `„${f.name}“ není výtvor z ESParku.`, 'OK', '') }
  }
  if (toEditor && last) openInEditor(last);
  else if (n) { await renderLibrary(); show('lib') }
}
$('lib-import').onchange = e => { importFiles([...e.target.files], false); e.target.value = '' };

/* dialog pro pridani vlastniho .bin */
async function addBinDialog(prefill) {
  const name = el('input', { type: 'text', value: prefill?.name || '', placeholder: 'Např. Meteostanice' });
  const desc = el('input', { type: 'text', placeholder: 'Krátký popis (nepovinné)' });
  const chip = el('select', {}, ['', 'ESP32', 'ESP32-C3', 'ESP32-S3', 'ESP32-S2', 'ESP32-C6', 'ESP8266'].map(c => el('option', { value: c }, c || 'nevím / libovolný')));
  const fin = el('input', { type: 'file', multiple: true, accept: '.bin', 'aria-label': 'Soubory .bin' });
  const img = el('input', { type: 'file', accept: 'image/*', 'aria-label': 'Obrázek náhledu' });
  const list = el('div', { class: 'files' });
  let parts = prefill?.parts || [];
  const draw = () => { list.textContent = ''; for (const p of parts) { const a = el('input', { type: 'text', value: p.boot ? 'bootloader' : hex(p.address), disabled: !!p.boot, 'aria-label': 'Adresa' }); a.onchange = () => { const v = parseAddr(a.value); if (v != null) p.address = v }; list.append(el('div', { class: 'file' }, el('span'), el('div', { class: 'nm' }, p.name, el('small', {}, fmtSize(p.data.length))), a, el('button', { type: 'button', onclick: () => { parts = parts.filter(x => x !== p); draw() } }, '×'))) } };
  fin.onchange = async () => { for (const f of fin.files) { const a = guessAddr(f.name); parts.push({ name: f.name, address: a, boot: /bootloader/i.test(f.name), data: new Uint8Array(await f.arrayBuffer()) }) } if (!name.value) name.value = fin.files[0]?.name.replace(/\.(ino\.)?(merged\.)?bin$/i, '') || ''; draw() };
  draw();
  const body = el('div', { style: 'display:grid;gap:10px' }, el('label', {}, 'Název', name), el('label', {}, 'Popis', desc), el('label', {}, 'Pro čip', chip),
    el('label', {}, 'Soubory .bin (nejjednodušší je jeden …merged.bin na adresu 0x0)', fin), list, el('label', {}, 'Obrázek náhledu (nepovinné)', img));
  if (!await ask('Přidat vlastní program', body, 'Uložit')) return;
  if (!parts.length) { ask('Chybí soubory', 'Program jsem neuložil, nevybrali jste žádný .bin.', 'OK', ''); return }
  let image = null;
  if (img.files[0]) { const bm = await createImageBitmap(img.files[0]), c = el('canvas', { width: 240, height: 240 }), g = c.getContext('2d'), k = Math.max(240 / bm.width, 240 / bm.height); g.drawImage(bm, (240 - bm.width * k) / 2, (240 - bm.height * k) / 2, bm.width * k, bm.height * k); image = c.toDataURL('image/jpeg', .85) }
  await db.put('bins', { id: 'b-' + uid(), name: name.value || 'Program', desc: desc.value, chip: chip.value, image, parts: parts.map(p => ({ name: p.name, address: p.address, boot: p.boot, data: p.data })) });
  renderLibrary(); show('lib');
}
$('lib-addbin').onclick = () => addBinDialog();
$('lib-new').onclick = () => openInEditor(emptyProject());
$('tolib').onclick = () => { const f = files.filter(f => f.on && f.data && !f.hex); addBinDialog({ name: f[0]?.name.replace(/\.bin$/i, ''), parts: f.map(x => ({ name: x.name, address: x.addr, boot: /bootloader/i.test(x.name), data: x.data })) }) };

/* ===================== Start ===================== */
if (!hasSerial) { $('nows').hidden = false; if (navigator.bluetooth) $('nows-t').textContent = 'Programy ale můžete do desky posílat přes Bluetooth, pokud v ní už ESPark firmware je (poprvé se nahrává kabelem z počítače).' }
initSettings();
renderFiles();
renderLibrary();
proj = emptyProject(); edRender();
show(location.hash.slice(1) || 'lib');
log(hasSerial ? 'Připojte ESP32 kabelem USB.' : 'Web Serial není k dispozici. Použijte Chrome nebo Edge.', hasSerial ? 's' : 'e');
window.__esp = { buildImage, presetProject, PRESETS, encodeFrame, frameCanvas };
