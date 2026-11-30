// Video tour: records a fly-through of the current design to a video file you can send: a swing around the
// house, down to the front door, then a walk in through the entrance, up the stairs and through every room
// upstairs, stopping in each to look left and right.
// Like a film camera, it doesn't record in real time: the camera is placed for each frame, the frame is
// drawn at full quality (ambient occlusion included), then handed to the browser's video encoder. So the
// video is perfectly smooth even on a slow phone; it just takes a little longer to make.
// Output: MP4 (H.264) where the browser can encode it (Chrome, Edge, Safari), otherwise WebM.
const TOUR = { on: false, cancel: false };

// ---- the intro flight: the usual 3D view, a swing round the house, then down to the front door
function tourIntro(start) {
  const P = presets(),
    p0 = new THREE.Vector3(...P["3d"][0]),
    t0 = new THREE.Vector3(...P["3d"][1]);
  const off = p0.clone().sub(t0),
    r = Math.hypot(off.x, off.z),
    a0 = Math.atan2(off.z, off.x);
  const ease = (k) => k * k * (3 - 2 * k);
  const orbit = (k) => {
    const a = a0 - 0.6 + k * 1.2; // a 70 degree swing centred on the usual 3D view, so the cutaway stays in sight
    return [new THREE.Vector3(t0.x + r * Math.cos(a), p0.y - k * off.y * 0.25, t0.z + r * Math.sin(a)), t0.clone()];
  };
  // across first, then down to eye level outside the front door (the camera stays outside the walls)
  const eye = new THREE.Vector3(start.x, start.feet + 160, start.z),
    look = eye.clone().add(new THREE.Vector3(-Math.sin(start.yaw) * 300, -10, -Math.cos(start.yaw) * 300));
  const land = (k) => {
    const A = orbit(1), e = ease(k), h = ease(Math.min(1, k / 0.75));
    const p = A[0].clone().lerp(eye, h);
    p.y = A[0].y + (eye.y - A[0].y) * e + Math.sin(Math.PI * k) * 300;
    return [p, A[1].clone().lerp(look, e)];
  };
  const segs = [
    [0, 8, (k) => orbit(ease(k))],
    [8, 12.5, land],
  ];
  return {
    dur: 12.5,
    at(t) {
      const g = segs.find((q) => t <= q[1]) || segs.at(-1);
      return g[2](Math.min(1, Math.max(0, (t - g[0]) / (g[1] - g[0]))));
    },
  };
}

