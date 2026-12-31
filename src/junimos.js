/* ================================================================ Trash Junimos: placed, animated, walking paths, carried trash
   Matches Binning Revamped's DumpsterCave.OnWarped: Characters/Junimo tinted, the mod's junimo_trash_can_lid_hat / junimo_broken_glasses drawn
   untinted on the same frame, junimo_carry items 44 game px (11 px here) above at 3.5× (14 px), frames 140 ms + 15 ms each. */
const JUNIMO_COLORS = [['Green', '#78dc5a'], ['Yellow', '#f0c83c'], ['Blue', '#6eaafa'], ['Red', '#f0786e'], ['Purple', '#be82f0']]; // the mod's five tints
const CARRY_COUNT = 7, CARRY_BUNDLE = 99; let CARRY_URL = null, BUNDLE_URL = null; // junimo_carry.png: seven 16×16 items
// [label, frames, flip]. Direction-aware entries pick by facing while walking.
const JUNIMO_ANIMS = {
  walk:      {label: 'Walk (faces the way it moves)', dir: {down: [0, 8], right: [16, 8], up: [32, 8], left: [16, 8, true]}},
  idle:      {label: 'Idle', dir: {down: [8, 4], right: [24, 4], up: [40, 4], left: [24, 4, true]}},
  cheer:     {label: 'Cheering', frames: [12, 13, 14, 15]},
  wave:      {label: 'Waving', frames: [28, 29, 30, 31]},
  carry:     {label: 'Carrying (used whenever it holds something)', frames: [44, 45, 46, 47]},
  still:     {label: 'Standing still (first walk frame)', dir: {down: [0, 1], right: [16, 1], up: [32, 1], left: [16, 1, true]}},
  custom:    {label: 'Custom frames…'},
};
const JNEW = {color: 0, hat: true, glasses: true, carry: -1, anim: 'walk', facing: 'down'};
let JSEL = null;
/* Which file each sheet comes from: chosen by the user (pref 'jart' = file keys, or a picked file handle kept in IndexedDB), else found by name. */
const JART_SLOTS = [['base', 'Junimo body', 'junimo', 'Characters/Junimo.png (tinted)'], ['hat', 'Trash-lid hat', 'junimo_trash_can_lid_hat', 'BinningRevamped/assets/junimo_trash_can_lid_hat.png', 'junimo_hat'], ['glasses', 'Broken glasses', 'junimo_broken_glasses', 'BinningRevamped/assets/junimo_broken_glasses.png', 'junimo_glasses'], ['carry', 'Carried items', 'junimo_carry', 'BinningRevamped/assets/junimo_carry.png']];
const JPICKED = {}; // slot -> LazyFile wrapping a picked FileSystemFileHandle
function jAuto(slot){ if (slot === 'base') return charFile('Junimo') || fileAt('vanilla', 'Characters/Junimo.png') || (AS.byName.get('junimo') || [])[0] || null;
  const S = JART_SLOTS.find(s => s[0] === slot) || []; const c = [S[2], S[4]].filter(Boolean).flatMap(n => AS.byName.get(n) || []); /* S[4]: its name before the 2026-12-31 rename */ return c.find(x => /binning/i.test(x.rel)) || c[0] || null; }
