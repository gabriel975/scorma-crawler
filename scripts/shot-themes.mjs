/**
 * Capture editor biome previews + one raid per map.
 * SHOT_BASE=http://127.0.0.1:5173/scorma-crawler/?editor=1
 */
import { spawn } from 'child_process';
import fs from 'fs';
import WS from 'ws';

const outDir = '/opt/cursor/artifacts/themes';
fs.mkdirSync(outDir, { recursive: true });
const base = process.env.SHOT_BASE || 'http://127.0.0.1:5173/scorma-crawler/?editor=1';
const userData = '/tmp/chrome-themes3';
fs.rmSync(userData, { recursive: true, force: true });
fs.mkdirSync(userData, { recursive: true });
const port = 9343;
const child = spawn('/usr/local/bin/google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${port}`, `--user-data-dir=${userData}`,
  '--window-size=1400,900', 'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((r) => setTimeout(r, 2500));
const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
const page = list.find((p) => p.type === 'page') || list[0];
const ws = new WS(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
let id = 0;
const pending = new Map();
ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const myId = ++id;
  pending.set(myId, (msg) => {
    pending.delete(myId);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  });
  ws.send(JSON.stringify({ id: myId, method, params }));
});
await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: base });
await new Promise((r) => setTimeout(r, 5000));
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) return { err: r.exceptionDetails.exception?.description || r.exceptionDetails.text };
  return r.result?.value;
};
const shot = async (name) => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  const path = `${outDir}/${name}`;
  fs.writeFileSync(path, Buffer.from(s.data, 'base64'));
  console.log('wrote', path);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('boot', await ev(`({ title: document.title, editor: !!document.getElementById('scorma-editor-toggle'), app: !!window.__scorma })`));

await ev(`document.getElementById('scorma-editor-toggle')?.click()`);
await sleep(500);
await ev(`([...document.querySelectorAll('#scorma-editor .ed-tabs button')].find(x => /map/i.test(x.innerText))||{}).click?.()`);
await sleep(300);
await ev(`([...document.querySelectorAll('#scorma-editor button')].find(x => /Preset room/i.test(x.innerText))||{}).click?.()`);
await sleep(400);

// Place prop + doorway so markers show
await ev(`(() => {
  const clickTile = (tx, ty) => {
    const canvas = document.querySelector('#scorma-editor canvas.ed-preview');
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const x = r.left + ((tx + 0.5) * 14) * (r.width / canvas.width);
    const y = r.top + ((ty + 0.5) * 14) * (r.height / canvas.height);
    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, buttons: 1, bubbles: true }));
  };
  const propBtn = [...document.querySelectorAll('#scorma-editor button')].find(x => x.innerText.trim() === 'Prop');
  propBtn?.click();
  clickTile(4, 3);
  const door = [...document.querySelectorAll('#scorma-editor button')].find(x => x.innerText.trim() === 'Doorway');
  door?.click();
  clickTile(4, 0);
  return true;
})()`);
await sleep(300);

for (const biome of ['mines', 'roots', 'tombs']) {
  console.log('preview', await ev(`(() => {
    const rows = [...document.querySelectorAll('#scorma-editor .ed-row')];
    const row = rows.find(r => /Preview biome/i.test(r.textContent||''));
    const sel = row?.querySelector('select');
    if (!sel) return 'no sel';
    sel.value = '${biome}';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return sel.value;
  })()`));
  await sleep(400);
  await shot(`editor-preview-${biome}.png`);
}

await ev(`document.getElementById('scorma-editor-toggle')?.click()`);
await sleep(300);

for (const biome of ['mines', 'roots', 'tombs']) {
  console.log('raid', biome, await ev(`(() => {
    const app = window.__scorma?.app;
    const BIOMES = app?.__biomes;
    if (!app?.startRaid || !BIOMES) return { err: 'no app/biomes', hasApp: !!app, hasB: !!BIOMES };
    try { app.returnToMenu?.(); } catch (e) {}
    app.startRaid({
      biome: BIOMES['${biome}'],
      seed: 42,
      hasBoss: false,
      net: null,
      roster: [{ id: 'me', name: 'Tester', team: 1, index: 0 }],
      myId: 'me',
    });
    return 'started';
  })()`));
  await sleep(5000);
  await shot(`raid-${biome}.png`);
  console.log('state', await ev(`(() => {
    const s = window.__scorma?.game?.scene?.getScene?.('Raid');
    return { biome: s?.biome?.id, floor0: s?.biome?.palette?.floor?.[0], bg: s?.biome?.palette?.bg, me: !!s?.me };
  })()`));
}

ws.close();
child.kill();
console.log('done');
