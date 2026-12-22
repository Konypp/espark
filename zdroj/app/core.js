/* ===================== Zaklad: pomocne funkce, zalozky, ulozeni, dialogy ===================== */
const $ = i => document.getElementById(i);
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) { if (k === 'class') e.className = props[k]; else if (k.startsWith('on')) e[k] = props[k]; else if (k in e && typeof props[k] !== 'string') e[k] = props[k]; else e.setAttribute(k, props[k]) } e.append(...kids.flat().filter(x => x != null)); return e };
const E = window.esptool;
const hasSerial = 'serial' in navigator;
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 10);
const fmtSize = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';
const hex = n => '0x' + n.toString(16).toUpperCase();
const ls = { get(k, d) { try { const v = localStorage.getItem('esp32p.' + k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem('esp32p.' + k, JSON.stringify(v)) } catch { } } };

/* --- IndexedDB pro vytvory a vlastni programy (muzou byt velke) --- */
const db = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('esp32-programator', 1); r.onupgradeneeded = () => { r.result.createObjectStore('projects', { keyPath: 'id' }); r.result.createObjectStore('bins', { keyPath: 'id' }) }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) }));
  const tx = async (st, mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(st, mode), s = t.objectStore(st), r = fn(s); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error) }) };
  return { all: st => tx(st, 'readonly', s => s.getAll()).catch(() => []), put: (st, v) => tx(st, 'readwrite', s => s.put(v)), del: (st, id) => tx(st, 'readwrite', s => s.delete(id)) };
})();

/* --- zalozky (s #nazvem v adrese) --- */
const views = ['lib', 'ed', 'set', 'flash', 'mon'];
function show(v) {
  if (!views.includes(v)) v = 'lib';
  for (const b of document.querySelectorAll('nav [role=tab]')) b.setAttribute('aria-selected', b.dataset.v === v);
  for (const x of views) $('v-' + x).hidden = x !== v;
  if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
}
for (const b of document.querySelectorAll('nav [role=tab]')) b.onclick = () => show(b.dataset.v);
addEventListener('hashchange', () => show(location.hash.slice(1)));

/* --- obecny dialog misto alert/confirm --- */
function ask(title, body, okText = 'OK', noText = 'Zrušit') {
  return new Promise(res => {
    $('dlg-t').textContent = title; const b = $('dlg-body'); b.textContent = '';
    if (typeof body === 'string') b.append(el('p', {}, body)); else b.append(body);
    $('dlg-ok').textContent = okText; $('dlg-no').textContent = noText; $('dlg-no').hidden = !noText;
    $('dlg').hidden = false; (b.querySelector('input,select,textarea') || $('dlg-ok')).focus();
    const done = v => { $('dlg').hidden = true; $('dlg-ok').onclick = $('dlg-no').onclick = null; res(v) };
    $('dlg-ok').onclick = () => done(true); $('dlg-no').onclick = () => done(false);
  });
}
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('dlg').hidden) $('dlg-no').click(); else if (!$('fm').hidden && !$('fm-close').disabled) $('fm-close').click() } });

/* --- nastaveni desky --- */
const CITIES = [['Praha', 50.08, 14.43], ['Brno', 49.2, 16.61], ['Ostrava', 49.83, 18.29], ['Havířov', 49.78, 18.43], ['Plzeň', 49.75, 13.38], ['Liberec', 50.77, 15.06], ['Olomouc', 49.59, 17.25], ['České Budějovice', 48.97, 14.47], ['Hradec Králové', 50.21, 15.83], ['Ústí nad Labem', 50.66, 14.03], ['Pardubice', 50.04, 15.78], ['Zlín', 49.22, 17.67], ['Jihlava', 49.4, 15.59], ['Karlovy Vary', 50.23, 12.87], ['Bratislava', 48.15, 17.11]];
const PINS = [['sck', 'SCL / SCK', 6], ['mosi', 'SDA / MOSI', 7], ['dc', 'DC', 5], ['cs', 'CS', 10], ['rst', 'RST', 4], ['bl', 'BL (podsvícení)', -1], ['buzzer', 'Bzučák', 3], ['button', 'Tlačítko', 9]];
const DEF_SET = { ssid: '', pass: '', ical: '', lat: 50.08, lon: 14.43, auto: 0, alarm: { on: true, h: 7, m: 0 }, night: { on: true, from: 22, to: 6 }, rotation: 0, spiHz: 40000000, pins: Object.fromEntries(PINS.map(p => [p[0], p[2]])), tz: 'CET-1CEST,M3.5.0,M10.5.0/3' };
let SET = Object.assign(clone(DEF_SET), ls.get('settings', {}));
SET.pins = Object.assign(clone(DEF_SET.pins), SET.pins); SET.alarm = Object.assign(clone(DEF_SET.alarm), SET.alarm); SET.night = Object.assign(clone(DEF_SET.night), SET.night);
const getSet = () => SET;

