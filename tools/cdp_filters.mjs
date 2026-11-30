import http from "node:http";

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve(JSON.parse(body)));
    }).on("error", reject);
  });
}
const targets = await getJson("http://127.0.0.1:9222/json");
const target = targets.find((t) => t.type === "page" && t.url.includes("127.0.0.1:8765"));
if (!target) throw new Error("target not found");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }

await send("Page.enable");
await send("Runtime.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: "window.__errs=[];window.addEventListener('error',function(e){window.__errs.push('ERR: '+e.message)});window.addEventListener('unhandledrejection',function(e){window.__errs.push('REJ: '+(e.reason&&e.reason.message||e.reason))});"
});
await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 700, deviceScaleFactor: 2, mobile: true });
await ev("localStorage.clear()");
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1500);

// 320px home must not overflow horizontally
assert(await ev("document.documentElement.scrollWidth <= window.innerWidth + 1"), "home no horizontal overflow at 320");

// All source chips
await ev("document.querySelector('[data-tab=library]').click()");
await wait(250);
await ev("document.querySelector('#wordList .fav-btn').click()");
await wait(200);
assert(await ev("document.querySelector('#sheetLayer').hidden === true"), "favorite click does not open detail");
assert(await ev("document.querySelectorAll('#wordList .fav-btn.is-fav').length === 1"), "favorite toggled");
for (const src of ["reading", "speak", "idioms", "all"]) {
  await ev(`document.querySelector('[data-source="${src}"]').click()`);
  await wait(180);
  const count = await ev("document.querySelectorAll('#wordList .word-item').length");
  assert(count > 0, "source " + src + " has items");
}
// All category chips
for (const cat of ["people", "emotion", "places", "nature", "objects", "work", "society", "action", "idioms", "all"]) {
  await ev(`document.querySelector('#categoryChips [data-cat="${cat}"]').click()`);
  await wait(120);
  const count = await ev("document.querySelector('#listCount').textContent");
  assert(count.indexOf('共 0') === -1, "category " + cat + " has items");
}
// Empty search
await ev("var i=document.querySelector('#searchInput'); i.value='zzzzzz'; i.dispatchEvent(new Event('input',{bubbles:true}));");
await wait(300);
assert(await ev("!document.querySelector('#emptyState').hidden"), "empty state shown");
await ev("document.querySelector('#resetFilters').click()");
await wait(200);
assert(await ev("document.querySelectorAll('#wordList .word-item').length > 0"), "reset restores list");

// Long headword detail at 320
await ev("var i=document.querySelector('#searchInput'); i.value='work as a waiter'; i.dispatchEvent(new Event('input',{bubbles:true}));");
await wait(300);
await ev("document.querySelector('#wordList .word-item').click()");
await wait(500);
assert(await ev("document.querySelector('.detail-word-row h2').textContent.indexOf('work as a waiter') === 0"), "long word detail");
assert(await ev("document.documentElement.scrollWidth <= window.innerWidth + 1"), "detail no horizontal overflow");

console.log("RESPONSIVE/FILTERS OK");
console.log("errors:", JSON.stringify(await ev("window.__errs")));
ws.close();
