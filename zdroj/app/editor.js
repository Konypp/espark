/* ===================== Editor obrazovek ===================== */
const TYPES = { eyes: 'Oči', clock: 'Digitální hodiny', analog: 'Ručičkové hodiny', weather: 'Teplota venku', text: 'Text', anim: 'Kreslená animace', btc: 'Cena bitcoinu', cal: 'Kalendář' };
const F = {
  color: (k, n) => ({ k, n, kind: 'color' }), range: (k, n, a, b, s = 1) => ({ k, n, kind: 'range', a, b, s }),
  check: (k, n) => ({ k, n, kind: 'check' }), select: (k, n, o) => ({ k, n, kind: 'select', o }), text: (k, n) => ({ k, n, kind: 'text' }),
};
const SCHEMA = {
  eyes: [
    { colors: [F.color('color', 'Oči'), F.color('angry', 'Naštvané'), F.color('pupilColor', 'Zornice'), F.color('bg', 'Pozadí')] },
    F.range('w', 'Šířka oka', 20, 100), F.range('h', 'Výška oka', 20, 110), F.range('gap', 'Vzdálenost očí od středu', 20, 70), F.range('y', 'Výška na displeji', 70, 170),
    F.range('round', 'Kulatost', 0, 1, .05),
    F.select('pupil', 'Zornice', [['round', 'kulatá'], ['slit', 'kočičí (svislá)'], ['none', 'žádná']]), F.range('pupilR', 'Velikost zornice', 4, 30),
    { moods: true }, F.range('moodEvery', 'Jak často měnit náladu (s)', 2, 30),
    F.check('look', 'Rozhlíží se'), F.check('blink', 'Mrká'), F.check('glint', 'Odlesk v oku'), F.check('sleep', 'V noci spí (čas v Nastavení desky)'),
  ],
  clock: [{ colors: [F.color('color', 'Čas'), F.color('accent', 'Den a kroužek'), F.color('accent2', 'Budík'), F.color('bg', 'Pozadí')] }, F.check('ring', 'Vteřinový kroužek'), F.check('day', 'Den v týdnu'), F.check('date', 'Datum'), F.check('alarm', 'Čas budíku'), F.select('lang', 'Jazyk dne a data', [['cs', 'česky'], ['en', 'anglicky (Monday, December 22)']])],
  analog: [{ colors: [F.color('color', 'Ručičky'), F.color('accent', 'Den'), F.color('accent2', 'Vteřinová'), F.color('bg', 'Pozadí')] }, F.check('ring', 'Minutové tečky'), F.check('day', 'Den v týdnu'), F.check('date', 'Datum'), F.select('lang', 'Jazyk dne a data', [['cs', 'česky'], ['en', 'anglicky (Monday, December 22)']])],
  weather: [{ colors: [F.color('accent', 'Nadpis'), F.color('bg', 'Pozadí')] }, F.text('label', 'Nadpis')],
  text: [{ colors: [F.color('bg', 'Pozadí')] }, { lines: true }, F.check('blink', 'Blikat'), F.select('lang', 'Jazyk pro {den}, {mesic} a {datum}', [['cs', 'česky'], ['en', 'anglicky']])],
  anim: [],
  cal: [{ colors: [F.color('color', 'Text'), F.color('accent', 'Nadpis'), F.color('accent2', 'Čas'), F.color('bg', 'Pozadí')] },
    F.select('style', 'Co ukazovat', [['next', 'nejbližší událost a odpočet'], ['today', 'dnešní program (až 4 události)']]), F.text('label', 'Vlastní nadpis (nepovinné)')],
  btc: [{ colors: [F.color('color', 'Cena'), F.color('accent', 'Nadpis'), F.color('up', 'Roste'), F.color('down', 'Klesá'), F.color('bg', 'Pozadí')] },
    F.select('currency', 'Měna', [['usd', 'americký dolar (USD)'], ['czk', 'koruna (Kč)'], ['eur', 'euro (EUR)']]), F.text('label', 'Nadpis'), F.check('chart', 'Graf za posledních 24 hodin')],
};