function initSettings() {
  const city = $('s-city');
  city.append(el('option', { value: '' }, 'vlastní souřadnice'), ...CITIES.map((c, i) => el('option', { value: i }, c[0])));
  const pins = $('s-pins');
  for (const [k, n] of PINS) pins.append(el('label', {}, n, el('input', { type: 'number', min: -1, max: 48, id: 's-pin-' + k })));
  const fill = () => {
    $('s-ssid').value = SET.ssid; $('s-pass').value = SET.pass; $('s-ical').value = SET.ical || ''; $('s-lat').value = SET.lat; $('s-lon').value = SET.lon;
    const ci = CITIES.findIndex(c => Math.abs(c[1] - SET.lat) < .01 && Math.abs(c[2] - SET.lon) < .01); city.value = ci < 0 ? '' : ci;
    $('s-auto').value = SET.auto; $('s-alarm').checked = SET.alarm.on; $('s-ah').value = SET.alarm.h; $('s-am').value = SET.alarm.m;
    $('s-night').checked = SET.night.on; $('s-nf').value = SET.night.from; $('s-nt').value = SET.night.to;
    $('s-rot').value = SET.rotation; $('s-spi').value = SET.spiHz;
    for (const [k] of PINS) $('s-pin-' + k).value = SET.pins[k];
  };
  const num = (id, d, a, b) => { const v = parseFloat($(id).value); return isNaN(v) ? d : Math.min(b, Math.max(a, v)) };
  const read = () => {
    SET.ssid = $('s-ssid').value.trim(); SET.pass = $('s-pass').value;
    SET.ical = $('s-ical').value.trim().replace(/^webcals?:\/\//i, 'https://');
    SET.lat = num('s-lat', 50.08, -90, 90); SET.lon = num('s-lon', 14.43, -180, 180);
    SET.auto = +$('s-auto').value; SET.alarm = { on: $('s-alarm').checked, h: num('s-ah', 7, 0, 23) | 0, m: num('s-am', 0, 0, 59) | 0 };
    SET.night = { on: $('s-night').checked, from: num('s-nf', 22, 0, 23) | 0, to: num('s-nt', 6, 0, 23) | 0 };
    SET.rotation = +$('s-rot').value; SET.spiHz = +$('s-spi').value;
    for (const [k, , d] of PINS) SET.pins[k] = num('s-pin-' + k, d, -1, 48) | 0;
    ls.set('settings', SET);
  };
  city.onchange = () => { const c = CITIES[city.value]; if (c) { $('s-lat').value = c[1]; $('s-lon').value = c[2] } read() };
  $('v-set').addEventListener('change', e => { if (e.target !== city) { read(); fill() } });
  $('s-reset').onclick = () => { SET.pins = clone(DEF_SET.pins); SET.rotation = 0; SET.spiHz = 40000000; ls.set('settings', SET); fill() };
  fill();
}

/* nastaveni tak, jak ho cte firmware */
const deviceSettings = () => ({ ssid: SET.ssid, pass: SET.pass, ical: SET.ical || '', tz: SET.tz, lat: SET.lat, lon: SET.lon, auto: SET.auto, alarm: SET.alarm, night: SET.night, rotation: SET.rotation, spiHz: SET.spiHz, pins: SET.pins });
