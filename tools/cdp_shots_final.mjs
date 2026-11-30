import http from "node:http";
import fs from "node:fs";

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => { let body = ""; res.on("data", c => body += c); res.on("end", () => resolve(JSON.parse(body))); }).on("error", reject);
  });
}
const targets = await getJson("http://127.0.0.1:9222/json");
const target = targets.find(t => t.type === "page" && t.url.includes("127.0.0.1:8765"));
if (!target) throw new Error("target not found");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
function send(method, params = {}) { const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function shot(name) { const d = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(name, Buffer.from(d.data, "base64")); }

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Network.clearBrowserCache");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await ev("localStorage.clear()");
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1600);

// Walk four cards so the screenshots show a living, partial progress state.
await ev("document.querySelector('#heroCta').click()");
await wait(350);
for (let i = 0; i < 4; i++) {
  await ev("document.querySelector('[data-mark=reveal]').click()");
  await wait(120);
  await ev("document.querySelector('[data-mark=known]').click()");
  await wait(150);
}
await ev("document.querySelector('#studyClose').click()");
await wait(500);
await ev("window.scrollTo(0,0)");
await wait(250);
await shot("docs/preview-home.png");

// Study reveal on the next pending card.
await ev("document.querySelector('#heroCta').click()");
await wait(350);
await ev("document.querySelector('[data-mark=reveal]').click()");
await wait(450);
await shot("docs/preview-study.png");
await ev("document.querySelector('#studyClose').click()");
await wait(400);

// Library
await ev("document.querySelector('[data-tab=library]').click()");
await wait(450);
await shot("docs/preview-library.png");

// Detail
await ev("document.querySelector('#wordList .word-item').click()");
await wait(500);
await shot("docs/preview-detail.png");
await ev("document.querySelector('#sheetClose').click()");
await wait(450);

// Quiz
await ev("document.querySelector('[data-tab=quiz]').click()");
await wait(250);
await ev("document.querySelector('#startQuiz').click()");
await wait(500);
await shot("docs/preview-quiz.png");

// Profile
await ev("document.querySelector('[data-tab=profile]').click()");
await wait(400);
await shot("docs/preview-profile.png");

console.log("final screenshots written");
console.log("errors", JSON.stringify(await ev("window.__errs || []")));
ws.close();