function jFileFor(slot){ const k = (pref('jart', {}) || {})[slot]; if (k === 'picked' && JPICKED[slot]) return JPICKED[slot]; if (k && k !== 'picked' && AS.files.get(k)) return AS.files.get(k); return jAuto(slot); }
function junimoArt(){ return {base: jFileFor('base'), hat: pref('jshowHat', true) ? jFileFor('hat') : null, glasses: pref('jshowGl', true) ? jFileFor('glasses') : null, carry: jFileFor('carry')}; }
async function jRestorePicked(){ for (const [s] of JART_SLOTS){ const h = await kvGet('h:jart:' + s); if (h){ const f = new LazyFile('picked', h.name, h); Object.defineProperty(f, 'key', {value: 'picked:' + s + ':' + h.name}); JPICKED[s] = f; } } }
function jSetFile(slot, key){ const m = {...(pref('jart', {}) || {})}; if (key) m[slot] = key; else delete m[slot]; setPref('jart', m); JCACHE.clear(); if (slot === 'carry'){ if (CARRY_URL) URL.revokeObjectURL(CARRY_URL); CARRY_URL = null; } renderJunimoPanel(); draw(); }
async function jBrowse(slot){
  try { const [h] = await showOpenFilePicker({types: [{description: 'PNG', accept: {'image/png': ['.png']}}]}); if (!h) return;
    const all = [...AS.files.values()].filter(f => f.name.toLowerCase() === h.name.toLowerCase()); // prefer the copy inside a connected folder
    for (const f of all){ try { const r = await AS.h[f.kind].resolve(h); if (r && r.join('/').toLowerCase() === f.rel.toLowerCase()){ jSetFile(slot, f.key); return; } } catch(e){} }
    await kvSet('h:jart:' + slot, h); const f = new LazyFile('picked', h.name, h); Object.defineProperty(f, 'key', {value: 'picked:' + slot + ':' + h.name + ':' + Date.now()}); JPICKED[slot] = f; delete JIMG[slot]; jSetFile(slot, 'picked');
  } catch(e){ if (e.name !== 'AbortError') toast('Could not open that file: ' + esc(e.message), 'bad'); }
}
function jFileMenu(slot, x, y){
  const n = (JART_SLOTS.find(s => s[0] === slot) || [])[2]; const cur = jFileFor(slot);
  const cands = [...AS.files.values()].filter(f => /\.png$/i.test(f.name) && f.name.toLowerCase().includes(slot === 'base' ? 'junimo' : slot)).slice(0, 30);
  popMenu(x, y, [{label: '<b>' + esc((JART_SLOTS.find(s => s[0] === slot) || [])[1]) + ' sheet</b>', disabled: true, fn: () => {}},
    {label: '↺ Automatic' + (jAuto(slot) ? ' (' + esc(jAuto(slot).rel) + ')' : ' (none found)'), fn: () => jSetFile(slot, null)}, '-',
    ...cands.map(f => ({label: (cur === f ? '● ' : '') + esc(f.rel) + ' <span class="dim">' + (f.kind === 'vanilla' ? 'game' : f.kind) + '</span>', fn: () => jSetFile(slot, f.key)})),
    '-', ...(cur && cur.kind === 'picked' ? [{label: '🔓 Allow reading ' + esc(cur.name) + ' again', fn: async () => { try { if (await cur._h.requestPermission({mode: 'read'}) === 'granted'){ const f = new LazyFile('picked', cur.name, cur._h); Object.defineProperty(f, 'key', {value: 'picked:' + slot + ':' + cur.name + ':' + Date.now()}); JPICKED[slot] = f; delete JIMG[slot]; jSetFile(slot, 'picked'); } } catch(e){} }}] : []),
    {label: '📂 Choose a file…', fn: () => jBrowse(slot)}]);
}
const JIMG = {}; // slot -> 'ok WxH' | 'missing' | 'loading'
function jArtStatus(slot){ const f = jFileFor(slot); if (!f) return '<span class="bad">not found</span>'; const im = imgSync(f);
  if (im) return `<span class="ok">✓ ${im.width}×${im.height}</span>`; imgOf(f).then(b => { if (!b) JIMG[slot] = 'bad'; renderJunimoPanel(); draw(); }); return JIMG[slot] === 'bad' ? '<span class="bad">can\'t read — click</span>' : '<span class="dim">loading…</span>'; }
