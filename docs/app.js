(function () {
  "use strict";

  var OWNER = "SilverWolf-0607";
  var REPO = "Silver-wolf-hub";
  var BRANCH = "main";

  var ICON = {
    android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.6 9.48l1.84-3.18a.5.5 0 0 0-.87-.5l-1.86 3.2A10.9 10.9 0 0 0 12 8.5c-1.7 0-3.3.36-4.71 1L5.43 6.3a.5.5 0 1 0-.87.5L6.4 9.48A6.5 6.5 0 0 0 3 15h18a6.5 6.5 0 0 0-3.4-5.52zM8 12.5a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8zm8 0a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8z"/></svg>',
    windows: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 3H3a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1Zm-2 14H5V6h14v11Z"/></svg>',
    materials: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm-1 7V3.5L18.5 9H13Z"/></svg>'
  };

  var CATS = {
    android: { label: "安卓应用", emoji: "🤖" },
    windows: { label: "电脑程序", emoji: "💻" },
    materials: { label: "资料", emoji: "📄" }
  };

  var DL_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M11 3h2v10.2l3.6-3.6L18 11l-6 6-6-6 1.4-1.4L11 13.2V3ZM5 19h14v2H5v-2Z"/></svg>';

  var $ = function (id) { return document.getElementById(id); };
  var grid = $("grid"), skeleton = $("skeleton"), chips = $("chips"), empty = $("empty");
  var toastEl = $("toast"), dialog = $("detail"), installBtn = $("installBtn");
  var searchInput = $("search"), sortSel = $("sort");
  var reduceMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduced = reduceMQ.matches;

  var installs = {};
  try { installs = JSON.parse(localStorage.getItem("swhub.installs") || "{}") || {}; } catch (e) { installs = {}; }
  var state = { items: [], cat: "all", query: "", sort: "name", installs: installs, active: null };
  function saveInstalls() { try { localStorage.setItem("swhub.installs", JSON.stringify(state.installs)); } catch (e) {} }

  if (document.startViewTransition) document.documentElement.classList.add("has-vt");

  /* ---------- helpers ---------- */
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function baseName(p) { return p.split("/").pop(); }
  function classify(p) {
    var b = baseName(p);
    if (b === ".gitkeep" || b === ".gitignore" || /^readme\.md$/i.test(b)) return null;
    if (p.indexOf("apps/android/") === 0) return "android";
    if (p.indexOf("apps/windows/") === 0) return "windows";
    if (p.indexOf("materials/") === 0) return "materials";
    return null;
  }
  function titleFor(p, cat) {
    var b = baseName(p);
    return cat === "materials" ? b : b.replace(/\.[^.]+$/, "");
  }
  function fmtSize(n) {
    if (!n && n !== 0) return "";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB";
    return (n / 1073741824).toFixed(2) + " GB";
  }
  function dlUrl(p) {
    return "https://github.com/" + OWNER + "/" + REPO + "/raw/" + BRANCH + "/" +
      p.split("/").map(encodeURIComponent).join("/");
  }
  function mockFor(item) {
    var h = hash(item.path);
    var rating = 4.2 + (h % 9) / 10;            // 4.2 – 5.0
    var downloads = 900 + (h % 48000);           // 模拟下载量
    return { rating: Math.min(5, rating), downloads: downloads };
  }
  function fmtCount(n) {
    return n >= 10000 ? (n / 10000).toFixed(1) + "万" : String(n);
  }
  function fallbackDesc(item) {
    return CATS[item.category].label + " · 来自 Silver-wolf-hub";
  }

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  /* ---------- sound (Web Audio 合成，无外部音频文件) ---------- */
  var SOUND_KEY = "swhub.sound";
  var soundOn = true;
  try { soundOn = localStorage.getItem(SOUND_KEY) !== "off"; } catch (e) {}
  var audioCtx = null;

  function audio() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }
  function tone(freq, dur, opts) {
    var ctx = audio();
    if (!ctx) return;
    opts = opts || {};
    var t0 = ctx.currentTime + (opts.delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = opts.type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(opts.gain || 0.04, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }
  var sfx = {
    tap: function () { tone(720, 0.06, { gain: 0.025 }); },
    chip: function () { tone(540, 0.09, { gain: 0.03, to: 760 }); },
    open: function () { tone(440, 0.16, { gain: 0.03, to: 620 }); },
    close: function () { tone(520, 0.12, { gain: 0.025, to: 340 }); },
    success: function () {
      tone(660, 0.12, { gain: 0.035 });
      tone(880, 0.14, { gain: 0.035, delay: 0.09 });
      tone(1320, 0.2, { gain: 0.025, delay: 0.18 });
    },
    download: function () { tone(600, 0.1, { gain: 0.028, to: 900 }); }
  };

  function setupSound() {
    var btn = $("soundToggle");
    if (!btn) return;
    function paint() {
      btn.setAttribute("aria-pressed", soundOn ? "true" : "false");
      btn.setAttribute("aria-label", soundOn ? "音效开启，点击关闭" : "音效关闭，点击开启");
      btn.setAttribute("title", soundOn ? "音效：开" : "音效：关");
    }
    paint();
    btn.addEventListener("click", function () {
      soundOn = !soundOn;
      try { localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off"); } catch (e) {}
      paint();
      if (soundOn) sfx.success();
    });
  }

  /* ---------- ripple + sound feedback ---------- */
  document.addEventListener("pointerdown", function (e) {
    var hit = e.target.closest ? e.target.closest(".chip, .btn-download, .card-open, .ghost-btn, .install, button, a") : null;
    if (hit) {
      if (hit.classList.contains("chip")) sfx.chip();
      else if (hit.classList.contains("btn-download")) sfx.download();
      else if (hit.classList.contains("card-open") || hit.classList.contains("detail-close") || hit.id === "soundToggle") { /* 由各自逻辑处理 */ }
      else sfx.tap();
    }
    if (reduced) return;
    var t = e.target.closest(".chip, .btn-download, .ghost-btn, .install, .card-open");
    if (!t) return;
    var r = t.getBoundingClientRect();
    var size = Math.max(r.width, r.height) * 1.1;
    var s = document.createElement("span");
    s.className = "ripple";
    s.style.width = s.style.height = size + "px";
    s.style.left = (e.clientX - r.left - size / 2) + "px";
    s.style.top = (e.clientY - r.top - size / 2) + "px";
    t.appendChild(s);
    setTimeout(function () { s.remove(); }, 600);
  });

  /* ---------- skeleton ---------- */
  function renderSkeleton() {
    if (!grid) return;
    var html = "";
    for (var i = 0; i < 6; i++) {
      html += '<div class="skeleton-card">' +
        '<div style="display:flex;gap:12px;align-items:center"><div class="sk sk-icon"></div>' +
        '<div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk sk-title"></div><div class="sk sk-line short"></div></div></div>' +
        '<div class="sk sk-line"></div><div class="sk sk-line short"></div>' +
        '<div class="sk sk-btn"></div></div>';
    }
    // 骨架屏直接画进网格容器：数据到达后 render() 会整体覆盖，不会留下独立节点
    grid.innerHTML = html;
  }

  /* ---------- chips ---------- */
  function counts() {
    var c = { all: state.items.length };
    state.items.forEach(function (it) { c[it.category] = (c[it.category] || 0) + 1; });
    return c;
  }
  function renderChips() {
    if (!chips) return;
    var c = counts();
    var html = '<button class="chip" role="tab" type="button" data-cat="all" aria-selected="' +
      (state.cat === "all") + '">全部<span class="n">' + c.all + "</span></button>";
    Object.keys(CATS).forEach(function (k) {
      html += '<button class="chip" role="tab" type="button" data-cat="' + k + '" aria-selected="' +
        (state.cat === k) + '"><span class="ic" aria-hidden="true">' + CATS[k].emoji + "</span>" +
        CATS[k].label + '<span class="n">' + (c[k] || 0) + "</span></button>";
    });
    chips.innerHTML = html;
  }

  /* ---------- grid ---------- */
  function cardHtml(it, i) {
    var m = mockFor(it);
    return '<article class="card enter" data-id="' + esc(it.path) + '" style="--i:' + Math.min(i, 10) + '">' +
      '<button class="card-open" type="button" data-open="' + esc(it.path) + '" aria-label="查看 ' + esc(it.name) + ' 详情">' +
        '<span class="card-head">' +
          '<span class="app-icon ' + it.category + '">' + ICON[it.category] + "</span>" +
          '<span class="card-info">' +
            '<span class="card-title">' + esc(it.name) + "</span>" +
            '<span class="card-meta">' + esc(CATS[it.category].label) + " · " + fmtSize(it.size) + "</span>" +
          "</span>" +
        "</span>" +
        '<span class="card-desc">' + esc(it.desc || fallbackDesc(it)) + "</span>" +
      "</button>" +
      '<div class="card-foot">' +
        '<span class="card-rating" aria-label="评分 ' + m.rating.toFixed(1) + '"><span aria-hidden="true">★</span> <b>' + m.rating.toFixed(1) + "</b></span>" +
        '<a class="btn-download" href="' + dlUrl(it.path) + '" target="_blank" rel="noopener" aria-label="下载 ' + esc(it.name) + '">' + DL_ICON + "下载</a>" +
      "</div>" +
    "</article>";
  }

  function filtered() {
    var q = state.query.trim().toLowerCase();
    var arr = state.items.filter(function (it) {
      if (state.cat !== "all" && it.category !== state.cat) return false;
      if (!q) return true;
      return (it.name + " " + (it.desc || "") + " " + it.path).toLowerCase().indexOf(q) !== -1;
    });
    arr.sort(function (a, b) {
      if (state.sort === "size") return (b.size || 0) - (a.size || 0);
      return a.name.localeCompare(b.name, "zh-Hans-CN");
    });
    return arr;
  }

  function render(opts) {
    opts = opts || {};
    var animate = opts.animate !== false && !reduced;
    var first = {};
    if (!opts.fresh && grid && !reduced) {
      Array.prototype.forEach.call(grid.children, function (c) {
        first[c.getAttribute("data-id")] = c.getBoundingClientRect();
      });
    }
    var arr = filtered();
    if (!grid) return;
    grid.innerHTML = arr.map(function (it, i) {
      var html = cardHtml(it, i);
      return animate ? html : html.replace("card enter", "card");
    }).join("");
    // FLIP for cards that already existed
    if (!reduced) {
      Array.prototype.forEach.call(grid.children, function (c) {
        var prev = first[c.getAttribute("data-id")];
        if (!prev) return;
        var now = c.getBoundingClientRect();
        var dx = prev.left - now.left, dy = prev.top - now.top;
        if (dx || dy) {
          c.animate(
            [{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }],
            { duration: 320, easing: "cubic-bezier(0.2,0,0,1)" }
          );
        }
      });
    }
    grid.style.display = arr.length ? "" : "none";
    if (empty) empty.hidden = arr.length > 0;
    var sr = $("srStatus");
    if (sr) sr.textContent = "已显示 " + arr.length + " 项内容";
  }

  /* ---------- data ---------- */
  function loadManifest() {
    return fetch("manifest.json", { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("manifest " + r.status);
      return r.json();
    }).then(function (m) {
      return (m.items || []).map(function (it) {
        return { path: it.path, name: it.name, desc: it.desc || "", category: it.category, size: it.size || 0 };
      });
    });
  }

  var TREE_CACHE = "swhub.tree.v1";
  function refreshFromApi() {
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem(TREE_CACHE) || "null"); } catch (e) { cached = null; }
    var treeP;
    if (cached && cached.t && Date.now() - cached.t < 600000 && cached.tree) {
      treeP = Promise.resolve(cached.tree);
    } else {
      treeP = fetch("https://api.github.com/repos/" + OWNER + "/" + REPO + "/git/trees/" + BRANCH + "?recursive=1")
        .then(function (r) { if (!r.ok) throw new Error("api " + r.status); return r.json(); })
        .then(function (d) {
          var slim = (d.tree || []).map(function (t) { return { type: t.type, path: t.path, size: t.size || 0 }; });
          try { sessionStorage.setItem(TREE_CACHE, JSON.stringify({ t: Date.now(), tree: slim })); } catch (e) {}
          return slim;
        });
    }
    return treeP.then(function (tree) {
      var old = {};
      state.items.forEach(function (it) { old[it.path] = it; });
      var fresh = [];
      tree.forEach(function (t) {
        if (t.type !== "blob") return;
        var cat = classify(t.path);
        if (!cat) return;
        var prev = old[t.path];
        fresh.push(prev
          ? { path: t.path, name: prev.name, desc: prev.desc, category: cat, size: t.size || 0 }
          : { path: t.path, name: titleFor(t.path, cat), desc: "", category: cat, size: t.size || 0 });
      });
      return fresh;
    });
  }

  /* ---------- stats count-up ---------- */
  function animateNumber(el, to, duration, decimals) {
    if (!el) return;
    if (reduced) { el.textContent = decimals ? to.toFixed(decimals) : Math.round(to); return; }
    var from = 0;
    var start = performance.now();
    var dur = duration || 900;
    function tick(now) {
      var p = Math.min(1, (now - start) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      var v = from + (to - from) * e;
      el.textContent = decimals ? v.toFixed(decimals) : Math.round(v);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function animateStats() {
    var apps = state.items.filter(function (i) { return i.category !== "materials"; }).length;
    var mats = state.items.filter(function (i) { return i.category === "materials"; }).length;
    var mb = state.items.reduce(function (s, i) { return s + (i.size || 0); }, 0) / 1048576;
    animateNumber($("statApps"), apps, 800);
    animateNumber($("statMaterials"), mats, 800);
    animateNumber($("statSize"), mb, 900, mb < 10 ? 1 : 0);
  }

  /* ---------- reveal + count-up observers ---------- */
  var revealIO = null;
  function setupReveal() {
    var els = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
    if (reduced || !("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("in"); });
      return;
    }
    revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var idx = els.indexOf(en.target);
        en.target.style.transitionDelay = Math.min(idx % 4, 3) * 70 + "ms";
        en.target.classList.add("in");
        revealIO.unobserve(en.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (el) { revealIO.observe(el); });
  }

  /* ---------- story pinned narrative ---------- */
  function setupStory() {
    var steps = Array.prototype.slice.call(document.querySelectorAll(".story-step"));
    var slides = Array.prototype.slice.call(document.querySelectorAll(".story-slide"));
    var stage = document.querySelector(".story-stage");
    var wrap = document.querySelector(".story-steps");
    if (!steps.length) return;
    var current = 0;
    function activate(step) {
      if (!step) return;
      var s = parseInt(step.getAttribute("data-step"), 10);
      if (s === current && step.classList.contains("is-active")) return;
      current = s;
      steps.forEach(function (el) { el.classList.toggle("is-active", el === step); });
      slides.forEach(function (el) { el.classList.toggle("is-active", parseInt(el.getAttribute("data-step"), 10) === s); });
      if (stage) stage.setAttribute("data-step", String(s));
    }
    steps.forEach(function (el) { el.addEventListener("click", function () { activate(el); }); });

    var mobileMQ = window.matchMedia("(max-width: 860px)");
    if ("IntersectionObserver" in window && !mobileMQ.matches) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) activate(en.target); });
      }, { rootMargin: "-45% 0px -45% 0px", threshold: 0 });
      steps.forEach(function (el) { io.observe(el); });
    }
    if (wrap) {
      var raf = null;
      wrap.addEventListener("scroll", function () {
        if (!mobileMQ.matches || raf) return;
        raf = requestAnimationFrame(function () {
          raf = null;
          var base = wrap.getBoundingClientRect().left;
          var best = null, bestD = Infinity;
          steps.forEach(function (el) {
            var d = Math.abs(el.getBoundingClientRect().left - base);
            if (d < bestD) { bestD = d; best = el; }
          });
          activate(best);
        });
      }, { passive: true });
    }
  }

  /* ---------- scroll progress + appbar ---------- */
  function setupScroll() {
    var bar = $("scrollBar"), appbar = $("appbar");
    var ticking = false;
    function update() {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (bar) bar.style.transform = "scaleX(" + p + ")";
      if (appbar) appbar.classList.toggle("is-scrolled", window.scrollY > 8);
    }
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }, { passive: true });
    update();
  }

  /* ---------- nav active state ---------- */
  function setupNav() {
    var sections = ["top", "featured", "apps"].map($).filter(Boolean);
    function setActive(id) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-bnav]"), function (a) {
        var on = a.getAttribute("href") === "#" + id;
        a.classList.toggle("active", on);
        if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
      Array.prototype.forEach.call(document.querySelectorAll(".topnav a"), function (a) {
        var on = a.getAttribute("href") === "#" + id;
        if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      });
    }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) setActive(en.target.id); });
      }, { rootMargin: "-40% 0px -55% 0px", threshold: 0 });
      sections.forEach(function (s) { io.observe(s); });
    }
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[data-filter]");
      if (!a) return;
      setCategory(a.getAttribute("data-filter"));
    });
  }

  function setCategory(cat) {
    state.cat = cat;
    renderChips();
    render();
  }

  /* ---------- detail dialog ---------- */
  var lastTrigger = null;
  var shotIndex = 0;

  function ratingOf(it) { return mockFor(it).rating; }

  function fillDetail(it) {
    var m = mockFor(it);
    var cat = CATS[it.category];
    $("dIcon").className = "app-icon detail-icon " + it.category;
    $("dIcon").innerHTML = ICON[it.category];
    $("dCat").textContent = cat.label;
    $("dTitle").textContent = it.name;
    $("dSub").textContent = baseName(it.path);
    $("dSize").textContent = fmtSize(it.size);
    $("dDownloads").textContent = fmtCount(m.downloads) + " 次下载";
    $("dRating").dataset.target = m.rating.toFixed(1);
    $("dRating").textContent = "0";
    $("dDesc").textContent = it.desc || fallbackDesc(it);
    var facts = [
      ["分类", cat.label],
      ["文件大小", fmtSize(it.size)],
      ["文件名", baseName(it.path)],
      ["来源", "GitHub 仓库"]
    ];
    $("dFacts").innerHTML = facts.map(function (f) {
      return "<li><span>" + esc(f[0]) + "</span><b>" + esc(f[1]) + "</b></li>";
    }).join("");
    var dl = $("dDownload");
    dl.href = dlUrl(it.path);
    dl.innerHTML = DL_ICON + (it.category === "materials" ? "下载文件" : "下载安装包");

    // install state
    var installed = !!state.installs[it.path];
    installBtn.dataset.state = installed ? "installed" : "idle";
    installBtn.removeAttribute("aria-busy");
    installBtn.style.removeProperty("--p");
    installBtn.querySelector(".install-label").textContent =
      installed ? "打开" : (it.category === "materials" ? "获取" : "安装");
    installBtn.setAttribute("aria-label", installed ? "打开 " + it.name : (it.category === "materials" ? "获取 " : "安装 ") + it.name);

    // screenshots
    var labels = it.category === "materials" ? ["说明", "内容", "安装"] : ["首页", "功能", "设置"];
    var track = $("shotsTrack");
    track.innerHTML = labels.map(function (label, i) {
      return '<div class="shot s' + i + '" role="img" aria-label="' + esc(it.name) + " 预览 " + (i + 1) + '：' + esc(label) + '">' +
        '<div class="shot-glyph">' + cat.emoji + "</div>" +
        '<div class="shot-title">' + esc(label) + "</div>" +
        '<div class="shot-lines"><i></i><i></i><i></i></div>' +
      "</div>";
    }).join("");
    track.scrollLeft = 0;
    shotIndex = 0;
    renderDots();
  }

  function renderDots() {
    var track = $("shotsTrack");
    var dots = $("shotDots");
    if (!track || !dots) return;
    var n = track.children.length;
    var html = "";
    for (var i = 0; i < n; i++) html += '<span class="dot' + (i === shotIndex ? " on" : "") + '"></span>';
    dots.innerHTML = html;
  }

  function setupCarousel() {
    var track = $("shotsTrack");
    if (!track || track.dataset.bound) return;
    track.dataset.bound = "1";
    var raf = null;
    track.addEventListener("scroll", function () {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        var first = track.children[0];
        if (!first) return;
        var step = first.getBoundingClientRect().width + 12;
        var idx = Math.min(track.children.length - 1, Math.round(track.scrollLeft / step));
        if (idx !== shotIndex) { shotIndex = idx; renderDots(); }
      });
    }, { passive: true });
    function go(dir) {
      var first = track.children[0];
      if (!first) return;
      var step = first.getBoundingClientRect().width + 12;
      track.scrollBy({ left: dir * step, behavior: reduced ? "auto" : "smooth" });
    }
    $("prevShot").addEventListener("click", function () { go(-1); });
    $("nextShot").addEventListener("click", function () { go(1); });
    track.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    });
  }

  function animateRating() {
    var el = $("dRating");
    if (!el) return;
    var target = parseFloat(el.dataset.target || "0");
    animateNumber(el, target, 600, 1);
  }

  function findItem(path) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].path === path) return state.items[i];
    return null;
  }

  function openDetail(it, trigger, opts) {
    opts = opts || {};
    state.active = it;
    if (trigger) lastTrigger = trigger;
    else if (!opts.fromHistory) lastTrigger = document.activeElement;
    fillDetail(it);
    $("dIcon").style.viewTransitionName = "app-icon";
    $("dTitle").style.viewTransitionName = "app-title";
    var card = trigger && trigger.closest ? trigger.closest(".card") : null;
    var oldIcon = card ? card.querySelector(".app-icon") : null;
    var oldTitle = card ? card.querySelector(".card-title") : null;
    if (oldIcon) oldIcon.style.viewTransitionName = "app-icon";
    if (oldTitle) oldTitle.style.viewTransitionName = "app-title";

    function show() {
      if (oldIcon) oldIcon.style.viewTransitionName = "";
      if (oldTitle) oldTitle.style.viewTransitionName = "";
      if (!dialog.open) dialog.showModal();
    }

    if (document.startViewTransition && !reduced && !dialog.open) {
      document.startViewTransition(show);
    } else {
      show();
    }
    sfx.open();
    if (!opts.fromHistory) {
      try {
        var url = new URL(window.location.href);
        url.searchParams.set("app", it.path);
        window.history.pushState({ app: it.path, fromList: true }, "", url.toString());
      } catch (e) {}
    }
    setupCarousel();
    window.setTimeout(animateRating, 60);
  }

  function closeDetail(opts) {
    opts = opts || {};
    if (!dialog.open) return;
    sfx.close();
    function finishClose() {
      if (dialog.open) dialog.close();
      if (opts.fromHistory) return;
      var st = window.history.state;
      if (st && st.app) {
        if (st.fromList) {
          window.history.back();
        } else {
          try {
            var url = new URL(window.location.href);
            url.searchParams.delete("app");
            window.history.replaceState({}, "", url.toString());
          } catch (e) {}
        }
      }
    }
    if (reduced) { finishClose(); return; }
    dialog.classList.add("closing");
    setTimeout(function () {
      dialog.classList.remove("closing");
      finishClose();
    }, 170);
  }

  /* ---------- events ---------- */
  grid.addEventListener("click", function (e) {
    var open = e.target.closest("[data-open]");
    if (open) {
      var it = state.items.filter(function (i) { return i.path === open.getAttribute("data-open"); })[0];
      if (it) openDetail(it, open);
    }
  });

  chips.addEventListener("click", function (e) {
    var t = e.target.closest(".chip");
    if (!t) return;
    var cat = t.getAttribute("data-cat");
    if (cat === state.cat) return;
    state.cat = cat;
    renderChips();
    render();
  });

  searchInput.addEventListener("input", function () {
    state.query = searchInput.value;
    render({ animate: false });
  });

  sortSel.addEventListener("change", function () {
    state.sort = sortSel.value;
    render();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  var clearBtn = $("clearFilter");
  if (clearBtn) clearBtn.addEventListener("click", function () {
    state.query = ""; state.cat = "all";
    searchInput.value = "";
    renderChips();
    render();
  });

  $("detailClose").addEventListener("click", closeDetail);
  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) closeDetail(); // click on backdrop
  });
  dialog.addEventListener("cancel", function (e) {
    if (reduced) return;
    e.preventDefault();
    closeDetail();
  });
  dialog.addEventListener("close", function () {
    state.active = null;
    $("dIcon").style.viewTransitionName = "";
    $("dTitle").style.viewTransitionName = "";
    if (lastTrigger && lastTrigger.focus) lastTrigger.focus({ preventScroll: true });
  });

  installBtn.addEventListener("click", function () {
    var it = state.active;
    if (!it) return;
    if (installBtn.dataset.state === "installed") {
      window.open(dlUrl(it.path), "_blank", "noopener");
      return;
    }
    if (installBtn.dataset.state === "installing") return;

    var label = installBtn.querySelector(".install-label");
    function finish() {
      state.installs[it.path] = true;
      saveInstalls();
      sfx.success();
      installBtn.dataset.state = "installed";
      installBtn.removeAttribute("aria-busy");
      installBtn.style.removeProperty("--p");
      label.textContent = "打开";
      installBtn.setAttribute("aria-label", "打开 " + it.name);
      toast("已安装 " + it.name);
    }
    if (reduced) { finish(); return; }

    installBtn.dataset.state = "installing";
    installBtn.setAttribute("aria-busy", "true");
    var dur = 2000 + (hash(it.path) % 800);
    var start = performance.now();
    function tick(now) {
      var p = Math.min(1, (now - start) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      installBtn.style.setProperty("--p", e.toFixed(3));
      label.textContent = "安装中 " + Math.round(e * 100) + "%";
      if (p < 1) requestAnimationFrame(tick); else finish();
    }
    requestAnimationFrame(tick);
  });

  /* ---------- magnetic tilt (desktop only) ---------- */
  function setupTilt() {
    if (reduced) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    var raf = null;
    grid.addEventListener("pointermove", function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        var card = e.target.closest ? e.target.closest(".card") : null;
        var active = grid.querySelectorAll(".card.tilting");
        Array.prototype.forEach.call(active, function (c) {
          if (c !== card) {
            c.classList.remove("tilting");
            c.style.removeProperty("--rx");
            c.style.removeProperty("--ry");
          }
        });
        if (!card) return;
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        card.classList.add("tilting");
        card.style.setProperty("--ry", (px * 4).toFixed(2) + "deg");
        card.style.setProperty("--rx", (-py * 4).toFixed(2) + "deg");
      });
    });
    grid.addEventListener("pointerleave", function () {
      Array.prototype.forEach.call(grid.querySelectorAll(".card.tilting"), function (c) {
        c.classList.remove("tilting");
        c.style.removeProperty("--rx");
        c.style.removeProperty("--ry");
      });
    });
  }

  window.addEventListener("popstate", function (e) {
    var path = e.state && e.state.app;
    if (path) {
      var it = findItem(path);
      if (it) { openDetail(it, null, { fromHistory: true }); return; }
    }
    if (dialog.open) closeDetail({ fromHistory: true });
  });

  /* ---------- theme ---------- */
  var THEME_KEY = "swhub.theme";
  function applyTheme(mode) {
    var root = document.documentElement;
    var btn = $("themeToggle");
    if (mode === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", mode);
    if (btn) {
      var cur = mode === "auto" ? "跟随系统" : (mode === "dark" ? "深色" : "浅色");
      btn.setAttribute("aria-label", "切换主题（当前：" + cur + "）");
      btn.setAttribute("title", "主题：" + cur);
    }
  }
  function setupTheme() {
    var saved = "auto";
    try { saved = localStorage.getItem(THEME_KEY) || "auto"; } catch (e) {}
    if (["light", "dark", "auto"].indexOf(saved) < 0) saved = "auto";
    applyTheme(saved);
    var btn = $("themeToggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") || "auto";
      var next = cur === "auto" ? "light" : (cur === "light" ? "dark" : "auto");
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      applyTheme(next);
      toast("主题：" + (next === "auto" ? "跟随系统" : next === "dark" ? "深色" : "浅色"));
    });
  }

  reduceMQ.addEventListener && reduceMQ.addEventListener("change", function (e) { reduced = e.matches; });

  /* ---------- boot ---------- */
  renderSkeleton();
  setupTheme();
  setupSound();
  setupReveal();
  setupStory();
  setupScroll();
  setupNav();
  setupTilt();

  var bootTime = performance.now();
  loadManifest().then(function (items) {
    if (items.length) state.items = items;
    return refreshFromApi().then(function (fresh) {
      if (fresh && fresh.length) state.items = fresh;
    }).catch(function () { /* 保留 manifest 数据 */ });
  }).catch(function () {
    return refreshFromApi().then(function (fresh) { if (fresh) state.items = fresh; }).catch(function () {});
  }).then(function () {
    var wait = Math.max(0, 320 - (performance.now() - bootTime));
    setTimeout(function () {
      if (skeleton) { skeleton.hidden = true; if (skeleton.parentNode) skeleton.parentNode.removeChild(skeleton); }
      renderChips();
      render({ fresh: true });
      animateStats();
      var deep = null;
      try { deep = new URL(window.location.href).searchParams.get("app"); } catch (e) {}
      if (deep) {
        var dit = findItem(deep);
        if (dit) {
          try { window.history.replaceState({ app: dit.path }, "", window.location.href); } catch (e) {}
          openDetail(dit, null, { fromHistory: true });
        }
      }
    }, wait);
  });
})();
