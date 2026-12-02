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
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Network.clearBrowserCache");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1600);
await ev("document.querySelector('#categoryGrid .cat-card[data-cat=\"people\"]').click()");
await wait(400);
assert(await ev("document.querySelector('#studyCounter').textContent.indexOf('1 / 71') === 0"), "category deck start");

await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 300, y: 480 }] });
await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 170, y: 485 }] });
await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await wait(350);
assert(await ev("document.querySelector('#studyCounter').textContent.indexOf('2 / 71') === 0"), "swipe left goes next");

await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 100, y: 480 }] });
await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 235, y: 485 }] });
await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await wait(350);
assert(await ev("document.querySelector('#studyCounter').textContent.indexOf('1 / 71') === 0"), "swipe right goes previous");

console.log("SWIPE OK");
console.log("errors", JSON.stringify(await ev("window.__errs || []")));
ws.close();
