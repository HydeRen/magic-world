import * as T from 'three';
const C = window.Veil,
  pi = Math.PI;
export function label(str, color = '#fff5cf', scale = 1) {
  const cv = document.createElement('canvas');
  cv.width = 384;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#211639';
  ctx.strokeText(str, 192, 46, 370);
  ctx.fillStyle = color;
  ctx.fillText(str, 192, 46, 370);
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  const n = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  n.scale.set(5.4 * scale, 0.9 * scale, 1);
  n.userData.label = true;
  return n;
}
export function gate(parent, x, y, z) {
  const group = new T.Group();
  parent.add(group);
  group.position.set(x, y, z);
  const ring = (r, t, c) =>
    new T.Mesh(
      new T.TorusGeometry(r, t, 6, 36),
      new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.38 })
    );
  for (const [r, t, c] of [
    [2.83, 0.32, 0x403257],
    [2.45, 0.09, 0xffc979],
    [2.29, 0.06, 0xc7a5ff],
  ]) {
    const m = ring(r, t, c);
    group.add(m);
    m.position.y = 2.35;
  }
  const disc = new T.Mesh(
    new T.CircleGeometry(2.4, 48),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { t: { value: 0 } },
      vertexShader:
        'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 u;uniform float t;void main(){float r=length(u);float v=sin(atan(u.y,u.x)*4.+r*15.-t*2.)*.12+.5*r*r;gl_FragColor=vec4(.24+v,.07+v*.67,.55+v,1.);}',
    })
  );
  group.add(disc);
  disc.position.y = 2.35;
  disc.onBeforeRender = () => (disc.material.uniforms.t.value = performance.now() / 1000);
  for (let i = 0; i < 9; i++) {
    const m = new T.Mesh(new T.OctahedronGeometry(0.26), new T.MeshBasicMaterial({ color: 0xffe8a0 }));
    m.position.set(2.85 * Math.cos((i * pi) / 8), 2.35 + 2.85 * Math.sin((i * pi) / 8), 0.32);
    m.scale.y = 1.65;
    m.rotation.z = (i * pi) / 8 - pi / 2;
    group.add(m);
  }
  const l = label('幻术大陆 · Lv.10', '#ffe1ac', 1.45);
  l.position.y = 6.45;
  group.add(l);
  return group;
}
// Bake nearby scenery into vertex-coloured sector meshes, never one draw per plank.
export function build(scene) {
  const chunks = new Map(),
    primitives = new Map(),
    labels = [];
  const color = new T.Color(),
    v = new T.Vector3(),
    mat = new T.Matrix4(),
    pose = new T.Matrix4(),
    q = new T.Quaternion(),
    e = new T.Euler();
  const surface = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  let building = null;
  let base = new T.Matrix4();
  function place(x, y, z, a = 0) {
    base.makeRotationY(a);
    base.setPosition(x, y, z);
  }
  function piece(k, x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) {
    let g = primitives.get(k);
    if (!g) {
      const raw =
        k === 0
          ? new T.BoxGeometry()
          : k === 1
            ? new T.ConeGeometry(0.5, 1, 8)
            : k === 2
              ? new T.CylinderGeometry(0.5, 0.5, 1, 8)
              : k === 3
                ? new T.OctahedronGeometry(0.5)
                : new T.ConeGeometry(0.707, 1, 4);
      g = raw.index ? raw.toNonIndexed() : raw;
      primitives.set(k, g);
    }
    q.setFromEuler(e.set(rx, ry, rz));
    pose.compose(v.set(x, y, z), q, new T.Vector3(w, h, d));
    mat.multiplyMatrices(base, pose);
    const key = building || Math.round(mat.elements[12] / 32) + ',' + Math.round(mat.elements[14] / 32);
    if (!chunks.has(key)) chunks.set(key, { p: [], c: [], building });
    const a = chunks.get(key);
    color.setHex(c);
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mat);
      a.p.push(v.x, v.y, v.z);
      a.c.push(color.r, color.g, color.b);
    }
  }
  const box = (...a) => piece(0, ...a),
    roof = (x, y, z, w, h, c) => piece(4, x, y, z, w, h, w, c, 0, pi / 4);
  const wood = 0x573654,
    gold = 0xe3a556,
    stone = 0x877a91,
    light = 0xffdb82;
  // Match the shared height field, but let Three frustum-cull each patch separately.
  const batches = [];
  for (let ix = -2; ix <= 2; ix++)
    for (let iz = -2; iz <= 2; iz++) {
      const terrain = new T.PlaneGeometry(130, 130, 32, 32).rotateX(-pi / 2).translate(ix * 130, 0, iz * 130),
        pos = terrain.attributes.position,
        colors = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          z = pos.getZ(i);
        pos.setY(i, C.height(x, z) - 0.08);
        color
          .setHex(x < -120 && z < 40 ? 0x708697 : z > 100 ? 0x629791 : 0x72ad86)
          .multiplyScalar(0.96 + 0.06 * Math.sin(x + z * 3));
        colors.push(color.r, color.g, color.b);
      }
      terrain.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      terrain.computeVertexNormals();
      terrain.computeBoundingSphere();
      const patch = new T.Mesh(terrain, surface);
      batches.push(patch);
      scene.add(patch);
    }
  for (let i = -18; i <= 18; i++)
    for (let j = -2; j <= 2; j++) {
      const c = [0xcbaea1, 0xdabda4, 0xc7aea4][Math.abs(i + j) % 3];
      box(i * 2, -0.045, j * 1.4, 1.97, 0.11, 1.37, c);
      if (Math.abs(i) >= 2) box(j * 1.4, -0.04, i * 2, 1.37, 0.11, 1.97, c);
    }
  for (let n = 0; n < 16; n++) {
    const a = (n * pi) / 8;
    place(0, 0, 0, a);
    box(0, 0.024, 4.7, 1.84, 0.04, 0.25, gold);
    if (n % 2 === 0) box(0, 0.03, 3.95, 0.65, 0.04, 0.65, 0x815c92, 0, pi / 4);
  }
  place(0, 0, 0);
  for (const [x, z, w, d] of C.walls.slice(C.houses.length)) {
    box(x, 1.2, z, w * 2, 2.4, d * 2, stone);
    box(x, 2.34, z, w * 2 + 0.22, 0.25, d * 2 + 0.22, 0xc4afab);
    for (let j = -14; j <= 14; j += 2)
      box(x + (w > 2 ? j : 0), 2.75, z + (d > 2 ? j : 0), 0.97, 0.73, 0.97, stone);
  }
  for (let s of [-1, 1])
    for (let t of [-1, 1])
      for (const [x, z] of [
        [36 * s, 36 * t],
        [36 * s, 6 * t],
        [6 * s, 36 * t],
      ]) {
        piece(2, x, 2.5, z, 3.4, 5, 3.4, stone);
        piece(2, x, 4.6, z, 3.7, 0.25, 3.7, gold);
        piece(1, x, 6.7, z, 4.6, 3.6, 4.6, 0x433a79);
        piece(3, x, 8.6, z, 0.54, 1, 0.54, light);
      }
  for (const b of C.houses) {
    building = b;
    const { x, z, kind: k, angle: a, i } = b;
    place(x, 0, z, a);
    const h = k === 'hall' || k === 'loft' ? 5.8 : k === 'church' ? 6.5 : 4.1;
    const c = [0x6746ae, 0x2e6087, 0xa44246, 0x287185, 0x533d7a, 0xb45a42, 0x55558f, 0x452d81][i % 8];
    box(0, h / 2, 0, 6, h, 5.65, i % 3 === 1 ? 0xffd9b0 : 0xffecc9);
    box(0, 0.3, 0, 6.32, 0.62, 5.95, stone);
    for (let side of [-1, 1]) {
      for (let t of [-1, 1]) box(2.92 * side, h / 2, t * 2.8, 0.27, h, 0.25, wood);
      for (let u of [-1, 1])
        box(3.01 * side, 2.08, u * 1.1, 0.12, 1.41, 1.26, wood),
          box(3.09 * side, 2.08, u * 1.1, 0.06, 1.16, 0.95, light);
      box(1.98 * side, 2, 2.9, 1.24, 1.52, 0.16, wood);
      for (let m of [-1, 1]) box(1.98 * side + 0.25 * m, 2, 3, 0.39, 1.19, 0.1, light);
      box(1.98 * side, 1.24, 3.08, 1.46, 0.19, 0.45, wood);
      box(1.98 * side, 1.44, 3.11, 1.31, 0.22, 0.41, i % 2 ? 0xc95d71 : 0x6d9971);
      if (h > 5) box(1.5 * side, 4.5, 2.86, 0.19, 3.1, 0.22, wood, 0, 0, side * 0.92);
    }
    box(0, h - 0.13, 0, 6.75, 0.3, 6.42, wood);
    box(0, 3.22, 0, 6.2, 0.18, 5.93, wood);
    box(0, 1.38, 2.94, 1.58, 2.8, 0.22, wood);
    box(0, 1.28, 3.08, 1.24, 2.52, 0.1, 0x935339);
    box(0.35, 1.18, 3.18, 0.15, 0.15, 0.17, gold);
    roof(0, h + 1.5, 0, 7.45, 3.4, c);
    roof(0, h + 2.19, 0, 5.5, 2.87, c);
    box(1.74, h + 1.49, -1, 1, 3, 0.92, stone);
    box(1.74, h + 3, -1, 1.15, 0.41, 1.12, wood);
    if (k === 'spire' || k === 'church') {
      piece(2, -1.6, 5, -0.7, 3.69, 10, 3.69, 0xffebce);
      piece(2, -1.6, 9.6, -0.7, 4.36, 0.59, 4.36, gold);
      for (let j = 0; j < 8; j++)
        box(
          -1.6 + 1.76 * Math.sin((j * pi) / 4),
          8.55,
          -0.7 + 1.76 * Math.cos((j * pi) / 4),
          0.64,
          1.31,
          0.28,
          0xffbd54,
          0,
          (j * pi) / 4
        );
      piece(1, -1.6, 12.1, -0.7, 5.6, 5.2, 5.6, c);
      piece(3, -1.6, 15.1, -0.7, 1, 2, 1, 0xffcd5d);
      if (k === 'church') {
        box(1, 7, 2.8, 0.32, 3, 0.3, gold);
        box(1, 7.6, 2.8, 2, 0.27, 0.3, gold);
      }
    }
    if (k === 'shop' || k === 'inn' || k === 'hall')
      for (let j = -3; j <= 3; j++) {
        box(j * 0.82, 3.12, 3.55, 0.83, 0.16, 1.95, j % 2 ? c : 0xffedbe, 0.26);
        box(j * 0.82, 2.74, 4.45, 0.82, 0.42, 0.17, j % 2 ? c : 0xffedbe);
      }
    if (k === 'forge') {
      box(2.05, 1.2, 3.26, 2, 2.5, 1.1, stone);
      box(2.05, 1, 3.86, 1.49, 1.43, 0.16, 0xff8321);
    }
    if (b.role) {
      box(0, 0.026, 4.9, 2.5, 0.05, 2.3, 0xd5b9a1);
      const l = label(b.name, '#ffe299', 1.18);
      l.position.set(b.nx, 3.72, b.nz);
      labels.push(l);
      scene.add(l);
    }
  }
  building = null;
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      place(x * 5.4, 0, z * 5.4);
      piece(2, 0, 0.2, 0, 1.5, 0.42, 1.5, stone);
      piece(2, 0, 1.55, 0, 0.18, 3, 0.18, wood);
      piece(2, 0, 2.93, 0, 0.8, 0.21, 0.8, gold);
      piece(3, 0, 3.58, 0, 0.91, 1.25, 0.91, 0xffd272);
      piece(1, 0, 4.12, 0, 1, 0.56, 1, wood);
      piece(3, 0, 4.54, 0, 0.3, 0.61, 0.3, gold);
      for (let i = 0; i < 6; i++) {
        const a = (i * pi) / 3;
        piece(3, 0.86 * Math.sin(a), 0.35, 0.86 * Math.cos(a), 1, 0.83, 0.92, 0x36735a);
        piece(3, 0.86 * Math.sin(a), 0.78, 0.86 * Math.cos(a), 0.39, 0.38, 0.39, i % 2 ? 0xff9881 : 0xffdda8);
      }
    }
  for (const s of [-1, 1])
    for (let j = -3; j <= 3; j++) {
      place(s * 5, 0, 10 * j);
      if (j)
        for (const a of [-1, 1]) {
          box(0, 0.19, a * 1.3, 1.03, 0.38, 2.59, stone);
          box(0, 0.52, a * 1.3, 0.97, 0.5, 2.46, 0x317058);
          for (let i = 0; i < 4; i++)
            piece(3, 0.1, 0.84, a * (0.4 + 0.52 * i), 0.45, 0.47, 0.44, i % 2 ? 0xc68df5 : 0xffdf9d);
        }
    }
  let seed = 40;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1540; i++) {
    const x = rand() * 618 - 309,
      z = rand() * 618 - 309;
    if (
      Math.max(Math.abs(x), Math.abs(z)) < 40 &&
      (Math.min(Math.abs(x), Math.abs(z)) < 6 || C.houses.some((b) => Math.hypot(x - b.x, z - b.z) < 6))
    )
      continue;
    place(x, C.height(x, z), z);
    const h = 3 + rand() * 5;
    if (i % 4 === 0) {
      piece(3, 0, 0.3, 0, 2, 1.8, 2, stone);
      continue;
    }
    box(0, 1, 0, 0.49, 2.2, 0.49, wood);
    const c = x < -120 ? 0x6b65ac : i % 7 === 1 ? 0xd88666 : i % 2 ? 0x286864 : 0x418260;
    piece(1, 0, h * 0.47, 0, h * 0.66, h * 0.68, h * 0.66, c);
    piece(1, 0, h * 0.76, 0, h * 0.51, h * 0.61, h * 0.51, c);
  }
  for (const z of C.zones.slice(1)) {
    const { x, z: y, id } = z;
    place(x, C.height(x, y), y);
    if (id === 3) {
      box(0, -0.12, 6, 44, 0.3, 25, 0x267ba0);
      for (let j = 0; j < 14; j++) box(0, 0.14, j, 5, 0.26, 0.96, 0xa37251);
    } else if (id === 4) {
      for (let j = -4; j <= 4; j++) piece(3, j * 2, 1, -3, 6, 14 - Math.abs(j) * 2, 7, stone);
      box(0, 1.8, 0, 4, 4, 1.5, 0x362449);
    } else
      for (let j = 0; j < 8; j++) {
        const a = (j * pi) / 4,
          h = id === 5 ? 8 : id === 2 ? 5 : 2;
        piece(2, 6 * Math.sin(a), h / 2, 6 * Math.cos(a), 1.56, h, 1.56, stone);
        piece(3, 6 * Math.sin(a), h, 6 * Math.cos(a), 1.8, 2, 1.8, id === 5 ? 0xd88aff : light);
      }
    const l = label(z.name, '#fff1a7', 2.1);
    l.position.set(x, C.height(x, y) + 10, y);
    scene.add(l);
    labels.push(l);
  }
  for (const q of C.frontiers) {
    const y = C.height(q.x, q.z);
    place(q.x, y, q.z);
    for (const side of [-1, 1]) {
      piece(2, side * 4, 2, 0, 1.3, 5, 1.3, stone);
      piece(3, side * 4, 5, 0, 2, 2, 2, 0xfc805e);
    }
    box(0, 4, 0, 9, 0.7, 1.2, stone);
    const l = label(q.name + ' · Lv.20', '#ffcc88', 2.1);
    l.position.set(q.x, y + 8, q.z);
    scene.add(l);
    labels.push(l);
  }
  for (const a of chunks.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(a.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(a.c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, surface);
    mesh.userData.house = a.building;
    scene.add(mesh);
    batches.push(mesh);
  }
  return (p, cam) => {
    for (const b of batches) {
      const s = b.geometry.boundingSphere;
      b.visible = Math.hypot(s.center.x - p.x, s.center.z - p.z) < 92 + s.radius;
      const h = b.userData.house;
      if (h && b.visible)
        for (let j = 1; j <= 12; j++) {
          let x = p.x + ((cam.position.x - p.x) * j) / 12,
            z = p.z + ((cam.position.z - p.z) * j) / 12;
          if (Math.abs(h.x - x) < 3.6 && Math.abs(h.z - z) < 3.6) {
            b.visible = false;
            break;
          }
        }
    }
    for (const l of labels) l.visible = Math.hypot(l.position.x - p.x, l.position.z - p.z) < 48;
  };
}
