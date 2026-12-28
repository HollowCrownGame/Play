// THE HOLLOW CROWN - secrets, gestures and another two dozen commands.
//   * 12 secrets are hidden in the world. Finding one is saved with your account (in the list of notes you have read).
//   * /e and [L]: gestures everyone can use. /secrets: how many you have found, and riddles for the rest.
//   * the commands join the list in js/access.js, so they show in the F8 menu and follow roles like every other one.
(function () {
  const X = HC.Extras, K = X.kit, AC = HC.Access, W = HC.World, A = HC.Audio, Net = HC.Net, V3 = THREE.Vector3, $ = id => document.getElementById(id);
  const { RUN, EV, FILT, timed, sprite, flash, ring, boom, sayOver, players, follow, post, screenFx, sky, front, disposeObj, hostHit, push, live, freezeMe, dye, undye, addM, send, lim, num, sel, sec, P, WD, ground } = K;
  const G = () => HC.Game, api = () => HC.Game.api, me = () => (HC.Game && HC.Game.api ? HC.Game.api.me() : null), nowS = () => performance.now() / 1000;
  const msg = t => api().message(t), play = (n, p, v, o) => { try { A.play(n, p || null, v, o); } catch (e) { } };
  const pick = a => a[Math.floor(Math.random() * a.length)], vec = a => new V3(a[0], a[1], a[2]);
  const size = o => new THREE.Box3().setFromObject(o).getSize(new V3());

  // ================================================================ the ledger of secrets
  const SECRETS = {
    well: ['The Generous Well', 'Seven coins into the dark, and something counts them.'],
    ratking: ['His Majesty Below the Stall', 'A king was crowned in Veyr after all. He is behind the peddler, and he is hungry.'],
    carriage: ['The Horseless Carriage', 'Past the hamlet to the south-west, a merchant left the only cart that never needed a horse.'],
    graves: ['Last Words', 'Five of the dead outside the graveyard had a sense of humour. Read them all.'],
    knock: ['Nobody Home', 'Keep knocking on doors in the village. Eventually somebody loses patience.'],
    gaze: ['It Looked Back', 'Do not stare at the eclipse. Do not. Not even for a little while.'],
    camp: ['The Ones Who Made This', 'Far out where the north-east road gives up, somebody left a lantern burning.'],
    waltz: ['Danse Macabre', 'The Hollow remember music. Dance near one and see.'],
    name: ['He Has a Name', "Say the King's true name aloud. In the chat will do."],
    nap: ['Dozing Off', 'Put the controls down. Rest a while. Veyr can wait.'],
    konami: ['The Old Way', 'Up, up, down, down. You know the rest.'],
    clown: ['The Hollow What', 'The title of this game is very serious. Poke it until it is not.'],
  };
  const N = Object.keys(SECRETS).length, has = id => { const m = me(); return !!(m && m.notesRead && m.notesRead.has('sx_' + id)); };
  const count = () => Object.keys(SECRETS).filter(has).length;
  const card = document.createElement('div'); card.id = 'secretCard'; document.body.appendChild(card); let cardT = 0;
  function showCard(small, big) { card.innerHTML = '<small></small><b></b>'; card.children[0].textContent = small; card.children[1].textContent = big; card.classList.remove('on'); void card.offsetWidth; card.classList.add('on'); clearTimeout(cardT); cardT = setTimeout(() => card.classList.remove('on'), 5200); }
  function found(id) {
    const m = me(); if (!m || !SECRETS[id] || has(id)) return false;
    m.notesRead.add('sx_' + id); const n = count(); play('jingle_rare', null, 0.8); showCard(`Secret found  ${n} / ${N}`, SECRETS[id][0]);
    m.ash += 150; api().floatText('+150 ashes');
    if (n === N) setTimeout(() => {
      play('jingle_win', null, 1); api().areaBanner('NOTHING LEFT HIDDEN'); HC.Items.give('eye', 4, 1); send({ op: 'sx_crown', pid: Net.pid });
      msg('Every secret in Veyr has been found. The Eye of the Watcher is yours, and so is a crown. It suits you. It suited him, too.');
    }, 5600);
    return true;
  }
  const todayKey = k => { const d = new Date(); return `hc_${k}_${(HC.Online && HC.Online.uid) || 'x'}_${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const once = k => { try { if (localStorage.getItem(todayKey(k))) return false; localStorage.setItem(todayKey(k), '1'); return true; } catch (e) { return false; } };

  // ================================================================ gestures
  const EMO = { dance: ['Dance', 'Dance_Loop', 12], sit: ['Sit', 'Sitting_Idle_Loop', 600], kneel: ['Kneel', 'Fixing_Kneeling', 30], cheers: ['Cheers', 'Consume', 1.6], nod: ['Nod', 'Yes', 2.2], arms: ['Fold arms', 'Idle_FoldArms_Loop', 60], pray: ['Pray', 'Spell_Simple_Idle_Loop', 20], playdead: ['Play dead', 'Death01', 60] };
  let emoting = null, emoT = 0;
  function emote(id) {
    const m = me(); if (!m || !EMO[id]) return; if (m.downed || m.dead || m.driving || G().cine || m.rat || m.form) return msg('Not right now.'); if (nowS() < emoT) return; emoT = nowS() + 0.7;
    emoting = { id, at: m.pos.clone(), until: nowS() + EMO[id][2] }; send({ op: 'sx_emote', pid: Net.pid, id });
  }
  EV.sx_emote = e => {
    const p = G().players.get(e.pid); if (!p || (e.id && !EMO[e.id])) return;
    if (!e.id) { p.avatar.pose = null; return; }
    const [, clip, dur] = EMO[e.id]; p.avatar.setPose(clip, dur, { loop: /_Loop$|Kneeling$/.test(clip) }); if (e.id === 'cheers') play('flask', p.pos, 0.6);
    // the dead remember how to dance
    if (e.id === 'dance' && Net.isHost()) setTimeout(() => { if (!G().players.has(e.pid)) return; const near = live().filter(en => !en.boss && en.pos.distanceTo(p.pos) < 11).slice(0, 6); if (near.length) send({ op: 'sx_waltz', ids: near.map(en => en.id), pid: e.pid, s: 11 }); }, 1200);
  };
  const dancing = new Set();
  function danceEnemy(en, s) {
    if (en.dancing) { en.dancing = nowS() + s; return; } en.dancing = nowS() + s; dancing.add(en);
    en.animate = function (dt) {
      if (!en.alive || nowS() > en.dancing) { delete en.animate; en.dancing = 0; dancing.delete(en); return en.animate(dt); }
      if (Net.isHost()) en.voidT = G().t + 0.5;
      en.root.visible = true; en.pos.y = ground(en.pos.x, en.pos.z, en.pos.y); en.root.position.copy(en.pos); en.root.rotation.y = en.yaw; en.rig.play('Dance_Loop', { fade: 0.3 }); en.rig.update(dt);
    };
  }
  EV.sx_waltz = e => { let any = false; (e.ids || []).forEach(id => { const en = G().enemies.get(id); if (en && en.alive) { danceEnemy(en, Math.min(60, e.s || 10)); any = true; } }); if (any && e.pid === Net.pid) { msg('It stops. It tilts its head. And then, slowly, it begins to dance.'); found('waltz'); } };
  EV.sx_crown = e => { const p = G().players.get(e.pid); if (p) crown(p, 600); };
  function crown(p, s) { if (p.xCrown) return; const c = W.clone('acc_crown'); const b = new THREE.Box3().setFromObject(c), z = b.getSize(new V3()), k = 0.27 / Math.max(z.x, z.z); c.scale.multiplyScalar(k); const g = new THREE.Group(); c.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k); g.add(c, sprite(0xffc060, 0.9, 0.35)); p.xCrown = true; const root = p.avatar.root; root.add(g);
    timed(s, (dt, t) => { if (!G().players.has(p.id)) return false; g.position.set(0, 2.02 + Math.sin(t * 1.6) * 0.03, 0); g.rotation.y = t * 0.5; }, () => { root.remove(g); p.xCrown = false; }); }
  // the wheel: [L], then click or 1-8
  const wheel = document.createElement('div'); wheel.id = 'emoWheel'; wheel.className = 'hidden'; wheel.innerHTML = Object.entries(EMO).map(([id, [n]], i) => `<button data-e="${id}" style="--a:${i * 45}deg"><i>${i + 1}</i>${n}</button>`).join('') + '<span>Gestures</span>'; document.body.appendChild(wheel);
  const wheelOn = on => { wheel.classList.toggle('hidden', !on); if (on) api().unlock(); };
  wheel.onclick = e => { const b = e.target.closest('button'); wheelOn(false); if (b) emote(b.dataset.e); api().lock(); };
  addEventListener('keydown', e => {
    if (!G() || !G().started || !me()) return; if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    lastInput = nowS();
    if (!wheel.classList.contains('hidden')) { const d = /^Digit([1-8])$/.exec(e.code); if (d) emote(Object.keys(EMO)[d[1] - 1]); if (d || e.code === 'Escape' || e.code === 'KeyL') { wheelOn(false); api().lock(); e.stopImmediatePropagation(); e.preventDefault(); } return; }
    if (e.code === 'KeyL' && !e.repeat && !api().overlayOpen()) wheelOn(true);
  }, true);

  Object.assign(AC.FREE, { e: 'Gestures: /e dance, sit, kneel, cheers, nod, arms, pray, playdead (or press L)', secrets: 'How many secrets you have found, and riddles for the rest', coin: 'Flip a coin for everyone to see', oracle: 'Ask the dark a question' });
  const ORACLE = ['Yes. But not the way you mean.', 'No. It was decided three hundred years ago.', 'Ask again when the bell has stopped.', 'The King asked the same thing.', 'Yes. You will wish it were not so.', 'Only if you go alone.', 'It is standing behind you. Ask it yourself.', 'No, and stop digging.', 'The ember says yes. The ember lies.', 'You already know. You knew last time, too.', 'Definitely. Bring bread.', 'The rat says no. The rat is usually right.'];
  const chat = (tag, text, color) => G().event({ t: 'chat', from: me().name, text, tag, color });
  AC.freeRun.e = AC.freeRun.emote = (p, sys) => { const id = (p[0] || '').toLowerCase(); if (!EMO[id]) return sys('Gestures: ' + Object.keys(EMO).map(k => '/e ' + k).join('  ') + '   (or press L)'); if (!me()) return sys('Start a journey first.'); emote(id); };
  AC.freeRun.secrets = (p, sys) => { if (!me()) return sys('Start a journey first.'); sys(`Secrets found: ${count()} of ${N}.`); Object.entries(SECRETS).forEach(([id, [n, hint]]) => sys(has(id) ? `[x] ${n}` : `[ ] ??? ${hint}`)); };
  AC.freeRun.coin = (p, sys) => { if (!me()) return sys('Start a journey first.'); play('coins', me().pos, 0.4); chat('Coin', Math.random() < 0.005 ? 'flipped a coin. It landed on its edge. Nobody breathes.' : `flipped a coin: ${Math.random() < 0.5 ? 'the King' : 'the Crown'}`, '#c9a35a'); };
  AC.freeRun.oracle = (p, sys) => { if (!me()) return sys('Start a journey first.'); const q = p.join(' ').slice(0, 60); if (!q) return sys('Ask it something: /oracle will we survive the next boss?'); chat('Oracle', `"${q}"  ...  ${pick(ORACLE)}`, '#b9a0e0'); play('whisper', null, 0.5); };
  // things that listen when you speak
  AC.onSay = t => { const s = t.toLowerCase().replace(/[^a-z ]/g, '').trim(), m = me(); if (!m) return;
    if (/\baldric\b/.test(s)) { setTimeout(() => { play('moan', null, 0.7, { rate: 0.6 }); G().shakeA = Math.max(G().shakeA || 0, 0.25); msg('Far below, something stops moving, to listen.'); found('name'); }, 1400); }
    else if (/long live the king/.test(s)) { send({ op: 'sx_crown', pid: Net.pid }); play('holy', null, 0.6); }
    else if (/^(hello|hi|hey) (bell|church)/.test(s) || /thank you bell/.test(s)) setTimeout(() => api().ringBell(), 1500);
    else if (/^(im|i am) not (scared|afraid)/.test(s)) setTimeout(() => { const b = m.pos.clone().add(new V3(-Math.sin(m.yaw) * 2, 1.5, -Math.cos(m.yaw) * 2)); play('breath', b, 1.4); }, 2500);
  };

  // ================================================================ things placed in the world
  const NOTE = {
    sx_g1: ['Here Lies Edric the Bold', '<i>"He said he could take the big one at level one."</i><p>There is no date. There are several dents.</p>'],
    sx_g2: ['Here Lies Marrow the Swift', '<i>"Rolled into a bonfire. Rolled out of it. Rolled off the cliff."</i>'],
    sx_g3: ['Here Lies Anselm', '<i>"Greedy for one more hit."</i><p>Underneath, in different handwriting: <i>It had a sliver of health left. You would have done the same.</i></p>'],
    sx_g4: ['Here Lies Nobody', '<i>"Reserved."</i><p>The earth is freshly turned. It is roughly your height.</p>'],
    sx_g5: ['Here Lies Beatrix, Healer', '<i>"Stop standing in it."</i>'],
    sx_car: ["A Merchant's Complaint", '<p>To whoever sold me this.</p><p>You said it would outrun any horse in Veyr. It does. You said it would never tire. It has not. You did <b>not</b> say it would sing at me when I left the door open.</p><p>I have buried it as far as I could. It still hums at night. The little lights still know me.</p><p><i>- E. of the hamlet, formerly in turnips</i></p>'],
    sx_camp: ['Pinned Under a Cold Mug', '<p>If you walked all the way out here, you are exactly who we made it for.</p><p>None of this was here once. Then there was a road, and a bell, and somebody asked what was ringing it. We never did agree on the answer.</p><p>Thank you for looking behind things. Take what is in the pack. Leave the lantern on.</p><p><i>- the ones who made this</i></p>'],
  };
  Object.entries(NOTE).forEach(([k, [title, text]]) => { HC.NOTES[k] = { title, text }; });
  const inter = o => { G().inter.push(o); return o; }, at = (x, z, dy = 0) => new V3(x, W.heightAt(x, z) + dy, z);
  const shade = o => o.traverse(c => { if (c.isMesh && !(c.material && c.material.isMeshBasicMaterial)) { c.castShadow = c.receiveShadow = !!(HC.Gfx && HC.Gfx.shadows); } });
  const winter = (() => { const d = new Date(), m = d.getMonth(), k = d.getDate(); return (m === 11 && k >= 18) || (m === 0 && k <= 6); })();
  let rat = null, tree = null, placed = false;
  const glow = (pos, c, i, d) => W.addLight(pos, c, i, d, 0.15);

  function place() {
    placed = true; const m = me();
    // ---- the well takes coins
    let coins = 0;
    inter({ pos: at(-5, -2), r: 2.6, label: 'Toss a coin into the well (10 ashes)', act: () => {
      if (m.ash < 10) return msg('You have nothing the well would want.');
      m.ash -= 10; coins++; play('coins', m.pos, 0.4); const w = new V3(-5, W.heightAt(-5, -2) - 3, -2); play('drip', w, 1.4, { delay: 1.3, rate: 0.7 });
      const L = { 1: 'You listen for the splash. It takes far too long.', 2: 'Plink.', 3: 'Plink. A pause. Then, from below: plink.', 4: 'Something down there is keeping count.', 5: 'Your coin comes back up. It is wet, and it is polite about it.', 6: '"...one more," says the well.' };
      if (coins === 5) m.ash += 10;
      if (coins < 7) return setTimeout(() => msg(L[coins] || 'Plink.'), 1500);
      if (coins === 7) setTimeout(() => { play('knell', null, 0.7); HC.FX.spawn('ember', at(-5, -2, 1)); if (found('well')) { HC.Items.give('coin', 3, 1); msg('A pale hand sets a coin on the rim, pats it twice, and sinks out of sight.'); } else msg('A pale hand waves. It remembers you.'); }, 1700);
      else setTimeout(() => msg(pick(['The well is satisfied.', 'Plink.', 'You hear it whispering numbers.'])), 1500);
    } });
    // ---- the rat king holds court behind the peddler's stall
    if (W.STALL && HC.assets.rat) {
      const f = new V3(Math.sin(W.STALL.ry), 0, Math.cos(W.STALL.ry)), b = W.STALL.pos.clone().addScaledVector(f, -2.9), [x, z] = W.clearSpot(b.x, b.z, 0.7), c = W.place('crate', x, z, 0.4, 0.62); W.addCircle(x, z, 0.5); shade(c);
      const top = new THREE.Box3().setFromObject(c).max.y, g = new THREE.Group(), r = W.clone('rat'); r.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); const s = size(r); r.scale.multiplyScalar(0.62 / Math.max(s.x, s.y, s.z)); g.add(r); g.updateMatrixWorld(true);
      const rb = new THREE.Box3().setFromObject(r); r.position.y -= rb.min.y; const cr = W.clone('acc_crown'), cs = size(cr); cr.scale.multiplyScalar(0.15 / Math.max(cs.x, cs.z)); cr.updateMatrixWorld(true); const cb = new THREE.Box3().setFromObject(cr), cc = cb.getCenter(new V3());
      const len = rb.getSize(new V3()), axisZ = len.z >= len.x, H = new V3(axisZ ? 0 : len.x * 0.24, len.y * 0.86, axisZ ? len.z * 0.24 : 0); cr.position.sub(cc).add(H).setY(H.y - (cb.min.y - 0)); g.add(cr);
      g.position.set(x, top, z); g.rotation.y = W.STALL.ry + Math.PI; HC.scene.add(g); shade(g); glow(new V3(x, top + 0.7, z), 0xffb060, 0.9, 5); rat = { g, y: top, t: 0 };
      const say = ['He regards you. He has the bearing of someone who has eaten better than you today.', 'His Majesty twitches one whisker. You feel dismissed.', 'He squeaks. It has the cadence of a royal decree.', 'You bow. He does not. That is how it works.']; let i = 0;
      inter({ pos: new V3(x, W.heightAt(x, z), z), r: 2.1, label: () => HC.Items.inv.some(q => q.b === 'bread') && !has('ratking') ? 'Offer the Rat King your bread' : 'Bow to the Rat King', act: () => {
        play('squeak', g.position, 0.9); rat.hop = 0.5;
        if (HC.Items.inv.some(q => q.b === 'bread') && !has('ratking')) { HC.Items.takeBase('bread', 1); HC.Items.give('feather', 3, 1); msg('He eats the whole loaf without breaking eye contact, then pushes something shiny toward you.'); found('ratking'); } else msg(has('ratking') ? pick(['He remembers the bread.', 'His Majesty allows you to continue existing.']) : say[i++ % say.length] + (i > 2 ? ' (He might like some black bread.)' : ''));
      } });
    }
    // ---- a horseless carriage, half buried by the hamlet
    if (HC.assets.corolla) {
      const [x, z] = W.clearSpot(-98, 168, 3.2), y = W.heightAt(x, z), c = W.clone('corolla'); const h = size(c).y;
      c.traverse(o => { if (!o.isMesh) return; o.material = (Array.isArray(o.material) ? o.material : [o.material]).map(q => { const n = q.clone(); if (n.color) n.color.lerp(new THREE.Color(0x3a4a24), 0.8).multiplyScalar(0.32); if (n.roughness !== undefined) { n.roughness = 0.95; n.metalness = 0.05; } return n; }); if (o.material.length === 1) o.material = o.material[0]; });
      const g = new THREE.Group(); c.position.y = -new THREE.Box3().setFromObject(c).min.y; g.add(c); g.position.set(x, y - h * 0.34, z); g.rotation.set(0.10, 2.3, 0.13); HC.scene.add(g); shade(g); W.placed.push({ o: g, r: 3, under: false, name: 'corolla' }); W.addBox(x, z, 1.0, 2.2, 2.3);
      const eyes = [sprite(0xffe0a0, 0.0, 1), sprite(0xffe0a0, 0.0, 1)]; eyes.forEach((s, i) => { s.position.copy(new V3((i ? 0.62 : -0.62), h * 0.48, 2.1)); g.add(s); }); let n = 0;
      inter({ pos: new V3(x, y, z), r: 3.4, label: () => n ? 'Press the wheel again' : 'Read the note on the horseless carriage', act: () => { if (!n++) { G().api && openNote('sx_car'); found('carriage'); return; } G().sound('horn', g.position, 1.1); eyes.forEach(s => { timed(1.1, (dt, t) => { s.scale.setScalar(2.2 * (Math.sin(t * 16) > 0 ? 1 : 0.2)); }, () => s.scale.setScalar(0.0001)); }); if (n === 4) msg('Somewhere in the trees, something honks back.'); if (n === 4) play('horn', new V3(x - 60, y, z + 40), 1.2, { delay: 1.8 }); } });
      eyes.forEach(s => s.scale.setScalar(0.0001));
    }
    // ---- five graves with a sense of humour
    const read = new Set(['sx_g1', 'sx_g2', 'sx_g3', 'sx_g4', 'sx_g5'].filter(k => m.notesRead.has(k)));
    for (let i = 0; i < 5; i++) { const [x, z] = W.clearSpot(53 + i * 2.7, -12 + i * 1.6, 0.8), g = W.place('grave', x, z, -0.55 + (i % 2) * 0.12, 0.95, -0.05); g.rotation.z = (i - 2) * 0.035; W.addCircle(x, z, 0.4); shade(g);
      inter({ pos: at(x, z), r: 1.7, label: 'Read the headstone', act: () => { openNote('sx_g' + (i + 1)); read.add('sx_g' + (i + 1)); if (read.size === 5) setTimeout(() => found('graves'), 600); } }); }
    // ---- knocking on doors
    let knocks = 0; const LINES = ['Nobody answers.', 'Nobody answers, but the floorboards do.', 'Something on the other side knocks back. Same rhythm.', '"We gave at the church," says a very old voice.', 'The light inside goes out.', '"There are thirteen houses in this village," says the voice, "and you have to pick on this one."'];
    W.houses.forEach((h, i) => { if (i === 0 || i === 3) return; const d = h.userData.kind === 'house_c' ? 3.4 : h.userData.kind === 'house_b' ? 3.5 : 4.5, p = h.position.clone().add(new V3(Math.sin(h.rotation.y) * d, 0, Math.cos(h.rotation.y) * d)); p.y = W.heightAt(p.x, p.z); let busy = 0;
      inter({ pos: p, r: 1.5, label: 'Knock', act: () => { if (nowS() < busy) return; busy = nowS() + 2.6; const d2 = h.position.clone().setY(h.position.y + 1.4); play('knock', p.clone().setY(p.y + 1.4), 1); const n = knocks++;
        if (n === 2) { play('knock', d2, 1, { delay: 1.3 }); } if (n === 3 || n === 5) play('creak', d2, 0.8, { delay: 0.9 });
        setTimeout(() => { msg(LINES[Math.min(n, LINES.length - 1)]); if (n === 5) { play('door_shut', d2, 1.3); G().shakeA = Math.max(G().shakeA || 0, 0.3); found('knock'); } }, 1500); } }); });
    // ---- the last camp
    { const [x, z] = W.clearSpot(372, -322, 3.4), y = W.heightAt(x, z); [['deadtrunk', -1.9, 0.6, 1.2, 1], ['crate', 1.6, -0.9, 0.5, 0.75], ['lamppost', 2.2, 1.6, 2.2, 1], ['wagon', -0.4, -4.2, 1.3, 1]].forEach(([n, dx, dz, r, s]) => { if (!HC.assets[n]) return; shade(W.place(n, x + dx, z + dz, r, s)); W.addCircle(x + dx, z + dz, n === 'wagon' ? 1.4 : 0.6); });
      if (HC.assets.brazier) { shade(W.place('brazier', x, z, 0, 0.8)); W.addCircle(x, z, 0.45); } W.addLight(new V3(x, W.heightAt(x, z) + 1.36, z), 0xff8a3a, 2.4, 14, 0.4);
      let took = has('camp'); inter({ pos: new V3(x + 1.6, y, z - 0.9), r: 2.6, label: 'Read the page on the crate', act: () => { openNote('sx_camp'); if (!took) { took = true; HC.Items.give('elixir', 3, 2); HC.Items.give('skull', 3, 1); } found('camp'); } }); }
    // ---- the winter feast (18 December to 6 January): a lit pine in the square and a gift for you every day
    if (winter) {
      const [x, z] = W.clearSpot(-3.5, 21, 2.0), y = W.heightAt(x, z), t = W.place('pine3', x, z, 0.4, 0.82); shade(t); W.addCircle(x, z, 0.6);
      const n = 150, a = new Float32Array(n * 3), c = new Float32Array(n * 3), H = size(t).y, pal = [0xffb040, 0xff4030, 0x60c0ff, 0x70e070, 0xffe0a0].map(h => new THREE.Color(h));
      for (let i = 0; i < n; i++) { const k = i / n, r = (1 - k) * 1.65 + 0.08, w = k * 44; a.set([Math.cos(w) * r, H * (0.20 + k * 0.76), Math.sin(w) * r], i * 3); const q = pal[i % 5]; c.set([q.r, q.g, q.b], i * 3); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(a, 3)); geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial(addM({ size: 0.26, vertexColors: true, map: HC.FX.dot }))); pts.position.set(x, y, z); pts.frustumCulled = false; HC.scene.add(pts);
      const star = sprite(0xffe090, 1.5, 0.95); star.position.set(x, y + H * 1.0, z); HC.scene.add(star); glow(new V3(x, y + 2.2, z), 0xffb060, 2.4, 14); tree = { pts, star, t: 0 };
      [[0x7c1a16, 0xd8b45a, 0.55], [0x1f4a2c, 0xc9c2b0, 0.42], [0x2a2f5a, 0xd8b45a, 0.36]].forEach(([col, rib, s], i) => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), new THREE.MeshStandardMaterial({ color: col, roughness: 0.75 })), rm = new THREE.MeshStandardMaterial({ color: rib, roughness: 0.4, metalness: 0.4 }); g.add(b, new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.82, s * 0.16), rm), new THREE.Mesh(new THREE.BoxGeometry(s * 0.16, s * 0.82, s * 1.02), rm)); const aa = 0.9 + i * 0.65, gx = x + Math.sin(aa) * 1.45, gz = z + Math.cos(aa) * 1.45; g.position.set(gx, W.heightAt(gx, gz) + s * 0.4, gz); g.rotation.y = i; HC.scene.add(g); shade(g); });
      inter({ pos: new V3(x + 1.2, y, z + 1.0), r: 2.4, label: 'Open a gift (one a day)', act: () => { if (!once('gift')) return msg('The other gifts have other names on them. Come back tomorrow.'); const it = HC.Items.random(0.55, 1); if (it) HC.Items.add(it); HC.Items.give('wine', 1, 1); m.ash += 250; play('jingle_win', null, 0.7); RUN.confetti({ targets: [Net.pid] }); msg(`For you${it ? ': ' + HC.Items.name(it) : ''}, a bottle of grave wine and 250 ashes. The tag says: "from the ones who left."`); } });
      msg('The Feast of the Long Night: there is a light in the village square.');
    }
    if (HC.Gfx && HC.Gfx.refire) HC.Gfx.refire();
    if (pendingClown) { pendingClown = false; found('clown'); }
  }
  function openNote(id) { const n = HC.NOTES[id], m = me(); m.notesRead.add(id); $('readerTitle').textContent = n.title; $('readerText').innerHTML = n.text; $('reader').classList.remove('hidden'); api().unlock(); play('page', null, 0.6); }

  // ================================================================ things that watch and wait
  const eye = { open: 0, want: 0, until: 0, stare: 0, next: 420 + Math.random() * 600 };
  function openEye(s) { eye.want = 1; eye.until = nowS() + s; }
  EV.sx_eye = e => { openEye(lim(e.s, 1, 60, 5)); play('riser', null, 0.4); };
  let lastInput = nowS(), napped = false, hourDone = '', tick = 0; const _d = new V3();
  ['mousemove', 'mousedown', 'touchstart', 'wheel'].forEach(t => addEventListener(t, () => { lastInput = nowS(); if (napped) { napped = false; if (emoting && emoting.id === 'sit') stopEmote(); } }, { passive: true }));
  function stopEmote() { if (!emoting) return; emoting = null; send({ op: 'sx_emote', pid: Net.pid, id: '' }); }
  timed(1e9, dt => {
    const m = me(); if (!m) return; if (!placed) { tick += dt; if (tick < 1.2) return; place(); }
    if (HC.Gfx) HC.Gfx.winter = winter;
    if (emoting) { if (nowS() > emoting.until) emoting = null; else if (m.pos.distanceTo(emoting.at) > 0.25 || /attack|heavy|roll|hurt|block|draw|charge|downed/.test(m.act)) stopEmote(); }
    if (rat) { rat.t += dt; rat.hop = Math.max(0, (rat.hop || 0) - dt); rat.g.position.y = rat.y + Math.abs(Math.sin(rat.hop * 12.5)) * 0.12 * (rat.hop > 0 ? 1 : 0); rat.g.scale.y = 1 + Math.sin(rat.t * 3) * 0.02; }
    if (tree) { tree.t += dt; tree.pts.material.opacity = 0.75 + 0.25 * Math.sin(tree.t * 2.2); tree.star.scale.setScalar(1.4 + 0.18 * Math.sin(tree.t * 1.7)); const v = m.pos.x < 1500 && Math.hypot(m.pos.x - tree.pts.position.x, m.pos.z - tree.pts.position.z) < 110; tree.pts.visible = tree.star.visible = v; }
    // the eclipse
    const out = m.pos.x < 1500 && (G().dayVis || 0) < 0.3, u = W.skyMat.uniforms.eye; api().camera().getWorldDirection(_d);
    if (out && _d.dot(HC.Gfx.SUN) > 0.978 && !eye.want) { eye.stare += dt; if (eye.stare > 13) { eye.stare = -40; openEye(4.5); play('riser', null, 0.7); play('whisper', null, 0.8, { delay: 1.2 }); setTimeout(() => { if (!found('gaze')) msg('It remembers your face.'); else msg('It looked back.'); }, 2600); } } else eye.stare = Math.min(eye.stare + (eye.stare < 0 ? dt : 0), Math.max(0, eye.stare - dt * 3));
    if (out && (eye.next -= dt) < 0) { eye.next = 500 + Math.random() * 900; openEye(0.9); }       // now and then, when nobody is sure
    if (eye.want && nowS() > eye.until) eye.want = 0;
    eye.open += (eye.want - eye.open) * Math.min(1, dt * (eye.want ? 2.6 : 7)); if (u) u.value = eye.open < 0.01 ? 0 : eye.open;
    // left alone long enough, you nod off
    if (!napped && nowS() - lastInput > 150 && !m.downed && !m.driving && !G().activeBoss && !api().overlayOpen() && m.pos.x < 1500 && !document.hidden) { napped = true; emote('sit'); play('moan', null, 0.25, { rate: 0.5 }); setTimeout(() => { if (napped) { msg('Your eyes close. For a moment there is sunlight, and somebody is calling you in for supper.'); found('nap'); } }, 5000); }
    // half past three and three minutes
    const h = new Date(), k = h.getHours() % 12 === 3 && h.getMinutes() === 33 ? h.toDateString() + h.getHours() : ''; if (k && k !== hourDone) { hourDone = k; api().ringBell(); play('scream_far', null, 0.35, { delay: 5 }); openEye(6); setTimeout(() => msg(h.getHours() === 3 ? 'It is 3:33. You should be asleep. So should it.' : 'It is 3:33 somewhere dark.'), 4000); }
  });
  // the old way
  const CODE = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA']; let ci = 0;
  addEventListener('keydown', e => { if (e.repeat) return; ci = e.code === CODE[ci] ? ci + 1 : e.code === CODE[0] ? (ci === 2 ? 2 : 1) : 0; if (ci < CODE.length) return; ci = 0; const m = me(); if (!m || !G().started) return;
    api().areaBanner('30 LIVES'); play('jingle_win', null, 1); m.hp = m.maxHp; m.flasks = m.maxFlasks; send({ op: 'sx_old', pid: Net.pid }); if (!found('konami')) msg('You still only have the one.'); });
  EV.sx_old = e => { const p = G().players.get(e.pid); if (!p) return; RUN.rainbow({ targets: [p.id], a: { s: 12 } }); RUN.bighead({ targets: [p.id], a: { mul: 1.8, s: 12 } }); RUN.confetti({ targets: [p.id] }); };
  // the very serious title
  let pokes = 0, pendingClown = false; const H1 = document.querySelector('#title h1');
  if (H1) { H1.style.cursor = 'default'; H1.addEventListener('click', () => { if (++pokes < 7) { H1.style.transform = `rotate(${(pokes % 2 ? 1 : -1) * pokes * 0.35}deg)`; return; } pokes = 0; pendingClown = true; const old = H1.textContent; H1.style.transform = 'none'; H1.innerHTML = old.replace('CROWN', 'CLOWN'); H1.classList.add('clown'); HC.Audio.init(); HC.Audio.resume(); [0, 260, 520].forEach(t => setTimeout(() => play('horn', null, 0.7), t)); setTimeout(() => { H1.textContent = old; H1.classList.remove('clown'); }, 4200); }); }

  // ================================================================ commands
  const wx = (d, kind) => ({ ...WD, cat: 'Sky', label: d[0], desc: d[1], params: [sec(kind, 1200)] });
  Object.assign(AC.COMMANDS, {
    storm: wx(['Storm', 'Rain, wind, thunder and lightning'], 120), mist: wx(['Heavy mist', 'The ground disappears'], 120), clearsky: wx(['Clear sky', 'No rain, snow or mist'], 300),
    starfall: wx(['Starfall', 'Shooting stars cross the sky'], 40), gaze: { ...WD, cat: 'Secrets', label: 'The gaze', desc: 'The eclipse opens its eye', params: [sec(6, 60)] },
    prop: { ...P, cat: 'Fun', label: 'Disguise', desc: 'Turn them into an object. Run again to turn back', self: true, params: [sel('m', 'object', () => Object.entries(PROPS), 'crate'), sec(120, 1800)] },
    petrify: { ...P, cat: 'Pranks', label: 'Petrify', desc: 'Turned to stone where they stand', params: [sec(6, 60)] },
    tag: { ...P, cat: 'Fun', label: 'Name tag', desc: 'Float any text over their head (empty = remove)', self: true, params: [{ k: 'text', type: 'text', label: 'text', def: '' }] },
    mirrors: { ...P, cat: 'Fun', label: 'Mirror images', desc: 'Copies of them that do everything they do', self: true, params: [num('n', 'copies', 3, 1, 5), sec(30, 300)] },
    bury: { ...P, cat: 'Silly', label: 'Bury', desc: 'The ground swallows them, then spits them out', params: [sec(4, 20)] },
    belldrop: { ...P, cat: 'Silly', label: 'Bell drop', desc: 'A church bell lands on them. They are inside it now', params: [sec(4, 20)] },
    ratswarm: { ...P, cat: 'Silly', label: 'Rat swarm', desc: 'A dozen rats run circles around them', self: true, params: [num('n', 'rats', 10, 1, 20), sec(20, 120)] },
    stalker: { ...P, cat: 'Pranks', label: 'Stalker', desc: 'A statue only they can see. It moves when they look away', params: [sec(45, 300)] },
    invert: { ...P, cat: 'Pranks', label: 'Negative', desc: 'Their colours turn inside out', params: [sec(15, 120)] },
    dream: { ...P, cat: 'Pranks', label: 'Dream', desc: 'Everything goes soft and bright', params: [sec(20, 300)] },
    hacker: { ...P, cat: 'Pranks', label: 'Green screen', desc: 'Their world turns terminal green', params: [sec(20, 300)] },
    carrain: { ...WD, cat: 'Battle', label: 'Car rain', desc: 'It is raining Corollas', params: [num('n', 'cars', 7, 1, 12)] },
    bladestorm: { ...WD, cat: 'Battle', label: 'Blade storm', desc: 'Greatswords fall from the sky in front of you', params: [num('n', 'blades', 24, 5, 40)] },
    tornado: { ...WD, cat: 'Battle', label: 'Tornado', desc: 'A twister wanders off in front of you and throws whatever it touches', params: [sec(12, 40)] },
    ally: { ...P, cat: 'Battle', label: 'Ghost knight', desc: 'A dead knight rises and fights beside them', self: true, params: [sec(60, 600)] },
    danceparty: { ...WD, cat: 'Battle', label: 'Dance, all of you', desc: 'Every enemy nearby drops everything and dances', params: [sec(12, 60), num('r', 'metres', 35, 5, 120)] },
    race: { ...WD, cat: 'Games', label: 'Race', desc: 'A beacon appears somewhere. First to touch it wins', params: [num('r', 'metres', 80, 20, 250)] },
    treasure: { ...WD, cat: 'Games', label: 'Treasure hunt', desc: 'Hides a chest nearby. Hotter, colder... the first to reach it keeps what is inside', params: [num('r', 'metres', 45, 10, 150)] },
    prophunt: { ...WD, cat: 'Games', label: 'Prop hunt', desc: 'Everyone but one becomes an object and hides; the seeker finds them by bumping into them (2+ players)', params: [num('hide', 'hiding s', 20, 5, 90), sec(120, 600)] },
  });
  const PROPS = { crate: 'Crate', statue: 'Statue', bush: 'Bush', grave: 'Gravestone', well: 'Well', lamppost: 'Lamppost', pew: 'Pew', brazier: 'Brazier', sarcophagus: 'Sarcophagus', deadtree1: 'Dead tree', rockm1: 'Rock', shrine: 'Shrine' };
  Object.assign(FILT, { invert: 'invert(1) hue-rotate(180deg)', dream: 'blur(1.6px) brightness(1.35) saturate(1.5) contrast(0.9)', hacker: 'grayscale(1) sepia(1) hue-rotate(62deg) saturate(5) brightness(0.9) contrast(1.25)' });
  const weather = (kind, e, d, line) => { HC.Gfx.setWeather(kind, lim(e.a.s, 1, 1200, d)); if (line) msg(line); };
  function disguise(p, model, s) {
    if (p.xProp) { p.xProp.until = 0; p.xProp = null; } if (!model || !HC.assets[model]) return;
    const o = W.clone(model), b = new THREE.Box3().setFromObject(o); o.position.y = -Math.max(-0.4, Math.min(0.4, b.min.y)); if (model === 'statue') o.scale.multiplyScalar(1.5); shade(o); const root = p.avatar.root, was = new Map(); root.add(o); flash(p.pos.clone().setY(p.pos.y + 1), 0xc8b89a, 3, 0.35); play('drop_item', p.pos, 0.9);
    p.xProp = timed(s, () => { if (!G().players.has(p.id)) return false; root.children.forEach(c => { if (c === o) return; if (!was.has(c)) was.set(c, c.visible); c.visible = false; }); }, () => { root.remove(o); was.forEach((v, c) => { c.visible = v; }); flash(p.pos.clone().setY(p.pos.y + 1), 0xc8b89a, 3, 0.35); });
    if (p.local && p.lantern) { p.lantern = false; p.avatar.setLantern(false); }
  }
  const tagSprite = (text, col) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.font = "600 64px Cinzel, serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(text, 512, 64, 1000); g.fillStyle = col; g.fillText(text, 512, 64, 1000); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(3.2, 0.4, 1); return s; };
  // something heavy falls and stays a while
  function drop(o, p, from, tFall, stay, land, end) { let hit = false; o.position.copy(p).setY(p.y + from); return timed(tFall + stay, (dt, t) => { if (t < tFall) { const k = t / tFall; o.position.y = p.y + from * (1 - k * k); } else if (!hit) { hit = true; o.position.y = p.y; land(); } }, end, o); }
  const shake = (p, r, a) => { const m = me(); if (m && m.pos.distanceTo(p) < r) G().shakeA = Math.max(G().shakeA || 0, a); };
  Object.assign(RUN, {
    storm(e) { weather('storm', e, 120, 'The sky splits open.'); }, rain(e) { weather('rain', e, 60, 'The heavens open.'); }, snow(e) { weather('snow', e, 60, 'Snow begins to fall.'); }, mist(e) { weather('mist', e, 120, 'The mist comes up to meet you.'); }, clearsky(e) { weather('clear', e, 300, 'The sky clears. As much as it ever does.'); },
    starfall(e) { const s = lim(e.a.s, 1, 1200, 40); msg('The stars are falling.'); let next = 0;
      timed(s, (dt, t) => { if (t < next) return; next = t + 0.25 + Math.random() * 0.9; const c = api().camera().position; if (c.x > 1500) return; const a = Math.random() * 6.28, h = 0.45 + Math.random() * 0.6, st = new V3(Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)).multiplyScalar(420), v = new V3(-Math.sin(a) * (Math.random() < 0.5 ? 1 : -1), -0.55, Math.cos(a)).normalize(), L = 60 + Math.random() * 50;
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1.6, 1.6, 1.9, 0, 0, 0], 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial(addM({ vertexColors: true, fog: false }))); l.frustumCulled = false;
        timed(1.1, (dt2, q) => { const cam = api().camera().position, A2 = cam.clone().add(st).addScaledVector(v, q * 230), B2 = A2.clone().addScaledVector(v, -L * Math.min(1, q * 3)), P2 = g.attributes.position; P2.setXYZ(0, A2.x, A2.y, A2.z); P2.setXYZ(1, B2.x, B2.y, B2.z); P2.needsUpdate = true; l.material.opacity = Math.sin(Math.min(1, q / 1.1) * Math.PI); }, null, l); }); },
    gaze(e) { EV.sx_eye({ s: e.a.s }); api().areaBanner('IT IS AWAKE'); play('knell', null, 0.8); },
    prop(e) { players(e).forEach(p => { if (p.xProp) return disguise(p, null); disguise(p, PROPS[e.a.m] ? e.a.m : 'crate', lim(e.a.s, 1, 1800, 120)); }); },
    petrify(e, c) { const s = lim(e.a.s, 1, 60, 6); players(e).forEach(p => { dye(p, 0x77756f); play('stone', p.pos, 1); const f = p.avatar.rig; f.frozen = true; timed(s, null, () => { f.frozen = false; undye(p); HC.FX.spawn('stone', p.pos.clone().setY(p.pos.y + 1)); play('stone', p.pos, 0.8); }); }); if (c.mine) { freezeMe(s); msg('You cannot feel your hands. Or anything else.'); } },
    tag(e) { const t = String(e.a.text || '').slice(0, 32); players(e).forEach(p => { if (p.xTag) { p.xTag.until = 0; p.xTag = null; } if (!t.trim()) return; const s = tagSprite(t, '#f0dca8'); s.position.y = 2.45; p.avatar.root.add(s); p.xTag = timed(1e9, () => G().players.has(p.id), () => { p.avatar.root.remove(s); s.material.map.dispose(); s.material.dispose(); }); }); },
    mirrors(e) { const n = lim(e.a.n, 1, 5, 3), s = lim(e.a.s, 1, 300, 30);
      players(e).forEach(p => { const L = []; for (let i = 0; i < n; i++) { const av = new HC.Avatar(p.cls, 0x8a8a9a, p.name); if (p.avatar.look) try { av.setLook(p.avatar.look); } catch (x) { } HC.scene.add(av.root); const a = (i + 1) / (n + 1) * 6.283; L.push([av, a]); }
        timed(s, dt => { if (!G().players.has(p.id)) return false; L.forEach(([av, a]) => { av.pos.set(p.pos.x + Math.sin(p.yaw + a) * 1.9, 0, p.pos.z + Math.cos(p.yaw + a) * 1.9); av.pos.y = ground(av.pos.x, av.pos.z, p.pos.y); av.yaw = p.yaw; av.speed = p.avatar.speed; av.act = p.avatar.act; av.actT = p.avatar.actT; av.actDur = p.avatar.actDur; av.combo = p.avatar.combo; av.pose = p.avatar.pose; av.update(dt); }); }, () => L.forEach(([av]) => { flash(av.pos.clone().setY(av.pos.y + 1), 0x9ab8ff, 2.5, 0.3); HC.scene.remove(av.root); })); }); },
    bury(e, c) { const s = lim(e.a.s, 1, 20, 4); players(e).forEach(p => { let t = 0, y0 = null; HC.FX.spawn('dust', p.pos.clone()); play('gate', p.pos, 0.8); sayOver(p, 'help', '#c8b89a', 22, 1.2);
        post(p, 'bury', (r, dt) => { if (y0 === null) y0 = r.model.position.y; t += dt; const k = t < 1.1 ? t / 1.1 : t > s + 0.9 ? Math.max(0, 1 - (t - s - 0.9) * 5) : 1; r.model.position.y = y0 - k * 2.3; }); timed(s + 1.2, null, () => { post(p, 'bury'); p.avatar.rig.model.position.y = y0 || 0; boom(p.pos.clone(), 0x8a7a5a, 3); if (p.local) { const m = me(); m.vy = 11; m.airOff = Math.max(m.airOff || 0, 0.1); } }); }); if (c.mine) freezeMe(s + 1.2); },
    belldrop(e, c) { const s = lim(e.a.s, 1, 20, 4); players(e).forEach(p => { const src = W.clone('church').getObjectByName('bell'); if (!src) return; src.position.set(0, 0, 0); const g = new THREE.Group(); g.add(src); const b = new THREE.Box3().setFromObject(g), k = 2.7 / (b.max.y - b.min.y); src.scale.multiplyScalar(k); src.position.y = -b.min.y * k; shade(g); const at0 = p.pos.clone();
        drop(g, at0, 16, 0.55, s, () => { play('bell', at0, 2.4, { rev: 1.5 }); play('clang', at0, 1.2, { rate: 0.5 }); ring(at0, 0xffd890, 9, 0.8); HC.FX.spawn('dust', at0.clone()); shake(at0, 25, 0.7); if (p.local) { msg('DONG.'); G().fxRing = 1; } }, () => { flash(at0.clone().setY(at0.y + 1), 0xffd890, 4, 0.4); }); }); if (c.mine) { freezeMe(s + 0.55); const m = me(); setTimeout(() => { m.blindT = Math.min(1.2, s); }, 560); } },
    ratswarm(e) { const n = lim(e.a.n, 1, 20, 10), s = lim(e.a.s, 1, 120, 20); if (!HC.assets.rat) return; players(e).forEach(p => { const L = [], grp = new THREE.Group(); for (let i = 0; i < n; i++) { const r = W.clone('rat'), z = size(r); r.scale.multiplyScalar((0.7 + Math.random() * 0.35) / Math.max(z.x, z.y, z.z)); r.traverse(o => { o.frustumCulled = false; }); const h = new THREE.Group(); h.add(r); grp.add(h); L.push([h, Math.random() * 6.28, 1.1 + Math.random() * 1.7, 2.4 + Math.random() * 2, Math.random() * 9]); }
        play('squeak', p.pos, 1); let sq = 0; timed(s, (dt, t) => { if (!G().players.has(p.id)) return false; L.forEach(([h, a, r, w, o]) => { const q = a + t * w, R = r + Math.sin(t * 1.7 + o) * 0.35, x = p.pos.x + Math.cos(q) * R, z = p.pos.z + Math.sin(q) * R; h.position.set(x, ground(x, z, p.pos.y) + Math.abs(Math.sin(t * 13 + o)) * 0.05, z); h.rotation.y = -q; }); if (t > sq) { sq = t + 0.5 + Math.random(); play('squeak', p.pos, 0.5); play('patter', p.pos, 0.6); } }, null, grp); }); },
    stalker(e, c) { if (!c.mine) return; const s = lim(e.a.s, 5, 300, 45), m = me(), o = W.clone('statue'); o.scale.multiplyScalar(1.65); shade(o); const p = m.pos.clone().add(new V3(-Math.sin(m.camYaw) * 17, 0, -Math.cos(m.camYaw) * 17)); p.y = ground(p.x, p.z, m.pos.y); const f = new V3(); let step = 0;
      timed(s, dt => { const cam = api().camera(); cam.getWorldDirection(f); const v = p.clone().setY(p.y + 1.5).sub(cam.position), d = v.length(), seen = f.dot(v.normalize()) > 0.62, D = p.clone().sub(m.pos).setY(0).length();
        if (!seen) { const w = m.pos.clone().sub(p).setY(0).normalize(); if (D > 1.5) p.addScaledVector(w, Math.min(5.2 * dt, D - 1.5)); p.y = ground(p.x, p.z, m.pos.y); o.rotation.y = Math.atan2(w.x, w.z); if ((step -= dt) < 0) { step = 0.65; play('stone', p, 0.5, { rate: 0.6 }); } } o.position.copy(p);
        if (D < 2 && seen) { play('screech', null, 1.2); play('stinger', null, 1); G().dmgFlash = 0.9; G().shakeA = 0.9; HC.FX.spawn('stone', p.clone().setY(p.y + 1)); msg('There was nothing there. Was there?'); return false; } }, null, o); },
    invert(e, c) { if (c.mine) screenFx('invert', lim(e.a.s, 1, 120, 15)); }, dream(e, c) { if (c.mine) { screenFx('dream', lim(e.a.s, 1, 300, 20)); play('holy', null, 0.6); } }, hacker(e, c) { if (c.mine) screenFx('hacker', lim(e.a.s, 1, 300, 20)); },
    carrain(e) { const n = lim(e.a.n, 1, 12, 7); if (!HC.assets.corolla) return; play('horn', null, 0.9); api().areaBanner('CLOUDY WITH A CHANCE OF COROLLA');
      for (let i = 0; i < n; i++) { const r = Math.sin(i * 91.7 + e.pos[0]) * 0.5, q = Math.sin(i * 37.3 + e.pos[2]), c = front(e, 9 + (i % 4) * 5), sd = e.yaw + 1.57; c.x += Math.sin(sd) * q * 11; c.z += Math.cos(sd) * q * 11; c.y = ground(c.x, c.z, e.pos[1]);
        setTimeout(() => { const g = new THREE.Group(), car = W.clone('corolla'); car.position.y = -new THREE.Box3().setFromObject(car).min.y; g.add(car); g.rotation.set(r * 0.5, i * 1.9, r * 0.7); shade(g); drop(g, c, 45, 0.9, 11, () => { play('crash', c, 1.3, { force: 20 }); HC.FX.spawn('dust', c.clone()); HC.FX.spawn('spark', c.clone().setY(c.y + 1)); ring(c, 0xffd0a0, 6, 0.5); shake(c, 28, 0.6); if (i % 3 === 0) play('horn', c, 0.8, { delay: 0.6 }); if (Net.isHost()) live().forEach(en => { const d = en.pos.distanceTo(c); if (d < 4.5) hostHit(en, Math.round((en.boss ? 120 : 320) * (1 - d / 6)), 120, c, e.byPid); }); }, () => flash(c.clone().setY(c.y + 1), 0xffb060, 5, 0.4)); }, i * 330); } },
    bladestorm(e) { const n = lim(e.a.n, 5, 40, 24); play('draw_blade', null, 1); msg('Steel falls like rain.'); const kinds = ['greatsword', 'sword', 'broadsword', 'katana'].filter(k => HC.assets[k]);
      for (let i = 0; i < n; i++) { const q = Math.sin(i * 57.1 + e.pos[2]), c = front(e, 6 + (i / n) * 18), sd = e.yaw + 1.57; c.x += Math.sin(sd) * q * 7; c.z += Math.cos(sd) * q * 7; c.y = ground(c.x, c.z, e.pos[1]);
        setTimeout(() => { const g = new THREE.Group(), w = W.clone(kinds[i % kinds.length]), b = new THREE.Box3().setFromObject(w), z = b.getSize(new V3()), h = new THREE.Group(); w.position.copy(b.getCenter(new V3())).multiplyScalar(-1); h.add(w); if (z.x > z.y && z.x > z.z) h.rotation.z = -Math.PI / 2; else if (z.z > z.y) h.rotation.x = Math.PI / 2; else h.rotation.z = Math.PI; const L = Math.max(z.x, z.y, z.z), k = 2.9 / L; h.scale.setScalar(k); h.position.y = 2.9 * 0.36; g.add(h); g.rotation.set(q * 0.22, i, Math.cos(i) * 0.2); shade(g);
          drop(g, c, 24, 0.42, 9, () => { play(i % 2 ? 'clang' : 'chop', c, 0.7); HC.FX.spawn('spark', c.clone().setY(c.y + 0.3)); shake(c, 12, 0.18); if (Net.isHost()) live().forEach(en => { if (en.pos.distanceTo(c) < 2.6) hostHit(en, en.boss ? 45 : 130, 40, c, e.byPid); }); }); }, i * 85); } },
    tornado(e) { const s = lim(e.a.s, 1, 40, 12), c = front(e, 9), n = 420, geo = new THREE.BufferGeometry(), a = new Float32Array(n * 3), S = []; for (let i = 0; i < n; i++) S.push([Math.random(), Math.random() * 6.28, 0.7 + Math.random() * 0.6]); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x575149, size: 1.15, map: HC.FX.dot, transparent: true, opacity: 0.3, depthWrite: false })); pts.frustumCulled = false; msg('The wind finds its feet.'); let hit = 0, au = 0, flung = 0;
      timed(s, (dt, t) => { const y = (e.yaw || 0) + Math.sin(t * 0.7) * 0.9; c.x += Math.sin(y) * 2.6 * dt; c.z += Math.cos(y) * 2.6 * dt; c.y = ground(c.x, c.z, e.pos[1]); const g = Math.min(1, t, s - t); pts.position.copy(c);
        for (let i = 0; i < n; i++) { const [h, o, w] = S[i], hh = (h + t * 0.13 * w) % 1, r = (0.35 + hh * hh * 4.4) * g, q = o + t * (9 - hh * 4.5) * w; a[i * 3] = Math.cos(q) * r + Math.sin(t * 1.3 + hh * 3) * hh; a[i * 3 + 1] = hh * 13 * g; a[i * 3 + 2] = Math.sin(q) * r; } geo.attributes.position.needsUpdate = true;
        if (t > au) { au = t + 1.1; play('swing_heavy', c, 1.4, { rate: 0.35 }); } const m = me(), d = m.pos.distanceTo(c); if (d < 3 && t > flung && !m.downed && !m.flying) { flung = t + 2.5; m.vy = 13; m.airOff = Math.max(m.airOff || 0, 0.1); msg('Up you go.'); } shake(c, 10, 0.12);
        if (Net.isHost()) { live().forEach(en => { const q = en.pos.distanceTo(c); if (q < 14 && q > 0.8 && !en.boss) { const v = c.clone().sub(en.pos).setY(0).normalize(), k = Math.min(q, (9 - q * 0.4) * dt); push(en, (v.x - v.z * 0.9) * k, (v.z + v.x * 0.9) * k); } }); if ((hit -= dt) < 0) { hit = 0.5; live().forEach(en => { if (en.pos.distanceTo(c) < 3.6) hostHit(en, en.boss ? 20 : 45, 40, c, e.byPid); }); } } }, null, pts); },
    ally(e) { const s = lim(e.a.s, 1, 600, 60); players(e).forEach(p => { if (p.xAlly) p.xAlly.until = 0; const rig = new HC.Rig('knight'), pos = p.pos.clone().add(new V3(1.6, 0, 1)); let yaw = p.yaw, atk = 0, cd = 0; rig.root.traverse(o => { if (!o.isMesh) return; const f = q => { const n = q.clone(); n.transparent = true; n.opacity = 0.5; n.depthWrite = true; if (n.emissive) { n.emissive.setHex(0x2a5cff); n.emissiveMap = null; n.emissiveIntensity = 0.45; } return n; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); }); flash(pos.clone().setY(pos.y + 1), 0x6f9aff, 5, 0.6); play('moan', pos, 0.8); if (p.local) msg('A dead knight kneels to you, and draws.');
        p.xAlly = timed(s, dt => { if (!G().players.has(p.id)) return false; let best = null, bd = 15; live().forEach(en => { if (en.dancing) return; const d = en.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = en; } }); const goal = best ? best.pos : p.pos.clone().add(new V3(Math.sin(p.yaw + 2.2) * 1.9, 0, Math.cos(p.yaw + 2.2) * 1.9)), v = goal.clone().sub(pos).setY(0), d = v.length(), stop = best ? 1.7 + (best.boss ? 1.2 : 0) : 0.4; if (d > 32) pos.copy(p.pos);
          const mv = d > stop && atk <= 0; if (mv) { v.normalize(); pos.addScaledVector(v, Math.min(d - stop, (d > 6 ? 6.2 : 3.4) * dt)); } if (v.lengthSq() > 1e-4 && (mv || best)) yaw += HC.angDiff(yaw, Math.atan2(v.x, v.z)) * Math.min(1, dt * 9); pos.y = ground(pos.x, pos.z, p.pos.y); cd -= dt; atk -= dt;
          if (best && d <= stop + 0.5 && cd <= 0) { cd = 1.5; atk = 0.85; rig.play('Sword_Attack', { loop: false, restart: true, fade: 0.1 }); play('swing_heavy', pos, 0.8); const T = best; setTimeout(() => { if (T.alive) { play('hit_armor', T.pos, 0.7); if (Net.isHost()) hostHit(T, T.boss ? 35 : 55, 30, pos.clone(), p.id); } }, 380); } else if (atk <= 0) rig.play(mv ? (d > 6 ? 'Jog_Fwd_Loop' : 'Walk_Loop') : 'Sword_Idle', { fade: 0.2 });
          rig.root.position.copy(pos); rig.root.rotation.y = yaw; rig.update(dt); }, () => { flash(pos.clone().setY(pos.y + 1), 0x6f9aff, 5, 0.6); }, rig.root); }); },
    danceparty(e) { const s = lim(e.a.s, 1, 60, 12), r = lim(e.a.r, 5, 120, 35), c = vec(e.pos); let n = 0; live().forEach(en => { if (en.pos.distanceTo(c) < r) { danceEnemy(en, s); n++; } }); play('jingle_win', null, 0.8); api().areaBanner(n ? 'EVERYBODY' : 'NOBODY CAME'); },
    race(e, c) { if (c.host) hide('race', e, lim(e.a.r, 20, 250, 80)); }, treasure(e, c) { if (c.host) hide('treasure', e, lim(e.a.r, 10, 150, 45)); },
    prophunt(e, c) { if (!c.host) return; const ids = [...G().players.keys()]; if (ids.length < 2) { msg('Prop hunt needs at least two players. (Try /prop on yourself.)'); return; } if (hunt) { msg('A hunt is already on.'); return; } const ks = Object.keys(PROPS); send({ op: 'sx_hunt', seeker: pick(ids), hide: lim(e.a.hide, 5, 90, 20), s: lim(e.a.s, 20, 600, 120), props: ids.map(id => [id, pick(ks)]) }); },
  });

  // ================================================================ small games (the host picks and keeps score)
  function hide(kind, e, r) { for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, d = r * (0.6 + Math.random() * 0.4), x = e.pos[0] + Math.cos(a) * d, z = e.pos[2] + Math.sin(a) * d; if (e.pos[0] > 1500 ? !W.walkable(x, z) : Math.hypot(x, z) > 560 || W.blocked(x, z, 1)) continue; return send({ op: 'sx_goal', kind, id: Date.now().toString(36), p: [x, ground(x, z, e.pos[1]), z] }); } msg('No room for that here.'); }
  let goal = null, hunt = null;
  EV.sx_goal = e => { if (goal) goal.fx.until = 0; const p = vec(e.p), grp = new THREE.Group(), race = e.kind === 'race'; grp.position.copy(p);
    if (race) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 90, 20, 1, true), new THREE.MeshBasicMaterial(addM({ color: 0xffb040, opacity: 0.32, side: THREE.DoubleSide, fog: false }))); b.position.y = 45; grp.add(b, sprite(0xffd080, 4, 0.9)); } else { const c = W.clone('crate'); shade(c); c.scale.multiplyScalar(0.75); const g = sprite(0xffd070, 1.6, 0.5); g.position.y = 0.7; grp.add(c, g); }
    api().areaBanner(race ? 'RACE TO THE LIGHT' : 'TREASURE HUNT'); play('horn', null, 0.7); if (!race) msg('A chest is hidden close by. Listen for the coins: the faster they ring, the nearer you are.'); let ping = 0, again = 0;
    const fx = timed(300, dt => { const m = me(), d = Math.hypot(m.pos.x - p.x, m.pos.z - p.z); if (!race && (ping -= dt) < 0) { ping = Math.max(0.18, Math.min(3.5, d / 14)); play('coins', d < 60 ? p : null, d < 60 ? 0.9 : 0.12, { rate: 1 + Math.max(0, 1 - d / 40) * 0.6 }); } again -= dt; if (d < 1.9 && again <= 0 && !m.downed) { again = 0.6; send({ op: 'sx_claim', id: e.id, pid: Net.pid }); } }, () => { if (goal && goal.id === e.id) { goal = null; msg('Nobody found it in time.'); } }, grp); goal = { id: e.id, kind: e.kind, p, fx }; };
  // clients ask, the host answers once
  EV.sx_claim = e => { if (!Net.isHost() || !goal || goal.id !== e.id || goal.won) return; const p = G().players.get(e.pid); if (!p) return; const at = p.local ? p.pos : p.netPos; if (Math.hypot(at.x - goal.p.x, at.z - goal.p.z) > 6) return; goal.won = true; send({ op: 'sx_won', id: e.id, pid: e.pid }); };
  EV.sx_won = e => { if (!goal || goal.id !== e.id) return; const g = goal; goal = null; g.fx.until = 0; const p = G().players.get(e.pid); if (!p) return; RUN.confetti({ targets: [p.id] }); api().areaBanner(`${p.name.toUpperCase()} ${g.kind === 'race' ? 'WINS' : 'FOUND IT'}`); if (!p.local) return; if (g.kind === 'race') { me().ash += 300; api().floatText('+300 ashes'); } else { const it = HC.Items.random(0.8, 2); if (it) { HC.Items.add(it); msg('Inside the chest: ' + HC.Items.name(it)); } } };
  EV.sx_hunt = e => { const seek = e.seeker === Net.pid, P2 = G().players, sk = P2.get(e.seeker); if (!sk) return; hunt = { seeker: e.seeker, left: new Set(e.props.map(p => p[0]).filter(id => id !== e.seeker)), t0: nowS(), hide: e.hide };
    e.props.forEach(([id, m]) => { if (id !== e.seeker && P2.has(id)) disguise(P2.get(id), m, e.hide + e.s + 5); }); api().areaBanner(seek ? 'YOU ARE THE SEEKER' : 'HIDE'); msg(seek ? `Count to ${e.hide}. Then bump into anything suspicious.` : `${sk.name} is seeking. You have ${e.hide} seconds. Stand very still.`);
    if (seek) { const m = me(); m.blindT = e.hide; freezeMe(e.hide); } let started = false, asked = new Set();
    timed(e.hide + e.s, (dt, t) => { if (!hunt || !P2.has(e.seeker)) return false; if (!started && t > e.hide) { started = true; api().areaBanner('READY OR NOT'); play('bell', null, 0.8); } if (started && seek) { const m = me(); hunt.left.forEach(id => { const q = P2.get(id); if (q && !asked.has(id) && q.pos.distanceTo(m.pos) < 1.5) { asked.add(id); send({ op: 'sx_caught', pid: id }); } }); }
      if (Net.isHost() && started) hunt.left.forEach(id => { if (!P2.has(id)) send({ op: 'sx_caught', pid: id }); }); }, () => { if (!hunt) return; const n = hunt.left.size; endHunt(n ? 'THE HIDERS WIN' : 'EVERYONE FOUND'); }); };
  EV.sx_caught = e => { if (!hunt || !hunt.left.delete(e.pid)) return; const p = G().players.get(e.pid); if (p) { disguise(p, null); sayOver(p, 'FOUND!', '#ffd060', 34, 1.6); play('jingle_lose', p.pos, 0.6); msg(`${p.name} was found. ${hunt.left.size} still hiding.`); } if (!hunt.left.size) endHunt('EVERYONE FOUND'); };
  function endHunt(t) { hunt.left.forEach(id => { const p = G().players.get(id); if (p) { disguise(p, null); RUN.confetti({ targets: [id] }); } }); hunt = null; api().areaBanner(t); play('jingle_win', null, 0.8); }
  HC.Secrets = { found, count, SECRETS, emote, openEye, place: () => placed, _rat: () => rat, _tree: () => tree };
})();
