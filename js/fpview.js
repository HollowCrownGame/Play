// THE HOLLOW CROWN - first person, on your own device only: your body is not drawn at all except your arms (and
// what your hands are holding). Everything else - head, hood, hair, torso, legs, boots, armor, accessories, the
// lantern - goes on a render layer your own camera never draws. Other players still see all of you.
// (Player forms - Gojo, Flight23, the Locust - are one mesh each with no separate arms, so in first person they
// are hidden entirely.)
(function () {
  const G = () => HC.Game, api = () => HC.Game && HC.Game.api, me = () => (api() ? api().me() : null);
  const HIDE = 1;                                   // the camera only draws layer 0
  const ARMS = /Arms|Bracer/;                       // the player's own arm meshes (hands included)
  let hidden = [], key = '';

  function restore() { hidden.forEach(o => o.layers.set(0)); hidden = []; }
  function apply(m) {
    restore();
    const av = m.avatar, keep = new Set();
    // keep: the arm meshes, the armor's arm pieces, and everything held in the hands
    av.rig.model.traverse(o => { if (o.isMesh && !o.userData.form && ARMS.test(o.name + ' ' + (o.parent ? o.parent.name : ''))) keep.add(o); });
    const keepAll = obj => obj && obj.traverse(c => keep.add(c));
    if (av.armorMeshes && av.armorMeshes.arms) keepAll(av.armorMeshes.arms);
    if (!m.formName) [av.weapon, av.weapon2, av.shield, av.gunPivot].forEach(keepAll);
    // hide: every other mesh (and line) under the character
    av.root.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !keep.has(o)) { o.layers.set(HIDE); hidden.push(o); } });
    // a form has no separate arms: hide its arms too
    if (m.formName) keep.forEach(o => { if (o.isMesh && ARMS.test(o.name)) { o.layers.set(HIDE); hidden.push(o); } });
  }
  function tick() {
    const m = me(), on = !!(m && m.fp && G().started && !G().customizing);      // (driving too: just your hands on the wheel)
    // redo whenever anything on the character changes (weapon, shield, armor, look, form)
    const k = on ? [m.avatar.weaponKey, m.avatar.shieldCode, m.armorCode, m.lookCode, m.formName, m.avatar.root.children.length].join('|') : '';
    if (k === key) return;
    key = k;
    if (on) apply(m); else restore();
  }
  (function loop() { requestAnimationFrame(loop); try { tick(); } catch (e) { console.error('fpview', e); } })();
})();
