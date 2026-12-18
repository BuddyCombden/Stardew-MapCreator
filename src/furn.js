/* ================================================================ furniture panel, favourites, sets, pick up / move / rotate / remove */
const FP = {q: '', type: '', set: '', limit: 240};
const furnFav = id => (LIB.furnFavs || []).includes(id);
function toggleFurnFav(id){ LIB.furnFavs = furnFav(id) ? LIB.furnFavs.filter(x => x !== id) : [...(LIB.furnFavs || []), id]; saveLib(); renderFurnGrid(); }
const SET_NAMES = {collection_trash: 'Trash (garbage furniture)', collection_joja: 'Joja', collection_wizard: 'Wizard', collection_junimo: 'Junimo', collection_retro: 'Retro'};
function furnSets(d){ const out = [];
  for (const t of String(d.tags || '').split(/\s+/)) if (/^collection_/.test(t)) out.push({key: 'tag:' + t, label: 'Set: ' + (SET_NAMES[t] || t.replace(/^collection_/, '').replace(/_/g, ' '))});
  out.push({key: 'tex:' + d.texture.toLowerCase(), label: 'Sheet: ' + baseName(d.texture)});
  if (d.pack !== 'Vanilla') out.push({key: 'mod:' + d.pack, label: 'Mod: ' + d.pack});
  return out; }
