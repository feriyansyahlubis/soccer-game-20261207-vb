// Hunt the stuck-ball state: run demo matches and report if the ball stays
// loose (carrier null) for more than 15s of match clock.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(here, '..');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const PORT = 8934;

const server = spawn(process.execPath, [join(ROOT, 'serve.ts'), '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9225', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
async function getJson(p) { return (await fetch(`http://127.0.0.1:9225${p}`)).json(); }
async function waitFor(pred, timeout = 20000, step = 200) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { const v = await pred(); if (v) return v; } catch {}
    await new Promise((r) => setTimeout(r, step));
  }
  throw new Error('timeout');
}
const targets = await waitFor(async () => { const l = await getJson('/json/list'); return l.length ? l : null; });
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
};
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

for (const seed of [4, 4, 4, 5, 9, 10]) {
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?demo=1&speed=8&seed=${seed}` });
  let nullSinceClock = null;
  let stuck = null;
  let final = null;
  let sawCarrier = 0;
  let samples = 0;
  for (let i = 0; i < 160; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const raw = await evalJs('JSON.stringify(window.__derby)');
    if (!raw) continue;
    const p = JSON.parse(raw);
    if (!p) continue;
    samples++;
    if (p.phase === 'fulltime') { final = p; break; }
    if (p.phase === 'play' && !p.carrier) {
      if (nullSinceClock === null) nullSinceClock = p.clock;
      else if (p.clock - nullSinceClock > 40) { stuck = { clock: p.clock, ball: p.ball, players: p.players, stats: p.stats, sawCarrier, samples }; break; }
    } else {
      if (p.carrier) sawCarrier++;
      nullSinceClock = null;
    }
  }
  if (stuck) console.log(`seed ${seed}: STUCK at clock ${stuck.clock}`, JSON.stringify(stuck));
  else console.log(`seed ${seed}: finished ${final ? final.score.merah + '-' + final.score.biru : '?'} goals=${final ? final.goals.length : '?'}`);
}
ws.close(); chrome.kill('SIGKILL'); server.kill('SIGKILL');
process.exit(0);