// ---- the walk: route planning over the walk-mode floors, ramps (stairs) and walls (walk.js)
// cell search (A*) on a 20 cm grid; a step may change height by a stair riser at most
function tourStepOk(x, z, feet) {
  const g = groundAt(x, z, feet);
  if (g === null || Math.abs(g - feet) > 35) return null;
  return hitSolid(x, z, g, onRamp(x, z)) ? null : g;
}
function tourAstar(a, b) {
  const C = 20, key = (i, j, f) => i + "," + j + "," + Math.round(f / 15);
  const open = [], best = new Map(), from = new Map();
  const h = (x, z, f) => Math.hypot(x - b.x, z - b.z) + Math.abs(f - b.feet);
  const push = (n) => {
    open.push(n);
    let i = open.length - 1;
    while (i > 0) { const q = (i - 1) >> 1; if (open.at(q).s <= n.s) break; open[i] = open.at(q); open[q] = n; i = q; }
  };
  const pop = () => {
    const top = open.at(0), last = open.pop();
    if (open.length) {
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < open.length && open.at(l).s < open.at(m).s) m = l;
        if (r < open.length && open.at(r).s < open.at(m).s) m = r;
        if (m == i) break;
        const t = open.at(m); open[m] = open.at(i); open[i] = t; i = m;
      }
    }
    return top;
  };
  const i0 = Math.round(a.x / C), j0 = Math.round(a.z / C);
  const st = { i: i0, j: j0, x: a.x, z: a.z, f: a.feet, g: 0, k: key(i0, j0, a.feet) };
  st.s = h(st.x, st.z, st.f);
  push(st); best.set(st.k, 0);
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let it = 0; open.length && it < 400000; it++) {
    const n = pop();
    if (n.g > best.get(n.k)) continue;
    if (Math.hypot(n.x - b.x, n.z - b.z) < 30 && Math.abs(n.f - b.feet) < 60) {
      const out = [];
      for (let c = n; c; c = from.get(c.k)) out.push({ x: c.x, z: c.z, feet: c.f });
      out.reverse();
      out.push({ x: b.x, z: b.z, feet: b.feet });
      return out;
    }
    for (const [di, dj] of D8) {
      const i = n.i + di, j = n.j + dj, x = i * C, z = j * C, f = tourStepOk(x, z, n.f);
      if (f === null) continue;
      const k = key(i, j, f), g = n.g + Math.hypot(x - n.x, z - n.z) * (di && dj ? 1 : 1) + Math.abs(f - n.f);
      if (best.has(k) && best.get(k) <= g) continue;
      best.set(k, g);
      const m = { i, j, x, z, f, g, k };
      m.s = g + h(x, z, f);
      from.set(k, n);
      push(m);
    }
  }
  return null;
}
// straight-line shortcut test between two route points (walls, floor continuity, stairs)
function tourSegOk(a, b) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 8));
  let f = a.feet;
  for (let s = 1; s <= n; s++) {
    const x = a.x + ((b.x - a.x) * s) / n, z = a.z + ((b.z - a.z) * s) / n, g = tourStepOk(x, z, f);
    if (g === null) return false;
    f = g;
  }
  return Math.abs(f - b.feet) < 40;
}
function tourSimplify(P) {
  const out = [P.at(0)];
  let i = 0;
  while (i < P.length - 1) {
    let j = i + 1;
    while (j + 1 < P.length && tourSegOk(P.at(i), P.at(j + 1))) j++;
    out.push(P.at(j));
    i = j;
  }
  return out;
}
// a walkable spot near (x, z) on level L
function tourSpot(L, x, z) {
  const fl = S.el[L];
  for (let r = 0; r <= 300; r += 20)
    for (let k = 0; k < (r ? 16 : 1); k++) {
      const a = (k / 16) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, g = groundAt(px, pz, fl);
      if (g !== null && Math.abs(g - fl) < 30 && !hitSolid(px, pz, g)) return { x: px, z: pz, feet: g };
    }
  return null;
}
// stops: outside the front door, inside the entrance, then the upstairs rooms (living and kitchen first)
function tourStops() {
  const D = DATA[VERS[S.ver].key],
    L0 = (D.levels.find((l) => l[1] == "Level 0") || [])[0],
    L1 = (D.levels.find((l) => l[1] == "Level 1") || [])[0];
  const stops = [];
  const fd = (D.furn || []).find((f) => f[0] == L0 && /front door/i.test(f[9] || ""));
  const inside = (x, z) => D.rooms.some((r) => r[0] == L0 && pipW(x, z, r[1].flat()));
  if (fd) {
    let nx = -Math.sin(fd[5]), nz = Math.cos(fd[5]);
    if (inside(fd[1] + nx * 120, fd[2] + nz * 120)) { nx = -nx; nz = -nz; } // (nx, nz) points outside
    const el = S.el[L0];
    stops.push({ x: fd[1] + nx * 230, z: fd[2] + nz * 230, feet: el, pause: false });
    const ins = tourSpot(L0, fd[1] - nx * 150, fd[2] - nz * 150);
    if (ins) stops.push(Object.assign(ins, { pause: true }));
  }
  const rooms = D.rooms
    .filter((r) => r[0] == L1 && r[2] >= 6 && (r[5] || "").replace(/\s*\[[a-z]+\]/, "").trim())
    .map((r) => ({ name: r[5], x: r[3], y: r[4], poly: r[1].flat(), big: r[2] >= 20 }));
  const pri = (r) => (/living|dining/i.test(r.name) ? 0 : /kitchen|family/i.test(r.name) ? 1 : 2);
  let last = stops.at(-1) || { x: 600, z: 900 };
  const left = rooms.slice();
  while (left.length) {
    left.sort((a, b) => pri(a) - pri(b) || Math.hypot(a.x - last.x, a.y - last.z) - Math.hypot(b.x - last.x, b.y - last.z));
    const r = left.shift(), sp = tourSpot(L1, r.x, r.y);
    if (sp) { Object.assign(sp, { pause: true, poly: r.poly, big: r.big, cx: r.x, cz: r.y }); stops.push(sp); last = sp; }
  }
  return stops;
}
// the whole walk as one frame-by-frame list of camera states
function tourWalk(fps) {
  const stops = tourStops();
  if (stops.length < 2) return null;
  let pts = [stops.at(0)];
  const pauseAt = new Set();
  for (let s = 1; s < stops.length; s++) {
    const st = stops.at(s);
    let leg = tourAstar(pts.at(-1), st);
    if (!leg) continue; // unreachable room: skip it
    // smaller rooms: stop a step inside the doorway and look in, rather than walking to the middle
    if (st.poly && !st.big) {
      const k = leg.findIndex((q) => pipW(q.x, q.z, st.poly));
      if (k >= 0) leg = leg.slice(0, Math.min(leg.length, k + 4));
    }
    const simple = tourSimplify(leg);
    pts = pts.concat(simple.slice(1));
    if (st.pause) { pauseAt.add(pts.length - 1); pts.at(-1).look = st.poly && !st.big ? [st.cx, st.cz] : null; }
  }
  const SPEED = 105 / fps, frames = [];
  let yaw = Math.atan2(-(pts.at(1).x - pts.at(0).x), -(pts.at(1).z - pts.at(0).z)), feet = pts.at(0).feet, pitch = -0.06;
  // dense samples along the route at walking pace
  const dense = [];
  for (let s = 0; s < pts.length - 1; s++) {
    const a = pts.at(s), b = pts.at(s + 1), L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / SPEED));
    for (let k = 0; k < n; k++) dense.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    if (pauseAt.has(s + 1)) dense.push({ x: b.x, z: b.z, pause: true, look: b.look });
  }
  dense.push({ x: pts.at(-1).x, z: pts.at(-1).z, pause: true });
  const ahead = (i) => {
    // direction to a point ~1 m further along the route
    const p = dense.at(i);
    for (let j = i + 1; j < dense.length; j++) {
      const q = dense.at(j);
      if (Math.hypot(q.x - p.x, q.z - p.z) > 100) return Math.atan2(-(q.x - p.x), -(q.z - p.z));
    }
    return null;
  };
  const turn = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
  const ease = (k) => k * k * (3 - 2 * k);
  for (let i = 0; i < dense.length; i++) {
    const p = dense.at(i), g = groundAt(p.x, p.z, feet);
    const tg = g === null ? feet : g, prev = feet;
    feet = tg > feet ? Math.min(tg, feet + 300 / fps) : Math.max(tg, feet - 400 / fps);
    const dir = ahead(i);
    if (dir !== null) yaw = turn(yaw, dir, 0.09);
    const climbing = (feet - prev) * fps;
    pitch += ((climbing > 20 ? 0.12 : climbing < -20 ? -0.25 : -0.06) - pitch) * 0.08;
    frames.push({ x: p.x, z: p.z, feet, yaw, pitch });
    if (p.pause) {
      // stop: turn to face into the room (the longest clear view), then look left, right and back (about 7 s)
      const yb = p.look ? Math.atan2(-(p.look[0] - p.x), -(p.look[1] - p.z)) : tourOpenView(p.x, p.z, feet, yaw), y0 = yaw, nt = Math.round(1.2 * fps), n = Math.round(6 * fps);
      for (let k = 1; k <= nt; k++) frames.push({ x: p.x, z: p.z, feet, yaw: turn(y0, yb, ease(k / nt)), pitch: pitch + (-0.08 - pitch) * (k / nt) });
      yaw = turn(y0, yb, 1);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const off = t < 0.2 ? ease(t / 0.2) : t < 0.3 ? 1 : t < 0.6 ? 1 - 2 * ease((t - 0.3) / 0.3) : t < 0.7 ? -1 : -1 + ease((t - 0.7) / 0.3);
        frames.push({ x: p.x, z: p.z, feet, yaw: yaw + off * 0.95, pitch: -0.08 });
      }
      pitch = -0.08;
    }
  }
  return frames;
}
// the direction with the longest clear view from (x, z), preferring directions close to the current one
function tourOpenView(x, z, feet, yaw) {
  let best = yaw, bs = -1e9;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, dx = -Math.sin(a), dz = -Math.cos(a);
    let d = 0;
    while (d < 900 && !hitSolid(x + dx * (d + 20), z + dz * (d + 20), feet)) d += 20;
    let da = Math.abs(a - yaw) % (2 * Math.PI);
    if (da > Math.PI) da = 2 * Math.PI - da;
    const sc = Math.min(d, 700) - 60 * da;
    if (sc > bs) { bs = sc; best = a; }
  }
  return best;
}
function tourWalkCam(f) {
  W.x = f.x; W.z = f.z; W.feet = f.feet; W.yaw = f.yaw; W.pitch = f.pitch;
  setCam();
  // doors swing out of the way as you reach them (as in walk mode)
  (S.doors || []).forEach((d) => (d.o.visible = !(Math.hypot(d.x - W.x, d.y - W.z) < 120 && Math.abs(S.el[d.L] - W.feet) < 150)));
}
// walk mode without its on-screen help, pointer lock or hints
function tourEnterWalk() {
  enterWalk("lower");
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
  ["whint", "hud", "help", "cross"].forEach((id) => $(id) && ($(id).style.visibility = "hidden"));
}
function tourExitWalk() {
  ["whint", "hud", "help", "cross"].forEach((id) => $(id) && ($(id).style.visibility = ""));
  if (W.on) exitWalk();
}