function jColor(j){ return j.tint || (JUNIMO_COLORS[j.color ?? 0] || JUNIMO_COLORS[0])[1]; }
/* path: waypoints walked in order (x then y between points), with an optional pause at each */
function jSegments(j){
  const pts = [{x: j.x, y: j.y}, ...(j.path || [])]; if (pts.length < 2) return null;
  const order = j.mode === 'pingpong' ? [...pts, ...pts.slice(1, -1).reverse()] : pts; const closed = j.mode !== 'once';
  const segs = []; const legs = closed ? [...order, order[0]] : order;
  for (let i = 0; i + 1 < legs.length; i++){ const a = legs[i], b = legs[i + 1];
    if (b.x !== a.x) segs.push({x0: a.x, y0: a.y, dx: b.x - a.x, dy: 0}); if (b.y !== a.y) segs.push({x0: b.x, y0: a.y, dx: 0, dy: b.y - a.y});
    segs.push({pause: true, x0: b.x, y0: b.y}); }
  return segs;
}
function jState(j, t){ // where it is and which way it faces at time t (ms)
  const segs = jSegments(j); const face = j.facing || 'down';
  if (!segs || !E.view.anim) return {x: j.x, y: j.y, dir: face, moving: false};
  const spd = (j.speed || 2.8) / 1000, pause = j.pause ?? 400; let total = 0; for (const s of segs) total += s.pause ? pause : (Math.abs(s.dx) + Math.abs(s.dy)) / spd;
  if (!total) return {x: j.x, y: j.y, dir: face, moving: false};
  let k = j.mode === 'once' ? Math.min(t % (total + 2000), total) : t % total; let dir = face;
  for (const s of segs){ const d = s.pause ? pause : (Math.abs(s.dx) + Math.abs(s.dy)) / spd;
    if (!s.pause) dir = s.dx > 0 ? 'right' : s.dx < 0 ? 'left' : s.dy > 0 ? 'down' : 'up';
    if (k <= d){ if (s.pause) return {x: s.x0, y: s.y0, dir, moving: false}; const f = k / d; return {x: s.x0 + s.dx * f, y: s.y0 + s.dy * f, dir, moving: true}; }
    k -= d; }
  const last = segs[segs.length - 1]; return {x: last.x0, y: last.y0, dir, moving: false};
}
const JANIM_OLD = {short: 'idle', armsShut: 'cheer', armsFront: 'wave', armsOpen: 'carry', curled: 'idle'};
function jFrames(j, st){ // [frames, flip]. Carrying always uses the carry frames (facing you) and strafes along its path.
  if (j.carry >= 0) return [JUNIMO_ANIMS.carry.frames, false];
  let key = st.moving ? 'walk' : (JANIM_OLD[j.anim] || j.anim || 'walk');
  if (key === 'custom'){ const fr = String(j.frames || '0').split(/[\s,]+/).map(Number).filter(n => !isNaN(n)); return [fr.length ? fr : [0], !!j.flip]; }
  const A = JUNIMO_ANIMS[key] || JUNIMO_ANIMS.walk;
  if (A.dir){ const [s, n, fl] = A.dir[st.dir] || A.dir.down; return [Array.from({length: n}, (_, i) => s + i), !!fl !== !!j.flip]; }
  return [A.frames, !!j.flip];
}
const JCACHE = new Map();
function jLayer(file, frame, tint){ // one 16×16 frame, tinted, cached
  const img = imgSync(file); if (!img){ if (file) imgOf(file).then(() => draw()); return null; }
  const k = file.key + '|' + frame + '|' + (tint || ''); let c = JCACHE.get(k); if (c) return c;
  const cols = Math.max(1, Math.floor(img.width / 16)); const sx = (frame % cols) * 16, sy = Math.floor(frame / cols) * 16; if (sy + 16 > img.height) return null;
  c = tinted(img, sx, sy, 16, 16, tint); JCACHE.set(k, c); return c;
}
function drawJunimo(c, j, t, sel){
  const A = junimoArt(); const st = jState(j, t); const [frames, flip] = jFrames(j, st);
  const ms = j.ms || 140; const frame = frames[Math.floor(t / ms) % frames.length];
  const px = Math.round(st.x * TILE), py = Math.round(st.y * TILE);
  const parts = [jLayer(A.base, frame, jColor(j)), j.glasses ? jLayer(A.glasses, frame) : null, j.hat ? jLayer(A.hat, frame) : null];
  c.save(); if (flip){ c.translate(px + 16, py); c.scale(-1, 1); } else c.translate(px, py);
  for (const p of parts) if (p) c.drawImage(p, 0, 0); c.restore();
  if (j.carry === CARRY_BUNDLE){ const b = jLayer(A.base, 48, jColor(j)); if (b) c.drawImage(b, px, py - 10); }
  else if (j.carry >= 0 && A.carry){ const im = imgSync(A.carry); if (im) c.drawImage(im, j.carry * 16, 0, 16, 16, px, py - 10, 16, 16); else imgOf(A.carry).then(() => draw()); }
  if (sel){ const lw = 1 / (E.cam.z * DPR); c.strokeStyle = '#e8c35a'; c.lineWidth = 1.5 * lw; c.strokeRect(j.x * TILE, j.y * TILE, TILE, TILE); }
}
function drawJunimoPaths(c, lw){
  const m = E.map; for (const j of m.junimos || []){ if (!(j.path || []).length) continue; const sel = j === JSEL;
    const pts = [{x: j.x, y: j.y}, ...j.path]; c.strokeStyle = sel ? 'rgba(232,195,90,.95)' : 'rgba(120,220,90,.55)'; c.lineWidth = (sel ? 2 : 1.2) * lw; c.setLineDash([4 * lw, 3 * lw]); c.beginPath();
    const go = (a, b) => { c.lineTo(b.x * TILE + 8, a.y * TILE + 8); c.lineTo(b.x * TILE + 8, b.y * TILE + 8); };
    c.moveTo(pts[0].x * TILE + 8, pts[0].y * TILE + 8); for (let i = 1; i < pts.length; i++) go(pts[i - 1], pts[i]);
    if (j.mode !== 'once' && j.mode !== 'pingpong') go(pts[pts.length - 1], pts[0]); c.stroke(); c.setLineDash([]);
    if (sel) pts.slice(1).forEach((p, i) => { c.fillStyle = 'rgba(232,195,90,.9)'; c.beginPath(); c.arc(p.x * TILE + 8, p.y * TILE + 8, 3.5, 0, Math.PI * 2); c.fill(); c.fillStyle = '#2a2000'; c.font = 'bold 5px sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), p.x * TILE + 8, p.y * TILE + 10); c.textAlign = 'left'; }); }
}
function junimoAt(x, y){ return [...(E.map.junimos || [])].reverse().find(j => j.x === x && j.y === y) || null; }

/* ---------- the tool ---------- */
function junimoDown(t, e){
  const m = E.map; m.junimos ||= []; if (!inMap(t.x, t.y)) return; const hit = junimoAt(t.x, t.y);
  if (e.shiftKey && JSEL && m.junimos.includes(JSEL)){ const j = JSEL; structural('junimo path point', () => { (j.path ||= []).push({x: t.x, y: t.y}); }); renderJunimoPanel(); return; }
  if (hit){ JSEL = hit; E.drag = {junimoMove: hit, x0: t.x, y0: t.y}; renderJunimoPanel(); renderInfo(); draw(); return; }
  const n = m.junimos.length; const j = {id: uid(), x: t.x, y: t.y, color: JNEW.color === -1 ? n % 5 : JNEW.color, hat: JNEW.hat, glasses: JNEW.glasses, carry: JNEW.carry, anim: JNEW.anim, facing: JNEW.facing, ms: 140 + (n % 5) * 15, path: [], mode: 'loop', speed: 2.8, pause: 400};
  structural('place junimo', () => m.junimos.push(j)); JSEL = j; renderJunimoPanel(); renderInfo();
}
function junimoDrop(d, t){ const j = d.junimoMove; const dx = t.x - d.x0, dy = t.y - d.y0; if (!dx && !dy) return;
  structural('move junimo', () => { j.x += dx; j.y += dy; for (const p of j.path || []){ p.x += dx; p.y += dy; } }); renderJunimoPanel(); }
function removeJunimo(j){ structural('remove junimo', () => { E.map.junimos = E.map.junimos.filter(x => x !== j); }); if (JSEL === j) JSEL = null; renderJunimoPanel(); renderInfo(); draw(); }
function junimoMenu(j, x, y){ popMenu(x, y, [{label: '<b>Trash Junimo</b>', disabled: true, fn: () => {}}, {label: (j.hat ? '☑' : '☐') + ' Trash-lid hat', fn: () => jEdit(j, 'hat', !j.hat)}, {label: (j.glasses ? '☑' : '☐') + ' Broken glasses', fn: () => jEdit(j, 'glasses', !j.glasses)},
  {label: '⧉ Duplicate', fn: () => { const n = JSON.parse(JSON.stringify(j)); n.id = uid(); n.x += 1; n.path = (n.path || []).map(p => ({x: p.x + 1, y: p.y})); structural('duplicate junimo', () => E.map.junimos.push(n)); JSEL = n; renderJunimoPanel(); }},
  {label: '↺ Clear its path', disabled: !(j.path || []).length, fn: () => jEdit(j, 'path', [])}, '-', {label: '✕ Remove', key: 'Del', fn: () => removeJunimo(j)}]); }
function jEdit(j, k, v){ structural('junimo ' + k, () => { j[k] = v; }); renderJunimoPanel(); renderInfo(); draw(); }

/* ---------- panel (top of the Cast tab) ---------- */
function jPreviewCanvas(j, size = 64){ const c = document.createElement('canvas'); c.width = 16; c.height = 28; c.className = 'charPrev'; c.style.width = size * 16 / 22 + 'px'; c.style.height = size * 28 / 22 + 'px'; c.dataset.jprev = j.id; return c; }
let JPREV_RUN = false;
function animateJunimoPreviews(){ if (JPREV_RUN) return; JPREV_RUN = true; requestAnimationFrame(jPrevTick); }
function jPrevTick(){ // little live previews in the panel
  const cvs = $$('canvas[data-jprev]'); if (!cvs.length){ JPREV_RUN = false; return; } const t = performance.now();
  for (const c of cvs){ const j = (E.map && (E.map.junimos || []).find(x => x.id === c.dataset.jprev)) || (c.dataset.jprev === 'new' ? {...JNEW, color: JNEW.color < 0 ? 0 : JNEW.color, x: 0, y: 0} : null); if (!j) continue;
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.save(); g.translate(0, 12); const v = E.view.anim; E.view.anim = false; drawJunimo(g, {...j, x: 0, y: 0, path: []}, t, false); E.view.anim = v; g.restore(); }
  requestAnimationFrame(jPrevTick);
}
function renderJunimoPanel(){
  const box = $('#junimoBox'); if (!box) return; const m = E.map; const A = junimoArt();
  if (!m){ box.innerHTML = ''; return; }
  const js = m.junimos || []; const j = js.includes(JSEL) ? JSEL : null;
  const carryFile = jFileFor('carry');
  const colorBtns = (cur, attr) => JUNIMO_COLORS.map(([n, c], i) => `<button class="btn sm ${cur === i ? 'on' : ''}" ${attr}="${i}" title="${n} (one of the mod's tints)" style="width:24px;height:22px;padding:0;background:${c};border-color:${cur === i ? '#fff' : 'transparent'}"></button>`).join('');
  if (!BUNDLE_URL){ const bf = jFileFor('base'); const im = bf && imgSync(bf); if (im){ const o = document.createElement('canvas'); o.width = o.height = 16; o.getContext('2d').drawImage(tinted(im, 0, 96, 16, 16, JUNIMO_COLORS[0][1]), 0, 0); BUNDLE_URL = o.toDataURL(); } else if (bf) imgOf(bf).then(b => { if (b) renderJunimoPanel(); }); }
  if (carryFile && !CARRY_URL){ carryFile.getFile().then(b => { CARRY_URL = URL.createObjectURL(b); renderJunimoPanel(); }).catch(() => {}); }
  const carryChips = (cur, attr) => `<button class="btn sm ${cur < 0 ? 'on' : ''}" ${attr}="-1" title="Not carrying anything">none</button>` + Array.from({length: CARRY_COUNT}, (_, i) => `<button class="btn sm ${cur === i ? 'on' : ''}" ${attr}="${i}" title="Item ${i} from junimo_carry.png" style="width:30px;height:28px;padding:0;background:var(--panel2) ${CARRY_URL ? `url(${CARRY_URL}) ${-i * 24}px 0 / ${CARRY_COUNT * 24}px 24px no-repeat` : ''};background-origin:content-box;padding:2px;image-rendering:pixelated">${CARRY_URL ? '' : i}</button>`).join('') + `<button class="btn sm ${cur === CARRY_BUNDLE ? 'on' : ''}" ${attr}="${CARRY_BUNDLE}" title="Bundle (Junimo.png frame 48, in the Junimo's colour)" style="width:30px;height:28px;padding:2px;background:var(--panel2)">${BUNDLE_URL ? `<img src="${BUNDLE_URL}" style="width:24px;height:24px;image-rendering:pixelated">` : '📦'}</button>`;
  const animOpts = cur => Object.entries(JUNIMO_ANIMS).map(([k, a]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(a.label)}</option>`).join('');
  box.innerHTML = `<details class="sec" ${pref('jsec', true) ? 'open' : ''} id="jDet"><summary>🗑 Trash Junimos <span class="dim">${js.length}</span><span class="grow"></span></summary><div class="in">
    <details class="sec" ${pref('jsheets', true) ? 'open' : ''} id="jShDet"><summary>Sprite sheets</summary><div class="in"><div class="form" style="grid-template-columns:auto 1fr auto">
      ${JART_SLOTS.map(([s, label, , hint]) => { const f = jFileFor(s); const tog = s === 'hat' ? `<label title="Show hats on every Junimo"><input type="checkbox" id="jShowHat" ${pref('jshowHat', true) ? 'checked' : ''}> show</label>` : s === 'glasses' ? `<label title="Show glasses on every Junimo"><input type="checkbox" id="jShowGl" ${pref('jshowGl', true) ? 'checked' : ''}> show</label>` : '<span></span>';
        return `<label>${esc(label)}</label><button class="btn sm" data-jfile="${s}" style="justify-content:flex-start;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left" title="${esc(f ? f.kind + ': ' + f.rel : 'Expected: ' + hint)} — click to choose">${f ? esc(f.name) + ' <span class="dim">' + ((pref('jart', {}) || {})[s] ? 'chosen' : 'auto') + '</span> ' + jArtStatus(s) : '<span class="bad">choose…</span> <span class="dim">' + esc(hint) + '</span>'}</button>${tog}`; }).join('')}
    </div></div></details>
    <div class="note">With 🗑 Junimo (${esc(keyOfTool('junimo'))}): click a tile to place one, click one to select it, drag to move it (its path moves too). <b>Shift+click</b> tiles to give the selected one a walking path. Right-click a Junimo for quick options; Del removes it. They animate while <b>Anim</b> (N) is on.</div>
    <div class="row" style="margin-bottom:6px"><button class="btn sm ${E.tool === 'junimo' ? 'on' : ''}" id="jTool">🗑 Place Junimos</button>${js.length ? '<button class="btn sm" id="jExp" title="The Junimos list for cave_decor.json, and a full JSON">⤓ Export</button>' : ''}</div>
    ${j ? `<div class="card"><div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div id="jBig"></div><div class="col grow" style="gap:5px">
        <div class="row"><b>Junimo at ${j.x}, ${j.y}</b><span class="grow"></span><button class="btn sm ghost bad" id="jDel">✕</button></div>
        <div class="row" style="gap:3px">${colorBtns(j.tint ? -1 : j.color, 'data-jc')}<input type="color" id="jTint" value="${jColor(j)}" title="Any colour"></div>
        <div class="row"><label><input type="checkbox" id="jHat" ${j.hat ? 'checked' : ''}> Trash-lid hat</label><label><input type="checkbox" id="jGl" ${j.glasses ? 'checked' : ''}> Broken glasses</label></div>
        <div class="row" style="gap:3px"><span class="dim">Carrying</span>${carryChips(j.carry ?? -1, 'data-jcar')}</div></div></div>
      <div class="form" style="margin-top:6px"><label>Animation</label><select id="jAnim" data-nocombo ${j.carry >= 0 ? 'disabled title="Carrying uses the carry animation"' : ''}>${animOpts(JANIM_OLD[j.anim] || j.anim || 'walk')}</select>
        ${j.anim === 'custom' ? `<label>Frames</label><input id="jFr" value="${esc(j.frames || '0 1 2 3')}" placeholder="0 1 2 3">` : ''}
        <label>Facing</label><select id="jFace" data-nocombo>${['down', 'right', 'up', 'left'].map(d => `<option ${(j.facing || 'down') === d ? 'selected' : ''}>${d}</option>`).join('')}</select>
        <label>Frame time</label><span class="row"><input type="number" id="jMs" value="${j.ms || 140}" min="20" step="10"> ms <label><input type="checkbox" id="jFlip" ${j.flip ? 'checked' : ''}> mirror</label></span>
        ${j.carry >= 0 ? `<div class="small mut" style="grid-column:1/-1">While carrying it always uses the carry animation (facing you) and strafes along its path.</div>` : ''}
      </div>
      <h3>Path <span class="dim">${(j.path || []).length} point${(j.path || []).length === 1 ? '' : 's'}</span><span class="grow"></span>${(j.path || []).length ? '<button class="btn sm" id="jPClr">Clear</button>' : ''}</h3>
      ${(j.path || []).length ? `<div class="form"><label>Route</label><select id="jMode" data-nocombo><option value="loop" ${j.mode === 'loop' || !j.mode ? 'selected' : ''}>Loop back to the start</option><option value="pingpong" ${j.mode === 'pingpong' ? 'selected' : ''}>There and back</option><option value="once" ${j.mode === 'once' ? 'selected' : ''}>Once, then wait and repeat</option></select>
        <label>Speed</label><span class="row"><input type="number" id="jSpd" value="${j.speed || 2.8}" step="0.2" min="0.2"> tiles/s</span><label>Pause</label><span class="row"><input type="number" id="jPause" value="${j.pause ?? 400}" step="100" min="0"> ms at each point</span></div>
        <div class="chips" style="margin-top:4px">${j.path.map((p, i) => `<span class="pill" title="Remove this point" data-pp="${i}" style="cursor:pointer">${i + 1}: ${p.x},${p.y} ✕</span>`).join('')}</div>`
        : '<div class="small mut">Shift+click tiles on the map to add points. It walks to each in turn (across, then up/down), facing the way it moves.</div>'}
    </div>` : ''}
    ${js.length ? `<h3>On this map</h3><div class="list">${js.map((x, i) => `<div class="li ${x === j ? 'on' : ''}" data-ji="${i}"><span class="dot" style="background:${jColor(x)}"></span><span class="nm">${x.x}, ${x.y}${x.hat ? ' 🎩' : ''}${x.glasses ? ' 👓' : ''}${x.carry >= 0 ? ' 📦' : ''}${(x.path || []).length ? ' 🚶' : ''}</span><span class="sub">${esc(x.carry >= 0 ? 'Carrying' : (JUNIMO_ANIMS[JANIM_OLD[x.anim] || x.anim] || {}).label || '')}</span></div>`).join('')}</div>` : ''}
    <h3>New Junimos start as</h3><div class="row" style="gap:3px"><button class="btn sm ${JNEW.color === -1 ? 'on' : ''}" data-jn="-1" title="Cycle the five colours, like the cave">↻</button>${colorBtns(JNEW.color, 'data-jn')}</div>
    <div class="row"><label><input type="checkbox" id="jnHat" ${JNEW.hat ? 'checked' : ''}> hat</label><label><input type="checkbox" id="jnGl" ${JNEW.glasses ? 'checked' : ''}> glasses</label></div><div class="row" style="gap:3px"><span class="dim">carrying</span>${carryChips(JNEW.carry, 'data-jncar')}</div>
  </div></details>`;
  $('#jDet', box).ontoggle = e => setPref('jsec', e.target.open); $('#jShDet', box).ontoggle = e => setPref('jsheets', e.target.open);
  $$('[data-jfile]', box).forEach(b => b.onclick = e => { const r = b.getBoundingClientRect(); jFileMenu(b.dataset.jfile, r.left, r.bottom + 2); });
  $('#jShowHat', box).onchange = e => { setPref('jshowHat', e.target.checked); draw(); }; $('#jShowGl', box).onchange = e => { setPref('jshowGl', e.target.checked); draw(); };
  $('#jTool', box).onclick = () => setTool('junimo');
  const ex = $('#jExp', box); if (ex) ex.onclick = exportJunimos;
  $$('[data-ji]', box).forEach(el => el.onclick = () => { JSEL = js[+el.dataset.ji]; setTool('junimo'); centerOn(JSEL.x, JSEL.y, Math.max(E.cam.z, 3)); renderJunimoPanel(); });
  $$('[data-jn]', box).forEach(b => b.onclick = () => { JNEW.color = +b.dataset.jn; renderJunimoPanel(); });
  $('#jnHat', box).onchange = e => { JNEW.hat = e.target.checked; }; $('#jnGl', box).onchange = e => { JNEW.glasses = e.target.checked; }; $$('[data-jncar]', box).forEach(b => b.onclick = () => { JNEW.carry = +b.dataset.jncar; renderJunimoPanel(); });
  if (j){
    $('#jBig', box).appendChild(jPreviewCanvas(j, 66));
    $('#jDel', box).onclick = () => removeJunimo(j);
    $$('[data-jc]', box).forEach(b => b.onclick = () => { structural('junimo colour', () => { j.color = +b.dataset.jc; delete j.tint; }); JCACHE.clear(); renderJunimoPanel(); });
    $('#jTint', box).onchange = e => { jEdit(j, 'tint', e.target.value); };
    $('#jHat', box).onchange = e => jEdit(j, 'hat', e.target.checked); $('#jGl', box).onchange = e => jEdit(j, 'glasses', e.target.checked);
    $$('[data-jcar]', box).forEach(b => b.onclick = () => jEdit(j, 'carry', +b.dataset.jcar)); $('#jAnim', box).onchange = e => jEdit(j, 'anim', e.target.value);
    const fr = $('#jFr', box); if (fr) fr.onchange = e => jEdit(j, 'frames', e.target.value);
    $('#jFace', box).onchange = e => jEdit(j, 'facing', e.target.value); $('#jMs', box).onchange = e => jEdit(j, 'ms', Math.max(20, +e.target.value || 140)); $('#jFlip', box).onchange = e => jEdit(j, 'flip', e.target.checked);
    const pc = $('#jPClr', box); if (pc) pc.onclick = () => jEdit(j, 'path', []);
    const md = $('#jMode', box); if (md){ md.onchange = e => jEdit(j, 'mode', e.target.value); $('#jSpd', box).onchange = e => jEdit(j, 'speed', Math.max(.2, +e.target.value || 2.8)); $('#jPause', box).onchange = e => jEdit(j, 'pause', Math.max(0, +e.target.value || 0)); }
    $$('[data-pp]', box).forEach(el => el.onclick = () => { const i = +el.dataset.pp; structural('remove path point', () => j.path.splice(i, 1)); renderJunimoPanel(); });
  }
  animateJunimoPreviews();
}
function exportJunimos(){ const m = E.map; const js = m.junimos || [];
  const decor = JSON.stringify(js.map(j => [j.x, j.y]));
  const full = JSON.stringify({Location: m.name, Junimos: js.map(j => ({X: j.x, Y: j.y, Color: jColor(j), Hat: !!j.hat, Glasses: !!j.glasses, Carry: j.carry ?? -1, Animation: j.anim === 'custom' ? String(j.frames || '') : j.anim, Facing: j.facing || 'down', FrameMs: j.ms || 140, Flip: !!j.flip, Path: (j.path || []).map(p => [p.x, p.y]), Route: j.mode || 'loop', Speed: j.speed || 2.8, PauseMs: j.pause ?? 400}))}, null, 2);
  modal(`<h2>Export Trash Junimos</h2><div class="note">Binning Revamped's cave reads only positions today (<code>"Junimos"</code> in cave_decor.json), and picks hat or glasses, colour and carried item itself. The full list has everything set here, for when the mod reads more.</div>
    <h3>cave_decor.json "Junimos"</h3><textarea rows="2" readonly>${esc(decor)}</textarea><button class="btn sm" data-c1>Copy</button>
    <h3>Full list</h3><textarea rows="12" readonly>${esc(full)}</textarea><div class="foot"><button class="btn" data-sv>Save to exports\\</button><button class="btn" data-c2>Copy</button><button class="btn pri" data-x>Close</button></div>`,
    {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(); $('[data-c1]', d).onclick = () => copyText(decor); $('[data-c2]', d).onclick = () => copyText(full); $('[data-sv]', d).onclick = () => saveExport(m.name + '.junimos.json', full); }}); }

window.addEventListener('load', () => jRestorePicked().then(() => { try { renderJunimoPanel(); } catch(e){} }));
