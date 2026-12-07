// Multi-seed demo sweep: how many goals per full match, per seed?
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(here, '..');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const PORT = 8933;

const server = spawn(process.execPath, [join(ROOT, 'serve.ts'), '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9224', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
async function getJson(p) { return (await fetch(`http://127.0.0.1:9224${p}`)).json(); }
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
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
};
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
for (const seed of seeds) {
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?demo=1&speed=8&seed=${seed}` });
  const ft = await waitFor(async () => {
    const p = JSON.parse(await evalJs('JSON.stringify(window.__derby)'));
    return p && p.phase === 'fulltime' ? p : null;
  }, 90000, 1000);
  console.log(`seed ${seed}: ${ft.score.merah}-${ft.score.biru}  goals=${ft.goals.length} shots=${ft.stats.shots} passes=${ft.stats.passes}`);
}
console.log('ERRORS:', JSON.stringify(errors));
ws.close(); chrome.kill('SIGKILL'); server.kill('SIGKILL');
process.exit(0);
