import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import WS from 'ws';

const outDir = '/opt/cursor/artifacts/playtest';
fs.mkdirSync(outDir, { recursive: true });
const base = 'http://127.0.0.1:4173/scorma-crawler/';
const userData = '/tmp/chrome-pt6';
fs.rmSync(userData, { recursive: true, force: true });
fs.mkdirSync(userData, { recursive: true });
const port = 9337;
const child = spawn('/usr/local/bin/google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${port}`, `--user-data-dir=${userData}`,
  '--window-size=1280,720', base,
], { stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise(r => setTimeout(r, 3500));
const list = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json());
const page = list.find(p => p.type === 'page') || list[0];
const ws = new WS(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
let id = 0; const pending = new Map();
ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const myId = ++id;
  pending.set(myId, (msg) => { pending.delete(myId); msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result); });
  ws.send(JSON.stringify({ id: myId, method, params }));
});
await send('Page.enable'); await send('Runtime.enable');
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) return { err: r.exceptionDetails.exception?.description || r.exceptionDetails.text };
  return r.result?.value;
};
const shot = async (name) => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, name), Buffer.from(s.data, 'base64'));
};

await new Promise(r => setTimeout(r, 2500));
// Use app API directly
console.log('boot', await ev(`(() => {
  // stash then start raid
  return typeof window !== 'undefined';
})()`));

// Import path: app is module-scoped. Trigger via UI with broader click.
await ev(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => /stash/i.test(x.innerText));
  b && b.click();
})()`);
await new Promise(r => setTimeout(r, 1000));
await ev(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => /starter kit/i.test(x.innerText));
  b && b.click();
})()`);
await new Promise(r => setTimeout(r, 600));
// Click DEPLOY nav - it's likely a clickable div/span in header
console.log('nav', await ev(`(() => {
  const els = [...document.querySelectorAll('*')];
  const hits = [];
  for (const el of els) {
    if (el.children.length > 3) continue;
    const t = (el.childNodes.length === 1 && el.childNodes[0].nodeType === 3) ? el.textContent.trim() : (el.childNodes.length===0 ? el.textContent.trim() : '');
    if (!t) continue;
    if (/^DEPLOY$/i.test(t) || /^Deploy$/i.test(t)) {
      hits.push(el.tagName + '.' + el.className);
      el.click();
    }
  }
  return hits;
})()`));
await new Promise(r => setTimeout(r, 1000));
await shot('deploy.png');
console.log('ui', await ev(`document.getElementById('ui')?.innerText?.slice(0,800)`));
console.log('btns', await ev(`[...document.querySelectorAll('button')].map(b=>b.innerText.replace(/\\s+/g,' ').trim())`));

// Click deploy solo button - full text match
console.log('go', await ev(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => /DEPLOY SOLO/i.test(x.innerText));
  if (!b) return null;
  b.click();
  return b.innerText.replace(/\\s+/g,' ').trim();
})()`));
await new Promise(r => setTimeout(r, 5500));
await shot('raid.png');
console.log('raidui', await ev(`document.getElementById('ui')?.innerText?.slice(0,1200)`));
const state = await ev(`(() => {
  const g = Phaser?.GAMES?.[0];
  const scenes = g?.scene?.scenes || [];
  const scene = scenes.find(s => s.me) || null;
  if (!scene) return { scenes: scenes.map(s => s.sys?.settings?.key), ui: document.getElementById('ui')?.innerText?.slice(0,300) };
  const kinds = {};
  for (const c of scene.containers.values()) kinds[c.kind]=(kinds[c.kind]||0)+1;
  return {
    biome: scene.biome?.id,
    objective: scene.objectiveText,
    quest: scene.quest && { id: scene.quest.id, progress: scene.quest.progress, title: scene.quest.title },
    extracts: scene.extractPoints?.map(e => e.type),
    containerKinds: kinds,
    genMode: scene.level?.genMode,
    hasGenerator: !!(scene.generator || scene.gen),
    portals: scene.portals?.length || 0,
    spawn: scene.level?.spawns?.[0],
    rooms: scene.level?.placedRooms?.length,
    specials: (scene.level?.rooms?.special||[]).map(s=>s.type),
  };
})()`);
console.log('STATE', JSON.stringify(state, null, 2));
ws.close(); child.kill();
