// Quick debug: run the demo match and poll state + console errors.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(here, '..');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const PORT = 8932;

const server = spawn(process.execPath, [join(ROOT, 'serve.ts'), '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9223', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
async function getJson(p) { return (await fetch(`http://127.0.0.1:9223${p}`)).json(); }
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
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
};
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?demo=1&speed=8&seed=7` });
for (let i = 0; i < 15; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  try {
    const p = await evalJs('JSON.stringify(window.__derby)');
    console.log(`t=${(i + 1) * 2}s`, p);
  } catch (e) { console.log(`t=${(i + 1) * 2}s eval error:`, e.message); }
  if (errors.length) console.log('ERRORS SO FAR:', JSON.stringify(errors, null, 1));
}
console.log('FINAL ERRORS:', JSON.stringify(errors));
ws.close(); chrome.kill('SIGKILL'); server.kill('SIGKILL');
process.exit(0);
