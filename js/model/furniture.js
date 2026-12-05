// Builders for proposed furniture kinds (sofa, table, island, plant, pendant, ...).
function build(k, w, d, h, c, g) {
  if (k == "sofa" || k == "arm") {
    const ar = k == "arm" ? 12 : 18;
    B(w, 34, d, c, 0, 8, 0, g);
    B(w - 2 * ar, h - 42, d * 0.24, c, 0, 42, -d * 0.38, g);
    B(ar, 26, d, c, -(w / 2 - ar / 2), 42, 0, g);
    B(ar, 26, d, c, w / 2 - ar / 2, 42, 0, g);
    B(w - 2 * ar, 10, d * 0.72, c, 0, 42, d * 0.1, g);
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].forEach((q) => Cy(2, 8, 0x222222, q[0] * (w / 2 - 8), 0, q[1] * (d / 2 - 8), g));
  } else if (k == "lsofa") {
    const ar = 18,
      cl = 100,
      bx = -(w / 2 - d / 2);
    B(w, 34, d, c, 0, 8, 0, g);
    B(d, 34, cl, c, bx, 8, d / 2 + cl / 2, g);
    B(w - ar, h - 42, d * 0.24, c, -ar / 2, 42, -d * 0.38, g);
    B(ar, 26, d, c, w / 2 - ar / 2, 42, 0, g);
    B(d * 0.24, h - 42, cl, c, -w / 2 + d * 0.12, 42, d / 2 + cl / 2, g);
    B(w - ar, 10, d * 0.72, c, -ar / 2, 42, d * 0.1, g);
    B(d - d * 0.24, 10, cl, c, bx + d * 0.12, 42, d / 2 + cl / 2 - 3, g);
    [
      [w / 2 - 6, -d / 2 + 6],
      [w / 2 - 6, d / 2 - 6],
      [-w / 2 + 6, -d / 2 + 6],
      [-w / 2 + 6, d / 2 + cl - 6],
      [-w / 2 + d - 6, d / 2 + cl - 6],
    ].forEach((q) => Cy(2, 8, 0x222222, q[0], 0, q[1], g));
  } else if (k == "pot") {
    Cy(w / 2 + 1.3, 0.5, 0xe9e9e9, 0, 0.3, 0, g);
    const m = Cy(w / 2, 0.8, c, 0, 0, 0, g);
    m.material = new THREE.MeshLambertMaterial({ color: c, emissive: 0xffe2a8 });
    m.castShadow = false;
    g.userData.pot = 1;
  } else if (k == "art") {
    B(w, h, d, 0x1b1b1b, 0, 0, 0, g);
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 5, h - 5),
      new THREE.MeshBasicMaterial({ map: artTex(Math.round(c), w / h), color: 0xe2e2e2 }),
    );
    p.position.set(0, h / 2, d / 2 + 0.12);
    g.add(p);
    g.userData.art = 1;
  } else if (k == "led") {
    // thin glowing LED strip (under-cabinet / toe-kick lighting)
    const m = B(w, h, d, c, 0, 0, 0, g);
    m.material = new THREE.MeshLambertMaterial({ color: 0xfff6e0, emissive: 0xffe2a8 });
    m.castShadow = false;
  } else if (k == "chair") {
    B(w, 4, d, c, 0, 44, 0, g);
    B(w, 40, 3, c, 0, 48, -(d / 2 - 1.5), g);
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].forEach((q) => Cy(1.5, 44, 0x111111, q[0] * (w / 2 - 3), 0, q[1] * (d / 2 - 3), g));
  } else if (k == "stool") {
    Cy(w / 2, 4, c, 0, h - 4, 0, g);
    Cy(1.8, h - 4, 0x111111, 0, 0, 0, g);
    Cy(w / 2 - 6, 2, 0x111111, 0, 0, 0, g);
  } else if (k == "swivel") {
    // round swivel lounge chair (barrel back wrapping the seat), diameter w, back height h; front faces +z like the sofa
    const R = w / 2, dk = 0x2a2a2a;
    Cy(R * 0.55, 2.5, dk, 0, 0, 0, g);
    Cy(3, 20, dk, 0, 2.5, 0, g);
    Cy(R, 14, c, 0, 22, 0, g);
    Cy(R - 7, 7, c, 0, 36, 7, g);
    const N = 29, A = 1.95, hb = h - 36;
    for (let i = 0; i < N; i++) {
      const f = -A + (2 * A * i) / (N - 1), rr = R - 5;
      const m = sd(new THREE.Mesh(new THREE.BoxGeometry(2 * rr * Math.sin(A / (N - 1)) + 0.6, hb * (Math.abs(f) > 1.45 ? 0.72 : 1), 10), BM(c)));
      m.position.set(rr * Math.sin(f), 36 + m.geometry.parameters.height / 2, -rr * Math.cos(f));
      m.rotation.y = -f;
      g.add(m);
    }
  } else if (k == "arcsofa") {
    // round (curved) sofa: a ring of outer diameter w, seat depth d, back height h, open toward +z (the front) over about 110 degrees
    const R = w / 2, N = 40, A = 2.18, step = (2 * A) / N;
    d = Math.min(82, w * 0.36); // footprint is w x w; d here is the seat depth
    for (let i = 0; i < N; i++) {
      const f = -A + step * (i + 0.5);
      const seg = (rad, wd, hh, y0, col) => {
        const m = sd(new THREE.Mesh(new THREE.BoxGeometry(2 * (rad + wd / 2) * Math.sin(step / 2) + 1, hh, wd), BM(col)));
        m.position.set(rad * Math.sin(f), y0 + hh / 2, -rad * Math.cos(f));
        m.rotation.y = -f;
        g.add(m);
      };
      seg(R - d / 2, d, 34, 8, c);
      seg(R - d / 2 + 4, d - 22, 10, 42, c);
      seg(R - 9, 18, h - 42, 42, c);
    }
    [-A, A].forEach((f) => {
      const m = sd(new THREE.Mesh(new THREE.BoxGeometry(d, 26, 14), BM(c)));
      m.position.set((R - d / 2) * Math.sin(f), 42 + 13, -(R - d / 2) * Math.cos(f));
      m.rotation.y = -f + Math.PI / 2;
      g.add(m);
    });
  } else if (k == "round") {
    Cy(w / 2, h, c, 0, 0, 0, g);
  } else if (k == "ptable") {
    B(w, 4, d, c, 0, h - 4, 0, g);
    Cy(Math.min(w, d) * 0.13, h - 8, c, 0, 4, 0, g, Math.min(w, d) * 0.09);
    Cy(Math.min(w, d) * 0.36, 4, c, 0, 0, 0, g);
  } else if (k == "table") {
    B(w, 4, d, c, 0, h - 4, 0, g);
    B(5, h - 4, d - 14, 0x1c1c1c, -(w / 2 - 18), 0, 0, g);
    B(5, h - 4, d - 14, 0x1c1c1c, w / 2 - 18, 0, 0, g);
  } else if (k == "island") {
    B(w - 8, h - 4, d - 8, c, 0, 0, 0, g);
    B(w + 8, 4, d + 8, 0xf1efea, 0, h - 4, 0, g);
  } else if (k == "bench") {
    B(w, h * 0.55, d, c, 0, 0, 0, g);
    B(w - 4, 9, d - 4, 0xe4dccd, 0, h * 0.55, 0, g);
  } else if (k == "plant") {
    Cy(Math.max(13, w * 0.3), 30, 0x2b2d30, 0, 0, 0, g);
    if (h > 90) Cy(1.8, h - w * 0.9 - 28, 0x6b4a2f, 0, 30, 0, g);
    const bl = (r, x, y, z, col) => {
      const m = sd(new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), BM(col)));
      m.position.set(x, y, z);
      g.add(m);
    };
    if (h > 90) {
      bl(w * 0.5, 0, h - w * 0.5, 0, c);
      bl(w * 0.34, w * 0.3, h - w * 0.95, w * 0.1, c + 0x0a140a);
      bl(w * 0.32, -w * 0.28, h - w * 1.1, -w * 0.12, c - 0x0a100a);
    } else {
      const m = sd(new THREE.Mesh(new THREE.SphereGeometry(w * 0.7, 16, 12), BM(c)));
      m.position.set(0, h - w * 0.5, 0);
      g.add(m);
    }
  } else if (k == "pendant") {
    const m = Cy(w / 2, h, c, 0, 0, 0, g, w * 0.22);
    m.material = new THREE.MeshLambertMaterial({ color: c, emissive: 0x6a4a1a });
    Cy(0.5, 78 - h, 0x222222, 0, h, 0, g);
  } else if (k == "globe") {
    // glowing opal glass globe (diameter w) on a black cord of length h running up to the ceiling
    const m = new THREE.Mesh(new THREE.SphereGeometry(w / 2, 20, 14), new THREE.MeshLambertMaterial({ color: 0xfff4dc, emissive: 0xc9a46a }));
    m.position.set(0, w / 2, 0);
    g.add(m);
    Cy(0.4, h - w, 0x1a1a1a, 0, w, 0, g);
  } else if (k == "washer") {
    // front-load washer or dryer: white cabinet, dark round door on the front (+z), control strip on top
    B(w, h, d, 0xf3f3f1, 0, 0, 0, g);
    const r = Math.min(w, h) * 0.36;
    const door = Cy(r, 3, 0x2c3338, 0, 0, 0, g, r);
    door.rotation.x = Math.PI / 2;
    door.position.set(0, h * 0.44, d / 2 + 1);
    const ring = Cy(r + 3, 1.5, 0xbfc3c6, 0, 0, 0, g, r + 3);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, h * 0.44, d / 2 + 0.3);
    B(w - 4, 9, 1, 0x2a2a2a, 0, h - 13, d / 2 + 0.2, g);
  } else if (k == "utilsink") {
    // white base cabinet with a stainless utility basin set into the top
    B(w, h - 22, d, 0xf3f3f1, 0, 0, 0, g);
    B(w, 22, d, 0xb9bec2, 0, h - 22, 0, g);
    B(w - 10, 2, d - 12, 0x8a9096, 0, h - 1.5, 0, g);
    B(w - 16, 1.2, 2, 0x9aa0a6, 0, (h - 22) * 0.55, d / 2 + 0.5, g);
    const f = Cy(1.6, 62, 0xc9ccce, 0, h, -d / 2 + 6, g);
  } else if (k == "pendantbar") {
    B(d, 4, w, c, 0, 0, 0, g);
    B(0.8, 78, 0.8, 0x222222, 0, 4, -w * 0.35, g);
    B(0.8, 78, 0.8, 0x222222, 0, 4, w * 0.35, g);
  } else if (k == "hood") {
    B(w, h, d, c, 0, 0, 0, g);
    B(34, 243 - 150 - h, 26, c, 0, h, 0, g);
  } else {
    B(w, h, d, c, 0, 0, 0, g);
  }
}
