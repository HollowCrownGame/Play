// THE HOLLOW CROWN - saved progress and checkpoints.
// Your character's progress is saved with your satchel (the same per-account document, so it follows you to other
// devices with a transfer code): level, Vigor / Endurance / Strength, ashes, relics, extra flasks, the embers you have
// woken, notes read, toys found, and where you respawn. In your own worlds (solo, or hosting) the story is saved too:
// bosses beaten, gates opened. Joining someone else's world uses their story, and never overwrites yours.
// Checkpoints: walking into a new area sets one automatically; /checkpoint plants a banner where you stand. Dying
// brings you back to your last checkpoint or ember, and so does loading the game again.
(function () {
  const V3 = THREE.Vector3;
  const G = () => HC.Game, api = () => HC.Game && HC.Game.api, me = () => (api() ? api().me() : null), W = HC.World, Net = HC.Net;
  const P = HC.Progress = {};
  let saved = null, applied = false, lastSnap = '', saveT = 0, sinceSave = 0;
  const arr = v => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
  // transient world flags never worth saving
  const SKIP_FLAG = /^(intro_|_)/;

  // ---------------------------------------------------------------- what gets saved
  P.snap = function () {
    const m = me(); if (!m || !G().started || !applied) return null;
    const ownWorld = Net.mode !== 'client';
    const flags = ownWorld ? Object.fromEntries(Object.entries(G().flags || {}).filter(([k, v]) => !SKIP_FLAG.test(k) && (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string'))) : (saved && saved.flags) || {};
    return {
      v: 1, level: m.level || 1, vig: m.vig || 0, end: m.end || 0, str: m.str || 0, ash: Math.floor(m.ash || 0),
      relics: [...(m.relics || [])], found: [...(m.found || [])], bonusFlasks: m.bonusFlasks || 0,
      notes: [...(m.notesRead || [])], toys: [...(m.toys || [])], knowName: !!m.knowName,
      spawn: m.spawn ? arr(m.spawn) : null, checkpoint: P.cp ? { p: arr(P.cp.pos), name: P.cp.name } : (saved && saved.checkpoint) || null,
      flags, at: Date.now(),
    };
  };
  P.debug = () => ({ saved, applied });
  P.loaded = function (prog) {
    saved = prog || null;
    // your own world starts from your saved story (a joined world takes the host's - 'welcome' overwrites this)
    if (saved && saved.flags && G() && !G().started && !G().booting && Net.mode !== 'client') G().flags = Object.assign({}, saved.flags);
  };

  // ---------------------------------------------------------------- put the saved character back, once you are in the world
  function apply() {
    const m = me(); applied = true;
    if (!saved && HC.Items && HC.Items.prog) saved = HC.Items.prog;   // (never start blank over a real save)
    if (!saved || HC.Access && HC.Access.guest) return;
    const s = saved;
    m.level = Math.max(1, s.level | 0); m.vig = s.vig | 0; m.end = s.end | 0; m.str = s.str | 0; m.ash = Math.max(0, s.ash | 0);
    m.bonusFlasks = s.bonusFlasks | 0;
    (s.relics || []).forEach(r => m.relics.add(r)); (s.found || []).forEach(f => m.found.add(f));
    (s.notes || []).forEach(n => m.notesRead && m.notesRead.add(n)); (s.toys || []).forEach(t => m.toys && m.toys.add(t));
    if (s.knowName) m.knowName = true;
    api().recalc(); m.hp = m.maxHp; m.st = m.maxSt; m.flasks = m.maxFlasks;
    // back where you left off: your checkpoint (or the ember you last rested at) - in your own world only
    if (Net.mode !== 'client' && s.spawn) {
      const sp = new V3(s.spawn[0], s.spawn[1], s.spawn[2]);
      if (s.checkpoint) { P.cp = { pos: new V3(...s.checkpoint.p), name: s.checkpoint.name }; banner(P.cp.pos); }
      m.spawn = sp.clone();
      if (sp.distanceTo(W.START) > 6) setTimeout(() => { try { api().respawnAt(sp, m.yaw); api().message(`Welcome back. Level ${m.level}, ${m.ash} ashes. You wake at ${P.cp && P.cp.pos.distanceTo(sp) < 1 ? 'your checkpoint' : 'the last ember you rested at'}.`); } catch (e) { } }, 400);
      else api().message(`Welcome back. Level ${m.level}, ${m.ash} ashes.`);
    } else api().message(`Welcome back. Level ${m.level}, ${m.ash} ashes.`);
    lastSnap = JSON.stringify(stripAt(P.snap()));
  }
  const stripAt = s => s && Object.assign({}, s, { at: 0 });

  // ---------------------------------------------------------------- saving: whenever something that matters changes (and every 20 s)
  const tiny = document.createElement('div');
  tiny.style.cssText = "position:fixed;right:16px;bottom:96px;z-index:6;font:12px 'Cinzel',serif;color:#c9b88a;text-shadow:0 1px 2px #000;opacity:0;transition:opacity .4s;pointer-events:none";
  tiny.textContent = 'Saved'; document.body.appendChild(tiny);
  function save(why) {
    if (!HC.Items || HC.Access && HC.Access.guest) return;
    HC.Items.save(); sinceSave = 0;
    tiny.style.opacity = 0.9; clearTimeout(saveT); saveT = setTimeout(() => { tiny.style.opacity = 0; }, 1400);
  }
  P.saveNow = save;
  let checkT = 0;
  function tickSave(dt) {
    sinceSave += dt; checkT -= dt; if (checkT > 0) return; checkT = 1.5;
    const s = JSON.stringify(stripAt(P.snap()));
    if (s !== lastSnap && sinceSave > 3) { lastSnap = s; save('changed'); }
    else if (sinceSave > 20) save('timer');
  }

  // ---------------------------------------------------------------- checkpoints
  const safeHere = m => !m.downed && !m.dead && !m.driving && !G().activeBoss && !(m.flying) && (m.airOff || 0) < 0.3 &&
    (m.pos.x > 1500 || W.heightAt(m.pos.x, m.pos.z) > W.waterAt(m.pos.x, m.pos.z));
  const enemiesNear = (m, r) => [...G().enemies.values()].some(e => e.alive && e.type !== 'watcher' && e.root.visible && e.pos.distanceTo(m.pos) < r);
  let flag = null;
  function banner(pos) {
    if (flag) { HC.scene.remove(flag); flag = null; }
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.8 })); pole.position.y = 1.2;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9, 6, 6), new THREE.MeshStandardMaterial({ color: 0xc9a35a, emissive: 0x3a2808, roughness: 0.9, side: THREE.DoubleSide })); cloth.position.set(0.37, 1.9, 0);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffc860, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(0.6); glow.position.y = 2.45;
    g.add(pole, cloth, glow); g.position.copy(pos); g.userData.cloth = cloth;
    HC.scene.add(g); flag = g;
  }
  function setCheckpoint(m, name, manual) {
    const pos = m.pos.clone();
    P.cp = { pos, name }; m.spawn = pos.clone();
    if (manual) banner(pos);
    try { HC.Audio.play('shrine', pos, manual ? 0.7 : 0.35); } catch (e) { }
    api().areaBanner && manual ? api().message(`Checkpoint set${name ? ': ' + name : ''}. You will come back here if you fall.`) : api().floatText(`Checkpoint: ${name}`);
    save('checkpoint');
  }
  // /checkpoint (js/access.js free command)
  P.manualCheckpoint = function () {
    const m = me(); if (!m || !G().started) return 'Start a journey first.';
    if (!safeHere(m)) return 'You cannot set a checkpoint here (in the air, in water, driving, fallen, or in a boss fight).';
    if (enemiesNear(m, 15)) return 'Not with enemies this close.';
    if ((P.cpT || 0) > performance.now()) return `Wait ${Math.ceil((P.cpT - performance.now()) / 1000)} s.`;
    P.cpT = performance.now() + 30000;
    setCheckpoint(m, (W.areaName && W.areaName(m.zone)) || 'here', true);
    return null;
  };
  // automatic: the first safe moment after you walk into an area you haven't been in yet this journey
  const seenZones = new Set(); let lastZone = null, autoT = 0;
  function tickAuto(dt) {
    const m = me(); autoT -= dt;
    if (m.zone !== lastZone) { lastZone = m.zone; P.pendingZone = seenZones.has(m.zone) ? null : m.zone; }
    if (!P.pendingZone || autoT > 0) return;
    if (!safeHere(m) || enemiesNear(m, 12) || (m.avatar.speed || 0) < 0.3) return;
    seenZones.add(P.pendingZone); P.pendingZone = null; autoT = 8;
    if (seenZones.size === 1) return;                                   // (the area you start in doesn't count)
    setCheckpoint(m, (W.areaName && W.areaName(m.zone)) || m.zone, false);
  }

  // ---------------------------------------------------------------- frame loop
  let last = performance.now();
  (function loop() {
    requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
    const g = G(); if (!g || !g.started || !me()) return;
    try {
      if (!applied) apply();
      tickSave(dt); tickAuto(dt);
      if (flag) { const c = flag.userData.cloth; c.rotation.y = Math.sin(t / 700) * 0.25; }
    } catch (e) { console.error('progress', e); }
  })();
  addEventListener('beforeunload', () => { try { if (applied) HC.Items && HC.Items.save(); } catch (e) { } });
  // the satchel can finish loading before this file has even run (the account check resolves while the page is
  // still reading its scripts): pick up whatever it already loaded, now and once more a moment later
  if (HC.Items && HC.Items.loaded && !saved) P.loaded(HC.Items.prog);
  setTimeout(() => { if (HC.Items && HC.Items.loaded && !saved && !applied) P.loaded(HC.Items.prog); }, 0);
})();
