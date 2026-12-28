// THE HOLLOW CROWN - quality of life:
//   F1  help: every key (and the extras' keys) + QOL switches, remembered in this browser
//   F2  screenshot (downloads a PNG)          O   auto-run (W, S or O stops it)
//   chat: Up / Down recall what you typed, Tab completes /commands and player names
//   damage numbers, health bars over enemies you hit, a heartbeat + red edge when you are low, a clock + coordinates
(function () {
  const $ = id => document.getElementById(id);
  const G = () => HC.Game, api = () => HC.Game && HC.Game.api, me = () => (api() ? api().me() : null);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const Q = HC.QOL = {};
  const KEY = 'hc_qol';
  const DEF = { dmgNums: true, hpBars: true, lowHp: true, clock: false, coords: false, autorunKey: true, killCam: true };
  let S = Object.assign({}, DEF); try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
  Q.settings = S;

  const css = document.createElement('style');
  css.textContent = `
    #qDmg { position: fixed; inset: 0; pointer-events: none; z-index: 5; overflow: hidden; }
    #qDmg .n { position: absolute; transform: translate(-50%, -50%); font-family: 'Cinzel', serif; font-weight: 800; color: #f4e2b0; text-shadow: 0 2px 3px #000, 0 0 6px rgba(0,0,0,.6); white-space: nowrap; }
    #qDmg .n.big { color: #ffb050; font-size: 22px; } #qDmg .n.mid { font-size: 17px; } #qDmg .n.small { font-size: 13px; opacity: .85; }
    #qDmg .hb { position: absolute; width: 64px; height: 6px; transform: translate(-50%, -50%); background: rgba(0,0,0,.65); border: 1px solid rgba(216,176,112,.45); border-radius: 3px; overflow: hidden; }
    #qDmg .hb i { display: block; height: 100%; background: linear-gradient(#d0504a, #8a2a26); transition: width .15s; }
    #qDmg .hb.boss { display: none; }
    #qLow { position: fixed; inset: 0; pointer-events: none; z-index: 4; opacity: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(150,0,0,.55) 100%); }
    #qClock { position: fixed; left: 50%; top: 40px; transform: translateX(-50%); z-index: 6; font: 12px 'Cinzel', serif; color: #c9b88a; text-shadow: 0 1px 2px #000; pointer-events: none; }
    #qAuto { position: fixed; left: 50%; bottom: 120px; transform: translateX(-50%); z-index: 6; font: 13px 'Cinzel', serif; color: #e0b860; text-shadow: 0 1px 3px #000; pointer-events: none; }
    #qHelp .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 4px 18px; text-align: left; font-size: 14px; }
    #qHelp .k { display: inline-block; min-width: 22px; padding: 0 5px; margin-right: 6px; border: 1px solid #b89a60; border-radius: 3px; text-align: center; font: 12px monospace; color: #f0d890; }
    #qHelp h3 { margin: 12px 0 4px; } #qHelp label { display: block; text-align: left; margin: 3px 0; cursor: pointer; }`;
  document.head.appendChild(css);
  const mk = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); const el = d.firstChild; document.body.appendChild(el); return el; };
  const layer = mk('<div id="qDmg"></div>');
  const low = mk('<div id="qLow"></div>');
  const clock = mk('<div id="qClock" class="hidden"></div>');
  const auto = mk('<div id="qAuto" class="hidden">Auto-run [O]</div>');
  // driving: a speedometer like a racing game's (km/h, R when reversing, a bar that fills toward top speed)
  const spdEl = mk(`<div id="qSpeed" class="hidden" style="position:fixed;right:28px;bottom:215px;z-index:6;text-align:right;pointer-events:none;font-family:'Cinzel',serif;color:#f0e4c8;text-shadow:0 2px 4px #000">
    <div><b id="qSpeedN" style="font-size:46px;font-weight:800">0</b> <span style="font-size:14px">km/h</span> <b id="qGear" style="font-size:22px;color:#e0b860;margin-left:6px">D</b></div>
    <div style="width:160px;height:6px;background:rgba(0,0,0,.6);border:1px solid rgba(216,176,112,.5);border-radius:3px;margin-left:auto;overflow:hidden"><i id="qSpeedBar" style="display:block;height:100%;width:0;background:linear-gradient(90deg,#e0b860,#e05a3a)"></i></div></div>`);
  function tickSpeed() {
    const m = me(), on = !!(m && m.driving && m.car && G().started);
    show(spdEl, on); if (!on) return;
    const v = m.car.vF, kmh = Math.round(Math.abs(v) * 3.6);
    document.getElementById('qSpeedN').textContent = kmh;
    document.getElementById('qGear').textContent = v < -0.5 ? 'R' : kmh < 1 ? 'N' : 'D';
    document.getElementById('qSpeedBar').style.width = Math.min(100, kmh / 145 * 100) + '%';
  }
  const help = mk(`<div id="qHelp" class="overlay hidden" style="z-index:36"><div class="panel wide"><h2>Help &amp; options</h2><div id="qHelpBody"></div><button id="qHelpClose" class="big">Close [F1]</button></div></div>`);
  const show = (el, on = true) => el.classList.toggle('hidden', !on);

  // ---------------------------------------------------------------- screen projection
  const _v = new THREE.Vector3();
  function toScreen(p, yOff) {
    const cam = api() && api().camera(); if (!cam) return null;
    _v.copy(p); _v.y += yOff || 0; _v.project(cam);
    if (_v.z > 1 || _v.z < -1) return null;
    return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight };
  }

  // ---------------------------------------------------------------- damage numbers + enemy health bars
  const nums = [];
  G() && (G().onHit = onHit);
  function onHit(e, dmg) {
    const n = Math.round(dmg); if (!(n > 0)) return;
    e.qolHitT = performance.now();
    if (!S.dmgNums) return;
    const d = document.createElement('div'); d.className = 'n ' + (n >= 120 ? 'big' : n >= 40 ? 'mid' : 'small'); d.textContent = n;
    layer.appendChild(d);
    nums.push({ d, p: e.pos.clone(), y: Math.min(e.cfg.h || 2, 3.2) * 0.9, t: 0, dx: (Math.random() - 0.5) * 30 });
    if (nums.length > 40) nums.shift().d.remove();
  }
  const bars = new Map();
  function tickNumsBars(dt) {
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i]; n.t += dt;
      const s = toScreen(n.p, n.y + n.t * 1.2);
      if (!s || n.t > 1.1) { n.d.remove(); nums.splice(i, 1); continue; }
      n.d.style.left = (s.x + n.dx * n.t) + 'px'; n.d.style.top = s.y + 'px'; n.d.style.opacity = Math.min(1, 2.2 - n.t * 2);
    }
    const m = me(), now = performance.now(), seen = new Set();
    if (S.hpBars && m) G().enemies.forEach(e => {
      if (!e.alive || e.boss || e.type === 'watcher' || !e.root.visible) return;
      const recent = e.qolHitT && now - e.qolHitT < 6000, locked = m.lock === e || m.lock === e.id;
      if (!recent && !locked) return;
      if (e.pos.distanceTo(m.pos) > 45) return;
      const s = toScreen(e.pos, Math.min(e.cfg.h || 2, 3.4) + 0.35); if (!s) return;
      let b = bars.get(e.id); if (!b) { b = document.createElement('div'); b.className = 'hb'; b.innerHTML = '<i></i>'; layer.appendChild(b); bars.set(e.id, b); }
      b.style.left = s.x + 'px'; b.style.top = s.y + 'px'; b.firstChild.style.width = Math.max(0, Math.min(100, e.hp / e.maxHp * 100)) + '%';
      seen.add(e.id);
    });
    bars.forEach((b, id) => { if (!seen.has(id)) { b.remove(); bars.delete(id); } });
  }

  // ---------------------------------------------------------------- low health: a red edge that pulses with a heartbeat
  let beatT = 0;
  function tickLow(dt) {
    const m = me(); if (!m || !S.lowHp || m.downed || G().ended) { low.style.opacity = 0; return; }
    const f = m.hp / (m.maxHp || 1);
    if (f > 0.25) { low.style.opacity = 0; return; }
    beatT += dt * (1.2 + (0.25 - f) * 4);
    const pulse = Math.pow(Math.max(0, Math.sin(beatT * Math.PI * 2)), 6);
    low.style.opacity = (0.35 + (0.25 - f) * 2) + pulse * 0.35;
    if (beatT > 1) { beatT -= 1; try { HC.Audio.play('heart', null, 0.8, { rev: 0 }); } catch (e) { } }
  }

  // ---------------------------------------------------------------- clock + coordinates
  let clockT = 0;
  function tickClock(dt) {
    show(clock, (S.clock || S.coords) && G().started);
    if (!(S.clock || S.coords) || (clockT -= dt) > 0) return; clockT = 0.5;
    const m = me(), bits = [];
    if (S.clock) { const tod = G().tod; bits.push(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); if (tod != null) bits.push('Veyr ' + String(Math.floor(((tod * 24) + 24) % 24)).padStart(2, '0') + ':00'); }
    if (S.coords && m) bits.push(`${m.pos.x.toFixed(0)}, ${m.pos.z.toFixed(0)}` + (HC.World.areaName ? ' - ' + (HC.World.areaName(m.zone) || m.zone) : ''));
    clock.textContent = bits.join('  ·  ');
  }

  // ---------------------------------------------------------------- auto-run
  let autorun = false;
  function setAuto(on) { autorun = on; show(auto, on); const k = api() && api().keys; if (k) k.KeyW = on; }
  function tickAuto() { if (!autorun) return; const m = me(); if (!m || m.downed || G().ended || (api().overlayOpen && api().overlayOpen())) { setAuto(false); return; } api().keys.KeyW = true; }

  // ---------------------------------------------------------------- screenshot
  function screenshot() {
    G().shotCb = url => {
      if (!url) { api().message('Could not take a screenshot.'); return; }
      const a = document.createElement('a'); a.href = url; a.download = `hollow-crown-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      api().message('Screenshot saved to your downloads.');
      const f = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:50;pointer-events:none;opacity:.6;transition:opacity .4s'; document.body.appendChild(f);
      requestAnimationFrame(() => { f.style.opacity = 0; setTimeout(() => f.remove(), 450); });
    };
  }

  // ---------------------------------------------------------------- chat: history + Tab completion
  const hist = []; let hi = -1, draft = '';
  function chatKeys(el) {
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const v = el.value.trim(); if (v && hist[0] !== v) { hist.unshift(v); if (hist.length > 50) hist.pop(); } hi = -1; return; }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!hist.length) return; e.preventDefault(); e.stopPropagation();
        if (hi === -1) draft = el.value;
        hi = Math.max(-1, Math.min(hist.length - 1, hi + (e.key === 'ArrowUp' ? 1 : -1)));
        el.value = hi === -1 ? draft : hist[hi]; el.setSelectionRange(el.value.length, el.value.length);
      }
      if (e.key === 'Tab') {
        e.preventDefault(); e.stopPropagation();
        const v = el.value, words = v.split(' '), last = words[words.length - 1].toLowerCase();
        let pool;
        if (words.length === 1 && v.startsWith('/')) pool = ['help', 'players', 'whoami', 'stuck', 'coords', 'afk', 'roll', 'time', 'deactivate', ...Object.keys(HC.Access.COMMANDS).filter(c => HC.Access.can(c))].map(c => '/' + c);
        else pool = ['all', 'me', ...[...(G() ? G().players.values() : [])].map(p => p.name)];
        const hits = [...new Set(pool)].filter(c => c.toLowerCase().startsWith(last)).sort();
        if (!hits.length) return;
        if (hits.length === 1) { words[words.length - 1] = hits[0]; el.value = words.join(' ') + ' '; return; }
        // several: complete the shared start, and list them
        let pre = hits[0]; hits.forEach(h => { while (!h.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1); });
        words[words.length - 1] = pre; el.value = words.join(' ');
        if (api() && api().chatLine) api().chatLine('*', hits.slice(0, 24).join('  ') + (hits.length > 24 ? `  (+${hits.length - 24})` : ''), 'Tab', '#8a8273');
      }
    }, true);
  }
  const ci = $('chatIn'); if (ci) chatKeys(ci);
  const mkIn = new MutationObserver(() => { const el = $('mkConsoleIn'); if (el && !el.dataset.qol) { el.dataset.qol = 1; chatKeys(el); } });
  mkIn.observe(document.body, { childList: true, subtree: true });

  // ---------------------------------------------------------------- F1 help + options
  const KEYS = [
    ['Movement', [['WASD', 'Move'], ['Shift', 'Sprint'], ['Space', 'Dodge roll'], ['O', 'Auto-run'], ['Mouse / arrows', 'Look'], ['V', 'First person']]],
    ['Fighting', [['Left click / J', 'Attack'], ['Q', 'Heavy attack'], ['Right click / K', 'Block (aim with a gun)'], ['Tab', 'Lock on'], ['R', 'Drink an Ember Flask'], ['1 - 4', 'Quick items']]],
    ['World', [['E', 'Interact / revive'], ['F', 'Lantern'], ['G', 'Ping'], ['M', 'Map'], ['I', 'Satchel'], ['P', 'Character']]],
    ['Talking', [['Enter', 'Chat ( /help for commands)'], ['Up / Down', 'Earlier messages'], ['Tab (in chat)', 'Complete a command or name'], ['F8', 'Command menu']]],
    ['Extras', [['L', 'Gestures (or /e dance, sit, bow...)'], ['F1', 'This help'], ['F2', 'Screenshot'], ['Z X T Y U', 'Gojo: Blue, Red, Purple (hold), Domain, Infinity'], ['X Z B N', 'Traitor round: strike, lights, report, council']]],
  ];
  const OPTS = [['dmgNums', 'Damage numbers'], ['hpBars', 'Health bars over enemies you hit or lock on to'], ['lowHp', 'Heartbeat and red edge when your health is low'], ['clock', 'Show the clock (yours and Veyr\'s)'], ['coords', 'Show your coordinates'], ['autorunKey', 'O key toggles auto-run'], ['killCam', 'Slow-motion kill cam on big finishing blows']];
  function renderHelp() {
    $('qHelpBody').innerHTML = `<div class="cols">${KEYS.map(([h, rows]) => `<div><h3>${h}</h3>${rows.map(([k, d]) => `<div><span class="k">${esc(k)}</span>${esc(d)}</div>`).join('')}</div>`).join('')}</div>
      <h3>Options</h3>${OPTS.map(([k, l]) => `<label><input type="checkbox" data-q="${k}" ${S[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
      <p class="small">Handy commands for everyone: /stuck (back to your last ember), /coords, /time, /roll 20, /afk, /secrets, /oracle.</p>`;
    $('qHelpBody').querySelectorAll('[data-q]').forEach(c => c.onchange = () => { S[c.dataset.q] = c.checked; save(); });
  }
  function toggleHelp(on) {
    on = on === undefined ? help.classList.contains('hidden') : on;
    if (on) { renderHelp(); document.exitPointerLock && document.exitPointerLock(); }
    show(help, on);
    if (!on && G() && G().started && !G().ended && api()) api().lock();
  }
  $('qHelpClose').onclick = () => toggleHelp(false);

  addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if (e.code === 'F1') { e.preventDefault(); toggleHelp(); return; }
    if (e.code === 'Escape' && !help.classList.contains('hidden')) { e.preventDefault(); toggleHelp(false); return; }
    if (!G() || !G().started || typing) return;
    if (e.code === 'F2') { e.preventDefault(); screenshot(); }
    if (e.code === 'KeyO' && S.autorunKey && !e.repeat) setAuto(!autorun);
    else if (autorun && (e.code === 'KeyS' || e.code === 'KeyW') && !e.repeat) { setAuto(false); if (e.code === 'KeyW') api().keys.KeyW = true; }
  }, true);
  addEventListener('keyup', e => { if (autorun && e.code === 'KeyW') api().keys.KeyW = true; }, true);

  // ---------------------------------------------------------------- frame loop
  let last = performance.now();
  (function loop() {
    requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!G() || !G().started) return;
    if (G().onHit !== onHit) G().onHit = onHit;
    try { tickNumsBars(dt); tickLow(dt); tickClock(dt); tickAuto(); tickSpeed(); } catch (err) { console.error('qol', err); }
  })();
})();
