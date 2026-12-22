/* ===================== Knihovna ===================== */
function previewCanvas(project, cycle = 2600) {
  const c = el('canvas', { class: 'round', width: 340, height: 340, 'aria-label': 'Náhled programu' });
  players.add(new Player(c, project, { settings: getSet, cycle, awake: true }));
  return c;
}
function card(title, desc, tags, pv, buttons) {
  return el('div', { class: 'card' }, el('div', { class: 'pv' }, pv), el('h3', {}, title), desc ? el('p', {}, desc) : null,
    tags?.length ? el('div', { class: 'tags' }, tags.map(t => el('span', { class: 'tag' }, t))) : null, el('div', { class: 'row' }, buttons));
}
async function renderLibrary() {
  for (const p of [...players]) if (!p.cv.isConnected || p.cv.closest('#v-lib')) players.delete(p);
  const pre = $('lib-pre'); pre.textContent = '';
  for (const p of PRESETS) {
    const pr = presetProject(p);
    pre.append(card(p.name, p.desc, p.tags, previewCanvas(pr), [
      el('button', { class: 'p', onclick: () => flashProject(pr) }, 'Nahrát'),
      el('button', { onclick: () => openInEditor(pr) }, 'Upravit')]));
  }
  const my = $('lib-my'); my.textContent = '';
  const projects = (await db.all('projects')).sort((a, b) => (b.saved || 0) - (a.saved || 0));
  if (!projects.length) my.append(el('p', { class: 'hint' }, 'Zatím nic. Otevřete program v editoru přes Upravit, nebo začněte s prázdným.'));
  for (const p of projects) my.append(card(p.name, `${p.screens.length} obrazovk${p.screens.length === 1 ? 'a' : p.screens.length < 5 ? 'y' : 'y'} · uloženo ${new Date(p.saved).toLocaleString('cs-CZ', { dateStyle: 'short', timeStyle: 'short' })}`, [...new Set(p.screens.map(s => TYPES[s.type]))], previewCanvas(p), [
    el('button', { class: 'p', onclick: () => flashProject(p) }, 'Nahrát'),
    el('button', { onclick: () => openInEditor(p) }, 'Upravit'),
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
