import http from "node:http";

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

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
const failed = [];
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.method === "Network.loadingFailed") failed.push(m.params);
});
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(2000);

// Load every scene URL through the browser's image decoder.
const result = await ev(`new Promise(function(resolve){
  var scenes = window.WORD_DATA.entries.filter(function(e){return e.scene;}).map(function(e){return e.scene;});
  var out = {total: scenes.length, ok: 0, failed: []};
  var i = 0;
  function next(){
    if (i >= scenes.length) return resolve(out);
    var src = scenes[i++];
    var im = new Image();
    im.onload = function(){ out.ok++; next(); };
    im.onerror = function(){ out.failed.push(src); next(); };
    im.src = src;
  }
  next();
})`);
console.log("browser image batch", JSON.stringify(result));

// Check every img currently in the document.
const dom = await ev(`(function(){
  return Array.prototype.map.call(document.images, function(im){
    return {src: im.getAttribute('src'), complete: im.complete, w: im.naturalWidth, h: im.naturalHeight, cw: im.clientWidth, ch: im.clientHeight};
  });
})()`);
console.log("dom images", JSON.stringify(dom));
console.log("network failures", JSON.stringify(failed.slice(0, 10)));
console.log("errors", JSON.stringify(await ev("window.__errs || []")));
ws.close();
