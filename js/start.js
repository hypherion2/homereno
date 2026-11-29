// Start-up: pick the concept from the link (or the latest) and build it.
// ---------- start
let start = 0;
try {
  start = Math.min(VERS.length - 1, Math.max(0, parseInt(localStorage.getItem("remodel-ver") || "0") || 0));
} catch (e) {}
start = VERS.length - 1;
while (start > 0 && VERS[start].custom) start--; // open on the latest concept, not a saved edit
{
  const hv = verFromHash();
  if (hv >= 0) start = hv;
}
setVersion(start);
addEventListener("hashchange", () => {
  const i = verFromHash();
  if (i >= 0 && i != S.ver) setVersion(i);
});
resize();
drawSaved();
{
  const P = presets()["3d"];
  cam.position.set(...P[0]);
  ct.target.set(...P[1]);
  ct.update();
  pushHist();
}
// Render on demand: draw every frame while something is happening (input, camera easing, walk mode,
// edit drags, animations), otherwise only a slow heartbeat, so an idle page costs almost nothing.
// Shadows are re-drawn only when the scene itself changes.
const RQ = { until: 0, last: 0, shadowAt: 0 };
function invalidate(ms = 700, scene = false) {
  RQ.until = Math.max(RQ.until, performance.now() + ms);
  if (scene) rn.shadowMap.needsUpdate = true;
}
["pointerdown", "pointermove", "pointerup", "wheel", "touchstart", "touchmove", "touchend", "keydown", "keyup"].forEach((t) =>
  addEventListener(t, () => invalidate(t == "pointermove" ? 250 : 900), { capture: true, passive: true }),
);
["input", "change", "click"].forEach((t) => addEventListener(t, () => invalidate(1200, true), { capture: true, passive: true }));
addEventListener("resize", () => invalidate(600, true));
THREE.DefaultLoadingManager.onLoad = () => invalidate(600, true);
// anything that rebuilds or restyles the model also refreshes the shadows
["buildModel", "applyAll", "applySun", "setVersion", "setLevel", "edRebuild", "edHighlight", "edPreview", "edRotHandle", "fly"].forEach((n) => {
  const f = window[n];
  if (typeof f == "function") window[n] = function () { const r = f.apply(this, arguments); invalidate(900, n != "fly"); return r; };
});
// Quality tiers: if moving frames stay slow on this device (under ~22 fps for 3 s of movement), step the
// resolution down, and on a second step make the still-frame shading cheaper. Never steps back up in a visit.
const QT = { sum: 0, n: 0, tier: 0 };
function qtSample(ms) {
  if (ms > 250 || QT.tier >= 2) return; // tab switches and stalls don't count
  QT.sum += ms; QT.n++;
  if (QT.sum < 3000) return;
  const avg = QT.sum / QT.n;
  QT.sum = QT.n = 0;
  if (avg < 45) return;
  QT.tier++;
  rn.setPixelRatio(QT.tier == 1 ? Math.min(rn.getPixelRatio(), 1.25) : 1);
  resize();
  if (QT.tier == 2 && HQ.n8) { HQ.n8.setQualityMode("Low"); HQ.n8.configuration.halfRes = true; }
  console.info("Quality lowered to tier " + QT.tier + " (" + Math.round(avg) + " ms a frame)");
  invalidate(300, true);
}
let lastT = performance.now();
(function loop() {
  requestAnimationFrame(loop);
  if (typeof TOUR != "undefined" && TOUR.on) return; // the video tour draws its own frames
  const nowT = performance.now(),
    dt = Math.min(0.05, (nowT - lastT) / 1000);
  lastT = nowT;
  let moving = false;
  if (S.walk) {
    walkStep(dt);
    $("needle").style.transform = "rotate(" + (W.yaw - (window.NOFF || 0)) + "rad)";
    // walking counts as moving only while the eye actually moves, so standing still gets the high-quality frame
    const sig = [...cam.position.toArray(), ...cam.quaternion.toArray(), cam.fov].map((v) => v.toFixed(3)).join();
    if (sig != RQ.sig) { moving = true; RQ.sig = sig; }
  } else {
    if (anim) moving = true;
    stepAnim();
    if (ct.update()) moving = true; // still easing after a drag
    $("needle").style.transform = "rotate(" + (ct.getAzimuthalAngle() - (window.NOFF || 0)) + "rad)";
  }
  if (typeof ED != "undefined" && ED.drag) { moving = true; if (nowT - RQ.shadowAt > 120) { rn.shadowMap.needsUpdate = true; RQ.shadowAt = nowT; } }
  const active = moving || nowT < RQ.until;
  // moving: fast frames; once still for a moment: one high-quality frame (ambient occlusion in realistic mode);
  // idle: a slow heartbeat redraw in case something changed without telling us
  let draw = 0;
  if (active) { draw = 1; RQ.act = nowT; RQ.hq = false; }
  else if (!RQ.hq && nowT - (RQ.act || 0) > 250) draw = 2;
  else if (nowT - RQ.last > (RQ.hq ? 8000 : 1000)) draw = RQ.hq ? 2 : 1;
  if (draw == 1 && RQ.prev1) qtSample(nowT - RQ.prev1);
  RQ.prev1 = draw == 1 ? nowT : 0;
  if (draw) {
    renderFrame(draw == 2);
    if (draw == 2) RQ.hq = true;
    RQ.last = nowT;
    if (RU.list.length || RU.cur || RU.pending) ruSync(); // keep measurements on their points as the view moves
  }
})();