async function tourEncoder(w, h, fps) {
  if (typeof VideoEncoder == "undefined") return null;
  const tries = [
    { codec: "avc1.4d401f", lib: "mp4-muxer", mux: "avc", ext: "mp4", type: "video/mp4" },
    { codec: "vp09.00.10.08", lib: "webm-muxer", mux: "V_VP9", ext: "webm", type: "video/webm" },
    { codec: "vp8", lib: "webm-muxer", mux: "V_VP8", ext: "webm", type: "video/webm" },
  ];
  for (const c of tries) {
    const cfg = { codec: c.codec, width: w, height: h, bitrate: 3.5e6, framerate: fps };
    try {
      if (!(await VideoEncoder.isConfigSupported(cfg)).supported) continue;
    } catch (e) {
      continue;
    }
    const M = await import(c.lib);
    const target = new M.ArrayBufferTarget();
    const muxer =
      c.ext == "mp4"
        ? new M.Muxer({ target, video: { codec: "avc", width: w, height: h }, fastStart: "in-memory" })
        : new M.Muxer({ target, video: { codec: c.mux, width: w, height: h } });
    let err = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (err = e) });
    enc.configure(cfg);
    return { enc, muxer, target, ext: c.ext, type: c.type, err: () => err };
  }
  return null;
}

