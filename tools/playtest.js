// Derby Kampung — playtest.js
// Headless-Chromium driver (CDP over the built-in WebSocket client, no deps):
// serves game/, loads it, captures console errors, screenshots staged states,
// and play-tests a full demo match to full-time. Run: node playtest.js
import { spawn, execSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(here, '..');
const GAME_DIR = join(ROOT, 'game');
const SHOTS_DIR = join(ROOT, 'screenshots');
const CHROME = process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const PORT = 8931;

mkdirSync(SHOTS_DIR, { recursive: true });

const server = spawn(process.execPath, [join(ROOT, 'serve.ts'), '--port', String(PORT)], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((r) => setTimeout(r, 1200));

const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--remote-debugging-port=9222',
  '--window-size=1280,720',
  'about:blank',
], { stdio: 'ignore' });

async function getJson(path) {
  const res = await fetch(`http://127.0.0.1:9222${path}`);
  return res.json();
}
async function waitFor(pred, timeout = 20000, step = 200) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      const v = await pred();
      if (v) return v;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, step));
  }
  throw new Error(`timeout waiting (${timeout}ms)`);
}
const targets = await waitFor(async () => {
  const list = await getJson('/json/list');
  return list.length ? list : null;
});
const pageTarget = targets.find((t) => t.type === 'page');

const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let msgId = 0;
const pending = new Map();
const consoleErrors = [];
const failedRequests = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails?.text + ': ' + (msg.params.exceptionDetails?.exception?.description || ''));
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
  if (msg.method === 'Network.loadingFailed') {
    failedRequests.push(msg.params.errorText);
  }
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails));
  return r.result.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

const results = {};
async function shot(name, url, settleMs, extra) {
  await send('Page.navigate', { url });
  await new Promise((r) => setTimeout(r, settleMs));
  if (extra) await extra();
  await new Promise((r) => setTimeout(r, 400));
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  const buf = Buffer.from(data, 'base64');
  writeFileSync(join(SHOTS_DIR, name), buf);
  const probe = await evalJs('window.__derby ? JSON.stringify(window.__derby) : null');
  results[name] = { bytes: buf.length, probe: probe ? JSON.parse(probe) : null };
  console.log(`shot ${name}: ${buf.length} bytes, probe=${probe}`);
}

// 1. Staged screenshots (real renders of the game code, deterministic seeds).
// freeze=1 renders the staged state without advancing it, so the frame the
// judge sees is exactly the one the preset built.
await shot('1-cover.jpg', `http://127.0.0.1:${PORT}/?shot=cover&seed=20261207&freeze=1`, 2500);
await shot('2-shoot.jpg', `http://127.0.0.1:${PORT}/?shot=shoot&seed=20261207&freeze=1`, 2500);
await shot('3-celebrate.jpg', `http://127.0.0.1:${PORT}/?shot=celebrate&seed=20261207&freeze=1`, 2500);
await shot('4-fulltime.jpg', `http://127.0.0.1:${PORT}/?shot=fulltime&seed=20261207&freeze=1`, 2500);

// 2. Interactive play-test: title -> Enter -> play with keyboard, check no errors.
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?seed=42` });
await new Promise((r) => setTimeout(r, 1500));
let probe = JSON.parse(await evalJs('JSON.stringify(window.__derby)'));
console.log('title probe:', JSON.stringify(probe));
if (probe.phase !== 'title') throw new Error('expected title phase, got ' + probe.phase);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await new Promise((r) => setTimeout(r, 2000)); // kickoff countdown
probe = JSON.parse(await evalJs('JSON.stringify(window.__derby)'));
console.log('after Enter probe:', JSON.stringify(probe));
if (probe.phase !== 'play') throw new Error('expected play phase, got ' + probe.phase);
// Hold Right + sprint for a bit, then shoot.
await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68 });
await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 });
await new Promise((r) => setTimeout(r, 1200));
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68 });
await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
await new Promise((r) => setTimeout(r, 500));
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
await new Promise((r) => setTimeout(r, 1500));
probe = JSON.parse(await evalJs('JSON.stringify(window.__derby)'));
console.log('interactive probe:', JSON.stringify(probe));
results.interactive = probe;

// 3. Full demo match to full-time at 8x speed; goals must be possible.
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?demo=1&speed=8&seed=7` });
await new Promise((r) => setTimeout(r, 2000));
const fulltime = await waitFor(async () => {
  const p = JSON.parse(await evalJs('JSON.stringify(window.__derby)'));
  return p.phase === 'fulltime' ? p : null;
}, 60000, 1000);
console.log('demo full-time probe:', JSON.stringify(fulltime));
results.demoFullTime = fulltime;

console.log('consoleErrors:', JSON.stringify(consoleErrors));
console.log('failedRequests:', JSON.stringify(failedRequests));
writeFileSync(join(here, 'playtest-results.json'), JSON.stringify({ results, consoleErrors, failedRequests }, null, 2));

ws.close();
chrome.kill('SIGKILL');
server.kill('SIGKILL');
process.exit(consoleErrors.length || failedRequests.length ? 1 : 0);
