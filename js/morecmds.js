// THE HOLLOW CROWN - 35 more commands (Fun, Pranks, Buffs, Sky, Battle, Secrets). They join the command list in
// js/access.js (HC.Access.COMMANDS), so they show in the F8 menu, take roles and permissions like every other
// command, and travel the same way: AC.apply runs on every machine -> HC.Extras.adm -> here.
//   * player effects: the target's own machine changes their stats; every machine draws the visuals on them
//   * world effects: the host moves and hurts enemies; every machine draws
(function () {
  const V3 = THREE.Vector3, $ = id => document.getElementById(id);
  const G = () => HC.Game, api = () => HC.Game && HC.Game.api, Net = HC.Net, W = HC.World, A = HC.Audio;
  const me = () => (api() ? api().me() : null);
  const AC = HC.Access, X = HC.Extras, CMDS = AC.COMMANDS;
  const nowS = () => performance.now() / 1000;
  const msg = t => api() && api().message(t);
  const play = (n, p, v) => { try { A.play(n, p || null, v); } catch (e) { } };
  const vec = a => new V3(a[0], a[1], a[2]);
  const ground = (x, z, y) => (x > 1500 ? y : W.heightAt(x, z));
  const lim = (v, lo, hi, d) => { const n = parseFloat(v); return Math.max(lo, Math.min(hi, isNaN(n) ? d : n)); };
  const send = e => G().event(Object.assign({ t: 'xfx' }, e));
  const live = () => [...G().enemies.values()].filter(e => e.alive && e.type !== 'watcher');
  const hostHit = (en, dmg, poise, from, by) => { if (en.alive && en.type !== 'watcher') en.takeHit(dmg, poise, from, by); };
  const push = (en, dx, dz) => { if (en.boss) return; W.move(en.pos, dx, dz, (en.cfg && en.cfg.r) || 0.5); if (en.pos.x < 1500) en.pos.y = W.heightAt(en.pos.x, en.pos.z); };

  // ---------------------------------------------------------------- command definitions (same shape as access.js)
  const num = (k, label, def, min, max) => ({ k, type: 'num', label, def, min, max });
  const sel = (k, label, opts, def) => ({ k, type: 'select', label, opts, def });
  const P = { target: 'players', net: true }, WD = { target: 'none', net: true };
  const sec = (d, max = 300) => num('s', 'sec', d, 1, max);
  const COLORS = () => [['0xffd070', 'gold'], ['0x6fa0ff', 'blue'], ['0xff4a3a', 'red'], ['0x6fe07a', 'green'], ['0xb070ff', 'purple'], ['0xffffff', 'white']];
  const NEW = {
    // ---- fun (visible to everyone)
    bighead: { ...P, cat: 'Fun', label: 'Big head', desc: 'Heads swell (or shrink) for a while', self: true, params: [num('mul', 'x', 2.6, 0.3, 4), sec(30)] },
    twirl: { ...P, cat: 'Fun', label: 'Twirl', desc: 'They spin like a top', self: true, params: [sec(8, 60)] },
    dance: { ...P, cat: 'Fun', label: 'Dance', desc: 'They stop and dance', self: true, params: [sec(8, 60)] },
    sit: { ...P, cat: 'Fun', label: 'Sit down', desc: 'They sit on the spot', self: true, params: [sec(10, 120)] },
    zombify: { ...P, cat: 'Fun', label: 'Zombify', desc: 'They shamble like the dead, at half speed', self: true, params: [sec(20, 300)] },
    rainbow: { ...P, cat: 'Fun', label: 'Rainbow', desc: 'Their clothes cycle through every colour', self: true, params: [sec(20, 600)] },
    glow: { ...P, cat: 'Fun', label: 'Glow', desc: 'A coloured aura around them', self: true, params: [sel('c', 'colour', COLORS, '0xffd070'), sec(60, 3600)] },
    halo: { ...P, cat: 'Fun', label: 'Halo', desc: 'Toggle: a golden halo over their head', self: true },
    wisp: { ...P, cat: 'Fun', label: 'Wisp', desc: 'Toggle: a little light follows them around', self: true },
    trail: { ...P, cat: 'Fun', label: 'Fire trail', desc: 'They leave embers wherever they walk', self: true, params: [sec(20, 600)] },
    bounce: { ...P, cat: 'Fun', label: 'Bouncy', desc: 'They bounce along like a ball', self: true, params: [sec(15, 120)] },
    confetti: { ...P, cat: 'Fun', label: 'Confetti', desc: 'A burst of confetti over their head', self: true },
    // ---- buffs
    regen: { ...P, cat: 'Buffs', label: 'Regenerate', desc: 'Heals 5% health every second', self: true, params: [sec(20, 600)] },
    vampire: { ...P, cat: 'Buffs', label: 'Vampire', desc: 'Their blows drink 25% of the damage back as health', self: true, params: [sec(30, 600)] },
    berserk: { ...P, cat: 'Buffs', label: 'Berserk', desc: 'Double damage, 40% faster, red-eyed', self: true, params: [sec(20, 300)] },
    orbit: { ...P, cat: 'Buffs', label: 'Orbiting blades', desc: 'Three glowing blades circle them and cut what they touch', self: true, params: [sec(20, 300)] },
    // ---- pranks (only the target's screen)
    flip: { ...P, cat: 'Pranks', label: 'Upside down', desc: 'Their screen turns upside down', params: [sec(10, 120)] },
    mirror: { ...P, cat: 'Pranks', label: 'Mirror world', desc: 'Their screen is mirrored: left is right', params: [sec(20, 120)] },
    noir: { ...P, cat: 'Pranks', label: 'Old film', desc: 'Their world goes black and white', params: [sec(30, 600)] },
    deepfry: { ...P, cat: 'Pranks', label: 'Deep fry', desc: 'Their colours go absolutely nuclear', params: [sec(15, 120)] },
    scatter: { ...P, cat: 'Pranks', label: 'Scatter', desc: 'Teleport them somewhere random nearby', params: [num('r', 'metres', 40, 5, 200)] },
    // ---- sky & weather (everyone)
    snow: { ...WD, cat: 'Sky', label: 'Snow', desc: 'Snow falls on everyone', params: [sec(60, 1200)] },
    rain: { ...WD, cat: 'Sky', label: 'Rain', desc: 'A downpour', params: [sec(60, 1200)] },
    aurora: { ...WD, cat: 'Sky', label: 'Aurora', desc: 'Green and violet lights across the sky', params: [sec(45, 1200)] },
    eclipse: { ...WD, cat: 'Sky', label: 'Red eclipse', desc: 'The sky bleeds and the fog closes in', params: [sec(30, 600)] },
    disco: { ...WD, cat: 'Sky', label: 'Disco', desc: 'The whole world flashes every colour', params: [sec(15, 120)] },
    // ---- battle (the host moves and hurts enemies)
    timestop: { ...WD, cat: 'Battle', label: 'Stop time', desc: 'Every enemy nearby freezes; the world goes grey', params: [sec(6, 30), num('r', 'metres', 40, 5, 200)] },
    blackhole: { ...WD, cat: 'Battle', label: 'Black hole', desc: 'A black hole in front of you swallows enemies, then bursts', params: [sec(6, 20)] },
    airstrike: { ...WD, cat: 'Battle', label: 'Airstrike', desc: 'A line of explosions marches out in front of you' },
    minefield: { ...WD, cat: 'Battle', label: 'Minefield', desc: 'Hidden mines around you blow up enemies that step on them', params: [num('n', 'mines', 10, 1, 30)] },
    turret: { ...WD, cat: 'Battle', label: 'Sentry orb', desc: 'A floating orb that shoots the nearest enemy', params: [sec(30, 300)] },
    sanctuary: { ...WD, cat: 'Battle', label: 'Sanctuary', desc: 'A holy circle: players inside heal, enemies inside burn and are pushed out', params: [sec(20, 120)] },
    repel: { ...WD, cat: 'Battle', label: 'Repel', desc: 'Throw every enemy around you back', params: [num('r', 'metres', 15, 3, 60)] },
    // ---- secrets
    apparition: { ...WD, cat: 'Secrets', label: 'The figure', desc: 'Make the pale figure appear on the hills for everyone. Some say you should never shoot it with a bow' },
    secretboss: { ...WD, cat: 'Secrets', label: 'Wake the Onlooker', desc: 'Start the secret boss fight right in front of you', danger: true },
  };
  Object.assign(CMDS, NEW);

  // ---------------------------------------------------------------- VFX helpers
  let glowTex = null;
  function glowT() {
    if (glowTex) return glowTex;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (glowTex = new THREE.CanvasTexture(c));
  }
  const addM = o => ({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...o });
  const sprite = (color, size, opacity = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial(addM({ map: glowT(), color, opacity }))); s.scale.setScalar(size); return s; };
  const disposeObj = o => o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.dispose()); });
  // timed effects: { until, tick(dt, t), end() }
  const FX = [];
  function timed(dur, tick, end, obj) {
    const f = { until: nowS() + dur, t: 0, tick, end, obj };
    if (obj) HC.scene.add(obj);
    FX.push(f); return f;
  }
  function flash(pos, color, size, life = 0.5) { const s = sprite(color, size); s.position.copy(pos); timed(life, (dt, t) => { s.scale.setScalar(size * (0.4 + t / life)); s.material.opacity = 1 - t / life; }, null, s); }
  function ring(pos, color, r, life = 0.7) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial(addM({ color, side: THREE.DoubleSide })));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos).setY(pos.y + 0.15);
    timed(life, (dt, t) => { m.scale.setScalar(0.5 + r * t / life); m.material.opacity = 1 - t / life; }, null, m);
  }
  const boom = (p, color = 0xff7a30, size = 7) => { flash(p, color, size, 0.6); flash(p, 0xffffff, size * 0.4, 0.25); ring(p, color, size, 0.6); play('boom', p, 1.0); HC.FX.spawn('dust', p.clone().setY(p.y + 0.5)); };
  // per-player stacked effects, so two commands never undo each other (keyed state on the player object)
  const players = e => (e.targets || []).map(id => G().players.get(id)).filter(Boolean);
  // a hook that runs right after a rig's animation mixer (bone scales and spins survive the clip)
  const RU = HC.Rig.prototype.update;
  HC.Rig.prototype.update = function (dt) { RU.call(this, dt); if (this.post) this.post.forEach(f => f(this, dt)); };
  const post = (p, key, fn) => { const r = p.avatar && p.avatar.rig; if (!r) return; r.post = r.post || new Map(); if (fn) r.post.set(key, fn); else r.post.delete(key); };

  // ---------------------------------------------------------------- screen filters (pranks): stacked, per machine
  const SCREEN = { flip: 'rotate(180deg)', mirror: 'scaleX(-1)' }, FILT = { noir: 'grayscale(1) contrast(1.25) sepia(0.15)', deepfry: 'saturate(6) contrast(2.3) hue-rotate(-12deg) brightness(1.15)', timestop: 'grayscale(0.85) contrast(1.1)' };
  const screenOn = {};
  function applyScreen() {
    const el = $('game'); if (!el) return;
    el.style.transform = Object.keys(SCREEN).filter(k => screenOn[k]).map(k => SCREEN[k]).join(' ');
    el.style.filter = Object.keys(FILT).filter(k => screenOn[k]).map(k => FILT[k]).join(' ');
  }
  function screenFx(k, dur) { screenOn[k] = (screenOn[k] || 0) + 1; applyScreen(); timed(dur, null, () => { screenOn[k]--; applyScreen(); }); }

  // ---------------------------------------------------------------- dye helpers (clothes colour)
  function dye(p, hex) {
    p.avatar.rig.model.traverse(o => { if (!o.isMesh || o.userData.acc) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (m && m.userData && m.userData.dye) { m.color.setRGB(0.92, 0.92, 0.92); m.userData.dye.value.setHex(hex); m.userData.dyeAmt.value = 1; }
    }); });
  }
  const undye = p => { if (p.avatar && p.avatar.look) { p.avatar.lookKey = null; p.avatar.setLook(p.avatar.look); } };
  // a sprite (or group) that follows a player
  function follow(p, obj, dur, update, end) {
    p.avatar.root.add(obj);
    return timed(dur, (dt, t) => { if (!G().players.has(p.id)) return false; if (update) return update(dt, t); }, () => { obj.parent && obj.parent.remove(obj); disposeObj(obj); if (end) end(); });
  }

  // ================================================================ the commands, run on every machine
  const RUN = {
    bighead(e) { const mul = lim(e.a.mul, 0.3, 4, 2.6), s = lim(e.a.s, 1, 300, 30);
      players(e).forEach(p => { post(p, 'bighead', r => { if (r.b.Head) r.b.Head.scale.setScalar(mul); }); timed(s, null, () => { post(p, 'bighead'); const r = p.avatar.rig; if (r.b.Head) r.b.Head.scale.setScalar(1); }); }); },
    twirl(e) { const s = lim(e.a.s, 1, 60, 8);
      players(e).forEach(p => { let a = 0; post(p, 'twirl', (r, dt) => { a += dt * 14; r.model.rotation.y = a; }); timed(s, null, () => { post(p, 'twirl'); p.avatar.rig.model.rotation.y = 0; }); }); },
    dance(e, c) { const s = lim(e.a.s, 1, 60, 8); players(e).forEach(p => p.avatar.setPose('Dance_Loop', s, { loop: true })); if (c.mine) freezeMe(s); play('jingle_win', null, 0.5); },
    sit(e, c) { const s = lim(e.a.s, 1, 120, 10); players(e).forEach(p => p.avatar.setPose('Sitting_Idle_Loop', s, { loop: true })); if (c.mine) freezeMe(s); },
    zombify(e, c) { const s = lim(e.a.s, 1, 300, 20);
      players(e).forEach(p => p.avatar.setPose('Zombie_Idle_Loop', s, { loop: true }));
      if (c.mine) { const m = me(); m.speedMul = (m.speedMul || 1) * 0.5; msg('Braaaains...'); play('moan', m.pos, 0.9); timed(s, null, () => { m.speedMul = (m.speedMul || 0.5) / 0.5; }); } },
    rainbow(e) { const s = lim(e.a.s, 1, 600, 20);
      players(e).forEach(p => { const c = new THREE.Color(); let acc = 0; timed(s, (dt, t) => { acc += dt; if (acc < 0.1) return; acc = 0; c.setHSL((t * 0.35) % 1, 0.85, 0.55); dye(p, c.getHex()); }, () => undye(p)); }); },
    glow(e) { const s = lim(e.a.s, 1, 3600, 60), col = parseInt(e.a.c || '0xffd070', 16) || 0xffd070;
      players(e).forEach(p => { const g = sprite(col, 3.2, 0.55); g.position.y = 1.1; follow(p, g, s, (dt, t) => { g.material.opacity = 0.45 + Math.sin(t * 3) * 0.1; }); }); },
    halo(e) {
      players(e).forEach(p => {
        if (p.xHalo) { p.xHalo.until = 0; p.xHalo = null; return; }
        const h = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffe08a, toneMapped: false }));
        h.rotation.x = Math.PI / 2; h.position.y = 2.15; const g = sprite(0xffd070, 0.9, 0.6); g.position.y = 2.15;
        const grp = new THREE.Group(); grp.add(h, g);
        p.xHalo = follow(p, grp, 1e9, (dt, t) => { grp.position.y = Math.sin(t * 2) * 0.03; });
      }); },
    wisp(e) {
      players(e).forEach(p => {
        if (p.xWisp) { p.xWisp.until = 0; p.xWisp = null; return; }
        const w = sprite(0x9fe0ff, 0.7); const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
        const grp = new THREE.Group(); grp.add(w, core);
        p.xWisp = follow(p, grp, 1e9, (dt, t) => { grp.position.set(Math.cos(t * 1.3) * 0.8, 2.0 + Math.sin(t * 2.1) * 0.25, Math.sin(t * 1.3) * 0.8 - 0.3); });
      }); },
    trail(e) { const s = lim(e.a.s, 1, 600, 20);
      players(e).forEach(p => { let acc = 0; timed(s, (dt) => { if (!G().players.has(p.id)) return false; acc += dt; if (acc < 0.07) return; acc = 0; HC.FX.spawn('ember', p.pos.clone().setY(p.pos.y + 0.2)); if ((p.avatar.speed || 0) > 0.5) flash(p.pos.clone().setY(p.pos.y + 0.15), 0xff7a30, 1.2, 0.6); }); }); },
    bounce(e, c) { const s = lim(e.a.s, 1, 120, 15); if (!c.mine) return;
      const m = me(); let acc = 0; timed(s, (dt) => { acc += dt; if (acc < 0.85 || m.flying || m.downed) return; acc = 0; m.vy = 8.5; m.airOff = Math.max(m.airOff || 0, 0.1); play('squeak', m.pos, 0.5); }); },
    confetti(e) {
      players(e).forEach(p => {
        const n = 160, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = [];
        const C = new THREE.Color();
        for (let i = 0; i < n; i++) { pos.set([0, 2.4, 0], i * 3); C.setHSL(Math.random(), 0.9, 0.6); col.set([C.r, C.g, C.b], i * 3); vel.push(new V3((Math.random() - 0.5) * 6, 4 + Math.random() * 5, (Math.random() - 0.5) * 6)); }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, toneMapped: false })); pts.frustumCulled = false;
        pts.position.copy(p.pos); play('jingle_win', p.pos, 0.6);
        timed(3.5, (dt) => { const P2 = geo.attributes.position; for (let i = 0; i < n; i++) { const v = vel[i]; v.y -= 7 * dt; v.multiplyScalar(0.985); P2.setXYZ(i, P2.getX(i) + v.x * dt, Math.max(0.05, P2.getY(i) + v.y * dt), P2.getZ(i) + v.z * dt); } P2.needsUpdate = true; }, null, pts);
      }); },
    regen(e, c) { const s = lim(e.a.s, 1, 600, 20);
      players(e).forEach(p => { let acc = 0; timed(s, (dt) => { acc += dt; if (acc < 0.5) return; acc = 0; if (G().players.has(p.id)) HC.FX.spawn('spark', p.pos.clone().setY(p.pos.y + 1 + Math.random())); }); });
      if (c.mine) { const m = me(); timed(s, (dt) => { if (!m.downed) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.05 * dt); }); msg('You feel your wounds closing.'); } },
    vampire(e, c) { const s = lim(e.a.s, 1, 600, 30);
      players(e).forEach(p => { const g = sprite(0xc01020, 2.4, 0.4); g.position.y = 1.1; follow(p, g, s); });
      if (c.mine) { const m = me(); m.leech = (m.leech || 0) + 0.25; msg('You thirst.'); timed(s, null, () => { m.leech = Math.max(0, (m.leech || 0) - 0.25); }); } },
    berserk(e, c) { const s = lim(e.a.s, 1, 300, 20);
      players(e).forEach(p => { const g = sprite(0xff2010, 2.8, 0.5); g.position.y = 1.2; follow(p, g, s, (dt, t) => { g.material.opacity = 0.4 + Math.abs(Math.sin(t * 6)) * 0.3; }); });
      if (c.mine) { const m = me(); m.power = (m.power || 1) * 2; m.speedMul = (m.speedMul || 1) * 1.4; G().dmgFlash = 0.6; play('roar', m.pos, 0.9); api().areaBanner('BERSERK');
        timed(s, null, () => { m.power = (m.power || 2) / 2; m.speedMul = (m.speedMul || 1.4) / 1.4; msg('The red fades from your eyes.'); }); } },
    orbit(e) { const s = lim(e.a.s, 1, 300, 20);
      players(e).forEach(p => {
        const grp = new THREE.Group(), blades = [];
        for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false })); b.scale.set(0.5, 0.5, 2.2); const g = sprite(0x8fd0ff, 1.1, 0.7); b.add(g); grp.add(b); blades.push(b); }
        let acc = 0;
        follow(p, grp, s, (dt, t) => {
          blades.forEach((b, i) => { const a = t * 5 + i * 2.094; b.position.set(Math.cos(a) * 1.9, 1.1, Math.sin(a) * 1.9); b.rotation.y = -a; });
          if (!Net.isHost()) return; acc += dt; if (acc < 0.25) return; acc = 0;
          grp.updateMatrixWorld(true);
          blades.forEach(b => { const bp = b.getWorldPosition(new V3()); live().forEach(en => { if (en.pos.clone().setY(bp.y).distanceTo(bp) < 1.6) { hostHit(en, en.boss ? 15 : 35, 12, bp, p.id); HC.FX.spawn('spark', bp.clone()); } }); });
        });
      }); },
    flip(e, c) { if (c.mine) screenFx('flip', lim(e.a.s, 1, 120, 10)); },
    mirror(e, c) { if (c.mine) screenFx('mirror', lim(e.a.s, 1, 120, 20)); },
    noir(e, c) { if (c.mine) screenFx('noir', lim(e.a.s, 1, 600, 30)); },
    deepfry(e, c) { if (c.mine) { screenFx('deepfry', lim(e.a.s, 1, 120, 15)); play('boom', null, 0.4); } },
    scatter(e, c) { if (!c.mine) return; const m = me(), r = lim(e.a.r, 5, 200, 40);
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * 6.28, d = r * (0.4 + Math.random() * 0.6), x = m.pos.x + Math.cos(a) * d, z = m.pos.z + Math.sin(a) * d;
        if (m.pos.x > 1500 ? W.walkable(x, z) : W.heightAt(x, z) > W.waterAt(x, z) && Math.hypot(x, z) < 590) { flash(m.pos.clone().setY(m.pos.y + 1), 0xb070ff, 3, 0.4); m.pos.set(x, ground(x, z, m.pos.y), z); flash(m.pos.clone().setY(m.pos.y + 1), 0xb070ff, 3, 0.4); play('whisper', null, 0.7); return; }
      } },
    // ---- sky
    snow(e) { weather(lim(e.a.s, 1, 1200, 60), 'snow'); },
    rain(e) { weather(lim(e.a.s, 1, 1200, 60), 'rain'); },
    aurora(e) { const s = lim(e.a.s, 1, 1200, 45); msg('Lights dance across the sky.');
      sky(s, t => ({ h: new THREE.Color().setHSL(0.38 + Math.sin(t * 0.4) * 0.08, 0.8, 0.28).getHex(), z: new THREE.Color().setHSL(0.78 + Math.sin(t * 0.3) * 0.05, 0.7, 0.18).getHex(), light: 0x4fbf8f })); },
    eclipse(e) { const s = lim(e.a.s, 1, 600, 30); play('bell', null, 0.9); api().areaBanner('THE SUN GOES OUT');
      const f0 = G().fogMul || 1; G().fogMul = f0 * 1.9;
      sky(s, () => ({ h: 0x4a0606, z: 0x0a0000, light: 0x7a1a14 }), () => { G().fogMul = f0; }); },
    disco(e) { const s = lim(e.a.s, 1, 120, 15); play('jingle_win', null, 0.8); api().areaBanner('DISCO');
      const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:3;pointer-events:none;mix-blend-mode:screen;opacity:.28;transition:background .15s'; document.body.appendChild(ov);
      let acc = 0; const c = new THREE.Color();
      sky(s, t => { c.setHSL((t * 1.7) % 1, 1, 0.45); return { h: c.getHex(), z: new THREE.Color().setHSL((t * 1.7 + 0.5) % 1, 1, 0.3).getHex(), light: c.getHex() }; }, () => ov.remove());
      timed(s, (dt, t) => { acc += dt; if (acc < 0.25) return; acc = 0; ov.style.background = `hsl(${Math.floor(Math.random() * 360)},100%,50%)`; if (Math.random() < 0.3) play('ping', null, 0.3); }); },
    // ---- battle
    timestop(e) { const s = lim(e.a.s, 1, 30, 6), r = lim(e.a.r, 5, 200, 40), c = vec(e.pos);
      api().areaBanner('TIME STOPS'); play('bell', null, 1); play('gate', null, 0.6); screenFx('timestop', s); ring(c, 0xe8e8ff, r, 1.0);
      timed(s, () => { G().enemies.forEach(en => { if (en.alive && en.pos.distanceTo(c) < r) { en.rig.frozen = true; if (Net.isHost()) en.voidT = G().t + 0.5; } }); },
        () => { G().enemies.forEach(en => { en.rig.frozen = false; }); msg('Time moves again.'); }); },
    blackhole(e) { const s = lim(e.a.s, 1, 20, 6), c = front(e, 10).setY(0); c.y = ground(c.x, c.z, e.pos[1]) + 2.5;
      const grp = new THREE.Group(); grp.position.copy(c);
      const core = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
      const disk = new THREE.Mesh(new THREE.RingGeometry(1.3, 3.4, 48), new THREE.MeshBasicMaterial(addM({ color: 0xb050ff, side: THREE.DoubleSide, opacity: 0.8 }))); disk.rotation.x = -Math.PI / 2.4;
      const halo = sprite(0x7a30ff, 9, 0.6); grp.add(halo, disk, core);
      play('gate', c, 1.2); play('whisper', c, 1.2); let acc = 0;
      timed(s, (dt, t) => {
        disk.rotation.z += dt * 3; const k = Math.min(1, t / 0.6); grp.scale.setScalar(k);
        if (!Net.isHost()) return;
        live().forEach(en => { const d = en.pos.distanceTo(c); if (d < 26 && d > 1) { const v = c.clone().sub(en.pos).setY(0).normalize(), st = Math.min(d - 1, (6 + 14 / Math.max(1, d)) * dt); push(en, v.x * st, v.z * st); } });
        acc += dt; if (acc > 0.4) { acc = 0; live().forEach(en => { if (en.pos.distanceTo(c) < 4.5) hostHit(en, en.boss ? 25 : 60, 30, c, e.byPid); }); }
      }, () => { HC.scene.remove(grp); disposeObj(grp); boom(c, 0xb050ff, 12); if (Net.isHost()) live().forEach(en => { const d = en.pos.distanceTo(c); if (d < 9) hostHit(en, Math.round((en.boss ? 200 : 400) * (1 - d / 10)), 120, c, e.byPid); });
        const m = me(); if (m && m.pos.distanceTo(c) < 30) G().shakeA = Math.max(G().shakeA || 0, 0.8); }, grp); },
    airstrike(e) { play('horn', null, 0.8); msg('Incoming!');
      for (let i = 0; i < 8; i++) setTimeout(() => {
        const p = front(e, 6 + i * 4.5); p.y = ground(p.x, p.z, e.pos[1]); boom(p, 0xff7a30, 8);
        const m = me(); if (m && m.pos.distanceTo(p) < 30) G().shakeA = Math.max(G().shakeA || 0, 0.5);
        if (Net.isHost()) live().forEach(en => { const d = en.pos.distanceTo(p); if (d < 5) hostHit(en, Math.round((en.boss ? 90 : 220) * (1 - d / 6)), 80, p, e.byPid); });
      }, 600 + i * 180); },
    minefield(e) { const n = lim(e.a.n, 1, 30, 10), c = vec(e.pos);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28, r = 3 + Math.random() * 11, p = new V3(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r); p.y = ground(p.x, p.z, c.y) + 0.05;
        const mine = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 14), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6, metalness: 0.4 }));
        const led = sprite(0xff2020, 0.35); led.position.y = 0.08; mine.add(led); mine.position.copy(p);
        let gone = false;
        timed(180, (dt, t) => { led.material.opacity = Math.sin(t * 6) > 0 ? 1 : 0.15; if (gone) return false;
          if (Net.isHost() && live().some(en => !en.boss && en.pos.distanceTo(p) < 1.6)) { gone = true; send({ op: 'mc_mine', p: [p.x, p.y, p.z], by: e.byPid }); return false; } }, null, mine);
      }
      msg(`${n} mines lie hidden around you.`); },
    turret(e) { const s = lim(e.a.s, 1, 300, 30), c = vec(e.pos).add(new V3(0, 2.6, 0));
      const grp = new THREE.Group(); grp.position.copy(c);
      grp.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false })), sprite(0x6fb0ff, 2.6, 0.7));
      let acc = 0; play('gate', c, 0.6);
      timed(s, (dt, t) => { grp.position.y = c.y + Math.sin(t * 2) * 0.15; grp.rotation.y += dt * 2;
        if (!Net.isHost()) return; acc += dt; if (acc < 0.4) return; acc = 0;
        let best = null, bd = 28; live().forEach(en => { const d = en.pos.distanceTo(c); if (d < bd) { bd = d; best = en; } });
        if (best) { const to = best.pos.clone().setY(best.pos.y + 1.2); hostHit(best, best.boss ? 12 : 30, 10, c, e.byPid); send({ op: 'mc_zap', from: [c.x, grp.position.y, c.z], to: [to.x, to.y, to.z] }); }
      }, () => { flash(c, 0x6fb0ff, 3, 0.4); }, grp); },
    sanctuary(e) { const s = lim(e.a.s, 1, 120, 20), c = vec(e.pos), R = 6;
      const disc = new THREE.Mesh(new THREE.RingGeometry(R - 0.25, R, 64), new THREE.MeshBasicMaterial(addM({ color: 0xffe08a, side: THREE.DoubleSide, opacity: 0.9 })));
      const fill = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshBasicMaterial(addM({ color: 0xffe08a, opacity: 0.12, side: THREE.DoubleSide })));
      const grp = new THREE.Group(); grp.add(disc, fill); grp.children.forEach(o => { o.rotation.x = -Math.PI / 2; }); grp.position.copy(c).setY(c.y + 0.08);
      play('bell', c, 0.8); let acc = 0;
      timed(s, (dt, t) => { fill.material.opacity = 0.1 + Math.sin(t * 2) * 0.04;
        const m = me(); if (m && !m.downed && m.pos.distanceTo(c) < R) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.08 * dt);
        acc += dt; if (acc < 0.5) return; acc = 0;
        if (Net.isHost()) live().forEach(en => { const d = en.pos.distanceTo(c); if (d < R + 0.5) { hostHit(en, en.boss ? 10 : 20, 5, c, e.byPid); const v = en.pos.clone().sub(c).setY(0).normalize(); push(en, v.x * 1.5, v.z * 1.5); HC.FX.spawn('ember', en.pos.clone().setY(en.pos.y + 1)); } });
      }, null, grp); },
    repel(e) { const r = lim(e.a.r, 3, 60, 15), c = vec(e.pos);
      ring(c, 0xe8f0ff, r, 0.8); flash(c.clone().setY(c.y + 1.2), 0xe8f0ff, 6, 0.4); play('boom', c, 0.8);
      if (Net.isHost()) live().forEach(en => { const d = en.pos.distanceTo(c); if (d < r) { const v = en.pos.clone().sub(c).setY(0); if (v.lengthSq() < 0.01) v.set(1, 0, 0); v.normalize(); push(en, v.x * (r + 6 - d), v.z * (r + 6 - d)); hostHit(en, 1, 999, c, e.byPid); } }); },
    // ---- secrets
    apparition() { if (G().spawnApparition && G().spawnApparition(60)) play('whisper', null, 0.6); },
    secretboss(e, c) {
      G().flags.dead_onlooker = false;                                                // it can always come back for an admin
      if (!c.host) return;
      if (G().onlookerAwake || G().activeBoss) { msg('Another fight is already going.'); return; }
      const p = front(e, 18); p.y = ground(p.x, p.z, e.pos[1]);
      G().event({ t: 'onlookerWake', pos: [p.x, p.y, p.z], by: e.by }); },
  };
  function front(e, d) { const y = e.yaw || 0; return new V3(e.pos[0] + Math.sin(y) * d, e.pos[1], e.pos[2] + Math.cos(y) * d); }
  function freezeMe(s) { const m = me(); m.frozen = true; timed(s, null, () => { m.frozen = false; }); }
  // the sky: one tint at a time, faded in and out
  let skyFx = null;
  function sky(dur, colorsAt, end) {
    if (skyFx) { skyFx.until = 0; }
    const f = skyFx = timed(dur, (dt, t) => { const k = Math.min(1, t / 2, (f.until - nowS()) / 2); const c = colorsAt(t); G().skyTint = Object.assign(c, { a: Math.max(0, k) }); },
      () => { if (skyFx === f) { G().skyTint = null; skyFx = null; } if (end) end(); });
  }
  // snow / rain: a box of particles that rides along with your camera
  let wxFx = null;
  function weather(dur, kind) {
    if (wxFx) wxFx.until = 0;
    const snow = kind === 'snow', n = snow ? 2200 : 3000, R = 30, H = 22;
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3 * (snow ? 1 : 2));
    const seed = []; for (let i = 0; i < n; i++) seed.push([(Math.random() - 0.5) * R * 2, Math.random() * H, (Math.random() - 0.5) * R * 2, Math.random() * 6.28]);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const obj = snow ? new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf4f6ff, size: 0.12, map: glowT(), transparent: true, depthWrite: false }))
      : new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9ab0d0, transparent: true, opacity: 0.45 }));
    obj.frustumCulled = false;
    msg(snow ? 'Snow begins to fall.' : 'The heavens open.');
    const f = wxFx = timed(dur, (dt, t) => {
      const m = me(); if (!m) return; obj.position.set(m.pos.x, m.pos.y - 4, m.pos.z);
      const P2 = geo.attributes.position, fall = snow ? 1.4 : 22, fade = Math.min(1, t / 2, (f.until - nowS()) / 2);
      obj.material.opacity = (snow ? 1 : 0.45) * Math.max(0, fade);
      for (let i = 0; i < n; i++) {
        const S = seed[i]; S[1] -= fall * dt; if (S[1] < 0) { S[1] += H; S[0] = (Math.random() - 0.5) * R * 2; S[2] = (Math.random() - 0.5) * R * 2; }
        const sx = snow ? S[0] + Math.sin(t + S[3]) * 0.6 : S[0];
        if (snow) P2.setXYZ(i, sx, S[1], S[2]); else { P2.setXYZ(i * 2, sx, S[1], S[2]); P2.setXYZ(i * 2 + 1, sx + 0.05, S[1] + 0.7, S[2]); }
      }
      P2.needsUpdate = true;
    }, () => { if (wxFx === f) wxFx = null; }, obj);
  }

  // ================================================================ silly commands
  const SILLY = {
    fart: { ...P, cat: 'Silly', label: 'Fart', desc: 'A green cloud and a noise. Anyone standing close gets blown back', self: true },
    achoo: { ...P, cat: 'Silly', label: 'Sneeze', desc: 'A sneeze so big it knocks them backwards', self: true },
    bonk: { ...P, cat: 'Silly', label: 'Bonk', desc: 'BONK. Squashed flat and dazed for a moment' },
    yeet: { ...P, cat: 'Silly', label: 'Yeet', desc: 'Throw them across the map', self: true, params: [num('f', 'power', 25, 5, 80)] },
    slip: { ...P, cat: 'Silly', label: 'Banana peel', desc: 'They slip and land flat on their back' },
    scream: { ...P, cat: 'Silly', label: 'Scream', desc: 'They let out a horrible scream. Everyone near jumps', self: true },
    jelly: { ...P, cat: 'Silly', label: 'Jelly', desc: 'They wobble like jelly', self: true, params: [sec(10, 120)] },
    moonwalk: { ...P, cat: 'Silly', label: 'Moonwalk', desc: 'Their legs walk backwards whatever they do', self: true, params: [sec(15, 120)] },
    helicopter: { ...P, cat: 'Silly', label: 'Helicopter', desc: 'They spin and lift off', self: true, params: [sec(6, 30)] },
    clown: { ...P, cat: 'Silly', label: 'Clown', desc: 'Big head, rainbow clothes, a honk with every few steps', self: true, params: [sec(30, 600)] },
    fakecrash: { ...P, cat: 'Silly', label: 'Fake crash', desc: 'Prank: their game "stops responding" for a few seconds' },
    lava: { ...WD, cat: 'Silly', label: 'Floor is lava', desc: 'Everyone has to keep moving (or be in the air): standing still burns', params: [sec(30, 300)] },
    hotpotato: { ...WD, cat: 'Silly', label: 'Hot potato', desc: 'Someone is holding a burning potato. Touch another player to pass it before it blows', params: [sec(30, 120)] },
  };
  Object.assign(CMDS, SILLY);
  // words over a player's head (DOM, projected each frame)
  const words = document.createElement('div'); words.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden'; document.body.appendChild(words);
  function sayOver(p, text, color = '#ffe08a', size = 34, dur = 1.4) {
    const d = document.createElement('div'); d.textContent = text;
    d.style.cssText = `position:absolute;transform:translate(-50%,-50%);font:900 ${size}px 'Cinzel',serif;color:${color};text-shadow:0 3px 4px #000,0 0 10px rgba(0,0,0,.7);white-space:nowrap`;
    words.appendChild(d); const v = new V3();
    timed(dur, (dt, t) => { const cam = api() && api().camera(); if (!cam || !G().players.has(p.id)) return false; v.copy(p.pos); v.y += 2.4 + t * 0.6; v.project(cam);
      if (v.z > 1) { d.style.display = 'none'; return; } d.style.display = ''; d.style.left = (v.x + 1) / 2 * innerWidth + 'px'; d.style.top = (1 - v.y) / 2 * innerHeight + 'px';
      d.style.opacity = Math.min(1, (dur - t) * 3); d.style.transform = `translate(-50%,-50%) scale(${1 + Math.max(0, 0.3 - t) * 2})`; }, () => d.remove());
  }
  // a fart, synthesised (no sound file for that, mercifully): rumbling filtered noise with a wobbling pitch
  let actx = null;
  function fartSound(at, big) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const m = me(), dist = m && at ? m.pos.distanceTo(at) : 0, vol = Math.max(0, 1 - dist / 35) * (big ? 0.9 : 0.6); if (vol <= 0) return;
      const t0 = actx.currentTime, dur = 0.5 + Math.random() * 0.6, len = Math.floor(actx.sampleRate * dur);
      const buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0); let b = 0;
      for (let i = 0; i < len; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
      const src = actx.createBufferSource(); src.buffer = buf;
      const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 9; f.frequency.setValueAtTime(140 + Math.random() * 80, t0);
      for (let k = 1; k < 9; k++) f.frequency.linearRampToValueAtTime(90 + Math.random() * 160, t0 + dur * k / 9);
      const g = actx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.03); g.gain.setValueAtTime(vol, t0 + dur * 0.7); g.gain.linearRampToValueAtTime(0, t0 + dur);
      src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0); src.stop(t0 + dur);
    } catch (e) { }
  }
  // knock the local player away from a point (if they are near it and not the source)
  function blowBack(from, r, force, exceptId) { const m = me(); if (!m || m.id === exceptId) return false; const v = m.pos.clone().sub(from).setY(0), d = v.length(); if (d > r) return false;
    if (d < 0.01) v.set(1, 0, 0); v.normalize(); m.vy = force * 0.4; m.airOff = Math.max(m.airOff || 0, 0.1); timed(0.5, dt => { W.move(m.pos, v.x * force * dt, v.z * force * dt, 0.4); }); return true; }
  const behind = p => new V3(-Math.sin(p.yaw || 0), 0, -Math.cos(p.yaw || 0));
  let potato = null;
  Object.assign(RUN, {
    fart(e) { players(e).forEach(p => {
      const at = p.pos.clone().add(behind(p).multiplyScalar(0.5)).setY(p.pos.y + 0.9);
      for (let i = 0; i < 7; i++) setTimeout(() => { const c = sprite(0x7fbf3a, 1.6 + Math.random(), 0.5); c.position.copy(at).add(new V3((Math.random() - 0.5) * 0.8, Math.random() * 0.4, (Math.random() - 0.5) * 0.8)); timed(2.2, (dt, t) => { c.position.y += dt * 0.3; c.scale.setScalar((1.6 + t) * 1.2); c.material.opacity = 0.5 * (1 - t / 2.2); }, null, c); }, i * 60);
      fartSound(at, true); sayOver(p, 'PFFRRT', '#9fd060', 26, 1.2);
      if (blowBack(at, 5, 10, p.id)) msg(`${p.name} just... wow. Something smells.`);
    }); },
    achoo(e) { players(e).forEach(p => {
      sayOver(p, 'ACHOO!', '#e8f0ff', 32, 1.2); play('screech', p.pos, 0.35);
      const f = p.pos.clone().add(new V3(Math.sin(p.yaw || 0), 1.6, Math.cos(p.yaw || 0))); for (let i = 0; i < 6; i++) flash(f.clone().add(new V3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.5)), 0xe8f0ff, 0.6, 0.5);
      if (p.local) { const m = me(), b = behind(p); m.vy = 4; m.airOff = Math.max(m.airOff || 0, 0.1); timed(0.4, dt => { W.move(m.pos, b.x * 9 * dt, b.z * 9 * dt, 0.4); }); }
    }); },
    bonk(e, c) { players(e).forEach(p => {
      sayOver(p, 'BONK!', '#ffd040', 44, 1.3); play('parry', p.pos, 1); play('boom', p.pos, 0.4);
      const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.35), new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.7 })); hammer.position.y = 3.2;
      follow(p, hammer, 0.35, (dt, t) => { hammer.position.y = 3.2 - t / 0.35 * 1.2; });
      let s0 = null; post(p, 'bonk', r => { s0 = s0 || r.model.scale.clone(); r.model.scale.set(s0.x * 1.35, s0.y * 0.55, s0.z * 1.35); });
      timed(0.9, null, () => { post(p, 'bonk'); if (s0) p.avatar.rig.model.scale.copy(s0); });
      const stars = new THREE.Group(); for (let i = 0; i < 4; i++) stars.add(sprite(0xffe060, 0.4)); follow(p, stars, 1.6, (dt, t) => { stars.children.forEach((s, i) => { const a = t * 6 + i * 1.57; s.position.set(Math.cos(a) * 0.4, 2.0, Math.sin(a) * 0.4); }); });
    }); if (c.mine) freezeMe(1.2); },
    yeet(e, c) { const f = lim(e.a.f, 5, 80, 25);
      players(e).forEach(p => sayOver(p, 'YEET', '#ff8a40', 40, 1.2));
      if (!c.mine) return; const m = me(), a = Math.random() * 6.28, v = new V3(Math.cos(a), 0, Math.sin(a));
      m.vy = f * 0.7; m.airOff = Math.max(m.airOff || 0, 0.1); play('boom', m.pos, 0.6);
      timed(f / 18, dt => { W.move(m.pos, v.x * f * dt, v.z * f * dt, 0.4); HC.FX.spawn('dust', m.pos.clone()); }); },
    slip(e, c) { players(e).forEach(p => { sayOver(p, '*slip*', '#f0e070', 26, 1.4); play('squeak', p.pos, 1); p.avatar.setPose('Death01', 1.5, { ts: 2.2 }); setTimeout(() => p.avatar.setPose('LayToIdle', 1.1, { ts: 1.4 }), 1500); });
      if (c.mine) freezeMe(2.6); },
    scream(e) { players(e).forEach(p => { sayOver(p, 'AAAAAAAAAA', '#ff5050', 30, 1.6); play('screech', p.pos, 1.4); play('hurt', p.pos, 1); const m = me(); if (m && m.pos.distanceTo(p.pos) < 25) G().shakeA = Math.max(G().shakeA || 0, 0.6); }); },
    jelly(e) { const s = lim(e.a.s, 1, 120, 10);
      players(e).forEach(p => { let s0 = null, t = 0; post(p, 'jelly', (r, dt) => { s0 = s0 || r.model.scale.clone(); t += dt; const w = Math.sin(t * 14) * 0.18; r.model.scale.set(s0.x * (1 - w * 0.6), s0.y * (1 + w), s0.z * (1 - w * 0.6)); });
        timed(s, null, () => { post(p, 'jelly'); if (s0) p.avatar.rig.model.scale.copy(s0); }); }); },
    moonwalk(e) { const s = lim(e.a.s, 1, 120, 15); players(e).forEach(p => p.avatar.setPose('Walk_Loop', s, { loop: true, ts: -1 })); play('jingle_win', null, 0.4); },
    helicopter(e, c) { const s = lim(e.a.s, 1, 30, 6);
      players(e).forEach(p => { let a = 0; post(p, 'heli', (r, dt) => { a += dt * 22; r.model.rotation.y = a; }); timed(s, null, () => { post(p, 'heli'); p.avatar.rig.model.rotation.y = 0; }); sayOver(p, 'WOP WOP WOP', '#c0e0ff', 24, 2); });
      if (c.mine) { const m = me(), was = !!m.flying; m.flying = true; timed(s, dt => { m.pos.y += dt * 2.2; }, () => { m.flying = was; if (!was) { m.airOff = Math.max(0, m.pos.y - ground(m.pos.x, m.pos.z, m.pos.y)); m.vy = 0; } }); } },
    clown(e) { const s = lim(e.a.s, 1, 600, 30); RUN.rainbow({ ...e, a: { s } }); RUN.bighead({ ...e, a: { mul: 1.7, s } });
      players(e).forEach(p => { play('horn', p.pos, 1); sayOver(p, 'HONK', '#ff70c0', 34, 1.2); let dist = 0, last = p.pos.clone();
        timed(s, () => { if (!G().players.has(p.id)) return false; dist += p.pos.distanceTo(last); last.copy(p.pos); if (dist > 4) { dist = 0; play(Math.random() < 0.3 ? 'horn' : 'squeak', p.pos, 0.6); } }); }); },
    fakecrash(e, c) { if (!c.mine) return;
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(255,255,255,.35);backdrop-filter:grayscale(1) blur(1px);display:flex;align-items:center;justify-content:center;font-family:Segoe UI,Arial,sans-serif;cursor:wait';
      ov.innerHTML = '<div style="background:#fff;color:#000;width:420px;box-shadow:0 8px 30px rgba(0,0,0,.5);border:1px solid #888"><div style="background:#fff;padding:10px 14px;font-size:13px;border-bottom:1px solid #ddd">The Hollow Crown</div><div style="padding:18px 14px;font-size:15px">The Hollow Crown is not responding<br><span style="font-size:13px;color:#444">If you close the program, you might lose information.</span></div><div style="padding:10px 14px;text-align:right"><button style="margin-left:6px">Close the program</button><button style="margin-left:6px">Wait for the program to respond</button></div></div>';
      document.body.appendChild(ov); document.exitPointerLock && document.exitPointerLock();
      const done = () => { if (!ov.parentNode) return; ov.remove(); api().areaBanner('JUST KIDDING'); play('laugh', null, 1); };
      ov.querySelectorAll('button').forEach(b => b.onclick = done); setTimeout(done, 4500); },
    lava(e) { const s = lim(e.a.s, 1, 300, 30); api().areaBanner('THE FLOOR IS LAVA'); play('horn', null, 0.8);
      const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:35%;z-index:3;pointer-events:none;background:linear-gradient(transparent,rgba(255,80,0,.35))'; document.body.appendChild(ov);
      let still = 0, warned = false;
      timed(s, (dt, t) => { const m = me(); if (!m || m.downed) return; ov.style.opacity = 0.7 + Math.sin(t * 4) * 0.3;
        const moving = (m.avatar.speed || 0) > 0.6 || (m.airOff || 0) > 0.05 || m.flying;
        still = moving ? 0 : still + dt;
        if (still > 1.2) { if (!warned) { warned = true; msg('MOVE! The floor is lava!'); } m.hp -= m.maxHp * 0.06 * dt; if (Math.random() < dt * 6) HC.FX.spawn('ember', m.pos.clone().setY(m.pos.y + 0.3)); if (m.hp <= 0) { m.hp = 0; api().goDown(); } } else warned = false;
      }, () => { ov.remove(); msg('The floor is just floor again.'); }); },
    hotpotato(e, c) { if (!c.host) return; const ids = [...G().players.keys()]; if (!ids.length) return;
      send({ op: 'mc_potato', holder: ids[Math.floor(Math.random() * ids.length)], left: lim(e.a.s, 1, 120, 30), start: 1 }); },
  });
  // the potato: everyone draws it; the holder's machine passes it on touch; the host's clock blows it up
  const EV = {
    mc_potato(e) {
      const p = G().players.get(e.holder); if (!p) return;
      if (!potato) {
        const grp = new THREE.Group(); const spud = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.9 })); spud.scale.set(1.4, 1, 1);
        grp.add(spud, sprite(0xff6020, 1.6, 0.8)); HC.scene.add(grp);
        potato = { grp, holder: e.holder, end: nowS() + (e.left || 30), passT: 0 };
        api().areaBanner('HOT POTATO'); play('horn', null, 0.7);
      } else { potato.holder = e.holder; potato.passT = nowS() + 1; }
      if (e.left) potato.end = nowS() + e.left;
      sayOver(p, 'HOT!', '#ff8030', 28, 1);
      if (e.holder === Net.pid) msg('YOU have the hot potato! Touch someone to pass it!');
    },
    mc_potboom(e) {
      if (!potato) return; const p = G().players.get(e.holder);
      HC.scene.remove(potato.grp); disposeObj(potato.grp); potato = null;
      if (p) { boom(p.pos.clone().setY(p.pos.y + 1), 0xff8030, 6); RUN.confetti({ targets: [p.id] }); msg(`The potato blew up on ${p.name}!`); if (p.local) { const m = me(); m.vy = 16; m.airOff = Math.max(m.airOff || 0, 0.1); } }
    },
  };
  timed(1e9, () => {
    if (!potato) return; const p = G().players.get(potato.holder);
    if (!p) { if (Net.isHost()) { const ids = [...G().players.keys()]; if (ids.length) send({ op: 'mc_potato', holder: ids[0] }); } return; }
    potato.grp.position.copy(p.pos).setY(p.pos.y + 2.6 + Math.sin(nowS() * 8) * 0.08);
    if (potato.holder === Net.pid && nowS() > potato.passT) {
      const o = [...G().players.values()].find(q => !q.local && q.pos.distanceTo(p.pos) < 1.8);
      if (o) { potato.passT = nowS() + 1; send({ op: 'mc_potato', holder: o.id }); }
    }
    if (Net.isHost() && nowS() > potato.end && !potato.boomSent) { potato.boomSent = true; send({ op: 'mc_potboom', holder: potato.holder }); }
  });

  // ---------------------------------------------------------------- hook into the command and event plumbing
  const prevAdm = X.adm;
  X.adm = function (e, c) { const f = RUN[e.op]; if (f) { try { f(e, c || {}); } catch (err) { console.error('command', e.op, err); } } else prevAdm(e, c); };
  const prevEv = X.onEvent;
  X.onEvent = function (e) {
    if (EV[e.op]) { if (G() && G().started) try { EV[e.op](e); } catch (err) { console.error('event', e.op, err); } return; }
    if (e.op === 'mc_mine') { const p = vec(e.p); boom(p, 0xff5020, 7); if (Net.isHost()) live().forEach(en => { const d = en.pos.distanceTo(p); if (d < 4.5) hostHit(en, Math.round((en.boss ? 80 : 250) * (1 - d / 5.5)), 90, p, e.by); }); const m = me(); if (m && m.pos.distanceTo(p) < 20) G().shakeA = Math.max(G().shakeA || 0, 0.5); return; }
    if (e.op === 'mc_zap') { const a = vec(e.from), b = vec(e.to); const g = new THREE.BufferGeometry().setFromPoints([a, b]); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x9fd8ff, transparent: true, toneMapped: false })); timed(0.15, (dt, t) => { l.material.opacity = 1 - t / 0.15; }, null, l); flash(b, 0x9fd8ff, 1.5, 0.2); play('spell', b, 0.4); return; }
    prevEv(e);
  };
  // shared with js/secrets.js
  X.kit = { RUN, EV, FILT, timed, sprite, flash, ring, boom, sayOver, players, follow, post, screenFx, sky, front, disposeObj, hostHit, push, live, freezeMe, dye, undye, addM, send, lim, num, sel, sec, P, WD, ground };
  // the frame loop for timed effects
  let last = performance.now();
  (function loop() {
    requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!G() || !G().started) return;
    const n = nowS();
    for (let i = FX.length - 1; i >= 0; i--) {
      const f = FX[i]; f.t += dt;
      let keep = n < f.until;
      if (keep && f.tick) { try { if (f.tick(dt, f.t) === false) keep = false; } catch (err) { console.error('fx', err); keep = false; } }
      if (!keep) { FX.splice(i, 1); if (f.obj) { HC.scene.remove(f.obj); disposeObj(f.obj); } if (f.end) try { f.end(); } catch (err) { console.error('fx end', err); } }
    }
  })();
})();