// The button: designs with a ready-made tour on the site play it straight away (img/tours/<design>.mp4);
// anything else (other designs, your own edits) is made on the spot.
async function tourOpen(v) {
  if (TOUR.on) return;
  const slug = v && !v.custom ? verSlug(v) : null,
    url = slug ? "img/tours/" + slug + ".mp4" : null;
  let ok = false;
  if (url && location.protocol.startsWith("http"))
    try { ok = (await fetch(url, { method: "HEAD", cache: "no-cache" })).ok; } catch (e) {}
  if (!ok) return tourRecord(v);
  const ov = document.createElement("div");
  ov.id = "tourov";
  ov.innerHTML = '<div class="card"><b>Video tour</b><video src="' + url + '" x-webkit-airplay="allow" controls playsinline autoplay muted preload="auto"></video>' +
    '<div class="tourrow"><button id="toursh" class="pri">Share…</button><a class="btn" href="' + url + '" download="1615mch-' + slug + '-tour.mp4">Download</a>' +
    '<button id="tournew" title="Make a fresh video of this design as it is now (takes a few minutes)">Make a new one</button><button id="tourx">Close</button></div></div>';
  document.body.appendChild(ov);
  ov.querySelector("#tourx").onclick = () => ov.remove();
  ov.querySelector("#tournew").onclick = () => { ov.remove(); tourRecord(v); };
  ov.querySelector("#toursh").onclick = async () => {
    try {
      const b = await (await fetch(url)).blob(), f = new File([b], "1615mch-" + slug + "-tour.mp4", { type: "video/mp4" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: "1615 MCH video tour" });
      else await navigator.clipboard.writeText(new URL(url, location.href).href).then(() => (ov.querySelector("#toursh").textContent = "Link copied"));
    } catch (e) {}
  };
}

