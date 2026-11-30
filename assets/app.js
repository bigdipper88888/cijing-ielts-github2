(function () {
  'use strict';

  var DATA = window.WORD_DATA;
  if (!DATA || !DATA.entries) return;

  var ENTRIES = DATA.entries;
  var CATEGORIES = DATA.categories;
  var CAT = {};
  var MAP = {};
  var KEY = 'cijing.study.v1';
  var IS_MINI = !!window.xhs;

  for (var ci = 0; ci < CATEGORIES.length; ci++) CAT[CATEGORIES[ci].id] = CATEGORIES[ci];
  for (var ei = 0; ei < ENTRIES.length; ei++) MAP[ENTRIES[ei].id] = ENTRIES[ei];

  var state = freshState();
  var stateLoaded = false;
  var pendingSave = false;
  var saveTimer = null;
  var toastTimer = null;
  var searchTimer = null;
  var voices = [];
  var storageWarned = false;

  var ui = {
    tab: 'home',
    heroId: '',
    detailId: '',
    lib: { source: 'all', cat: 'all', q: '', limit: 30 },
    quiz: { cat: 'all', questions: [], idx: 0, score: 0, answered: false, active: false, wrong: [] },
    study: null
  };

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    var list = (root || document).querySelectorAll(sel);
    return Array.prototype.slice.call(list);
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function dateKey(d) {
    var x = d || new Date();
    return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  }

  function dayDiff(a, b) {
    var pa = a.split('-'), pb = b.split('-');
    var ta = Date.UTC(+pa[0], +pa[1] - 1, +pa[2]);
    var tb = Date.UTC(+pb[0], +pb[1] - 1, +pb[2]);
    return Math.round((ta - tb) / 86400000);
  }

  function hashStr(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : (h * 16777619);
    }
    return h >>> 0;
  }

  function seededShuffle(arr, seed) {
    var out = arr.slice();
    var s = (seed >>> 0) || 1;
    for (var i = out.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      var j = s % (i + 1);
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function freshState() {
    return {
      v: 1,
      known: {},
      fav: {},
      seen: {},
      review: {},
      daily: { date: '', ids: [], done: [] },
      streak: { last: '', count: 0, best: 0 },
      quizBest: 0,
      accent: 'en-GB'
    };
  }

  function mergeState(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (saved.known && typeof saved.known === 'object') state.known = saved.known;
    if (saved.fav && typeof saved.fav === 'object') state.fav = saved.fav;
    if (saved.seen && typeof saved.seen === 'object') state.seen = saved.seen;
    if (saved.review && typeof saved.review === 'object') state.review = saved.review;
    if (saved.streak && typeof saved.streak === 'object') {
      state.streak.last = saved.streak.last || '';
      state.streak.count = Number(saved.streak.count) || 0;
      state.streak.best = Number(saved.streak.best) || 0;
    }
    if (saved.daily && typeof saved.daily === 'object' && saved.daily.date === dateKey()) {
      state.daily = {
        date: saved.daily.date,
        ids: Array.isArray(saved.daily.ids) ? saved.daily.ids : [],
        done: Array.isArray(saved.daily.done) ? saved.daily.done : []
      };
    }
    state.quizBest = Number(saved.quizBest) || 0;
    state.accent = saved.accent === 'en-US' ? 'en-US' : 'en-GB';
  }

  var Store = {
    get: function () {
      if (IS_MINI) {
        var mt = window.xhs && window.xhs.miniTool;
        if (!mt || typeof mt.getStorage !== 'function') return Promise.resolve(null);
        var p;
        try {
          p = mt.getStorage({ key: KEY });
        } catch (e) {
          return Promise.resolve(null);
        }
        return Promise.resolve(p).then(function (res) {
          if (!res || res.data == null) return null;
          try { return JSON.parse(res.data); } catch (e) { return null; }
        }, function () { return null; });
      }
      try {
        var raw = window.localStorage.getItem(KEY);
        return Promise.resolve(raw ? JSON.parse(raw) : null);
      } catch (e) {
        return Promise.resolve(null);
      }
    },
    set: function (value) {
      var raw;
      try { raw = JSON.stringify(value); } catch (e) { return Promise.resolve(false); }
      if (IS_MINI) {
        var mt = window.xhs && window.xhs.miniTool;
        if (!mt || typeof mt.setStorage !== 'function') return Promise.resolve(false);
        var p;
        try {
          p = mt.setStorage({ key: KEY, data: raw });
        } catch (e) {
          return Promise.resolve(false);
        }
        return Promise.resolve(p).then(function () { return true; }, function () { return false; });
      }
      try {
        window.localStorage.setItem(KEY, raw);
        return Promise.resolve(true);
      } catch (e) {
        return Promise.resolve(false);
      }
    }
  };

  function saveSoon() {
    if (!stateLoaded) {
      pendingSave = true;
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      Store.set(state).then(function (ok) {
        if (!ok) {
          console.log('storage unavailable');
          if (IS_MINI && !storageWarned) {
            storageWarned = true;
            toast('当前客户端无法保存进度，本次学习仍可继续');
          }
        }
      });
    }, 320);
  }

  function ensureDaily() {
    var today = dateKey();
    var d = state.daily;
    var ids = (d.ids || []).filter(function (id) { return !!MAP[id]; });
    if (d.date !== today || ids.length !== 12) {
      ids = pickDaily(today);
      state.daily = { date: today, ids: ids, done: [] };
    } else {
      d.ids = ids;
      d.done = (d.done || []).filter(function (id) { return ids.indexOf(id) !== -1; });
    }
  }

  function pickDaily(seedKey) {
    var seed = hashStr(seedKey + '|cijing');
    var words = seededShuffle(ENTRIES.filter(function (e) { return e.kind === 'word'; }), seed);
    var phrases = seededShuffle(ENTRIES.filter(function (e) { return e.kind === 'expression'; }), seed + 17);
    var idioms = seededShuffle(ENTRIES.filter(function (e) { return e.kind === 'idiom'; }), seed + 29);
    var ids = [];
    function take(pool, n) {
      for (var i = 0; i < n && i < pool.length; i++) {
        if (ids.indexOf(pool[i].id) === -1) ids.push(pool[i].id);
      }
    }
    take(words, 6);
    take(phrases, 4);
    take(idioms, 2);
    if (ids.length < 12) {
      var rest = seededShuffle(ENTRIES, seed + 41);
      for (var r = 0; r < rest.length && ids.length < 12; r++) {
        if (ids.indexOf(rest[r].id) === -1) ids.push(rest[r].id);
      }
    }
    return ids.slice(0, 12);
  }

  function dailyEntries() {
    return state.daily.ids.map(function (id) { return MAP[id]; }).filter(Boolean);
  }

  function dailyPending() {
    return state.daily.ids.filter(function (id) {
      return state.daily.done.indexOf(id) === -1;
    }).map(function (id) { return MAP[id]; }).filter(Boolean);
  }

  function isKnown(id) {
    return !!state.known[id];
  }

  function wordClass(word) {
    return String(word).length > 18 ? ' is-long' : '';
  }

  function highlight(text, word, hit) {
    var raw = String(text || '');
    if (raw.indexOf('**') !== -1) {
      var parts = raw.split('**');
      var html = '';
      for (var i = 0; i < parts.length; i++) {
        html += i % 2 ? '<mark>' + esc(parts[i]) + '</mark>' : esc(parts[i]);
      }
      return html;
    }
    var target = hit || word;
    if (!target) return esc(raw);
    var idx = raw.toLowerCase().indexOf(String(target).toLowerCase());
    if (idx === -1) return esc(raw);
    return esc(raw.slice(0, idx)) + '<mark>' + esc(raw.slice(idx, idx + String(target).length)) + '</mark>' + esc(raw.slice(idx + String(target).length));
  }

  function categoryOf(entry) {
    return CAT[entry.category] || CAT.action;
  }

  function imageFor(entry) {
    if (entry.scene) return entry.scene;
    var c = categoryOf(entry);
    return c.img;
  }

  function teaser(text, max) {
    var t = String(text || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    var cut = t.slice(0, max);
    var space = cut.lastIndexOf(' ');
    if (space > max * 0.55) cut = cut.slice(0, space);
    return cut.replace(/[,;:]$/, '') + '…';
  }

  function artStyle(entry) {
    var c = categoryOf(entry);
    return 'background:linear-gradient(145deg,' + c.color + ' 0%,#1F3B57 100%)';
  }

  function toast(message) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2100);
  }

  /* ---------------- speech ---------------- */

  function loadVoices() {
    if (!window.speechSynthesis) return;
    try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; }
  }

  function pickVoice() {
    if (!voices.length) loadVoices();
    var lang = state.accent;
    var exact = [];
    var same = [];
    for (var i = 0; i < voices.length; i++) {
      var v = voices[i];
      var vl = String(v.lang || '').replace('_', '-');
      if (vl === lang) exact.push(v);
      else if (vl.indexOf(lang.slice(0, 2)) === 0) same.push(v);
    }
    if (exact.length) {
      for (var j = 0; j < exact.length; j++) if (exact[j].localService) return exact[j];
      return exact[0];
    }
    return same[0] || null;
  }

  function speak(text) {
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      toast('当前设备不支持语音朗读，可参考音标');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var u = new window.SpeechSynthesisUtterance(String(text));
      u.lang = state.accent;
      u.rate = 0.86;
      u.pitch = 1;
      var v = pickVoice();
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch (e) {
      toast('朗读没有成功，请稍后再试');
    }
  }

  if (window.speechSynthesis) {
    loadVoices();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    } else {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  /* ---------------- header / home ---------------- */

  function renderHeader() {
    var streak = $('#streakNum');
    if (streak) streak.textContent = state.streak.count || 0;
  }

  function renderHome() {
    var daily = dailyEntries();
    var done = state.daily.done.length;
    var total = state.daily.ids.length || 12;
    var pending = dailyPending();
    var hero = pending[0] || daily[0] || ENTRIES[0];
    ui.heroId = hero.id;

    var heroImg = $('#heroImg');
    if (heroImg) {
      heroImg.src = imageFor(hero);
      heroImg.alt = hero.word + ' 的例图';
    }
    var heroWord = $('#heroWord');
    heroWord.textContent = hero.word;
    heroWord.className = 'hero-word' + wordClass(hero.word);
    $('#heroPhonetic').textContent = hero.phonetic || '';
    $('#heroCn').textContent = hero.cn;
    $('#heroLine').textContent = hero.examples.length ? '“' + teaser(hero.examples[0], 104) + '”' : '点开词卡，看看它的用法。';
    $('#heroBadge').textContent = hero.kind === 'word' ? "TODAY'S WORD" : (hero.kind === 'idiom' ? "TODAY'S IDIOM" : "TODAY'S PHRASE");

    var cta = $('#heroCta span');
    if (cta) cta.textContent = pending.length ? (done ? '继续今日学习' : '开始今日学习') : '复习今日 12 词';

    var circumference = 125.6;
    var pct = total ? Math.min(1, done / total) : 0;
    var ring = $('#ringProgress');
    if (ring) ring.setAttribute('stroke-dashoffset', String(circumference * (1 - pct)));
    $('#ringText').textContent = done + '/' + total;
    $('#dailyTitle').textContent = pending.length ? '今日 12 词' : '今日已完成';
    $('#dailySub').textContent = pending.length ? '先看图猜词，再翻面确认' : '做得很好，明天再来一组';

    $('#statMastered').textContent = Object.keys(state.known).filter(function (k) { return state.known[k]; }).length;
    $('#statFav').textContent = Object.keys(state.fav).filter(function (k) { return state.fav[k]; }).length;
    $('#statQuiz').textContent = state.quizBest;

    var grid = $('#categoryGrid');
    if (grid) {
      var html = '';
      for (var i = 0; i < CATEGORIES.length; i++) {
        var c = CATEGORIES[i];
        html += '<button class="cat-card" type="button" data-cat="' + c.id + '" aria-label="查看' + esc(c.name) + '">' +
          '<img src="' + c.img + '" alt="" loading="lazy" />' +
          '<span class="cat-card-body"><span class="cat-name">' + esc(c.name) + '</span>' +
          '<span class="cat-meta"><span class="cat-en">' + esc(c.en) + '</span><span class="cat-count">' + c.count + ' 词</span></span></span>' +
          '</button>';
      }
      grid.innerHTML = html;
    }
    renderHeader();
  }

  /* ---------------- library ---------------- */

  function buildCategoryChips() {
    var wrap = $('#categoryChips');
    if (!wrap) return;
    var html = '<button class="chip is-active" type="button" data-cat="all">全部场景</button>';
    for (var i = 0; i < CATEGORIES.length; i++) {
      html += '<button class="chip" type="button" data-cat="' + CATEGORIES[i].id + '">' + esc(CATEGORIES[i].name) + '</button>';
    }
    wrap.innerHTML = html;
  }

  function setChipActive(wrapSel, attr, value) {
    var chips = $$(wrapSel + ' .chip');
    for (var i = 0; i < chips.length; i++) {
      var v = chips[i].getAttribute(attr);
      if (v === value) chips[i].classList.add('is-active');
      else chips[i].classList.remove('is-active');
    }
  }

  function filteredEntries() {
    var q = ui.lib.q.trim().toLowerCase();
    var terms = q ? q.split(/\s+/) : [];
    return ENTRIES.filter(function (e) {
      if (ui.lib.source === 'fav' && !state.fav[e.id]) return false;
      if (ui.lib.source !== 'all' && ui.lib.source !== 'fav' && e.source !== ui.lib.source) return false;
      if (ui.lib.cat !== 'all' && e.category !== ui.lib.cat) return false;
      if (terms.length) {
        for (var i = 0; i < terms.length; i++) {
          if (e.s.indexOf(terms[i]) === -1) return false;
        }
      }
      return true;
    });
  }

  function thumbHtml(entry) {
    if (entry.scene) {
      return '<span class="word-thumb"><img src="' + entry.scene + '" alt="" loading="lazy" /></span>';
    }
    var c = categoryOf(entry);
    return '<span class="word-thumb"><span class="thumb-mark" style="background:' + c.color + '">' + esc(entry.word.charAt(0).toUpperCase()) + '</span></span>';
  }

  function wordItemHtml(entry) {
    var fav = !!state.fav[entry.id];
    var known = isKnown(entry.id);
    var learning = !known && !!state.review[entry.id];
    var dot = known ? 'done' : (learning ? 'learning' : '');
    return '<div class="word-item" data-id="' + entry.id + '" role="button" tabindex="0">' +
      thumbHtml(entry) +
      '<span class="word-main"><span class="w-row"><b>' + esc(entry.word) + '</b>' +
      (entry.phonetic ? '<span class="w-phon">' + esc(entry.phonetic) + '</span>' : '') + '</span>' +
      '<em>' + esc(entry.cn) + '</em><span class="w-tag">' + esc(entry.sourceLabel) + '</span></span>' +
      '<span class="w-side"><button class="fav-btn' + (fav ? ' is-fav' : '') + '" data-fav="' + entry.id + '" type="button" aria-label="收藏">' + (fav ? '♥' : '♡') + '</button>' +
      '<span class="mastery-dot ' + dot + '"></span></span></div>';
  }

  function renderList(reset) {
    var all = filteredEntries();
    var list = $('#wordList');
    if (reset) ui.lib.limit = 30;
    if (!all.length) {
      list.innerHTML = '';
      $('#emptyState').hidden = false;
      $('#loadMore').hidden = true;
    } else {
      $('#emptyState').hidden = true;
      var slice = all.slice(0, ui.lib.limit);
      var html = '';
      for (var i = 0; i < slice.length; i++) html += wordItemHtml(slice[i]);
      if (reset) list.innerHTML = html;
      else list.innerHTML += html;
      $('#loadMore').hidden = ui.lib.limit >= all.length;
    }
    $('#listCount').textContent = '共 ' + all.length + ' 个表达';
    $('#libraryCount').textContent = DATA.meta.total + ' 个表达，按场景与来源整理';
  }

  function renderLibrary() {
    setChipActive('#sourceChips', 'data-source', ui.lib.source);
    setChipActive('#categoryChips', 'data-cat', ui.lib.cat);
    $('#searchInput').value = ui.lib.q;
    $('#searchClear').hidden = !ui.lib.q;
    renderList(true);
  }

  /* ---------------- detail ---------------- */

  function detailExampleHtml(text, word, hit, label) {
    return '<div class="example-block">' + (label ? '<span class="example-label">' + label + '</span>' : '') + '“' + highlight(text, word, hit) + '”</div>';
  }

  function openDetail(id) {
    var e = MAP[id];
    if (!e) return;
    ui.detailId = id;
    var c = categoryOf(e);
    var fav = !!state.fav[id];
    var known = isKnown(id);
    var art = e.scene
      ? '<img src="' + e.scene + '" alt="' + esc(e.word) + ' 的例图" />'
      : '<div class="detail-art" style="' + artStyle(e) + '"><span>' + esc(e.word.charAt(0).toUpperCase()) + '</span></div>';
    var html = '<div class="detail-hero">' + art + '<span class="detail-tag">' + esc(e.tag) + '</span></div>' +
      '<div class="detail-head"><div class="detail-word-row"><h2 class="' + (wordClass(e.word) ? 'is-long' : '') + '">' + esc(e.word) + '</h2>' +
      '<button class="speak-btn dark" type="button" data-action="speak" aria-label="朗读"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 9v6h4l5 4V5L9 9H5z" fill="currentColor"/><path d="M17 8.5c1.2 1 1.2 6 0 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button></div>' +
      (e.phonetic ? '<div class="detail-phon">' + esc(e.phonetic) + ' · ' + (state.accent === 'en-US' ? '美音' : '英音') + '</div>' : '<div class="detail-phon">' + (state.accent === 'en-US' ? '美音朗读' : '英音朗读') + '</div>') +
      '<div class="detail-cn">' + esc(e.cn) + '</div>' +
      '<div class="detail-actions"><button class="primary-btn" type="button" data-action="known">' + (known ? '已掌握 ✓' : '标记为已掌握') + '</button>' +
      '<button class="fav-detail' + (fav ? ' is-fav' : '') + '" type="button" data-action="fav" aria-label="收藏">' + (fav ? '♥' : '♡') + '</button></div></div>';

    html += '<div class="detail-section"><span class="eyebrow">BAND 8 EXAMPLE</span><h3>放进句子里</h3>';
    for (var i = 0; i < e.examples.length; i++) {
      var exLabel = e.model ? (i === 0 ? (e.kind === 'idiom' ? '8 分习语模板' : '8 分模板句') : '补充例句') : '';
      html += detailExampleHtml(e.examples[i], e.word, e.hit, exLabel);
    }
    html += '</div>';

    if (e.root) {
      html += '<div class="detail-section"><span class="eyebrow">MEMORY ANCHOR</span><h3>记忆锚点</h3><div class="memory-box">' + esc(e.root) + '</div></div>';
    }
    if (e.topic) {
      html += '<div class="detail-section"><span class="eyebrow">WHEN TO USE</span><h3>使用场景</h3><div class="memory-box">' + esc(e.topic) + '</div></div>';
    }
    if (e.syn && e.syn.length) {
      html += '<div class="detail-section"><span class="eyebrow">SYNONYM SWAP</span><h3>同义替换</h3><div class="syn-chips">';
      for (var s = 0; s < e.syn.length; s++) html += '<span class="syn-chip">' + esc(e.syn[s]) + '</span>';
      html += '</div>' + (e.synNote ? '<p class="syn-note">' + esc(e.synNote) + '</p>' : '') + '</div>';
    } else if (e.synNote) {
      html += '<div class="detail-section"><span class="eyebrow">SYNONYM SWAP</span><h3>同义替换</h3><p class="syn-note">' + esc(e.synNote) + '</p></div>';
    }
    html += '<div class="detail-source"><span>ABOUT THIS CARD</span><b>' + esc(e.sourceLabel) + '</b></div>';

    $('#detailContent').innerHTML = html;
    var layer = $('#sheetLayer');
    layer.hidden = false;
    document.body.classList.add('sheet-open');
    setTimeout(function () { layer.classList.add('is-open'); }, 16);
    setTimeout(function () { $('#sheetClose').focus(); }, 360);
  }

  function closeDetail() {
    var layer = $('#sheetLayer');
    if (!layer || layer.hidden) return;
    layer.classList.remove('is-open');
    document.body.classList.remove('sheet-open');
    setTimeout(function () {
      layer.hidden = true;
      ui.detailId = '';
    }, 330);
  }

  function refreshDetailAction() {
    if (!ui.detailId) return;
    var e = MAP[ui.detailId];
    if (!e) return;
    var known = isKnown(e.id);
    var btn = $('#detailContent [data-action="known"]');
    if (btn) btn.textContent = known ? '已掌握 ✓' : '标记为已掌握';
    var fav = $('#detailContent [data-action="fav"]');
    if (fav) {
      fav.classList.toggle('is-fav', !!state.fav[e.id]);
      fav.textContent = state.fav[e.id] ? '♥' : '♡';
    }
  }

  function toggleFav(id) {
    if (state.fav[id]) delete state.fav[id];
    else state.fav[id] = true;
    saveSoon();
    refreshDetailAction();
    renderHome();
    renderProfile();
    if (ui.tab === 'library') {
      if (ui.lib.source === 'fav') renderList(true);
      else {
        var btns = $$('[data-fav="' + id + '"]');
        for (var i = 0; i < btns.length; i++) {
          btns[i].classList.toggle('is-fav', !!state.fav[id]);
          btns[i].textContent = state.fav[id] ? '♥' : '♡';
        }
      }
    }
    toast(state.fav[id] ? '已收藏' : '已取消收藏');
  }

  function markKnown(id, silent) {
    state.known[id] = true;
    state.review[id] = 'known';
    if (state.seen[id]) state.seen[id]++;
    else state.seen[id] = 1;
    if (state.daily.ids.indexOf(id) !== -1 && state.daily.done.indexOf(id) === -1) {
      state.daily.done.push(id);
    }
    touchStreak();
    saveSoon();
    refreshDetailAction();
    renderHome();
    renderProfile();
    if (ui.tab === 'library') renderList(true);
    if (!silent) toast('已标记为掌握');
  }

  /* ---------------- study ---------------- */

  function startStudy(ids, title) {
    var clean = [];
    for (var i = 0; i < ids.length; i++) {
      if (MAP[ids[i]] && clean.indexOf(ids[i]) === -1) clean.push(ids[i]);
    }
    if (!clean.length) {
      toast('这一组已经学完了');
      return;
    }
    ui.study = {
      ids: clean,
      idx: 0,
      revealed: false,
      counts: { known: 0, fuzzy: 0, unknown: 0 },
      again: [],
      title: title || '今日学习'
    };
    var layer = $('#studyLayer');
    layer.hidden = false;
    document.body.classList.add('study-open');
    renderStudy();
  }

  function closeStudy() {
    var layer = $('#studyLayer');
    if (!layer || layer.hidden) return;
    layer.hidden = true;
    document.body.classList.remove('study-open');
    ui.study = null;
    renderHome();
    renderProfile();
    if (ui.tab === 'library') renderList(true);
  }

  function studyMedia(entry) {
    if (entry.scene) {
      return '<div class="study-media"><img src="' + entry.scene + '" alt="' + esc(entry.word) + ' 的例图" /><span class="study-tag">' + esc(entry.tag) + '</span></div>';
    }
    var c = categoryOf(entry);
    return '<div class="study-media"><div class="study-art" style="' + artStyle(entry) + '">' +
      '<span class="art-initial">' + esc(entry.word.charAt(0).toUpperCase()) + '</span>' +
      '<span class="art-label">' + esc(c.en) + '</span></div><span class="study-tag">' + esc(entry.tag) + '</span></div>';
  }

  function renderStudy() {
    var s = ui.study;
    if (!s) return;
    var counter = $('#studyCounter');
    var bar = $('#studyBarFill');
    var fav = $('#studyFav');
    if (s.idx >= s.ids.length) {
      renderStudyDone();
      return;
    }
    var e = MAP[s.ids[s.idx]];
    counter.textContent = (s.idx + 1) + ' / ' + s.ids.length;
    bar.style.width = Math.round((s.idx / s.ids.length) * 100) + '%';
    fav.classList.toggle('is-fav', !!state.fav[e.id]);
    $('#studyHeartPath').setAttribute('fill', state.fav[e.id] ? 'currentColor' : 'none');

    var html = studyMedia(e) +
      '<div class="study-word"><div class="s-row"><h2 class="' + (wordClass(e.word) ? 'is-long' : '') + '">' + esc(e.word) + '</h2>' +
      '<button class="speak-btn dark" type="button" data-study-speak="' + e.id + '" aria-label="朗读">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 9v6h4l5 4V5L9 9H5z" fill="currentColor"/><path d="M17 8.5c1.2 1 1.2 6 0 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button></div>' +
      (e.phonetic ? '<div class="s-phon">' + esc(e.phonetic) + '</div>' : '') +
      '<p class="s-hint">' + (s.revealed ? (e.kind === 'word' ? '看一眼例句，再把它说出口。' : '把这句话放进一个真实场景里。') : (e.kind === 'word' ? '先看例图，回忆它的意思，再翻面确认。' : '先想一想：这句话会在什么场景里出现？')) + '</p>' +
      (s.revealed ? '' : '<div class="study-whisper"><span class="eyebrow">BEFORE YOU FLIP</span><p>先别急着看答案：用这个词，在心里造一个和你有关的句子。</p></div>');

    if (s.revealed) {
      html += '<div class="study-details"><div class="study-cn">' + esc(e.cn) + '</div>';
      if (e.model) html += '<div class="study-note"><b>8 分模板句</b> · 第一句可以整句背下来，第二句帮你回到真实语境。</div>';
      for (var i = 0; i < e.examples.length; i++) {
        html += '<div class="study-example">“' + highlight(e.examples[i], e.word, e.hit) + '”</div>';
      }
      if (e.root) html += '<div class="study-note"><b>记忆锚点</b> · ' + esc(e.root) + '</div>';
      if (e.topic) html += '<div class="study-note"><b>场景</b> · ' + esc(e.topic) + '</div>';
      if (e.syn && e.syn.length) {
        html += '<div class="study-syn">';
        for (var k = 0; k < e.syn.length; k++) html += '<span>' + esc(e.syn[k]) + '</span>';
        html += '</div>';
      }
      if (e.synNote) html += '<div class="study-note">' + esc(e.synNote) + '</div>';
      html += '<div class="study-whisper"><span class="eyebrow">MAKE IT YOURS</span><p>把 “' + esc(e.word) + '” 放进一个真实场景。说出口，再按“记住了”。</p></div>';
      html += '</div>';
    }
    html += '</div>';
    $('#studyCard').innerHTML = html;
    var actions = $('#studyActions');
    if (!s.revealed) {
      actions.innerHTML = '<button class="reveal-btn" type="button" data-mark="reveal">显示释义</button>';
    } else {
      actions.innerHTML = '<button class="mark-btn unknown" type="button" data-mark="unknown">没记住<small>等会儿再看</small></button>' +
        '<button class="mark-btn" type="button" data-mark="fuzzy">有点印象<small>还需要复习</small></button>' +
        '<button class="mark-btn known" type="button" data-mark="known">记住了<small>加入已掌握</small></button>';
    }
    $('#studyScroll').scrollTop = 0;
  }

  function renderStudyDone() {
    var s = ui.study;
    var total = s.ids.length;
    var again = s.again;
    var donePct = total ? 100 : 0;
    $('#studyCounter').textContent = '完成';
    $('#studyBarFill').style.width = donePct + '%';
    $('#studyFav').classList.remove('is-fav');
    $('#studyHeartPath').setAttribute('fill', 'none');
    var html = '<div class="study-done"><div class="done-mark">✓</div><h2>这一组，走完了</h2>' +
      '<p>' + esc(s.title) + ' 的 ' + total + ' 个表达已经过了一遍。记住的会留下，没记住的下次再见。</p>' +
      '<div class="done-stats"><div><b>' + s.counts.known + '</b><span>记住了</span></div>' +
      '<div><b>' + s.counts.fuzzy + '</b><span>有点印象</span></div>' +
      '<div><b>' + s.counts.unknown + '</b><span>没记住</span></div></div>' +
      '<div class="done-actions">' +
      (again.length ? '<button class="primary-btn" type="button" data-done-action="again">复习没记住的 ' + again.length + ' 个</button>' : '') +
      '<button class="ghost-btn" type="button" data-done-action="home">回到今日</button></div></div>';
    $('#studyCard').innerHTML = html;
    $('#studyActions').innerHTML = '';
  }

  function markStudy(kind) {
    var s = ui.study;
    if (!s) return;
    var id = s.ids[s.idx];
    var e = MAP[id];
    if (!e) return;
    if (kind === 'known') {
      state.known[id] = true;
      s.counts.known++;
    } else {
      delete state.known[id];
      if (kind === 'fuzzy') s.counts.fuzzy++;
      else s.counts.unknown++;
      if (s.again.indexOf(id) === -1) s.again.push(id);
    }
    state.review[id] = kind;
    state.seen[id] = (state.seen[id] || 0) + 1;
    if (state.daily.ids.indexOf(id) !== -1 && state.daily.done.indexOf(id) === -1) {
      state.daily.done.push(id);
      if (state.daily.done.length === state.daily.ids.length) toast('今日 12 词完成，做得很好');
    }
    touchStreak();
    saveSoon();
    s.idx++;
    s.revealed = false;
    renderStudy();
  }

  function touchStreak() {
    var today = dateKey();
    if (state.streak.last === today) return;
    if (state.streak.last && dayDiff(today, state.streak.last) === 1) state.streak.count++;
    else state.streak.count = 1;
    state.streak.last = today;
    if (state.streak.count > state.streak.best) state.streak.best = state.streak.count;
    renderHeader();
  }

  /* ---------------- quiz ---------------- */

  function buildQuizCategoryChips() {
    var wrap = $('#quizCategoryChips');
    if (!wrap) return;
    var html = '<button class="chip is-active" type="button" data-quiz-cat="all">全部</button>';
    for (var i = 0; i < CATEGORIES.length; i++) {
      html += '<button class="chip" type="button" data-quiz-cat="' + CATEGORIES[i].id + '">' + esc(CATEGORIES[i].name) + '</button>';
    }
    wrap.innerHTML = html;
  }

  function renderQuizStart() {
    var best = $('#quizBest');
    if (best) best.innerHTML = state.quizBest + '<small>/10</small>';
    setChipActive('#quizCategoryChips', 'data-quiz-cat', ui.quiz.cat);
  }

  function pickQuizEntries(cat) {
    var pool = cat === 'all' ? ENTRIES.slice() : ENTRIES.filter(function (e) { return e.category === cat; });
    if (pool.length < 4) pool = ENTRIES.slice();
    var picked = [];
    function take(list, n) {
      for (var i = 0; i < list.length && picked.length < 10 && n > 0; i++) {
        if (picked.indexOf(list[i]) === -1) {
          picked.push(list[i]);
          n--;
        }
      }
    }
    if (cat === 'all') {
      take(seededShuffle(pool.filter(function (e) { return e.kind === 'word'; }), Date.now()), 4);
      take(seededShuffle(pool.filter(function (e) { return e.kind === 'expression'; }), Date.now() + 7), 3);
      take(seededShuffle(pool.filter(function (e) { return e.kind === 'idiom'; }), Date.now() + 13), 3);
    }
    var rest = seededShuffle(pool, Date.now() + 17);
    take(rest, 10);
    return picked;
  }

  function makeQuestions(cat) {
    var pool = cat === 'all' ? ENTRIES : ENTRIES.filter(function (e) { return e.category === cat; });
    if (pool.length < 4) pool = ENTRIES;
    var picked = pickQuizEntries(cat);
    var questions = [];
    for (var i = 0; i < picked.length; i++) {
      var e = picked[i];
      var mode = i % 2 === 0 ? 'en2cn' : 'cn2en';
      var attr = mode === 'en2cn' ? 'cn' : 'word';
      var answer = e[attr];
      var seen = {};
      seen[answer] = true;
      var distractors = [];
      var candidates = seededShuffle(pool, Date.now() + i * 31);
      for (var c = 0; c < candidates.length && distractors.length < 3; c++) {
        var v = candidates[c][attr];
        if (candidates[c].id !== e.id && !seen[v]) {
          seen[v] = true;
          distractors.push(v);
        }
      }
      if (distractors.length < 3) {
        var extra = seededShuffle(ENTRIES, Date.now() + i * 53);
        for (var x = 0; x < extra.length && distractors.length < 3; x++) {
          var vv = extra[x][attr];
          if (!seen[vv]) {
            seen[vv] = true;
            distractors.push(vv);
          }
        }
      }
      var options = seededShuffle([answer].concat(distractors), Date.now() + i * 71);
      questions.push({ entry: e, mode: mode, answer: answer, options: options });
    }
    return questions;
  }

  function startQuiz() {
    ui.quiz.questions = makeQuestions(ui.quiz.cat);
    ui.quiz.idx = 0;
    ui.quiz.score = 0;
    ui.quiz.answered = false;
    ui.quiz.active = true;
    ui.quiz.wrong = [];
    $('#quizStart').hidden = true;
    $('#quizResult').hidden = true;
    $('#quizPlay').hidden = false;
    renderQuestion();
    window.scrollTo(0, 0);
  }

  function renderQuestion() {
    var q = ui.quiz.questions[ui.quiz.idx];
    if (!q) return finishQuiz();
    ui.quiz.answered = false;
    var e = q.entry;
    $('#quizProgressText').textContent = '第 ' + (ui.quiz.idx + 1) + ' / 10 题';
    $('#quizBarFill').style.width = Math.round((ui.quiz.idx / 10) * 100) + '%';
    $('#quizPrompt').textContent = q.mode === 'en2cn' ? '选择最接近的中文含义' : '选择对应的英文表达';
    var w = $('#quizWord');
    w.textContent = q.mode === 'en2cn' ? e.word : e.cn;
    w.className = wordClass(w.textContent) ? 'is-long' : '';
    $('#quizPhonetic').textContent = q.mode === 'en2cn' ? (e.phonetic || '') : '';
    var speakBtn = $('#quizSpeak');
    if (q.mode === 'en2cn') {
      speakBtn.hidden = false;
    } else {
      speakBtn.hidden = true;
    }
    var html = '';
    for (var i = 0; i < q.options.length; i++) {
      html += '<button class="option-btn" type="button" data-option="' + i + '">' +
        '<span class="opt-letter">' + String.fromCharCode(65 + i) + '</span><span>' + esc(q.options[i]) + '</span></button>';
    }
    $('#quizOptions').innerHTML = html;
    $('#quizFeedback').hidden = true;
  }

  function answerQuiz(index) {
    if (ui.quiz.answered) return;
    var q = ui.quiz.questions[ui.quiz.idx];
    if (!q) return;
    ui.quiz.answered = true;
    var chosen = q.options[index];
    var correct = chosen === q.answer;
    var btns = $$('#quizOptions .option-btn');
    for (var i = 0; i < btns.length; i++) {
      var val = q.options[i];
      if (val === q.answer) btns[i].classList.add('is-correct');
      else if (i === index) btns[i].classList.add('is-wrong');
      else btns[i].classList.add('is-dim');
      btns[i].disabled = true;
    }
    if (correct) {
      ui.quiz.score++;
      $('#feedbackTitle').textContent = '对了';
    } else {
      ui.quiz.wrong.push(q.entry);
      $('#feedbackTitle').textContent = '再记一次';
    }
    var ex = q.entry.examples.length ? q.entry.examples[0].replace(/\*\*/g, '') : '';
    $('#feedbackText').textContent = q.entry.word + ' · ' + q.entry.cn + (ex ? ' — ' + ex : '');
    $('#quizFeedback').hidden = false;
    $('#nextQuestion').textContent = ui.quiz.idx === 9 ? '查看结果 →' : '下一题 →';
    $('#quizBarFill').style.width = Math.round(((ui.quiz.idx + 1) / 10) * 100) + '%';
  }

  function nextQuestion() {
    if (!ui.quiz.answered) return;
    if (ui.quiz.idx >= 9) {
      finishQuiz();
      return;
    }
    ui.quiz.idx++;
    renderQuestion();
  }

  function finishQuiz() {
    ui.quiz.active = false;
    $('#quizPlay').hidden = true;
    $('#quizResult').hidden = false;
    var score = ui.quiz.score;
    $('#resultScore').textContent = score;
    if (score > state.quizBest) state.quizBest = score;
    saveSoon();
    var title = score >= 9 ? '几乎是母语者的语感' : (score >= 7 ? '已经很稳了' : (score >= 5 ? '再靠近一点' : '先把例图记住'));
    $('#resultTitle').textContent = title;
    $('#resultText').textContent = score >= 9 ? '这组词已经被你拿下了。去词库里看看收藏，顺手复习一遍。' :
      (score >= 7 ? '只差一点点。错题里往往藏着最值得再看一眼的表达。' :
        (score >= 5 ? '记住画面，再记词义，会比硬背更牢。再来一组试试。' :
          '别急，先回到今日学习，把例图和例句连起来。'));
    var wrong = ui.quiz.wrong;
    var list = $('#wrongList');
    if (wrong.length) {
      var html = '';
      for (var i = 0; i < wrong.length; i++) {
        html += '<div class="wrong-row"><b>' + esc(wrong[i].word) + '</b><span>' + esc(wrong[i].cn) + '</span></div>';
      }
      list.innerHTML = html;
      $('#reviewWrong').hidden = false;
    } else {
      list.innerHTML = '';
      $('#reviewWrong').hidden = true;
    }
    renderQuizStart();
    renderHome();
  }

  function quitQuiz() {
    if (!ui.quiz.active) {
      showQuizStart();
      return;
    }
    if (!window.confirm('退出本次测验？当前进度不会保留。')) return;
    ui.quiz.active = false;
    showQuizStart();
  }

  function showQuizStart() {
    $('#quizStart').hidden = false;
    $('#quizPlay').hidden = true;
    $('#quizResult').hidden = true;
    renderQuizStart();
  }

  /* ---------------- profile ---------------- */

  function renderProfile() {
    var total = ENTRIES.length;
    var known = Object.keys(state.known).filter(function (k) { return state.known[k]; }).length;
    var fav = Object.keys(state.fav).filter(function (k) { return state.fav[k]; }).length;
    var pct = total ? Math.round((known / total) * 100) : 0;
    $('#profileKnown').textContent = known;
    $('#profileFav').textContent = fav;
    $('#profileStreak').textContent = state.streak.count || 0;
    $('#profileQuiz').textContent = state.quizBest;
    $('#masteryPct').textContent = pct + '%';
    var ring = $('#masteryRing');
    if (ring) ring.setAttribute('stroke-dashoffset', String(188.5 * (1 - pct / 100)));
    var segmented = $$('#accentSwitch button');
    for (var i = 0; i < segmented.length; i++) {
      segmented[i].classList.toggle('is-active', segmented[i].getAttribute('data-lang') === state.accent);
    }
  }

  /* ---------------- navigation ---------------- */

  function switchTab(name) {
    ui.tab = name;
    var screens = $$('.screen');
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle('is-active', screens[i].getAttribute('data-screen') === name);
    }
    var tabs = $$('.tab');
    for (var j = 0; j < tabs.length; j++) {
      tabs[j].classList.toggle('is-active', tabs[j].getAttribute('data-tab') === name);
    }
    if (name === 'library') renderLibrary();
    if (name === 'quiz') renderQuizStart();
    if (name === 'profile') renderProfile();
    window.scrollTo(0, 0);
  }

  /* ---------------- bind ---------------- */

  function bindEvents() {
    // Never leave a browser broken-image icon inside the card layout.
    document.addEventListener('error', function (ev) {
      var img = ev.target;
      if (!img || img.tagName !== 'IMG' || img.getAttribute('data-img-fallback') === '1') return;
      img.setAttribute('data-img-fallback', '1');
      img.style.display = 'none';
      if (img.parentNode && img.parentNode.classList) img.parentNode.classList.add('img-missing');
    }, true);

    $('#brandHome').addEventListener('click', function () { switchTab('home'); });
    $('#topSearch').addEventListener('click', function () {
      switchTab('library');
      setTimeout(function () { $('#searchInput').focus(); }, 120);
    });
    $('#allWords').addEventListener('click', function () {
      ui.lib = { source: 'all', cat: 'all', q: '', limit: 30 };
      switchTab('library');
    });

    var tabs = $$('.tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        switchTab(this.getAttribute('data-tab'));
      });
    }

    $('#heroSpeak').addEventListener('click', function () {
      if (ui.heroId) speak(MAP[ui.heroId].word);
    });
    $('#heroCard').addEventListener('click', function (ev) {
      if (ev.target.closest('button')) return;
      if (ui.heroId) openDetail(ui.heroId);
    });
    $('#heroCta').addEventListener('click', function () {
      var ids = dailyPending().map(function (e) { return e.id; });
      if (!ids.length) ids = state.daily.ids.slice();
      startStudy(ids, '今日 12 词');
    });
    $('#dailyReview').addEventListener('click', function () {
      var ids = dailyPending().map(function (e) { return e.id; });
      if (!ids.length) ids = state.daily.ids.slice();
      startStudy(ids, '今日 12 词');
    });

    $('#categoryGrid').addEventListener('click', function (ev) {
      var card = ev.target.closest('[data-cat]');
      if (!card) return;
      ui.lib.source = 'all';
      ui.lib.cat = card.getAttribute('data-cat');
      ui.lib.q = '';
      ui.lib.limit = 30;
      switchTab('library');
    });

    $('#sourceChips').addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-source]');
      if (!chip) return;
      ui.lib.source = chip.getAttribute('data-source');
      renderList(true);
      setChipActive('#sourceChips', 'data-source', ui.lib.source);
    });

    $('#categoryChips').addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-cat]');
      if (!chip) return;
      ui.lib.cat = chip.getAttribute('data-cat');
      renderList(true);
      setChipActive('#categoryChips', 'data-cat', ui.lib.cat);
    });

    $('#searchInput').addEventListener('input', function () {
      var val = this.value;
      $('#searchClear').hidden = !val;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        ui.lib.q = val;
        renderList(true);
      }, 140);
    });
    $('#searchClear').addEventListener('click', function () {
      $('#searchInput').value = '';
      ui.lib.q = '';
      $('#searchClear').hidden = true;
      renderList(true);
      $('#searchInput').focus();
    });
    $('#loadMore').addEventListener('click', function () {
      ui.lib.limit += 30;
      renderList(false);
    });
    $('#resetFilters').addEventListener('click', function () {
      ui.lib = { source: 'all', cat: 'all', q: '', limit: 30 };
      renderLibrary();
    });

    $('#wordList').addEventListener('click', function (ev) {
      var fav = ev.target.closest('[data-fav]');
      if (fav) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleFav(fav.getAttribute('data-fav'));
        return;
      }
      var item = ev.target.closest('[data-id]');
      if (item) openDetail(item.getAttribute('data-id'));
    });
    $('#wordList').addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ' && ev.keyCode !== 13 && ev.keyCode !== 32) return;
      if (ev.target.closest('[data-fav]')) return;
      var item = ev.target.closest('[data-id]');
      if (!item) return;
      ev.preventDefault();
      openDetail(item.getAttribute('data-id'));
    });

    $('#sheetClose').addEventListener('click', closeDetail);
    $('#sheetBackdrop').addEventListener('click', closeDetail);
    $('#detailContent').addEventListener('click', function (ev) {
      var action = ev.target.closest('[data-action]');
      if (!action || !ui.detailId) return;
      var act = action.getAttribute('data-action');
      if (act === 'speak') speak(MAP[ui.detailId].word);
      if (act === 'fav') toggleFav(ui.detailId);
      if (act === 'known') {
        markKnown(ui.detailId);
        refreshDetailAction();
      }
    });

    $('#studyClose').addEventListener('click', closeStudy);
    $('#studyFav').addEventListener('click', function () {
      if (!ui.study || ui.study.idx >= ui.study.ids.length) return;
      toggleFav(ui.study.ids[ui.study.idx]);
      var e = MAP[ui.study.ids[ui.study.idx]];
      $('#studyFav').classList.toggle('is-fav', !!state.fav[e.id]);
      $('#studyHeartPath').setAttribute('fill', state.fav[e.id] ? 'currentColor' : 'none');
    });
    $('#studyActions').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-mark]');
      if (!btn || !ui.study) return;
      var mark = btn.getAttribute('data-mark');
      if (mark === 'reveal') {
        ui.study.revealed = true;
        renderStudy();
      } else {
        markStudy(mark);
      }
    });
    $('#studyCard').addEventListener('click', function (ev) {
      var speakBtn = ev.target.closest('[data-study-speak]');
      if (speakBtn) {
        speak(MAP[speakBtn.getAttribute('data-study-speak')].word);
        return;
      }
      var doneBtn = ev.target.closest('[data-done-action]');
      if (!doneBtn) return;
      var act = doneBtn.getAttribute('data-done-action');
      if (act === 'again' && ui.study) {
        var ids = ui.study.again.slice();
        startStudy(ids, '错词重练');
      }
      if (act === 'home') closeStudy();
    });

    $('#startQuiz').addEventListener('click', startQuiz);
    $('#quizCategoryChips').addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-quiz-cat]');
      if (!chip) return;
      ui.quiz.cat = chip.getAttribute('data-quiz-cat');
      setChipActive('#quizCategoryChips', 'data-quiz-cat', ui.quiz.cat);
    });
    $('#quizOptions').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-option]');
      if (!btn) return;
      answerQuiz(parseInt(btn.getAttribute('data-option'), 10));
    });
    $('#nextQuestion').addEventListener('click', nextQuestion);
    $('#quitQuiz').addEventListener('click', quitQuiz);
    $('#retryQuiz').addEventListener('click', startQuiz);
    $('#reviewWrong').addEventListener('click', function () {
      var ids = ui.quiz.wrong.map(function (e) { return e.id; });
      startStudy(ids, '错题复习');
    });
    $('#quizSpeak').addEventListener('click', function () {
      var q = ui.quiz.questions[ui.quiz.idx];
      if (q && q.mode === 'en2cn') speak(q.entry.word);
    });

    $('#accentSwitch').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-lang]');
      if (!btn) return;
      state.accent = btn.getAttribute('data-lang');
      saveSoon();
      renderProfile();
      toast(state.accent === 'en-US' ? '已切换到美音' : '已切换到英音');
    });

    $('#goFav').addEventListener('click', function () {
      ui.lib = { source: 'fav', cat: 'all', q: '', limit: 30 };
      switchTab('library');
    });
    $('#goUnmastered').addEventListener('click', function () {
      var ids = ENTRIES.filter(function (e) {
        return !isKnown(e.id) && (state.review[e.id] || state.seen[e.id]);
      }).map(function (e) { return e.id; });
      if (!ids.length) {
        toast('还没有待复习的词，先去学一组');
        return;
      }
      startStudy(ids, '还没掌握');
    });
    $('#resetProgress').addEventListener('click', function () {
      if (!window.confirm('确定要清空所有学习记录吗？这个操作不能撤销。')) return;
      state = freshState();
      ensureDaily();
      saveSoon();
      renderHome();
      renderProfile();
      renderQuizStart();
      if (ui.tab === 'library') renderList(true);
      toast('学习记录已清空');
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.keyCode === 27) {
        if (!$('#sheetLayer').hidden) closeDetail();
        else if (!$('#studyLayer').hidden) closeStudy();
      }
    });
  }

  /* ---------------- boot ---------------- */

  function init() {
    buildCategoryChips();
    buildQuizCategoryChips();
    bindEvents();
    ensureDaily();
    renderHome();
    renderProfile();
    renderQuizStart();
    Store.get().then(function (saved) {
      if (saved) mergeState(saved);
      ensureDaily();
      stateLoaded = true;
      renderHome();
      renderProfile();
      renderQuizStart();
      if (ui.tab === 'library') renderList(true);
      if (pendingSave) {
        pendingSave = false;
        saveSoon();
      }
    }, function () {
      stateLoaded = true;
    });
  }

  init();
})();