function renderFurnPanel(){
  const p = $('#p-furn'); if (!p) return;
  const sets = new Map(); for (const d of AS.furn) for (const s of furnSets(d)){ const e = sets.get(s.key) || {label: s.label, n: 0}; e.n++; sets.set(s.key, e); }
  const setOpts = [...sets.entries()].sort((a, b) => a[1].label.localeCompare(b[1].label)).map(([k, v]) => `<option value="${esc(k)}" ${FP.set === k ? 'selected' : ''}>${esc(v.label)} (${v.n})</option>`).join('');
  p.innerHTML = `<div class="row"><input id="fQ" class="grow" placeholder="Search furniture…" autocomplete="off" value="${esc(FP.q)}"><select id="fType"><option value="">All types</option><option value="*fav" ${FP.type === '*fav' ? 'selected' : ''}>★ Favourites (${(LIB.furnFavs || []).length})</option>${Object.keys(FURN_SRC).map(t => `<option ${FP.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="row"><select id="fSet" class="grow" data-combo><option value="">Any set, sheet or mod</option>${setOpts}</select>${FP.set || FP.type || FP.q ? '<button class="btn sm ghost" id="fClr" title="Clear filters">✕</button>' : ''}</div>
    <div id="fSel"></div><div id="fGrid" class="fgrid" style="flex:1;overflow:auto;align-content:start;min-height:120px"></div><div id="fPlaced"></div>`;
  const q = $('#fQ', p); q.oninput = () => { FP.q = q.value.toLowerCase(); FP.limit = 240; renderFurnGrid(); };
  $('#fType', p).onchange = e => { FP.type = e.target.value; FP.limit = 240; renderFurnGrid(); };
  $('#fSet', p).onchange = e => { FP.set = e.target.value; FP.limit = 240; renderFurnPanel(); };
  const c = $('#fClr', p); if (c) c.onclick = () => { FP.q = ''; FP.type = ''; FP.set = ''; renderFurnPanel(); };
  renderFurnGrid(); renderFurnSel();
}
function furnIcon(d, max = 48){
  const c = document.createElement('canvas'); const f = {id: d.id, x: 0, y: 0, rot: 0};
  const draw1 = () => { const g = furnGeom(f); if (!g.img) return false; const s = Math.min(max / (g.rect.w * 16), max / (g.rect.h * 16), 3);
    c.width = Math.max(1, Math.round(g.rect.w * 16 * s)); c.height = Math.max(1, Math.round(g.rect.h * 16 * s)); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(g.img, g.rect.x * 16, g.rect.y * 16, g.rect.w * 16, g.rect.h * 16, 0, 0, c.width, c.height); return true; };
  if (!draw1()){ c.width = 1; c.height = 1; imgOf(furnTexFile(d)).then(draw1); } return c;
}
function renderFurnGrid(){
  const grid = $('#fGrid'); if (!grid) return;
  if (!AS.furn.length){ grid.innerHTML = '<div class="note" style="grid-column:1/-1">Connect the Game content folder (Sources) to list the game\'s furniture; Mods adds Content Patcher furniture.</div>'; return; }
  const q = FP.q; const words = q.split(/\s+/).filter(Boolean);
  let list = AS.furn.filter(d => (FP.type === '*fav' ? furnFav(d.id) : !FP.type || d.type === FP.type) && (!FP.set || furnSets(d).some(s => s.key === FP.set)) &&
    (!words.length || words.every(w => (d.name + ' ' + d.raw + ' ' + d.pack + ' ' + d.type + ' ' + d.tags).toLowerCase().includes(w))));
  list = [...list.filter(d => furnFav(d.id)), ...list.filter(d => !furnFav(d.id))];
  const lim = FP.limit || 240;
  grid.innerHTML = list.slice(0, lim).map(d => `<div class="fitem ${E.furnArmed && E.furnArmed.id === d.id ? 'on' : ''}" data-f="${esc(d.id)}" title="${esc(d.name)} · ${esc(d.type)} · ${d.rot > 1 ? d.rot + ' rotations' : 'no rotation'} · ${esc(d.pack)} · ${esc(d.id)}${d.tags ? ' · ' + esc(d.tags) : ''}\nRight-click for more"><span class="fstar ${furnFav(d.id) ? 'on' : ''}" data-star title="Favourite">★</span><div class="ic"></div><div class="nm">${esc(d.name)}</div></div>`).join('') +
    (list.length > lim ? `<button class="btn" id="fMore" style="grid-column:1/-1">Show more (${list.length - lim} left)</button>` : '') + (!list.length ? `<div class="dim" style="grid-column:1/-1">${FP.type === '*fav' ? 'No favourites yet — hover an item and click its ★.' : 'Nothing matches.'}</div>` : '');
  $$('.fitem', grid).forEach(el => { const d = AS.furnById.get(el.dataset.f); el.querySelector('.ic').appendChild(furnIcon(d));
    el.onclick = e => { if (e.target.dataset.star !== undefined){ toggleFurnFav(d.id); return; } armFurniture(d); };
    el.oncontextmenu = e => { e.preventDefault(); catalogMenu(d, e.clientX, e.clientY); }; });
  const more = $('#fMore'); if (more) more.onclick = () => { FP.limit = lim + 240; renderFurnGrid(); };
}
function catalogMenu(d, x, y){
  popMenu(x, y, [{label: '🪑 Place it', fn: () => armFurniture(d)}, {label: furnFav(d.id) ? '★ Remove from favourites' : '☆ Add to favourites', fn: () => toggleFurnFav(d.id)}, {label: '🖼 Show it on its tilesheet', fn: () => showFurnOnSheet(d)}, '-',
    ...furnSets(d).map(s => ({label: 'Show all: ' + esc(s.label), fn: () => { FP.set = s.key; FP.type = ''; FP.q = ''; showRight('furn'); renderFurnPanel(); }}))]); }
async function showFurnOnSheet(d, rot = 0){
  const g = furnGeom({id: d.id, x: 0, y: 0, rot}); if (!g.file) return toast('Its tilesheet (' + esc(d.texture) + ') isn\'t in the connected folders', 'bad');
  showRight('tiles'); await palShowFile(g.file, g.rect.y * g.cols + g.rect.x); PAL.sel = {x: g.rect.x, y: g.rect.y, w: g.rect.w, h: g.rect.h}; drawPalette();
  status(`<b>${esc(d.name)}</b> on ${esc(baseName(d.texture))} — the highlighted area. Its other facings sit to the right. Drag over it to paint it as plain tiles.`); }

/* ---------- placed furniture: select, pick up, drop, rotate, remove ---------- */
function furnDown(t, e){
  if (E.furnHeld){ dropHeld(t); return; }
  if (E.furnArmed){ const f = {uid: uid(), id: E.furnArmed.id, x: t.x, y: t.y, rot: E.furnRot, mode: 'auto'};
    if (!furnFits(f)) status('⚠ That spot is blocked — placed anyway');
    structural('place ' + E.furnArmed.name, () => E.map.furniture.push(f)); return; }
  const f = furnAt(t.x, t.y); E.furnSel = f; renderFurnSel();
  if (f){ pickUpFurn(f, t); E.drag = {furnHold: true, x0: t.x, y0: t.y}; }
  draw();
}
function pickUpFurn(f, at){ // lift it: it follows the mouse until you click again (or let go after dragging)
  if (E.furnHeld) putBackHeld(); const m = E.map; if (E.tool !== 'furn'){ E.tool = 'furn'; renderHud(); }
  E.furnArmed = null; E.furnHeld = {f, x0: f.x, y0: f.y, rot0: f.rot || 0, ox: at ? at.x - f.x : 0, oy: at ? at.y - f.y : 0};
  m.furniture = m.furniture.filter(x => x !== f); m.ver++; E.furnSel = f; renderFurnSel(); renderInfo(); draw();
  status(`✋ Holding <b>${esc(furnDef(f.id).name)}</b> — click to put it down · ${keyOf('brush.rotate')} rotates · Del removes · Esc puts it back`);
}
function dropHeld(t){ const H = E.furnHeld; if (!H) return; E.furnHeld = null; const f = H.f; const nx = t.x - H.ox, ny = t.y - H.oy, nr = f.rot || 0;
  f.x = H.x0; f.y = H.y0; f.rot = H.rot0; E.map.furniture.push(f);
  if (nx !== H.x0 || ny !== H.y0 || nr !== H.rot0) structural('move furniture', () => { f.x = nx; f.y = ny; f.rot = nr; }); else { E.map.ver++; }
  E.furnSel = f; renderFurnSel(); renderInfo(); draw(); status(''); }
function putBackHeld(){ const H = E.furnHeld; if (!H) return; E.furnHeld = null; H.f.x = H.x0; H.f.y = H.y0; H.f.rot = H.rot0; E.map.furniture.push(H.f); E.map.ver++; renderFurnSel(); renderInfo(); draw(); status(''); }
function rotateHeld(dir = 1){ const H = E.furnHeld; if (!H) return; H.f.rot = nextRot(furnDef(H.f.id), H.f.rot || 0, dir); renderInfo(); draw(); }
function removeHeld(){ const H = E.furnHeld; if (!H) return; const f = H.f; putBackHeld(); E.furnSel = f; deleteSelFurn(); }
function removeFurn(f){ structural('remove furniture', () => { E.map.furniture = E.map.furniture.filter(x => x !== f); }); if (E.furnSel === f) E.furnSel = null; renderFurnSel(); draw(); }
function furnMenu(f, x, y){ const d = furnDef(f.id);
  popMenu(x, y, [{label: `<b>${esc(d.name)}</b>`, disabled: true, fn: () => {}}, {label: '✋ Pick up / move', key: 'click', fn: () => { setTool('furn'); pickUpFurn(f, null); }},
    {label: '↻ Rotate', key: keyOf('brush.rotate'), disabled: d.rot < 2, fn: () => { E.furnSel = f; rotateSelFurn(1); }},
    {label: '⧉ Duplicate', fn: () => { const n = {...f, uid: uid(), x: f.x + 1}; structural('duplicate furniture', () => E.map.furniture.push(n)); E.furnSel = n; renderFurnSel(); }},
    {label: furnFav(d.id) ? '★ Unfavourite' : '☆ Favourite', fn: () => toggleFurnFav(d.id)}, {label: '🖼 Show on its tilesheet', fn: () => showFurnOnSheet(d, f.rot || 0)},
    '-', {label: '✕ Remove', key: 'Del', fn: () => removeFurn(f)}]); }
const BAKE_MODES = [['auto', 'Auto (base on Buildings, top on Front; rugs on Back2)'], ['Buildings', 'All on Buildings'], ['Front', 'All on Front'], ['Back2', 'All on Back2'], ['AlwaysFront', 'All on AlwaysFront'], ['none', "Don't put in the map (placement list only)"]];
function renderFurnSel(){
  const box = $('#fSel'); if (!box) return; const m = E.map; const f = E.furnHeld ? E.furnHeld.f : E.furnSel;
  if (f && m && (m.furniture.includes(f) || E.furnHeld)){ const d = furnDef(f.id); const g = furnGeom(f);
    box.innerHTML = `<div class="card"><div class="row"><b class="grow">${E.furnHeld ? '✋ ' : ''}${esc(d.name)}</b><span class="pill">${esc(d.type)}</span><span class="star ${furnFav(d.id) ? 'on' : ''}" id="fsFav" title="Favourite">★</span></div>
      <div class="small dim">${esc(f.id)} · tile ${f.x}, ${f.y} · rotation ${f.rot || 0} · footprint ${g.bw}×${g.bh}${d.missing ? ' · ⚠ not in the loaded furniture data' : ''}</div>
      <div class="row" style="margin-top:5px"><button class="btn sm" id="fsPick" ${E.furnHeld ? 'disabled' : ''}>✋ Pick up</button><button class="btn sm" id="fsRot" ${d.rot < 2 ? 'disabled' : ''}>↻ Rotate (${esc(keyOf('brush.rotate'))})</button><button class="btn sm" id="fsDup">Duplicate</button><button class="btn sm" id="fsSheet" title="Show on its tilesheet">🖼</button><button class="btn sm bad" id="fsDel">✕ Remove</button></div>
      <div class="row" style="margin-top:5px"><span class="dim small">In the saved map:</span><select id="fsMode" class="grow" data-nocombo>${BAKE_MODES.map(([v, l]) => `<option value="${v}" ${(f.mode || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>`;
    $('#fsPick', box).onclick = () => pickUpFurn(f, null); $('#fsRot', box).onclick = () => rotateSelFurn(1);
    $('#fsDel', box).onclick = () => { if (E.furnHeld) removeHeld(); else removeFurn(f); }; $('#fsFav', box).onclick = () => { toggleFurnFav(d.id); renderFurnSel(); };
    $('#fsSheet', box).onclick = () => showFurnOnSheet(d, f.rot || 0);
    $('#fsDup', box).onclick = () => { if (E.furnHeld) return; const n = {...f, uid: uid(), x: f.x + 1}; structural('duplicate furniture', () => m.furniture.push(n)); E.furnSel = n; renderFurnSel(); };
    $('#fsMode', box).onchange = e => structural('furniture layer', () => { f.mode = e.target.value; });
  } else box.innerHTML = m ? `<div class="note">Click an item to place it (${esc(keyOf('brush.rotate'))} rotates). With 🪑 Furniture (${esc(keyOf('tool.furn'))}) and nothing picked: <b>click</b> placed furniture to pick it up, click again to put it down (or just drag it). <b>Right-click</b> any furniture on the map for rotate / duplicate / remove. Right-click an item below to see its set or tilesheet.</div>` : '';
  const pl = $('#fPlaced'); if (!pl) return;
  if (!m || !m.furniture.length){ pl.innerHTML = ''; return; }
  pl.innerHTML = `<h3>On this map <span class="dim">${m.furniture.length}</span><span class="grow"></span><button class="btn sm" id="fExp" title="A JSON list a C# mod can use to spawn real furniture">⤓ Placement list</button></h3>
    <div class="list" style="max-height:170px;overflow:auto">${m.furniture.map((f, i) => `<div class="li ${f === E.furnSel ? 'on' : ''}" data-i="${i}"><span class="nm">${esc(furnDef(f.id).name)}</span><span class="sub">${f.x}, ${f.y}${f.rot ? ' · rot ' + f.rot : ''}${f.mode && f.mode !== 'auto' ? ' · ' + f.mode : ''}</span><button class="btn sm ghost" data-pk title="Pick up">✋</button><button class="btn sm ghost" data-rt title="Rotate">↻</button><button class="btn sm ghost bad" data-rm title="Remove">✕</button></div>`).join('')}</div>`;
  $$('[data-i]', pl).forEach(el => { const f = m.furniture[+el.dataset.i];
    el.onclick = e => { if (e.target.closest('button')) return; E.furnSel = f; setTool('furn'); E.furnArmed = null; centerOn(f.x, f.y, Math.max(E.cam.z, 2.5)); renderFurnSel(); };
    $('[data-pk]', el).onclick = () => { centerOn(f.x, f.y, Math.max(E.cam.z, 2.5)); setTool('furn'); pickUpFurn(f, null); };
    $('[data-rt]', el).onclick = () => { E.furnSel = f; rotateSelFurn(1); };
    $('[data-rm]', el).onclick = () => removeFurn(f); });
  $('#fExp', pl).onclick = exportFurnitureList;
}
