/* ================================================================ lights tool, Paths layer guide, map resize, tilesheet reload */
/* Paths layer tile indexes (paths.png), from the official wiki's Mapping page */
const PATHS_INFO = {
  7: ['NPC stand spot', 'Where an NPC stands in the spouse patio/room and the movie theater (a "direction" tile property sets the facing in the theater).', 'Spouse room / theater'],
  8: ['Light (sconce)', 'Adds a sconce light (Light type 4) here.', 'Indoors and festivals only'],
  9: ['Oak tree', 'Spawns an oak tree when the location is created; 50% chance each day to come back if cut.', 'Outdoors'],
  10: ['Maple tree', 'Spawns a maple tree; 50% daily respawn.', 'Outdoors'], 11: ['Pine tree', 'Spawns a pine tree; 50% daily respawn.', 'Outdoors'], 12: ['Palm tree', 'Spawns a palm tree; 50% daily respawn.', 'Outdoors'],
  13: ['Weed', 'Spawns a seasonal weed (at creation or daily; outside the farm it respawns in spring).', 'Outdoors'], 14: ['Weed', 'Spawns a seasonal weed.', 'Outdoors'], 15: ['Weed', 'Spawns a seasonal weed.', 'Outdoors'],
  16: ['Rock', 'Spawns a rock.', 'Outdoors'], 17: ['Rock', 'Spawns a rock.', 'Outdoors'], 18: ['Twig', 'Spawns a twig.', 'Outdoors'],
  19: ['Large log', 'Spawns a large log (2×2, top-left on this tile) when the farm is created.', 'Outdoors'], 20: ['Boulder', 'Spawns a boulder (2×2, top-left here) when the farm is created.', 'Farm only'],
  21: ['Hardwood stump', 'Spawns a large stump (2×2, top-left here); daily on the Forest farm.', 'Outdoors'],
  22: ['Grass', 'Spawns grass at creation and randomly afterwards. A Farm map needs at least one.', 'Outdoors'],
  23: ['Young tree', 'Spawns a random young oak, maple or pine (stage 2–3).', 'Outdoors'],
  24: ['Large bush', 'Spawns a large bush.', 'Outdoors'], 25: ['Medium bush', 'Spawns a medium bush (grows salmonberries and blackberries).', 'Outdoors'], 26: ['Small bush', 'Spawns a small bush.', 'Outdoors'],
  27: ['Brook sound', 'Adds a babbling brook sound here (BrookSounds).', 'Outdoors'], 28: ['Grub', 'Spawns a grub (33% a day, max 50).', 'Mutant Bug Lair only'],
  29: ['Cabin (nearby)', 'Pre-built multiplayer cabin, nearby layout (top-left here; "Order" tile property).', 'Farm only'], 30: ['Cabin (separate)', 'Pre-built multiplayer cabin, separate layout.', 'Farm only'],
  31: ['Palm tree 2', 'Spawns the other palm tree; 50% daily respawn.', 'Outdoors'], 32: ['Mahogany tree', 'Spawns a mahogany tree; 50% daily respawn.', 'Outdoors'],
  33: ['Golden walnut bush', 'Spawns a golden walnut bush.', 'Outdoors'], 34: ['Tree spawn spot', 'Turns on the SpawnTree tile property for this tile.', 'Outdoors'],
  35: ['Editor marker', 'No effect in game — just a visual marker for map makers.', '—'], 36: ['Blue grass', 'Spawns blue grass at creation and randomly afterwards.', 'Outdoors'],
};
function pathsInfoAt(x, y){ const m = E.map; const L = m.layers.find(l => /^paths$/i.test(l.name)); if (!L || !inMap(x, y)) return null; const g = L.data[y * m.W + x]; const ts = tsFor(m, g); if (!ts || !/paths/i.test(ts.image + ts.name)) return null; const i = (g & GMASK) - ts.firstgid; return {i, info: PATHS_INFO[i] || (i <= 6 ? ['Unused', 'No effect.', '—'] : ['Unknown', 'Not a documented Paths index.', '—'])}; }
function pathsFile(){ return fileAt('vanilla', 'Maps/paths.png') || (AS.byName.get('paths') || [])[0] || null; }
async function usePathsTile(i){
  const f = pathsFile(); if (!f) return toast('The game\'s Maps/paths.png isn\'t connected (Game content folder)', 'bad');
  const m = E.map; if (!m) return; await imgOf(f);
  if (!m.layers.some(l => /^paths$/i.test(l.name))) structural('add Paths layer', () => { m.layers.push({name: 'Paths', data: new Uint32Array(m.W * m.H), visible: true, opacity: 1, props: {}, locked: false}); sortLayers(m); });
  const L = m.layers.find(l => /^paths$/i.test(l.name)); L.visible = true; invalidateAll(); selectLayer(L.name);
  const cols = Math.floor(imgSync(f).width / 16); await setBrush(brushFromSheet(f, i % cols, Math.floor(i / cols), 1, 1, cols));
  E.brush.label = `Paths ${i}: ${(PATHS_INFO[i] || ['?'])[0]}`; renderBrushBox(); renderInfo();
  status(`Painting <b>${esc(E.brush.label)}</b> on the Paths layer — ${esc((PATHS_INFO[i] || ['', ''])[1])}`);
}

