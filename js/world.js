// THE HOLLOW CROWN - world: a 1.4 km kingdom (terrain, five regions, three underground places),
// collision, light sources, sky, vegetation streaming.
(function () {
  const W = HC.World = {};
  const V3 = THREE.Vector3;
  // shared by the world's shaders and js/gfx.js
  HC.Gfx_NOISE = `
    float hc_h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float hc_n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hc_h(i), hc_h(i + vec2(1,0)), f.x), mix(hc_h(i + vec2(0,1)), hc_h(i + vec2(1,1)), f.x), f.y); }
  `;

  // ------------------------------------------------------------ noise
  function hash(x, y) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967295;
  }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }
  function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += vnoise(x * f, y * f) * a; f *= 2.03; a *= 0.5; } return s; }
  W.fbm = fbm;
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  let seed = 1337;
  W.rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const rand = W.rand;

  // ------------------------------------------------------------ the map
  W.WATER_Y = 0.12;
  W.LAKE_Y = -19.55;
  W.START = new V3(0, 0, 150);
  W.CHURCH = new V3(0, 0, -38);
  W.BELL_POS = new V3(0, 14, -28.5);
  W.GRAVE = new V3(34, 0, -26);
  W.CRYPT = new V3(42, 0, -38);
  W.PILGRIM = new V3(10.5, 0, 6.5);
  W.HEART = new V3(-380, 0, -40);          // Weeping Sentinel
  W.WHISPER = new V3(-262, 0, -96);
  W.HERMIT = new V3(-172, 0, 44);
  W.CRATER = new V3(430, 0, 80);           // Sunken Cathedral
  W.CATH_FLOOR = -20;
  W.CATH_DOOR = new V3(401, 0, 80);
  W.CITADEL = new V3(0, 0, -500);          // Ashen Citadel courtyard (Ser Corvane)
  W.CIT_H = 38;
  W.GATEHOUSE = new V3(0, 0, -452);
  W.KEEP_DOOR = new V3(0, 0, -527);
  W.GALLOWS = new V3(112, 0, -108);
  W.TOWER = new V3(205, 0, 255);
  W.HAMLET = new V3(-130, 0, 190);
  W.SHRINES = {
    village: { name: 'Village Ember', pos: new V3(7, 0, 9) },
    hermit: { name: "Hermit's Ember", pos: new V3(-166, 0, 52) },
    rim: { name: 'Crater Rim Ember', pos: new V3(296, 0, 64) },
    gate: { name: 'Citadel Road Ember', pos: new V3(6, 0, -342) },
    catacombs: { name: 'Catacomb Ember', dungeon: 'catacombs', cell: [5, 9] },
    nave: { name: 'Narthex Ember', dungeon: 'cathedral', cell: [17, 4] },
    below: { name: "Ember of the Below", dungeon: 'below', cell: [5, 9] },
  };
  const PATHS = [
    [[0, 175], [0, 120], [0, 60], [2, 12]],                                                      // south road
    [[-4, 4], [-40, 2], [-90, -6], [-150, -10], [-200, 10], [-260, -30], [-320, -36], [-365, -40]],  // west road → Blackroot
    [[6, -6], [22, -14], [36, -26], [41, -34]],                                                  // graveyard
    [[-200, 10], [-172, 40]],                                                                    // hermit
    [[-260, -30], [-262, -90]],                                                                  // whisper glade trail
    [[30, 4], [100, 20], [180, 30], [250, 55], [296, 64], [330, 74], [370, 80], [398, 80]],     // east road → crater
    [[0, -60], [12, -130], [-18, -210], [8, -280], [4, -340], [0, -420], [0, -448]],             // north road → citadel
    [[100, 20], [112, -100]], [[0, 120], [120, 200], [200, 250]], [[-40, 2], [-90, 120], [-130, 185]],
  ];
  function segDist(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  }
  function pathDist(x, z) { let d = 1e9; for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1])); return d; }
  W.pathDist = pathDist;
  W.PATHS = PATHS;

  function baseH(x, z) {
    let h = fbm(x * 0.005, z * 0.005) * 22 + fbm(x * 0.025 + 9, z * 0.025) * 2.6;
    const d = Math.hypot(x, z);
    h += sstep(560, 690, d) * 95 * (0.7 + 0.5 * fbm(x * 0.01, z * 0.01));
    // citadel plateau
    const cd = Math.hypot(x - W.CITADEL.x, z - W.CITADEL.z);
    h = lerp(h, W.CIT_H + fbm(x * 0.03, z * 0.03) * 1.2, 1 - sstep(95, 210, cd));
    h = lerp(h, W.CIT_H, 1 - sstep(62, 80, cd));
    // the crater of the Sunken Cathedral
    const kd = Math.hypot(x - W.CRATER.x, z - W.CRATER.z);
    h = lerp(h, h - 24 * (1 - sstep(40, 128, kd)) + 4 * Math.exp(-Math.pow((kd - 118) / 14, 2)), 1);
    h = lerp(h, W.CATH_FLOOR, 1 - sstep(44, 60, kd));
    // village basin + plateaus
    const vd = Math.hypot(x, z - 5);
    h = lerp(h, fbm(x * 0.06, z * 0.06) * 0.6 + 0.02, 1 - sstep(42, 86, vd));
    h = lerp(h, 0.75, 1 - sstep(16, 24, Math.hypot(x - W.CHURCH.x, z - W.CHURCH.z)));
    h = lerp(h, 0.6, 1 - sstep(13, 20, Math.hypot(x - W.GRAVE.x, z - W.GRAVE.z)));
    h = lerp(h, 0.45, 1 - sstep(6, 11, Math.hypot(x - 7, z - 9)));
    // clearings
    h = lerp(h, clearH.heart, 1 - sstep(26, 40, Math.hypot(x - W.HEART.x, z - W.HEART.z)));
    h = lerp(h, clearH.hermit, 1 - sstep(12, 22, Math.hypot(x - W.HERMIT.x, z - W.HERMIT.z)));
    // roads: smoothed and slightly sunken
    const pd = pathDist(x, z);
    h -= (1 - sstep(1.8, 5.5, pd)) * 0.35;
    return h;
  }
  const clearH = { heart: 0, hermit: 0 };

  const TS = 1400;
  let TSEG = 350, TSTEP = TS / TSEG;   // terrain resolution comes from the Terrain detail setting
  let hgrid;
  W.heightAt = function (x, z) {
    if (x > 1500) return 0;
    const gx = (x + TS / 2) / TSTEP, gz = (z + TS / 2) / TSTEP;
    const ix = Math.max(0, Math.min(TSEG - 1, Math.floor(gx))), iz = Math.max(0, Math.min(TSEG - 1, Math.floor(gz)));
    const fx = Math.min(1, Math.max(0, gx - ix)), fz = Math.min(1, Math.max(0, gz - iz));
    const R = TSEG + 1;
    const a = hgrid[iz * R + ix], b = hgrid[iz * R + ix + 1], c = hgrid[(iz + 1) * R + ix], d = hgrid[(iz + 1) * R + ix + 1];
    if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz;
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  W.waterAt = () => -999;   // no water anywhere

  // ------------------------------------------------------------ zones
  W.zoneAt = function (x, z) {
    if (x > 1500) {
      const dg = W.dungeonAt(x, z);
      if (!dg) return 'dungeon';
      const cz = (z - dg.DZ) / dg.CELL;
      if (dg.key === 'catacombs') return cz >= 56 ? 'brotherArena' : 'catacombs';
      if (dg.key === 'cathedral') return cz >= 58 ? 'bellArena' : 'nave';
      return cz >= 56 ? 'kingArena' : 'below';
    }
    if (Math.hypot(x, z - 5) < 85) return 'village';
    if (Math.hypot(x - W.CITADEL.x, z - W.CITADEL.z) < 150) return 'citadel';
    if (Math.hypot(x - W.CRATER.x, z - W.CRATER.z) < 140) return 'crater';
    if (x < -150) return 'forest';
    return 'wilds';
  };
  W.AREAS = {
    village: 'The Drowned Village', wilds: 'The Old Roads of Veyr', forest: 'Blackroot Forest', crater: 'The Sunken Cathedral',
    citadel: 'The Ashen Citadel', catacombs: 'The Catacombs', brotherArena: 'The Ossuary Deep', nave: 'The Drowned Nave',
    bellArena: 'Foot of the Bell Tower', below: "The King's Below", kingArena: 'The Seat of the Seal',
  };
  W.areaName = z => W.AREAS[z] || '';
  // what is underfoot, for footsteps
  W.surfaceAt = function (x, z) {
    if (x > 1500 || Math.hypot(x - W.CITADEL.x, z - W.CITADEL.z) < 62 || Math.hypot(x - W.CHURCH.x, z - W.CHURCH.z) < 11) return 'stone';
    if (pathDist(x, z) < 2.4) return 'gravel';
    return x < -150 || fbm(x * 0.045, z * 0.045) > -0.12 ? 'grass' : 'dirt';
  };
  W.isUnder = z => ['catacombs', 'brotherArena', 'nave', 'bellArena', 'below', 'kingArena', 'dungeon'].includes(z);

  // ------------------------------------------------------------ textures
  function canvasTex(size, draw, rep, srgb = true) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); draw(g, size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (rep) t.repeat.set(rep, rep);
    t.anisotropy = 4;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function normalFrom(tex, strength = 2.5) {
    const src = tex.image, s = src.width, g = src.getContext('2d'), d = g.getImageData(0, 0, s, s).data;
    const c = document.createElement('canvas'); c.width = c.height = s;
    const og = c.getContext('2d'), im = og.createImageData(s, s), o = im.data;
    const L = (x, y) => d[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = (L(x + 1, y) - L(x - 1, y)) * strength, dy = (L(x, y + 1) - L(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
      o[i] = (-dx / len * 0.5 + 0.5) * 255; o[i + 1] = (dy / len * 0.5 + 0.5) * 255; o[i + 2] = (1 / len * 0.5 + 0.5) * 255; o[i + 3] = 255;
    }
    og.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.copy(tex.repeat); t.anisotropy = 4;
    return t;
  }
  function noiseFill(g, s, lo, hi, sc) {
    const im = g.getImageData(0, 0, s, s), d = im.data;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const ax = x / s * Math.PI * 2, ay = y / s * Math.PI * 2;
      const n = fbm(Math.cos(ax) * sc + 40, Math.sin(ax) * sc + Math.cos(ay) * sc * 0.7 + Math.sin(ay) * sc * 0.7, 5);
      const v = lo + (hi - lo) * (n * 0.5 + 0.5), i = (y * s + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  W.makeTextures = function () {
    W.tex = {};
    W.tex.grunge = canvasTex(256, (g, s) => {
      noiseFill(g, s, 155, 255, 3);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * s, Math.random() * s, Math.random() * 30, Math.random() * 3); }
    });
    W.tex.ground = canvasTex(256, (g, s) => {
      noiseFill(g, s, 170, 255, 4);
      for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.6 ? '0,0,0' : '255,255,255'},${Math.random() * 0.18})`; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, Math.random() * 2.2, 0, 7); g.fill(); }
    }, 280);
    W.tex.groundN = normalFrom(W.tex.ground, 1.6);
    const bricks = (g, s, rows, cols, base) => {
      g.fillStyle = '#1b1a19'; g.fillRect(0, 0, s, s);
      const bh = s / rows, bw = s / cols;
      for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
        const off = (r % 2) * bw / 2, v = base + Math.random() * 40 - 20;
        const gr = g.createLinearGradient(0, r * bh, 0, r * bh + bh);
        gr.addColorStop(0, `rgb(${v + 18},${v + 16},${v + 12})`); gr.addColorStop(1, `rgb(${v - 10},${v - 11},${v - 13})`);
        g.fillStyle = gr;
        g.fillRect(c * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
        for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`; g.fillRect(c * bw + off + Math.random() * bw, r * bh + Math.random() * bh, Math.random() * 18, Math.random() * 6); }
        if (Math.random() < 0.15) { g.fillStyle = 'rgba(40,60,20,0.35)'; g.fillRect(c * bw + off, r * bh + bh * 0.6, bw, bh * 0.4); }
      }
    };
    W.tex.brick = canvasTex(512, (g, s) => bricks(g, s, 10, 5, 95)); W.tex.brick.repeat.set(1, 3.5);
    W.tex.brickN = normalFrom(W.tex.brick, 3);
    W.tex.floor = canvasTex(512, (g, s) => bricks(g, s, 6, 6, 70)); W.tex.floor.repeat.set(30, 45);
    W.tex.floorN = normalFrom(W.tex.floor, 3);
    W.tex.water = canvasTex(256, (g, s) => noiseFill(g, s, 0, 255, 8), 30, false);
  };

  // ------------------------------------------------------------ PBR textures (CC0 Poly Haven) & shader patches
  W.pbr = {};
  function pbr(key, rep = 1) {
    if (W.pbr[key]) return W.pbr[key];
    if (!window.HC_TEX || !HC_TEX[key + '_c']) return null;
    const L = new THREE.TextureLoader();
    const c = L.load(HC_TEX[key + '_c']), n = L.load(HC_TEX[key + '_n']);
    [c, n].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.repeat.set(rep, rep); });
    c.encoding = THREE.sRGBEncoding;
    return (W.pbr[key] = { c, n });
  }
  W.pbrTex = pbr;
  // world-space (triplanar) projection: consistent texel density on any mesh, no UVs needed
  // ------------------------------------------------------------ low-end material modes
  // "flat colours": textures removed, each material keeps its texture's average colour.
  // "simple lighting": physically-based materials become cheap Lambert materials.
  const TP_AVG = { ground: 0x5a5040, mud: 0x463c30, trail: 0x6a6258, brick: 0x6e665e, blocks: 0x7e766c, cobble: 0x625e58, wood: 0x6a5440, rockwall: 0x5e5a56 };
  const avgCache = new Map();
  function texAvg(tex) {
    if (!tex || !tex.image) return null;
    if (avgCache.has(tex.image)) return avgCache.get(tex.image);
    let c = null;
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 8;
      const g = cv.getContext('2d'); g.drawImage(tex.image, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      c = new THREE.Color(r / 64 / 255, gg / 64 / 255, b / 64 / 255).convertSRGBToLinear();
    } catch (e) { c = null; }
    avgCache.set(tex.image, c);
    return c;
  }
  const lowCache = new Map();
  W.lowMode = () => { const v = HC.Settings ? HC.Settings.v : {}; return { flat: v.textures === 'flat', simple: v.lighting === 'simple' }; };
  W.lowMat = function (m) {
    const { flat, simple } = W.lowMode();
    if ((!flat && !simple) || !m || m.userData.low || m.isShaderMaterial || m.isPointsMaterial || m.isMeshBasicMaterial) return m;
    if (lowCache.has(m)) return lowCache.get(m);
    const col = m.color ? m.color.clone() : new THREE.Color(1, 1, 1);
    // metals: their texture is the bright specular tint; as a plain diffuse colour it reads as white plastic
    if (m.metalness > 0.5) col.multiplyScalar(0.55);
    if (flat) {
      if (m.userData.tpKey) col.multiply(new THREE.Color(TP_AVG[m.userData.tpKey] || 0x777777).convertSRGBToLinear()).multiplyScalar(1.6);
      else if (m.map && m.map !== W.tex.grunge) { const a = texAvg(m.map); if (a) col.multiply(a); }
      else if (m.map === W.tex.grunge) col.multiplyScalar(0.85);
    }
    // glow (emissive) maps: e.g. white emissive + a map that is black except the eyes. Without the map that white
    // would light the whole body, so in flat mode the glow colour is scaled by the map's average instead.
    const emi = m.emissive ? m.emissive.clone() : new THREE.Color(0);
    if (flat && m.emissiveMap) { const a = texAvg(m.emissiveMap); emi.multiply(a || new THREE.Color(0)); }
    let out = m;
    if (simple && (m.isMeshStandardMaterial || m.isMeshPhongMaterial)) {
      out = new THREE.MeshLambertMaterial({ color: col, map: flat ? null : m.map, emissive: emi, emissiveMap: flat ? null : m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
        transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, skinning: m.skinning, fog: m.fog });
      out.name = m.name; out.toneMapped = m.toneMapped; out.userData = Object.assign({}, m.userData);
      if (!flat && (m.userData.tpKey || m.userData.keepShader)) out.onBeforeCompile = m.onBeforeCompile;
    } else if (flat) {
      m.color.copy(col); if (m.emissive) m.emissive.copy(emi);
      ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'emissiveMap'].forEach(k => { if (k in m) m[k] = null; });
    }
    if (flat) { out.map = null; out.onBeforeCompile = function () { }; if (out.alphaTest) out.alphaTest = 0; }
    out.userData.low = true; out.needsUpdate = true;
    lowCache.set(m, out);
    return out;
  };
  // convert every material in the scene (shared materials are converted once)
  W.applyLowMaterials = function (root) {
    const { flat, simple } = W.lowMode(); if (!flat && !simple) return;
    root.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.material = Array.isArray(o.material) ? o.material.map(W.lowMat) : W.lowMat(o.material); });
  };
  W.triplanar = function (mat, key, scale = 0.35, tint) {
    mat.userData.tpKey = key;
    const t = pbr(key); if (!t) return mat;
    if (tint !== undefined) mat.color.set(tint);
    mat.map = null;
    mat.onBeforeCompile = sh => {
      sh.uniforms.tpC = { value: t.c }; sh.uniforms.tpS = { value: scale }; sh.uniforms.tpNn = { value: t.n };
      sh.vertexShader = 'varying vec3 vTpPos; varying vec3 vTpN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 tpP = vec4(transformed, 1.0); vec3 tpNo = objectNormal;
        #ifdef USE_INSTANCING
          tpP = instanceMatrix * tpP; tpNo = mat3(instanceMatrix) * tpNo;
        #endif
        vTpPos = (modelMatrix * tpP).xyz; vTpN = normalize(mat3(modelMatrix) * tpNo);`);
      sh.fragmentShader = 'uniform sampler2D tpC, tpNn; uniform float tpS; varying vec3 vTpPos; varying vec3 vTpN;\n' + HC.Gfx_NOISE + sh.fragmentShader.replace('#include <map_fragment>',
        `vec3 tpB = pow(abs(vTpN), vec3(4.0)); tpB /= (tpB.x + tpB.y + tpB.z);
        vec3 tpCol = texture2D(tpC, vTpPos.zy * tpS).rgb * tpB.x + texture2D(tpC, vTpPos.xz * tpS).rgb * tpB.y + texture2D(tpC, vTpPos.xy * tpS).rgb * tpB.z;
        // weathering: big soft stains, and long streaks where rain has run down the walls
        float tpA = vTpPos.x * 0.8 + vTpPos.z * 0.8, tpStain = hc_n(vTpPos.xz * 0.21 + vTpPos.y * 0.17), tpRun = hc_n(vec2(tpA * 2.3, vTpPos.y * 0.16)) * (1.0 - tpB.y);
        diffuseColor.rgb *= tpCol * 1.6 * (0.62 + 0.62 * tpStain) * (1.0 - 0.38 * smoothstep(0.45, 0.85, tpRun));`)
        .replace('#include <normal_fragment_maps>', `
        vec3 tpW = normalize(vTpN), tpSg = sign(tpW);
        vec3 nx = texture2D(tpNn, vTpPos.zy * tpS).xyz * 2.0 - 1.0, ny = texture2D(tpNn, vTpPos.xz * tpS).xyz * 2.0 - 1.0, nz = texture2D(tpNn, vTpPos.xy * tpS).xyz * 2.0 - 1.0;
        nx = vec3(nx.xy * 1.25 + tpW.zy, abs(nx.z) * tpW.x); ny = vec3(ny.xy * 1.25 + tpW.xz, abs(ny.z) * tpW.y); nz = vec3(nz.xy * 1.25 + tpW.xy, abs(nz.z) * tpW.z);
        normal = normalize((viewMatrix * vec4(normalize(nx.zyx * tpB.x + ny.xzy * tpB.y + nz.xyz * tpB.z), 0.0)).xyz);`);
    };
    mat.needsUpdate = true;
    return mat;
  };
  // the bright stylized CC0 kits are re-graded for Veyr: darker, colder, weathered
  const GRADE = [
    [/Plaster/, m => m.color.setRGB(0.6, 0.57, 0.52)], [/UnevenBrick|Brick|RockTrim/, m => m.color.setRGB(0.55, 0.54, 0.53)],
    [/WoodTrim/, m => m.color.setRGB(0.45, 0.4, 0.36)], [/RoundTiles/, m => m.color.setRGB(0.42, 0.36, 0.36)],
    [/WindowGlass/, m => { m.emissive = new THREE.Color(0xff9a40); m.emissiveIntensity = 1.4; m.color.setRGB(0.3, 0.2, 0.1); }],
    [/Bark/, m => m.color.setRGB(0.55, 0.52, 0.5)], [/Leaves_Pine/, m => m.color.setRGB(0.45, 0.5, 0.45)],
    [/Leaves_TwistedTree/, m => m.color.setRGB(0.55, 0.32, 0.3)], [/^Leaves$|Leaves_NormalTree/, m => m.color.setRGB(0.45, 0.5, 0.42)],
    [/gothic_statue/, m => { m.color.setRGB(0.42, 0.47, 0.46); m.metalness = 0.25; m.metalnessMap = null; }],
    [/^Grass/, m => m.color.setRGB(0.45, 0.48, 0.36)], [/^Rocks/, m => m.color.setRGB(0.55, 0.55, 0.55)],
  ];
  // branches, ferns and bushes move with the wind (js/gfx.js drives the clock and the wind's strength)
  W.foliage = { t: { value: 0 }, w: { value: 1 } };
  function sway(m, amt) {
    m.userData.keepShader = true;
    m.onBeforeCompile = sh => {
      sh.uniforms.fvT = W.foliage.t; sh.uniforms.fvW = W.foliage.w; sh.uniforms.fvA = { value: amt };
      sh.vertexShader = 'uniform float fvT, fvW, fvA;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 fvP = instanceMatrix[3].xz;
        #else
          vec2 fvP = modelMatrix[3].xz;
        #endif
        float fvH = clamp(position.y * 0.16, 0.02, 1.2), fvS = sin(fvT * 0.9 + fvP.x * 0.13 + fvP.y * 0.11) + 0.5 * sin(fvT * 2.1 + fvP.x);
        transformed.xz += vec2(0.8, 0.5) * fvS * fvH * fvH * fvA * fvW;
        transformed += 0.022 * fvA * fvW * vec3(sin(fvT * 3.1 + position.y * 3.0 + position.x * 5.0), sin(fvT * 2.7 + position.x * 4.0), cos(fvT * 3.4 + position.z * 5.0));`);
    };
  }
  const ASSET_TINT = { bush: 0x3a4a30, grass: 0x58603e };
  function dressMaterials(root, asset) {
    root.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (m.userData.dressed) return;
        m.userData.dressed = true;
        const n = m.name || '';
        if (/Glow/.test(n)) { m.toneMapped = false; return; }
        const g = GRADE.find(([re]) => re.test(n));
        if (g) { g[1](m); if (ASSET_TINT[asset]) m.color.set(ASSET_TINT[asset]); if (m.map && /Leaves|Grass/.test(n)) { m.alphaTest = 0.5; m.side = THREE.DoubleSide; sway(m, /^(fern|bush|grass)$/.test(asset) ? 1.6 : 0.16); } return; }
        if (/^MI_|Superhero|Regular|Ranger|Peasant/.test(n)) return;   // character materials are tinted per character
        if (/^Car_/.test(n)) return;                                   // the Corolla keeps its factory finish
        if (/^stone|^slate/.test(n) && /church|cathedral|castle|gatehouse|keep|watchtower|arch|pillar|well|shrine|sarcophagus|wall/.test(asset)) {
          W.triplanar(m, /castle|gatehouse|keep|watchtower/.test(asset) ? 'brick' : 'blocks', 0.4, /slate/.test(n) ? 0x4a4a52 : /dark/.test(n) ? 0x6a6a6a : 0x9a968e);
          return;
        }
        if (/^wood/.test(n)) { W.triplanar(m, 'wood', 0.6, 0x8a8078); return; }
        if (!/void|Window/.test(n) && !m.map) { m.map = W.tex.grunge; m.needsUpdate = true; }
      });
    });
  }
  W.dressMaterials = dressMaterials;

  // ------------------------------------------------------------ asset helpers
  W.clone = name => {
    const src = HC.assets[name];
    let hasSkin = false; src.traverse(o => { if (o.isSkinnedMesh) hasSkin = true; });
    return hasSkin && THREE.SkeletonUtils ? THREE.SkeletonUtils.clone(src) : src.clone(true);
  };
  const PLACE_SCALE = { statue: 1.65 };
  W.placed = [];
  W.place = function (name, x, z, ry = 0, s = 1, dy = 0, y) {
    s *= PLACE_SCALE[name] || 1;
    const o = W.clone(name);
    o.position.set(x, (y !== undefined ? y : W.heightAt(x, z)) + dy, z);
    o.rotation.y = ry; o.scale.setScalar(s);
    W.scene.add(o);
    let box = new THREE.Box3().setFromObject(o);
    // never float: on a slope, sink the object until its lowest corner touches the lowest ground under its footprint
    const ground = W.heightAt(x, z);
    if (x < 1500 && (y === undefined || Math.abs(y - ground) < 1.5)) {
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, hx = (box.max.x - box.min.x) * 0.4, hz = (box.max.z - box.min.z) * 0.4;
      let lo = Infinity;
      for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) lo = Math.min(lo, W.heightAt(cx + u * hx, cz + v * hz));
      const gap = box.min.y - lo;
      if (gap > 0.02) { o.position.y -= gap + 0.03; box = new THREE.Box3().setFromObject(o); }
    }
    const r = box.getSize(new V3()).length() / 2;
    W.placed.push({ o, r, under: x > 1500, box, name });
    return o;
  };
  // a house on a slope: a dressed-stone plinth under its walls, from the floor down to the lowest ground beneath it,
  // so the downhill side stands on stone instead of floating over the grass (hw / hd: half width / depth, metres)
  let plinthMat = null;
  W.foundation = function (h, hw, hd, ry) {
    if (!h || h.position.x > 1500) return;
    const c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => W.heightAt(h.position.x + u * c + v * s, h.position.z - u * s + v * c);
    let lo = Infinity;
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]]) lo = Math.min(lo, at(u * hw, v * hd));
    const top = h.position.y + 0.12, depth = top - (lo - 0.35);
    if (top - lo < 0.18) return;                                    // flat enough: nothing shows
    plinthMat = plinthMat || new THREE.MeshStandardMaterial({ color: 0x6d675e, roughness: 0.95 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.1, depth, hd * 2 + 0.1), plinthMat);
    m.position.set(h.position.x, top - depth / 2, h.position.z); m.rotation.y = ry;
    m.castShadow = false; m.receiveShadow = true;
    W.scene.add(m);
    if (W.applyLowMaterials) W.applyLowMaterials(m);
  };
  // the nearest spot (spiralling outward) where something of radius r doesn't overlap walls, houses or other props
  W.clearSpot = function (x, z, r) {
    if (!W.blocked(x, z, r)) return [x, z];
    for (let d = 0.5; d < 8; d += 0.5) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d;
      if (!W.blocked(nx, nz, r)) return [nx, nz];
    }
    return [x, z];
  };
  W.footMin = function (x, z, r) {
    if (r < 0.05) return W.heightAt(x, z);
    return Math.min(W.heightAt(x, z), W.heightAt(x + r, z), W.heightAt(x - r, z), W.heightAt(x, z + r), W.heightAt(x, z - r));
  };
  // distance culling for placed objects: the fog has swallowed anything beyond ~180 m anyway
  function cullPlaced(cam) {
    const under = cam.x > 1500;
    for (const p of W.placed) {
      if (p.o.userData.keepVisible === false) continue;
      if (p.under !== under) { p.o.visible = false; continue; }
      const d = Math.hypot(p.o.position.x - cam.x, p.o.position.z - cam.z) - p.r;
      p.o.visible = d < (under ? 70 : 190) * (W.viewMul || 1);
    }
  }
  // vegetation/props streamed in 100 m chunks so only nearby instances are ever drawn
  W.chunks = new Map();
  W.instance = function (name, list, viewDist = 150, CHUNK = 100) {
    const src = HC.assets[name];
    src.updateMatrixWorld(true);
    const meshes = [];
    src.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); meshes.push([g, o.material]); } });
    // footprint radius of the asset, so each instance sits on the lowest ground under it instead of floating on slopes
    const sb = new THREE.Box3().setFromObject(src), footR = Math.max(sb.max.x - sb.min.x, sb.max.z - sb.min.z) * 0.35;
    const by = new Map();
    list.forEach(it => { const k = Math.floor(it.x / CHUNK) + ',' + Math.floor(it.z / CHUNK); if (!by.has(k)) by.set(k, []); by.get(k).push(it); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    by.forEach((items, k) => {
      const [cx, cz] = k.split(',').map(Number);
      const group = new THREE.Group();
      meshes.forEach(([geo, mat]) => {
        const im = new THREE.InstancedMesh(geo, mat, items.length);
        items.forEach((it, i) => {
          e.set(it.rx || 0, it.ry || 0, it.rz || 0); q.setFromEuler(e);
          m4.compose(new V3(it.x, it.y !== undefined ? it.y : W.footMin(it.x, it.z, footR * it.s) - (it.sink || 0.05), it.z), q, new V3(it.s, it.sy || it.s, it.s));
          im.setMatrixAt(i, m4);
        });
        im.instanceMatrix.needsUpdate = true;
        im.frustumCulled = false;
        group.add(im);
      });
      const center = new V3((cx + 0.5) * CHUNK, W.heightAt((cx + 0.5) * CHUNK, (cz + 0.5) * CHUNK), (cz + 0.5) * CHUNK);
      W.scene.add(group);
      const key = name + ':' + k;
      if (!W.chunks.has(key)) W.chunks.set(key, []);
      W.chunks.get(key).push({ group, center, viewDist, size: CHUNK, heavy: true });
    });
  };
  function streamChunks(cam) {
    const fwd = new V3(); HC.debugCam && HC.debugCam.getWorldDirection(fwd);
    W.chunks.forEach(list => list.forEach(c => {
      const dx = c.center.x - cam.x, dz = c.center.z - cam.z, d = Math.hypot(dx, dz);
      let vis = d < c.viewDist * (W.viewMul || 1) + c.size * 0.71 && cam.x < 1500;
      if (vis && d > c.size * 1.2 && fwd.lengthSq()) vis = (dx * fwd.x + dz * fwd.z) / d > -0.35;   // behind the camera
      c.group.visible = vis;
    }));
  }
  // reflections skip vegetation and characters: the mirror only needs sky, buildings and terrain
  W.hideHeavy = function (hide) {
    W.chunks.forEach(list => list.forEach(c => { if (hide) { c.wasVis = c.group.visible; c.group.visible = false; } else c.group.visible = c.wasVis; }));
    if (HC.Game && HC.Game.enemies) HC.Game.enemies.forEach(e => { if (hide) { e.root.userData.wv = e.root.visible; e.root.visible = false; } else e.root.visible = e.root.userData.wv; });
  };

  // ------------------------------------------------------------ collision
  const HCELL = 8, hashMap = new Map();
  W.boxes = []; W.dynCircles = []; W.arenaClamps = [];
  const hkey = (ix, iz) => ix * 73856093 ^ iz * 19349663;
  W.addCircle = function (x, z, r) {
    const c = { x, z, r }, k = hkey(Math.floor(x / HCELL), Math.floor(z / HCELL));
    if (!hashMap.has(k)) hashMap.set(k, []);
    hashMap.get(k).push(c);
    return c;
  };
  W.addBox = (x, z, hw, hd, rot = 0, on) => W.boxes.push({ x, z, hw, hd, c: Math.cos(rot), s: Math.sin(rot), on });
  // one-way invisible walls: a line you can cross from the inside (nx, nz points to it) out, but never from outside in
  W.oneWays = [];
  W.addOneWay = function (x1, z1, x2, z2, nx, nz) {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.hypot(nx, nz);
    W.oneWays.push({ ax: x1, az: z1, tx: (x2 - x1) / len, tz: (z2 - z1) / len, len, nx: nx / n, nz: nz / n });
  };
  function oneWay(p, ox, oz, r) {
    for (const w of W.oneWays) {
      const s0 = (ox - w.ax) * w.nx + (oz - w.az) * w.nz;           // < 0: was outside
      if (s0 >= 0) continue;                                         // coming from inside: free to leave
      const s1 = (p.x - w.ax) * w.nx + (p.z - w.az) * w.nz;
      if (s1 <= -r) continue;                                        // still clear of the line
      const along = (p.x - w.ax) * w.tx + (p.z - w.az) * w.tz;
      if (along < -r || along > w.len + r) continue;                 // beside the wall, not through it
      p.x -= w.nx * (s1 + r); p.z -= w.nz * (s1 + r);                // pushed back outside
    }
  }
  W.blocked = function (x, z, r = 1) {   // used by placement to avoid overlapping objects
    const ix = Math.floor(x / HCELL), iz = Math.floor(z / HCELL);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const l = hashMap.get(hkey(ix + a, iz + b)); if (l) for (const c of l) if (Math.hypot(x - c.x, z - c.z) < r + c.r) return true;
    }
    for (const b of W.boxes) {
      const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) < b.hw + r && Math.abs(lz) < b.hd + r) return true;
    }
    return false;
  };
  function pushCircle(p, r, c) {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
    if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
  }
  function resolveOver(p, r) {
    const ix = Math.floor(p.x / HCELL), iz = Math.floor(p.z / HCELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = hashMap.get(hkey(ix + a, iz + b)); if (l) for (const c of l) pushCircle(p, r, c); }
    for (const c of W.dynCircles) pushCircle(p, r, c);
    for (const b of W.boxes) {
      if (b.on && !b.on()) continue;
      const dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) > b.hw + r || Math.abs(lz) > b.hd + r) continue;
      const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
      const ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz);
      let nx, nz;
      if (d >= r) continue;
      if (d < 1e-4) { const ex = b.hw - Math.abs(lx), ez = b.hd - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx) * (b.hw + r); nz = lz; } else { nx = lx; nz = Math.sign(lz) * (b.hd + r); } }
      else { nx = qx + ox / d * r; nz = qz + oz / d * r; }
      p.x = b.x + nx * b.c + nz * b.s; p.z = b.z - nx * b.s + nz * b.c;
    }
    for (const a of W.arenaClamps) {   // boss arenas hold you in while the fight lasts
      if (!a.on) continue;
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
      if (d > a.r - r && d < a.r + 6) { p.x = a.x + dx / d * (a.r - r); p.z = a.z + dz / d * (a.r - r); }
    }
    const d = Math.hypot(p.x, p.z);
    if (d > 600) { p.x *= 600 / d; p.z *= 600 / d; }
  }

  // plinths, cornices, wall piers and ceiling ribs: the underground reads as built halls, not as boxes
  function trimDungeon(d, H, mat) {
    const open = (x, z) => x >= 0 && z >= 0 && x < d.GW && z < d.GH && d.grid[z * d.GW + x];
    const low = [], top = [], pier = [], rib = [];
    for (let z = 0; z < d.GH; z++) for (let x = 0; x < d.GW; x++) {
      if (!open(x, z)) continue;
      const p = W.cellPos(d.key, x, z);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (open(x + dx, z + dz)) continue;
        const ry = dx ? Math.PI / 2 : 0;
        low.push([p.x + dx * 0.93, 0.21, p.z + dz * 0.93, ry]); top.push([p.x + dx * 0.9, d.ceil - 0.2, p.z + dz * 0.9, ry]);
        if ((dx ? z : x) % 4 === 0) pier.push([p.x + dx * 0.88, H / 2, p.z + dz * 0.88, ry]);
      }
      if (z % 4 === 0) rib.push([p.x, d.ceil - 0.24, p.z, 0]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    [[low, 2.04, 0.42, 0.16], [top, 2.04, 0.4, 0.22], [pier, 0.62, H, 0.26], [rib, 2.02, 0.5, 0.5]].forEach(([l, w, h, t]) => {
      if (!l.length) return;
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, t), mat, l.length);
      l.forEach(([x, y, z, ry], i) => { q.setFromAxisAngle(new V3(0, 1, 0), ry); m4.compose(new V3(x, y, z), q, new V3(1, 1, 1)); im.setMatrixAt(i, m4); });
      im.frustumCulled = false; if (l === rib) im.userData.noCast = true; W.scene.add(im); (W.dungeonTrim = W.dungeonTrim || []).push(im); W.extraMeshes.push(im);
    });
  }

  // ------------------------------------------------------------ underground places (cell grids)
  const CELL = 2;
  W.DUNGEONS = {
    catacombs: { DX: 2000, DZ: 0, GW: 62, GH: 90, ceil: 7.0, rooms: { entry: [2, 2, 12, 12], corr1: [12, 6, 30, 8], crypt: [30, 0, 46, 16], corrWest: [16, 12, 30, 14], ossuary: [6, 12, 16, 26],
      corrSouth: [37, 16, 40, 30], hall: [24, 30, 54, 42], hallCorr: [38, 42, 41, 56], arena: [22, 56, 58, 86] }, solid: [[30, 3, 32, 5], [44, 3, 46, 5], [36, 34, 42, 39]] },
    cathedral: { DX: 2200, DZ: 0, GW: 44, GH: 84, ceil: 15.0, rooms: { narthex: [12, 0, 32, 9], nave: [8, 9, 36, 54], chapelW: [2, 22, 8, 32], chapelE: [36, 22, 42, 32], apse: [16, 54, 28, 58], tower: [6, 58, 38, 82] }, solid: [] },
    below: { DX: 2400, DZ: 0, GW: 62, GH: 90, ceil: 8.0, rooms: { entry: [2, 2, 12, 12], corr1: [12, 6, 30, 8], crypt: [30, 0, 46, 16], corrSouth: [37, 16, 40, 30], puzzle: [24, 30, 54, 42],
      gateCorr: [38, 42, 41, 56], arena: [22, 56, 58, 86] }, solid: [[35, 33, 43, 42]] },
  };
  Object.entries(W.DUNGEONS).forEach(([k, d]) => { d.key = k; d.CELL = CELL; d.grid = new Uint8Array(d.GW * d.GH); d.blockers = []; });
  W.dungeonAt = function (x, z) {
    for (const k in W.DUNGEONS) { const d = W.DUNGEONS[k]; if (x >= d.DX - 4 && x < d.DX + d.GW * CELL + 4 && z >= d.DZ - 4 && z < d.DZ + d.GH * CELL + 4) return d; }
    return null;
  };
  W.cellPos = (key, cx, cz, y = 0) => { const d = W.DUNGEONS[key]; return new V3(d.DX + cx * CELL + CELL / 2, y, d.DZ + cz * CELL + CELL / 2); };
  W.walkable = function (x, z) {
    const d = W.dungeonAt(x, z); if (!d) return false;
    const cx = Math.floor((x - d.DX) / CELL), cz = Math.floor((z - d.DZ) / CELL);
    if (cx < 0 || cz < 0 || cx >= d.GW || cz >= d.GH || !d.grid[cz * d.GW + cx]) return false;
    for (const b of d.blockers) if (b.on() && cx >= b.r[0] && cx < b.r[2] && cz >= b.r[1] && cz < b.r[3]) return false;
    return true;
  };
  const free = (x, z, r) => W.walkable(x - r, z - r) && W.walkable(x + r, z - r) && W.walkable(x - r, z + r) && W.walkable(x + r, z + r);
  W.move = function (p, dx, dz, r) {
    if (p.x > 1500) {
      if (free(p.x + dx, p.z, r)) p.x += dx;
      if (free(p.x, p.z + dz, r)) p.z += dz;
      const ix = Math.floor(p.x / HCELL), iz = Math.floor(p.z / HCELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = hashMap.get(hkey(ix + a, iz + b)); if (l) for (const c of l) { const ox = p.x, oz = p.z; pushCircle(p, r, c); if (!free(p.x, p.z, r)) { p.x = ox; p.z = oz; } }
      }
    } else { const ox = p.x, oz = p.z; p.x += dx; p.z += dz; resolveOver(p, r); if (W.oneWays.length) oneWay(p, ox, oz, r); }
  };
  W.rayFree = function (a, b) {
    if (a.x < 1500) return 1;
    const d = W.dungeonAt(a.x, a.z), ceil = d ? d.ceil - 0.4 : 6.6, n = 24;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!W.walkable(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) || a.y + (b.y - a.y) * t > ceil) return Math.max(0, (i - 1.5) / n);
    }
    return 1;
  };

  // ------------------------------------------------------------ light sources (pooled by the game)
  W.lightSources = [];
  W.addLight = (pos, color, intensity, dist, flicker = 0) => { const s = { pos: pos.clone(), color: new THREE.Color(color), intensity, dist, flicker };
    if (flicker >= 0.35) s.fire = flicker >= 0.4 ? { x: pos.x, y: pos.y - 0.42, z: pos.z, s: 0.62 } : { x: pos.x, y: pos.y - 0.82, z: pos.z, s: 0.78 };   // a real flame stands here (js/gfx.js)
    W.lightSources.push(s); return s; };

  // ------------------------------------------------------------ build
  W.build = function (scene) {
    W.scene = scene;
    const SVv = HC.Settings ? HC.Settings.v : {};
    TSEG = (HC.Settings && HC.Settings.TERRAIN[SVv.terrain]) || 280; TSTEP = TS / TSEG;
    W.vegMul = HC.Settings ? HC.Settings.VEG[SVv.vegetation] : 0.45;
    W.viewMul = SVv.viewDist || 1;
    W.makeTextures();
    Object.entries(HC.assets).forEach(([n, a]) => dressMaterials(a, n));
    clearH.heart = 0; clearH.hermit = 0;
    clearH.heart = baseH(W.HEART.x + 60, W.HEART.z) * 0 + fbm(W.HEART.x * 0.005, W.HEART.z * 0.005) * 22;
    clearH.hermit = fbm(W.HERMIT.x * 0.005, W.HERMIT.z * 0.005) * 22;
    buildSky(scene);
    buildTerrain(scene);
    buildWater(scene);
    buildVillage();
    buildCitadel();
    buildCrater();
    buildForestAndWilds();
    dressVillage();
    buildDistant(scene);
    Object.values(W.DUNGEONS).forEach(buildDungeon);
    dressCatacombs(); dressCathedral(); dressBelow();
    buildAsh(scene);
  };

  function buildSky(scene) {
    W.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: new V3(0.15, 0.32, -0.94).normalize() }, horizon: { value: new THREE.Color(0x1d2027) }, zenith: { value: new THREE.Color(0x030305) }, t: { value: 0 }, day: { value: 0 }, blood: { value: 0 }, flash: { value: 0 }, cloud: { value: 0.35 }, eye: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      // night: the eclipse (a black disc in a pearly corona with long uneven streamers), torn clouds lit from behind, stars;
      // day: a pale sun behind grey cloud; blood: a red moon
      fragmentShader: `uniform vec3 sunDir, horizon, zenith; uniform float t, day, blood, flash, cloud, eye; varying vec3 vDir; ${HC.Gfx_NOISE}
        float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * hc_n(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
        void main(){
          vec3 d = normalize(vDir); float up = clamp(d.y * 1.6, 0.0, 1.0);
          vec3 sky = mix(horizon, zenith, pow(up, 0.55));
          float a = acos(clamp(dot(d, sunDir), -1.0, 1.0)); const float R = 0.058;
          vec3 ux = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir)), uy = cross(sunDir, ux); vec2 q = vec2(dot(d, ux), dot(d, uy)), dir = q / max(1e-4, length(q));
          // clouds: two torn layers sliding over each other
          vec2 cp = d.xz / (d.y + 0.16); float c1 = fb(cp * 0.75 + vec2(t * 0.0045, t * 0.002)), c2 = fb(cp * 1.9 + vec2(-t * 0.003, t * 0.006) + c1 * 1.3);
          float cov = smoothstep(0.66 - 0.36 * cloud, 0.98 - 0.30 * cloud, c1 * 0.68 + c2 * 0.46) * smoothstep(0.015, 0.16, d.y);
          // corona
          float o = max(0.0, a - R) / R, out1 = smoothstep(R * 0.985, R * 1.02, a);
          float st = hc_n(dir * 2.3 + 4.0) * 0.55 + hc_n(dir * 6.5 + 9.0) * 0.3 + hc_n(dir * 17.0 + vec2(t * 0.01, 2.0)) * 0.15; st = pow(st, 1.7) * 2.6;
          float corona = exp(-o * 6.0) * 1.0 + exp(-o * (2.4 / (0.30 + st))) * 0.42 * st + exp(-o * 0.7) * 0.035;
          float ring = exp(-abs(a - R) * 520.0) * (1.1 + 2.6 * pow(max(0.0, dot(dir, normalize(vec2(0.62, 0.78)))), 60.0) + 0.7 * hc_n(dir * 9.0));
          vec3 cIn = mix(vec3(1.0, 0.93, 0.82), vec3(1.0, 0.30, 0.18), blood), cOut = mix(vec3(0.95, 0.56, 0.27), vec3(0.75, 0.05, 0.03), blood);
          vec3 ecl = sky + (mix(cOut, cIn, exp(-o * 2.2)) * corona * 1.15 + cIn * ring) * out1 + cOut * exp(-a * 3.6) * 0.045;
          ecl *= mix(0.012, 1.0, out1); ecl += vec3(0.30, 0.02, 0.01) * blood * (1.0 - out1);
          // stars: three sizes, a slow twinkle, thicker along a faint river
          vec2 sp = d.xz / (d.y + 0.35) * 95.0, si = floor(sp); float h = hc_h(si), river = exp(-pow((d.x * 0.7 + d.z * 0.35 - d.y * 0.4 + 0.12) * 3.0, 2.0));
          vec2 sj = vec2(hc_h(si + 3.1), hc_h(si + 7.7)) * 0.6 + 0.2; float star = smoothstep(0.16 + 0.12 * fract(h * 91.0), 0.0, length(fract(sp) - sj)) * step(0.982 - river * 0.035, h);
          ecl += (vec3(0.75, 0.82, 1.0) * star * (0.35 + 0.65 * fract(h * 57.0)) * (0.75 + 0.25 * sin(t * (0.6 + 2.0 * fract(h * 31.0)) + h * 60.0)) + vec3(0.016, 0.020, 0.034) * river * (0.5 + c1)) * up * out1 * (1.0 - blood * 0.6);
          // clouds hide the stars and catch the corona on their edges
          vec3 lit = sky * 1.25 + cOut * exp(-a * 3.0) * 0.17 * (1.25 - c2) + cIn * exp(-a * 9.0) * 0.30 * (1.0 - cov * 0.6);
          ecl = mix(ecl, lit, cov * 0.86 * mix(0.06, 1.0, smoothstep(R * 0.98, R * 3.2, a)));
          // there is something behind the moon, and it can open
          if (eye > 0.001 && a < R) {
            vec2 k = q / sin(R); float lid = eye * 0.62 * (1.0 - k.x * k.x * 0.95), in1 = smoothstep(0.0, 0.05, lid - abs(k.y)), rr = length(k * vec2(1.0, 0.92)), an = atan(k.y, k.x);
            vec3 ir = mix(vec3(1.5, 0.42, 0.06), vec3(0.45, 0.03, 0.01), smoothstep(0.12, 0.44, rr)) * (0.55 + 0.75 * hc_n(vec2(an * 9.0, rr * 7.0)));
            vec3 ball = mix(ir, vec3(0.30, 0.17, 0.13) * (1.0 - rr * 0.6), smoothstep(0.42, 0.47, rr)); ball *= smoothstep(0.045, 0.10, length(vec2(k.x * (2.6 - eye), k.y * 0.34)));
            ecl = mix(ecl, ball * 0.9, in1 * (1.0 - day));
          }
          vec3 sun = mix(sky, sky * 0.80 + 0.05, cov) + vec3(1.0, 0.96, 0.88) * (smoothstep(R * 0.95, R * 0.6, a) * 2.0 * (1.0 - cov * 0.7) + exp(-a * 5.0) * 0.42);
          vec3 col = mix(ecl, sun, day) + vec3(0.55, 0.62, 0.85) * flash * (0.25 + cov * c2 * 1.5) * smoothstep(-0.1, 0.25, d.y);
          gl_FragColor = vec4(mix(horizon, col, smoothstep(-0.04, 0.10, d.y)), 1.0);
        }`,
    });
    W.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), W.skyMat);
    W.sky.renderOrder = -10; scene.add(W.sky);
  }

  W.groundU = { wet: { value: 0 }, snow: { value: 0 } };   // 0..1: how rain-soaked the ground is
  function buildTerrain(scene) {
    const geo = new THREE.PlaneGeometry(TS, TS, TSEG, TSEG); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, n = pos.count;
    hgrid = new Float32Array(n);
    const col = new Float32Array(n * 3);
    const C = h => new THREE.Color(h);
    const cMud = C(0x2a2620), cMoss = C(0x1c2416), cDirt = C(0x3a3024), cRock = C(0x3b3a38), cAsh = C(0x46423d), cDark = C(0x141712), cAshen = C(0x353230), tmp = new THREE.Color();
    for (let i = 0; i < n; i++) { const h = baseH(pos.getX(i), pos.getZ(i)); pos.setY(i, h); hgrid[i] = h; }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = hgrid[i], nz = fbm(x * 0.05, z * 0.05), zone = W.zoneAt(x, z);
      if (zone === 'forest') tmp.copy(cMoss).lerp(cDark, 0.4 + nz * 0.4);
      else if (zone === 'village') tmp.copy(cMud).lerp(cMoss, 0.3 + nz * 0.3);
      else if (zone === 'citadel') tmp.copy(cAshen).lerp(cAsh, 0.4 + nz * 0.3);
      else if (zone === 'crater') tmp.copy(cMud).lerp(cDark, 0.5 + nz * 0.3);
      else tmp.copy(cMoss).lerp(cAsh, 0.35 + nz * 0.4);
      tmp.lerp(cRock, sstep(0.18, 0.42, 1 - nrm.getY(i)) * 0.9 + sstep(45, 70, h) * 0.5);
      tmp.lerp(cDirt, (1 - sstep(1.8, 4.5, pathDist(x, z))) * 0.85);
      if (h < W.waterAt(x, z) + 0.15) tmp.lerp(cDark, 0.5);
      tmp.multiplyScalar(1.5).convertSRGBToLinear();
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // splat weights: x = forest floor, y = mud/leaves, z = rocky trail (roads and steep ground)
    const spl = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = hgrid[i], zone = W.zoneAt(x, z);
      let a = zone === 'forest' ? 1 : 0.35 + fbm(x * 0.02, z * 0.02) * 0.3, b = zone === 'village' || zone === 'crater' ? 1 : 0.4 + fbm(x * 0.03 + 7, z * 0.03) * 0.4;
      let c = (1 - sstep(1.8, 4.5, pathDist(x, z))) * 2.5 + sstep(0.2, 0.45, 1 - nrm.getY(i)) * 2 + (zone === 'citadel' ? 0.8 : 0) + sstep(40, 70, h);
      a = Math.max(0, a); b = Math.max(0, b);
      const s = a + b + c || 1; spl[i * 3] = a / s; spl[i * 3 + 1] = b / s; spl[i * 3 + 2] = c / s;
      // with real textures carrying the detail, vertex colour becomes a gentle tint (flat mode keeps full colour)
      if (!W.lowMode().flat) { col[i * 3] = col[i * 3] * 0.5 + 0.11; col[i * 3 + 1] = col[i * 3 + 1] * 0.5 + 0.11; col[i * 3 + 2] = col[i * 3 + 2] * 0.5 + 0.1; }
    }
    geo.setAttribute('splat', new THREE.BufferAttribute(spl, 3));
    const A = pbr('ground'), B = pbr('mud'), Cc = pbr('trail');
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: W.tex.ground, normalMap: A ? A.n : W.tex.groundN, normalScale: new THREE.Vector2(1, 1), roughness: 0.95 });
    if (W.lowMode().flat) { mat.map = null; mat.normalMap = null; mat.color.setScalar(W.lowMode().simple ? 1.9 : 1.25); }
    else if (A && B && Cc) {
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { tA: { value: A.c }, tB: { value: B.c }, tC: { value: Cc.c }, nA: { value: A.n }, nB: { value: B.n }, nC: { value: Cc.n } });
        sh.uniforms.wet = W.groundU.wet; sh.uniforms.snowy = W.groundU.snow;
        sh.vertexShader = 'attribute vec3 splat; varying vec3 vSplat; varying vec2 vWxz; varying float vWn;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vSplat = splat; vWxz = position.xz; vWn = normal.y;');
        sh.fragmentShader = 'uniform sampler2D tA, tB, tC, nA, nB, nC; uniform float wet, snowy; varying vec3 vSplat; varying vec2 vWxz; varying float vWn;\n' + HC.Gfx_NOISE + sh.fragmentShader
          .replace('#include <map_fragment>', `vec2 tuv = vWxz * 0.24, tuR = vec2(vWxz.y, -vWxz.x) * 0.071 + 3.7;
            float big = hc_n(vWxz * 0.035), mid = hc_n(vWxz * 0.31), brk = smoothstep(0.35, 0.65, hc_n(vWxz * 0.11 + 5.0));
            vec3 cA = mix(texture2D(tA, tuv).rgb, texture2D(tA, tuR).rgb, brk), cB = mix(texture2D(tB, tuv).rgb, texture2D(tB, tuR).rgb, brk), cC = mix(texture2D(tC, tuv * 0.8).rgb, texture2D(tC, tuR).rgb, brk * 0.7);
            // blend by height: stones stand proud of the mud instead of cross-fading with it
            vec3 bw = vSplat * (0.25 + vec3(cA.g, cB.g, cC.g) * 1.6) + 0.001; float bm = max(bw.x, max(bw.y, bw.z)); bw = max(bw - bm * 0.62, 0.0); bw /= bw.x + bw.y + bw.z;
            vec3 tcol = cA * bw.x + cB * bw.y + cC * bw.z;
            float damp = smoothstep(0.52, 0.80, hc_n(vWxz * 0.085 + 11.0) * 0.7 + mid * 0.3) * (0.55 + 0.45 * bw.y) + wet * 0.55;   // dark, damp earth in the hollows
            damp = clamp(damp * smoothstep(0.55, 0.95, vWn), 0.0, 1.0);
            tcol *= (0.55 + 0.9 * big) * (0.8 + 0.4 * mid); tcol = mix(tcol, tcol * vec3(0.72, 0.86, 0.60), smoothstep(0.5, 0.8, hc_n(vWxz * 0.17 + 20.0)) * bw.x * 0.7);
            tcol = mix(vec3(dot(tcol, vec3(0.33))), tcol, 0.72); diffuseColor.rgb *= tcol * vec3(0.64, 0.655, 0.68) * mix(1.0, 0.50, damp);
            float sn = snowy * smoothstep(0.62, 0.90, vWn) * smoothstep(1.02 - snowy, 1.35 - snowy, hc_n(vWxz * 0.13) * 0.55 + mid * 0.30 + tcol.g * 0.5 + 0.12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.40, 0.47) * (0.85 + 0.25 * mid), sn); damp *= 1.0 - sn;${W.lowMode().simple ? ' diffuseColor.rgb *= 2.7;' : ''}`)   // simple lighting has no reflected light: lift the ground instead
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.97, 0.66, damp * (0.6 + 0.4 * mid));')
          .replace('#include <normal_fragment_maps>', `vec3 gn = mix(texture2D(nA, tuv).xyz, texture2D(nA, tuR).xyz, brk) * bw.x + mix(texture2D(nB, tuv).xyz, texture2D(nB, tuR).xyz, brk) * bw.y + texture2D(nC, tuv * 0.8).xyz * bw.z;
            gn = gn * 2.0 - 1.0; gn.xy *= mix(1.15, 0.6, damp); normal = perturbNormal2Arb(-vViewPosition, normal, gn, faceDirection);`);
      };
    }
    mat.userData.keepShader = true;
    W.terrain = new THREE.Mesh(geo, mat);
    scene.add(W.terrain);
  }

  // ------------------------------------------------------------ water: planar reflections + rippling normals + fresnel
  function waterNormals() {
    // tileable ripple normal map built from layered value noise
    const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d'), im = g.createImageData(s, s), d = im.data, hgt = new Float32Array(s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const ax = x / s * Math.PI * 2, ay = y / s * Math.PI * 2;
      let h = 0, amp = 1, f = 2;
      for (let o = 0; o < 5; o++) { h += vnoise(Math.cos(ax) * f + 11 * o, Math.sin(ax) * f + Math.cos(ay) * f * 0.8 + Math.sin(ay) * f * 0.8) * amp; f *= 2; amp *= 0.5; }
      hgt[y * s + x] = h;
    }
    const H = (x, y) => hgt[((y + s) % s) * s + ((x + s) % s)];
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * 3, dy = (H(x, y + 1) - H(x, y - 1)) * 3, l = Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  W.waters = [];
  W.makeWater = function (geo, pos, opts = {}) {
    let m;
    if (W.cheapWater !== false) {
      // glossy dark surface reflecting the baked eclipse sky (env map), rippled by a scrolling normal map
      if (!W.waterStd) {
        const n = W.tex.waterN; n.repeat.set(70, 70);
        W.waterStd = new THREE.MeshPhongMaterial({ color: 0x020406, specular: 0x161412, shininess: 500, normalMap: n, normalScale: new THREE.Vector2(0.18, 0.18),
          transparent: true, opacity: 0.95 });
      }
      m = new THREE.Mesh(geo, W.waterStd);
    } else if (THREE.Water) {
      m = new THREE.Water(geo, {
        textureWidth: 384, textureHeight: 384, waterNormals: W.tex.waterN, alpha: 1.0,
        sunDirection: new V3(0.15, 0.32, -0.94).normalize(), sunColor: opts.sun || 0xd8c8a8,
        waterColor: opts.color || 0x04080b, distortionScale: opts.distort || 0.9, fog: true,
      });
      m.material.uniforms.size.value = opts.size || 2.5;
      // darker, subtler reflections (the stock shader is tuned for a bright ocean)
      m.material.fragmentShader = m.material.fragmentShader
        .replace('vec3( 0.1 ) + reflectionSample * 0.9 + reflectionSample * specularLight', 'vec3( 0.015 ) + reflectionSample * 0.32 + reflectionSample * specularLight * 0.5')
        .replace('sunColor * diffuseLight * 0.3', 'sunColor * diffuseLight * 0.05');
      const orig = m.onBeforeRender;
      m.onBeforeRender = function () { W.hideHeavy(true); orig.apply(this, arguments); W.hideHeavy(false); };
    } else {
      m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: 0x030507, specular: 0x2a2c30, shininess: 140 }));
    }
    m.position.copy(pos); W.scene.add(m); W.waters.push(m);
    return m;
  };
  function buildWater(scene) {
    W.tex.water.encoding = THREE.LinearEncoding;
    W.tex.waterN = waterNormals();
    W.waterMat = new THREE.MeshPhongMaterial({ color: 0x030507, specular: 0x2a2c30, shininess: 140, transparent: true, opacity: 0.92, bumpMap: W.tex.water, bumpScale: 0.012 });
    // water removed by request: no surface meshes are created
  }

  const facing = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

  // generic overlap-free scatter: rejects spots too close to anything already placed
  function scatter(n, area, ok, minR) {
    const out = []; let tries = 0;
    while (out.length < n && tries++ < n * 40) {
      const x = area.x0 + rand() * (area.x1 - area.x0), z = area.z0 + rand() * (area.z1 - area.z0);
      if (!ok(x, z) || W.blocked(x, z, minR)) continue;
      out.push([x, z]);
    }
    return out;
  }
  W.scatter = scatter;

  function buildVillage() {
    W.church = W.place('church', W.CHURCH.x, W.CHURCH.z, 0, 1, -0.3);
    W.bell = W.church.getObjectByName('bell');
    W.addBox(0, -40, 5.0, 9.4); W.addBox(0, -28.5, 2.8, 2.8); W.addCircle(0, -49, 4.2);
    W.addLight(new V3(0, 8, -24), 0xff9a4a, 2.2, 16, 0.1);
    // (the three ruins that stood here read as half-built houses - missing half a roof, walls stopping mid-air - so the
    // village has whole houses in those spots)
    const houses = [['house_a', -24, 12], ['house_b', -27, -10], ['house_c', -16, -25], ['house_b', 22, 14], ['house_a', 27, -5], ['house_c', -11, 31], ['house_a', 15, 33],
      ['house_c', -36, 30], ['house_c', 34, 30], ['house_b', -39, -2], ['house_b', 17, -27], ['house_a', -48, 14], ['house_a', 46, 8]];
    const HS = { house_a: [3.25, 4.25], house_b: [2.25, 3.25], house_c: [3.25, 3.25], house_ruin: [3.25, 4.25] };
    W.houses = [];
    houses.forEach(([kind, x, z]) => {
      const ry = facing(x, z, 0, 3) + (rand() - 0.5) * 0.25, s = 0.95 + rand() * 0.1;
      const h = W.place(kind, x, z, ry, s, -0.15, Math.max(0.2, W.heightAt(x, z)));
      h.userData.kind = kind; W.houses.push(h);
      const [hw, hd] = HS[kind];
      W.addBox(x, z, hw * s, hd * s, ry);
      W.foundation(h, hw * s, hd * s, ry);
      if (kind !== 'house_ruin') { const fwd = new V3(Math.sin(ry), 0, Math.cos(ry)); W.addLight(new V3(x, 2, z).addScaledVector(fwd, hd + 1), 0xff8a3a, 1.4, 9, 0.15); }
    });
    W.place('well', -5, -2, 0.4); W.addCircle(-5, -2, 1.2);
    // the peddler's market stall, facing the road into the village
    if (HC.assets.stall) {
      const sx = 14.5, sz = 3, sry = facing(sx, sz, 0, 9);
      W.stall = W.place('stall', sx, sz, sry);
      W.addBox(sx, sz, 1.65, 1.0, sry);
      const fwd = new V3(Math.sin(sry), 0, Math.cos(sry));
      W.STALL = { pos: new V3(sx, 0, sz), ry: sry, front: new V3(sx, 0, sz).addScaledVector(fwd, 1.6), back: new V3(sx, 0, sz).addScaledVector(fwd, -0.15) };
      W.addLight(new V3(sx, W.heightAt(sx, sz) + 2.1, sz).addScaledVector(fwd, 1.0), 0xffa050, 1.8, 10, 0.25);
    }
    const sv = W.SHRINES.village.pos;
    W.place('shrine', sv.x, sv.z, 0); W.addCircle(sv.x, sv.z, 1.0); W.addLight(sv.clone().setY(1.2), 0xff6a20, 3, 14, 0.35);
    [[4, 40], [-4, 22], [-8, 8], [12, -6], [20, -16], [-20, -14], [-3, 62], [3, 100]].forEach(([x, z], i) => {
      const ry = rand() * 6.28; W.place('lamppost', x, z, ry); W.addCircle(x, z, 0.25);
      if (i % 3 !== 2) W.addLight(new V3(x - Math.sin(ry) * 0.85, W.heightAt(x, z) + 2.65, z - Math.cos(ry) * 0.85), 0xffa050, 1.6, 11, 0.25);
    });
    W.place('statue', -9, 14, facing(-9, 14, 0, 30), 1.1); W.addCircle(-9, 14, 0.9);
    W.place('wagon', -14, 48, 2.2); W.addBox(-14, 48 + 1.1, 1.0, 2.0, 2.2);
    [[-21, 17], [19, 19], [24, -1], [-13, 26]].forEach(([x, z], i) => { [x, z] = W.clearSpot(x, z, 0.9); W.place('crate', x, z, i * 0.7, 0.9); W.addCircle(x, z, 0.6); });
    // graveyard
    const graves = [], crosses = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
      if (rand() < 0.12) continue;
      const x = W.GRAVE.x - 9 + c * 3.4 + (rand() - 0.5) * 0.6, z = W.GRAVE.z - 7 + r * 4.2 + (rand() - 0.5) * 0.6;
      (rand() < 0.3 ? crosses : graves).push({ x, z, ry: Math.PI / 4 + (rand() - 0.5) * 0.3, rx: (rand() - 0.5) * 0.15, rz: (rand() - 0.5) * 0.2, s: 0.9 + rand() * 0.25, sink: 0.1 });
      W.addCircle(x, z, 0.45);
    }
    W.instance('grave', graves); W.instance('grave_cross', crosses);
    const fences = [];
    for (let i = 0; i < 26; i++) {
      if (i === 21 || i === 20) continue;
      const a = i / 26 * Math.PI * 2;
      fences.push({ x: W.GRAVE.x + Math.cos(a) * 15, z: W.GRAVE.z + Math.sin(a) * 13, ry: -a + Math.PI / 2, rz: (rand() - 0.5) * 0.12, s: 1.15 });
    }
    W.instance('fence', fences);
    const cr = facing(W.CRYPT.x, W.CRYPT.z, 20, -10);
    W.crypt = W.place('arch', W.CRYPT.x, W.CRYPT.z, cr, 0.55, -0.1);
    const back = new THREE.Mesh(new THREE.BoxGeometry(5, 8, 0.3), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    back.position.set(0, 4, 0); W.crypt.add(back);
    W.cryptGate = W.place('gate', W.CRYPT.x, W.CRYPT.z, cr, 0.6); W.cryptGate.scale.set(0.6, 0.55, 0.6);
    W.addBox(W.CRYPT.x, W.CRYPT.z, 2.5, 0.8, cr);
    const bz = new V3(W.CRYPT.x + Math.sin(cr) * 3 + Math.cos(cr) * 3, 0, W.CRYPT.z + Math.cos(cr) * 3 - Math.sin(cr) * 3);
    W.place('brazier', bz.x, bz.z); W.addLight(bz.clone().setY(W.heightAt(bz.x, bz.z) + 1.6), 0xff6020, 2.2, 10, 0.4);
    // the old south road
    W.place('arch', 0, 70, 0, 0.75, -0.2); W.addBox(-2.25, 70, 0.45, 0.5); W.addBox(2.25, 70, 0.45, 0.5);
    W.place('gallows', W.GALLOWS.x, W.GALLOWS.z, 0.7); W.addBox(W.GALLOWS.x, W.GALLOWS.z, 1.9, 1.9, 0.7);
    W.place('watchtower', W.TOWER.x, W.TOWER.z, 0); W.addCircle(W.TOWER.x, W.TOWER.z, 3.2);
    // three abandoned forest homes (whole houses now - the ruin model looked unfinished, not ruined)
    [[-130, 190], [-118, 205], [-145, 178]].forEach(([x, z], i) => { const ry = rand() * 6; const h = W.place(i === 1 ? 'house_c' : 'house_b', x, z, ry, 1); W.addBox(x, z, 3.3, 2.8, ry); W.foundation(h, i === 1 ? 3.25 : 2.25, i === 1 ? 3.25 : 3.25, ry); });
    W.place('wagon', 60, 16, 1.2); W.addBox(60, 16, 1.0, 2.0, 1.2);
  }

  // the edges of the village have gone wild: dead trees, brambles and fallen stone between the houses
  function dressVillage() {
    let sd = 90210; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const dead = [[], [], []], bush = [], rock = [[], [], []], fern = [];
    const spot = (r0, r1, clear, pad) => { for (let k = 0; k < 30; k++) { const a = R() * 6.283, r = r0 + R() * (r1 - r0), x = Math.cos(a) * r, z = 5 + Math.sin(a) * r; if (pathDist(x, z) > clear && !W.blocked(x, z, pad)) return [x, z]; } return null; };
    for (let i = 0; i < 26; i++) { const p = spot(26, 86, 5, 2.4); if (!p) continue; const s = 0.8 + R() * 0.75; dead[i % 3].push({ x: p[0], z: p[1], ry: R() * 6.28, rz: (R() - 0.5) * 0.14, s, sink: 0.2 }); W.addCircle(p[0], p[1], 0.3 * s + 0.12); }
    for (let i = 0; i < 60; i++) { const p = spot(18, 86, 3.4, 0.9); if (p) bush.push({ x: p[0], z: p[1], ry: R() * 6.28, s: 0.35 + R() * 0.6, sink: 0.12 }); }
    for (let i = 0; i < 46; i++) { const p = spot(16, 86, 3, 0.8); if (p) rock[i % 3].push({ x: p[0], z: p[1], ry: R() * 6.28, s: 0.1 + R() * 0.24, sink: 0.05 }); }
    for (let i = 0; i < 90; i++) { const p = spot(14, 86, 2.8, 0.7); if (p) fern.push({ x: p[0], z: p[1], ry: R() * 6.28, s: 0.4 + R() * 0.5, sink: 0.05 }); }
    dead.forEach((l, i) => { if (l.length) W.instance('deadtree' + (i + 1), l, 120, 50); });
    rock.forEach((l, i) => { if (l.length) W.instance('rockm' + (i + 1), l, 90, 50); });
    W.instance('bush', bush, 70, 50); if (W.vegMul) W.instance('fern', fern, 55, 50);
  }

  function buildCitadel() {
    const C = W.CITADEL, y = W.CIT_H;
    // ring of walls and towers around the courtyard; gap in the south for the gatehouse
    const R = 52, nSeg = 22;
    for (let i = 0; i < nSeg; i++) {
      const a = (i + 0.5) / nSeg * Math.PI * 2;
      const x = C.x + Math.sin(a) * R, z = C.z + Math.cos(a) * R;
      if (Math.abs(a - 0) < 0.25 || Math.abs(a - Math.PI * 2) < 0.25) continue;   // gatehouse gap (south, +Z)
      const ry = a;   // outer face (-Y in Blender = +Z local) points away from centre
      W.place('castle_wall', x, z, ry, 1.08, 0, y - 0.5);
      W.addBox(x, z, 7.4, 1.7, ry);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI * 2 + 0.26, x = C.x + Math.sin(a) * R, z = C.z + Math.cos(a) * R;
      W.place('castle_tower', x, z, a, 1, 0, y - 0.5); W.addCircle(x, z, 4.6);
      W.addLight(new V3(x, y + 9, z), 0xff8a3a, 1.2, 14, 0.2);
    }
    W.place('gatehouse', W.GATEHOUSE.x, W.GATEHOUSE.z, 0, 1, 0, y - 0.5);
    W.addBox(-5, W.GATEHOUSE.z, 2.6, 4.1); W.addBox(5, W.GATEHOUSE.z, 2.6, 4.1);
    W.addCircle(-8.2, W.GATEHOUSE.z + 3, 3.2); W.addCircle(8.2, W.GATEHOUSE.z + 3, 3.2);
    // the gaps beside the gatehouse: sealed with invisible one-way walls (you can leave the courtyard through them,
    // but the only way in is the gate). Chords along the wall line, 4-24 degrees either side of the gate.
    for (const side of [1, -1]) {
      const a1 = side * 4 / 180 * Math.PI, a2 = side * 24 / 180 * Math.PI, RR = 51.6;
      const x1 = C.x + Math.sin(a1) * RR, z1 = C.z + Math.cos(a1) * RR, x2 = C.x + Math.sin(a2) * RR, z2 = C.z + Math.cos(a2) * RR;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      W.addOneWay(x1, z1, x2, z2, C.x - mx, C.z - mz);            // "inside" = toward the courtyard
    }
    W.citadelGate = W.place('gate', W.GATEHOUSE.x, W.GATEHOUSE.z + 3.2, 0, 1, 0, y);
    W.citadelGate.scale.set(0.98, 1.1, 1);
    W.addBox(0, W.GATEHOUSE.z + 3.2, 2.6, 0.6, 0, () => !W.citadelOpen);
    W.addLight(new V3(0, y + 4, W.GATEHOUSE.z + 6), 0xff7a30, 2.4, 14, 0.3);
    W.keep = W.place('keep', C.x, C.z - 38, 0, 1, 0, y - 0.5);
    W.addBox(C.x, C.z - 38, 13.5, 11.5); [[-13, 11], [13, 11], [-13, -11], [13, -11]].forEach(([dx, dz]) => W.addCircle(C.x + dx, C.z - 38 + dz, 3.8));
    // courtyard dressing
    [[-18, 10], [18, 10], [-18, -15], [18, -15]].forEach(([dx, dz]) => { const x = C.x + dx, z = C.z + dz; W.place('brazier', x, z, 0, 1.4, 0, y); W.addCircle(x, z, 0.7); W.addLight(new V3(x, y + 2, z), 0xff5020, 2.4, 15, 0.4); });
    for (let i = 0; i < 6; i++) { const x = C.x - 25 + i * 10, z = C.z + 22; W.place('statue', x, z, Math.PI, 0.9, 0, y); W.addCircle(x, z, 0.85); }
    W.arenaCorvane = { x: C.x, z: C.z, r: 42, on: false }; W.arenaClamps.push(W.arenaCorvane);
    // the road up: ruined walls and a shrine
    const gs = W.SHRINES.gate.pos; W.place('shrine', gs.x, gs.z, 0); W.addCircle(gs.x, gs.z, 1.0); W.addLight(gs.clone().setY(W.heightAt(gs.x, gs.z) + 1.2), 0xff6a20, 3, 14, 0.35);
    [[-14, -300], [16, -370], [-12, -395]].forEach(([x, z], i) => { W.place('castle_wall', x, z, 0.4 + i, 0.5, -1.8); W.addBox(x, z, 3.5, 0.8, 0.4 + i); });
  }

  function buildCrater() {
    const K = W.CRATER, f = W.CATH_FLOOR;
    W.cathedral = W.place('cathedral', K.x, K.z, -Math.PI / 2, 1, 0, f - 4.2);   // swallowed to the knees
    W.addBox(K.x, K.z, 11.5, 23, -Math.PI / 2);
    W.addBox(K.x - 25, K.z, 13, 4.2, -Math.PI / 2);   // facade & towers
    W.addLight(new V3(K.x - 30, f + 15, K.z), 0xff9a4a, 2.5, 26, 0.1);
    const rs = W.SHRINES.rim.pos; W.place('shrine', rs.x, rs.z, 0); W.addCircle(rs.x, rs.z, 1.0); W.addLight(rs.clone().setY(W.heightAt(rs.x, rs.z) + 1.2), 0xff6a20, 3, 14, 0.35);
    // drowned graves and broken pews on the crater floor
    const graves = scatter(40, { x0: K.x - 70, x1: K.x + 70, z0: K.z - 70, z1: K.z + 70 }, (x, z) => { const d = Math.hypot(x - K.x, z - K.z); return d > 36 && d < 80; }, 1.2)
      .map(([x, z]) => { W.addCircle(x, z, 0.45); return { x, z, ry: rand() * 6, rx: (rand() - 0.5) * 0.4, rz: (rand() - 0.5) * 0.4, s: 1, sink: 0.25 }; });
    W.instance('grave', graves);
    [[K.x - 48, K.z - 14], [K.x - 52, K.z + 12], [K.x - 60, K.z - 2]].forEach(([x, z], i) => { W.place('pew', x, z, 1.4 + i, 1, -0.2); W.addBox(x, z, 1.8, 0.3, 1.4 + i); });
    [[K.x - 42, K.z - 22], [K.x - 42, K.z + 22]].forEach(([x, z]) => { W.place('lamppost', x, z, Math.PI / 2); W.addLight(new V3(x - 0.85, W.heightAt(x, z) + 2.65, z), 0x9ab8ff, 1.4, 11, 0.2); });
  }

  function buildForestAndWilds() {
    // landmark clearings
    W.statues = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.3, x = W.HEART.x + Math.cos(a) * 24, z = W.HEART.z + Math.sin(a) * 24;
      const st = W.place('statue', x, z, facing(x, z, W.HEART.x, W.HEART.z), 1.0, -0.1);
      const c = { x, z, r: 0.85 }; W.dynCircles.push(c);
      W.statues.push({ mesh: st, col: c, home: new V3(x, 0, z), unseen: 0, ring: true });
    }
    W.arenaSentinel = { x: W.HEART.x, z: W.HEART.z, r: 21, on: false }; W.arenaClamps.push(W.arenaSentinel);
    [[-186, -2], [-214, 6], [-240, -26], [-290, -34], [-330, -40], [-262, -70]].forEach(([x, z]) => {
      const st = W.place('statue', x, z, facing(x, z, W.HEART.x, W.HEART.z), 1.0, -0.1);
      const c = { x, z, r: 0.85 }; W.dynCircles.push(c);
      W.statues.push({ mesh: st, col: c, home: new V3(x, 0, z), unseen: 0 });
    });
    // hermit's camp
    const hs = W.SHRINES.hermit.pos; W.place('shrine', hs.x, hs.z, 0); W.addCircle(hs.x, hs.z, 1.0); W.addLight(hs.clone().setY(W.heightAt(hs.x, hs.z) + 1.2), 0xff6a20, 3, 14, 0.35);
    W.place('house_b', W.HERMIT.x - 4, W.HERMIT.z - 8, 0.3, 0.75); W.addBox(W.HERMIT.x - 4, W.HERMIT.z - 8, 2.0, 2.5, 0.3);
    W.addLight(new V3(W.HERMIT.x - 3, 2, W.HERMIT.z - 4), 0xff8a3a, 1.4, 9, 0.15);
    W.place('deadtrunk', W.HERMIT.x + 3, W.HERMIT.z + 3, 1.0, 1.2); W.addBox(W.HERMIT.x + 3, W.HERMIT.z + 3, 2.4, 0.5, 1.0);
    // vegetation (overlap-free: every placement checks what is already there)
    const okVeg = (x, z, clear = 5) => {
      if (pathDist(x, z) < clear) return false;
      if (Math.hypot(x, z - 5) < 88 || Math.hypot(x, z) > 610) return false;
      if (Math.hypot(x - W.HEART.x, z - W.HEART.z) < 30 || Math.hypot(x - W.HERMIT.x, z - W.HERMIT.z) < 16) return false;
      if (Math.hypot(x - W.WHISPER.x, z - W.WHISPER.z) < 8) return false;
      if (Math.hypot(x - W.CITADEL.x, z - W.CITADEL.z) < 75) return false;
      if (Math.hypot(x - W.CRATER.x, z - W.CRATER.z) < 62) return false;
      if (W.heightAt(x, z) < W.waterAt(x, z) + 0.2) return false;
      return true;
    };
    const pines = [[], [], []], dead = [[], [], []], bushes = [], rocks = [[], [], []], ferns = [], grass = [], mossy = [];
    const PINE = ['pine1', 'pine3', 'pine5'], DEAD = ['deadtree1', 'deadtree2', 'deadtree3'], ROCK = ['rockm1', 'rockm2', 'rockm3'];
    const forestArea = { x0: -620, x1: -150, z0: -420, z1: 420 };
    const pick = () => Math.floor(rand() * 3);
    scatter(1800, forestArea, (x, z) => okVeg(x, z), 2.6).forEach(([x, z]) => {
      const s = 1.1 + rand() * 0.8;
      if (rand() < 0.18) dead[pick()].push({ x, z, ry: rand() * 6.28, s: s * 0.85, rz: (rand() - 0.5) * 0.1, sink: 0.25 });
      else pines[pick()].push({ x, z, ry: rand() * 6.28, s, sy: s * (0.9 + rand() * 0.4), sink: 0.25 });
      W.addCircle(x, z, 0.3 * s + 0.15);
    });
    scatter(1000, { x0: -620, x1: 620, z0: -620, z1: 620 }, (x, z) => x > -150 && okVeg(x, z) && rand() < 0.75, 3.5).forEach(([x, z]) => {
      const s = 1.0 + rand() * 0.8;
      if (rand() < 0.45) dead[pick()].push({ x, z, ry: rand() * 6.28, s, sink: 0.25 }); else pines[pick()].push({ x, z, ry: rand() * 6.28, s, sy: s, sink: 0.25 });
      W.addCircle(x, z, 0.3 * s + 0.15);
    });
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, x = W.WHISPER.x + Math.cos(a) * 10, z = W.WHISPER.z + Math.sin(a) * 10; dead[i % 3].push({ x, z, ry: rand() * 6.28, s: 1.1, sink: 0.2 }); W.addCircle(x, z, 0.5); }
    scatter(260, { x0: -620, x1: 620, z0: -620, z1: 620 }, (x, z) => okVeg(x, z, 6), 3).forEach(([x, z]) => {
      const s = 0.5 + rand() * 1.1;
      if (rand() < 0.15) { mossy.push({ x, z, ry: rand() * 6.28, s: s * 1.4, sink: 0.2 }); W.addCircle(x, z, 1.3 * s); }
      else { rocks[pick()].push({ x, z, ry: rand() * 6.28, s, sink: 0.25 * s }); W.addCircle(x, z, 1.2 * s); }
    });
    // ground clutter: ferns under the canopy, wispy grass in the open (no collision)
    const vm = W.vegMul === undefined ? 1 : W.vegMul;
    const seedSave = seed;   // clutter density is per-player; keep the shared world layout deterministic
    if (vm > 0) {
      scatter(Math.round(3500 * vm), forestArea, (x, z) => okVeg(x, z, 2.5), 0.8).forEach(([x, z]) => ferns.push({ x, z, ry: rand() * 6.28, s: 0.6 + rand() * 0.7, sink: 0.05 }));
      scatter(Math.round(4000 * vm), { x0: -620, x1: 620, z0: -620, z1: 620 }, (x, z) => x > -200 && okVeg(x, z, 2.5) && W.heightAt(x, z) > 1, 0.8).forEach(([x, z]) => grass.push({ x, z, ry: rand() * 6.28, s: 0.5 + rand() * 0.6, sink: 0.05 }));
    }
    seed = seedSave;
    // the crimson tree at the heart of Blackroot
    W.place('twisted', W.HEART.x - 2, W.HEART.z + 3, 0.6, 1.1, -0.3); W.addCircle(W.HEART.x - 2, W.HEART.z + 3, 1.6);
    W.addLight(new V3(W.HEART.x - 2, W.heightAt(W.HEART.x, W.HEART.z) + 6, W.HEART.z + 3), 0xff3a20, 1.2, 22, 0.2);
    const cliffs = scatter(40, { x0: -640, x1: 640, z0: -640, z1: 640 }, (x, z) => { const d = Math.hypot(x, z); return d > 470 && d < 600 && pathDist(x, z) > 20; }, 10)
      .map(([x, z]) => { W.addCircle(x, z, 7); return { x, z, ry: rand() * 6, s: 1 + rand(), sink: 1.5 }; });
    scatter(1500, { x0: -620, x1: 620, z0: -620, z1: 620 }, (x, z) => okVeg(x, z, 3.2), 1.2).forEach(([x, z]) => bushes.push({ x, z, ry: rand() * 6.28, s: 0.5 + rand() * 0.7, sink: 0.15 }));
    PINE.forEach((n, i) => W.instance(n, pines[i], 110, 50));
    DEAD.forEach((n, i) => W.instance(n, dead[i], 110, 50));
    ROCK.forEach((n, i) => W.instance(n, rocks[i], 90, 50));
    W.instance('mossrocks', mossy, 80, 50);
    W.instance('bush', bushes, 60, 50);
    W.instance('fern', ferns, 34, 25);
    W.instance('grass', grass, 30, 25);
    W.instance('cliff', cliffs, 400);
    const logs = scatter(60, forestArea, (x, z) => okVeg(x, z), 3).map(([x, z]) => { const ry = rand() * 6; W.addBox(x, z, 2.2, 0.5, ry); return { x, z, ry, s: 1.2, sink: 0.1 }; });
    W.instance('deadtrunk', logs, 110);
  }

  function buildDistant(scene) {
    // the Ashen Citadel on its hill, seen from all over Veyr: a dark shape the colour of deep fog, windows still burning
    const silMat = W.silMat = new THREE.MeshBasicMaterial({ color: 0x0b0c10, fog: false }), winMat = new THREE.MeshBasicMaterial({ color: 0xff8c3a, fog: false, toneMapped: false });
    const g = new THREE.Group();
    const parts = [['keep', 0, -38, 1.25], ['gatehouse', 0, 50, 1]];
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2 + 0.26; parts.push(['castle_tower', Math.sin(a) * 52, Math.cos(a) * 52, 1 + (i % 3) * 0.14]); }
    for (let i = 0; i < 22; i++) { const a = (i + 0.5) / 22 * Math.PI * 2; parts.push(['castle_wall', Math.sin(a) * 52, Math.cos(a) * 52, 1.08, a]); }
    parts.forEach(([n, x, z, s, ry]) => {
      const t = W.clone(n); t.traverse(o => { if (o.isMesh) { o.material = /Glow/.test(o.material.name) ? winMat : silMat; } });
      t.position.set(x, 0, z); t.rotation.y = ry || 0; t.scale.setScalar(s); g.add(t);
    });
    const hill = new THREE.Mesh(new THREE.CylinderGeometry(66, 420, 130, 28, 4), silMat), hp = hill.geometry.attributes.position;
    for (let i = 0; i < hp.count; i++) { const y = hp.getY(i), k = 1 + fbm(hp.getX(i) * 0.02 + 3, hp.getZ(i) * 0.02 + y * 0.01) * (y < 60 ? 0.35 : 0.05); hp.setX(i, hp.getX(i) * k); hp.setZ(i, hp.getZ(i) * k); }
    hill.position.set(0, -65, 0); g.add(hill);
    g.traverse(o => { if (o.isMesh) { o.renderOrder = -5; o.frustumCulled = false; o.userData.gfx = true; } });
    W.citadelSil = g; scene.add(g);
  }

  // ------------------------------------------------------------ underground places
  function buildDungeon(d) {
    const mark = ([x0, z0, x1, z1], v) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) d.grid[z * d.GW + x] = v; };
    Object.values(d.rooms).forEach(r => mark(r, 1));
    d.solid.forEach(r => mark(r, 0));
    const walls = [];
    for (let z = 0; z < d.GH; z++) for (let x = 0; x < d.GW; x++) {
      if (d.grid[z * d.GW + x]) continue;
      let adj = false;
      for (let a = -1; a <= 1 && !adj; a++) for (let b = -1; b <= 1; b++) { const xx = x + a, zz = z + b; if (xx >= 0 && zz >= 0 && xx < d.GW && zz < d.GH && d.grid[zz * d.GW + xx]) { adj = true; break; } }
      if (adj) walls.push([x, z]);
    }
    const H = d.ceil + 0.3;
    const wallMat = W.triplanar(new THREE.MeshStandardMaterial({ roughness: 0.9 }), d.key === 'cathedral' ? 'blocks' : d.key === 'catacombs' ? 'rockwall' : 'brick', d.key === 'cathedral' ? 0.34 : 0.26, d.key === 'cathedral' ? 0x8a8680 : d.key === 'catacombs' ? 0x8a837a : 0x6a625e);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, H, CELL), wallMat, walls.length), m4 = new THREE.Matrix4();
    walls.forEach(([x, z], i) => { const p = W.cellPos(d.key, x, z, H / 2); m4.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, m4); });
    W.scene.add(im); W.extraMeshes = W.extraMeshes || []; W.extraMeshes.push(im);
    trimDungeon(d, H, wallMat);
    const fx = d.DX + d.GW * CELL / 2, fz = d.DZ + d.GH * CELL / 2;
    // (the floor used a clone of a texture that was still loading, which left every dungeon floor black)
    const cob = pbr('cobble');
    const floorMat = cob ? W.triplanar(new THREE.MeshStandardMaterial({ roughness: d.key === 'cathedral' ? 0.42 : 0.72 }), 'cobble', d.key === 'cathedral' ? 0.3 : 0.36, d.key === 'cathedral' ? 0x4e545c : d.key === 'below' ? 0x4a4040 : 0x544d45)
      : new THREE.MeshStandardMaterial({ map: W.tex.floor, normalMap: W.tex.floorN, color: 0x8a8580, roughness: 0.85 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(d.GW * CELL, d.GH * CELL, d.GW >> 1, d.GH >> 1), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.position.set(fx, 0, fz); W.scene.add(floor); floor.userData.noCast = true; W.extraMeshes.push(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(d.GW * CELL, d.GH * CELL), W.triplanar(new THREE.MeshStandardMaterial({ roughness: 1 }), d.key === 'cathedral' ? 'blocks' : 'rockwall', 0.32, 0x4a4642));
    ceil.userData.noCast = true; W.extraMeshes.push(ceil);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(fx, d.ceil, fz); W.scene.add(ceil);
    const sh = Object.values(W.SHRINES).find(s => s.dungeon === d.key);
    if (sh) { sh.pos = W.cellPos(d.key, sh.cell[0], sh.cell[1]); W.place('shrine', sh.pos.x, sh.pos.z, 0, 1, 0, 0); W.addCircle(sh.pos.x, sh.pos.z, 1.0); W.addLight(sh.pos.clone().setY(1.2), 0xff6a20, 3, 14, 0.35); }
  }
  const P = W.cellPos;
  function brazier(key, x, z, s = 1) { const p = P(key, x, z); W.place('brazier', p.x, p.z, 0, s, 0, 0); W.addLight(p.clone().setY(1.6 * s), 0xff6020, 2.2, 12, 0.4); W.addCircle(p.x, p.z, 0.5 * s); }
  function seal(key, x, z) {
    const sp = P(key, x, z), g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.3, 0.3, 40), new THREE.MeshStandardMaterial({ color: 0x1a1716, roughness: 0.8, map: W.tex.grunge }));
    const glow = new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false });
    for (let r = 0; r < 3; r++) { const t = new THREE.Mesh(new THREE.TorusGeometry(2 + r * 1.6, 0.07, 6, 48), glow); t.rotation.x = Math.PI / 2; t.position.y = 0.17; g.add(t); }
    for (let i = 0; i < 8; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 5.2), glow); b.rotation.y = i / 8 * Math.PI; b.position.y = 0.17; g.add(b); }
    g.add(disc); g.position.copy(sp); W.scene.add(g);
    W.sealMat = glow; W.addLight(sp.clone().setY(1.5), 0xff2010, 3, 18, 0.2);
    return sp;
  }
  function fogWall(key, x, z, w) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 7), new THREE.MeshBasicMaterial({ color: 0xc8b89a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    const p = P(key, x, z); m.position.set(p.x, 3.5, p.z - 1); W.scene.add(m); return m;
  }
  function dressCatacombs() {
    const k = 'catacombs';
    for (let i = 0; i < 4; i++) for (const cx of [33, 43]) { const p = P(k, cx, 2 + i * 3.5); W.place('sarcophagus', p.x, p.z, Math.PI / 2, 1, 0, 0); W.addCircle(p.x, p.z, 1.1); }
    [[31, 1], [44, 14], [31, 14], [7, 13], [14, 24], [26, 31], [52, 31], [26, 41], [52, 41]].forEach(([x, z]) => brazier(k, x, z));
    for (let i = 0; i < 3; i++) { const p = P(k, 8 + i * 3, 25); W.place('sarcophagus', p.x, p.z, 0, 0.9, 0, 0); }
    for (let i = 0; i < 14; i++) { const p = P(k, 24 + (i * 7) % 30, 31 + (i * 3) % 10); W.place('bones', p.x, p.z, i, 1, 0, 0); }
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, p = P(k, 40 + Math.cos(a) * 13, 71 + Math.sin(a) * 11); W.place('pillar', p.x, p.z, a, 1.0, 0, 0); W.addCircle(p.x, p.z, 0.9); if (i % 2 === 0) W.addLight(p.clone().setY(3), 0x8aa0ff, 1.0, 12, 0.3); }
    W.fogBrother = fogWall(k, 39, 56, 6.2);
    W.DUNGEONS.catacombs.blockers.push({ r: [38, 56, 41, 57], on: () => W.fogWall === 'brother' });
  }
  function dressCathedral() {
    const k = 'cathedral';
    for (let z = 12; z < 52; z += 5) for (const x of [12, 31]) { const p = P(k, x, z); W.place('pillar', p.x, p.z, 0, 1.9, 0, 0); W.addCircle(p.x, p.z, 1.4); }
    for (let z = 14; z < 50; z += 3) for (const x of [17, 26]) { const p = P(k, x, z); W.place('pew', p.x, p.z, Math.PI, 1, 0, 0); W.addBox(p.x, p.z, 1.8, 0.3); }
    [[14, 2], [29, 2], [10, 20], [33, 20], [10, 44], [33, 44], [5, 26], [39, 26], [22, 56]].forEach(([x, z]) => brazier(k, x, z, 1.2));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, p = P(k, 22 + Math.cos(a) * 12, 70 + Math.sin(a) * 9); W.place('pillar', p.x, p.z, a, 1.6, 0, 0); W.addCircle(p.x, p.z, 1.2); }
    // the hanging bell above the arena
    const bp = P(k, 22, 70);
    const bell = W.clone('church').getObjectByName('bell');
    if (bell) { bell.parent && bell.parent.remove(bell); bell.position.set(bp.x, 9, bp.z); bell.scale.setScalar(2.2); W.scene.add(bell); W.bigBell = bell; }
    W.addLight(new V3(bp.x, 6, bp.z), 0x9ab8ff, 2.0, 20, 0.15);
    W.fogBell = fogWall(k, 22, 58, 20);
    W.DUNGEONS.cathedral.blockers.push({ r: [16, 58, 28, 59], on: () => W.fogWall === 'bell' });
    // flooded floor sheen in the nave
  }
  function dressBelow() {
    const k = 'below';
    for (let i = 0; i < 4; i++) for (const cx of [33, 43]) { const p = P(k, cx, 2 + i * 3.5); W.place('sarcophagus', p.x, p.z, Math.PI / 2, 1, 0, 0); W.addCircle(p.x, p.z, 1.1); }
    [[31, 1], [44, 14], [33, 31], [45, 31], [25, 41], [53, 41]].forEach(([x, z]) => brazier(k, x, z));
    W.plates = [P(k, 28, 40), P(k, 50, 40)].map(p => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.18, 20), new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.9, map: W.tex.grunge }));
      const rune = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.06, 6, 28), new THREE.MeshBasicMaterial({ color: 0x331a10 }));
      rune.rotation.x = Math.PI / 2; rune.position.y = 0.11; g.add(base, rune); g.position.copy(p); W.scene.add(g);
      return { pos: p, rune, light: W.addLight(p.clone().setY(1), 0xff7a30, 0, 7, 0.1), pressed: false };
    });
    const gp = P(k, 39, 42); W.gate = W.place('gate', gp.x, gp.z - 0.6, 0, 1, 0, 0); W.gate.scale.set(1.2, 1.15, 1);
    W.DUNGEONS.below.blockers.push({ r: [38, 42, 41, 43], on: () => !W.gateOpen });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, p = P(k, 40 + Math.cos(a) * 13, 71 + Math.sin(a) * 11); W.place('pillar', p.x, p.z, a, 1.0, 0, 0); W.addCircle(p.x, p.z, 0.9); if (i % 2 === 0) W.addLight(p.clone().setY(3), 0xff4a1a, 1.4, 12, 0.3); }
    [[26, 60], [54, 60], [26, 82], [54, 82]].forEach(([x, z]) => brazier(k, x, z, 1.4));
    W.SEAL = seal(k, 40, 80);
    const th = new THREE.Group(), stoneM = new THREE.MeshStandardMaterial({ color: 0x2a2826, map: W.tex.grunge, roughness: 0.9 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 2), stoneM); seat.position.y = 0.6;
    const backr = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5, 0.6), stoneM); backr.position.set(0, 2.5, 0.8);
    th.add(seat, backr); th.position.set(W.SEAL.x, 0.2, W.SEAL.z + 0.5); W.scene.add(th); W.addCircle(W.SEAL.x, W.SEAL.z + 0.5, 1.4);
    W.fogKing = fogWall(k, 39, 56, 6.2);
    W.DUNGEONS.below.blockers.push({ r: [38, 56, 41, 57], on: () => W.fogWall === 'king' });
  }

  // ------------------------------------------------------------ ash particles
  function buildAsh(scene) {
    const N = 1600, geo = new THREE.BufferGeometry(), p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * 60; p[i * 3 + 1] = Math.random() * 30; p[i * 3 + 2] = (Math.random() - 0.5) * 60; }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    W.ash = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9a9288, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false }));
    W.ash.frustumCulled = false; scene.add(W.ash);
  }

  // bake the eclipse sky into a prefiltered environment map once (for water and metal reflections)
  W.makeEnv = function (renderer) {
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), W.skyMat); s.add(sky);
    const rt = pm.fromScene(s, 0.02);
    W.env = rt.texture;   // kept for metals; water stays env-free (the corona's HDR values bloom out)
    pm.dispose();
  };
  W.gateOpen = false; W.fogWall = null;
  // a short sawn log that fits under the sitting pose (which was made for a chair): add it to whoever sits down
  let logParts = null;
  W.logSeat = function () {
    if (!logParts) {
      const mk = c => { const m = new THREE.MeshStandardMaterial({ roughness: 0.95, color: c }); return W.lowMat(W.triplanar(m, 'wood', 1.1, c)); };
      const g = new THREE.CylinderGeometry(0.215, 0.235, 1.15, 14, 3), p = g.attributes.position; g.rotateZ(Math.PI / 2);
      for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 5 + Math.atan2(p.getY(i), p.getZ(i)) * 3) * 0.045; p.setY(i, p.getY(i) * k); p.setZ(i, p.getZ(i) * k); }
      g.computeVertexNormals(); logParts = [g, [mk(0x2e241b), mk(0x5c4630), mk(0x5c4630)]];
    }
    const m = new THREE.Mesh(logParts[0], logParts[1]); m.position.set(0, 0.215, -0.33); m.castShadow = m.receiveShadow = true; return m;
  };

  W.update = function (dt, t, camPos, cam) {
    HC.debugCam = cam;
    W.skyMat.uniforms.t.value = t;
    W.sky.position.copy(camPos);
    const dc = Math.hypot(camPos.x - W.CITADEL.x, camPos.z - W.CITADEL.z);
    W.citadelSil.visible = camPos.x < 1500 && dc > 260;
    if (W.citadelSil.visible) {
      // drawn 330 m away and scaled so it sits exactly where the real castle is, a little larger than life
      const dir = new V3(W.CITADEL.x - camPos.x, 0, W.CITADEL.z - camPos.z).normalize(), D = Math.min(dc, 330), k = D / dc * 1.35;
      W.citadelSil.scale.setScalar(k); W.citadelSil.position.set(camPos.x + dir.x * D, camPos.y + (W.CIT_H - camPos.y) * D / dc + 5, camPos.z + dir.z * D);
      W.silMat.color.copy(W.skyMat.uniforms.horizon.value).multiplyScalar(0.42);
    }
    W.tex.water.offset.set(t * 0.004, t * 0.006);
    if (W.waterStd) { W.tex.waterN.offset.set(t * 0.006, t * 0.004); W.waterStd.normalScale.set(0.17 + Math.sin(t * 0.4) * 0.03, 0.17); }
    // only the water you can actually see renders its reflection
    W.waters.forEach(w => {
      if (w.material.uniforms && w.material.uniforms.time) w.material.uniforms.time.value = t * 0.35;
      const under = w.position.x > 1500;
      w.visible = under === (camPos.x > 1500) && Math.hypot(w.position.x - camPos.x, w.position.z - camPos.z) < 260;
    });
    streamChunks(camPos);
    cullPlaced(camPos);
    (W.extraMeshes || []).forEach(m => { m.visible = camPos.x > 1500; });
    const a = W.ash.geometry.attributes.position, arr = a.array;
    if (W.ash.visible) for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= dt * (0.4 + (i % 7) * 0.05); arr[i] += Math.sin(t * 0.5 + i) * dt * 0.3;
      if (arr[i + 1] < camPos.y - 8) { arr[i + 1] = camPos.y + 14; arr[i] = camPos.x + (Math.random() - 0.5) * 60; arr[i + 2] = camPos.z + (Math.random() - 0.5) * 60; }
      if (Math.abs(arr[i] - camPos.x) > 32) arr[i] = camPos.x + (Math.random() - 0.5) * 60;
      if (Math.abs(arr[i + 2] - camPos.z) > 32) arr[i + 2] = camPos.z + (Math.random() - 0.5) * 60;
    }
    a.needsUpdate = true;
    W.ash.material.color.setHex(camPos.x > 1500 ? 0x4a3a30 : 0x9a9288);
    if (W.gate) { const ty = W.gateOpen ? 6.2 : 0; W.gate.position.y += (ty - W.gate.position.y) * Math.min(1, dt * 0.8); }
    if (W.citadelGate) { const ty = W.CIT_H + (W.citadelOpen ? 7 : 0); W.citadelGate.position.y += (ty - W.citadelGate.position.y) * Math.min(1, dt * 0.6); }
    [['brother', W.fogBrother], ['bell', W.fogBell], ['king', W.fogKing]].forEach(([k, m]) => { if (m) { const to = W.fogWall === k ? 0.35 + Math.sin(t * 3) * 0.05 : 0; m.material.opacity += (to - m.material.opacity) * Math.min(1, dt * 2); } });
    if (W.sealMat) W.sealMat.color.setRGB(0.8 + Math.sin(t * 1.7) * 0.2, 0.08, 0.04);
  };
})();
