// Gallery carousel + full-screen slideshow for /travels/<gallery>/ pages.
// Data comes from #trData, written at build time by plugins/travels.py.
(function () {
  var data = JSON.parse(document.getElementById("trData").textContent);
  if (!data.length) return;

  var $ = function (id) { return document.getElementById(id); };
  var img = $("trImg"), strip = $("trStrip"), cap = $("trCap");
  var view = data.slice();      // photos in the current place filter
  var cur = 0;                  // carousel position in view
  var thumbs = {};              // file -> thumb button

  /* ---------- Carousel ---------- */

  data.forEach(function (p) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "tr-thumb";
    b.setAttribute("aria-label", p.label);
    var t = document.createElement("img");
    t.loading = "lazy";
    t.alt = "";
    t.src = p.thumb || p.src;
    b.appendChild(t);
    b.addEventListener("click", function () { show(view.indexOf(p)); });
    strip.appendChild(b);
    thumbs[p.file] = b;
  });

  // Size the photo to the height left in the window below the page head,
  // keeping the caption line and thumbnail strip on screen.
  var stageEl = $("trStage"), below = $("trBelow");
  function fit() {
    var top = stageEl.getBoundingClientRect().top + window.scrollY;
    var h = window.innerHeight - top - below.offsetHeight - 12;
    img.style.maxHeight = Math.max(320, h) + "px";
  }
  window.addEventListener("resize", fit);

  function stem(p) { return p.file.replace(/\.jpe?g$/i, ""); }
  function where(p) { return p.label + (p.dates ? " · " + p.dates : ""); }
  function preload(p) { if (p) { var i = new Image(); i.src = p.src; } }

  function show(i) {
    if (i < 0 || i >= view.length) return;
    var prev = view[cur];
    if (prev && thumbs[prev.file]) thumbs[prev.file].classList.remove("on");
    cur = i;
    var p = view[cur];
    img.src = p.src;
    img.alt = p.caption || p.label;
    $("trPlace").textContent = p.label;
    $("trWhen").textContent = p.dates ? " · " + p.dates : "";
    $("trCount").textContent = (cur + 1) + " / " + view.length;
    cap.textContent = p.caption || "";
    cap.hidden = !p.caption;
    fit();
    var th = thumbs[p.file];
    th.classList.add("on");
    th.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    history.replaceState(null, "", "#" + stem(p));
    preload(view[cur - 1]);
    preload(view[cur + 1]);
  }

  function step(d) { show((cur + d + view.length) % view.length); }
  $("trPrev").addEventListener("click", function () { step(-1); });
  $("trNext").addEventListener("click", function () { step(1); });

  function swipe(el, onSwipe, onTap) {
    var x0 = null, y0 = null;
    el.addEventListener("touchstart", function (e) {
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1);
      else if (onTap && Math.abs(dx) < 10 && Math.abs(dy) < 10) { e.preventDefault(); onTap(); }
    });
  }
  swipe(stageEl, step);

  var filter = $("trFilter");
  if (filter) {
    filter.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      filter.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
      var place = b.getAttribute("data-place");
      var keep = view[cur];
      if (thumbs[keep.file]) thumbs[keep.file].classList.remove("on");
      view = data.filter(function (p) { return !place || p.place === place; });
      data.forEach(function (p) { thumbs[p.file].hidden = view.indexOf(p) < 0; });
      var k = view.indexOf(keep);
      cur = 0;
      show(k >= 0 ? k : 0);
    });
  }

  /* ---------- Slideshow ----------
     Full screen, black, crossfading. Plays the current place filter from the
     carousel's photo. Space pauses/resumes, arrows step, +/- change the pace,
     Esc exits back to the carousel at the photo reached. */

  var sh = $("trShow");
  var layers = sh.querySelectorAll(".tr-show-img");
  var bar = sh.querySelector(".tr-show-bar div");
  var toastEl = sh.querySelector(".tr-show-toast");
  var showing = false, paused = false, wentFull = false;
  var si = 0, front = 0, seq = 0;
  var secs = 5, timer = null, uiTimer = null, toastTimer = null;

  function display(i) {
    si = (i + view.length) % view.length;
    var p = view[si], mine = ++seq;
    var back = layers[1 - front];
    back.src = p.src;
    back.alt = p.caption || p.label;
    var swap = function () {
      if (mine !== seq || !showing) return;   // a newer step overtook this one
      back.classList.add("on");
      layers[front].classList.remove("on");
      front = 1 - front;
      sh.querySelector(".tr-show-where").textContent = where(p);
      sh.querySelector(".tr-show-cap").textContent = p.caption || "";
      sh.querySelector(".tr-show-count").textContent = (si + 1) + " / " + view.length;
      preload(view[(si + 1) % view.length]);
      schedule();                              // timer starts once the photo is up
    };
    if (back.decode) back.decode().then(swap, swap); else back.onload = swap;
  }

  function runBar() {
    bar.style.transition = "none";
    bar.style.width = "0";
    void bar.offsetWidth;
    bar.style.transition = "width " + secs + "s linear";
    bar.style.width = "100%";
  }
  function freezeBar() {
    var w = getComputedStyle(bar).width;
    bar.style.transition = "none";
    bar.style.width = w;
  }
  function schedule() {
    clearTimeout(timer);
    if (paused) return;
    runBar();
    timer = setTimeout(function () { display(si + 1); }, secs * 1000);
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("on"); }, 1100);
  }
  function setPaused(v) {
    paused = v;
    sh.classList.toggle("paused", paused);
    sh.querySelector(".tr-show-state").textContent = paused ? "❚❚ paused" : "";
    if (paused) { clearTimeout(timer); freezeBar(); toast("❚❚"); }
    else { schedule(); toast("▶"); }
  }
  function pokeUI() {
    sh.classList.add("ui");
    clearTimeout(uiTimer);
    uiTimer = setTimeout(function () { sh.classList.remove("ui"); }, 2500);
  }

  function openShow() {
    if (showing) return;
    showing = true;
    paused = false;
    sh.classList.remove("paused");
    sh.querySelector(".tr-show-state").textContent = "";
    sh.hidden = false;
    document.documentElement.style.overflow = "hidden";
    wentFull = false;
    if (sh.requestFullscreen) {
      sh.requestFullscreen().then(function () { wentFull = true; }, function () {});
    }
    display(cur);
    pokeUI();
  }
  function closeShow() {
    if (!showing) return;
    showing = false;
    seq++;
    clearTimeout(timer);
    sh.hidden = true;
    layers.forEach(function (l) { l.classList.remove("on"); });
    document.documentElement.style.overflow = "";
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    show(si);                                  // carousel picks up where the show stopped
  }
  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && showing && wentFull) closeShow();  // Esc in full screen
  });

  function showStep(d) { clearTimeout(timer); display(si + d); pokeUI(); }

  var play = $("trPlay");
  if (play) play.addEventListener("click", openShow);
  sh.querySelector(".tr-show-close").addEventListener("click", function (e) { e.stopPropagation(); closeShow(); });
  sh.addEventListener("mousemove", pokeUI);
  sh.addEventListener("click", function () { setPaused(!paused); pokeUI(); });
  swipe(sh, showStep, function () { setPaused(!paused); pokeUI(); });

  /* ---------- Keys ---------- */

  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, textarea")) return;
    var k = e.key;
    if (showing) {
      if (k === " " || k === "Spacebar") setPaused(!paused);
      else if (k === "ArrowRight") showStep(1);
      else if (k === "ArrowLeft") showStep(-1);
      else if (k === "Escape") closeShow();
      else if (k === "+" || k === "=") { secs = Math.min(20, secs + 1); toast(secs + " s per photo"); schedule(); }
      else if (k === "-" || k === "_") { secs = Math.max(2, secs - 1); toast(secs + " s per photo"); schedule(); }
      else return;
      e.preventDefault();
      return;
    }
    if (k === "ArrowLeft") step(-1);
    else if (k === "ArrowRight") step(1);
    else if (k === "s" || k === "S") openShow();
    else return;
    e.preventDefault();
  });

  // Deep link: #ise_03 opens on that photo.
  var h = decodeURIComponent(location.hash.slice(1));
  var start = 0;
  data.forEach(function (p, i) { if (stem(p) === h) start = i; });
  show(start);
})();