/* ---------- Lights tool ---------- */
const LT = {type: pref('lightType', 2), sel: -1};
function mapLights(m){ return groupsOf(mapProp(m, 'Light'), 3).map((e, i) => ({x: +e[0], y: +e[1], t: +e[2], i})); }
function setLights(m, list){ setMapProp(m, 'Light', list.map(l => `${l.x} ${l.y} ${l.t}`).join(' ')); }
function lightAt(x, y){ return mapLights(E.map).find(l => l.x === x && l.y === y) || null; }
function lightDown(t, e){
  const m = E.map; if (!inMap(t.x, t.y)) return; const hit = lightAt(t.x, t.y);
  if (hit){ LT.sel = hit.i; E.drag = {lightMove: hit.i, x0: t.x, y0: t.y}; renderLightsPanel(); renderInfo(); draw(); return; }
  structural('add light', () => setLights(m, [...mapLights(m), {x: t.x, y: t.y, t: LT.type}])); LT.sel = mapLights(m).length - 1; renderLightsPanel(); renderMapProps(); renderInfo();
}
function lightDrop(d, t){ const m = E.map; if (t.x === d.x0 && t.y === d.y0) return; const list = mapLights(m); const l = list[d.lightMove]; if (!l || lightAt(t.x, t.y)) return; l.x = t.x; l.y = t.y; structural('move light', () => setLights(m, list)); renderLightsPanel(); renderMapProps(); }
function removeLight(i){ const m = E.map; const list = mapLights(m).filter(l => l.i !== i); structural('remove light', () => setLights(m, list)); LT.sel = -1; renderLightsPanel(); renderMapProps(); renderInfo(); }
function setLightType(i, t){ const m = E.map; const list = mapLights(m); if (!list[i]) return; list[i].t = t; structural('light type', () => setLights(m, list)); renderLightsPanel(); renderMapProps(); }
function lightMenu(l, x, y){ popMenu(x, y, [{label: `<b>Light at ${l.x}, ${l.y}</b>`, disabled: true, fn: () => {}}, ...Object.entries(LIGHT_TYPES).map(([n, [nm]]) => ({label: `${+n === l.t ? '● ' : ''}${n} — ${esc(nm)}`, fn: () => setLightType(l.i, +n)})), '-', {label: '✕ Remove', key: 'Del', fn: () => removeLight(l.i)}]); }
function drawLightMarks(c, lw){ // bulbs for Light entries, rings for Paths "8" lights
  const m = E.map;
  for (const l of mapLights(m)){ const cx = l.x * TILE + 8, cy = l.y * TILE + 8; const sel = E.tool === 'light' && l.i === LT.sel;
    c.fillStyle = sel ? 'rgba(232,195,90,.95)' : 'rgba(255,214,102,.8)'; c.strokeStyle = sel ? '#fff' : '#5b4300'; c.lineWidth = (sel ? 1.6 : 1) * lw * 1.2;
    c.beginPath(); c.arc(cx, cy, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#3a2a00'; c.font = 'bold 6px sans-serif'; c.textAlign = 'center'; c.fillText(String(l.t), cx, cy + 2.2); c.textAlign = 'left'; }
  const P = m.layers.find(l => /^paths$/i.test(l.name)); if (!P) return;
  c.setLineDash([1.5, 1.5]); c.strokeStyle = 'rgba(255,214,102,.9)'; c.lineWidth = 1;
  for (let i = 0; i < P.data.length; i++){ const g = P.data[i]; if (!(g & GMASK)) continue; const ts = tsFor(m, g); if (!ts || (g & GMASK) - ts.firstgid !== 8) continue; const x = i % m.W, y = (i - x) / m.W; c.beginPath(); c.arc(x * TILE + 8, y * TILE + 8, 5, 0, Math.PI * 2); c.stroke(); }
  c.setLineDash([]);
}
function pathsLights(m){ const out = []; if (/^t/i.test(mapProp(m, 'Outdoors') || '')) return out; const P = m.layers.find(l => /^paths$/i.test(l.name)); if (!P) return out;
  for (let i = 0; i < P.data.length; i++){ const g = P.data[i]; if (!(g & GMASK)) continue; const ts = tsFor(m, g); if (ts && /paths/i.test(ts.image + ts.name) && (g & GMASK) - ts.firstgid === 8){ const x = i % m.W; out.push([x, (i - x) / m.W, 4]); } } return out; }

/* ---------- the Lights & Paths tab ---------- */
function renderLightsPanel(){
  const p = $('#p-marks'); if (!p) return; const m = E.map;
  if (!m){ p.innerHTML = '<div class="mut">Open a map first.</div>'; return; }
  const lights = mapLights(m); const pf = pathsFile(); const A = ambientOf(m);
  p.innerHTML = `<details class="sec" ${pref('mk.l', true) ? 'open' : ''} data-mk="l"><summary>💡 Lights <span class="dim">${lights.length}</span></summary><div class="in">
      <div class="note">Lights are the map's <b>Light</b> property: a list of <i>x y type</i>. With the 💡 tool (${esc(keyOfTool('light'))}) click a tile to add one, click a light to select it, drag to move, right-click to change its type or remove it. They only glow where the location is dark: AmbientLight indoors, or outdoors at night.</div>
      <div class="row"><span class="dim">New lights:</span><select id="ltType" class="grow" data-nocombo>${Object.entries(LIGHT_TYPES).map(([n, [nm]]) => `<option value="${n}" ${+n === LT.type ? 'selected' : ''}>${n} — ${esc(nm)}</option>`).join('')}</select><button class="btn sm ${E.tool === 'light' ? 'on' : ''}" id="ltTool">💡 Place</button></div>
      <div class="small mut" style="margin:4px 0">Preview: ${esc(A.why)} ${E.view.light ? '' : '— <a href="#" id="ltPrev" style="color:var(--acc2)">turn on 💡 Light view</a>'}</div>
      <div class="list" style="max-height:200px;overflow:auto">${lights.map(l => `<div class="li ${l.i === LT.sel ? 'on' : ''}" data-li="${l.i}"><span class="nm">${l.x}, ${l.y}</span><select data-lt data-nocombo>${Object.entries(LIGHT_TYPES).map(([n, [nm]]) => `<option value="${n}" ${+n === l.t ? 'selected' : ''}>${n} ${esc(nm)}</option>`).join('')}${LIGHT_TYPES[l.t] ? '' : `<option selected>${l.t} ⚠ unknown</option>`}</select><button class="btn sm ghost" data-lg title="Show">👁</button><button class="btn sm ghost bad" data-lx title="Remove">✕</button></div>`).join('') || '<div class="dim small">No lights yet.</div>'}</div>
      ${pathsLights(m).length ? `<div class="small mut" style="margin-top:4px">+ ${pathsLights(m).length} sconce light(s) from Paths tile 8 (dashed rings on the map).</div>` : ''}
    </div></details>
    <details class="sec" ${pref('mk.p', true) ? 'open' : ''} data-mk="p"><summary>🌱 Paths layer <span class="dim">spawns & markers</span></summary><div class="in">
      <div class="note">The <b>Paths</b> layer is never drawn in the game. Its tiles (from <code>Maps/paths.png</code>) are instructions the game reads when the location is created: spawn a tree here, grass there, a bush, a light… Click one to paint it on the Paths layer (the layer is added and shown if needed). Hover a Paths tile on the map to see what it does.</div>
      ${pf ? `<div id="pathsGrid" class="col" style="gap:2px"></div>` : '<div class="note warn">Connect the Game content folder to use the paths tilesheet.</div>'}
    </div></details>`;
  $$('details[data-mk]', p).forEach(d => d.ontoggle = () => setPref('mk.' + d.dataset.mk, d.open));
  $('#ltType', p).onchange = e => { LT.type = +e.target.value; setPref('lightType', LT.type); };
  $('#ltTool', p).onclick = () => setTool('light');
  const pv = $('#ltPrev', p); if (pv) pv.onclick = e => { e.preventDefault(); toggleView('light'); renderLightsPanel(); };
  $$('[data-li]', p).forEach(row => { const i = +row.dataset.li; const l = lights.find(z => z.i === i);
    row.onclick = e => { if (e.target.closest('select,button')) return; LT.sel = i; setTool('light'); centerOn(l.x, l.y, Math.max(E.cam.z, 2.5)); renderLightsPanel(); };
    $('[data-lt]', row).onchange = e => setLightType(i, +e.target.value);
    $('[data-lg]', row).onclick = () => { E.mark = {x: l.x, y: l.y}; centerOn(l.x, l.y, Math.max(E.cam.z, 2.5)); };
    $('[data-lx]', row).onclick = () => removeLight(i); });
  const grid = $('#pathsGrid', p);
  if (grid) imgOf(pf).then(img => { if (!img) return; const cols = Math.floor(img.width / 16); const outdoors = /^t/i.test(mapProp(m, 'Outdoors') || '');
    grid.innerHTML = Object.entries(PATHS_INFO).map(([i, [nm, desc, where]]) => `<div class="li" data-pi="${i}" title="${esc(desc)}"><canvas width="16" height="16" style="width:24px;height:24px;image-rendering:pixelated;flex-shrink:0"></canvas><span style="width:22px;color:var(--dim);font-family:var(--mono);font-size:11px">${i}</span><span class="nm">${esc(nm)}</span><span class="sub" ${(!outdoors && /^Outdoors|Farm/.test(where)) || (outdoors && /^Indoors/.test(where)) ? 'style="color:var(--warn)" title="This map may not use it"' : ''}>${esc(where)}</span></div>`).join('');
    $$('[data-pi]', grid).forEach(el => { const i = +el.dataset.pi; const g = $('canvas', el).getContext('2d'); g.drawImage(img, (i % cols) * 16, Math.floor(i / cols) * 16, 16, 16, 0, 0, 16, 16); el.onclick = () => usePathsTile(i); }); });
}

/* ---------- resize with an anchor ---------- */
async function resizeDialog(){
  const m = E.map; if (!m) return; const st = {w: m.W, h: m.H, ax: pref('rzAx', 0), ay: pref('rzAy', 0)};
  const off = () => ({x: Math.round((st.w - m.W) * st.ax / 2), y: Math.round((st.h - m.H) * st.ay / 2)});
  const r = await modal(`<h2>Resize map</h2><div class="row" style="align-items:flex-start;gap:18px">
     <div class="form"><label>Width</label><input type="number" id="rzW" value="${m.W}" min="1" max="500"><label>Height</label><input type="number" id="rzH" value="${m.H}" min="1" max="500">
       <label>Keep the map at</label><div id="rzA" style="display:grid;grid-template-columns:repeat(3,30px);gap:3px">${[0, 1, 2].map(y => [0, 1, 2].map(x => `<button class="btn sm" data-ax="${x}" data-ay="${y}" style="justify-content:center;height:28px"></button>`).join('')).join('')}</div>
       <label>Changes</label><div id="rzTxt" class="small mut" style="max-width:220px"></div></div>
     <div><canvas id="rzPrev" width="280" height="220" style="background:#07080a;border:1px solid var(--line2);border-radius:6px"></canvas></div></div>
     <div class="note">The arrow shows where the existing map stays; new space (or cropping) goes on the other sides. Tiles, tile properties, furniture, lights, Day/NightTiles, doors, trees, cutscene positions and warps all move with it. Edge warps (off the map's side) stay on their edge.</div>
     <div class="foot"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Resize</button></div>`,
    {wide: true, onOpen: d => {
      const upd = () => { st.w = clamp(+$('#rzW', d).value || 1, 1, 500); st.h = clamp(+$('#rzH', d).value || 1, 1, 500); const o = off();
        const arrows = {'0,0': '↖', '1,0': '↑', '2,0': '↗', '0,1': '←', '1,1': '•', '2,1': '→', '0,2': '↙', '1,2': '↓', '2,2': '↘'};
        $$('[data-ax]', d).forEach(b => { const on = +b.dataset.ax === st.ax && +b.dataset.ay === st.ay; b.classList.toggle('on', on); b.textContent = on ? '■' : arrows[(+b.dataset.ax) + ',' + (+b.dataset.ay)]; b.title = 'Keep the map ' + ['top', 'middle', 'bottom'][+b.dataset.ay] + '-' + ['left', 'centre', 'right'][+b.dataset.ax]; });
        const L = o.x, R = st.w - m.W - o.x, T = o.y, B = st.h - m.H - o.y; const f = (n, s) => n ? `${n > 0 ? '+' : ''}${n} ${s}` : null;
        $('#rzTxt', d).innerHTML = [f(L, 'left'), f(R, 'right'), f(T, 'top'), f(B, 'bottom')].filter(Boolean).join(', ') || 'no change';
        const cvp = $('#rzPrev', d), g = cvp.getContext('2d'); g.clearRect(0, 0, cvp.width, cvp.height); const W2 = Math.max(st.w, m.W) + Math.abs(Math.min(0, o.x)), H2 = Math.max(st.h, m.H) + Math.abs(Math.min(0, o.y));
        const s = Math.min((cvp.width - 20) / W2, (cvp.height - 20) / H2); const bx = 10 + Math.max(0, -o.x) * s, by = 10 + Math.max(0, -o.y) * s;
        if (MINI && MINI.map === m) { g.globalAlpha = .9; g.drawImage(MINI.cv, bx + o.x * s, by + o.y * s, m.W * s, m.H * s); g.globalAlpha = 1; }
        g.strokeStyle = '#636a76'; g.setLineDash([3, 3]); g.strokeRect(bx + o.x * s, by + o.y * s, m.W * s, m.H * s); g.setLineDash([]);
        g.strokeStyle = '#98a5ff'; g.lineWidth = 2; g.strokeRect(bx, by, st.w * s, st.h * s); g.fillStyle = 'rgba(124,140,255,.08)'; g.fillRect(bx, by, st.w * s, st.h * s); };
      $$('[data-ax]', d).forEach(b => b.onclick = () => { st.ax = +b.dataset.ax; st.ay = +b.dataset.ay; setPref('rzAx', st.ax); setPref('rzAy', st.ay); upd(); });
      $('#rzW', d).oninput = upd; $('#rzH', d).oninput = upd; upd();
      $('[data-x]', d).onclick = () => closeModal(null); $('[data-ok]', d).onclick = () => { upd(); const o = off(); closeModal({w: st.w, h: st.h, x: o.x, y: o.y}); }; }});
  if (!r || (r.w === m.W && r.h === m.H && !r.x && !r.y)) return;
  const oW = m.W, oH = m.H;
  const sx = x => x < 0 ? x : x >= oW ? x - oW + r.w : x + r.x, sy = y => y < 0 ? y : y >= oH ? y - oH + r.h : y + r.y; // edge warps stay on their edge
  structural('resize map', () => {
    for (const L of m.layers){ const n = new Uint32Array(r.w * r.h); for (let y = 0; y < oH; y++) for (let x = 0; x < oW; x++){ const nx = x + r.x, ny = y + r.y; if (nx >= 0 && ny >= 0 && nx < r.w && ny < r.h) n[ny * r.w + nx] = L.data[y * oW + x]; } L.data = n; }
    for (const k of Object.keys(m.tdata)){ const n = new Map(); for (const [i, p] of m.tdata[k]){ const x = i % oW + r.x, y = Math.floor(i / oW) + r.y; if (x >= 0 && y >= 0 && x < r.w && y < r.h) n.set(y * r.w + x, p); } m.tdata[k] = n; }
    const ws = mapWarps(m).filter(w => w.kind === 'edge'); if (ws.length) setMapProp(m, 'Warp', ws.map(w => `${sx(w.x)} ${sy(w.y)} ${w.to} ${w.tx} ${w.ty}`).join(' '));
    for (const [key, h] of Object.entries(PROP_HELP)){ if (!h.grp || key === 'Warp') continue; const v = mapProp(m, key); if (!v) continue;
      setMapProp(m, key, groupsOf(v, h.grp).map(e => { e = [...e]; e[h.xy[0]] = String(key === 'NPCWarp' ? sx(+e[h.xy[0]]) : +e[h.xy[0]] + r.x); e[h.xy[1]] = String(key === 'NPCWarp' ? sy(+e[h.xy[1]]) : +e[h.xy[1]] + r.y); return e.join(' '); }).join(' ')); }
    for (const f of m.furniture){ f.x += r.x; f.y += r.y; }
    for (const c of m.cutscenes){ c.viewport = {x: c.viewport.x + r.x, y: c.viewport.y + r.y}; for (const a of c.actors){ a.x += r.x; a.y += r.y; }
      c.cmds = c.cmds.map(s => { const t = s.trim().split(/\s+/); const op = t[0];
        if (op === 'warp' && t.length >= 4){ t[2] = String(+t[2] + r.x); t[3] = String(+t[3] + r.y); return t.join(' '); }
        if (op === 'viewport' && t[1] !== 'move' && t.length >= 3 && !isNaN(+t[1])){ t[1] = String(+t[1] + r.x); t[2] = String(+t[2] + r.y); return t.join(' '); }
        if (op === 'addTemporaryActor' && t.length >= 6){ t[4] = String(+t[4] + r.x); t[5] = String(+t[5] + r.y); return t.join(' '); }
        return s; }); }
    m.W = r.w; m.H = r.h; });
  fitView(); renderAllPanels(); status(`Resized to ${r.w}×${r.h}`);
}

/* ---------- reloading tilesheets (and keeping copies next to maps in step with their originals) ---------- */
function originOf(m, file){ if (!file || file.kind !== 'work') return null; const k = (m.sheetOrigins || {})[file.rel.toLowerCase()]; if (k && AS.files.get(k)) return AS.files.get(k);
  const same = [...(AS.byName.get(stripExt(file.name).toLowerCase()) || [])].filter(f => f.kind !== 'work'); return same.length === 1 ? same[0] : null; }
async function blobsDiffer(a, b){ if (a.size !== b.size) return true; const [x, y] = [new Uint8Array(await a.arrayBuffer()), new Uint8Array(await b.arrayBuffer())]; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return true; return false; }
async function syncSheetCopies(m){ // copies of mod sheets saved next to a workspace map: update them when the original changed
  if (!m.savedRel || AS.state.work !== 'ok') return 0; let n = 0;
  for (const ts of m.tilesets){ const f = ts.file || resolveSheet(ts.image, {kind: 'work', rel: m.savedRel}, 'spring'); if (!f || f.kind !== 'work') continue; const o = originOf(m, f); if (!o) continue;
    try { o.forget(); f.forget(); const [ob, cb] = [await o.getFile(), await f.getFile()];
      if (await blobsDiffer(ob, cb)){ const nf = await workWrite(f.rel, ob); (m.sheetOrigins ||= {})[f.rel.toLowerCase()] = o.key; if (ts.file === f) ts.file = nf; IMG.delete(f.key); IMGS.delete(f.key); MASKS.delete(f.key); n++; }
      else (m.sheetOrigins ||= {})[f.rel.toLowerCase()] = o.key; } catch(e){ console.warn('sync', e); } }
  return n;
}
async function reloadSheetFile(file){
  if (!file) return; saveTabState(); let synced = 0; const keys = new Set([file.key]); const maps = TABS.map(t => t === TABS[TAB] ? E.map : t.map);
  for (const m of maps){ // the copy next to a map and its original count as the same sheet
    for (const ts of m.tilesets){ if (!ts.file) continue; const o = originOf(m, ts.file); if (ts.file.key === file.key && o) keys.add(o.key); if (o && o.key === file.key) keys.add(ts.file.key); }
    if (m.tilesets.some(ts => ts.file && keys.has(ts.file.key))) synced += await syncSheetCopies(m); }
  const loaded = new Map();
  for (const k of keys){ const f = AS.files.get(k); if (!f) continue; f.forget(); IMG.delete(k); IMGS.delete(k); MASKS.delete(k); }
  SPRITE.clear(); PAL.img = null; PAL.imgKey = null;
  const imgFor = async f => { if (!loaded.has(f.key)) loaded.set(f.key, await imgOf(f)); return loaded.get(f.key); };
  for (const m of maps){ let hit = false;
    for (const ts of m.tilesets){ if (!ts.file || !keys.has(ts.file.key)) continue; const f = AS.files.get(ts.file.key) || ts.file; const img = await imgFor(f); ts.file = f; ts.img = img;
      if (img){ ts.iw = img.width; ts.ih = img.height; ts.columns = Math.floor(img.width / ts.tw); ts.tilecount = ts.columns * Math.floor(img.height / ts.th); } hit = true; }
    if (hit){ if (m.chunks) m.chunks.clear(); m.ver = (m.ver || 0) + 1; m._lm = null; } }
  const pf = AS.files.get(file.key) || file; const img = await imgFor(pf); if (PAL.file && keys.has(PAL.file.key)) PAL.file = AS.files.get(PAL.file.key) || PAL.file;
  renderPaletteSheets(); drawPalette(); draw(); drawMini();
  toast(`⟳ Reloaded <b>${esc(pf.name)}</b>${img ? ` (${img.width}×${img.height})` : ' — couldn\'t read it'}${synced ? ` and updated ${synced} cop${synced === 1 ? 'y' : 'ies'} next to your map${synced === 1 ? '' : 's'} from it` : keys.size > 1 ? ' — the copy next to your map already matches it' : ''}`, img ? 'ok' : 'bad');
}

/* ---------- following warps: Ctrl+click a warp with Select (warps visible) ---------- */
let LOCDATA = null; // Data/Locations: name -> map asset
async function locationsData(){ if (LOCDATA && LOCDATA.ver === AS.ver) return LOCDATA.map; const map = new Map();
  const f = fileAt('vanilla', 'Data/Locations.json'); if (f){ try { for (const [k, v] of Object.entries(parseLoose(await f.text()) || {})){ const p = v && v.CreateOnLoad && v.CreateOnLoad.MapPath; if (p) map.set(k.toLowerCase(), String(p).replace(/\\/g, '/').toLowerCase()); } } catch(e){} }
  LOCDATA = {ver: AS.ver, map}; return map; }
async function resolveLocation(name){
  const n = String(name || '').toLowerCase(); if (!n) return null; const L = await locationsData(); const asset = L.get(n);
  const mod = AS.maps.find(m => m.kind === 'mods' && m.loaded && (String(m.name).toLowerCase() === n || (asset && String(m.asset || '').toLowerCase() === asset)));
  if (mod) return mod; // a Content Patcher Load or custom location replaces the game's map
  const van = AS.maps.find(m => m.kind === 'vanilla' && ((asset && m.asset.toLowerCase() === asset) || m.name.toLowerCase() === n));
  return van || AS.maps.find(m => m.kind === 'work' && m.name.toLowerCase() === n) || null;
}
function warpAt(t){ const m = E.map; return mapWarps(m).find(w => clamp(w.x, 0, m.W - 1) === t.x && clamp(w.y, 0, m.H - 1) === t.y) || null; }
async function followWarp(w){
  const entry = await resolveLocation(w.to); if (!entry){ toast(`Can't find a map for <b>${esc(w.to)}</b>. It may come from a mod that isn't installed, or be built by code.`, 'bad'); return; }
  const from = TAB, untouched = !E.dirty && !E.undo.length && TABS.length > 0;
  await openEntry(entry, {quiet: true}); // switches to its tab if it's already open
  if (!E.map) return;
  if (untouched && TAB !== from && TABS[from]){ await closeTab(from); }
  if (!isNaN(w.tx) && !isNaN(w.ty)){ E.mark = {x: w.tx, y: w.ty}; centerOn(clamp(w.tx, 0, E.map.W - 1), clamp(w.ty, 0, E.map.H - 1), Math.max(E.cam.z, 2)); }
  status(`Warped to <b>${esc(E.map.name)}</b> at ${w.tx}, ${w.ty}${untouched ? ' — the unedited map you came from was closed' : ''}`);
}