let proj = null, sel = 0, edPlayer = null, dirty = false;
const emptyProject = () => ({ id: 'u-' + uid(), name: 'Můj výtvor', screens: [Object.assign({ id: uid(), type: 'eyes' }, clone(DEF.eyes))] });

function openInEditor(p, copy) {
  proj = clone(Object.assign({}, p, { screens: [] }));
  proj.screens = p.screens.map(s => s.type === 'anim' ? Object.assign({}, clone(Object.assign({}, s, { frames: [] })), { frames: s.frames.map(f => ({ src: f.canvas ? f.canvas.toDataURL() : f.src, ms: f.ms })) }) : clone(s));
  if (copy || p.preset) { proj.id = 'u-' + uid(); delete proj.preset; if (p.preset) proj.name = p.name + ' (moje)' }
  sel = 0; dirty = false; edRender(); show('ed');
}
function edChanged() { dirty = true; renderList(); sizeLater() }
let sizeT = 0;
function sizeLater() { clearTimeout(sizeT); sizeT = setTimeout(async () => { const n = await projectSize(proj), o = $('ed-size'); if (o) { o.textContent = `Obsah: ${fmtSize(n)} z ${fmtSize(DATA_MAX)}`; o.style.color = n > DATA_MAX ? 'var(--err)' : '' } }, 400) }

