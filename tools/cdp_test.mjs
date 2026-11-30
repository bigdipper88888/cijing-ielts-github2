import http from "node:http";
import fs from "node:fs";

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
if (!target) throw new Error("page target not found: " + JSON.stringify(targets.map(t => [t.type, t.url])));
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

async function evaluate(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}

await send("Page.enable");
await send("Runtime.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: "window.__errs=[];window.addEventListener('error',function(e){window.__errs.push('ERR: '+e.message)});window.addEventListener('unhandledrejection',function(e){window.__errs.push('REJ: '+(e.reason&&e.reason.message||e.reason))});"
});
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await new Promise((r) => setTimeout(r, 1800));

const mode = process.argv[2] || "home";
const shots = {
  home: async () => {
    await evaluate("window.scrollTo(0,0)");
    await new Promise((r) => setTimeout(r, 400));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-home.png", Buffer.from(data.data, "base64"));
  },
  library: async () => {
    await evaluate("document.querySelector('[data-tab=library]').click()");
    await new Promise((r) => setTimeout(r, 600));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-library.png", Buffer.from(data.data, "base64"));
  },
  detail: async () => {
    await evaluate("document.querySelector('[data-tab=library]').click()");
    await new Promise((r) => setTimeout(r, 500));
    await evaluate("document.querySelector('#wordList [data-id]').click()");
    await new Promise((r) => setTimeout(r, 700));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-detail.png", Buffer.from(data.data, "base64"));
  },
  study: async () => {
    await evaluate("document.querySelector('#heroCta').click()");
    await new Promise((r) => setTimeout(r, 700));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-study.png", Buffer.from(data.data, "base64"));
  },
  reveal: async () => {
    await evaluate("document.querySelector('#heroCta').click()");
    await new Promise((r) => setTimeout(r, 500));
    await evaluate("document.querySelector('[data-mark=reveal]').click()");
    await new Promise((r) => setTimeout(r, 600));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-reveal.png", Buffer.from(data.data, "base64"));
  },
  quiz: async () => {
    await evaluate("document.querySelector('[data-tab=quiz]').click()");
    await new Promise((r) => setTimeout(r, 400));
    await evaluate("document.querySelector('#startQuiz').click()");
    await new Promise((r) => setTimeout(r, 600));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-quiz.png", Buffer.from(data.data, "base64"));
  },
  desktop: async () => {
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await new Promise((r) => setTimeout(r, 500));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-desktop.png", Buffer.from(data.data, "base64"));
  },
  profile: async () => {
    await evaluate("document.querySelector('[data-tab=profile]').click()");
    await new Promise((r) => setTimeout(r, 600));
    const data = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync("tools/build/shot-profile.png", Buffer.from(data.data, "base64"));
  },
};

await shots[mode]();
const errs = await evaluate("window.__errs || []");
console.log("mode", mode, "errors", JSON.stringify(errs));
ws.close();
