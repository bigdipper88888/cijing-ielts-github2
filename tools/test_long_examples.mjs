import http from "node:http";
import fs from "node:fs";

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
const wait = ms => new Promise(r => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }

await send("Page.enable");
await send("Runtime.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Network.clearBrowserCache");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1600);
assert(await ev("window.WORD_DATA.entries.find(e=>e.id==='r001').examples[0].length > 100"), "r001 long sentence in data");
assert(await ev("window.WORD_DATA.entries.find(e=>e.id==='r001').examples.length === 2"), "r001 keeps original as second example");

await ev("document.querySelector('#heroCard').click()");
await wait(500);
const block = await ev("document.querySelector('.example-block').textContent");
assert(block.split(/\s+/).length > 25, "detail long sentence is long");
assert(await ev("document.querySelectorAll('#detailContent .example-block').length >= 2"), "detail shows two examples");
assert(await ev("!!document.querySelector('#detailContent .example-block mark')"), "long example highlights target");
await ev("document.querySelector('#sheetClose').click()");
await wait(400);

// Idiom long example
await ev("document.querySelector('[data-tab=library]').click()");
await wait(300);
await ev("var i=document.querySelector('#searchInput'); i.value='a double-edged sword'; i.dispatchEvent(new Event('input',{bubbles:true}));");
await wait(300);
await ev("document.querySelector('#wordList .word-item').click()");
await wait(500);
assert(await ev("document.querySelectorAll('#detailContent .example-block').length === 3"), "idiom has long + 2 original examples");
assert(await ev("document.querySelector('#detailContent .example-block').textContent.split(/\\s+/).length > 30"), "idiom long sentence");

const data = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync("docs/preview-detail-long.png", Buffer.from(data.data, "base64"));
console.log("LONG EXAMPLES OK");
console.log("errors", JSON.stringify(await ev("window.__errs || []")));
ws.close();
