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
await ev("localStorage.clear()");
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1500);

// Mark two words as known.
await ev("document.querySelector('#categoryGrid .cat-card[data-cat=\"people\"]').click()");
await wait(300);
await ev("document.querySelector('[data-mark=reveal]').click()");
await wait(100);
await ev("document.querySelector('[data-mark=known]').click()");
await wait(150);
await ev("document.querySelector('[data-mark=reveal]').click()");
await wait(100);
await ev("document.querySelector('[data-mark=known]').click()");
await wait(400);
await ev("document.querySelector('#studyClose').click()");
await wait(300);
assert(await ev("document.querySelector('#statMastered').textContent === '2'"), "two words mastered");

// Export code.
await ev("document.querySelector('[data-tab=profile]').click()");
await wait(200);
await ev("document.querySelector('#exportSync').click()");
await wait(150);
const code = await ev("document.querySelector('#syncText').value");
assert(code.indexOf("CJ1.") === 0 && code.length > 100, "sync code exported");
await ev("document.querySelector('#syncClose').click()");
await wait(150);

// Clear local state and reload, then import the code.
await ev("localStorage.clear()");
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html?fresh=1" });
await wait(1500);
assert(await ev("document.querySelector('#statMastered').textContent === '0'"), "fresh state is empty");
await ev("document.querySelector('[data-tab=profile]').click()");
await wait(200);
await ev("document.querySelector('#importSync').click()");
await wait(150);
await ev(`var a=document.querySelector('#syncText'); a.value=${JSON.stringify(code)}; document.querySelector('#syncApply').click();`);
await wait(500);
assert(await ev("document.querySelector('#profileKnown').textContent === '2'"), "sync code restores two words");
assert(await ev("document.querySelector('#profileFav').textContent === '0'"), "sync code keeps fav count");
console.log("SYNC CODE ROUNDTRIP OK");
console.log("errors", JSON.stringify(await ev("window.__errs || []")));
ws.close();
