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
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `
    window.__cloud = {
      items: [{ id: 'cloud1', content: {
        v: 1,
        known: { r001: true },
        fav: {},
        seen: { r001: 1 },
        review: { r001: 'known' },
        streak: { last: '', count: 2, best: 2 },
        quizBest: 4,
        accent: 'en-GB',
        updatedAt: Date.now() + 60000
      }}],
      adds: 0,
      updates: 0,
      reads: 0
    };
    window.__errs = [];
    window.addEventListener('error', function(e){ window.__errs.push('ERR: ' + e.message); });
    window.xhs = { miniTool: {
      getStorage: function(){ return Promise.resolve({ data: null }); },
      setStorage: function(){ return Promise.resolve({ errMsg: 'setStorage:ok' }); },
      queryCloudStorage: function(){ window.__cloud.reads++; return Promise.resolve({ items: window.__cloud.items }); },
      addCloudStorage: function(o){ window.__cloud.adds++; var id = 'cloud' + (window.__cloud.items.length + 1); window.__cloud.items.push({ id: id, content: o.items[0].content }); return Promise.resolve({ data: [{ id: id, status: 'SUCCESS' }] }); },
      updateCloudStorage: function(o){ window.__cloud.updates++; var id = o.items[0].id; for (var i=0;i<window.__cloud.items.length;i++){ if(window.__cloud.items[i].id===id) window.__cloud.items[i].content=o.items[0].content; } return Promise.resolve({ data: [{ id: id, status: 'SUCCESS' }] }); }
    }};
  `
});
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html?cloud=1" });
await wait(2600);

assert(await ev("window.__cloud.reads > 0"), "cloud was queried");
assert(await ev("document.querySelector('#profileKnown').textContent === '1'"), "remote progress merged");
assert(await ev("document.querySelector('#syncStatus').textContent.indexOf('云端已连接') !== -1"), "cloud status connected");
assert(await ev("window.__cloud.adds + window.__cloud.updates > 0"), "cloud push happened");
assert(await ev("window.__cloud.items.length === 1"), "no duplicate cloud record after update");
console.log("CLOUD MOCK OK", await ev("({adds:window.__cloud.adds,updates:window.__cloud.updates,reads:window.__cloud.reads})"));
console.log("errors", JSON.stringify(await ev("window.__errs")));
ws.close();
