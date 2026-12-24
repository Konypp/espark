import fs from 'fs'; import crypto from 'crypto'; import path from 'path';
const [,, bundlePath, srcDir, outPath] = process.argv;
let b = fs.readFileSync(bundlePath,'utf8');
const m = b.match(/export\{([^}]*)\};?\s*$/);
const obj = m[1].split(',').map(p=>{const [l,r]=p.trim().split(/\s+as\s+/);return `${r}:${l}`}).join(',');
b = b.slice(0,m.index) + `;return{${obj}};`;
b = b.replace(/<\/script/gi,'<\\/script');
const lib = `/* esptool-js 0.7.1, Apache-2.0, (c) Espressif Systems — https://github.com/espressif/esptool-js */\nwindow.esptool=(()=>{${b}})();`;
const rd = f => fs.readFileSync(`${srcDir}/fw/${f}`);
const app = rd('app.bin');
const fw = { version: crypto.createHash('md5').update(app).digest('hex').slice(0,8),
  parts: [[0,'boot.bin'],[0x8000,'part.bin'],[0xe000,'app0.bin'],[0x10000,'app.bin']].map(([a,f])=>({address:a,b64:rd(f).toString('base64')})) };
const fwjs = `/* Firmware pro ESP32-C3 + GC9A01A (zdrojovy kod: OkaFirmware.ino) */\nwindow.OKA_FW=${JSON.stringify(fw)};`;
const js = ['render','core','flash','presets','paint','editor','library','pwa'].map(n=>`/* ---- ${n}.js ---- */\n`+fs.readFileSync(`${srcDir}/${n}.js`,'utf8')).join('\n');
let html = fs.readFileSync(`${srcDir}/index.html`,'utf8');
html = html.replace('/*ESPTOOL*/',()=>lib).replace('/*FIRMWARE*/',()=>fwjs).replace('/*APP*/',()=>js.replace(/<\/script/gi,'<\\/script'));
fs.writeFileSync(outPath, html);
// manifest a service worker vedle vystupu; verze se zmeni s kazdou zmenou obsahu, a tim se aplikace aktualizuje
const outDir = path.dirname(outPath), logoDir = path.join(srcDir, '../../logo');
const manifest = fs.readFileSync(`${srcDir}/manifest.webmanifest`), sw = fs.readFileSync(`${srcDir}/sw.js`,'utf8');
const h = crypto.createHash('md5').update(html).update(manifest).update(sw);
for (const f of fs.readdirSync(logoDir).sort()) if (f.endsWith('.png')) h.update(fs.readFileSync(`${logoDir}/${f}`));
fs.writeFileSync(`${outDir}/manifest.webmanifest`, manifest);
fs.writeFileSync(`${outDir}/sw.js`, sw.replace('__VERSION__', h.digest('hex').slice(0,10)));
console.log('ok', (fs.statSync(outPath).size/1e6).toFixed(2)+' MB', fw.version);
