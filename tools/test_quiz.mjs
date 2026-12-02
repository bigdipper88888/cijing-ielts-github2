import http from "node:http";
function getJson(url) { return new Promise((resolve, reject) => { http.get(url, res => { let b = ""; res.on("data", c => b += c); res.on("end", () => resolve(JSON.parse(b))); }).on("error", reject); }); }
const targets = await getJson("http://127.0.0.1:9222/json");
const target = targets.find(t => t.type === "page" && t.url.includes("127.0.0.1:8765"));
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
function send(method, params = {}) { const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
async function ev(expression) { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; }
const wait = ms => new Promise(r => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }

await send("Page.enable");
await send("Runtime.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Network.clearBrowserCache");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1600);
await ev("document.querySelector('[data-tab=quiz]').click()");
await wait(300);
await ev("document.querySelector('#startQuiz').click()");
await wait(350);
assert(await ev("document.querySelector('#quizPlay').hidden === false"), "quiz starts");
for (let i = 0; i < 10; i++) {
  await ev("document.querySelector('#quizOptions .option-btn').click()");
  await wait(70);
  assert(await ev("document.querySelector('#quizFeedback').hidden === false"), "feedback " + i);
  await ev("document.querySelector('#nextQuestion').click()");
  await wait(80);
}
await wait(250);
assert(await ev("document.querySelector('#quizResult').hidden === false"), "quiz result");
assert(await ev("document.querySelector('#resultScore').textContent !== ''"), "score rendered");
console.log("QUIZ OK");
console.log("errors", JSON.stringify(await ev("window.__errs || []")));
ws.close();
