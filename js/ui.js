// THE HOLLOW CROWN - interface: the living title screen, menu sounds, trailing damage on the bars, readability options.
(function () {
  const $ = id => document.getElementById(id), SV = () => HC.Settings.v;

  // ================================================================ title screen: the road to the citadel under the eclipse
  // Its own small WebGL canvas, drawn only while a menu screen is up and thrown away when the game starts.
  function titleScene() {
    if (HC.lowMem || HC.safeLevel) return;
    const cv = document.createElement('canvas'); cv.id = 'menuBg'; document.body.prepend(cv);
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) { cv.remove(); return; }
    const fs = `precision highp float; uniform vec2 R, M; uniform float T, A; ${HC.Gfx_NOISE}
      float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * hc_n(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
      float box(vec2 p, float x, float w, float h){ return step(abs(p.x - x), w) * step(p.y, h); }
      float cone(vec2 p, float x, float w, float b, float h){ float k = (p.y - b) / h; return step(0.0, k) * step(k, 1.0) * step(abs(p.x - x), w * (1.0 - k)); }
      float cren(vec2 p, float x, float w, float h){ return step(abs(p.x - x), w) * step(p.y, h + 0.008 * step(0.5, fract(p.x * 42.0))); }
      float tower(vec2 p, float x, float w, float h){ return max(max(box(p, x, w, h), box(p, x, w * 1.22, h) * step(h - 0.022, p.y)), cone(p, x, w * 1.35, h, w * 4.2)); }
      float castle(vec2 p){ float c = cren(p, 0.0, 0.25, 0.055); c = max(c, cren(p, 0.0, 0.085, 0.20)); c = max(c, tower(p, -0.088, 0.020, 0.235)); c = max(c, tower(p, 0.088, 0.020, 0.255)); c = max(c, tower(p, 0.012, 0.016, 0.30));
        c = max(c, tower(p, -0.17, 0.022, 0.13)); c = max(c, tower(p, 0.18, 0.024, 0.115)); c = max(c, tower(p, -0.25, 0.019, 0.085)); return max(c, tower(p, 0.25, 0.019, 0.075)); }
      float ridge(float x, float s, float a, float b){ return b + a * (fb(vec2(x * s, s)) - 0.5); }
      void main(){
        vec2 p = (gl_FragCoord.xy - 0.5 * R) / R.y; float asp = R.x / R.y; p.x -= smoothstep(1.15, 1.5, asp) * (0.25 * asp - 0.02);   /* wide screens: the scene stands to the right of the menu */ vec2 m = M * 0.012;
        vec2 e = vec2(0.0, 0.205) + m * 0.4; vec2 q = p - e; float r = length(q), D = 0.105; vec2 dir = q / max(r, 1e-4);
        vec3 hor = vec3(0.060, 0.047, 0.046), zen = vec3(0.006, 0.008, 0.016); vec3 c = mix(hor, zen, smoothstep(-0.12, 0.5, p.y));
        vec2 cp = vec2(p.x, p.y * 2.3) * 2.3 + m; float c1 = fb(cp + vec2(T * 0.010, 0.0)), c2 = fb(cp * 2.1 + c1 * 1.6 - vec2(T * 0.017, 0.0)), cov = smoothstep(0.52, 0.98, c1 * 0.72 + c2 * 0.5);
        vec2 si = floor((p + m * 0.2) * 95.0); float h = hc_h(si); c += vec3(0.7, 0.8, 1.0) * step(0.985, h) * smoothstep(0.22, 0.0, length(fract((p + m * 0.2) * 95.0) - 0.5)) * (0.25 + 0.5 * sin(T * (0.5 + h) + h * 90.0)) * smoothstep(0.0, 0.3, p.y);
        float o = max(0.0, r - D) / D, st = hc_n(dir * 2.6 + 3.0) * 0.55 + hc_n(dir * 7.0 + vec2(T * 0.02, 8.0)) * 0.3 + hc_n(dir * 19.0 - T * 0.015) * 0.15; st = pow(st, 1.7) * 2.7;
        vec3 co = vec3(0.95, 0.52, 0.24), ci = vec3(1.0, 0.93, 0.80); float out1 = smoothstep(D - 0.002, D + 0.001, r);
        vec3 cor = mix(co, ci, exp(-o * 2.4)) * (exp(-o * 5.5) * 0.95 + exp(-o * (2.2 / (0.3 + st))) * 0.36 * st + exp(-o * 0.6) * 0.055) + ci * exp(-abs(r - D) * 420.0) * (0.8 + 2.2 * pow(max(0.0, dot(dir, vec2(0.62, 0.78))), 50.0));
        c = c * mix(0.02, 1.0, out1) + cor * out1; c = mix(c, hor * 0.75 + co * exp(-r * 3.2) * 0.17 * (1.2 - c2) + ci * exp(-r * 9.0) * 0.12, cov * 0.8 * smoothstep(D, D * 2.6, r));
        // far mountains, the citadel on its hill, then nearer dark ridges, each behind its own bank of mist
        float glow = exp(-r * 2.4);
        vec2 a = p + m * 0.6; float y1 = ridge(a.x + 4.0, 3.0, 0.16, -0.075); vec3 l1 = vec3(0.040, 0.034, 0.038) + co * glow * 0.028; c = mix(c, l1, smoothstep(0.002, -0.002, a.y - y1));
        vec2 k = p + m * 1.1 + vec2(0.0, 0.125); float hill = -0.02 - 0.55 * pow(abs(k.x) * 1.05, 1.6) + 0.02 * fb(vec2(k.x * 9.0, 2.0)); float cas = max(castle(k - vec2(0.0, -0.022)), step(k.y, hill));
        vec3 l2 = vec3(0.017, 0.015, 0.019) + co * glow * 0.012; c = mix(c, l2, cas);
        vec2 w = k - vec2(0.0, -0.022); vec2 wi = floor(w * vec2(62.0, 40.0)), wf = fract(w * vec2(62.0, 40.0)); float lit = step(0.80, hc_h(wi + 7.0)) * step(abs(wf.x - 0.5), 0.16) * step(abs(wf.y - 0.5), 0.24) * castle(w + vec2(0.0, 0.02)) * step(0.07, w.y) * step(w.y, 0.225);
        c += vec3(1.0, 0.45, 0.13) * lit * (0.5 + 0.2 * sin(T * 3.0 + wi.x * 9.0));
        for (int i = 0; i < 3; i++) { float f = float(i), pz = 1.6 + f * 1.3; vec2 b = p + m * pz; float n = fb(vec2(b.x * (2.0 + f * 1.2) + T * (0.018 + 0.012 * f) + f * 9.0, b.y * 6.0 - T * 0.01));
          float mb = smoothstep(-0.10 - f * 0.08, -0.26 - f * 0.08, p.y) * n; c = mix(c, vec3(0.075, 0.066, 0.068) * (0.75 + glow * 1.6) + co * glow * 0.02, mb * (0.75 - f * 0.12));
          float yr = ridge(b.x + f * 7.0, 2.4 + f * 1.5, 0.13, -0.27 - f * 0.085); float tr = 0.0, tx = b.x * (15.0 + f * -3.5) + f * 3.0, ti = floor(tx), tf = fract(tx) - 0.5; float th = (0.03 + 0.07 * hc_h(vec2(ti, f))) * step(0.35, hc_h(vec2(ti + 3.0, f)));
          tr = th * max(0.0, 1.0 - abs(tf) * (2.6 + 0.8 * step(0.5, fract((b.y - yr) * 70.0)))) ;
          c = mix(c, vec3(0.012, 0.011, 0.014) * (1.0 - f * 0.28), smoothstep(0.0015, -0.0015, b.y - yr - tr)); }
        // ash on the wind
        for (int i = 0; i < 3; i++) { float f = float(i), s = 7.0 + f * 6.0; vec2 u = p * s + vec2(T * (0.22 + f * 0.05), T * (0.30 - f * 0.05)) + f * 5.3 + m * (9.0 - f * 2.0); vec2 id = floor(u); float hh = hc_h(id + f * 17.0);
          vec2 of = vec2(hc_h(id + 1.7), hc_h(id + 5.1)) * 0.7 + 0.15; float dd = length(fract(u) - of); float pt = smoothstep(0.045, 0.0, dd) * step(0.72, hh); c += mix(vec3(0.30, 0.28, 0.27), vec3(1.4, 0.45, 0.1), step(0.955, hh)) * pt * (0.45 - f * 0.1); }
        c = c * 1.5; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
        c *= smoothstep(1.35, 0.25, length(p * vec2(0.8 / max(asp * 0.62, 0.7), 1.05))); c += (hc_h(gl_FragCoord.xy + fract(T) * 91.0) - 0.5) * 0.022;
        gl_FragColor = vec4(c * A, 1.0);
      }`;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn('title scene', gl.getShaderInfoLog(o)); return null; } return o; };
    const v = sh(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }'), f = sh(gl.FRAGMENT_SHADER, fs); if (!v || !f) { cv.remove(); return; }
    const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = n => gl.getUniformLocation(pr, n), uR = u('R'), uT = u('T'), uM = u('M'), uA = u('A'); let mx = 0, my = 0, sx = 0, sy = 0, last = 0, scale = 0.75, slow = 0, t0 = performance.now(), dead = false;
    const mv = e => { mx = e.clientX / innerWidth * 2 - 1; my = 1 - e.clientY / innerHeight * 2; }; addEventListener('pointermove', mv, { passive: true });
    document.body.classList.add('scenic');
    const end = () => { dead = true; removeEventListener('pointermove', mv); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.remove(); document.body.classList.remove('scenic'); };
    (function draw(now) {
      if (dead) return;
      if (HC.Game && (HC.Game.booting || HC.Game.started)) { end(); return; }          // hand the graphics card to the game
      requestAnimationFrame(draw); if (document.hidden || now - last < 31) return;
      const gap = now - last; last = now; slow = gap > 60 ? slow + 1 : Math.max(0, slow - 1); if (slow > 12 && scale > 0.3) { scale -= 0.15; slow = 0; }   // weak graphics: fewer pixels
      const w = Math.max(320, Math.round(innerWidth * scale)), h = Math.max(200, Math.round(innerHeight * scale)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
      sx += (mx - sx) * 0.05; sy += (my - sy) * 0.05;
      gl.uniform2f(uR, w, h); gl.uniform2f(uM, sx, sy); gl.uniform1f(uT, (now - t0) / 1000 + 20); gl.uniform1f(uA, Math.min(1, (now - t0) / 1800)); gl.drawArrays(gl.TRIANGLES, 0, 3);
    })(performance.now());
  }
  titleScene();

  // ================================================================ menu sounds and title music
  const say = (n, v) => { if (SV().uiSound !== false && HC.Audio.ui) HC.Audio.ui(n, v); };
  let hov = null, hovAt = 0;
  document.addEventListener('pointerover', e => {
    const b = e.target.closest && e.target.closest('button, .islot:not(.empty), .eslot:not(.empty), .ware, .tpick, .sw, select');
    if (b === hov) return; hov = b; if (b && !b.disabled && e.pointerType !== 'touch' && performance.now() - hovAt > 45) { hovAt = performance.now(); say('hover', 0.35); }
  }, { passive: true });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button, .islot, .eslot, .ware, .tpick, .sw, input[type=checkbox]'); if (!b || b.closest('#touchUI')) return;
    if (b.disabled) { say('deny', 0.6); return; }
    say(/Close|Cancel|Resume|Done|Leave|Return/.test(b.textContent || '') ? 'back' : b.classList.contains('big') ? 'confirm' : b.type === 'checkbox' ? 'toggle' : 'click', 0.6);
  }, { capture: true, passive: true });
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches('select, input[type=range]')) say('toggle', 0.4); }, { passive: true });
  // panels breathe open and shut
  const PANELS = ['inventory', 'pause', 'settings', 'shrineMenu', 'mapOverlay', 'trade', 'shop', 'reader', 'makerPanel', 'account'];
  PANELS.forEach(id => { const el = $(id); if (!el) return; let was = !el.classList.contains('hidden');
    new MutationObserver(() => { const on = !el.classList.contains('hidden'); if (on === was) return; was = on; if (id !== 'inventory' && id !== 'reader' && id !== 'shop') say(on ? 'open' : 'close', 0.5); }).observe(el, { attributes: true, attributeFilter: ['class'] }); });
  // the first click or key wakes the title music (browsers keep a page silent until then)
  const wake = () => { if (HC.Game && (HC.Game.booting || HC.Game.started)) return; HC.Audio.init(); HC.Audio.resume(); HC.Settings.apply(); if (HC.Audio.menu) HC.Audio.menu(true); };
  ['pointerdown', 'keydown'].forEach(t => addEventListener(t, wake, { once: true, passive: true }));

  // ================================================================ HUD: the bars keep a pale trail of what you just lost
  const trail = [];
  ['hpFill', 'stFill', 'bossFill'].forEach(id => { const i = $(id); if (!i) return; const g = document.createElement('u'); i.parentNode.insertBefore(g, i); trail.push([i, g]); });
  let lastHp = null;
  setInterval(() => {
    trail.forEach(([i, g]) => { if (g.style.width !== i.style.width) g.style.width = i.style.width; });
    const G = HC.Game, me = G && G.started && G.api && G.api.me && G.api.me(); if (!me) return;
    // out of danger the HUD steps back; a fight, a wound or a spent bar brings it forward
    const fight = !!me.lock || !!G.activeBoss || me.hp < me.maxHp * 0.95 || me.st < me.maxSt * 0.7 || (lastHp !== null && me.hp !== lastHp); lastHp = me.hp;
    $('hud').classList.toggle('calm', !fight);
    $('hud').classList.toggle('danger', me.hp < me.maxHp * 0.25);
  }, 160);

  const A0 = HC.Settings.apply;
  HC.Settings.apply = function () {
    A0(); const v = SV();
    document.documentElement.style.setProperty('--hud', v.uiScale || 1);
    document.body.classList.toggle('subsLarge', v.subs === 'large' || v.subs === 'boxed'); document.body.classList.toggle('subsBox', v.subs === 'boxed');
  };
  HC.Settings.apply();
})();
