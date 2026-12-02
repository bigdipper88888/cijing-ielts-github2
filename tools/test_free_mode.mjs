import http from "node:http";

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => { let b = ""; res.on("data", c => b += c); res.on("end", () => resolve(JSON.parse(b))); }).on("error", reject);
  });
}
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
await ev("localStorage.clear()");
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1700);

// Free mode copy
assert(await ev("document.querySelector('#dailyTitle').textContent === '自由背诵'"), "free mode title");
assert(await ev("document.body.innerText.indexOf('今日 12 词') === -1"), "no daily quota copy");
assert(await ev("document.querySelector('#ringText').textContent === '0%'"), "ring is overall mastery");
assert(await ev("document.querySelector('#heroCta span').textContent === '开始自由背诵'"), "free CTA");

// Free deck is not capped at 12
await ev("document.querySelector('#heroCta').click()");
await wait(450);
assert(await ev("document.querySelector('#studyCounter').textContent === '1 / 516'"), "free deck has all 516");
assert(await ev("!!document.querySelector('[data-nav=\"1\"]')"), "swipe/nav next button exists");
await ev("document.querySelector('[data-nav=\"1\"]').click()");
await wait(200);
assert(await ev("document.querySelector('#studyCounter').textContent === '2 / 516'"), "next nav works");
await ev("document.querySelector('[data-nav=\"-1\"]').click()");
await wait(200);
assert(await ev("document.querySelector('#studyCounter').textContent === '1 / 516'"), "prev nav works");
await ev("document.querySelector('#studyClose').click()");
await wait(350);

// Category deck
await ev("document.querySelector('#categoryGrid .cat-card[data-cat=\"objects\"]').click()");
await wait(400);
assert(await ev("document.querySelector('#studyCounter').textContent.indexOf('1 / 81') === 0"), "category deck starts at 81 objects");
await ev("document.querySelector('#studyClose').click()");
await wait(350);

// Library section deck button
await ev("document.querySelector('[data-tab=library]').click()");
await wait(300);
await ev("document.querySelector('[data-source=\"idioms\"]').click()");
await wait(250);
assert(await ev("document.querySelector('#studyFiltered').hidden === false"), "section study button visible");
assert(await ev("document.querySelector('#studyFiltered').textContent.indexOf('20') !== -1"), "section button count 20");
await ev("document.querySelector('#studyFiltered').click()");
await wait(400);
assert(await ev("document.querySelector('#studyCounter').textContent === '1 / 20'"), "idiom section deck 20");
await ev("document.querySelector('#studyClose').click()");
await wait(350);

// Sync UI on GitHub/browser
await ev("document.querySelector('[data-tab=profile]').click()");
await wait(300);
assert(await ev("document.querySelector('#syncStatus').textContent.indexOf('同步码') !== -1"), "browser sync status mentions code");
assert(await ev("document.querySelector('#cloudSyncBtn').hidden === true"), "cloud button hidden in browser");
await ev("document.querySelector('#exportSync').click()");
await wait(200);
assert(await ev("document.querySelector('#syncText').value.indexOf('CJ1.') === 0"), "export code format");
const code = await ev("document.querySelector('#syncText').value");
await ev("document.querySelector('#syncClose').click()");
await wait(200);

// Import the same code and ensure the app stays healthy
await ev("document.querySelector('#importSync').click()");
await wait(150);
await ev(`var a=document.querySelector('#syncText'); a.value=${JSON.stringify(code)}; document.querySelector('#syncApply').click();`);
await wait(500);
assert(await ev("document.querySelector('#syncLayer').hidden === true"), "import closes dialog");
assert(await ev("document.querySelector('#toast').textContent.indexOf('已导入') !== -1"), "import toast");

console.log("FREE/NAV/SYNC UI OK");
console.log("errors", JSON.stringify(await ev("window.__errs || []")));
ws.close();
