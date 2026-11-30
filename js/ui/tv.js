// TV view: only the 3D picture on screen, for casting / AirPlay mirroring to a big TV.
// Every toolbar and panel is hidden; a small control bar appears when you tap and fades after a few seconds.
const TV = { on: false, t: 0 };
(function () {
  const bar = document.createElement("div");
  bar.id = "tvbar";
  bar.innerHTML =
    '<button id="tvp" title="Previous design">◀</button><span id="tvn"></span><button id="tvnx" title="Next design">▶</button>' +
    '<button id="tvw">🚶 Walk</button><button id="tvt" title="Play the video tour">🎥 Tour</button><button id="tvx" title="Leave TV view">✕</button>';
  const cap = document.createElement("div");
  cap.id = "tvcap";
  document.body.append(bar, cap);
  const name = () => { const v = VERS[S.ver]; return v ? v.chip || v.title : ""; };
  function show() {
    if (!TV.on) return;
    $("tvn").textContent = name();
    $("tvw").textContent = S.walk ? "◆ 3D" : "🚶 Walk";
    bar.classList.add("on");
    clearTimeout(TV.t);
    TV.t = setTimeout(() => bar.classList.remove("on"), 3500);
  }
  function caption() {
    if (!TV.on) return;
    cap.textContent = name();
    cap.classList.add("on");
    clearTimeout(TV.ct);
    TV.ct = setTimeout(() => cap.classList.remove("on"), 4000);
  }
  TV.enter = function () {
    TV.on = true;
    document.body.classList.add("tv", "full");
    try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
    resize();
    caption();
    show();
    invalidate && invalidate(600, true);
  };
  TV.exit = function () {
    TV.on = false;
    document.body.classList.remove("tv", "full");
    bar.classList.remove("on");
    cap.classList.remove("on");
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    resize();
    invalidate && invalidate(600, true);
  };
  // any touch or mouse movement brings the bar back (the first tap only shows it)
  ["pointerdown", "mousemove", "keydown"].forEach((ev) => addEventListener(ev, show, { passive: true }));
  bar.addEventListener("pointerdown", (e) => e.stopPropagation());
  $("tvp").onclick = () => { walkVersion(-1); };
  $("tvnx").onclick = () => { walkVersion(1); };
  $("tvw").onclick = () => { if (S.walk) exitWalk(); else enterWalk(); setTimeout(show, 50); };
  $("tvt").onclick = () => { if (typeof tourOpen == "function") tourOpen(VERS[S.ver]); };
  $("tvx").onclick = TV.exit;
  addEventListener("keydown", (e) => { if (TV.on && e.key == "Escape" && !S.walk) TV.exit(); });
  // a new design shows its name for a few seconds
  const sv = setVersion;
  setVersion = function () { const r = sv.apply(this, arguments); caption(); show(); return r; };
  $("fullb").onclick = () => (TV.on ? TV.exit() : TV.enter());
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && TV.on && !matchMedia("(pointer:coarse)").matches) TV.exit(); });
  // phone: entry next to the floor switch
  const q = $("lvquick");
  if (q) { const b = document.createElement("button"); b.id = "tvq"; b.textContent = "📺"; b.title = "TV view (for casting)"; b.onclick = TV.enter; q.appendChild(b); }
})();
