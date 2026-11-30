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
  source: `
    window.__mockStore = {};
    window.__setCalls = 0;
    window.__getCalls = 0;
    window.__localSet = 0;
    window.__errs = [];
    window.addEventListener('error', function(e){ window.__errs.push('ERR: ' + e.message); });
    window.xhs = {
      miniTool: {
        getStorage: function (o) {
          window.__getCalls++;
          return Promise.resolve({ errMsg: 'getStorage:ok', data: window.__mockStore[o.key] || null });
        },
        setStorage: function (o) {
          window.__setCalls++;
          window.__mockStore[o.key] = o.data;
          return Promise.resolve({ errMsg: 'setStorage:ok' });
        }
      }
    };
    try {
      var origSet = window.localStorage.setItem.bind(window.localStorage);
      window.localStorage.setItem = function () {
        window.__localSet++;
        return origSet.apply(null, arguments);
      };
    } catch (e) {}
  `
});
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html?mini=1" });
await wait(1500);
assert(await ev("!!window.xhs && !!window.xhs.miniTool"), "xhs mock present");
assert(await ev("document.querySelector('#ringText').textContent === '0/12'"), "fresh daily");
await ev("document.querySelector('#heroCta').click()");
await wait(300);
await ev("document.querySelector('[data-mark=reveal]').click()");
await wait(150);
await ev("document.querySelector('[data-mark=known]').click()");
await wait(650);
assert(await ev("window.__setCalls > 0"), "setStorage called");
assert(await ev("window.__localSet === 0"), "localStorage not used in mini");
assert(await ev("window.__getCalls > 0"), "getStorage called");
assert(await ev("Object.keys(window.__mockStore).length === 1"), "one storage key");
const raw = await ev("window.__mockStore[Object.keys(window.__mockStore)[0]]");
const saved = JSON.parse(raw);
assert(saved.known && Object.keys(saved.known).length === 1, "known persisted");
const errs = await ev("window.__errs");
console.log("MINI OK", { setCalls: await ev("window.__setCalls"), getCalls: await ev("window.__getCalls"), localSet: await ev("window.__localSet"), errors: errs });
ws.close();
