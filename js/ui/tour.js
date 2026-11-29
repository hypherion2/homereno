// Video tour: records a ~20 s fly-through of the current design to a video file you can send.
// Like a film camera, it doesn't record in real time: the camera is placed for each frame, the frame is
// drawn at full quality (ambient occlusion included), then handed to the browser's video encoder. So the
// video is perfectly smooth even on a slow phone; it just takes a little longer to make.
// Output: MP4 (H.264) where the browser can encode it (Chrome, Edge, Safari), otherwise WebM.
const TOUR = { on: false, cancel: false };

// camera keyframes for this design, from the same presets the view buttons use
function tourPath() {
  const P = presets(),
    p0 = new THREE.Vector3(...P["3d"][0]),
    t0 = new THREE.Vector3(...P["3d"][1]),
    kp = new THREE.Vector3(...P.kitchen[0]),
    kt = new THREE.Vector3(...P.kitchen[1]),
    qp = new THREE.Vector3(...P.plan[0]),
    qt = new THREE.Vector3(...P.plan[1]);
  const off = p0.clone().sub(t0),
    r = Math.hypot(off.x, off.z),
    a0 = Math.atan2(off.z, off.x);
  const orbit = (k) => {
    const a = a0 - 0.6 + k * 1.2; // a 70 degree swing centred on the usual 3D view, so the cutaway stays in sight
    return [new THREE.Vector3(t0.x + r * Math.cos(a), p0.y - k * off.y * 0.25, t0.z + r * Math.sin(a)), t0.clone()];
  };
  const dolly = (p, t, k) => [p.clone().lerp(t, 0.18 * k), t.clone()];
  const ease = (k) => k * k * (3 - 2 * k);
  // flights rise over the midpoint (and come down from above), so the camera never passes through a wall
  // (into a room: across first, then straight down; out of a room: straight up first, then across)
  const mix = (A, B, k, intoRoom) => {
    const e = ease(k),
      h = intoRoom ? ease(Math.min(1, k / 0.7)) : ease(Math.max(0, (k - 0.3) / 0.7)),
      p = A[0].clone().lerp(B[0], h);
    p.y = A[0].y + (B[0].y - A[0].y) * e + Math.sin(Math.PI * k) * Math.max(400, A[0].distanceTo(B[0]) * 0.3);
    return [p, A[1].clone().lerp(B[1], e)];
  };
  const plan = (k) => {
    // slow turn over the floor plan
    const a = k * 0.35, d = qp.clone().sub(qt);
    return [new THREE.Vector3(qt.x + d.x * Math.cos(a) - d.z * Math.sin(a), qp.y * (1 - 0.08 * k) + qt.y * 0.08 * k, qt.z + d.x * Math.sin(a) + d.z * Math.cos(a) + 1), qt.clone()];
  };
  // [start s, end s, fn(k)]
  const segs = [
    [0, 8, (k) => orbit(ease(k))],
    [8, 11.5, (k) => mix(orbit(1), [kp, kt], k, true)],
    [11.5, 15, (k) => dolly(kp, kt, ease(k))],
    [15, 18, (k) => mix(dolly(kp, kt, 1), plan(0), k, false)],
    [18, 21, (k) => plan(ease(k))],
  ];
  const dur = segs.at(-1)[1];
  return {
    dur,
    at(t) {
      const s = segs.find((g) => t <= g[1]) || segs.at(-1);
      return s[2](Math.min(1, Math.max(0, (t - s[0]) / (s[1] - s[0]))));
    },
  };
}

async function tourEncoder(w, h, fps) {
  if (typeof VideoEncoder == "undefined") return null;
  const tries = [
    { codec: "avc1.4d401f", lib: "mp4-muxer", mux: "avc", ext: "mp4", type: "video/mp4" },
    { codec: "vp09.00.10.08", lib: "webm-muxer", mux: "V_VP9", ext: "webm", type: "video/webm" },
    { codec: "vp8", lib: "webm-muxer", mux: "V_VP8", ext: "webm", type: "video/webm" },
  ];
  for (const c of tries) {
    const cfg = { codec: c.codec, width: w, height: h, bitrate: 5e6, framerate: fps };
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

async function tourRecord(v) {
  if (TOUR.on) return;
  const W0 = 1280, H0 = 720, FPS = 30;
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
    const path = tourPath(), len = TOUR.testDur || path.dur, N = Math.round(len * FPS), speed = path.dur / len; // testDur: a short test render
    rn.shadowMap.needsUpdate = true;
    for (let i = 0; i < N; i++) {
      if (TOUR.cancel) throw new Error("cancelled");
      if (enc.err()) throw enc.err();
      const [p, t] = path.at((i / FPS) * speed);
      cam.position.copy(p);
      cam.lookAt(t);
      cam.updateMatrixWorld();
      renderFrame(true);
      const f = new VideoFrame(rn.domElement, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      enc.enc.encode(f, { keyFrame: i % (FPS * 2) == 0 });
      f.close();
      while (enc.enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
      if (i % 3 == 0) {
        bar.style.width = ((100 * i) / N).toFixed(1) + "%";
        tx.textContent = "Frame " + i + " of " + N;
        await new Promise((r) => setTimeout(r, 0)); // let the progress bar paint
      }
    }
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
    '<video src="' + url + '" controls playsinline muted></video><div class="tourrow">' +
    (canShare ? '<button id="toursh" class="pri">Share…</button>' : "") +
    '<a id="tourdl" class="btn" href="' + url + '" download="' + name + '">Download</a><button id="tourx">Close</button></div>';
  if (canShare) ov.querySelector("#toursh").onclick = () => navigator.share({ files: [file], title: "1615 MCH video tour" }).catch(() => {});
  ov.querySelector("#tourx").onclick = () => { ov.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
}
