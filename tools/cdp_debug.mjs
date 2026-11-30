import http from "node:http";
function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => { let body = ""; res.on("data", c => body += c); res.on("end", () => resolve(JSON.parse(body))); }).on("error", reject);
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
await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 700, deviceScaleFactor: 2, mobile: true });
await new Promise(r => setTimeout(r, 400));
console.log(JSON.stringify(await ev(`(() => {
  const out = { vw: window.innerWidth, sw: document.documentElement.scrollWidth, body: document.body.scrollWidth, dpr: window.devicePixelRatio };
  out.widths = [...document.querySelectorAll('body *')].map(el => {
    const r = el.getBoundingClientRect();
    return {tag: el.tagName, cls: el.className && String(el.className).slice(0,50), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width)};
  }).filter(x => x.right > window.innerWidth + 1 || x.left < -1).slice(0, 20);
  const h = document.querySelector('.detail-word-row h2');
  if (h) out.h2 = {text: h.textContent, sw: h.scrollWidth, cw: h.clientWidth, rect: h.getBoundingClientRect().toJSON(), css: getComputedStyle(h).cssText, wordBreak: getComputedStyle(h).wordBreak, overflowWrap: getComputedStyle(h).overflowWrap};
  return out;
})()`), null, 2));
ws.close();