async function tourRecord(v) {
  if (TOUR.on) return;
  const W0 = 1280, H0 = 720, FPS = 24;
  const ov = document.createElement("div");
  ov.id = "tourov";
  ov.innerHTML = '<div class="card"><b>Making the video tour…</b><div id="tourbar"><i></i></div><span id="tourtx">Preparing</span><button id="tourx">Cancel</button></div>';
  document.body.appendChild(ov);
  const bar = ov.querySelector("#tourbar i"), tx = ov.querySelector("#tourtx");
  ov.querySelector("#tourx").onclick = () => (TOUR.cancel = true);
  if (S.walk && typeof exitWalk == "function") exitWalk();
  if (S.level == "ground") setLevel("upper");
  const keep = { p: cam.position.clone(), t: ct.target.clone(), pr: rn.getPixelRatio(), fov: cam.fov };
  let enc = null;
  TOUR.on = true;
  TOUR.cancel = false;
  try {
    enc = await tourEncoder(W0, H0, FPS);
    if (!enc) throw new Error("This browser can't encode video. Try Chrome, Edge or Safari 17+.");
    if (typeof RL != "undefined" && RL.on && HQ.ok) await HQ.load();
    rn.setPixelRatio(1);
    rn.setSize(W0, H0, false);
    cam.aspect = W0 / H0;
    cam.updateProjectionMatrix();
    // plan the walk first (it needs walk mode's floors and walls), then fly the intro in the normal view
    tx.textContent = "Planning the walk";
    await new Promise((r) => setTimeout(r, 0));
    tourEnterWalk();
    const walk = tourWalk(FPS);
    tourExitWalk();
    if (!walk) throw new Error("couldn't find a way through this design");
    const intro = tourIntro(walk.at(0)), NI = Math.round(intro.dur * FPS);
    let frames = NI + walk.length;
    if (TOUR.testDur) frames = Math.min(frames, Math.round(TOUR.testDur * FPS)); // a short test render
    rn.shadowMap.needsUpdate = true;
    let walking = false;
    TOUR.frames = frames; // offline rendering of the stored tours: TOUR.from/to pick a range, TOUR.onFrame takes each frame
    const i0 = TOUR.from || 0, i1 = TOUR.to ? Math.min(frames, TOUR.to) : frames;
    for (let i = i0; i < i1; i++) {
      if (TOUR.cancel) throw new Error("cancelled");
      if (enc.err()) throw enc.err();
      const wi = TOUR.testStride ? Math.min(walk.length - 1, (i - NI) * TOUR.testStride) : i - NI;
      if (i < NI) {
        const [p, t] = intro.at(i / FPS);
        cam.position.copy(p);
        cam.lookAt(t);
      } else {
        if (!walking) {
          tourEnterWalk();
          rn.setSize(W0, H0, false);
          cam.aspect = W0 / H0;
          cam.updateProjectionMatrix();
          walking = true;
        }
        tourWalkCam(walk.at(wi));
      }
      cam.updateMatrixWorld();
      renderFrame(true);
      if (TOUR.onFrame) { await TOUR.onFrame(i, rn.domElement); continue; }
      const f = new VideoFrame(rn.domElement, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      enc.enc.encode(f, { keyFrame: i % (FPS * 2) == 0 });
      f.close();
      while (enc.enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
      if (i % 3 == 0) {
        bar.style.width = ((100 * i) / frames).toFixed(1) + "%";
        tx.textContent = "Frame " + i + " of " + frames + " (" + Math.floor(frames / FPS / 60) + ":" + String(Math.round(frames / FPS) % 60).padStart(2, "0") + " of video)";
        await new Promise((r) => setTimeout(r, 0)); // let the progress bar paint
      }
    }
    if (TOUR.onFrame) { ov.remove(); return; }
    await enc.enc.flush();
    enc.muxer.finalize();
    const blob = new Blob([enc.target.buffer], { type: enc.type });
    const name = "1615mch-" + (v ? verSlug(v) : "design") + "-tour." + enc.ext;
    tourDeliver(blob, name, ov);
  } catch (e) {
    if (String(e.message || e) != "cancelled") {
      console.warn(e);
      tx.textContent = "Couldn't make the video: " + (e.message || e);
      ov.querySelector("#tourx").textContent = "Close";
      ov.querySelector("#tourx").onclick = () => ov.remove();
    } else ov.remove();
  } finally {
    try { if (enc && enc.enc.state != "closed") enc.enc.close(); } catch (e) {}
    TOUR.on = false;
    tourExitWalk();
    rn.setPixelRatio(keep.pr);
    cam.fov = keep.fov;
    resize();
    cam.position.copy(keep.p);
    ct.target.copy(keep.t);
    ct.update();
    invalidate(600, true);
  }
}

// hand the finished file over: share sheet on phones, otherwise a download
function tourDeliver(blob, name, ov) {
  const url = URL.createObjectURL(blob),
    file = typeof File != "undefined" ? new File([blob], name, { type: blob.type }) : null;
  const canShare = file && navigator.canShare && navigator.canShare({ files: [file] });
  ov.querySelector(".card").innerHTML =
    "<b>Video tour ready</b><span>" + (blob.size / 1e6).toFixed(1) + " MB · " + name.split(".").pop().toUpperCase() + "</span>" +
    '<video src="' + url + '" x-webkit-airplay="allow" controls playsinline muted></video><div class="tourrow">' +
    (canShare ? '<button id="toursh" class="pri">Share…</button>' : "") +
    '<a id="tourdl" class="btn" href="' + url + '" download="' + name + '">Download</a><button id="tourx">Close</button></div>';
  if (canShare) ov.querySelector("#toursh").onclick = () => navigator.share({ files: [file], title: "1615 MCH video tour" }).catch(() => {});
  ov.querySelector("#tourx").onclick = () => { ov.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
}
