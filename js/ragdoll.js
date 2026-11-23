// THE HOLLOW CROWN - ragdolls. No physics engine: a small Verlet solver. Each body is ~17 points (pelvis, neck, head,
// shoulders, elbows, hands, hips, knees, feet) held together by fixed-length links; the torso's links make it a rigid
// box. Gravity, the ground, friction, and players walking or rolling into them move the points; every frame the
// skeleton's bones are turned to follow (pelvis from the torso box, each limb bone along its segment).
//   * enemies: when one dies it goes limp instead of playing a death clip, flung by the blow that killed it
//     (direction from the attacker, strength from the damage - a Reversal Red or a rocket sends them flying)
//   * kill cam: a heavy killing blow (or a boss) slows time for a moment (F1 to switch it off)
//   * /ragdoll: a player flops for a few seconds and gets back up        * /bodyrain: limp dummies fall from the sky
(function () {
  const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
  const G = () => HC.Game, api = () => HC.Game && HC.Game.api, me = () => (api() ? api().me() : null), W = HC.World;
  const R_ = HC.Ragdoll = {};
  const GRAV = 15, ITER = 6, MAX_ACTIVE = 14;
  const active = [];

  // the points: [name, bone, (tip)]  - 'head' is a point above the Head bone so the neck has something to point at
  const PTS = [['pelvis', 'pelvis'], ['neck', 'neck_01'], ['head', 'Head', true],
    ['shL', 'upperarm_l'], ['elL', 'lowerarm_l'], ['haL', 'hand_l'], ['shR', 'upperarm_r'], ['elR', 'lowerarm_r'], ['haR', 'hand_r'],
    ['hipL', 'thigh_l'], ['knL', 'calf_l'], ['ftL', 'foot_l'], ['hipR', 'thigh_r'], ['knR', 'calf_r'], ['ftR', 'foot_r']];
  const TORSO = ['pelvis', 'neck', 'shL', 'shR', 'hipL', 'hipR'];
  const LINKS = [['neck', 'head'], ['head', 'shL'], ['head', 'shR'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'],
    ['hipL', 'knL'], ['knL', 'ftL'], ['hipR', 'knR'], ['knR', 'ftR'], ['pelvis', 'knL', 0.3], ['pelvis', 'knR', 0.3], ['neck', 'elL', 0.25], ['neck', 'elR', 0.25]];
  // bone -> segment it follows (from point, to point)
  const LIMBS = [['neck_01', 'neck', 'head'], ['upperarm_l', 'shL', 'elL'], ['lowerarm_l', 'elL', 'haL'], ['upperarm_r', 'shR', 'elR'], ['lowerarm_r', 'elR', 'haR'],
    ['thigh_l', 'hipL', 'knL'], ['calf_l', 'knL', 'ftL'], ['thigh_r', 'hipR', 'knR'], ['calf_r', 'knR', 'ftR']];

  const wpos = b => b.getWorldPosition(new V3());
  function torsoBasis(P) {
    const up = P.neck.p.clone().sub(P.pelvis.p).normalize();
    const side = P.shL.p.clone().sub(P.shR.p).add(P.hipL.p.clone().sub(P.hipR.p)); side.addScaledVector(up, -side.dot(up)).normalize();
    const fwd = new V3().crossVectors(side, up).normalize();
    return new M4().makeBasis(side, up, fwd);
  }

  // rig: an HC.Rig. o: { vel: V3 (whole-body), spin: V3 (extra push on the upper body), floor(x, z, y) }
  R_.start = function (rig, o = {}) {
    const b = rig.b; if (!b || PTS.some(([, bn]) => !b[bn]) || LIMBS.some(([bn]) => !b[bn])) return null;
    rig.model.updateMatrixWorld(true);
    const P = {};
    PTS.forEach(([n, bn, tip]) => {
      const p = wpos(b[bn]);
      if (tip) { const nk = wpos(b.neck_01); p.add(p.clone().sub(nk).normalize().multiplyScalar(0.2 * (rig.model.getWorldScale(new V3()).y || 1))); }
      P[n] = { p, prev: p.clone(), r: n === 'head' ? 0.13 : n === 'pelvis' ? 0.14 : 0.07 };
    });
    const vel = o.vel || new V3(), spin = o.spin || new V3(), dt0 = 1 / 60;
    Object.entries(P).forEach(([n, q]) => {
      const upper = /head|neck|sh|el|ha/.test(n) ? 1 : 0.55;
      const v = vel.clone().add(spin.clone().multiplyScalar(upper)).add(new V3((Math.random() - 0.5) * 0.6, (Math.random() - 0.3) * 0.5, (Math.random() - 0.5) * 0.6));
      q.prev.addScaledVector(v, -dt0);
    });
    const C = [];
    for (let i = 0; i < TORSO.length; i++) for (let j = i + 1; j < TORSO.length; j++) C.push([TORSO[i], TORSO[j], 1]);
    LINKS.forEach(([a, c, k]) => C.push([a, c, k || 1]));
    C.forEach(c => { c[3] = P[c[0]].p.distanceTo(P[c[1]].p); });
    // bind: each driven bone's starting world rotation and the direction of its segment
    const save = [], limbs = LIMBS.map(([bn, f, t]) => { const bone = b[bn]; save.push([bone, bone.position.clone(), bone.quaternion.clone()]);
      return { bone, f, t, q0: bone.getWorldQuaternion(new Q()), d0: P[t].p.clone().sub(P[f].p).normalize() }; });
    save.push([b.pelvis, b.pelvis.position.clone(), b.pelvis.quaternion.clone()]);
    const B0 = torsoBasis(P), pelvisQ0 = b.pelvis.getWorldQuaternion(new Q());
    const R = { rig, P, C, limbs, save, B0inv: B0.clone().invert(), pelvisQ0, t: 0, still: 0, floor: o.floor || ((x, z, y) => (x > 1500 ? y : W.heightAt(x, z))), y0: P.pelvis.p.y - 1, sink: 0 };
    active.push(R);
    while (active.filter(a => !a.asleep).length > MAX_ACTIVE) { const old = active.find(a => !a.asleep); if (old) old.asleep = true; else break; }
    return R;
  };
  R_.stop = function (R) {
    if (!R) return; R.save.forEach(([bone, p, q]) => { bone.position.copy(p); bone.quaternion.copy(q); });
    const i = active.indexOf(R); if (i >= 0) active.splice(i, 1);
  };
  R_.pelvis = R => R && R.P.pelvis.p;

  // players nudge the bodies they walk or roll into (and wake sleeping ones)
  const lastPos = new Map();
  function kicks(R, dt) {
    const pl = G() ? [...G().players.values()] : [];
    for (const p of pl) {
      const prev = lastPos.get(p.id); if (!prev) continue;
      const v = p.pos.clone().sub(prev).divideScalar(Math.max(1e-3, dt)); v.y = 0;
      const sp = v.length(); if (sp < 0.8) continue;
      if (p.pos.distanceTo(R.P.pelvis.p) > 3) continue;
      const boost = p.act === 'roll' ? 2.2 : 1.2;
      for (const q of Object.values(R.P)) {
        const d = Math.hypot(q.p.x - p.pos.x, q.p.z - p.pos.z);
        if (d < 0.75 && q.p.y - p.pos.y < 1.9) { q.prev.addScaledVector(v, -dt * boost); q.prev.y -= dt * sp * 0.35 * boost; R.asleep = false; R.still = 0; }
      }
    }
  }
  R_.step = function (R, dt) {
    if (!R || R.asleep) { if (R && R.asleep) drive(R); return; }
    dt = Math.min(dt, 1 / 30); R.t += dt;
    kicks(R, dt);
    const steps = 2, h = dt / steps;
    let moved = 0;
    for (let s = 0; s < steps; s++) {
      for (const q of Object.values(R.P)) {
        const v = q.p.clone().sub(q.prev).multiplyScalar(0.993);
        q.prev.copy(q.p); q.p.add(v); q.p.y -= GRAV * h * h;
      }
      for (let it = 0; it < ITER; it++) {
        for (const c of R.C) {
          const a = R.P[c[0]], b = R.P[c[1]], d = b.p.clone().sub(a.p), L = d.length() || 1e-4, k = c[2];
          const diff = (L - c[3]) / L * 0.5 * k; a.p.addScaledVector(d, diff); b.p.addScaledVector(d, -diff);
        }
        for (const q of Object.values(R.P)) {
          const fl = R.floor(q.p.x, q.p.z, R.y0) + q.r - R.sink;
          if (q.p.y < fl) { q.p.y = fl; q.ground = true; }
        }
      }
      // ground friction: a joint lying on the ground loses most of its sliding speed every step (bodies skid, then stop)
      for (const q of Object.values(R.P)) {
        if (!q.ground) continue; q.ground = false;
        q.prev.x += (q.p.x - q.prev.x) * 0.22; q.prev.z += (q.p.z - q.prev.z) * 0.22;
        if (q.prev.y < q.p.y) q.prev.y += (q.p.y - q.prev.y) * 0.6;                 // and barely bounces
      }
      for (const q of Object.values(R.P)) moved = Math.max(moved, q.p.distanceTo(q.prev));
    }
    R.still = moved < 0.0015 ? R.still + dt : 0;
    if (R.still > 1.2) R.asleep = true;
    drive(R);
  };
  R_.sink = (R, amount) => { if (!R) return; R.sink = amount; Object.values(R.P).forEach(q => { q.prev.copy(q.p); }); R.asleep = false; R.still = 0; };
  // turn the bones to follow the points
  const _q = new Q(), _q2 = new Q(), _m = new M4();
  function drive(R) {
    const b = R.rig.b, P = R.P;
    // pelvis: position from its point, rotation from how the torso box has turned
    const B1 = torsoBasis(P);
    _q.setFromRotationMatrix(_m.multiplyMatrices(B1, R.B0inv));
    const pq = _q.clone().multiply(R.pelvisQ0);
    const par = b.pelvis.parent; par.updateWorldMatrix(true, false);
    b.pelvis.position.copy(par.worldToLocal(P.pelvis.p.clone()));
    b.pelvis.quaternion.copy(par.getWorldQuaternion(_q2).invert().multiply(pq));
    b.pelvis.updateMatrixWorld(true);
    // limbs: the shortest turn from their starting direction to their segment's direction now
    for (const L of R.limbs) {
      const d1 = P[L.t].p.clone().sub(P[L.f].p); if (d1.lengthSq() < 1e-8) continue; d1.normalize();
      const wq = _q.setFromUnitVectors(L.d0, d1).multiply(L.q0);
      L.bone.quaternion.copy(L.bone.parent.getWorldQuaternion(_q2).invert().multiply(wq));
      L.bone.updateMatrixWorld(true);
    }
  }

  // ================================================================ enemies
  // called by Enemy.update (entities.js) the first frame an enemy is dead
  R_.forEnemy = function (e) {
    const now = performance.now(), h = e.lastHit && now - e.lastHit.t < 1500 ? e.lastHit : null;
    let dir, mag;
    // a normal kill knocks them back a few metres; only huge blows (Gojo, rockets, a maxed-out swing) really send them flying
    if (h) { dir = e.pos.clone().sub(h.from).setY(0); mag = Math.max(2.5, Math.min(13, 2 + Math.sqrt(h.dmg) * 0.45)); }
    else {
      let near = null, nd = 1e9; (G() ? [...G().players.values()] : []).forEach(p => { const d = p.pos.distanceTo(e.pos); if (d < nd) { nd = d; near = p; } });
      dir = near ? e.pos.clone().sub(near.pos).setY(0) : new V3(Math.random() - 0.5, 0, Math.random() - 0.5); mag = 3;
    }
    if (dir.lengthSq() < 1e-4) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5); dir.normalize();
    if (e.boss) mag *= 0.5;
    const vel = dir.clone().multiplyScalar(mag).add(new V3(0, 1.2 + mag * 0.25, 0));
    const spin = dir.clone().multiplyScalar(mag * 0.35);
    const R = R_.start(e.rig, { vel, spin, floor: (x, z, y) => (x > 1500 ? e.home.y : W.heightAt(x, z)) });
    // kill cam: your own heavy killing blow, or any boss, slows the world for a heartbeat
    const S = HC.QOL && HC.QOL.settings;
    if (R && (!S || S.killCam !== false) && ((h && h.local && h.dmg >= 140) || e.boss)) killCam(e.boss ? 1.6 : 0.7);
    return R;
  };
  let camT = null;
  function killCam(sec) {
    const g = G(); if (!g || g.timeScale === 0.4) return;           // (the /slowmo command owns 0.4)
    g.timeScale = 0.25; clearTimeout(camT); camT = setTimeout(() => { if (g.timeScale === 0.25) g.timeScale = 1; }, sec * 1000);
  }

  // ================================================================ commands: /ragdoll, /bodyrain
  const AC = HC.Access, X = HC.Extras, CMDS = AC.COMMANDS;
  CMDS.ragdoll = { target: 'players', net: true, cat: 'Silly', label: 'Ragdoll', desc: 'They go limp and flop over, then get back up', self: true, params: [{ k: 's', type: 'num', label: 'sec', def: 4, min: 1, max: 30 }, { k: 'f', type: 'num', label: 'fling', def: 6, min: 0, max: 30 }] };
  CMDS.bodyrain = { target: 'none', net: true, cat: 'Silly', label: 'Body rain', desc: 'Limp dummies fall out of the sky around you', params: [{ k: 'n', type: 'num', label: 'bodies', def: 8, min: 1, max: 30 }] };
  const lim = (v, lo, hi, d) => { const n = parseFloat(v); return Math.max(lo, Math.min(hi, isNaN(n) ? d : n)); };
  function ragdollPlayer(p, sec, fling) {
    const av = p.avatar, rig = av.rig; if (!rig || av.ragdoll) return;
    if (p.local && me() && me().downed) return;                       // already on the floor
    const a = Math.random() * 6.28, dir = new V3(Math.cos(a), 0, Math.sin(a));
    const R = R_.start(rig, { vel: dir.clone().multiplyScalar(fling).add(new V3(0, 2 + fling * 0.3, 0)), spin: dir.clone().multiplyScalar(fling * 0.4) });
    if (!R) return;
    av.ragdoll = R; rig.frozen = true;                                  // (Avatar.update steps it, after placing the character)
    if (p.local) { const m = me(); m.frozen = true; try { HC.Audio.play('hurt', m.pos, 0.8); } catch (e) { } }
    setTimeout(() => {
      if (av.ragdoll !== R) return;                                     // (a fall took over meanwhile)
      const pel = R.P.pelvis.p.clone(); R_.stop(R); av.ragdoll = null; rig.frozen = false;
      if (p.local) { const m = me(); m.frozen = false; m.pos.x = pel.x; m.pos.z = pel.z; if (m.pos.x < 1500) m.pos.y = W.heightAt(m.pos.x, m.pos.z); }
      if (av.setPose) av.setPose('LayToIdle', 1.1, { ts: 1.3 });
    }, sec * 1000);
  }
  // ---- players who fall: limp instead of the fall clip, flung by the blow that dropped them; up again (where the body
  // ended up) when revived or respawned. Runs on every machine for every player, so everyone sees everyone flop.
  function fallStart(p) {
    const av = p.avatar, rig = av.rig, now = performance.now();
    const h = p.local && p.lastHurt && now - p.lastHurt.t < 1500 ? p.lastHurt : null;
    let dir = h ? p.pos.clone().sub(h.src).setY(0) : new V3(-Math.sin(p.yaw || 0), 0, -Math.cos(p.yaw || 0));   // (no hit known: backwards)
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize();
    const mag = h ? Math.max(2, Math.min(11, 2 + Math.sqrt(h.dmg) * 0.6)) : 2.5;
    rig.model.updateMatrixWorld(true);
    const R = R_.start(rig, { vel: dir.clone().multiplyScalar(mag).add(new V3(0, 1 + mag * 0.2, 0)), spin: dir.clone().multiplyScalar(mag * 0.4),
      floor: (x, z) => (x > 1500 ? p.pos.y : W.heightAt(x, z)) });
    if (!R) return;
    R.fall = true; av.ragdoll = R; rig.frozen = true;                   // (Avatar.update steps it, after placing the character)
  }
  function fallEnd(p) {
    const av = p.avatar, R = av.ragdoll; if (!R) return;
    const pel = R.P.pelvis.p.clone(); R_.stop(R); av.ragdoll = null; av.rig.frozen = false;
    // stand up where the body ended up (your own machine moves you; everyone else follows over the network)
    if (p.local && pel.distanceTo(p.pos) < 25) { p.pos.x = pel.x; p.pos.z = pel.z; if (p.pos.x < 1500) p.pos.y = W.heightAt(p.pos.x, p.pos.z); }
  }
  function fallTick() {
    G().players.forEach(p => {
      if (!p.avatar) return;
      // down, or dead and waiting to respawn (dying clears "downed" first - the body must stay limp until you respawn)
      const down = p.act === 'downed' || (p.local && (p.downed || p.dead)) || (!p.local && p.downed);
      if (down && !p.avatar.ragdoll) fallStart(p);
      else if (!down && p.avatar.ragdoll && p.avatar.ragdoll.fall) fallEnd(p);
    });
  }
  // the dummies: plain rigs (no enemy behind them), dropped from the sky, gone after a while
  const dummies = [];
  function bodyRain(e) {
    const n = lim(e.a && e.a.n, 1, 30, 8), types = ['hollow', 'knight', 'drowned', 'wraith', 'arbalist'].filter(t => HC.assets && HC.assets[t]);
    if (!types.length) return;
    for (let i = 0; i < n; i++) setTimeout(() => {
      const ang = Math.random() * 6.28, r = 3 + Math.random() * 12, x = e.pos[0] + Math.cos(ang) * r, z = e.pos[2] + Math.sin(ang) * r;
      const rig = new HC.Rig(types[Math.floor(Math.random() * types.length)]);
      rig.play('Idle_Loop', { at: Math.random() }); rig.update(0.01); rig.frozen = true;
      rig.root.position.set(x, (x > 1500 ? e.pos[1] : W.heightAt(x, z)) + 18 + Math.random() * 10, z); rig.root.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      HC.scene.add(rig.root); rig.root.updateMatrixWorld(true);
      const R = R_.start(rig, { vel: new V3((Math.random() - 0.5) * 4, -4, (Math.random() - 0.5) * 4), spin: new V3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6), floor: (x2, z2) => (x2 > 1500 ? e.pos[1] : W.heightAt(x2, z2)) });
      if (!R) { HC.scene.remove(rig.root); return; }
      dummies.push({ rig, R, t: 0 });
    }, i * 120);
    try { HC.Audio.play('laugh', null, 0.7); } catch (x) { }
  }
  const prevAdm = X.adm;
  X.adm = function (e, c) {
    if (e.op === 'ragdoll') { (e.targets || []).forEach(id => { const p = G().players.get(id); if (p) ragdollPlayer(p, lim(e.a && e.a.s, 1, 30, 4), lim(e.a && e.a.f, 0, 30, 6)); }); return; }
    if (e.op === 'bodyrain') { bodyRain(e); return; }
    prevAdm(e, c);
  };

  // ================================================================ frame loop: dummies, sleeping bodies, players' last positions (for kicks)
  let last = performance.now();
  (function loop() {
    requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!G() || !G().started) return;
    try {
      for (let i = dummies.length - 1; i >= 0; i--) {
        const d = dummies[i]; d.t += dt; R_.step(d.R, dt);
        if (d.t > 14) R_.sink(d.R, (d.t - 14) * 0.6);
        if (d.t > 17) { R_.stop(d.R); HC.scene.remove(d.rig.root); dummies.splice(i, 1); }
      }
      fallTick();
      G().players.forEach(p => { const lp = lastPos.get(p.id); if (lp) lp.copy(p.pos); else lastPos.set(p.id, p.pos.clone()); });
    } catch (err) { console.error('ragdoll', err); }
  })();
})();
