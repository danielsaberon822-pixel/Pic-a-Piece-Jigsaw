(function () {
  var N = 6, big = false, paths = [], master = null, src = null, img = "";
  var slots = [], tray = [], selPos = -1, hint = false, els = [], hoverPos = -1, pieceURL = "", cache = [];
  var moves = 0, secs = 0, timer = null, sel = null, done = false;
  var $ = function (i) { return document.getElementById(i) };
  var board = $("board"), trayEl = $("tray"), view = $("view"), ctx = view.getContext("2d");
  var MASTER = 1600, BIG_FROM = 9;

  /* ---------- picture ---------- */
  function sample() {
    var c = document.createElement("canvas"); c.width = c.height = MASTER; var x = c.getContext("2d");
    x.scale(MASTER / 600, MASTER / 600);
    var g = x.createLinearGradient(0, 0, 0, 600); g.addColorStop(0, "#5ec8ff"); g.addColorStop(.6, "#ffd9a0"); g.addColorStop(1, "#ffb3c7");
    x.fillStyle = g; x.fillRect(0, 0, 600, 600);
    x.fillStyle = "#ffe14d"; x.beginPath(); x.arc(450, 150, 70, 0, 7); x.fill();
    x.fillStyle = "#fff";[[120, 110], [260, 70], [330, 160]].forEach(function (p) { x.beginPath(); x.arc(p[0], p[1], 34, 0, 7); x.arc(p[0] + 36, p[1] + 8, 28, 0, 7); x.arc(p[0] - 34, p[1] + 10, 26, 0, 7); x.fill() });
    x.fillStyle = "#7c4dff"; x.beginPath(); x.moveTo(0, 420); x.quadraticCurveTo(150, 250, 320, 400); x.quadraticCurveTo(450, 300, 600, 420); x.lineTo(600, 600); x.lineTo(0, 600); x.fill();
    x.fillStyle = "#12b5a6"; x.beginPath(); x.moveTo(0, 490); x.quadraticCurveTo(200, 380, 380, 480); x.quadraticCurveTo(500, 430, 600, 480); x.lineTo(600, 600); x.lineTo(0, 600); x.fill();
    x.fillStyle = "#ff5c8a"; x.fillRect(90, 420, 90, 80); x.beginPath(); x.moveTo(80, 420); x.lineTo(135, 365); x.lineTo(190, 420); x.fill();
    x.fillStyle = "#ffb703"; x.fillRect(120, 455, 30, 45);
    x.fillStyle = "#2b2350"; for (var i = 0; i < 5; i++) { x.beginPath(); x.arc(300 + i * 55, 540 + (i % 2) * 14, 12, 0, 7); x.fill() }
    return c;
  }
  function setMaster(c, cb) {
    master = c;
    var t = document.createElement("canvas"); t.width = t.height = 600;
    t.getContext("2d").drawImage(c, 0, 0, 600, 600);
    img = t.toDataURL("image/jpeg", .9);
    c.toBlob(function (b) {
      if (pieceURL) URL.revokeObjectURL(pieceURL);
      pieceURL = URL.createObjectURL(b); if (cb) cb();
    }, "image/jpeg", .9);
  }
  function fromFile(f) {
    var im = new Image();
    im.onload = function () {
      var s = Math.min(im.width, im.height), c = document.createElement("canvas"); c.width = c.height = MASTER;
      c.getContext("2d").drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, MASTER, MASTER);
      URL.revokeObjectURL(im.src); setMaster(c, start);
    };
    im.src = URL.createObjectURL(f);
  }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t } return a }
  function range(n) { var a = []; for (var i = 0; i < n; i++)a.push(i); return a }

  /* ---------- shared game state ---------- */
  function start() {
    N = +$("size").value; big = N >= BIG_FROM;
    moves = 0; secs = 0; sel = null; selPos = -1; hoverPos = -1; done = false; hint = false; $("hint").classList.remove("on");
    clearInterval(timer); timer = null;
    $("thumb").src = img; $("refbig").src = img; setRef(false); $("win").classList.remove("show");
    $("game").classList.toggle("big", big); document.body.classList.toggle("big", big);
    board.hidden = big; view.hidden = !big; $("zoom").hidden = !big; $("bigtip").hidden = !big;
    board.innerHTML = ""; trayEl.innerHTML = "";
    genEdges(); cache = []; els = [];
    var ids = range(N * N);
    slots = ids.map(function () { return -1 });
    tray = shuffled(ids);
    if (tray.every(function (v, i) { return v === i })) tray = shuffled(ids);
    trayEl.style.setProperty("--ts", (big ? (N <= 10 ? 46 : 34) : (N <= 3 ? 72 : 60)) + "px");
    if (big) {
      paths = ids.map(function (i) { return new Path2D(piecePath(i)) });
      var P = Math.floor(MASTER / N); src = document.createElement("canvas"); src.width = src.height = N * P;
      src.getContext("2d").drawImage(master, 0, 0, N * P, N * P);
      fitView();
    }
    refresh();
  }
  function tick() { secs++; showTime() }
  function showTime() { var m = Math.floor(secs / 60), s = secs % 60; $("time").textContent = m + ":" + (s < 10 ? "0" : "") + s }
  function begin() { if (!timer && !done) timer = setInterval(tick, 1000) }
  function hud() {
    var c = slots.filter(function (p, i) { return p === i }).length, t = N * N;
    $("moves").textContent = moves; showTime();
    $("prog").textContent = (big && t > 400 ? (c / t * 100).toFixed(1) : Math.round(c / t * 100)) + "%";
  }
  function win() {
    done = true; clearInterval(timer); timer = null; selPos = -1;
    var m = Math.floor(secs / 60), s = secs % 60;
    $("winMsg").textContent = "You finished in " + m + ":" + (s < 10 ? "0" : "") + s + " with " + moves.toLocaleString() + " moves.";
    $("win").classList.add("show");
  }

  /* ---------- small puzzles: jigsaw-shaped pieces (DOM) ---------- */
  var H = [], V = [];
  function rnd() { return Math.random() < .5 ? 1 : -1 }
  function genEdges() { H = []; V = []; for (var r = 0; r < N; r++) { H[r] = []; V[r] = []; for (var c = 0; c < N; c++) { H[r][c] = r < N - 1 ? rnd() : 0; V[r][c] = c < N - 1 ? rnd() : 0 } } }
  var CV = [[.42, 0, .40, .06, .38, .10], [.34, .20, .42, .26, .50, .26], [.58, .26, .66, .20, .62, .10], [.60, .06, .58, 0, .64, 0]];
  function edge(x0, y0, ex, ey, s) {
    function pt(t, u) { return (x0 + t * ex + u * s * ey).toFixed(3) + " " + (y0 + t * ey - u * s * ex).toFixed(3) }
    if (!s) return "L" + (x0 + ex) + " " + (y0 + ey) + " ";
    return "L" + pt(.36, 0) + " " + CV.map(function (c) { return "C" + pt(c[0], c[1]) + " " + pt(c[2], c[3]) + " " + pt(c[4], c[5]) }).join(" ") + " L" + pt(1, 0) + " ";
  }
  /* collisions: a tab that pokes into a neighbour that has no matching notch (or out of the frame) turns red */
  var RECTS = [[-.3, -.4, 1.6, .39], [1.01, -.3, .39, 1.6], [-.3, 1.01, 1.6, .39], [-.4, -.3, .39, 1.6]];
  var RED = "rgba(255,40,60,.78)";
  function signs(id) { var r = Math.floor(id / N), c = id % N; return [r > 0 ? -H[r - 1][c] : 0, V[r][c], H[r][c], c > 0 ? -V[r][c - 1] : 0] }
  function clash(pos) {
    var id = slots[pos], x = pos % N, y = Math.floor(pos / N), sg = signs(id), out = [];
    var dx = [0, 1, 0, -1], dy = [-1, 0, 1, 0], opp = [2, 3, 0, 1];
    for (var d = 0; d < 4; d++) {
      if (sg[d] !== 1) continue;
      var nx = x + dx[d], ny = y + dy[d];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) { out.push(d); continue }
      var nid = slots[ny * N + nx];
      if (nid >= 0 && signs(nid)[opp[d]] !== -1) out.push(d);
    }
    return out;
  }
  function piecePath(id) {
    var r = Math.floor(id / N), c = id % N;
    var top = r > 0 ? -H[r - 1][c] : 0, right = V[r][c], bottom = H[r][c], left = c > 0 ? -V[r][c - 1] : 0;
    return "M0 0 " + edge(0, 0, 1, 0, top) + edge(1, 0, 0, 1, right) + edge(1, 1, -1, 0, bottom) + edge(0, 1, 0, -1, left) + "Z";
  }
  function pieceSVG(id) { return cache[id] || (cache[id] = pieceSVGraw(id)) }
  function pieceSVGraw(id) {
    var r = Math.floor(id / N), c = id % N, p = piecePath(id);
    var k = "clip" + id;
    return '<svg viewBox="-0.3 -0.3 1.6 1.6"><defs><clipPath id="' + k + '"><path d="' + p + '"/></clipPath></defs><image href="' + pieceURL + '" x="' + (-c) + '" y="' + (-r) + '" width="' + N + '" height="' + N + '" preserveAspectRatio="none" clip-path="url(#' + k + ')"/><path d="' + p + '" fill="none" stroke="rgba(255,255,255,.8)" stroke-width=".02"/><path d="' + p + '" fill="none" stroke="rgba(0,0,0,.3)" stroke-width=".008"/></svg>';
  }
  function mkPiece(id) {
    var d = document.createElement("div"); d.className = "piece"; d.draggable = true;
    d.innerHTML = pieceSVG(id);
    if (sel === id) d.classList.add("sel");
    d.addEventListener("dragstart", function (e) { if (done) { e.preventDefault(); return } e.dataTransfer.setData("text/plain", String(id)); sel = id });
    d.addEventListener("click", function (e) { e.stopPropagation(); if (done) return; sel = (sel === id ? null : id); selPos = -1; refresh() });
    return d;
  }
  function refresh() {
    if (!big) { render(); return }
    trayEl.innerHTML = "";
    tray.forEach(function (id) { var e = els[id] || (els[id] = mkPiece(id)); e.classList.toggle("sel", sel === id); trayEl.appendChild(e) });
    $("left").textContent = tray.length + " left";
    if (done) { z = zmin; clampView() }
    drawBig(); hud();
  }
  function render() {
    board.style.gridTemplateColumns = "repeat(" + N + ",1fr)";
    board.innerHTML = ""; trayEl.innerHTML = "";
    slots.forEach(function (p, i) {
      var s = document.createElement("div"); s.className = "slot";
      s.addEventListener("dragover", function (e) { e.preventDefault(); s.classList.add("over") });
      s.addEventListener("dragleave", function () { s.classList.remove("over") });
      s.addEventListener("drop", function (e) { e.preventDefault(); s.classList.remove("over"); var id = parseInt(e.dataTransfer.getData("text/plain"), 10); if (!isNaN(id)) place(id, i) });
      s.addEventListener("click", function () { if (sel !== null) place(sel, i) });
      if (p >= 0) {
        var pe = mkPiece(p); s.appendChild(pe); var cl = clash(i);
        if (cl.length) pe.firstChild.insertAdjacentHTML("beforeend", cl.map(function (d) {
          var r = RECTS[d];
          return '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" fill="' + RED + '" clip-path="url(#clip' + p + ')"/>'
        }).join(""));
      }
      board.appendChild(s);
    });
    tray.forEach(function (id) { trayEl.appendChild(mkPiece(id)) });
    $("left").textContent = tray.length + " left";
    hud();
  }
  trayEl.addEventListener("dragover", function (e) { e.preventDefault(); trayEl.classList.add("over") });
  trayEl.addEventListener("dragleave", function () { trayEl.classList.remove("over") });
  trayEl.addEventListener("drop", function (e) { e.preventDefault(); trayEl.classList.remove("over"); var id = parseInt(e.dataTransfer.getData("text/plain"), 10); if (!isNaN(id)) toTray(id) });
  trayEl.addEventListener("click", function () { if (sel !== null) toTray(sel); else if (selPos >= 0 && slots[selPos] >= 0) toTray(slots[selPos]) });
  function place(id, target) {
    if (done) return;
    var from = slots.indexOf(id); if (from === target) { sel = null; selPos = -1; refresh(); return }
    var other = slots[target];
    if (from >= 0) slots[from] = -1; else tray.splice(tray.indexOf(id), 1);
    if (other >= 0) { if (from >= 0) slots[from] = other; else tray.push(other) }
    slots[target] = id; sel = null; selPos = -1; moves++; begin();
    if (slots.every(function (p, i) { return p === i })) win();
    refresh();
  }
  function toTray(id) {
    if (done) return; var from = slots.indexOf(id);
    if (from < 0) { sel = null; selPos = -1; refresh(); return }
    slots[from] = -1; tray.push(id); sel = null; selPos = -1; moves++; begin(); refresh();
  }

  /* ---------- big puzzles: canvas with zoom + pan (swap pieces) ---------- */
  var dpr = Math.min(window.devicePixelRatio || 1, 2), cw = 1, ch = 1, z = 1, zmin = 1, ox = 0, oy = 0;
  function sizeView() { var r = view.getBoundingClientRect(); cw = Math.max(1, Math.round(r.width * dpr)); ch = Math.max(1, Math.round(r.height * dpr)); view.width = cw; view.height = ch }
  function zmax() { return Math.max(zmin, 90 * dpr) }
  function fitView() { sizeView(); zmin = Math.min(cw, ch) / N; z = zmin; ox = (cw - N * z) / 2; oy = (ch - N * z) / 2 }
  function clampView() {
    z = Math.max(zmin, Math.min(z, zmax())); var w = N * z;
    ox = w <= cw ? (cw - w) / 2 : Math.min(0, Math.max(cw - w, ox));
    oy = w <= ch ? (ch - w) / 2 : Math.min(0, Math.max(ch - w, oy));
  }
  function zoomAt(cx, cy, f) {
    var nz = Math.max(zmin, Math.min(z * f, zmax())), wx = (cx - ox) / z, wy = (cy - oy) / z;
    z = nz; ox = cx - wx * z; oy = cy - wy * z; clampView(); drawBig();
  }
  function drawPiece(id, x, y, hi) {
    var P = src.width / N, cx = id % N, cy = Math.floor(id / N), m = .3;
    var u0 = Math.max(-m, -cx), v0 = Math.max(-m, -cy), u1 = Math.min(1 + m, N - cx), v1 = Math.min(1 + m, N - cy);
    ctx.save();
    ctx.translate(ox + x * z, oy + y * z); ctx.scale(z, z); ctx.clip(paths[id]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(src, (cx + u0) * P, (cy + v0) * P, (u1 - u0) * P, (v1 - v0) * P, ox + (x + u0) * z, oy + (y + v0) * z, (u1 - u0) * z, (v1 - v0) * z);
    if (hi) { ctx.fillStyle = "rgba(255,92,138,.35)"; ctx.setTransform(z, 0, 0, z, ox + x * z, oy + y * z); ctx.fill(paths[id]) }
    ctx.restore();
    ctx.setTransform(z, 0, 0, z, ox + x * z, oy + y * z); ctx.lineJoin = "round";
    ctx.strokeStyle = hi ? "#ff5c8a" : "rgba(255,255,255,.75)"; ctx.lineWidth = hi ? .07 : .03; ctx.stroke(paths[id]);
    if (!hi) { ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = .012; ctx.stroke(paths[id]) }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function cellAt(e) {
    var r = view.getBoundingClientRect();
    var x = Math.floor(((e.clientX - r.left) * dpr - ox) / z), y = Math.floor(((e.clientY - r.top) * dpr - oy) / z);
    return (x < 0 || y < 0 || x >= N || y >= N) ? -1 : y * N + x;
  }
  function drawClash(x, y, id) {
    var cl = clash(y * N + x); if (!cl.length) return;
    ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.scale(z, z); ctx.clip(paths[id]);
    ctx.fillStyle = RED; cl.forEach(function (d) { var r = RECTS[d]; ctx.fillRect(r[0], r[1], r[2], r[3]) });
    ctx.restore();
  }
  function drawBig() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch);
    var x0 = Math.max(0, Math.floor(-ox / z) - 1), y0 = Math.max(0, Math.floor(-oy / z) - 1);
    var x1 = Math.min(N - 1, Math.floor((cw - ox) / z) + 1), y1 = Math.min(N - 1, Math.floor((ch - oy) / z) + 1), x, y, id;
    ctx.beginPath();
    for (x = x0; x <= x1 + 1; x++) { var lx = Math.floor(ox + x * z) + .5; ctx.moveTo(lx, Math.floor(oy + y0 * z)); ctx.lineTo(lx, Math.floor(oy + (y1 + 1) * z)) }
    for (y = y0; y <= y1 + 1; y++) { var ly = Math.floor(oy + y * z) + .5; ctx.moveTo(Math.floor(ox + x0 * z), ly); ctx.lineTo(Math.floor(ox + (x1 + 1) * z), ly) }
    ctx.strokeStyle = "rgba(124,77,255,.35)"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
    if (hoverPos >= 0 && !done) { ctx.fillStyle = "rgba(18,181,166,.4)"; ctx.fillRect(ox + (hoverPos % N) * z, oy + Math.floor(hoverPos / N) * z, z, z) }
    for (y = y0; y <= y1; y++)for (x = x0; x <= x1; x++) { id = slots[y * N + x]; if (id >= 0) drawPiece(id, x, y, false) }
    if (done) return;
    if (hint) {
      ctx.fillStyle = "rgba(18,181,166,.5)";
      for (y = y0; y <= y1; y++)for (x = x0; x <= x1; x++)if (slots[y * N + x] === y * N + x) {
        ctx.setTransform(z, 0, 0, z, ox + x * z, oy + y * z); ctx.fill(paths[y * N + x]);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (selPos >= 0 && slots[selPos] >= 0) drawPiece(slots[selPos], selPos % N, Math.floor(selPos / N), true);
    for (y = y0; y <= y1; y++)for (x = x0; x <= x1; x++) { id = slots[y * N + x]; if (id >= 0) drawClash(x, y, id) }
  }
  function clickBig(e) {
    if (done) return;
    var pos = cellAt(e); if (pos < 0) return;
    if (sel !== null) { place(sel, pos); return }
    if (selPos >= 0 && selPos !== pos) { place(slots[selPos], pos); return }
    selPos = (selPos === pos || slots[pos] < 0) ? -1 : pos;
    refresh();
  }
  view.addEventListener("dragover", function (e) { e.preventDefault(); var p = cellAt(e); if (p !== hoverPos) { hoverPos = p; drawBig() } });
  view.addEventListener("dragleave", function () { hoverPos = -1; drawBig() });
  view.addEventListener("drop", function (e) {
    e.preventDefault(); hoverPos = -1;
    var id = parseInt(e.dataTransfer.getData("text/plain"), 10), p = cellAt(e);
    if (!isNaN(id) && p >= 0) place(id, p); else drawBig();
  });
  var ptrs = {}, moved = false, multi = false, sx0 = 0, sy0 = 0, pinch = 0;
  function pcount() { return Object.keys(ptrs).length }
  function pdist() { var k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y) }
  view.addEventListener("pointerdown", function (e) {
    view.setPointerCapture(e.pointerId); ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (pcount() === 1) { moved = false; multi = false; sx0 = e.clientX; sy0 = e.clientY }
    else { multi = true; moved = true; pinch = pdist() }
  });
  view.addEventListener("pointermove", function (e) {
    var p = ptrs[e.pointerId]; if (!p) return;
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pcount() === 1) {
      if (!moved && Math.hypot(e.clientX - sx0, e.clientY - sy0) > 6) moved = true;
      p.x = e.clientX; p.y = e.clientY;
      if (moved) { ox += dx * dpr; oy += dy * dpr; clampView(); drawBig() }
    } else {
      p.x = e.clientX; p.y = e.clientY;
      var d = pdist(), k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]], r = view.getBoundingClientRect();
      if (pinch > 0) zoomAt(((a.x + b.x) / 2 - r.left) * dpr, ((a.y + b.y) / 2 - r.top) * dpr, d / pinch);
      pinch = d;
    }
  });
  function up(e) {
    if (!ptrs[e.pointerId]) return;
    delete ptrs[e.pointerId];
    if (pcount() === 0) { if (e.type === "pointerup" && !moved && !multi) clickBig(e); multi = false }
    else pinch = 0;
  }
  view.addEventListener("pointerup", up);
  view.addEventListener("pointercancel", up);
  view.addEventListener("wheel", function (e) {
    e.preventDefault(); var r = view.getBoundingClientRect();
    zoomAt((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr, Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  $("zin").addEventListener("click", function () { zoomAt(cw / 2, ch / 2, 1.6) });
  $("zout").addEventListener("click", function () { zoomAt(cw / 2, ch / 2, 1 / 1.6) });
  $("zfit").addEventListener("click", function () { z = zmin; clampView(); drawBig() });
  $("hint").addEventListener("click", function () { hint = !hint; this.classList.toggle("on", hint); drawBig() });
  var rt = null;
  window.addEventListener("resize", function () {
    clearTimeout(rt); rt = setTimeout(function () { if (big) { fitView(); drawBig() } }, 150);
  });

  /* ---------- reference picture: thumbnail <-> enlarged in the pieces panel ---------- */
  var refOn = false, trayTop = 0;
  function setRef(on) {
    if (on === refOn) return;
    if (on) trayTop = trayEl.scrollTop;
    refOn = on;
    $("refbig").hidden = !on;
    document.querySelector(".tray-panel").classList.toggle("ref", on);
    $("thumb").classList.toggle("away", on);
    $("trayTitle").textContent = on ? "Reference picture" : "Scrambled pieces";
    if (!on) trayEl.scrollTop = trayTop;
  }
  $("thumb").addEventListener("click", function () { setRef(true) });
  $("refbig").addEventListener("click", function () { setRef(false) });

  /* ---------- buttons ---------- */
  $("file").addEventListener("change", function (e) { var f = e.target.files[0]; if (f) fromFile(f); e.target.value = "" });
  $("size").addEventListener("change", start);
  $("restart").addEventListener("click", start);
  $("shuffle").addEventListener("click", function () {
    if (done) return;
    slots = slots.map(function () { return -1 }); tray = shuffled(range(N * N)); sel = null; selPos = -1; refresh();
  });

  setMaster(sample(), start);
})();
