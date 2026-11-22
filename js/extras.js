// THE HOLLOW CROWN - extras, all reached through /commands (see the CMDS list in js/access.js):
//  * player forms: /gojo and /flight23 (skinned to the player skeleton, so they play every player animation),
//    /locust (its own skeleton + clip), /unform
//  * Gojo's techniques: Z Lapse Blue, X Reversal Red, T Hollow Purple (hold), Y Domain Expansion, U Infinity
//  * /traitor: a hidden-traitor round played in this world - roles, tasks, strikes, meetings, votes, settings
// Networking: everything travels as { t: 'xfx', op } events through HC.Game.event (the host applies + rebroadcasts).
// The host is the authority for enemy damage and for the traitor round; roles are sent to each player privately.
(function () {
  const V3 = THREE.Vector3, $ = id => document.getElementById(id);
  const G = () => HC.Game, api = () => HC.Game && HC.Game.api, Net = HC.Net, W = HC.World, A = HC.Audio;
  const X = HC.Extras = {};
  const me = () => (api() ? api().me() : null);
  const send = e => G().event(Object.assign({ t: 'xfx' }, e));
  const nowS = () => performance.now() / 1000;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const msg = t => api() && api().message(t);
  const ground = (x, z, y) => (x > 1500 ? y : W.heightAt(x, z));
  const vec = a => new V3(a[0], a[1], a[2]);
  const arr = v => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  const show = (el, on = true) => el && el.classList.toggle('hidden', !on);
  const opac = (p, o) => { const r = p && p.avatar && p.avatar.rig; if (r && r.setOpacity) r.setOpacity(o); };

  // ================================================================ small UI bits (built once)
  const css = document.createElement('style');
  css.textContent = `
    #xHud, #tHud { position: fixed; right: 16px; top: 52px; z-index: 6; font-family: 'EB Garamond', serif; color: #e8dcc0; background: rgba(8,8,12,.62);
      border: 1px solid rgba(216,176,112,.25); border-radius: 6px; padding: 8px 12px; font-size: 14px; min-width: 210px; pointer-events: none; text-shadow: 0 1px 2px #000; }
    #xHud b, #tHud b { font-family: 'Cinzel', serif; letter-spacing: .04em; }
    #xHud .k, #tHud .k { display: inline-block; min-width: 18px; padding: 0 4px; margin-right: 6px; border: 1px solid #b89a60; border-radius: 3px; text-align: center; font: 12px monospace; color: #f0d890; }
    #xHud .cd, #tHud .cd { color: #8d8576; } #xHud .rd, #tHud .rd { color: #9fe0a0; }
    #tHud .role { font-family: 'Cinzel', serif; font-size: 17px; margin-bottom: 4px; }
    #tHud .bar { height: 6px; background: #2a2620; border-radius: 3px; margin: 6px 0; overflow: hidden; } #tHud .bar i { display: block; height: 100%; background: #6fc070; }
    #tHud ul { margin: 4px 0; padding-left: 16px; } #tHud li.d { color: #6f6a60; text-decoration: line-through; }
    #tProg { position: fixed; left: 50%; bottom: 22%; transform: translateX(-50%); z-index: 6; width: 260px; text-align: center; color: #f0e4c8; font-family: 'Cinzel', serif; text-shadow: 0 1px 3px #000; pointer-events: none; }
    #tProg .bar { height: 8px; background: rgba(0,0,0,.6); border: 1px solid #b89a60; border-radius: 4px; margin-top: 6px; overflow: hidden; } #tProg .bar i { display: block; height: 100%; background: #e0b860; }
    #tMeet .plist { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; margin: 10px 0; }
    #tMeet .pl { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 1px solid rgba(216,176,112,.25); border-radius: 5px; background: rgba(0,0,0,.25); }
    #tMeet .pl.dead { opacity: .4; } #tMeet .pl.me { border-color: #e0b860; }
    #tMeet .sw { width: 18px; height: 18px; border-radius: 50%; border: 1px solid #000; flex: none; }
    #tMeet .pl .nm { flex: 1; } #tMeet .pl button { padding: 2px 8px; }
    #tMeet .chat { height: 120px; overflow-y: auto; background: rgba(0,0,0,.35); padding: 6px; font-size: 14px; text-align: left; border-radius: 4px; }
    #tMeet .tally { font-size: 13px; color: #c9b88a; }
    #tMeet .timer { font-family: 'Cinzel', serif; color: #e0b860; }
    #tOver .roles { text-align: left; display: inline-block; }
    #voidFx { position: fixed; inset: 0; z-index: 3; pointer-events: none; opacity: 0; transition: opacity .6s;
      background: radial-gradient(ellipse at center, rgba(255,255,255,0) 35%, rgba(180,200,255,.18) 70%, rgba(255,255,255,.35) 100%); mix-blend-mode: screen; }
    #voidFx.on { opacity: 1; }`;
  document.head.appendChild(css);
  const mk = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); const el = d.firstChild; document.body.appendChild(el); return el; };
  const xHud = mk('<div id="xHud" class="hidden"></div>');
  const tHud = mk('<div id="tHud" class="hidden"></div>');
  const tProg = mk('<div id="tProg" class="hidden"><span></span><div class="bar"><i></i></div></div>');
  const tMeet = mk(`<div id="tMeet" class="overlay hidden" style="z-index:33"><div class="panel wide"><h2 id="tmTitle">The Council</h2>
    <p id="tmSub" class="sub"></p><p class="timer" id="tmTimer"></p><div class="plist" id="tmList"></div>
    <div class="row"><button id="tmSkip">Skip vote</button></div><p class="tally" id="tmTally"></p>
    <div class="chat" id="tmChat"></div><div class="row"><input id="tmSay" maxlength="120" placeholder="Speak to the council..." autocomplete="off"><button id="tmSend">Say</button></div></div></div>`);
  const tOver = mk('<div id="tOver" class="overlay hidden" style="z-index:34"><div class="panel"><h2 id="toTitle"></h2><p id="toWhy" class="sub"></p><div class="roles" id="toRoles"></div></div></div>');
  const voidFx = mk('<div id="voidFx"></div>');

  // ================================================================ VFX helpers (no extra lights: adding lights at runtime recompiles every shader)
  let glowTex = null;
  function glow() {
    if (glowTex) return glowTex;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.7)'); gr.addColorStop(0.6, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (glowTex = new THREE.CanvasTexture(c));
  }
  const add = (o) => ({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...o });
  function orb(color, r) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(r * 0.55, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial(add({ color, opacity: 0.65 })));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: glow(), color, opacity: 0.9 }))); halo.scale.setScalar(r * 6);
    g.add(core, shell, halo); g.userData = { core, shell, halo }; return g;
  }
  function swirl(color, n, r) {
    const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), seed = [];
    for (let i = 0; i < n; i++) seed.push([Math.random() * 6.28, r * (0.3 + Math.random()), (Math.random() - 0.5) * r, 0.6 + Math.random()]);
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial(add({ color, size: 0.22, map: glow(), sizeAttenuation: true })));
    pts.userData.seed = seed; pts.frustumCulled = false; return pts;
  }
  function stepSwirl(pts, t, inward) {
    const P = pts.geometry.attributes.position, S = pts.userData.seed;
    for (let i = 0; i < S.length; i++) {
      const [a0, r0, y0, sp] = S[i], k = inward ? 1 - ((t * sp * 0.8) % 1) : 1, a = a0 + t * sp * 4;
      P.setXYZ(i, Math.cos(a) * r0 * k, y0 * k, Math.sin(a) * r0 * k);
    }
    P.needsUpdate = true;
  }
  function ring(pos, color, r1, life = 0.8, y = 0.1) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial(add({ color, side: THREE.DoubleSide, opacity: 0.9 })));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos).setY(pos.y + y);
    fx({ obj: m, life, update(t, k) { m.scale.setScalar(0.5 + r1 * k); m.material.opacity = 0.9 * (1 - k); } });
  }
  function flash(pos, color, size, life = 0.5) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: glow(), color }))); s.position.copy(pos);
    fx({ obj: s, life, update(t, k) { s.scale.setScalar(size * (0.4 + k)); s.material.opacity = 1 - k; } });
  }
  const FXL = [];
  function fx(o) { o.t = 0; FXL.push(o); HC.scene.add(o.obj); return o; }
  function dispose(obj) { obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); }
  function tickFx(dt) {
    for (let i = FXL.length - 1; i >= 0; i--) {
      const o = FXL[i]; o.t += dt;
      const k = o.life ? Math.min(1, o.t / o.life) : 0;
      const keep = o.update ? o.update(o.t, k, dt) !== false : true;
      if (o.dead || !keep || (o.life && o.t >= o.life)) { HC.scene.remove(o.obj); dispose(o.obj); FXL.splice(i, 1); if (o.done) o.done(); }
    }
  }
  const shake = a => { G().shakeA = Math.max(G().shakeA || 0, a); };
  const play = (n, p, v) => { try { A.play(n, p || null, v); } catch (e) { } };

  // ================================================================ player forms
  // gojo: a skinned mesh re-bound to the avatar's own bones (like the armor) -> every player animation just works.
  // flight23 / locust: their own skeleton and clips, driven from the avatar's speed and actions; the human is hidden.
  const FORMS = {
    gojo: { kind: 'skin', asset: 'gojo', label: 'Gojo' },
    flight23: { kind: 'skin', asset: 'flight23', label: 'Flight23' },     // re-rigged to the player skeleton (tools/build_gojo.py)
    // the Locust keeps its own skeleton (its licence allows no modified copies). It stands in its own clip's first
    // frame, and its legs, arms, head and body are swung procedurally from what the (hidden) player is doing
    locust: { kind: 'morph', asset: 'locust', label: 'the Locust', height: 2.7, speed: 1.35, procedural: true },
  };
  function poseAtClip(c, asset) {
    const clip = ((HC.assetClips || {})[asset] || [])[0]; if (!clip) return;
    // (never stopped: stopping an action puts the bones back. The mixer is simply never updated again.)
    const mx = new THREE.AnimationMixer(c); mx.clipAction(clip).play(); mx.update(0); c.updateMatrixWorld(true);
  }
  // ---- procedural rig: every swing turns a bone about the creature's own side axis (X of its root), around its joint
  const LIMBS = { thighL: /^thighL/, thighR: /^thighR/, shinL: /^shinL_0/, shinR: /^shinR_0/, armL: /^upper_armL/, armR: /^upper_armR/,
    foreL: /^forearmL/, foreR: /^forearmR/, spine: /^spine_01/, chest: /^spine003/, head: /^spine006/ };
  function setupProcedural(p, clone) {
    poseAtClip(clone, p.formName || 'locust');
    const L = {}; clone.traverse(o => { if (!o.isBone) return; for (const k in LIMBS) if (!L[k] && LIMBS[k].test(o.name)) L[k] = { b: o, q0: o.quaternion.clone() }; });
    p.formRT = { L, root: clone, ph: 0, t: 0 };
  }
  const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _ax = new V3();
  function swing(j, angle, sideW) {
    if (!j) return;
    j.b.quaternion.copy(j.q0);
    if (!angle) return;
    const pw = j.b.parent.getWorldQuaternion(_qa).invert();
    _ax.copy(sideW).applyQuaternion(pw).normalize();
    j.b.quaternion.premultiply(_qb.setFromAxisAngle(_ax, angle));
  }
  function stepProcedural(p, dt) {
    const R = p.formRT, L = R.L, av = p.avatar, sp = av.speed || 0, act = av.act || p.act;
    const side = new V3(1, 0, 0).applyQuaternion(R.root.getWorldQuaternion(new THREE.Quaternion()));
    const move = sp > 0.3, amp = Math.min(1, sp / 4);
    R.t += dt; R.ph += dt * (move ? 2.2 + sp * 0.75 : 0);
    const s = Math.sin(R.ph), c = Math.cos(R.ph);
    // attack: both arms whip forward, alternating which leads
    let atk = 0;
    if (act === 'attack' || act === 'heavy') { const u = Math.min(1, (av.actT || 0) / Math.max(0.2, av.actDur || 0.5)); atk = Math.sin(Math.PI * u) * (act === 'heavy' ? 1.9 : 1.4); }
    const lead = (av.combo || 0) % 2 === 0;
    swing(L.spine, move ? 0.12 * amp + Math.abs(s) * 0.05 : Math.sin(R.t * 0.9) * 0.03, side);       // lean into the run
    swing(L.chest, -atk * 0.15, side);
    swing(L.head, Math.sin(R.t * 0.7) * 0.18 + (move ? -0.15 * amp : 0), side);                     // a slow, wrong tilt
    swing(L.thighL, -s * 0.55 * amp, side); swing(L.thighR, s * 0.55 * amp, side);
    swing(L.shinL, Math.max(0, c) * 0.7 * amp, side); swing(L.shinR, Math.max(0, -c) * 0.7 * amp, side);
    swing(L.armL, s * 0.45 * amp - atk * (lead ? 1 : 0.55) + (move ? 0 : Math.sin(R.t * 1.3) * 0.05), side);
    swing(L.armR, -s * 0.45 * amp - atk * (lead ? 0.55 : 1) + (move ? 0 : Math.sin(R.t * 1.1 + 1) * 0.05), side);
    swing(L.foreL, -0.2 * amp - atk * 0.3, side); swing(L.foreR, -0.2 * amp - atk * 0.3, side);
    if (p.formObj) p.formObj.position.y = move ? Math.abs(s) * 0.09 * amp : 0;
  }  const formScale = {};
  function morphScale(F) {
    // measure once: the clone's bone span in its idle pose (three.js bounding boxes ignore skinning)
    if (formScale[F.asset]) return formScale[F.asset];
    const c = THREE.SkeletonUtils.clone(HC.assets[F.asset]), clips = (HC.assetClips || {})[F.asset] || [];
    const mx = new THREE.AnimationMixer(c), idle = clips.find(k => k.name === (F.clips && F.clips.idle)) || clips[0];
    if (idle) { mx.clipAction(idle).play(); mx.update(0.05); }
    c.updateMatrixWorld(true);
    let lo = 1e9, hi = -1e9; c.traverse(o => { if (o.isBone) { const y = o.getWorldPosition(new V3()).y; lo = Math.min(lo, y); hi = Math.max(hi, y); } });
    const h = hi > lo ? (hi - lo) * 1.1 : F.height;
    return (formScale[F.asset] = { s: F.height / h, lift: -lo * (F.height / h) });
  }
  function clearForm(p) {
    const av = p.avatar; if (!av) return;
    if (p.formObj) { p.formObj.parent && p.formObj.parent.remove(p.formObj); p.formObj = null; }
    p.formMixer = null; p.formActs = null; p.formCur = null; p.formRT = null;
    if (p.formName) {
      av.rig.model.visible = !p.rat;
      av.rig.model.traverse(o => { if (o.isMesh) o.visible = true; });
      if (av.applyPartVis) av.applyPartVis();
      if (av.lantern) av.lantern.visible = !!(av.look && av.look.lantern) && !!p.lantern;
      if (av.updateShieldVis) av.updateShieldVis();
    }
    p.formName = '';
  }
  X.setForm = function (p, form) {
    const F = FORMS[form];
    if (!p || !p.avatar) return;
    if ((p.formName || '') === (form || '')) { p.form = form || ''; return; }
    clearForm(p);
    p.form = F ? form : '';
    if (!F || !HC.assets || !HC.assets[F.asset]) return;
    const av = p.avatar;
    if (F.kind === 'skin') {
      const srcs = []; HC.assets[F.asset].traverse(o => { if (o.isSkinnedMesh) srcs.push(o); });   // one per material
      if (!srcs.length) return;
      const grp = new THREE.Group();
      for (const src of srcs) {
        const bones = src.skeleton.bones.map(b => av.rig.b[b.name]);
        if (bones.some(b => !b)) { console.warn('form: skeleton mismatch', form); continue; }
        const m = new THREE.SkinnedMesh(src.geometry, src.material.clone());
        m.bind(new THREE.Skeleton(bones, src.skeleton.boneInverses), src.bindMatrix);
        m.frustumCulled = false; m.castShadow = true; m.userData.form = true; m.userData.acc = true;   // acc: the Character screen leaves it alone
        grp.add(m);
      }
      av.rig.model.add(grp); p.formObj = grp;
    } else {
      const sc = morphScale(F);
      const c = THREE.SkeletonUtils.clone(HC.assets[F.asset]);
      c.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; if (o.material) o.material = o.material.clone(); } });
      const holder = new THREE.Group(); holder.add(c); c.scale.multiplyScalar(sc.s); c.position.y += sc.lift;
      av.root.add(holder); p.formObj = holder;
      if (F.procedural) { p.formName = form; setupProcedural(p, c); }
      else {
        p.formMixer = new THREE.AnimationMixer(c); p.formActs = {};
        ((HC.assetClips || {})[F.asset] || []).forEach(k => { p.formActs[k.name] = p.formMixer.clipAction(k); });
      }
      av.rig.model.visible = false;
    }
    p.formName = form;
  };
  // pick the form's clip from what the (hidden) human is doing
  function animateForm(p, dt) {
    const F = FORMS[p.formName]; if (!F || !p.avatar) return;
    if (F.kind === 'skin') {
      p.avatar.rig.model.traverse(o => { if (o.isMesh && !o.userData.form && o.visible) o.visible = false; });   // the outfit, armor, weapon, lantern
      return;
    }
    const sp = p.avatar.speed || 0, act = p.avatar.act || p.act;
    if (p.formRT) {
      stepProcedural(p, dt);
      if (p.formName === 'locust' && (act === 'attack' || act === 'heavy') && p.formLastAct !== act) play('screech', p.pos, 0.7);
      p.formLastAct = act;
      return;
    }
    if (!p.formMixer) return;
    if (F.one) {
      const a = Object.values(p.formActs)[0]; if (a && !a.isRunning()) a.play();
      if (a) a.timeScale = act === 'attack' || act === 'heavy' ? 2.2 : sp > 0.3 ? 0.8 + sp / 3 : 0.35;
    } else {
      const C = F.clips, want = act === 'attack' || act === 'heavy' ? C.attack : sp > F.run ? C.run : sp > 0.3 ? C.walk : C.idle;
      const a = p.formActs[want] || p.formActs[C.idle];
      if (a && p.formCur !== a) { a.reset().fadeIn(0.18).play(); if (p.formCur) p.formCur.fadeOut(0.18); p.formCur = a; }
      if (a && want === C.walk) a.timeScale = Math.max(0.6, sp / 1.6);
      if (a && want === C.run) a.timeScale = Math.max(0.7, sp / 5);
    }
    p.formMixer.update(dt);
    if (p.formObj) p.formObj.rotation.z = act === 'downed' ? 1.3 : 0;
    if (p.formName === 'locust' && (act === 'attack' || act === 'heavy') && p.formLastAct !== act) play('screech', p.pos, 0.7);
    p.formLastAct = act;
  }
  // this player's own form (the commands land here, on the target's own machine)
  X.setLocalForm = function (form) {
    const m = me(); if (!m) return;
    if (form && T.view && T.view.on) { msg('Not during a traitor round.'); return; }
    if (form && !(HC.assets && HC.assets[FORMS[form].asset])) { msg('That form is missing from this build.'); return; }
    if (form && m.rat && G().setRat) G().setRat(false);
    if (m.form === 'locust' || form === 'locust') m.speedMul = form === 'locust' ? FORMS.locust.speed : 1;
    if (m.form === 'gojo' && form !== 'gojo') { m.infinity = false; gj.charge = null; }
    X.setForm(m, form);
    m.form = form || '';
    api().loadout();
    show(xHud, form === 'gojo');
    if (form === 'gojo') { api().areaBanner('THE STRONGEST'); msg('Z Lapse Blue - X Reversal Red - hold T Hollow Purple - Y Domain Expansion - U Infinity'); }
    else if (form) api().areaBanner(FORMS[form].label.toUpperCase());
  };

  // ================================================================ Gojo's techniques
  const gj = { cd: { blue: 0, red: 0, purple: 0, domain: 0 }, charge: null };
  const CD = { blue: 4, red: 5, purple: 14, domain: 40 };
  function aim() {
    const m = me(), cam = api().camera(), d = new V3(); cam.getWorldDirection(d);
    d.y = Math.max(-0.35, Math.min(0.5, d.y)); d.normalize();
    return { from: m.pos.clone().add(new V3(0, 1.35, 0)).addScaledVector(d, 1.1), dir: d };
  }
  const canCast = () => { const m = me(); return m && m.form === 'gojo' && !m.downed && !m.dead && !m.frozen && G().started && !G().ended; };
  function cast(kind) {
    if (!canCast()) return;
    const t = nowS(); if (t < gj.cd[kind]) return;
    const m = me(), a = aim(), id = Net.pid + ':' + Math.floor(t * 1000);
    gj.cd[kind] = t + CD[kind];
    if (kind === 'blue') send({ op: 'blue', id, by: Net.pid, p: arr(m.pos.clone().add(new V3(0, 1.3, 0)).addScaledVector(a.dir, 7)) });
    if (kind === 'red') send({ op: 'red', id, by: Net.pid, p: arr(a.from), d: arr(a.dir) });
    if (kind === 'purple') send({ op: 'purple', id, by: Net.pid, p: arr(a.from), d: arr(a.dir) });
    if (kind === 'domain') send({ op: 'domain', id, by: Net.pid, p: arr(m.pos) });
  }
  X.infinityBlock = function (src) {
    const m = me(); if (!m) return;
    const d = src.clone().sub(m.pos).setY(0); if (d.lengthSq() < 0.01) d.set(0, 0, 1); d.normalize();
    const at = m.pos.clone().add(new V3(0, 1.2, 0)).addScaledVector(d, 0.9);
    flash(at, 0x9fd0ff, 1.4, 0.35); ring(m.pos, 0x9fd0ff, 1.6, 0.4, 1.0); play('parry', at, 0.6);
  };
  // the host moves and hurts enemies; everyone draws
  const hostHit = (en, dmg, poise, from, by) => { if (en.alive && en.type !== 'watcher') en.takeHit(dmg, poise, from, by); };
  function pushEnemy(en, dx, dz) { if (en.boss) return; W.move(en.pos, dx, dz, (en.cfg && en.cfg.r) || 0.5); if (en.pos.x < 1500) en.pos.y = W.heightAt(en.pos.x, en.pos.z); }
  const live = id => [...G().enemies.values()].filter(e => e.alive && e.type !== 'watcher');
  const RED = {};
  // the caster's body: a cast clip over whatever they are doing (entities.js Avatar.setPose)
  const pose = (by, clip, dur, o) => { const p = G().players.get(by); if (p && p.avatar && p.avatar.setPose) p.avatar.setPose(clip, dur, o); };
  function fxBlue(e) {
    pose(e.by, 'Spell_Simple_Shoot', 0.8, { ts: 1.2 });
    const c = vec(e.p), o = orb(0x3d7bff, 0.9), sw = swirl(0x7fb0ff, 220, 4.5);
    const g = new THREE.Group(); g.add(o, sw); g.position.copy(c);
    play('whisper', c, 1.1); play('gate', c, 0.5); flash(c, 0x5a90ff, 6, 0.6);
    let tick = 0;
    fx({ obj: g, life: 2.8, update(t, k, dt) {
      stepSwirl(sw, t, true); o.rotation.y += dt * 6; o.scale.setScalar(1 + Math.sin(t * 20) * 0.06 + (k > 0.85 ? (1 - k) * 6 : 1) - 1);
      if (Net.isHost()) {
        live().forEach(en => { const d = en.pos.distanceTo(c); if (d < 12 && d > 0.8) { const v = c.clone().sub(en.pos).setY(0).normalize(); const s = Math.min(d - 0.8, 10 * dt); pushEnemy(en, v.x * s, v.z * s); } });
        tick -= dt; if (tick <= 0) { tick = 0.4; live().forEach(en => { if (en.pos.distanceTo(c) < 4) hostHit(en, en.boss ? 12 : 22, 25, c, e.by); }); }
      }
    }, done() { flash(c, 0x5a90ff, 5, 0.4); } });
  }
  function fxRed(e) {
    pose(e.by, 'Punch_Jab', 0.55, { ts: 1.3 });
    const from = vec(e.p), dir = vec(e.d).normalize(), o = orb(0xff2a2a, 0.45);
    o.position.copy(from); play('roar', from, 0.5); flash(from, 0xff4040, 3, 0.3);
    const R = RED[e.id] = { o, pos: from.clone(), gone: false };
    fx({ obj: o, life: 1.2, update(t, k, dt) {
      if (R.gone) return false;
      R.pos.addScaledVector(dir, 40 * dt); o.position.copy(R.pos); o.rotation.y += dt * 9;
      if (Net.isHost()) {
        const hit = live().some(en => en.pos.clone().setY(en.pos.y + 1).distanceTo(R.pos) < 1.9);
        const lowY = R.pos.x < 1500 && R.pos.y < W.heightAt(R.pos.x, R.pos.z);
        if (hit || lowY || t > 0.95) { R.gone = true; redBoom(R.pos, e.by); send({ op: 'redboom', id: e.id, p: arr(R.pos) }); return false; }
      }
    } });
  }
  function redBoom(p, by) {
    // host only: the blast
    live().forEach(en => {
      const d = en.pos.distanceTo(p); if (d > 7) return;
      hostHit(en, Math.round((en.boss ? 140 : 280) * (1 - d / 9)), 90, p, by);
      const v = en.pos.clone().sub(p).setY(0); if (v.lengthSq() < 0.01) v.set(1, 0, 0); v.normalize(); pushEnemy(en, v.x * 6 * (1 - d / 8), v.z * 6 * (1 - d / 8));
    });
  }
  function fxRedBoom(e) {
    const p = vec(e.p), R = RED[e.id]; if (R) { R.gone = true; delete RED[e.id]; }
    flash(p, 0xff3030, 9, 0.6); flash(p, 0xffffff, 4, 0.25); ring(p, 0xff4a3a, 9, 0.7, 0.2); play('boom', p, 1.1);
    const m = me(); if (m && m.pos.distanceTo(p) < 25) shake(0.5);
  }
  function fxPurpleCharge(e) {
    const p = G().players.get(e.by); if (!p) return;
    pose(e.by, 'Spell_Simple_Idle_Loop', 3.2, { loop: true });
    const blue = orb(0x3d7bff, 0.25), red = orb(0xff2a2a, 0.25), grp = new THREE.Group(); grp.add(blue, red);
    const key = 'pc:' + e.by; if (X[key]) X[key].dead = true;
    play('whisper', p.pos, 1); play('gate', p.pos, 0.4);
    X[key] = fx({ obj: grp, life: 3.2, update(t) {
      const yaw = p.yaw || 0, fw = new V3(Math.sin(yaw), 0, Math.cos(yaw)), rt = new V3(-fw.z, 0, fw.x), k = Math.min(1, t / 1.2);
      const c = p.pos.clone().add(new V3(0, 1.45, 0)).addScaledVector(fw, 0.7);
      blue.position.copy(c).addScaledVector(rt, -0.7 * (1 - k)); red.position.copy(c).addScaledVector(rt, 0.7 * (1 - k));
      const s = 1 + k * 1.2; blue.scale.setScalar(s); red.scale.setScalar(s);
      if (k >= 1) { blue.userData.shell.material.color.setHex(0x9a40ff); red.userData.shell.material.color.setHex(0x9a40ff); }
    } });
  }
  function fxPurple(e) {
    const key = 'pc:' + e.by; if (X[key]) { X[key].dead = true; X[key] = null; }
    pose(e.by, 'Spell_Simple_Shoot', 0.9, { ts: 0.9 });
    const from = vec(e.p), dir = vec(e.d).normalize(), o = orb(0x9a40ff, 2.3), pos = from.clone(), hit = new Set();
    o.position.copy(pos); flash(from, 0xffffff, 14, 0.5); flash(from, 0xb060ff, 20, 0.9); play('boom', from, 1.4); play('bell', from, 0.6);
    const m = me(); if (m && m.pos.distanceTo(from) < 40) shake(0.9);
    let trail = 0;
    fx({ obj: o, life: 3.0, update(t, k, dt) {
      pos.addScaledVector(dir, 24 * dt); o.position.copy(pos); o.rotation.y += dt * 4; o.userData.halo.material.opacity = 0.9 * (1 - k * 0.5);
      trail -= dt; if (trail <= 0) { trail = 0.05; flash(pos.clone(), 0x8a30e0, 5, 0.7); }
      if (Net.isHost()) live().forEach(en => { if (!hit.has(en.id) && en.pos.clone().setY(en.pos.y + 1).distanceTo(pos) < 3.6) { hit.add(en.id); hostHit(en, en.boss ? 700 : 3000, 999, pos, e.by); } });
    }, done() { flash(pos, 0xb060ff, 12, 0.6); play('boom', pos, 0.8); } });
  }
  function fxDomain(e) {
    pose(e.by, 'Spell_Simple_Enter', 1.8, { ts: 0.6 });
    const c = vec(e.p), R = 22, DUR = 8;
    const grp = new THREE.Group(); grp.position.copy(c);
    // a see-through starry shell: everything inside (buildings, enemies, players) stays in view, lit up and clear;
    // the world outside fades behind a deep-space tint
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 24), new THREE.MeshBasicMaterial({ color: 0x0c0a2a, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 24), new THREE.MeshBasicMaterial(add({ color: 0x6a80ff, side: THREE.FrontSide, opacity: 0 })));
    const floor = new THREE.Mesh(new THREE.RingGeometry(0.2, R, 64, 1), new THREE.MeshBasicMaterial(add({ color: 0xbfd0ff, opacity: 0, side: THREE.DoubleSide })));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.06;
    const fog0 = G().fogMul || 1; let fogged = false;
    const starsG = new THREE.BufferGeometry(), sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.28, r = R * (0.55 + Math.random() * 0.43), s = Math.sqrt(1 - u * u); sp.set([Math.cos(a) * s * r, Math.abs(u) * r, Math.sin(a) * s * r], i * 3); }
    starsG.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(starsG, new THREE.PointsMaterial(add({ color: 0xe8f0ff, size: 0.35, map: glow(), opacity: 0 })));
    const eye = orb(0xbfe0ff, 1.2); eye.position.y = R * 0.6;
    grp.add(dome, shell, floor, stars, eye);
    play('bell', c, 1.2); play('gate', c, 0.9); play('whisper', c, 1.2); ring(c, 0xffffff, R, 1.2, 0.3); flash(c.clone().setY(c.y + 2), 0xffffff, 30, 0.8);
    const inside = () => { const m = me(); return m && m.pos.distanceTo(c) < R; };
    if (inside()) api().areaBanner('DOMAIN EXPANSION: UNLIMITED VOID');
    let tick = 0;
    fx({ obj: grp, life: DUR, update(t, k, dt) {
      const op = Math.min(1, t / 0.8) * Math.min(1, (DUR - t) / 0.8);
      dome.material.opacity = 0.55 * op; shell.material.opacity = 0.08 * op; floor.material.opacity = 0.07 * op * (1 + Math.sin(t * 2) * 0.3);
      stars.material.opacity = op; stars.rotation.y += dt * 0.05;
      const ins = inside() && op > 0.3;
      voidFx.classList.toggle('on', ins);
      // inside: clear the fog so the whole domain is sharp and visible (the void is infinite information, not darkness)
      if (ins && !fogged) { fogged = true; G().fogMul = fog0 * 0.35; } else if (!ins && fogged) { fogged = false; G().fogMul = fog0; }
      G().enemies.forEach(en => { if (en.alive && en.pos.distanceTo(c) < R) en.rig.frozen = true; });
      if (Net.isHost()) { tick -= dt; if (tick <= 0) { tick = 0.25; live().forEach(en => { if (en.pos.distanceTo(c) < R) { en.voidT = G().t + 0.6; } }); } }
    }, done() { voidFx.classList.remove('on'); if (fogged) G().fogMul = fog0; G().enemies.forEach(en => { en.rig.frozen = false; }); } });
  }
  function fxInf(e) {
    const p = G().players.get(e.by); if (!p || p.local) return;
    p.infinity = !!e.on;
    if (p.infFx) { p.infFx.dead = true; p.infFx = null; }
    if (e.on) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.MeshBasicMaterial(add({ color: 0x9fd0ff, opacity: 0.12 })));
      p.infFx = fx({ obj: s, update(t) { s.position.copy(p.pos).setY(p.pos.y + 1); s.material.opacity = 0.08 + Math.sin(t * 3) * 0.04; if (!p.infinity || !G().players.has(p.id)) return false; } });
    }
  }
  // host: Infinity is a wall nothing crosses. Enemies slow to a crawl as they near it and are held at INF_R; their
  // blows never land (game.js receiveDamage)
  const INF_R = 3.2;
  function infinityField(dt) {
    G().players.forEach(p => {
      if (!p.infinity || p.formName !== 'gojo') return;
      live().forEach(en => {
        const v = en.pos.clone().sub(p.pos).setY(0), d = v.length();
        if (d > INF_R + 2.5 || en.boss && d > INF_R) return;
        if (d < 0.01) v.set(1, 0, 0); v.normalize();
        if (d < INF_R) pushEnemy(en, v.x * (INF_R - d), v.z * (INF_R - d));     // held at the edge
        if (Net.isHost()) en.slowT = Math.max(en.slowT || 0, 0.5);              // and slowed as they approach
        if (d < INF_R + 0.3 && Math.random() < dt * 2) flash(en.pos.clone().setY(en.pos.y + 1.2).addScaledVector(v, -0.4), 0x9fd0ff, 1.2, 0.3);
      });
    });
  }
  function toggleInfinity() {
    const m = me(); if (!canCast()) return;
    m.infinity = !m.infinity; send({ op: 'inf', by: Net.pid, on: m.infinity });
    msg(m.infinity ? 'Infinity: nothing reaches you.' : 'Infinity is down.'); play(m.infinity ? 'whisper' : 'ping', m.pos, 0.8);
  }
  function renderGojoHud() {
    const t = nowS(), m = me(), row = (k, name, key) => { const left = Math.max(0, gj.cd[k] - t); return `<div><span class="k">${key}</span>${name} <span class="${left ? 'cd' : 'rd'}">${left ? Math.ceil(left) + 's' : 'ready'}</span></div>`; };
    xHud.innerHTML = `<b>Gojo</b>${row('blue', 'Lapse Blue', 'Z')}${row('red', 'Reversal Red', 'X')}${row('purple', 'Hollow Purple (hold)', 'T')}${row('domain', 'Domain Expansion', 'Y')}
      <div><span class="k">U</span>Infinity <span class="${m && m.infinity ? 'rd' : 'cd'}">${m && m.infinity ? 'on' : 'off'}</span></div>`;
  }

  // ================================================================ the traitor game
  const PALETTE = [['Crimson', 0xb82424], ['Azure', 0x2f5fd0], ['Verdant', 0x2f8f46], ['Rose', 0xd86aa8], ['Amber', 0xe08a2a], ['Gold', 0xe6c84a],
    ['Coal', 0x3a3e44], ['Ivory', 0xe8e4d8], ['Violet', 0x7a48c0], ['Umber', 0x7a5230], ['Teal', 0x2fb8b0], ['Moss', 0x8ab83a]];
  const TASKS = ['Light the brazier', 'Pray at the shrine', 'Gather herbs', 'Mend the fence', 'Read the gravestone', 'Fill the bucket', 'Scare off the crows',
    'Sharpen the blades', 'Count the bones', 'Bless the well', 'Bury the dead', 'Patch the cloak'];
  const TASK_SEC = 3, TASK_R = 2.3, REPORT_R = 3.5, LIGHTS_SEC = 20, LIGHTS_CD = 45;
  const T = { H: null, view: null, role: null, mates: [], killReady: 0, saved: null, marks: {}, bodies: {}, prog: 0, progI: -1, sent: {}, lastPhase: '', lastHud: 0, colorT: 0, endT: null };
  X.traitor = T;
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  const pname = pid => (T.view && T.view.names[pid]) || (G().players.get(pid) || {}).name || '?';
  const pcol = pid => PALETTE[(T.view && T.view.colors[pid]) || 0];

  // ---------------------------------------------------------------- host
  function priv(pid, e) { e = Object.assign({ t: 'xfx' }, e); if (pid === Net.pid) X.onEvent(e); else Net.sendTo(pid, { t: 'ev', e }); }
  function bcast() { const H = T.H; if (!H) return; send({ op: 'tstate', s: pub() }); }
  function pub() {
    const H = T.H, now = nowS();
    const voted = {}; Object.keys(H.votes).forEach(k => { voted[k] = 1; });
    return { on: true, seq: ++H.seq, phase: H.phase, left: Math.max(0, H.phaseEnd - now), center: H.center, cfg: H.cfg, alive: H.alive, colors: H.colors, names: H.names,
      tasks: H.tasks, meet: H.meet, emLeft: Math.max(0, H.emReady - now), bodies: H.bodies, voted, tally: ['result', 'over'].includes(H.phase) ? H.tally : null,
      result: H.result, meetBy: H.meetBy, lightsLeft: Math.max(0, H.lightsUntil - now), progress: progress(), practice: H.practice,
      reveal: H.phase === 'over' ? H.roles : null, win: H.win || null };
  }
  function progress() {
    const H = T.H; let d = 0, n = 0;
    Object.keys(H.tasks).forEach(pid => { if (H.roles[pid] === 'traitor') return; H.tasks[pid].forEach(t => { n++; if (t.d) d++; }); });
    return { d, n };
  }
  function startMatch(a, pos, by) {
    if (T.H || (T.view && T.view.on)) { msg('A traitor round is already running.'); return; }
    const num = (k, d) => { const n = parseFloat(a[k]); return isNaN(n) ? d : n; };
    const cfg = { traitors: num('traitors', 1), killcd: num('killcd', 25), meetings: num('meetings', 1), emcd: num('emcd', 20), discuss: num('discuss', 30), vote: num('vote', 45),
      tasks: Math.round(num('tasks', 5)), range: num('range', 2.5), radius: num('radius', 45), crewvis: num('crewvis', 1), trvis: num('trvis', 1.5), speed: num('speed', 1),
      confirm: String(a.confirm) !== '0', anon: String(a.anon) === '1', lights: String(a.lights) !== '0', ghosts: String(a.ghosts) !== '0' };
    const pids = [...G().players.keys()], n = pids.length, practice = n < 3;
    const nt = practice ? 0 : Math.max(1, Math.min(cfg.traitors, Math.floor((n - 1) / 2)));
    const shuffled = pids.slice().sort(() => Math.random() - 0.5);
    const roles = {}, alive = {}, colors = {}, names = {}, tasks = {}, meet = {}, lastKill = {};
    const center = [pos[0], pos[1], pos[2]], now = nowS();
    const cols = PALETTE.map((_, i) => i).sort(() => Math.random() - 0.5);
    shuffled.forEach((pid, i) => {
      roles[pid] = i < nt ? 'traitor' : 'crew'; alive[pid] = true; colors[pid] = cols[i % cols.length]; names[pid] = (G().players.get(pid) || {}).name || pid;
      meet[pid] = cfg.meetings; lastKill[pid] = now - cfg.killcd + Math.min(10, cfg.killcd);      // first strike after 10 s
      const list = TASKS.slice().sort(() => Math.random() - 0.5).slice(0, cfg.tasks);
      tasks[pid] = list.map(nm => {
        const ang = Math.random() * 6.28, r = 6 + Math.random() * (cfg.radius - 6), x = center[0] + Math.cos(ang) * r, z = center[2] + Math.sin(ang) * r;
        return { n: nm, p: [+x.toFixed(1), +ground(x, z, center[1]).toFixed(2), +z.toFixed(1)], d: 0 };
      });
    });
    T.H = { cfg, roles, alive, colors, names, tasks, meet, lastKill, center, practice, phase: 'play', phaseEnd: 0, emReady: now + cfg.emcd, bodies: [], votes: {}, tally: null,
      result: '', meetBy: null, lightsUntil: 0, lightsReady: now + 15, seq: 0, win: null, peace: !!G().peace, lightsSent: false, by };
    G().peace = true;                                       // the dead of Veyr hold still while the living play
    pids.forEach(pid => priv(pid, { op: 'trole', role: roles[pid], mates: pids.filter(q => q !== pid && roles[q] === 'traitor' && roles[pid] === 'traitor').map(q => names[q]), killcd: Math.min(10, cfg.killcd), practice }));
    bcast();
  }
  function startMeeting(by, body) {
    const H = T.H, now = nowS();
    H.phase = H.cfg.discuss > 0 ? 'meeting' : 'vote'; H.phaseEnd = now + (H.cfg.discuss > 0 ? H.cfg.discuss : H.cfg.vote);
    H.meetBy = { by: H.names[by], body: body ? H.names[body] : null }; H.votes = {}; H.bodies = []; H.lightsUntil = 0; H.tally = null; H.result = '';
    bcast();
  }
  function tally() {
    const H = T.H, counts = {};
    Object.values(H.votes).forEach(v => { counts[v] = (counts[v] || 0) + 1; });
    let top = null, best = 0, tie = false;
    Object.entries(counts).forEach(([k, c]) => { if (c > best) { best = c; top = k; tie = false; } else if (c === best) tie = true; });
    H.tally = { counts, votes: H.cfg.anon ? null : H.votes };
    if (top && top !== 'skip' && !tie && H.alive[top]) {
      H.alive[top] = false;
      const left = Object.keys(H.roles).filter(k => H.roles[k] === 'traitor' && H.alive[k]).length;
      H.result = `${H.names[top]} was cast out.` + (H.cfg.confirm ? (H.roles[top] === 'traitor' ? ' They WERE a traitor.' : ' They were loyal.') + ` ${left} traitor${left === 1 ? '' : 's'} remain${left === 1 ? 's' : ''}.` : '');
    } else H.result = tie ? 'The vote was tied. Nobody was cast out.' : 'The council skipped. Nobody was cast out.';
    H.phase = 'result'; H.phaseEnd = nowS() + 6; bcast();
  }
  function winCheck() {
    const H = T.H, pr = progress();
    const ta = Object.keys(H.roles).filter(k => H.roles[k] === 'traitor' && H.alive[k]).length;
    const ca = Object.keys(H.roles).filter(k => H.roles[k] === 'crew' && H.alive[k]).length;
    if (pr.n && pr.d >= pr.n) return over('crew', 'Every task is done.');
    if (H.practice) return false;
    if (ta === 0) return over('crew', 'Every traitor has been cast out.');
    if (ta >= ca) return over('traitor', 'The traitors now match the loyal.');
    return false;
  }
  function over(win, why) { const H = T.H; H.phase = 'over'; H.win = win; H.result = why; H.phaseEnd = nowS() + 9; bcast(); return true; }
  function finish(why) {
    const H = T.H; if (!H) return;
    G().peace = H.peace; T.H = null;
    send({ op: 'tstate', s: { on: false, why: why || '' } });
  }
  function hostTick() {
    const H = T.H; if (!H) return;
    const now = nowS();
    Object.keys(H.alive).forEach(pid => { if (H.alive[pid] && !G().players.has(pid)) { H.alive[pid] = false; if (!winCheck()) bcast(); } });
    if (H.phase === 'meeting' && now >= H.phaseEnd) { H.phase = 'vote'; H.phaseEnd = now + H.cfg.vote; bcast(); }
    else if (H.phase === 'vote' && now >= H.phaseEnd) tally();
    else if (H.phase === 'result' && now >= H.phaseEnd) {
      if (!winCheck()) {
        H.phase = 'play'; H.emReady = now + H.cfg.emcd; H.lightsReady = Math.max(H.lightsReady, now + 10);
        Object.keys(H.roles).forEach(pid => { if (H.roles[pid] === 'traitor') { H.lastKill[pid] = now; priv(pid, { op: 'tkcd', ready: H.cfg.killcd }); } });
        bcast();
      }
    } else if (H.phase === 'over' && now >= H.phaseEnd) finish();
    if (H && H.lightsUntil && now > H.lightsUntil && !H.lightsSent) { H.lightsSent = true; bcast(); }
  }
  function hostReq(e) {
    const H = T.H; if (!H || !Net.isHost()) return;
    const by = e.by, now = nowS(), P = G().players;
    switch (e.kind) {
      case 'kill': {
        if (H.phase !== 'play' || H.roles[by] !== 'traitor' || !H.alive[by]) return;
        const v = e.target, a = P.get(by), b = P.get(v);
        if (!H.alive[v] || H.roles[v] === 'traitor' || now < H.lastKill[by] + H.cfg.killcd || !a || !b || a.pos.distanceTo(b.pos) > H.cfg.range + 1) return;
        H.alive[v] = false; H.bodies.push({ pid: v, p: arr(b.pos) }); H.lastKill[by] = now;
        priv(by, { op: 'tkcd', ready: H.cfg.killcd }); priv(v, { op: 'tdied', by: H.cfg.confirm ? '' : '' });
        if (!winCheck()) bcast();
        break;
      }
      case 'task': {
        const L = H.tasks[by]; if (!L || !L[e.i] || L[e.i].d) return;
        if (!H.alive[by] && !H.cfg.ghosts) return;
        L[e.i].d = 1; if (!winCheck()) bcast();
        break;
      }
      case 'report': { if (H.phase !== 'play' || !H.alive[by]) return; const body = H.bodies.find(x => x.pid === e.body); if (body) startMeeting(by, body.pid); break; }
      case 'meeting': if (H.phase !== 'play' || !H.alive[by] || (H.meet[by] || 0) <= 0 || now < H.emReady) return; H.meet[by]--; startMeeting(by, null); break;
      case 'lights': if (H.phase !== 'play' || H.roles[by] !== 'traitor' || !H.alive[by] || !H.cfg.lights || now < H.lightsReady) return;
        H.lightsUntil = now + LIGHTS_SEC; H.lightsReady = now + LIGHTS_CD; H.lightsSent = false; bcast(); break;
      case 'vote': {
        if (H.phase !== 'vote' || !H.alive[by] || H.votes[by] !== undefined) return;
        if (e.target !== 'skip' && !H.alive[e.target]) return;
        H.votes[by] = e.target; bcast();
        if (Object.keys(H.alive).filter(k => H.alive[k]).every(k => H.votes[k] !== undefined)) tally();
        break;
      }
    }
  }
  const req = (kind, o) => send(Object.assign({ op: 'treq', kind, by: Net.pid }, o || {}));

  // ---------------------------------------------------------------- everyone: the round as seen from this machine
  const amAlive = () => !!(T.view && T.view.alive[Net.pid]);
  const isTraitor = () => T.role === 'traitor';
  function seat(pid, s) {
    const ids = Object.keys(s.alive).sort(), i = Math.max(0, ids.indexOf(pid)), a = i / Math.max(1, ids.length) * Math.PI * 2;
    const x = s.center[0] + Math.cos(a) * 4, z = s.center[2] + Math.sin(a) * 4;
    return { pos: new V3(x, ground(x, z, s.center[1]), z), yaw: Math.atan2(s.center[0] - x, s.center[2] - z) };
  }
  function goSeat(s) { const m = me(); if (!m || !s.alive[Net.pid]) return; const st = seat(Net.pid, s); m.pos.copy(st.pos); m.yaw = st.yaw; m.camYaw = st.yaw; if (m.vel) m.vel.set(0, 0, 0); }
  function tint(p, idx) {
    const col = PALETTE[idx] && PALETTE[idx][1]; if (col == null || !p.avatar) return;
    p.avatar.rig.model.traverse(o => { if (!o.isMesh || o.userData.acc) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (m && m.userData && m.userData.dye) { m.color.setRGB(0.92, 0.92, 0.92); m.userData.dye.value.setHex(col); m.userData.dyeAmt.value = 1; }
    }); });
  }
  function untint(p) { if (p.tRing) { p.tRing.parent && p.tRing.parent.remove(p.tRing); dispose(p.tRing); p.tRing = null; } if (p.avatar && p.avatar.look) { p.avatar.lookKey = null; p.avatar.setLook(p.avatar.look); } }
  // armor covers the dyed cloth, so every player also wears their colour as a ring at their feet and a gem overhead
  function colorMark(p, idx) {
    const col = PALETTE[idx] && PALETTE[idx][1]; if (col == null || !p.avatar) return;
    if (p.tRing && p.tRing.userData.col === col) return;
    if (p.tRing) { p.tRing.parent && p.tRing.parent.remove(p.tRing); dispose(p.tRing); }
    const g = new THREE.Group(); g.userData.col = col;
    const ringM = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 32), new THREE.MeshBasicMaterial(add({ color: col, opacity: 0.85, side: THREE.DoubleSide })));
    ringM.rotation.x = -Math.PI / 2; ringM.position.y = 0.05;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); gem.position.y = 2.25;
    g.add(ringM, gem); p.avatar.root.add(g); p.tRing = g;
  }
  function beginView(s) {
    const m = me();
    T.saved = { fog: G().fogMul || 1, speed: m ? m.speedMul || 1 : 1, flying: m ? !!m.flying : false };
    T.marks = {}; T.bodies = {}; T.sent = {}; T.prog = 0; T.progI = -1; T.lastPhase = '';
    if (m && m.form) X.setLocalForm('');
    if (m && m.rat && G().setRat) G().setRat(false);
    goSeat(s);
    show(tHud);
    if (T.role) roleBanner();
  }
  function roleBanner() {
    if (T.view && T.view.practice) { api().areaBanner('PRACTICE ROUND'); msg('Practice: fewer than 3 players, so no traitors. Finish your tasks, try a meeting (N).'); return; }
    api().areaBanner(isTraitor() ? 'YOU ARE A TRAITOR' : 'YOU ARE LOYAL');
    msg(isTraitor() ? `Strike the loyal unseen (X), douse the lights (Z). ${T.mates.length ? 'Your fellow traitors: ' + T.mates.join(', ') + '.' : 'You work alone.'}` : 'Finish your tasks. Find the traitors. Report bodies (B), call the council (N).');
    play(isTraitor() ? 'laugh' : 'bell', null, 0.8);
  }
  function endView(why) {
    const m = me(), s = T.saved || { fog: 1, speed: 1, flying: false };
    G().fogMul = s.fog; if (m) { m.speedMul = s.speed; m.flying = s.flying; m.frozen = false; m.noclip = false; opac(m, 1); }
    G().players.forEach(p => { if (p.avatar) { p.avatar.root.visible = !p.hidden; opac(p, 1); untint(p); } });
    Object.values(T.marks).forEach(o => { o.dead = true; }); Object.values(T.bodies).forEach(o => { o.dead = true; });
    T.marks = {}; T.bodies = {}; T.view = null; T.role = null; T.mates = [];
    [tHud, tProg, tMeet, tOver].forEach(el => show(el, false));
    if (why) msg(why);
    if (G().started && !G().ended && api()) api().lock();
  }
  function onState(s) {
    if (!s.on) { if (T.view) endView(s.why || 'The traitor round is over.'); return; }
    if (T.view && s.seq <= T.view.seq) return;
    const first = !T.view; T.view = s;
    if (first) beginView(s);
    const ph = s.phase;
    if (ph !== T.lastPhase) {
      if (ph === 'meeting' || (ph === 'vote' && T.lastPhase !== 'meeting')) {
        goSeat(s); api().unlock(); play('bell', null, 1); api().areaBanner(s.meetBy && s.meetBy.body ? 'A BODY HAS BEEN FOUND' : 'THE COUNCIL GATHERS');
      }
      if (ph === 'play' && ['result', 'vote', 'meeting'].includes(T.lastPhase)) { show(tMeet, false); if (api()) api().lock(); }
      if (ph === 'over') showOver(s);
      T.lastPhase = ph;
    }
    if (['meeting', 'vote', 'result'].includes(ph)) renderMeeting(s);
    // body markers
    const want = new Set(s.bodies.map(b => b.pid));
    Object.keys(T.bodies).forEach(pid => { if (!want.has(pid)) { T.bodies[pid].dead = true; delete T.bodies[pid]; } });
    s.bodies.forEach(b => { if (!T.bodies[b.pid]) T.bodies[b.pid] = bodyMark(b); });
    if (T.view.lightsLeft > 0 && !T.wasDark && !isTraitor() && amAlive()) msg('The lights gutter out...');
    T.wasDark = T.view.lightsLeft > 0;
  }
  function bodyMark(b) {
    const g = new THREE.Group(), p = vec(b.p); g.position.copy(p);
    const col = PALETTE[(T.view.colors[b.pid]) || 0][1];
    if (HC.assets && HC.assets.bones && W.clone) { const bn = W.clone('bones'); bn.scale.setScalar(1.3); g.add(bn); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; g.add(disc);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 10, 1, true), new THREE.MeshBasicMaterial(add({ color: 0xff3030, opacity: 0.25 }))); beam.position.y = 3; g.add(beam);
    return fx({ obj: g, update(t) { beam.material.opacity = 0.18 + Math.sin(t * 4) * 0.08; } });
  }
  function taskMark(t) {
    const g = new THREE.Group(); g.position.copy(vec(t.p));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 9, 14, 1, true), new THREE.MeshBasicMaterial(add({ color: 0xffd070, opacity: 0.3 }))); beam.position.y = 4.5;
    const base = new THREE.Mesh(new THREE.RingGeometry(TASK_R * 0.8, TASK_R, 40), new THREE.MeshBasicMaterial(add({ color: 0xffd070, opacity: 0.6, side: THREE.DoubleSide }))); base.rotation.x = -Math.PI / 2; base.position.y = 0.08;
    const top = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: glow(), color: 0xffd070 }))); top.scale.setScalar(1.6); top.position.y = 2;
    g.add(beam, base, top);
    return fx({ obj: g, update(tt) { top.position.y = 2 + Math.sin(tt * 2) * 0.2; beam.material.opacity = 0.22 + Math.sin(tt * 3) * 0.08; } });
  }
  function myTasks() { return (T.view && T.view.tasks[Net.pid]) || []; }
  function clientTick(dt) {
    const s = T.view, m = me(); if (!s || !m) return;
    const alive = amAlive(), play_ = s.phase === 'play', canTasks = alive || s.cfg.ghosts;
    // vision, speed, the edge of the play area
    const vis = isTraitor() ? s.cfg.trvis : s.cfg.crewvis, dark = s.lightsLeft > 0 && !isTraitor() && alive && performance.now() / 1000 < (T.lightsEnd || 0);
    G().fogMul = (T.saved ? T.saved.fog : 1) * (alive ? 1 / Math.max(0.25, vis) : 0.7) * (dark ? 4 : 1);
    m.speedMul = s.cfg.speed * (alive ? 1 : 1.4);
    if (!alive && !m.flying) { m.flying = true; m.noclip = true; }
    m.frozen = !play_ && s.phase !== 'over';
    if (alive && play_) {
      const c = vec(s.center), d = m.pos.clone().sub(c).setY(0), lim = s.cfg.radius * 1.25;
      if (d.length() > lim) { d.setLength(lim); m.pos.x = c.x + d.x; m.pos.z = c.z + d.z; if (!T.edgeT || nowS() > T.edgeT) { msg('A wall of mist turns you back.'); T.edgeT = nowS() + 4; } }
    }
    // who you can see: the living don't see ghosts; ghosts see everyone (faded)
    T.colorT -= dt;
    G().players.forEach(p => {
      if (p.local) { opac(p, alive ? 1 : 0.4); return; }
      const pa = s.alive[p.id] !== false;
      p.avatar.root.visible = !p.hidden && (pa || !alive);
      opac(p, pa ? 1 : 0.35);
    });
    if (T.colorT <= 0) { T.colorT = 1; G().players.forEach(p => { if (s.colors[p.id] !== undefined) { tint(p, s.colors[p.id]); colorMark(p, s.colors[p.id]); } }); }
    // task markers (your own, undone)
    const L = myTasks();
    L.forEach((t, i) => { const k = 't' + i; if (t.d || !canTasks) { if (T.marks[k]) { T.marks[k].dead = true; delete T.marks[k]; } } else if (!T.marks[k]) T.marks[k] = taskMark(t); });
    // doing a task: stand in its circle
    let near = -1; if (play_ && canTasks) L.forEach((t, i) => { if (!t.d && !T.sent[i] && near < 0 && m.pos.distanceTo(vec(t.p)) < TASK_R + 0.3) near = i; });
    if (near >= 0) {
      if (T.progI !== near) { T.progI = near; T.prog = 0; }
      T.prog += dt; show(tProg); tProg.querySelector('span').textContent = L[near].n + '...'; tProg.querySelector('i').style.width = Math.min(100, T.prog / TASK_SEC * 100) + '%';
      if (T.prog >= TASK_SEC) { T.sent[near] = true; req('task', { i: near }); play('jingle_win', null, 0.35); msg(`${L[near].n}: done.`); T.prog = 0; T.progI = -1; show(tProg, false); }
    } else { T.progI = -1; T.prog = 0; show(tProg, false); }
    // HUD
    T.lastHud -= dt; if (T.lastHud <= 0) { T.lastHud = 0.2; renderHud(s); }
  }
  function nearestVictim() {
    const s = T.view, m = me(); let best = null, bd = s.cfg.range;
    G().players.forEach(p => { if (p.local || !s.alive[p.id] || T.mates.includes(pname(p.id))) return; const d = p.pos.distanceTo(m.pos); if (d <= bd) { bd = d; best = p; } });
    return best;
  }
  function nearestBody() { const s = T.view, m = me(); let best = null, bd = REPORT_R; s.bodies.forEach(b => { const d = vec(b.p).distanceTo(m.pos); if (d <= bd) { bd = d; best = b; } }); return best; }
  function renderHud(s) {
    const t = nowS(), alive = amAlive(), L = myTasks(), pr = s.progress;
    const roleTxt = s.practice ? '<span style="color:#e0b860">Practice</span>' : isTraitor() ? '<span style="color:#e05050">Traitor</span>' : '<span style="color:#7fb0ff">Loyal</span>';
    const col = pcol(Net.pid);
    let h = `<div class="role">${roleTxt}${alive ? '' : ' <span class="cd">(ghost)</span>'} <span class="sw" style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${hex(col[1])}"></span> <span class="cd">${esc(col[0])}</span></div>`;
    if (isTraitor() && T.mates.length) h += `<div class="cd">Fellow traitors: ${esc(T.mates.join(', '))}</div>`;
    h += `<div>Loyal tasks</div><div class="bar"><i style="width:${pr.n ? pr.d / pr.n * 100 : 0}%"></i></div>`;
    h += `<ul>${L.map(x => `<li class="${x.d ? 'd' : ''}">${esc(x.n)}${isTraitor() ? ' <span class="cd">(pretend)</span>' : ''}</li>`).join('')}</ul>`;
    if (alive && s.phase === 'play') {
      if (isTraitor()) {
        const left = Math.max(0, T.killReady - t), v = nearestVictim();
        h += `<div><span class="k">X</span>Strike <span class="${left ? 'cd' : v ? 'rd' : 'cd'}">${left ? Math.ceil(left) + 's' : v ? esc(v.name) : 'nobody near'}</span></div>`;
        if (s.cfg.lights) h += `<div><span class="k">Z</span>Douse the lights <span class="cd">${s.lightsLeft > 0 ? 'dark' : ''}</span></div>`;
      }
      const b = nearestBody();
      h += `<div><span class="k">B</span>Report body <span class="${b ? 'rd' : 'cd'}">${b ? esc(pname(b.pid)) : '-'}</span></div>`;
      const ml = s.meet[Net.pid] || 0;
      h += `<div><span class="k">N</span>Call the council <span class="cd">${ml} left${s.emLeft > 0 ? '' : ''}</span></div>`;
    }
    if (s.lightsLeft > 0) h += `<div style="color:#e0a050">The lights are out!</div>`;
    tHud.innerHTML = h;
  }
  // ---------------------------------------------------------------- the council (meeting + vote)
  let meetEnd = 0;
  function renderMeeting(s) {
    show(tMeet); meetEnd = nowS() + s.left;
    $('tmTitle').textContent = s.phase === 'result' ? 'The Verdict' : s.meetBy && s.meetBy.body ? 'A Body Has Been Found' : 'The Council';
    $('tmSub').textContent = s.phase === 'result' ? s.result : s.meetBy ? (s.meetBy.body ? `${s.meetBy.by} found ${s.meetBy.body}'s body.` : `${s.meetBy.by} called the council.`) : '';
    const alive = amAlive(), voting = s.phase === 'vote', mine = s.voted[Net.pid];
    const ids = Object.keys(s.alive).sort((a, b) => (s.alive[b] - s.alive[a]) || pname(a).localeCompare(pname(b)));
    const counts = (s.tally && s.tally.counts) || {}, votes = (s.tally && s.tally.votes) || null;
    $('tmList').innerHTML = ids.map(pid => {
      const c = pcol(pid), dead = !s.alive[pid];
      const who = votes ? Object.keys(votes).filter(k => votes[k] === pid).map(k => pname(k)).join(', ') : '';
      return `<div class="pl ${dead ? 'dead' : ''} ${pid === Net.pid ? 'me' : ''}"><span class="sw" style="background:${hex(c[1])}"></span><span class="nm">${esc(pname(pid))}${dead ? ' (dead)' : ''}${s.voted[pid] && !s.tally ? ' &#10003;' : ''}</span>
        ${s.tally ? `<span class="tally">${counts[pid] || 0}${who ? ' - ' + esc(who) : ''}</span>` : voting && alive && !mine && !dead ? `<button data-vote="${esc(pid)}">Vote</button>` : ''}</div>`;
    }).join('');
    $('tmList').querySelectorAll('[data-vote]').forEach(b => b.onclick = () => { req('vote', { target: b.dataset.vote }); b.disabled = true; });
    $('tmSkip').classList.toggle('hidden', !(voting && alive && !mine));
    $('tmSkip').onclick = () => req('vote', { target: 'skip' });
    $('tmTally').textContent = s.tally ? `Skipped: ${counts.skip || 0}` : !alive ? 'Ghosts cannot vote.' : mine ? 'Your vote is in.' : '';
    $('tmSay').disabled = !alive;
  }
  $('tmSend').onclick = () => { const v = $('tmSay').value.trim(); $('tmSay').value = ''; if (v && HC.Access) HC.Access.chat(v.slice(0, 120)); };
  $('tmSay').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('tmSend').click(); };
  function showOver(s) {
    show(tMeet, false); show(tOver);
    const iWon = s.win === (isTraitor() ? 'traitor' : 'crew');
    $('toTitle').textContent = s.win === 'traitor' ? 'THE TRAITORS PREVAIL' : 'THE LOYAL PREVAIL';
    $('toWhy').textContent = s.result + (s.practice ? '' : iWon ? ' You won.' : ' You lost.');
    $('toRoles').innerHTML = Object.keys(s.reveal || {}).map(pid => `<div><span class="sw" style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${hex(pcol(pid)[1])}"></span> ${esc(pname(pid))}: <b style="color:${s.reveal[pid] === 'traitor' ? '#e05050' : '#7fb0ff'}">${s.reveal[pid] === 'traitor' ? 'Traitor' : 'Loyal'}</b></div>`).join('');
    play(iWon || s.practice ? 'jingle_win' : 'jingle_lose', null, 0.9);
    api().unlock();
  }

  // ================================================================ events from the network (and from this machine)
  X.onEvent = function (e) {
    if (!G() || !G().started) return;
    switch (e.op) {
      case 'blue': fxBlue(e); break;
      case 'red': fxRed(e); break;
      case 'redboom': fxRedBoom(e); break;
      case 'pcharge': fxPurpleCharge(e); break;
      case 'pcancel': { const k = 'pc:' + e.by; if (X[k]) { X[k].dead = true; X[k] = null; } const pc = G().players.get(e.by); if (pc && pc.avatar) pc.avatar.pose = null; break; }
      case 'purple': fxPurple(e); break;
      case 'domain': fxDomain(e); break;
      case 'inf': fxInf(e); break;
      case 'tstate': onState(e.s); break;
      case 'treq': hostReq(e); break;
      case 'trole': T.role = e.role; T.mates = e.mates || []; T.killReady = nowS() + (e.killcd || 10); if (T.view) roleBanner(); break;
      case 'tkcd': T.killReady = nowS() + (e.ready || 0); break;
      case 'tdied': api().areaBanner('YOU WERE STRUCK DOWN'); play('screech', null, 1); G().dmgFlash = 1.2; msg(T.view && T.view.cfg.ghosts ? 'You are a ghost now. You can still finish your tasks.' : 'You are a ghost now. Watch, and wait.'); break;
    }
    if (e.op === 'tstate' && e.s && e.s.on && e.s.lightsLeft > 0) T.lightsEnd = nowS() + e.s.lightsLeft;
  };
  // the commands (js/access.js -> AC.apply -> here), run on every machine
  X.adm = function (e, c) {
    switch (e.op) {
      case 'gojo': case 'flight23': case 'locust': if (c.mine) X.setLocalForm(me() && me().form === e.op ? '' : e.op); break;
      case 'unform': if (c.mine) X.setLocalForm(''); break;
      case 'traitor': if (c.host) startMatch(e.a || {}, e.pos, e.by); break;
      case 'traitorend': if (c.host) { if (T.H) finish(`${e.by} ended the traitor round.`); else msg('No traitor round is running.'); } break;
    }
  };

  // ================================================================ keys
  addEventListener('keydown', e => {
    const g = G(), m = me();
    if (!g || !g.started || g.ended || !m || typing() || e.repeat) return;
    if (api().overlayOpen() || !tMeet.classList.contains('hidden')) return;
    if (T.view && T.view.on) {
      const s = T.view, alive = amAlive();
      if (s.phase !== 'play' || !alive) return;
      if (e.code === 'KeyX' && isTraitor()) { if (nowS() < T.killReady) { msg('Not yet.'); return; } const v = nearestVictim(); if (v) req('kill', { target: v.id }); else msg('Nobody close enough.'); }
      if (e.code === 'KeyZ' && isTraitor() && s.cfg.lights) req('lights');
      if (e.code === 'KeyB') { const b = nearestBody(); if (b) req('report', { body: b.pid }); else msg('No body nearby.'); }
      if (e.code === 'KeyN') { if ((s.meet[Net.pid] || 0) <= 0) msg('You have no council calls left.'); else if (s.emLeft > 0 && nowS() < (T.emAt || 0)) msg('The council cannot be called yet.'); else req('meeting'); }
      return;
    }
    if (m.form !== 'gojo') return;
    if (e.code === 'KeyZ') cast('blue');
    if (e.code === 'KeyX') cast('red');
    if (e.code === 'KeyY') cast('domain');
    if (e.code === 'KeyU') toggleInfinity();
    if (e.code === 'KeyT' && !gj.charge && canCast()) { if (nowS() < gj.cd.purple) return; gj.charge = { t0: nowS() }; send({ op: 'pcharge', by: Net.pid }); }
  });
  addEventListener('keyup', e => {
    if (e.code !== 'KeyT' || !gj.charge) return;
    const held = nowS() - gj.charge.t0; gj.charge = null;
    if (held < 1.2 || !canCast()) { send({ op: 'pcancel', by: Net.pid }); return; }
    cast('purple');
  });

  // ================================================================ the frame loop
  let last = performance.now(), hudT = 0;
  function loop() {
    requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
    const g = G(); if (!g || !g.started) return;
    try {
      tickFx(dt);
      g.players.forEach(p => { if (p.formName) animateForm(p, dt); });
      const m = me();
      if (m && m.form === 'gojo') {
        hudT -= dt; if (hudT <= 0) { hudT = 0.25; renderGojoHud(); }
        if (gj.charge && nowS() - gj.charge.t0 > 3) { gj.charge = null; cast('purple'); }       // released by itself at full power
      }
      if (Net.isHost()) { hostTick(); infinityField(dt); }
      if (T.view) {
        clientTick(dt);
        if (!tMeet.classList.contains('hidden')) { const l = Math.max(0, meetEnd - nowS()); $('tmTimer').textContent = T.view.phase === 'meeting' ? `Discussion: ${Math.ceil(l)}s (voting opens after)` : T.view.phase === 'vote' ? `Voting closes in ${Math.ceil(l)}s` : ''; mirrorChat(); }
      }
      if (T.view && T.view.emLeft > 0 && !T.emAt) T.emAt = nowS() + T.view.emLeft;
      if (T.view && T.view.phase !== 'play') T.emAt = 0;
    } catch (err) { console.error('extras', err); }
  }
  let chatN = -1;
  function mirrorChat() {
    const src = $('chatLog'); if (!src || src.children.length === chatN) return; chatN = src.children.length;
    $('tmChat').innerHTML = src.innerHTML; $('tmChat').scrollTop = 1e9;
  }
  requestAnimationFrame(loop);
})();
