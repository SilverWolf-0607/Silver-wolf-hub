(function () {
  "use strict";

  var OWNER = "SilverWolf-0607";
  var REPO = "Silver-wolf-hub";
  var BRANCH = "main";

  var CATS = {
    android: { label: "安卓应用", icon: "🤖" },
    windows: { label: "电脑程序", icon: "💻" },
    materials: { label: "资料", icon: "📄" }
  };

  var state = { items: [], cat: "all", query: "", sort: "name" };

  var $ = function (id) { return document.getElementById(id); };
  var grid = $("grid"), tabs = $("tabs"), empty = $("empty"), foot = $("foot");

  function classify(p) {
    var base = p.split("/").pop();
    if (base === ".gitkeep" || base === ".gitignore" || /^readme\.md$/i.test(base)) return null;
    if (p.indexOf("apps/android/") === 0) return "android";
    if (p.indexOf("apps/windows/") === 0) return "windows";
    if (p.indexOf("materials/") === 0) return "materials";
    return null;
  }

  function baseName(p) { return p.split("/").pop(); }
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

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function counts() {
    var c = { all: state.items.length };
    state.items.forEach(function (it) { c[it.category] = (c[it.category] || 0) + 1; });
    return c;
  }

  function renderTabs() {
    var c = counts();
    var html = '<button class="tab' + (state.cat === "all" ? " active" : "") + '" data-cat="all">全部<span class="n">' + c.all + "</span></button>";
    Object.keys(CATS).forEach(function (k) {
      html += '<button class="tab' + (state.cat === k ? " active" : "") + '" data-cat="' + k + '">' +
        CATS[k].icon + " " + CATS[k].label + '<span class="n">' + (c[k] || 0) + "</span></button>";
    });
    tabs.innerHTML = html;
  }

  function filtered() {
    var q = state.query.trim().toLowerCase();
    var arr = state.items.filter(function (it) {
      if (state.cat !== "all" && it.category !== state.cat) return false;
      if (!q) return true;
      return (it.name + " " + it.desc + " " + it.path).toLowerCase().indexOf(q) !== -1;
    });
    arr.sort(function (a, b) {
      if (state.sort === "size") return (b.size || 0) - (a.size || 0);
      return a.name.localeCompare(b.name, "zh-Hans-CN");
    });
    return arr;
  }

  function render() {
    var arr = filtered();
    grid.innerHTML = arr.map(function (it) {
      var meta = CATS[it.category];
      return '<article class="card">' +
        '<div class="card-head">' +
          '<div class="icon ' + it.category + '" aria-hidden="true">' + meta.icon + "</div>" +
          '<div class="card-title"><b>' + esc(it.name) + "</b><span>" + esc(meta.label) + " · " + esc(baseName(it.path)) + "</span></div>" +
        "</div>" +
        '<div class="desc">' + esc(it.desc || "") + "</div>" +
        '<div class="meta">' +
          '<span class="size">' + fmtSize(it.size) + "</span>" +
          '<a class="dl" href="' + dlUrl(it.path) + '" target="_blank" rel="noopener">下载</a>' +
        "</div>" +
      "</article>";
    }).join("");
    empty.hidden = arr.length > 0;
    grid.style.display = arr.length ? "" : "none";
    foot.textContent = "共 " + state.items.length + " 个文件 · 点击下载直接保存文件 · 数据来源 GitHub 仓库";
  }

  function setItems(items) {
    state.items = items;
    renderTabs();
    render();
  }

  tabs.addEventListener("click", function (e) {
    var t = e.target.closest(".tab");
    if (!t) return;
    state.cat = t.getAttribute("data-cat");
    renderTabs();
    render();
  });

  $("search").addEventListener("input", function (e) {
    state.query = e.target.value;
    render();
  });

  $("sort").addEventListener("change", function (e) {
    state.sort = e.target.value;
    render();
  });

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

  function refreshFromApi() {
    return fetch("https://api.github.com/repos/" + OWNER + "/" + REPO + "/git/trees/" + BRANCH + "?recursive=1")
      .then(function (r) { if (!r.ok) throw new Error("api " + r.status); return r.json(); })
      .then(function (d) {
        var old = {};
        state.items.forEach(function (it) { old[it.path] = it; });
        var fresh = [];
        (d.tree || []).forEach(function (t) {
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

  setItems([]);
  loadManifest().then(setItems).catch(function () { /* 用 API 兜底 */ }).then(function () {
    return refreshFromApi();
  }).then(function (fresh) {
    if (fresh && fresh.length) setItems(fresh);
  }).catch(function () { /* 保留 manifest 数据 */ });
})();
