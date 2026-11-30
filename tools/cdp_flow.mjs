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
if (!target) throw new Error("page target not found");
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
async function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }

await send("Page.enable");
await send("Runtime.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: "window.__errs=[];window.addEventListener('error',function(e){window.__errs.push('ERR: '+e.message)});window.addEventListener('unhandledrejection',function(e){window.__errs.push('REJ: '+(e.reason&&e.reason.message||e.reason))});"
});
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await ev("localStorage.clear()");
await send("Page.navigate", { url: "http://127.0.0.1:8765/index.html" });
await wait(1600);

assert(await ev("window.WORD_DATA.meta.total === 516"), "516 entries");
assert(await ev("document.querySelectorAll('#categoryGrid .cat-card').length === 9"), "9 categories");
assert(await ev("document.querySelector('#heroWord').textContent.length > 0"), "hero word");

// Daily study
await ev("document.querySelector('#heroCta').click()");
await wait(400);
assert(await ev("!document.querySelector('#studyLayer').hidden"), "study opens");
assert(await ev("document.querySelector('#studyCounter').textContent.indexOf('1 /') === 0"), "study counter starts at 1");
await ev("document.querySelector('[data-mark=reveal]').click()");
await wait(250);
assert(await ev("!!document.querySelector('.study-cn')"), "meaning revealed");
assert(await ev("document.querySelectorAll('.mark-btn').length === 3"), "three mark buttons");

// Mark all 12 as known
for (let i = 0; i < 12; i++) {
  await ev("document.querySelector('[data-mark=known]').click()");
  await wait(90);
  if (i < 11) {
    assert(await ev("!!document.querySelector('[data-mark=reveal]')"), "next card front " + i);
    await ev("document.querySelector('[data-mark=reveal]').click()");
    await wait(70);
  }
}
await wait(350);
assert(await ev("!!document.querySelector('.study-done')"), "study done screen");
assert(await ev("document.querySelector('#studyCounter').textContent === '完成'"), "counter complete");
await ev("document.querySelector('[data-done-action=home]').click()");
await wait(350);
assert(await ev("document.querySelector('#ringText').textContent === '12/12'"), "daily ring 12/12");
assert(await ev("document.querySelector('#streakNum').textContent === '1'"), "streak 1");

// Search
await ev("document.querySelector('[data-tab=library]').click()");
await wait(250);
await ev("var i=document.querySelector('#searchInput'); i.value='chandelier'; i.dispatchEvent(new Event('input',{bubbles:true}));");
await wait(300);
assert(await ev("document.querySelectorAll('#wordList .word-item').length === 1"), "search returns 1");
await ev("document.querySelector('#wordList .word-item').click()");
await wait(500);
assert(await ev("!document.querySelector('#sheetLayer').hidden"), "detail opens");
assert(await ev("document.querySelector('.detail-word-row h2').textContent === 'chandelier'"), "detail word");
assert(await ev("document.querySelectorAll('.syn-chip').length > 0"), "synonyms shown");
await ev("document.querySelector('#sheetClose').click()");
await wait(420);

// Quiz
await ev("document.querySelector('[data-tab=quiz]').click()");
await wait(250);
await ev("document.querySelector('#startQuiz').click()");
await wait(250);
assert(await ev("!document.querySelector('#quizPlay').hidden"), "quiz starts");
for (let i = 0; i < 10; i++) {
  await ev("document.querySelector('#quizOptions .option-btn').click()");
  await wait(80);
  assert(await ev("!document.querySelector('#quizFeedback').hidden"), "feedback " + i);
  await ev("document.querySelector('#nextQuestion').click()");
  await wait(100);
}
await wait(250);
assert(await ev("!document.querySelector('#quizResult').hidden"), "quiz result");
assert(await ev("document.querySelector('#resultScore').textContent !== ''"), "score shown");

// Profile
await ev("document.querySelector('[data-tab=profile]').click()");
await wait(250);
assert(await ev("document.querySelector('#profileKnown').textContent === '12'"), "profile known 12");
assert(await ev("document.querySelector('#profileStreak').textContent === '1'"), "profile streak 1");

const errs = await ev("window.__errs");
console.log("FLOW OK");
console.log("errors:", JSON.stringify(errs));
ws.close();
