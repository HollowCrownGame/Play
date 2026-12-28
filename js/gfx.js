// THE HOLLOW CROWN - graphics: shadows, ambient occlusion, ground mist, god rays, image-based light, fire, grass and weather.
// Everything here is cosmetic and local to each player. It adds to the renderer made in js/game.js and the world made in
// js/world.js, and every part can be switched off in Settings (js/settings.js: shadows, atmos, vegetation, weather).
(function () {
  const X = HC.Gfx = {}, W = HC.World, V3 = THREE.Vector3;
  const SV = () => HC.Settings.v;
  const SUN = X.SUN = new V3(0.15, 0.32, -0.94).normalize();     // where the eclipse hangs (js/world.js buildSky)
  const LIGHT = new V3(0.2, 0.5, -0.84).normalize();              // moonlight: the same side, a little steeper
  const LIGHT_IN = new V3(0.22, 0.92, -0.3).normalize();          // underground: a faint light from above, for contact shadows
  let renderer, scene, moon, gl2 = false, small = false;
  const NOISE = HC.Gfx_NOISE;
  X.NOISE = NOISE;

  // ================================================================ renderer
  X.init = function (r, s, m) {
    renderer = r; scene = s; moon = m; gl2 = r.capabilities.isWebGL2; small = !!HC.lowMem;
    X.setShadows(SV().shadows || 'off');
  };
  // 'off' | 'low' | 'high', at any time. Returns true when it changed (the materials then need a refresh)
  let shadowQ = 'off';
  X.setShadows = function (q) {
    if (q === shadowQ) return false; shadowQ = q;
    const m = moon;
    X.shadows = m.castShadow = q !== 'off';
    if (!X.shadows) return true;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    m.shadow.mapSize.setScalar(q === 'high' ? 2048 : 1024);
    if (m.shadow.map) { m.shadow.map.dispose(); m.shadow.map = null; }
    const c = m.shadow.camera, e = X.ext = q === 'high' ? 44 : 32;
    c.left = c.bottom = -e; c.right = c.top = e; c.near = 1; c.far = 230; c.updateProjectionMatrix();
    m.shadow.bias = -0.0006; m.shadow.normalBias = q === 'high' ? 0.05 : 0.08;
    scene.add(m.target); sweepT = 0; flagWorld();
    return true;
  };
  function flagWorld() {
    if (!W.terrain) return;                                  // not built yet: buildWorld calls this again
    W.terrain.receiveShadow = true;
    W.placed.forEach(p => p.o.traverse(o => flag(o)));
    W.chunks.forEach(l => l.forEach(c => c.group.children.forEach(o => flag(o))));
    (W.extraMeshes || []).forEach(o => { o.userData.gfx = false; flag(o, !o.userData.noCast); });
    ((HC.Game && HC.Game.npcRigs) || []).forEach(r => r.root.traverse(o => flag(o)));
    if (X.grass) X.grass.receiveShadow = true;
  }
  // the shadow map follows you, looking a little ahead of the camera, and moves in whole texels so edges never shimmer
  const _f = new V3(), _c = new V3(), _r = new V3(), _u = new V3(), Y = new V3(0, 1, 0);
  function aimMoon(cam, under) {
    const dir = under ? LIGHT_IN : LIGHT;
    cam.getWorldDirection(_f); _f.y = 0; _f.normalize();
    _c.copy(cam.position).addScaledVector(_f, under ? 9 : X.ext ? X.ext * 0.55 : 0);
    if (!under) _c.y = W.heightAt(_c.x, _c.z); else _c.y = 0;
    if (X.shadows) {
      const texel = X.ext * 2 / moon.shadow.mapSize.x;
      _r.crossVectors(Y, dir).normalize(); _u.crossVectors(dir, _r);
      const a = _c.dot(_r), b = _c.dot(_u);
      _c.addScaledVector(_r, Math.round(a / texel) * texel - a).addScaledVector(_u, Math.round(b / texel) * texel - b);
    }
    moon.target.position.copy(_c); moon.position.copy(_c).addScaledVector(dir, 110);
    moon.target.updateMatrixWorld();
  }
  const leafDepth = new Map();
  function flag(o, cast = true) {
    if (!o.isMesh || o.userData.gfx) return; o.userData.gfx = true;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.isMeshBasicMaterial || m.isShaderMaterial || m.transparent && m.opacity < 0.9 || /Glow|void/i.test(m.name || '')) return;
    o.receiveShadow = true; o.castShadow = cast;
    if (cast && m.alphaTest && m.map) {   // leaves: the shadow uses the cut-out shape, not the whole card
      if (!leafDepth.has(m.map)) leafDepth.set(m.map, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: 0.5, side: THREE.DoubleSide }));
      o.customDepthMaterial = leafDepth.get(m.map);
    }
  }
  let sweepT = 0;
  function sweep(dt) {                    // characters come and go (and change clothes): keep their shadows switched on
    if (!X.shadows || (sweepT -= dt) > 0) return; sweepT = 0.7;
    const G = HC.Game;
    // plants too far away to throw a shadow into the shadow map don't need to be drawn into it
    const cp = moon.target.position;
    W.chunks.forEach(l => l.forEach(c => { const near = Math.hypot(c.center.x - cp.x, c.center.z - cp.z) < X.ext + c.size * 0.71 + 10; if (c.near !== near) { c.near = near; c.group.children.forEach(o => { if (o.userData.caster === undefined) o.userData.caster = o.castShadow; o.castShadow = near && o.userData.caster; }); } }));
    G.players.forEach(p => p.avatar.root.traverse(o => flag(o)));
    G.enemies.forEach(e => { if (e.root.visible) e.root.traverse(o => flag(o)); });
  }

  // ================================================================ after the world is built
  X.buildWorld = function () {
    const full = SV().textures !== 'flat' && SV().lighting !== 'simple';
    if (X.shadows) flagWorld();
    if (gl2) heightTexture();
    buildFire();
    X.setPlants(SV().vegetation || 'off');
    buildRain();
    if (full) buildEnv();
  };

  // grass density at any time: the blades are rebuilt, the scattered ferns and tufts are thinned out
  let plantQ = null, plant0 = 0;
  X.setPlants = function (q) {
    if (q === plantQ) return; const k = HC.Settings.VEG[q] || 0; if (plantQ === null) plant0 = k; plantQ = q;
    if (X.grass) { scene.remove(X.grass); X.grass.geometry.dispose(); X.grass.material.dispose(); X.grass = null; }
    if (k && gl2 && X.hTex && (HC.Settings.built || SV()).textures !== 'flat') buildGrass(q === 'high' ? 20000 : 8000);
    W.chunks.forEach((l, key) => { if (/^(fern|grass):/.test(key)) l.forEach(c => c.group.children.forEach(o => { if (o.userData.all === undefined) o.userData.all = o.count; o.count = Math.round(o.userData.all * (plant0 ? Math.min(1, k / plant0) : 0)); })); });
  };

  // image-based light: metal and wet stone reflect a baked sky outdoors and dim torchlight underground
  function buildEnv() {
    const pm = new THREE.PMREMGenerator(renderer), tm = renderer.toneMapping, oe = renderer.outputEncoding;
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputEncoding = THREE.LinearEncoding;
    const bake = frag => {
      const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 24, 12);
      s.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 d; void main(){ vec3 v = normalize(d); vec3 c; ${frag} gl_FragColor = vec4(c, 1.0);\n#include <encodings_fragment>\n }` })));
      return pm.fromScene(s, 0.03, 1, 100).texture;
    };
    const S = `vec3 s = vec3(${SUN.x.toFixed(3)}, ${SUN.y.toFixed(3)}, ${SUN.z.toFixed(3)}); float a = max(0.0, dot(v, s)); float up = v.y * 0.5 + 0.5;`;
    X.env = {
      night: bake(S + 'c = mix(vec3(0.004,0.004,0.004), vec3(0.013,0.017,0.027), up) + vec3(1.0,0.72,0.44) * (pow(a, 90.0) * 1.3 + pow(a, 8.0) * 0.03);'),
      day: bake(S + 'c = mix(vec3(0.04,0.037,0.032), vec3(0.20,0.23,0.27), up) + vec3(1.0,0.93,0.8) * (pow(a, 60.0) * 3.0 + pow(a, 6.0) * 0.2);'),
      under: bake('c = vec3(0.010,0.010,0.013) + vec3(0.30,0.13,0.05) * pow(max(0.0, 1.0 - abs(v.y - 0.12) * 2.4), 3.0) * (0.5 + 0.5 * sin(atan(v.x, v.z) * 5.0)) * 0.35;'),
    };
    pm.dispose(); renderer.toneMapping = tm; renderer.outputEncoding = oe;
    scene.environment = X.env.night;
  }

  // the terrain height as a texture: grass stands on it and mist lies on it
  function heightTexture() {
    const N = 512, S = 1400, a = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat;
    const boxes = W.boxes || [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * S - S / 2, z = (j + 0.5) / N * S - S / 2, k = (j * N + i) * 4;
      a[k] = half(W.heightAt(x, z));
      // y: how thick grass may grow here; z: 0 = dry heath, 1 = deep forest green, 2 = ash
      const zone = W.zoneAt(x, z), pd = W.pathDist(x, z);
      let g = Math.min(1, Math.max(0, (pd - 1.6) / 2.6)) * (0.45 + 0.55 * Math.min(1, Math.max(0, W.fbm(x * 0.045, z * 0.045) * 2.2 + 0.75)));
      const cd = Math.hypot(x - W.CITADEL.x, z - W.CITADEL.z), ch = Math.hypot(x - W.CHURCH.x, z - W.CHURCH.z);
      if (cd < 66) g *= 0.12; else if (zone === 'citadel') g *= 0.5;
      if (Math.hypot(x - 1, z - 3) < 15) g *= 0.25;                 // the trodden village square
      if (ch < 9) g = 0;
      if (Math.hypot(x - W.CRATER.x, z - W.CRATER.z) < 30) g = 0;
      const e = 2.5, slope = Math.hypot(W.heightAt(x + e, z) - W.heightAt(x - e, z), W.heightAt(x, z + e) - W.heightAt(x, z - e)) / (2 * e);
      g *= 1 - Math.min(1, Math.max(0, (slope - 0.45) / 0.35));
      a[k + 1] = half(g); a[k + 2] = half(zone === 'forest' ? 1 : zone === 'citadel' ? 2 : zone === 'village' ? 0.35 : 0.1); a[k + 3] = half(1);
    }
    const t = X.hTex = new THREE.DataTexture(a, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }

  // ================================================================ grass: one patch of blades that travels with the camera
  const GU = { gT: { value: 0 }, gC: { value: new V3() }, gP: { value: new V3(0, -99, 0) }, gH: { value: null }, gW: { value: 1 }, gS: { value: 0 } };
  function buildGrass(n) {
    const S = 46, B = 8, geo = new THREE.InstancedBufferGeometry(), p = [], nn = [], idx = [], uv = [];
    let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let b = 0; b < B; b++) {
      const a = b / B * 6.283 + R(), r = 0.03 + R() * 0.24, cx = Math.cos(a) * r, cz = Math.sin(a) * r, w = 0.008 + R() * 0.009, h = 0.35 + R() * 0.75;
      const dx = Math.cos(a + 1.57) * w, dz = Math.sin(a + 1.57) * w, lx = Math.cos(a) * (0.12 + R() * 0.22), lz = Math.sin(a) * (0.12 + R() * 0.22), o = p.length / 3;
      p.push(cx - dx, 0, cz - dz, cx + dx, 0, cz + dz, cx - dx * 0.7 + lx * 0.3, h * 0.55, cz - dz * 0.7 + lz * 0.3, cx + dx * 0.7 + lx * 0.3, h * 0.55, cz + dz * 0.7 + lz * 0.3, cx + lx, h, cz + lz);
      for (let k = 0; k < 5; k++) { nn.push(0, 1, 0); uv.push(0, [0, 0, 0.55, 0.55, 1][k]); }
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const off = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { off[i * 4] = R() * S; off[i * 4 + 1] = R() * S; off[i * 4 + 2] = R(); off[i * 4 + 3] = R() * 6.283; }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); geo.instanceCount = n;
    GU.gH.value = X.hTex;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, GU);
      sh.vertexShader = `attribute vec4 aOff; uniform float gT, gW, gS; uniform vec3 gC, gP; uniform sampler2D gH; varying vec3 vG; varying float vTip;${NOISE}\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
          vec2 w = mod(aOff.xy - gC.xz, ${S.toFixed(1)}) - ${(S / 2).toFixed(1)} + gC.xz;
          vec4 H = texture2D(gH, (w + 700.0) / 1400.0);
          float far = 1.0 - smoothstep(${(S * 0.3).toFixed(1)}, ${(S * 0.49).toFixed(1)}, length(w - gC.xz));
          float grow = step(aOff.z, H.y) * far;
          float hgt = (0.22 + 0.62 * hc_n(w * 0.16) + 0.22 * fract(aOff.z * 37.0)) * grow * (H.z > 1.5 ? 0.6 : 1.0);
          float cs = cos(aOff.w), sn = sin(aOff.w);
          vec3 q = vec3(position.x * cs - position.z * sn, position.y * hgt, position.x * sn + position.z * cs);
          q.xz *= 0.4 + 0.9 * grow;
          float gust = hc_n(w * 0.07 + vec2(gT * 0.55, gT * 0.3)) * 2.0 - 0.7;
          float tip = uv.y * uv.y;
          q.xz += vec2(0.34, 0.2) * gust * tip * hgt * gW + 0.05 * sin(gT * 2.3 + aOff.w * 3.0) * tip * hgt;
          vec2 away = w - gP.xz; float near = 1.0 - smoothstep(0.15, 0.95, length(away));       // it parts around your legs
          q.xz += normalize(away + 0.001) * near * 0.45 * uv.y; q.y *= 1.0 - near * 0.55;
          vec3 transformed = vec3(w.x + q.x, H.x - 0.04 + q.y - (1.0 - step(0.01, grow)) * 50.0, w.y + q.z);
          vec3 dry = vec3(0.092, 0.080, 0.050), moss = vec3(0.036, 0.050, 0.022), ash = vec3(0.066, 0.062, 0.058);
          vG = H.z < 1.0 ? mix(dry, moss, clamp(H.z + (hc_n(w * 0.09) - 0.5) * 0.9, 0.0, 1.0)) : mix(moss, ash, H.z - 1.0);
          vG *= 0.65 + 0.7 * fract(aOff.z * 91.0); vG = mix(vG, vec3(0.20, 0.22, 0.26), gS * 0.75 * uv.y); vTip = uv.y;`);
      sh.fragmentShader = 'varying vec3 vG; varying float vTip;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= vG * (0.30 + 1.35 * vTip);');
    };
    const m = X.grass = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = !!X.shadows; m.userData.gfx = true; m.userData.isGrass = true; scene.add(m);
  }

  // ================================================================ fire: living flames, embers and soft halos on every light
  const FU = { fT: { value: 0 }, fA: { value: 1 } };
  function quads(list, per, vs, fs, uniforms, blending) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const n = list.length * per, A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    list.forEach((s, i) => { for (let k = 0; k < per; k++) { const j = (i * per + k) * 4; A.set([s.x, s.y, s.z, s.s], j); B.set([s.c.r, s.c.g, s.c.b, (i * 0.618 + k * 0.137) % 1], j); } });
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: 'attribute vec4 iA, iB; varying vec2 vUv; varying vec4 vB; varying float vF;\n' + vs, fragmentShader: 'varying vec2 vUv; varying vec4 vB; varying float vF;\n' + fs, transparent: true, depthWrite: false, blending: blending || THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 5; m.userData.gfx = true; scene.add(m); return m;
  }
  X.refire = () => { ['halos', 'flames', 'embers'].forEach(k => { if (X[k]) { scene.remove(X[k]); X[k].geometry.dispose(); X[k].material.dispose(); X[k] = null; } }); buildFire(); };   // lights were added after the world was built
  function buildFire() {
    const flames = [], halos = [];
    W.lightSources.forEach(s => {
      if (s.intensity <= 0) return;
      halos.push({ x: s.pos.x, y: s.pos.y, z: s.pos.z, s: Math.min(3.4, 0.7 + s.dist * 0.11) * (s.flicker < 0.2 ? 0.8 : 1), c: s.color });
      if (s.fire) flames.push({ x: s.fire.x, y: s.fire.y, z: s.fire.z, s: s.fire.s, c: s.color });
    });
    if (halos.length) X.halos = quads(halos, 1, `uniform float fT; void main(){ vUv = uv; vB = iB; vec4 mv = viewMatrix * vec4(iA.xyz, 1.0); float d = -mv.z;
        vF = exp(-d * 0.022) * smoothstep(0.6, 3.5, d) * (0.86 + 0.14 * sin(fT * 11.0 + iB.w * 50.0) * sin(fT * 6.7 + iB.w * 20.0));
        mv.xy += position.xy * iA.w * 2.0; mv.z += min(0.5, d * 0.1); gl_Position = projectionMatrix * mv; }`,
      `uniform float fA; void main(){ float r = length(vUv - 0.5) * 2.0; float g = pow(max(0.0, 1.0 - r), 2.6); gl_FragColor = vec4(vB.rgb * g * vF * 0.34 * fA, 1.0); }`, FU);
    if (!flames.length) return;
    X.flames = quads(flames, 2, `uniform float fT; void main(){ vUv = uv; vB = iB; vec4 wp = vec4(iA.xyz, 1.0); vec3 toC = cameraPosition - wp.xyz; float d = length(toC); vF = step(d, 95.0);
        vec3 r = normalize(vec3(toC.z, 0.0, -toC.x)); float k = 0.8 + iB.w * 0.35;
        wp.xyz += r * position.x * iA.w * 0.95 * k + vec3(0.0, (position.y + 0.5) * iA.w * 1.5 * k, 0.0) + normalize(toC) * 0.05 * iB.w; gl_Position = projectionMatrix * viewMatrix * wp * vec4(vec3(vF), 1.0); }`,
      `uniform float fT; ${NOISE} void main(){ vec2 u = vec2((vUv.x - 0.5) * 2.0, vUv.y); float sd = vB.w * 40.0;
        float n = hc_n(vec2(u.x * 2.2 + sd, u.y * 2.6 - fT * 3.1)) * 0.65 + hc_n(vec2(u.x * 5.0 - sd, u.y * 5.5 - fT * 5.2)) * 0.35;
        u.x += (n - 0.5) * 0.75 * u.y; float w = (0.62 - 0.55 * u.y) * smoothstep(0.0, 0.12, u.y);
        float f = smoothstep(w, w * 0.15, abs(u.x)) * smoothstep(1.0, 0.25, u.y + (0.5 - n) * 0.75);
        vec3 c = mix(vec3(1.5, 0.16, 0.02), vec3(2.6, 0.95, 0.16), f) + vec3(1.0, 0.9, 0.5) * pow(f, 3.0) * smoothstep(0.55, 0.0, u.y);
        gl_FragColor = vec4(c * f * 1.15, 1.0); }`, FU);
    X.embers = quads(flames, small ? 3 : 9, `uniform float fT; void main(){ vUv = uv; vB = iB; float h = fract(iB.w * 7.13), p = fract(fT * (0.22 + 0.2 * h) + iB.w * 13.0), a = iB.w * 62.8;
        vec3 w = iA.xyz + vec3(cos(a + p * 3.0) * (0.12 + p * 0.55), 0.35 + p * (1.8 + h * 1.6), sin(a * 1.7 + p * 2.4) * (0.12 + p * 0.55)) * iA.w;
        vec4 mv = viewMatrix * vec4(w, 1.0); vF = (1.0 - p) * smoothstep(0.0, 0.1, p) * step(-mv.z, 45.0); mv.xy += position.xy * (0.022 + 0.02 * h); gl_Position = projectionMatrix * mv; }`,
      `void main(){ float g = smoothstep(0.5, 0.0, length(vUv - 0.5)); gl_FragColor = vec4(vec3(3.2, 1.0, 0.2) * g * vF, 1.0); }`, FU);
  }

  // ================================================================ weather: clear, heavy mist, rain, storm
  // Everyone's clock picks the same weather for the same few minutes, so co-op partners share it with no network traffic.
  const WX = X.weather = { kind: 'clear', rain: 0, mist: 0, wind: 1, flash: 0, wet: 0, next: 6, force: null };
  const RU = { rT: { value: 0 }, rA: { value: 0 }, rS: { value: 0 }, rC: { value: new V3() }, rL: { value: new THREE.Color(0x8fa3c0) } };
  function buildRain() {
    const n = small ? 700 : 2600, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), a = new Float32Array(n * 3);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 3)); g.instanceCount = n;
    const m = X.rain = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: RU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 iA; uniform float rT, rS; uniform vec3 rC; varying vec2 vUv; varying float vF; void main(){ vUv = uv;
        if (rS > 0.5) {   // snow: slow, small, drifting
          vec3 B = vec3(30.0, 16.0, 30.0); vec3 p = mod(iA * B - vec3(rT * 0.7 + sin(rT * 0.5 + iA.y * 40.0) * 0.8, rT * (1.1 + iA.x * 0.7), rT * 0.35 + cos(rT * 0.4 + iA.x * 50.0) * 0.8) - rC, B) - B * 0.5 + rC;
          vec4 mv = viewMatrix * vec4(p, 1.0); vF = smoothstep(15.0, 7.0, -mv.z) * smoothstep(0.4, 1.4, -mv.z) * 2.6; mv.xy += position.xy * (0.035 + 0.04 * iA.z); gl_Position = projectionMatrix * mv; return; }
        vec3 B = vec3(34.0, 18.0, 34.0); vec3 p = mod(iA * B - vec3(rT * 2.6, rT * (21.0 + iA.x * 5.0), rT * 1.2) - rC, B) - B * 0.5 + rC;
        vec3 v = normalize(vec3(-0.11, -1.0, -0.05)), t = normalize(cameraPosition - p), r = normalize(cross(v, t)); float d = distance(cameraPosition, p);
        p += r * position.x * (0.007 + d * 0.0009) + v * position.y * 0.75; vF = smoothstep(17.0, 8.0, d) * smoothstep(0.5, 2.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'uniform float rA, rS; uniform vec3 rL; varying vec2 vUv; varying float vF; void main(){ if (rS > 0.5) { gl_FragColor = vec4(vec3(0.62, 0.68, 0.78), smoothstep(0.5, 0.1, length(vUv - 0.5)) * vF * rA * 0.34); return; } float a = (1.0 - abs(vUv.x - 0.5) * 2.0) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y); gl_FragColor = vec4(rL, a * vF * rA * 0.34); }' }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 6; m.userData.gfx = true; scene.add(m);
  }
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  X.pickWeather = slot => { const r = hash(slot); return r < 0.10 ? 'storm' : r < 0.28 ? 'rain' : r < 0.45 ? 'mist' : 'clear'; };
  function tickWeather(dt, t, under) {
    let want = WX.force || (SV().weather === false ? 'clear' : X.pickWeather(Math.floor(Date.now() / 210000)));
    if (X.winter && !WX.force && want !== 'clear') want = 'snow';                     // the winter feast: whatever falls, falls white
    WX.kind = want;
    const k = 1 - Math.exp(-dt * (WX.force ? 0.6 : 0.12)), R = want === 'storm' ? 1 : want === 'rain' ? 0.6 : want === 'snow' ? 0.8 : 0, M = want === 'mist' ? 1 : want === 'storm' ? 0.35 : want === 'rain' ? 0.25 : want === 'snow' ? 0.3 : 0;
    if (want === 'snow') WX.snow = true; else if (R > 0) WX.snow = false; RU.rS.value = WX.snow ? 1 : 0;
    { const sn = want === 'snow' ? 1 : X.winter ? 0.78 : 0; if (WX.cover === undefined) WX.cover = sn; WX.cover += (sn - WX.cover) * (1 - Math.exp(-dt * 0.05)); W.groundU.snow.value = WX.cover; GU.gS.value = WX.cover; }
    WX.rain += (R - WX.rain) * k; WX.mist += (M - WX.mist) * k; WX.wind += ((want === 'storm' ? 2.1 : want === 'rain' ? 1.4 : want === 'mist' ? 0.45 : 1) - WX.wind) * k;
    WX.wet += ((R > 0 && !WX.snow ? 1 : 0) - WX.wet) * (1 - Math.exp(-dt * 0.05));
    const vis = under ? 0 : Math.max(0, WX.rain - 0.03);
    X.rain.visible = vis > 0.01; RU.rA.value = Math.min(1, vis * 1.2); RU.rT.value = t % 600;
    WX.flash = Math.max(0, WX.flash - dt * 2.4);
    if (want === 'storm' && WX.rain > 0.5 && (WX.next -= dt) <= 0) {
      WX.next = 9 + Math.random() * 22; const dist = Math.random();
      if (!under && !X.calm()) { WX.flash = 1 - dist * 0.55; if (Math.random() < 0.6) setTimeout(() => { WX.flash = Math.max(WX.flash, 0.8 - dist * 0.4); }, 130); }
      HC.Audio.play('thunder', null, (under ? 0.25 : 1) * (1.1 - dist * 0.6), { delay: 0.3 + dist * 3.2, rev: 1.2, rate: 0.85 + Math.random() * 0.3 });
    }
  }
  // a command (or an easter egg) can take over the sky for a while
  X.setWeather = (kind, secs) => { WX.force = kind; clearTimeout(WX.back); if (kind && secs) WX.back = setTimeout(() => { WX.force = null; }, secs * 1000); };
  X.calm = () => SV().flashes === false;    // accessibility: no lightning flashes

  // ================================================================ atmosphere pass: occlusion, mist and shafts of light from the depth buffer
  const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  X.AtmosPass = function (camera, quality) {
    const hi = quality === 'high', AO = hi ? 12 : 7, MS = hi ? 7 : 4, RS = hi ? 18 : 10;
    const rtOpt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
    const rtA = new THREE.WebGLRenderTarget(4, 4, rtOpt), rtB = rtA.clone();
    const U = this.U = { tDepth: { value: null }, tH: { value: X.hTex || null }, invP: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, camW: { value: new THREE.Matrix4() }, cp: { value: new V3() },
      time: { value: 0 }, sun: { value: new V3() }, res: { value: new THREE.Vector2() }, mist: { value: 0 }, under: { value: 0 }, ray: { value: 0 }, wind: { value: 1 } };
    const gather = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: U, vertexShader: QUAD_VS, fragmentShader: `
      uniform sampler2D tDepth, tH; uniform mat4 invP, P, camW; uniform vec3 cp, sun; uniform vec2 res; uniform float time, mist, under, ray, wind; varying vec2 vUv; ${NOISE}
      vec3 vp(vec2 u){ float z = texture2D(tDepth, u).x; vec4 c = invP * vec4(vec3(u, z) * 2.0 - 1.0, 1.0); return c.xyz / c.w; }
      void main(){
        float z0 = texture2D(tDepth, vUv).x; vec3 p = vp(vUv); float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float ao = 1.0;
        if (z0 < 0.99999 && -p.z < 70.0) {
          vec2 e = 1.0 / res; vec3 r = vp(vUv + vec2(e.x, 0.0)) - p, l = p - vp(vUv - vec2(e.x, 0.0)), u = vp(vUv + vec2(0.0, e.y)) - p, d = p - vp(vUv - vec2(0.0, e.y));
          vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
          float R = 0.85, sc = min(0.16, R * P[1][1] * 0.5 / -p.z), occ = 0.0;
          for (int i = 0; i < ${AO}; i++) {
            float f = (float(i) + 0.5) / ${AO}.0, a = (float(i) * 2.399963 + ign * 6.2831853);
            vec2 o = vec2(cos(a) * res.y / res.x, sin(a)) * sc * sqrt(f); vec3 v = vp(vUv + o) - p; float dd = dot(v, v);
            occ += max(0.0, dot(v, n) - 0.025 - 0.0035 * -p.z) / (dd + 0.05) * step(dd, R * R * 2.2);
          }
          ao = clamp(1.0 - occ * ${(2.1 / AO).toFixed(3)} * 0.62, 0.0, 1.0);
        }
        // mist that lies on the ground, drifting
        float m = 0.0;
        if (mist > 0.001) {
          vec3 dir = mat3(camW) * p; float len = min(length(dir), 60.0); dir = normalize(dir); float st = len / ${MS}.0, T = 0.0;
          for (int i = 0; i < ${MS}; i++) {
            float s = (float(i) + ign) * st; vec3 q = cp + dir * s;
            float g = under > 0.5 ? 0.0 : texture2D(tH, (q.xz + 700.0) / 1400.0).x; float h = max(0.0, q.y - g);
            float n = hc_n(q.xz * 0.085 + time * vec2(0.10, 0.05) * wind) * 0.65 + hc_n(q.xz * 0.27 - time * vec2(0.07, 0.11) * wind + h * 0.3) * 0.35;
            T += exp(-h * 0.85) * smoothstep(0.28, 0.85, n) * st;
          }
          m = 1.0 - exp(-T * 0.085 * mist);
        }
        // shafts of eclipse light between silhouettes
        float g = 0.0;
        if (ray > 0.001) { vec2 d = (sun.xy - vUv) / ${RS}.0 * 0.92, u = vUv + d * ign; float w = 1.0;
          for (int i = 0; i < ${RS}; i++) { vec2 c = clamp(u, 0.001, 0.999); float s = step(0.99999, texture2D(tDepth, c).x) * step(abs(u.x - c.x) + abs(u.y - c.y), 0.02); vec2 q = (u - sun.xy) * vec2(res.x / res.y, 1.0); g += s * w * exp(-dot(q, q) * 26.0); w *= 0.95; u += d; }
          g = g / ${RS}.0 * ray; }
        gl_FragColor = vec4(ao, g, m, -p.z);
      }` });
    const blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, e: { value: new THREE.Vector2() } }, vertexShader: QUAD_VS, fragmentShader: `
      uniform sampler2D t; uniform vec2 e; varying vec2 vUv; void main(){ vec4 c = texture2D(t, vUv); vec3 s = c.rgb; float w = 1.0;
        for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { if (i == 0 && j == 0) continue; vec4 q = texture2D(t, vUv + vec2(float(i), float(j)) * e); float k = exp(-abs(q.a - c.a) * 3.0 / (0.3 + c.a * 0.06)); s += q.rgb * k; w += k; }
        gl_FragColor = vec4(s / w, c.a); }` });
    const CU = this.CU = { tDiffuse: { value: null }, tA: { value: null }, tDepth: U.tDepth, invP: U.invP, e: { value: new THREE.Vector2() }, fogC: { value: new THREE.Color() }, rayC: { value: new THREE.Color() }, dens: { value: 0.02 }, sunV: { value: new V3() }, aoOn: { value: 1 } };
    const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: CU, vertexShader: QUAD_VS, fragmentShader: `
      uniform sampler2D tDiffuse, tA, tDepth; uniform mat4 invP; uniform vec2 e; uniform vec3 fogC, rayC, sunV; uniform float dens, aoOn; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv); float z = texture2D(tDepth, vUv).x; vec4 q = invP * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); vec3 vpos = q.xyz / q.w; float d = -vpos.z;
        vec3 s = vec3(0.0); float w = 1e-4;
        for (int i = 0; i < 4; i++) { vec4 a = texture2D(tA, vUv + (vec2(i == 1 || i == 3 ? 1.0 : 0.0, i > 1 ? 1.0 : 0.0) - 0.5) * e); float k = 1.0 / (0.02 + abs(a.a - d) / (0.1 + d * 0.05)); s += a.rgb * k; w += k; }
        s /= w;
        float fog = z < 0.99999 ? exp(-dens * dens * d * d) : 0.0;                       // fogged surfaces lose their creases
        float ao = mix(1.0, s.r, aoOn * fog);
        c.rgb *= mix(vec3(ao * ao) * vec3(1.0, 0.97, 0.94), vec3(ao), ao);
        float tow = pow(max(0.0, dot(normalize(vpos), sunV)), 5.0);                       // mist glows on the eclipse's side
        c.rgb = mix(c.rgb, fogC * 1.25 + rayC * tow * 0.035, s.b);
        float inDisc = z >= 0.99999 ? smoothstep(0.99845, 0.99795, dot(normalize(vpos), sunV)) : 1.0;   // the moon itself stays black
        c.rgb += rayC * s.g * inDisc;
        gl_FragColor = c;
      }` });
    const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gather), sc = new THREE.Scene(); mesh.frustumCulled = false; sc.add(mesh);
    const draw = (r, m, rt) => { mesh.material = m; r.setRenderTarget(rt); r.render(sc, cam2); };
    this.dispose = () => { rtA.dispose(); rtB.dispose(); [gather, blur, comp].forEach(m => m.dispose()); mesh.geometry.dispose(); };
    this.enabled = true; this.needsSwap = true; this.clear = false; this.renderToScreen = false;
    this.setSize = (w, h) => { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); rtA.setSize(a, b); rtB.setSize(a, b); U.res.value.set(a, b); blur.uniforms.e.value.set(1 / a, 1 / b); CU.e.value.set(1 / a, 1 / b); };
    this.render = (r, write, read) => {
      U.tDepth.value = read.depthTexture; U.invP.value.copy(camera.projectionMatrixInverse); U.P.value.copy(camera.projectionMatrix); U.camW.value.copy(camera.matrixWorld); U.cp.value.copy(camera.position);
      if (!U.tH.value) U.tH.value = X.hTex || null;
      const s = _f.copy(camera.position).addScaledVector(SUN, 500).project(camera), facing = _c.copy(SUN).transformDirection(camera.matrixWorldInverse);
      CU.sunV.value.copy(facing); U.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, 0);
      U.ray.value = facing.z < -0.05 ? X.rayAmt * Math.max(0, 1 - Math.max(0, Math.max(Math.abs(s.x), Math.abs(s.y)) - 1) * 1.6) : 0;
      const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
      draw(r, gather, rtA); blur.uniforms.t.value = rtA.texture; draw(r, blur, rtB);
      CU.tDiffuse.value = read.texture; CU.tA.value = rtB.texture; draw(r, comp, this.renderToScreen ? null : write);
      r.shadowMap.autoUpdate = auto;
    };
  };
  X.rayAmt = 0;
  // give the composer's buffers a readable depth buffer, and slot the pass in after the scene is drawn
  X.attach = function (composer, camera) {
    const q = SV().atmos || 'off'; if (q === 'off' || !gl2) return null;
    [composer.renderTarget1, composer.renderTarget2].forEach(rt => { rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height); rt.depthTexture.type = THREE.UnsignedIntType; });
    const p = X.pass = new X.AtmosPass(camera, q); composer.addPass(p); return p;
  };

  // ================================================================ each frame
  const _k = new THREE.Color();
  X.tick = function (dt, t, camera, me) {
    if (!scene || !moon) return;
    const G = HC.Game, under = W.isUnder(me.zone), dv = G.dayVis || 0, bl = G.bloodVis || 0;
    aimMoon(camera, under); sweep(dt);
    if (X.rain) tickWeather(dt, t, under);
    FU.fT.value = t % 1000; FU.fA.value = 1 - dv * 0.75;
    if (X.grass) {
      X.grass.visible = !under && camera.position.x < 1500; camera.getWorldDirection(_f); _f.y = 0; _f.normalize();
      GU.gT.value = t % 1000; GU.gC.value.copy(camera.position).addScaledVector(_f, 15); GU.gP.value.copy(me.pos); GU.gW.value = WX.wind;
    }
    if (X.rain && X.rain.visible) RU.rC.value.copy(camera.position);
    if (W.foliage) { W.foliage.t.value = t % 1000; W.foliage.w.value = WX.wind; }
    if (W.groundU) W.groundU.wet.value = WX.wet;
    if (X.env) { const e = under ? X.env.under : dv > 0.5 ? X.env.day : X.env.night; if (scene.environment !== e) scene.environment = e; }
    const sky = W.skyMat.uniforms; if (sky.flash) { sky.flash.value = WX.flash; sky.cloud.value = 0.35 + 0.65 * Math.max(WX.rain, WX.mist * 0.6); }
    if (WX.flash > 0.01 && !under) moon.intensity = Math.max(moon.intensity, WX.flash * 2.2);
    X.rayAmt = under ? 0 : (1 - WX.rain * 0.6) * (0.2 - 0.06 * dv);
    if (X.pass) {
      const z = me.zone, base = { village: 0.75, wilds: 0.6, forest: 1.25, crater: 1.3, citadel: 0.5, catacombs: 0.6, brotherArena: 0.9, nave: 1.1, bellArena: 1.1, below: 0.8, kingArena: 0.9 }[z] || 0.6;
      const m = X.pass.U, c = X.pass.CU, k = 1 - Math.exp(-dt * 0.8);
      m.mist.value += ((under ? base : (base + WX.mist * 1.6) * (1 - 0.55 * dv)) * Math.min(1.5, G.fogMul || 1) - m.mist.value) * k; m.under.value = under ? 1 : 0; m.time.value = t % 2000; m.wind.value = WX.wind;
      c.dens.value = scene.fog.density; c.fogC.value.copy(scene.fog.color); if (under) c.fogC.value.lerp(_k.setHex(me.zone === 'nave' || me.zone === 'bellArena' ? 0x141b21 : 0x1a1410), 0.4);
      c.rayC.value.setRGB(1.0, 0.72, 0.42).lerp(_k.setRGB(1.0, 0.16, 0.07), bl).lerp(_k.setRGB(1, 0.93, 0.82), dv * 0.8);
    }
  };
})();