function thumb(s) {
  const c = el('canvas', { width: 88, height: 88 }), p = new Player(c, { screens: [s] }, { settings: getSet, awake: true });
  players.add(p); return c;
}
function renderList() {
  const box = $('ed-list'); box.textContent = '';
  for (const p of [...players]) if (!p.cv.isConnected) players.delete(p);
  proj.screens.forEach((s, i) => {
    const mv = (d) => el('button', { 'aria-label': d < 0 ? 'Posunout nahoru' : 'Posunout dolů', onclick: e => { e.stopPropagation(); const j = i + d; if (j < 0 || j >= proj.screens.length) return;[proj.screens[i], proj.screens[j]] = [proj.screens[j], proj.screens[i]]; sel = j; edChanged(); edRenderStage() } }, d < 0 ? '▲' : '▼');
    const info = s.type === 'anim' ? `${s.frames.length} snímků` : s.type === 'text' ? bezDiakritiky((s.lines || [])[0]?.t || '') : '';
    box.append(el('div', { class: 'sitem' + (i === sel ? ' on' : ''), role: 'button', tabindex: '0', onclick: () => { sel = i; renderList(); edRenderStage() }, onkeydown: e => { if (e.key === 'Enter') { sel = i; renderList(); edRenderStage() } } },
      thumb(s), el('div', {}, el('b', {}, `${i + 1}. ${TYPES[s.type]}`), el('small', {}, info)), el('div', { class: 'mv' }, mv(-1), mv(1))));
  });
}
function field(s, f, onCh) {
  const v = s[f.k];
  if (f.kind === 'color') return el('label', {}, el('input', { type: 'color', value: v, 'aria-label': f.n, oninput: e => { s[f.k] = e.target.value; onCh(false) } }), f.n);
  if (f.kind === 'check') return el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: !!v, onchange: e => { s[f.k] = e.target.checked; onCh(false) } }), f.n);
  if (f.kind === 'select') return el('label', {}, f.n, el('select', { onchange: e => { s[f.k] = e.target.value; onCh(false) } }, f.o.map(([a, b]) => el('option', { value: a, selected: a === v }, b))));
  if (f.kind === 'text') return el('label', {}, f.n, el('input', { type: 'text', value: v ?? '', maxlength: 20, oninput: e => { s[f.k] = e.target.value; onCh(false) } }));
  if (f.kind === 'range') {
    const o = el('output', {}, String(v));
    return el('div', { class: 'field' }, el('label', {}, f.n), el('div', { class: 'row' }, el('input', { type: 'range', min: f.a, max: f.b, step: f.s, value: v, 'aria-label': f.n, oninput: e => { s[f.k] = +e.target.value; o.value = e.target.value; onCh(false) } }), o));
  }
}
function linesEditor(s, onCh) {
  const box = el('div', { class: 'field' });
  const draw = () => {
    box.textContent = '';
    box.append(el('label', {}, 'Řádky textu (nejvýš 4). Lze vložit {cas}, {datum}, {den}, {mesic}, {teplota}, {btc}. Čeština s háčky a čárkami funguje.'));
    s.lines.forEach((r, i) => box.append(el('div', { class: 'line' },
      el('input', { type: 'text', value: r.t, maxlength: 40, 'aria-label': 'Text řádku ' + (i + 1), oninput: e => { r.t = e.target.value; onCh(false) } }),
      el('select', { 'aria-label': 'Velikost', onchange: e => { r.s = +e.target.value; onCh(false) } }, [[1, 'malé'], [2, 'střední'], [3, 'velké']].map(([a, b]) => el('option', { value: a, selected: a === r.s }, b))),
      el('input', { type: 'color', value: r.c, 'aria-label': 'Barva řádku', oninput: e => { r.c = e.target.value; onCh(false) } }),
      el('button', { class: 's', 'aria-label': 'Smazat řádek', onclick: () => { s.lines.splice(i, 1); draw(); onCh(false) } }, '×'))));
    if (s.lines.length < 4) box.append(el('button', { class: 's', onclick: () => { s.lines.push({ t: 'Text', s: 2, c: '#ffffff' }); draw(); onCh(false) } }, 'Přidat řádek'));
    box.append(el('p', { class: 'hint', style: 'margin:0' }, 'Háčky a čárky deska ukáže od firmwaru 1.3, emoji ne.'));
  };
  draw(); return box;
}
function edRenderStage() {
  const stage = $('ed-stage'), props = $('ed-props'), s = proj.screens[sel];
  props.textContent = '';
  for (const p of [...players]) if (p === edPlayer) players.delete(p);
  stage.textContent = '';
  if (!s) { stage.append(el('p', { class: 'hint' }, 'Přidejte obrazovku vlevo.')); return }
  const head = el('div', { class: 'row', style: 'justify-content:space-between' }, el('h3', {}, TYPES[s.type]),
    el('div', { class: 'row' },
      el('button', { class: 's', onclick: () => { const c = s.type === 'anim' ? Object.assign(clone(Object.assign({}, s, { frames: [] })), { frames: s.frames.map(f => { const n = blankFrame(f.ms); n.canvas.getContext('2d').drawImage(ensureCanvas(f), 0, 0); return n }) }) : clone(s); c.id = uid(); proj.screens.splice(sel + 1, 0, c); sel++; edChanged(); edRenderStage() } }, 'Zdvojit'),
      el('button', { class: 's d', onclick: () => { proj.screens.splice(sel, 1); sel = Math.max(0, sel - 1); edChanged(); edRenderStage() } }, 'Smazat')));
  props.append(head);
  if (s.type === 'anim') {
    paintMount(s, stage, props, edChanged);
    const bgi = el('input', { type: 'color', value: s.bg || '#000000', 'aria-label': 'Pozadí' });
    bgi.onchange = () => { recolorBg(s, s.bg || '#000000', bgi.value); s.bg = bgi.value; paintRedraw(); paintThumbs(); edChanged() };
    props.append(el('div', { class: 'field' }, el('label', {}, 'Barva pozadí (přebarví pozadí na všech snímcích, guma a nové snímky ji použijí)'), bgi));
  } else {
    paint.scr = null;
    const cv = el('canvas', { class: 'round big', width: 480, height: 480, 'aria-label': 'Náhled displeje' });
    edPlayer = new Player(cv, proj, { only: sel, settings: getSet, awake: true });
    players.add(edPlayer);
    const ctl = el('div', { class: 'row' });
    if (s.type === 'eyes') {
      const keys = ['auto', 'normal', ...MOODS.map(m => m[0]), 'sleep'], names = ['Samo', 'Normální', ...MOODS.map(m => m[1]), 'Spí'];
      const bs = keys.map((k, i) => el('button', { class: 's', onclick: () => { bs.forEach(x => x.style.outline = ''); bs[i].style.outline = '3px solid var(--blue2)'; setMood(k) } }, names[i]));
      bs[0].style.outline = '3px solid var(--blue2)';
      ctl.append(el('span', { class: 'hint', style: 'margin:0' }, 'Vyzkoušet náladu:'), ...bs);
    }
    stage.append(cv, ctl, el('p', { class: 'hint' }, s.type === 'cal' ? 'V náhledu jsou ukázkové události. Deska stahuje váš kalendář každých 15 minut, adresu zadáte v Nastavení desky.' : s.type === 'btc' ? 'Cena se v náhledu načte z CoinGecko, když to jde. Deska ji stahuje každých 5 minut.' : s.type === 'weather' || (s.type === 'text' && /\{teplota\}/.test(JSON.stringify(s.lines))) ? 'Teplota v náhledu je ukázková, deska ji stáhne z internetu.' : 'Živý náhled, takhle to bude vypadat na displeji.'));
    const onCh = () => edChanged();
    for (const f of SCHEMA[s.type]) {
      if (f.colors) props.append(el('div', { class: 'colors' }, f.colors.map(c => field(s, c, onCh))));
      else if (f.moods) props.append(el('div', { class: 'field' }, el('label', {}, 'Nálady, které se střídají'), el('div', { class: 'moodbar' }, MOODS.map(([k, n]) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: (s.moods || []).includes(k), onchange: e => { s.moods = MOODS.map(m => m[0]).filter(m => m === k ? e.target.checked : (s.moods || []).includes(m)); onCh() } }), n)))));
      else if (f.lines) props.append(linesEditor(s, onCh));
      else props.append(field(s, f, onCh));
    }
    props.append(el('button', { class: 's', onclick: () => { const keep = { id: s.id, type: s.type }; for (const k in s) delete s[k]; Object.assign(s, clone(DEF[keep.type]), keep); edChanged(); edRenderStage() } }, 'Vrátit výchozí vzhled'));
  }
  props.append(el('p', { class: 'size hint', id: 'ed-size' }));
  sizeLater();
}
function setMood(k) { edPlayer.o.forceSleep = k === 'sleep'; edPlayer.o.mood = k === 'auto' || k === 'sleep' ? null : () => k }
function edRender() {
  $('ed-name').value = proj.name;
  if (!$('ed-auto')) {
    $('ed-name').closest('div').after(el('div', {}, el('label', {}, 'Přepínání obrazovek', el('select', { id: 'ed-auto' }, [['', 'podle Nastavení desky'], ['0', 'jen tlačítkem'], ['5', 'samo každých 5 s'], ['10', 'každých 10 s'], ['15', 'každých 15 s'], ['30', 'každých 30 s'], ['60', 'každou minutu']].map(([a, b]) => el('option', { value: a }, b))))));
    $('ed-auto').onchange = e => { proj.auto = e.target.value === '' ? undefined : +e.target.value; dirty = true };
  }
  $('ed-auto').value = proj.auto == null ? '' : String(proj.auto);
  sel = Math.min(sel, proj.screens.length - 1); renderList(); edRenderStage();
}
async function serialize(p) {
  return { id: p.id, name: p.name, auto: p.auto, saved: Date.now(), screens: p.screens.map(s => s.type === 'anim' ? Object.assign({}, s, { frames: s.frames.map(frameToSrc) }) : clone(s)) };
}
$('ed-name').oninput = e => { proj.name = e.target.value || 'Bez názvu'; dirty = true };
$('ed-add').onclick = () => { const t = $('ed-addtype').value, s = Object.assign({ id: uid(), type: t }, clone(DEF[t])); if (t === 'anim') s.frames = [blankFrame(100)]; proj.screens.push(s); sel = proj.screens.length - 1; edChanged(); edRenderStage() };
$('ed-save').onclick = async () => { await db.put('projects', await serialize(proj)); dirty = false; await renderLibrary(); $('ed-save').textContent = 'Uloženo ✓'; setTimeout(() => $('ed-save').textContent = 'Uložit do knihovny', 1500) };
$('ed-flash').onclick = async () => flashProject(await serialize(proj));
$('ed-export').onclick = async () => exportDialog(await serialize(proj));
$('ed-import').onchange = e => { importFiles([...e.target.files].slice(0, 1), true); e.target.value = '' };
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = '' } });
