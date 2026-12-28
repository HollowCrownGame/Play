// THE HOLLOW CROWN - audio: studio-recorded CC0 / CC-BY samples (Still North Media, Little Robot Sound Factory,
// Michel Baradari, Matthew Pablo, Kenney, OpenGameArt; full credits in README) played spatially with
// random variants & pitch jitter, ambience/music beds that crossfade by zone, procedural fallbacks.
(function () {
  const A = HC.Audio = {};
  let ctx, master, comp, revSend, noiseBuf, sfxBus, musBus, ambBus, uiBus, duckG, muffle, ready = false, voices = 0;
  const LP = { x: 0, y: 0, z: 0 };
  const buffers = {}, beds = {};
  const vol = { master: 0.9, music: 0.55, sfx: 1.0 };

  A.init = function () {
    if (ctx) return;
    // phones / Chromebooks / low-RAM devices: run audio at 22 kHz - decoded sound takes half the memory
    const AC = window.AudioContext || window.webkitAudioContext;
    // (not on iPhone/iPad: a non-native sample rate can leave Safari's audio silent)
    try { ctx = HC.lowMem && !HC.isWebKit ? new AC({ sampleRate: 22050 }) : new AC(); } catch (e) { ctx = new AC(); }
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = vol.master;
    sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; musBus = ctx.createGain(); musBus.gain.value = vol.music;
    duckG = ctx.createGain(); ambBus = ctx.createGain(); uiBus = ctx.createGain(); muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.Q.value = 0.4;
    sfxBus.connect(master); musBus.connect(duckG); ambBus.connect(duckG); duckG.connect(master); uiBus.connect(comp);
    ambBus.gain.value = vol.sfx; uiBus.gain.value = vol.master * vol.sfx * 0.55;
    master.connect(muffle); muffle.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    revSend = ctx.createGain(); revSend.gain.value = 0.3;
    setSpace('open', true);
    ready = true;
    decodeAll();
  };
  // ---- the sound of a place: every kind of space gets its own echo, built once and crossfaded as you walk between them
  // [length s, how fast highs die, first echo s, early reflections, level]
  const SPACES = { open: [1.6, 1800, 0.06, 3, 0.16], woods: [1.1, 1300, 0.02, 12, 0.22], court: [2.6, 2600, 0.045, 7, 0.34], crypt: [2.0, 2300, 0.008, 14, 0.5], hall: [6.0, 2100, 0.03, 9, 0.62], cavern: [4.6, 1200, 0.05, 6, 0.6] };
  const spaces = {}; let space = null;
  function impulse([len, damp, pre, early]) {
    const R = ctx.sampleRate, n = Math.floor(R * len), ir = ctx.createBuffer(2, n, R), p = Math.floor(pre * R); let seed = 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0, e = 0;
      for (let i = p; i < n; i++) { const t = (i - p) / R, k = Math.exp(-6.9 * t / len), a = 1 - Math.exp(-6.283 * (300 + damp * 2.2 * Math.exp(-t * 4 / len)) / R); lp += (rnd() - lp) * a; const v = lp / Math.sqrt(a) * k * Math.min(1, t * 60); d[i] = v; e += v * v; }
      const g = 1 / Math.sqrt(e); for (let i = p; i < n; i++) d[i] *= g;
      for (let k = 0; k < early; k++) { const i = p + Math.floor((0.004 + Math.abs(rnd()) * 0.075) * R); if (i < n) d[i] += rnd() * 0.22; }
    }
    return ir;
  }
  function setSpace(name, now) {
    if (space === name || !SPACES[name]) return; space = name;
    if (!spaces[name]) { const c = ctx.createConvolver(), g = ctx.createGain(); c.normalize = false; c.buffer = impulse(SPACES[name]); g.gain.value = 0; c.connect(g); g.connect(sfxBus); spaces[name] = { c, g }; }
    const t = ctx.currentTime;
    Object.entries(spaces).forEach(([k, s]) => {
      clearTimeout(s.off);
      if (k === name) { revSend.connect(s.c); if (now) s.g.gain.value = SPACES[k][4]; else s.g.gain.setTargetAtTime(SPACES[k][4], t, 0.7); }
      else { s.g.gain.setTargetAtTime(0, t, 0.7); s.off = setTimeout(() => { try { revSend.disconnect(s.c); } catch (e) { } }, 5000); }   // silent echoes cost nothing
    });
  }
  A.resume = () => { if (ctx && !A.paused && ctx.state !== 'running') ctx.resume(); };
  // pause menu / reading / dialogue in a solo journey: every sound, music and ambience stops exactly where it is
  A.paused = false;
  A.setPaused = function (p) {
    if (A.paused === !!p) return; A.paused = !!p;
    if (!ctx) return;
    if (p) ctx.suspend(); else ctx.resume();
  };

  // ---- iPhone / iPad: Safari keeps Web Audio silent until a tap resumes it, and the ring/silent switch mutes it
  // unless the page's audio session is "playback" (iOS 16.4+), or an <audio> element has played (older iOS).
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  function silentWav() {
    const n = 2205, b = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, 22050, true); b.setUint32(28, 44100, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  let unlocked = false;
  function unlock() {
    if (ctx && !A.paused && ctx.state !== 'running') ctx.resume();
    if (unlocked) return; unlocked = true;
    try { const el = new Audio(silentWav()); el.setAttribute('playsinline', ''); const p = el.play(); if (p && p.catch) p.catch(() => { unlocked = false; }); } catch (e) { unlocked = false; }
  }
  ['touchend', 'pointerup', 'click', 'keydown'].forEach(t => addEventListener(t, unlock, { capture: true, passive: true }));
  // coming back to the tab (iOS suspends audio in the background)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && !A.paused && ctx.state !== 'running') ctx.resume(); });
  // Settings -> "Test sound": a plain beep (proves the audio output works) then a sword swing (proves the
  // sound files decode), with a status line the player can report back.
  A.test = function () {
    if (!ctx) A.init();
    unlock(); A.resume();
    const t = ctx.currentTime + 0.05, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 660; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.4);
    setTimeout(() => A.play('swing', null, 1, { rev: 0 }), 600);
    return new Promise(res => setTimeout(() => {
      const s = A.stats();
      res(`audio: ${ctx.state} @ ${ctx.sampleRate} Hz · sounds decoded: ${s.decoded} (failed ${decodeFails}) · ${HC.isWebKit ? 'Safari/iOS' : 'other browser'}${navigator.audioSession ? ' · session ' + navigator.audioSession.type : ''}`);
    }, 900));
  };
  A.stats = () => ({ state: ctx && ctx.state, events: Object.keys(buffers).length, decoded: Object.values(buffers).reduce((s, l) => s + l.length, 0), beds: Object.keys(beds) });
  A.setVolumes = function (v) {
    Object.assign(vol, v);
    if (!ready) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(vol.master, t, 0.1); musBus.gain.setTargetAtTime(vol.music, t, 0.1); sfxBus.gain.setTargetAtTime(vol.sfx, t, 0.1);
    ambBus.gain.setTargetAtTime(vol.sfx, t, 0.1); uiBus.gain.setTargetAtTime(vol.master * vol.sfx * 0.55, t, 0.1);
  };
  A.master = v => { if (ready) master.gain.setTargetAtTime(v * vol.master, ctx.currentTime, 0.8); };

  // Short effects are decoded up front, a few at a time. Ambience/music beds (minutes long - hundreds of MB once
  // decoded) are only decoded while they are actually wanted, and released again after they fade out.
  const isBed = ev => /^(amb|mus)_/.test(ev);
  const toBytes = uri => { const bin = atob(uri.slice(uri.indexOf(',') + 1)), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); return arr.buffer; };
  let decodeFails = 0;
  const decode = uri => new Promise(res => {
    let done = false; const ok = b => { if (!done) { done = true; res(b); } }, bad = () => { if (!done) { done = true; decodeFails++; res(null); } };
    try { const p = ctx.decodeAudioData(toBytes(uri), ok, bad); if (p && p.catch) p.catch(bad); } catch (e) { bad(); }
  });
  async function decodeAll() {
    const lib = window.HC_SFX || {};
    for (const [ev, list] of Object.entries(lib).sort((a, b) => /^ui_/.test(b[0]) - /^ui_/.test(a[0]))) {   // the menu's own sounds first
      if (isBed(ev)) continue;
      buffers[ev] = [];
      for (const uri of list) { const b = await decode(uri); if (b) buffers[ev].push(b); }
    }
  }
  const bedLoading = {};
  function loadBed(ev) {
    if (buffers[ev] || bedLoading[ev]) return;
    const uri = ((window.HC_SFX || {})[ev] || [])[0]; if (!uri) return;
    bedLoading[ev] = true;
    decode(uri).then(b => { delete bedLoading[ev]; if (b) { buffers[ev] = [b]; refreshBeds(); } });
  }

  A.setListener = function (p, f) {
    if (!ready) return;
    LP.x = p.x; LP.y = p.y; LP.z = p.z;
    const L = ctx.listener, t = ctx.currentTime;
    if (L.positionX) {
      L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t);
      L.forwardX.setValueAtTime(f.x, t); L.forwardY.setValueAtTime(f.y, t); L.forwardZ.setValueAtTime(f.z, t);
      L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t);
    } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  };
  A.setReverb = v => { if (ready) revSend.gain.setTargetAtTime(v, ctx.currentTime, 0.5); };

  function out(pos, v = 1, rev = 1) {
    const g = ctx.createGain(); g.gain.value = v;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = 1.1; p.maxDistance = 300;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      // air swallows the highs of far-off sounds, and stone between you and a sound swallows most of it
      const dist = Math.hypot(pos.x - LP.x, pos.y - LP.y, pos.z - LP.z), W = HC.World;
      const wall = dist > 3 && LP.x > 1500 && pos.x > 1500 && W && W.rayFree && W.rayFree({ x: LP.x, y: 1.5, z: LP.z }, { x: pos.x, y: 1.5, z: pos.z }) < 1;
      let src = g;
      if (dist > 9 || wall) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = Math.max(320, 19000 * Math.exp(-dist / 34)) * (wall ? 0.16 : 1) + 160; g.connect(f); src = f; if (wall) g.gain.value = v * 0.62; }
      src.connect(p); p.connect(sfxBus);
      if (rev) { const s = ctx.createGain(); s.gain.value = rev * Math.min(1.9, 0.75 + dist / 32) * (wall ? 1.3 : 1); src.connect(s); s.connect(revSend); }   // far away you hear the room, not the thing
    } else {
      g.connect(sfxBus);
      if (rev) { const s = ctx.createGain(); s.gain.value = rev * 0.5; g.connect(s); s.connect(revSend); }
    }
    return g;
  }
  // the loudest 10 ms of a buffer (seconds from its start), measured once
  function peakOf(b) {
    if (b._pk !== undefined) return b._pk;
    const d = b.getChannelData(0), w = Math.max(1, Math.round(b.sampleRate * 0.01)), n = Math.min(d.length, b.sampleRate * 1.5);
    let best = 0, at = 0;
    for (let i = 0; i < n; i += w) { let e = 0; for (let j = i; j < Math.min(n, i + w); j++) e += d[j] * d[j]; if (e > best) { best = e; at = i; } }
    return (b._pk = at / b.sampleRate);
  }
  // align: the sample's peak plays exactly A.LEAD seconds after t (whichever variant is picked), so a swing's
  // "whoosh" lands on the animation's impact frame instead of drifting early or late
  A.LEAD = 0.06;
  function sample(ev, dest, t, rate = 1, gain = 1, align = false) {
    const list = buffers[ev]; if (!list || !list.length) return false;
    if (voices > 60) return false;                                  // a crowded fight: past this, extra sounds are only mud
    let k = Math.floor(Math.random() * list.length); if (k === list.last && list.length > 1) k = (k + 1) % list.length; list.last = k;   // never the same take twice running
    const s = ctx.createBufferSource(); s.buffer = list[k]; voices++; s.onended = () => { voices--; };
    const r = s.playbackRate.value = rate * (0.92 + Math.random() * 0.16);
    const g = ctx.createGain(); g.gain.value = gain; s.connect(g); g.connect(dest);
    if (!align) { s.start(t); return true; }
    const lead = align === true ? A.LEAD : align;
    let off = peakOf(s.buffer) - lead * r, st = t;
    if (off < 0) { st = t - off / r; off = 0; }
    st = Math.max(ctx.currentTime, st);
    if (off > 0) { g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(gain, st + 0.012); }   // no click when skipping in
    s.start(st, off);
    return true;
  }

  // ---- procedural fallbacks / layers
  function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  function noise(dest, t, dur, type, f0, f1, q = 1, peak = 0.5, a = 0.005) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); env(g, t, a, peak, dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + a + 0.05);
  }
  function tone(dest, t, dur, type, f0, f1, peak = 0.3, a = 0.005) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); env(g, t, a, peak, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + a + 0.05); return o;
  }
  const PROC = {
    bell(d, t) { const f0 = 146; [[0.5, 1, 9], [1, 0.8, 7], [1.19, 0.5, 5], [1.5, 0.45, 4.5], [2, 0.4, 4], [2.51, 0.25, 3], [2.66, 0.25, 3], [3.01, 0.15, 2.5], [4.1, 0.1, 2]].forEach(([r, a, dur]) => tone(d, t, dur, 'sine', f0 * r, 0, a * 0.35, 0.003)); },
    ping(d, t) { tone(d, t, 0.7, 'sine', 1320, 0, 0.25); tone(d, t + 0.09, 0.8, 'sine', 1760, 0, 0.18); },
    shrine(d, t) { [220, 277, 330, 440].forEach((f, i) => tone(d, t + i * 0.05, 3.5, 'triangle', f, 0, 0.07, 0.6)); },
    death(d, t) { tone(d, t, 4, 'sawtooth', 110, 30, 0.18, 0.5); noise(d, t, 3, 'lowpass', 500, 60, 1, 0.3, 0.3); },
    rumble(d, t) { noise(d, t, 2.2, 'lowpass', 220, 80, 1, 0.6, 0.2); },
    sub(d, t) { tone(d, t, 1.0, 'sine', 70, 28, 0.7); },
    splash(d, t) { noise(d, t + 0.02, 0.15, 'highpass', 2500, 0, 0.5, 0.08); },
    // body of air moved by a blade / body: band-passed noise sweeping down, attack ramped so it "rushes" in
    whoosh(d, t, dur = 0.28, f0 = 1800, f1 = 420, peak = 0.35) { noise(d, t, dur, 'bandpass', f0, f1, 1.4, peak, dur * 0.35); },
    thud(d, t, peak = 0.5) { tone(d, t, 0.22, 'sine', 95, 38, peak, 0.004); noise(d, t, 0.12, 'lowpass', 600, 120, 0.8, peak * 0.5, 0.003); },
  };
  // game event -> recorded sample (+ optional procedural layer)
  const MAP = {
    step: o => o.surface === 'grass' ? 'step_grass' : o.surface === 'stone' ? 'step_stone' : o.surface === 'gravel' && buffers.step_gravel ? 'step_gravel' : 'step',
    swing: 'swing', heavySwing: 'swing_heavy', hit: 'hit', hit_heavy: 'hit_heavy', hit_armor: 'hit_armor', clang: 'clang', hurt: 'hurt', roll: 'roll',
    screech: 'screech', growl: 'growl', snarl: 'snarl', gurgle: 'gurgle', edeath: 'edeath', moan: 'moan', whisper: 'whisper',
    roar: 'roar', boss_idle: 'boss_idle', boom: 'boom', door: 'door', gate: 'gate', creak: 'creak', crow: 'creak', pickup: 'pickup',
    page: 'page', flask: 'flask', knock: 'knock', fire: 'fire', drip: 'drip', stone: 'hit_stone',
  };
  // newer recorded events play their own sample of the same name
  ['bow_draw', 'bow_shoot', 'bow_nock', 'xbow_shoot', 'xbow_reload', 'arrow_fly', 'arrow_hit', 'arrow_thunk', 'draw_blade', 'draw_dagger', 'sheath',
    'swing_dagger', 'swing_spear', 'swing_axe', 'parry', 'hit_plate', 'chop', 'spell', 'glass', 'inv_open', 'coins', 'jingle_rare', 'jingle_win', 'jingle_lose',
    'ui_click', 'equip_cloth', 'equip_metal', 'drop_item', 'laugh', 'goblin',
    'step_water', 'door_shut', 'metal_far', 'howl', 'scream_far', 'breath', 'stinger', 'thunder', 'heart', 'riser', 'knell', 'crit', 'holy'].forEach(n => { MAP[n] = n; });
  const RATE = { crow: 1.4, stone: 0.7 };
  const IMPACT = new Set(['hit', 'hit_heavy', 'hit_armor', 'hit_plate', 'chop', 'clang', 'arrow_hit', 'arrow_thunk', 'stone', 'parry']);
  const LAYER = { bell: ['bell'], ping: ['ping'], shrine: ['shrine'], death: ['death'], gate: ['rumble'], boom: ['sub'], roar: ['sub'] };

  A.play = function (name, pos, v = 1, opts = {}) {
    if (!ready) return;
    const d = out(pos, v, opts.rev === undefined ? 1 : opts.rev), t = ctx.currentTime + (opts.delay || 0);
    let ev = MAP[name]; if (typeof ev === 'function') ev = ev(opts);
    // impacts land the instant the blow connects (some recordings have a lead-in before the crack)
    if (ev) sample(ev, d, t, (RATE[name] || 1) * (opts.rate || 1), 1, IMPACT.has(name) ? 0.012 : false);
    if (name === 'step' && opts.armor) sample('step_armor', d, t, opts.rate || 1, 0.55);
    if (name === 'roll') sample('step', d, t + 0.18, 0.75, 0.9);
    // ---- player actions: several layers so they read clearly over combat
    if (name === 'attack') {          // light combo hit; opts.combo 0..2 gets a little bigger each step
      // every layer peaks at t + LEAD: the moment the blade passes through (the caller times t from the clip)
      const c = opts.combo || 0, wd = 0.22 + c * 0.05;
      sample(opts.swing || 'swing', d, t, 1.05 - c * 0.06, 1.45 + c * 0.15, true);
      sample('equip_cloth', d, Math.max(ctx.currentTime, t - 0.08), 1.25, 0.35);   // the body moving into the cut
      PROC.whoosh(d, Math.max(ctx.currentTime, t + A.LEAD - wd * 0.35), wd, 2200, 520, 0.22 + c * 0.06);
      if (opts.armor) sample('step_armor', d, Math.max(ctx.currentTime, t - 0.12), 1.1, 0.35);
    }
    if (name === 'heavyAttack') {     // wind-up rattle, then a deep slow cut
      if (opts.armor !== false) sample('step_armor', d, Math.max(ctx.currentTime, t - 0.22), 0.9, 0.45);
      sample(opts.swing || 'swing_heavy', d, t, 0.92, 1.6, true);
      sample('equip_cloth', d, Math.max(ctx.currentTime, t - 0.12), 0.95, 0.45);
      PROC.whoosh(d, Math.max(ctx.currentTime, t + A.LEAD - 0.42 * 0.35), 0.42, 1100, 160, 0.42);
    }
    // ---- admin guns: a sharp crack (filtered noise), a low punch, a tail; each kind tuned differently
    if (name === 'gun') {
      const k = opts.kind || 'pistol';
      const P = { pistol: [0.12, 2600, 0.5, 120, 0.5], magnum: [0.22, 1800, 0.75, 80, 0.8], smg: [0.07, 3000, 0.4, 140, 0.35], rifle: [0.11, 2200, 0.55, 100, 0.55],
        minigun: [0.05, 3400, 0.3, 150, 0.3], shotgun: [0.28, 1300, 0.85, 60, 0.95], sniper: [0.35, 2000, 0.9, 55, 1.0], rocket: [0.5, 600, 0.6, 50, 0.7],
        grenade: [0.18, 900, 0.5, 90, 0.4], plasma: [0.15, 0, 0.4, 0, 0] }[k] || [0.12, 2400, 0.5, 110, 0.5];
      const [len, f, crack, low, thump] = P;
      if (k === 'plasma') { tone(d, t, 0.18, 'sawtooth', 1800, 300, 0.18, 0.003); tone(d, t, 0.25, 'sine', 900, 120, 0.2, 0.003); noise(d, t, 0.12, 'bandpass', 4000, 1500, 2, 0.15, 0.002); }
      else if (k === 'rocket') { noise(d, t, 0.9, 'lowpass', 1200, 200, 0.7, 0.5, 0.05); PROC.thud(d, t, 0.6); tone(d, t, 0.6, 'sawtooth', 160, 60, 0.12, 0.05); }
      else {
        noise(d, t, len, 'highpass', f, f * 0.4, 0.8, crack, 0.001);
        noise(d, t, len * 1.6, 'lowpass', 1400, 200, 0.7, crack * 0.7, 0.002);
        if (low) tone(d, t, len * 0.9, 'sine', low * 1.6, low * 0.5, thump * 0.6, 0.002);
        if (k === 'shotgun' || k === 'sniper' || k === 'magnum') sample('boom', d, t, k === 'sniper' ? 1.6 : 1.9, 0.25 * thump);
        if (k === 'shotgun' && !opts.noPump) { sample('clang', d, t + 0.45, 1.6, 0.25); noise(d, t + 0.5, 0.05, 'bandpass', 2500, 0, 2, 0.15, 0.001); }
      }
    }
    if (name === 'gunEmpty') tone(d, t, 0.03, 'square', 2200, 1200, 0.12, 0.001);
    if (name === 'gunReload') {            // mag out, mag in, slide
      const L = opts.len || 1.5;
      noise(d, t + 0.1, 0.05, 'bandpass', 1800, 0, 2, 0.2, 0.001); sample('clang', d, t + 0.12, 2.4, 0.15);
      noise(d, t + L * 0.6, 0.06, 'bandpass', 1500, 0, 2, 0.25, 0.001); sample('clang', d, t + L * 0.62, 2.0, 0.2);
    }
    if (name === 'gunCock') { noise(d, t, 0.05, 'bandpass', 2800, 0, 2, 0.25, 0.001); noise(d, t + 0.09, 0.05, 'bandpass', 2000, 0, 2, 0.25, 0.001); }
    if (name === 'gunSpin') tone(d, t, 0.2, 'sawtooth', 120, 260, 0.06, 0.02);
    // ---- the Lab Rat
    if (name === 'squeak') {          // two or three quick falling chirps
      const n = 2 + Math.floor(Math.random() * 2), f = 2600 + Math.random() * 900;
      for (let i = 0; i < n; i++) tone(d, t + i * 0.09, 0.07, 'sine', f * (1 - i * 0.06), f * 0.7, 0.16, 0.004);
    }
    if (name === 'bite') {            // a hiss in, then the snap of teeth
      noise(d, t, 0.08, 'highpass', 3000, 0, 0.8, 0.12, 0.01);
      sample('hit', d, t + 0.05, 2.2, opts.heavy ? 0.7 : 0.45, 0.012);
      tone(d, t + 0.05, 0.04, 'square', 900, 300, 0.12, 0.002);
    }
    if (name === 'patter') noise(d, t, 0.03, 'bandpass', 2400, 1500, 2, 0.12, 0.002);   // tiny claws on the ground
    if (name === 'horn') {            // the Corolla's two-tone horn
      [[392, 0], [466, 0]].forEach(([f]) => { tone(d, t, 0.55, 'square', f, 0, 0.09, 0.01); tone(d, t, 0.55, 'sawtooth', f * 1.003, 0, 0.05, 0.01); });
    }
    if (name === 'crash') {           // metal, glass and a body thump
      const k = Math.min(1, (opts.force || 8) / 20);
      sample('hit_heavy', d, t, 0.7, 0.8 + k); sample('clang', d, t + 0.02, 0.8, 0.5 + k * 0.6); PROC.thud(d, t, 0.5 + k * 0.4);
      if (k > 0.5) sample('glass', d, t + 0.05, 0.9, 0.6);
    }
    if (name === 'cardoor') { sample('door', d, t, 1.6, 0.7); PROC.thud(d, t + 0.02, 0.35); }
    if (name === 'windup') {          // drawing back for a charged heavy: cloth, gear, a slow rising rush of air
      sample('equip_cloth', d, t, 0.85, 0.7);
      if (opts.armor) sample('step_armor', d, t + 0.05, 0.85, 0.5);
      PROC.whoosh(d, t + 0.05, 0.55, 260, 900, 0.14);
    }
    if (name === 'dodge') {           // cloth + air, body hits the ground, light landing step
      sample('roll', d, t, 1, 1.0);
      PROC.whoosh(d, t, 0.25, 900, 300, 0.2);
      PROC.thud(d, t + 0.2, 0.45); sample('step', d, t + 0.2, 0.7, 1.0);
      sample('step', d, t + 0.5, 0.95, 0.7);
      if (opts.armor) sample('step_armor', d, t + 0.2, 0.85, 0.5);
    }
    if (name === 'shot') {            // bow twang / crossbow clack / staff fire-cast
      if (opts.kind === 'staff') { sample('spell', d, t, opts.heavy ? 0.8 : 1.1, 0.9); sample('fire', d, t, 1.3, opts.heavy ? 0.9 : 0.5); PROC.whoosh(d, t, opts.heavy ? 0.5 : 0.3, 700, 2400, opts.heavy ? 0.4 : 0.28); }
      else if (opts.kind === 'crossbow') { sample('xbow_shoot', d, t, 1, 1.0); PROC.thud(d, t, 0.3); }
      else if (opts.kind === 'javelin') { sample('swing_spear', d, t, 0.85, 1.1, true); PROC.whoosh(d, Math.max(ctx.currentTime, t + A.LEAD - 0.16), 0.45, 1400, 300, 0.4); }
      else if (opts.kind === 'knives') { sample('swing_dagger', d, t, 1.35, 0.9, true); PROC.whoosh(d, Math.max(ctx.currentTime, t + A.LEAD - 0.07), 0.2, 3000, 900, 0.25); }
      else if (opts.kind === 'wand') { sample('spell', d, t, 1.7, 0.7); sample('glass', d, t + 0.02, 2.2, 0.18); }
      else if (opts.kind === 'tome') { sample('spell', d, t, opts.heavy ? 0.55 : 0.75, 1.0); sample('whisper', d, t, 1.2, 0.35); }
      else {
        const cb = opts.kind === 'crossbow';
        PROC.whoosh(d, t + 0.01, 0.26, 3200, 1200, cb ? 0.3 : 0.24);
        PROC.thud(d, t, cb ? 0.4 : 0.22);
        sample(cb ? 'clang' : 'swing', d, t, cb ? 1.8 : 1.5, cb ? 0.25 : 0.55);
      }
    }
    if (name === 'screech' && Math.random() < 0.4) sample('goblin', d, t, 0.8, 0.7);   // more variety for the hollow
    if (name === 'bell') sample('bellhit', d, t, 0.5, 0.6);
    (LAYER[name] || []).forEach(l => PROC[l](d, t));
    if (name === 'step' && opts.wet) { if (!sample('step_water', d, t, 1, opts.wet === true ? 0.8 : 0.5 * opts.wet)) PROC.splash(d, t); }
    if (name === 'parry') { sample('crit', d, t, 1, 0.42); A.duck(0.45, 0.5); }
    if (name === 'shrine') sample('holy', d, t + 0.15, 1, 0.55);
    if (name === 'roar') A.duck(0.5, 1.6);
    if (name === 'stinger' || name === 'knell') A.duck(0.4, 2.5);
  };

  // ---- the car engine: a continuous note whose pitch follows the revs (gear changes drop it), plus tyre squeal
  let eng = null;
  A.engine = function (s) {
    if (!ready) return;
    if (!s || !s.on) { if (eng) { const t = ctx.currentTime; eng.g.gain.setTargetAtTime(0, t, 0.15); eng.sq.gain.setTargetAtTime(0, t, 0.1); const e = eng; eng = null; setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.n.stop(); } catch (x) { } }, 900); } return; }
    if (!eng) {
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.Q.value = 2; g.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfxBus);
      const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1900; nf.Q.value = 3;
      const sq = ctx.createGain(); sq.gain.value = 0; n.connect(nf); nf.connect(sq); sq.connect(sfxBus);
      o1.start(); o2.start(); n.start();
      eng = { o1, o2, f, g, n, sq };
    }
    const t = ctx.currentTime, rpm = Math.max(0.12, Math.min(1, s.rpm)), hz = 28 + rpm * 120;
    eng.o1.frequency.setTargetAtTime(hz, t, 0.05); eng.o2.frequency.setTargetAtTime(hz * 0.5, t, 0.05);
    eng.f.frequency.setTargetAtTime(220 + rpm * 1300 + s.load * 500, t, 0.05);
    eng.g.gain.setTargetAtTime((0.07 + s.load * 0.08 + rpm * 0.05) * (s.vol || 1), t, 0.06);
    eng.sq.gain.setTargetAtTime(Math.min(0.18, Math.max(0, s.slip - 2) * 0.03) * (s.vol || 1), t, 0.05);
  };
  // ---- ambience & music beds: every region has its own weather of sound and its own theme
  const BED_SET = {
    menu: { mus_menu: 0.62 },
    village: { amb_wind: 0.30, amb_dread: 0.12, mus_explore: 0.46 },
    wilds: { amb_wind: 0.22, amb_howl: 0.24, mus_explore: 0.36 },
    forest: { amb_woods: 0.62, amb_forest: 0.10, mus_forest: 0.5 },
    crater: { amb_howl: 0.34, amb_deep: 0.14, mus_nave: 0.26 },
    citadel: { amb_howl: 0.5, mus_citadel: 0.46 },
    catacombs: { amb_crypt: 0.6, amb_dungeon: 0.18, mus_crypt: 0.46 },
    brotherArena: { amb_hell: 0.3, amb_crypt: 0.3 },
    nave: { amb_cave: 0.6, amb_dungeon: 0.2, mus_nave: 0.52 },
    bellArena: { amb_cave: 0.4, amb_hell: 0.22 },
    below: { amb_deep: 0.62, amb_belly: 0.2, mus_under: 0.44 },
    kingArena: { amb_deep: 0.5, amb_hell: 0.3 },
    dungeon: { amb_dungeon: 0.55, mus_under: 0.55 }, arena: { amb_hell: 0.4, amb_dread: 0.15 }, silent: {},
    end_seal: { mus_end: 0.7, amb_wind: 0.12 }, end_destroy: { mus_end: 0.55, amb_howl: 0.3 }, end_crown: { mus_citadel: 0.6, amb_deep: 0.4 },
  };
  // played instead while (or if) the second sound file is not there
  const STAND_IN = { amb_woods: 'amb_forest', amb_howl: 'amb_wind', amb_crypt: 'amb_dungeon', amb_cave: 'amb_dungeon', amb_deep: 'amb_hell', mus_forest: 'mus_explore', mus_citadel: 'mus_explore', mus_nave: 'mus_under', mus_crypt: 'mus_under' };
  const SPACE = { village: 'open', wilds: 'open', forest: 'woods', crater: 'court', citadel: 'court', catacombs: 'crypt', brotherArena: 'cavern', nave: 'hall', bellArena: 'hall', below: 'cavern', kingArena: 'cavern', dungeon: 'crypt', arena: 'cavern' };
  const BOSS_RATE = { sentinel: 0.96, brother: 0.91, corvane: 1, bellbearer: 0.86, king: 0.82, onlooker: 0.78 };   // the same battle hymn, slower and heavier the deeper you go
  let bedZone = 'silent', bossOn = 0, hush = false, rainAmt = 0;
  const has = ev => !!(buffers[ev] || (window.HC_SFX || {})[ev]);
  function bed(ev) {
    if (beds[ev]) return beds[ev];
    const list = buffers[ev]; if (!list || !list.length) { loadBed(ev); return null; }
    const s = ctx.createBufferSource(); s.buffer = list[0]; s.loop = true;
    const g = ctx.createGain(); g.gain.value = 0;
    s.connect(g); g.connect(/^mus_/.test(ev) ? musBus : ambBus); s.start(0, /^mus_(menu|end|boss)/.test(ev) ? 0 : Math.random() * Math.max(0, list[0].duration - 1));
    return (beds[ev] = { s, g });
  }
  function refreshBeds() {
    if (!ready) return;
    const want = {};
    Object.entries(BED_SET[bedZone] || {}).forEach(([ev, v]) => { if (!has(ev)) ev = STAND_IN[ev]; if (ev && has(ev)) want[ev] = Math.max(want[ev] || 0, v); });
    if (bossOn) { Object.keys(want).forEach(k => { if (/^mus_/.test(k)) want[k] = 0; }); want.mus_boss = 0.8; if (bossOn > 1 && has('mus_fury')) want.mus_fury = 0.42; }
    if (rainAmt > 0.02 && has('amb_rain')) want.amb_rain = rainAmt;
    if (hush && !bossOn) Object.keys(want).forEach(k => { want[k] *= /^mus_/.test(k) ? 0.02 : 0.05; });
    const all = new Set([...Object.keys(beds), ...Object.keys(want)]);
    all.forEach(ev => {
      const b = (want[ev] ? bed(ev) : beds[ev]); if (!b) return;
      if (ev === 'mus_boss' && bossOn) { const k = HC.Game && HC.Game.activeBoss; b.s.playbackRate.setTargetAtTime((BOSS_RATE[k] || 1) * (bossOn > 1 ? 1.05 : 1), ctx.currentTime, 1.2); }
      b.g.gain.setTargetAtTime(want[ev] || 0, ctx.currentTime, hush ? 0.9 : bossOn || /^mus_boss|^mus_fury/.test(ev) ? 0.9 : ev === 'amb_rain' ? 1.2 : 2.2);
      if (want[ev]) { clearTimeout(b.drop); b.drop = 0; }
      // once a bed has faded out, stop it and free its decoded audio (it is decoded again if it comes back)
      else if (!b.drop) b.drop = setTimeout(() => { try { b.s.stop(); } catch (e) { } b.s.disconnect(); delete beds[ev]; delete buffers[ev]; }, 14000);
    });
  }
  // the regional music and ambience live in a second file, fetched while you are already playing
  let asked = false;
  A.loadMore = function () {
    if (asked || HC.lowMem || HC.safeLevel) return; asked = true;
    const el = document.createElement('script'); el.src = 'js/sounds2.js?v=20261228a'; el.async = true; el.onerror = () => console.warn('js/sounds2.js is missing: regional music and ambience are off'); document.head.appendChild(el);
  };
  A.more = () => refreshBeds();
  A.setAmbience = function (kind, zone) {
    const z = zone && BED_SET[zone] ? zone : kind;
    if (!ready || bedZone === z || /^end_/.test(bedZone)) return;
    A.loadMore(); bedZone = z; hush = false;
    setSpace(SPACE[z] || 'open'); A.setReverb(1);
    refreshBeds();
  };
  A.menu = on => { if (ready && (bedZone === 'silent' || bedZone === 'menu')) { bedZone = on ? 'menu' : 'silent'; refreshBeds(); } };
  A.ending = kind => { if (!ready) return; bossOn = 0; hush = false; bedZone = BED_SET['end_' + kind] ? 'end_' + kind : 'silent'; refreshBeds(); };
  A.bossMusic = function (on, phase) { if (!ready) return; bossOn = on ? phase || 1 : 0; hush = false; refreshBeds(); };
  A.setRain = v => { if (Math.abs(v - rainAmt) > 0.04 || (v === 0 && rainAmt)) { rainAmt = v; refreshBeds(); } };
  // music and ambience step back for a moment so something important can be heard
  A.duck = function (to, secs) { if (!ready) return; const g = duckG.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.05); g.setTargetAtTime(1, t + secs, 0.9); };
  // near death (or down): the world goes dull, as if under water. f: 0..1
  let muf = 0;
  A.muffle = f => { if (!ready || Math.abs(f - muf) < 0.03) return; muf = f; muffle.frequency.setTargetAtTime(20000 * Math.pow(0.03, f), ctx.currentTime, 0.4); };
  A.ui = function (n, v = 0.6) {
    if (!ready || !ctx || ctx.state !== 'running') return;
    const g = ctx.createGain(); g.gain.value = v; g.connect(uiBus); sample({ hover: 'ui_hover', click: 'ui_tap', confirm: 'ui_confirm', back: 'ui_back', deny: 'ui_deny', toggle: 'ui_toggle', open: 'ui_open', close: 'ui_close' }[n] || n, g, ctx.currentTime, 1, 1);
  };

  // ---- fires you can hear: the nearest few burn as looping sounds that stay in place
  const fires = []; let fireT = 0;
  function tickFires(dt, lp) {
    if ((fireT -= dt) > 0) return; fireT = 0.4;
    const b = buffers.fire && buffers.fire[0], W = HC.World; if (!b || !W || !W.lightSources) return;
    const near = W.lightSources.filter(s => s.fire && Math.abs(s.pos.x - lp.x) < 18 && Math.abs(s.pos.z - lp.z) < 18).map(s => [s.pos.distanceTo(lp), s]).filter(a => a[0] < 18).sort((a, c) => a[0] - c[0]).slice(0, 3).map(a => a[1]);
    for (let i = fires.length - 1; i >= 0; i--) if (!near.includes(fires[i].src)) { const f = fires.splice(i, 1)[0]; f.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => { try { f.s.stop(); } catch (e) { } f.p.disconnect(); }, 1500); }
    near.forEach(src => {
      if (fires.some(f => f.src === src)) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createPanner(); s.buffer = b; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.3; g.gain.value = 0; g.gain.setTargetAtTime(0.5, ctx.currentTime, 0.5);
      p.panningModel = 'equalpower'; p.distanceModel = 'exponential'; p.refDistance = 1.6; p.rolloffFactor = 1.35; if (p.positionX) { p.positionX.value = src.pos.x; p.positionY.value = src.pos.y; p.positionZ.value = src.pos.z; } else p.setPosition(src.pos.x, src.pos.y, src.pos.z);
      s.connect(g); g.connect(p); p.connect(sfxBus); s.start(0, Math.random() * b.duration); fires.push({ src, s, g, p });
    });
  }

  // ---- the things you half hear: each region's own details, never the same one twice in a row
  // [sound, loudness, nearest m, farthest m, weight, options]
  const DETAIL = {
    village: [['creak', 0.5, 8, 24, 4, { house: true }], ['knock', 0.45, 0, 0, 2, { house: true }], ['door_shut', 0.7, 0, 0, 2, { house: true }], ['step', 0.7, 0, 0, 2, { house: true, walk: 5, surface: 'stone' }], ['drip', 0.35, 5, 14, 2], ['breath', 0.3, 7, 12, 0.5]],
    wilds: [['howl', 0.8, 60, 110, 1.4], ['creak', 0.35, 14, 30, 2], ['metal_far', 0.5, 40, 80, 1], ['moan', 0.5, 45, 80, 1]],
    forest: [['creak', 0.45, 10, 32, 4, { rate: 0.7 }], ['chop', 0.35, 14, 34, 2.5, { rate: 1.5 }], ['howl', 0.6, 50, 100, 1], ['step', 0.9, 10, 18, 2, { walk: 4, surface: 'grass' }], ['whisper', 0.35, 7, 16, 1], ['breath', 0.35, 6, 10, 0.8], ['goblin', 0.25, 30, 55, 0.7, { rate: 0.6 }]],
    crater: [['drip', 0.4, 6, 18, 2], ['bell', 0.10, 50, 60, 0.6], ['stone', 0.45, 18, 40, 2], ['moan', 0.5, 30, 60, 1]],
    citadel: [['metal_far', 0.7, 20, 55, 3], ['step', 0.9, 16, 30, 2, { walk: 6, surface: 'stone', armor: true, rate: 0.85 }], ['gate', 0.25, 30, 60, 1], ['stone', 0.5, 14, 36, 2, { rate: 0.6 }], ['creak', 0.4, 14, 30, 1.5]],
    catacombs: [['drip', 0.55, 5, 18, 5], ['stone', 0.4, 10, 26, 2, { rate: 0.7 }], ['scream_far', 0.45, 30, 55, 0.5], ['whisper', 0.4, 6, 14, 1], ['knock', 0.45, 7, 18, 1], ['breath', 0.4, 5, 9, 0.7]],
    nave: [['drip', 0.6, 6, 28, 5], ['knell', 0.35, 40, 60, 0.9], ['moan', 0.35, 26, 50, 1], ['door_shut', 0.6, 24, 45, 1], ['step', 0.9, 18, 32, 1.2, { walk: 6, surface: 'stone' }]],
    below: [['stone', 0.5, 12, 34, 3, { rate: 0.5 }], ['metal_far', 0.6, 20, 50, 2, { rate: 0.6 }], ['scream_far', 0.5, 30, 60, 0.8], ['boss_idle', 0.3, 45, 70, 1, { rate: 0.6 }], ['whisper', 0.45, 5, 12, 1.4], ['drip', 0.4, 6, 18, 2]],
  };
  let detailT = 4, lastDetail = null, hushT = 70 + Math.random() * 60, hushLeft = 0;
  A.update = function (dt, lp) {
    if (!ready) return;
    tickFires(dt, lp);
    const G = HC.Game, X = HC.Gfx, me = G && G.api && G.api.me && G.api.me();
    if (X && X.weather) { const under = lp.x > 1500; A.setRain((X.weather.snow ? 0 : Math.max(0, X.weather.rain - 0.03)) * (under ? 0.06 : 0.75)); }
    if (me) A.muffle(me.downed ? 0.75 : Math.max(0, 0.22 - me.hp / (me.maxHp || 1)) * 2.6);
    // once in a while everything simply stops
    if (hush) { if ((hushLeft -= dt) <= 0) { hush = false; refreshBeds(); } }
    else if (!bossOn && (hushT -= dt) <= 0) {
      hushT = 110 + Math.random() * 130;
      if (/forest|catacombs|below|nave/.test(bedZone)) { hush = true; hushLeft = 8 + Math.random() * 6; refreshBeds(); detailT = hushLeft * (0.55 + Math.random() * 0.4); }
    }
    if ((detailT -= dt) > 0 || bossOn) return;
    detailT = 6 + Math.random() * 13;
    const list = DETAIL[bedZone]; if (!list) return;
    let pick = null; for (let k = 0; k < 4 && (!pick || pick === lastDetail); k++) { let r = Math.random() * list.reduce((s, d) => s + d[4], 0); pick = list.find(d => (r -= d[4]) <= 0) || list[0]; } lastDetail = pick;
    const [n, v, near, far, , o = {}] = pick; let a = Math.random() * Math.PI * 2, r = near + Math.random() * (far - near), p = { x: lp.x + Math.cos(a) * r, y: lp.y + (n === 'step' ? 0 : 1.5), z: lp.z + Math.sin(a) * r };
    if (o.house) {                              // from inside one of the empty houses nearby
      const hs = (HC.World.houses || []).filter(h => h.position.distanceTo(lp) < 38); if (!hs.length) return;
      const h = hs[Math.floor(Math.random() * hs.length)]; p = { x: h.position.x, y: h.position.y + (o.walk ? 3.6 : 1.5), z: h.position.z };
    }
    if (o.walk) { a += 1.57; for (let i = 0; i < o.walk; i++) A.play(n, { x: p.x + Math.cos(a) * i * 0.7, y: p.y, z: p.z + Math.sin(a) * i * 0.7 }, v * (o.house ? 0.8 : 1), Object.assign({}, o, { delay: i * 0.55 + Math.random() * 0.05, rev: 1 })); }
    else A.play(n, p, v, Object.assign({ rev: 1.2 }, o));
  };
})();
