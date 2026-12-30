/* ================================================================ panels */
function showLeft(t){ $$('#ltabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $$('#left .pane').forEach(p => p.classList.toggle('on', p.id === 'p-' + t)); setPref('ltab', t); }
function showRight(t){ $$('#rtabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $$('#right .pane').forEach(p => p.classList.toggle('on', p.id === 'p-' + t)); setPref('rtab', t);
  if (t === 'tiles') drawPalette(); if (t === 'furn') renderFurnPanel(); if (t === 'scene') renderScenePanel(); if (t === 'chars') renderCharsPanel(); if (t === 'stamps') renderStamps(); if (t === 'inspect') renderInspect(); if (t === 'marks') renderLightsPanel(); }
function renderAllPanels(){ renderJunimoPanel(); renderLightsPanel(); renderLayers(); renderMapProps(); renderPaletteSheets(); renderStamps(); renderFurnPanel(); renderInspect(); renderScenePanel(); renderHud(); updTitle(); updUndo(); renderEmpty(); }
function updTitle(){ const m = E.map; const t = $('#mapTitle'); renderTabs();
  if (!m){ t.innerHTML = 'No map open'; t.className = 'mut'; document.title = 'Map Creator'; return; }
  const src = m.savedRel ? 'My maps' : m.src.kind === 'vanilla' ? 'Game map · Save as…' : m.src.kind === 'mods' ? `Mod map (${esc(m.src.pack || '')}) · Save as…` : 'New map · not saved';
  t.className = E.dirty ? 'dirty' : ''; t.innerHTML = `${esc(m.name)} <span class="src">${m.W}×${m.H} · ${src}</span>`; document.title = (E.dirty ? '● ' : '') + m.name + ' — Map Creator'; }

/* ---------- HUD on the map ---------- */
function renderHud(){
  const h = $('#hud'); if (!E.map){ h.innerHTML = ''; return; }
  const tools = Object.entries(TOOLS).map(([k, [l]]) => `<button class="btn sm ${E.tool === k ? 'on' : ''}" data-tool="${k}" title="${l.slice(2)} (${esc(keyOfTool(k))})">${l.split(' ')[0]}<span class="dim" style="font-size:10px">${esc(keyOfTool(k))}</span></button>`).join('');
  let extra = '';
  if (E.pick) extra = `<span class="hudbox" style="border-color:var(--gold)">📍 ${esc(E.pick.label)} <button class="btn sm" data-x>Cancel</button></span>`;
  else if (E.tool === 'erase') extra = `<span class="hudbox">Size <b>${E.eraser}</b> <span class="dim">[ ]</span></span>`;
  else if (E.tool === 'select' && E.sel) extra = `<span class="hudbox">${E.sel.w}×${E.sel.h} <label><input type="checkbox" id="selAll" ${E.selAll ? 'checked' : ''}> all layers</label> <button class="btn sm" data-a="copy">Copy</button><button class="btn sm" data-a="cut">Cut</button><button class="btn sm" data-a="del">Clear</button><button class="btn sm" data-a="stamp" title="Save as an object you can place again">★ Object</button><button class="btn sm" data-a="prop">Props…</button></span>`;
  else if (E.tool === 'furn' && E.furnArmed) extra = `<span class="hudbox">🪑 <b>${esc(E.furnArmed.name)}</b> rot ${E.furnRot} <button class="btn sm" data-a="rot">↻ R</button><button class="btn sm" data-x>Done</button></span>`;
  h.innerHTML = `<div class="row" style="gap:6px;align-items:flex-start"><div class="hudbox row" style="gap:3px">${tools}</div>
    <div class="hudbox row" style="gap:4px"><span class="dim" title="${esc(keyOf('layer.down'))} / ${esc(keyOf('layer.up'))} step back / forward">Layer</span><select id="hudLayer">${E.map.layers.map(l => `<option ${l.name === E.layer ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>${extra}</div>
    <div class="hudbox" id="hudInfo" style="max-width:520px;font-size:12px"></div>`;
  $$('[data-tool]', h).forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#hudLayer', h).onchange = e => selectLayer(e.target.value);
  const x = $('[data-x]', h); if (x) x.onclick = () => { E.pick = null; E.furnArmed = null; renderHud(); draw(); };
  const sa = $('#selAll', h); if (sa) sa.onchange = () => { E.selAll = sa.checked; renderInfo(); };
  renderInfo();
  $$('[data-a]', h).forEach(b => b.onclick = () => ({copy: () => copySel(false), cut: () => copySel(true), del: deleteSel, rot: () => rotateArmed(1), stamp: () => saveSelAsStamp(), prop: () => { showRight('inspect'); renderInspectSel(); }})[b.dataset.a]());
}
function selectLayer(n){ FILLC = null; E.layer = n; const L = layerByName(n); if (L && !L.visible && /^paths$/i.test(n)){ L.visible = true; invalidateAll(); } renderLayers(); renderHud(); draw(); status('Layer: <b>' + esc(n) + '</b>'); }

/* ---------- empty-state card ---------- */
function renderEmpty(){
  const el = $('#empty'); if (E.map){ el.innerHTML = ''; return; }
  const need = Object.keys(KINDS).filter(k => AS.state[k] === 'needperm'); const none = Object.keys(KINDS).filter(k => (!AS.h[k] && !KINDS[k].optional) || AS.state[k] === 'moved');
  const moved = Object.keys(KINDS).filter(k => AS.state[k] === 'moved');
  el.innerHTML = `<div class="card"><h2>Binning Map Creator</h2>
   ${need.length ? `<div class="note warn">Chrome needs one click to reopen your folders (${need.map(k => KINDS[k].label).join(', ')}). Pick <b>Allow on every visit</b> and it will reload them by itself next time.</div><button class="btn pri" id="eRe">🔓 Reconnect folders</button>` : ''}
   ${moved.length ? `<div class="note warn">${moved.map(k => `<b>${esc(AS.h[k].name)}</b>`).join(', ')} was moved or renamed. Connect your Stardew Assets folder again (or each folder below).</div>` : ''}
   ${none.length ? `<p class="mut">Point it at your files once — they're read where they are, and reloaded automatically when the app opens.</p><div class="col"><button class="btn pri" data-root>📁 Connect Stardew Assets folder… <span class="dim">(Vanilla, Mods, New)</span></button>${none.map(k => `<button class="btn" data-pick="${k}">${KINDS[k].icon} Connect ${KINDS[k].label} folder…</button>`).join('')}</div>` : ''}
   <p class="mut" style="margin-top:12px">Then <b>＋ New</b> to start a map, or open one from the <b>Maps</b> list on the left.</p>
   <div class="row"><button class="btn pri" id="eNew">＋ New map</button><button class="btn" id="eHelp">? Keys &amp; tips</button></div></div>`;
  const re = $('#eRe', el); if (re) re.onclick = reconnectAll;
  $$('[data-pick]', el).forEach(b => b.onclick = () => pickFolder(b.dataset.pick)); $$('[data-root]', el).forEach(b => b.onclick = pickAssetsRoot);
  $('#eNew', el).onclick = newMapDialog; $('#eHelp', el).onclick = showHelp;
}

/* ---------- Sources ---------- */
function renderSources(){
  const p = $('#p-src'); const need = Object.keys(KINDS).some(k => AS.state[k] === 'needperm');
  p.innerHTML = `${need ? `<button class="btn pri" id="srcRe" style="width:100%;margin-bottom:8px">🔓 Reconnect folders</button>` : ''}
   <button class="btn ${Object.keys(KINDS).some(k => (!AS.h[k] && !KINDS[k].optional) || AS.state[k] === 'moved') ? 'pri' : ''}" data-root style="width:100%;margin-bottom:8px" title="Pick the folder that holds Vanilla, Mods and New; each is connected">📁 Connect Stardew Assets folder…</button>
   ${Object.entries(KINDS).map(([k, K]) => { const st = AS.state[k]; const dot = st === 'ok' ? 'ok' : st === 'needperm' || st === 'loading' ? 'warn' : st === 'error' || st === 'moved' ? 'bad' : '';
     return `<div class="folder"><span class="lbl"><span class="dot ${dot}"></span>${K.icon} ${K.label}</span>
      <span class="row" style="gap:3px">${AS.h[k] ? `<button class="btn sm" data-rescan="${k}" title="Scan the folder again">⟳</button><button class="btn sm" data-forget="${k}" title="Forget this folder">✕</button>` : ''}<button class="btn sm" data-pick="${k}">${AS.h[k] ? 'Change…' : 'Connect…'}</button></span>
      <span class="st">${AS.h[k] ? `<b>${esc(AS.h[k].name)}</b> · ${st === 'ok' ? esc(AS.info[k]) : st === 'needperm' ? 'needs one click to reopen' : st === 'loading' ? 'loading…' : st === 'error' ? esc(AS.info[k]) : st === 'moved' ? '<span class="bad">moved or renamed — Change… or connect the Stardew Assets folder</span>' : ''}` : esc(K.hint)}</span></div>`; }).join('')}
   <h3>What was found</h3>
   <div class="small mut">${AS.maps.filter(m => m.kind === 'vanilla').length} game maps · ${AS.maps.filter(m => m.kind === 'mods' && m.loaded).length} mod maps (${AS.maps.filter(m => m.kind === 'mods' && !m.loaded).length} other map files) · ${AS.maps.filter(m => m.kind === 'work').length} of your maps<br>
   ${[...AS.files.values()].filter(f => f.rel.toLowerCase().endsWith('.png')).length.toLocaleString()} images · ${AS.furn.length} furniture · ${AS.chars.length} character sprites · ${AS.packs.filter(p => p.cp).length} Content Patcher packs</div>
   <div class="note">Chrome remembers these folders. When it asks, choose <b>Allow on every visit</b> so they reload without a click. Nothing from inside them is copied into the browser.</div>
   <h3>Workspace layout</h3><div class="small mut"><code>maps\\Name.tmx</code> your maps · <code>maps\\Name.mapcreator.json</code> furniture, cutscenes and notes for that map · <code>_mapcreator\\library.json</code> favourites, objects and characters · <code>_mapcreator\\thumbs</code> previews · <code>exports\\</code> snippets</div>`;
  const re = $('#srcRe', p); if (re) re.onclick = reconnectAll;
  $$('[data-pick]', p).forEach(b => b.onclick = () => pickFolder(b.dataset.pick)); $$('[data-root]', p).forEach(b => b.onclick = pickAssetsRoot);
  $$('[data-rescan]', p).forEach(b => b.onclick = () => loadFolder(b.dataset.rescan, AS.h[b.dataset.rescan], true, true));
  $$('[data-forget]', p).forEach(b => b.onclick = async () => { if (await confirmBox('Forget folder', `Stop using <b>${esc(AS.h[b.dataset.forget].name)}</b>? Nothing on disk is touched.`, 'Forget')) forgetFolder(b.dataset.forget); });
  renderEmpty();
}

/* ---------- Layers ---------- */
function renderLayers(){
  const p = $('#p-layers'); const m = E.map; if (!m){ p.innerHTML = '<div class="mut">Open a map first.</div>'; return; }
  const used = new Set(); for (const L of m.layers) for (let i = 0; i < L.data.length; i += 1){ const g = L.data[i]; if (g & GMASK){ const ts = tsFor(m, g); if (ts) used.add(ts); } if (used.size === m.tilesets.length) break; }
  p.innerHTML = `<h3>Layers <span class="grow"></span><button class="btn sm" id="lyAdd">＋ Add</button></h3>
   <div class="list">${[...m.layers].reverse().map(L => `<div class="layer ${L.name === E.layer ? 'on' : ''}" data-l="${esc(L.name)}">
     <span class="ic ${L.visible ? '' : 'off'}" data-vis title="Show / hide">👁</span><span class="ic ${L.locked ? '' : 'off'}" data-lock title="Lock">🔒</span>
     <span class="nm">${esc(L.name)}</span>${isAboveActors(L.name) ? '<span class="pill" title="Drawn above the player">above</span>' : ''}${/^Buildings$/i.test(L.name) ? '<span class="pill" title="Blocks walking">solid</span>' : ''}</div>`).join('')}</div>
   ${activeLayer() ? `<div class="row" style="margin-top:6px"><span class="dim">Opacity</span><input type="range" min="0" max="1" step="0.05" value="${activeLayer().opacity}" id="lyOp" class="grow"><button class="btn sm" id="lyRen">Rename</button><button class="btn sm" id="lyClr">Clear</button><button class="btn sm bad" id="lyDel">Delete</button></div>` : ''}
   <div class="note">👁 and opacity are for viewing only — they aren't saved into the map. Paths (spawn and tree markers the game never draws) starts hidden. Draw order is the game's: Back, Back2…, Buildings, Paths, then Front, AlwaysFront above the player. <b>Buildings</b> tiles block walking unless they have a <code>Passable</code> property.</div>
   <h3>Tilesheets on this map <span class="grow"></span><button class="btn sm" id="tsClean" title="Remove sheets no tile uses">Tidy</button></h3>
   <div class="list">${m.tilesets.map((t, i) => `<div class="li" data-ts="${i}" title="${esc(t.file ? t.file.kind + ': ' + t.file.rel : 'not found')}"><span class="dot ${t.img ? 'ok' : 'bad'}"></span><span class="nm">${esc(t.name)}</span><span class="sub">${esc(t.image)}</span>${used.has(t) ? '' : '<span class="pill">unused</span>'}${t.file ? `<button class="btn sm ghost" data-tsr="${i}" title="Reload from disk">⟳</button>` : ''}</div>`).join('')}</div>`;
  $$('.layer', p).forEach(el => { const n = el.dataset.l; el.onclick = e => { const L = layerByName(n);
    if (e.target.dataset.vis !== undefined){ L.visible = !L.visible; invalidateAll(); renderLayers(); draw(); drawMini(); return; }
    if (e.target.dataset.lock !== undefined){ L.locked = !L.locked; renderLayers(); return; } selectLayer(n); }; });
  $('#lyAdd', p).onclick = addLayerDialog;
  const op = $('#lyOp', p); if (op) op.oninput = () => { activeLayer().opacity = +op.value; draw(); };
  const rn = $('#lyRen', p); if (rn) rn.onclick = async () => { const L = activeLayer(); const n = await ask('Rename layer', {value: L.name}); if (!n || n === L.name || layerByName(n)) return;
    structural('rename layer', () => { const l = activeLayer(); if (m.tdata[l.name]){ m.tdata[n] = m.tdata[l.name]; delete m.tdata[l.name]; } l.name = n; E.layer = n; sortLayers(m); }); renderLayers(); renderHud(); };
  const cl = $('#lyClr', p); if (cl) cl.onclick = async () => { if (!(await confirmBox('Clear layer', `Remove every tile on <b>${esc(E.layer)}</b>?`, 'Clear', true))) return; structural('clear layer', () => activeLayer().data.fill(0)); };
  const dl = $('#lyDel', p); if (dl) dl.onclick = async () => { if (!(await confirmBox('Delete layer', `Delete <b>${esc(E.layer)}</b> and its tiles?`, 'Delete', true))) return; structural('delete layer', () => { m.layers = m.layers.filter(l => l.name !== E.layer); delete m.tdata[E.layer]; E.layer = (m.layers[0] || {}).name; }); renderLayers(); renderHud(); };
  $('#tsClean', p).onclick = () => { const un = m.tilesets.filter(t => !used.has(t) && !m.furniture.some(f => { const fl = furnTexFile(furnDef(f.id)); return fl && t.file && fl.key === t.file.key; })); if (!un.length) return status('Every tilesheet is used');
    structural('remove unused tilesheets', () => { m.tilesets = m.tilesets.filter(t => !un.includes(t)); }); renderLayers(); status(`Removed ${un.length} unused tilesheet(s). Tile numbers are unchanged.`); };
  $$('[data-tsr]', p).forEach(b => b.onclick = e => { e.stopPropagation(); reloadSheetFile(m.tilesets[+b.dataset.tsr].file); });
  $$('[data-ts]', p).forEach(el => el.onclick = () => { const t = m.tilesets[+el.dataset.ts]; if (t.file){ palShowFile(t.file); showRight('tiles'); } });
}

/* ---------- Map properties + warps ---------- */
/* ---------- Tiles palette ---------- */
const PAL = {file: null, zoom: pref('palZoom', 2), sel: null, drag: null, recent: pref('palRecent', [])};
function renderPaletteSheets(){
  const p = $('#p-tiles'); if (!p.dataset.built){ p.dataset.built = 1;
    p.innerHTML = `<div class="row"><select id="palSheet" class="grow" title="Tilesheet"></select><button class="btn sm" id="palReload" title="Reload this tilesheet from disk (picks up edits you made to the image)">⟳</button><div class="seg" id="palZ">${[1, 2, 3].map(z => `<button class="btn sm" data-z="${z}">${z}×</button>`).join('')}</div></div><div id="palNote" class="small mut"></div>
      <div class="row" style="position:relative"><input id="palFind" class="grow" placeholder="Find a tilesheet… (outdoors, furniture) · @mod to search one mod" autocomplete="off"><div id="palFound" class="menu" style="display:none;position:absolute;top:28px;left:0;right:0;max-height:260px;overflow:auto"></div></div>
      <div id="palWrap"><canvas id="palCv"></canvas></div>
      <div id="brushBox"></div>`;
    bindPalette(); }
  const sel = $('#palSheet'); const m = E.map; const opts = [];
  if (m) for (const t of m.tilesets) if (t.file) opts.push([t.file.key, `▣ ${t.name}  (${stripExt(t.file.name)})`]);
  for (const k of PAL.recent) if (!opts.some(o => o[0] === k) && AS.files.get(k)) opts.push([k, '↺ ' + stripExt(AS.files.get(k).name)]);
  sel.innerHTML = opts.length ? opts.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('') : '<option value="">— open a map or find a sheet —</option>';
  if (PAL.file && opts.some(o => o[0] === PAL.file.key)) sel.value = PAL.file.key; else if (opts.length){ PAL.file = AS.files.get(opts[0][0]) || (m && m.tilesets.find(t => t.file && t.file.key === opts[0][0]) || {}).file; sel.value = opts[0][0]; }
  $$('#palZ .btn').forEach(b => b.classList.toggle('on', +b.dataset.z === PAL.zoom));
  { const n = $('#palNote'); const o = E.map && PAL.file && originOf(E.map, PAL.file); n.innerHTML = PAL.file ? (o ? `A copy saved next to your map. Original: <b>${esc(o.rel)}</b> — ⟳ updates the copy when the original changed.` : `<span class="dim">${esc(PAL.file.kind === 'vanilla' ? 'game' : PAL.file.kind === 'work' ? 'workspace' : 'mod')}: ${esc(PAL.file.rel)}</span>`) : ''; }
  drawPalette(); renderBrushBox();
}
let PACKDIR = null; // folder (lower) -> pack name, rebuilt when the catalogs change
function packOfFile(f){ if (f.kind !== 'mods') return null;
  if (!PACKDIR || PACKDIR.ver !== AS.ver){ PACKDIR = {ver: AS.ver, dirs: new Map(), files: new Map()}; for (const p of AS.packs) if (p.dir) PACKDIR.dirs.set(p.dir.toLowerCase(), p.name); }
  let r = PACKDIR.files.get(f.key); if (r !== undefined) return r; r = null;
  const segs = f.rel.toLowerCase().split('/'); for (let i = segs.length - 1; i > 0 && r === null; i--){ const d = segs.slice(0, i).join('/'); if (PACKDIR.dirs.has(d)) r = PACKDIR.dirs.get(d); }
  PACKDIR.files.set(f.key, r); return r; }
let SHEETS_C = null;
function sheetFilesCached(){ if (!SHEETS_C || SHEETS_C.ver !== AS.ver || SHEETS_C.n !== AS.files.size){ SHEETS_C = {ver: AS.ver, n: AS.files.size, list: sheetFiles().map(f => ({f, rel: f.rel.toLowerCase(), top: f.rel.toLowerCase().split('/')[0]}))}; } return SHEETS_C.list; }
function sheetFiles(){ return [...AS.files.values()].filter(f => /\.png$/i.test(f.rel) && (f.kind !== 'vanilla' || /^(maps|tilesheets)\//i.test(f.rel))); }
function bindPalette(){
  $('#palSheet').onchange = e => { const k = e.target.value; const f = AS.files.get(k) || (E.map && (E.map.tilesets.find(t => t.file && t.file.key === k) || {}).file); if (f) palShowFile(f); };
  $('#palReload').onclick = () => reloadSheetFile(PAL.file);
  $$('#palZ .btn').forEach(b => b.onclick = () => { PAL.zoom = +b.dataset.z; setPref('palZoom', PAL.zoom); renderPaletteSheets(); });
  const find = $('#palFind'), out = $('#palFound');
  let findT = null;
  find.oninput = () => { clearTimeout(findT); findT = setTimeout(runFind, 120); };
  const runFind = () => { const raw = find.value.trim().toLowerCase(); if (!raw){ out.style.display = 'none'; return; }
    let packQ = null; const words = []; for (const w of raw.split(/\s+/)) if (w.startsWith('@')) packQ = w.slice(1); else words.push(w);
    const src = f => f.kind === 'vanilla' ? 'game' : f.kind === 'work' ? 'workspace' : (packOfFile(f) || f.rel.split('/')[0]);
    const hits = []; // pack names are only worked out when @ is used, and only for files that already match the words
    for (const e of sheetFilesCached()){ if (!words.every(w => e.rel.includes(w))) continue; const f = e.f;
      if (packQ){ if (packQ === 'game' || packQ === 'vanilla'){ if (f.kind !== 'vanilla') continue; } else if (packQ === 'mine' || packQ === 'workspace'){ if (f.kind !== 'work') continue; }
        else if (f.kind !== 'mods' || !(e.top.includes(packQ) || String(packOfFile(f) || '').toLowerCase().includes(packQ))) continue; }
      hits.push(f); }
    hits.sort((a, b) => (a.kind === 'vanilla' ? 0 : 1) - (b.kind === 'vanilla' ? 0 : 1) || a.rel.length - b.rel.length);
    out.innerHTML = hits.slice(0, 120).map(f => `<button data-k="${esc(f.key)}" title="${esc(f.rel)}"><span>${esc(stripExt(f.name))}</span><span class="dim small">${esc(src(f))}</span></button>`).join('') + (hits.length > 120 ? `<div class="dim small" style="padding:4px 9px">${hits.length - 120} more — type more to narrow it down</div>` : '') || `<div class="dim" style="padding:6px">No images match${packQ ? ` in “${esc(packQ)}”` : ''}. Type @ and part of a mod's name to search one mod (e.g. @cape tree), @game for the game's sheets.</div>`; out.style.display = 'block'; };
  find.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); clearTimeout(findT); runFind(); const b = $('button', out); if (b) b.click(); } else if (e.key === 'Escape'){ find.value = ''; out.style.display = 'none'; } };
  out.onclick = e => { const b = e.target.closest('button'); if (!b) return; out.style.display = 'none'; find.value = ''; palShowFile(AS.files.get(b.dataset.k)); };
  find.onblur = () => setTimeout(() => out.style.display = 'none', 200);
  const pc = $('#palCv');
  const cellOf = e => { const r = pc.getBoundingClientRect(); return {x: Math.floor((e.clientX - r.left) / (16 * PAL.zoom)), y: Math.floor((e.clientY - r.top) / (16 * PAL.zoom))}; };
  pc.onpointerdown = e => { if (!PAL.img) return; pc.setPointerCapture(e.pointerId); const c = cellOf(e); PAL.drag = c; PAL.sel = {x: c.x, y: c.y, w: 1, h: 1}; drawPalette(); };
  pc.onpointermove = e => { if (!PAL.drag) { const c = cellOf(e); pc.title = PAL.img ? `#${c.y * PAL.cols + c.x}  (${c.x}, ${c.y})` : ''; return; } const c = cellOf(e); PAL.sel = normRect(PAL.drag, {x: clamp(c.x, 0, PAL.cols - 1), y: clamp(c.y, 0, PAL.rows - 1)}); drawPalette(); };
  pc.onpointerup = () => { if (!PAL.drag) return; PAL.drag = null; const s = PAL.sel; setBrush(brushFromSheet(PAL.file, s.x, s.y, s.w, s.h, PAL.cols)); };
}
async function palShowFile(file, local){
  if (!file) return; PAL.file = file; PAL.img = await imgOf(file); if (!PAL.img) return toast('Could not open ' + esc(file.rel), 'bad');
  PAL.cols = Math.floor(PAL.img.width / 16); PAL.rows = Math.floor(PAL.img.height / 16);
  PAL.recent = [file.key, ...PAL.recent.filter(k => k !== file.key)].slice(0, 12); setPref('palRecent', PAL.recent);
  if (local != null) PAL.sel = {x: local % PAL.cols, y: Math.floor(local / PAL.cols), w: 1, h: 1};
  renderPaletteSheets(); drawPalette();
  if (local != null){ const w = $('#palWrap'); w.scrollTop = PAL.sel.y * 16 * PAL.zoom - w.clientHeight / 2; w.scrollLeft = PAL.sel.x * 16 * PAL.zoom - w.clientWidth / 2; }
}
async function drawPalette(){
  const pc = $('#palCv'); if (!pc) return; if (PAL.file && (!PAL.img || PAL.imgKey !== PAL.file.key)){ PAL.img = await imgOf(PAL.file); PAL.imgKey = PAL.file.key; if (PAL.img){ PAL.cols = Math.floor(PAL.img.width / 16); PAL.rows = Math.floor(PAL.img.height / 16); } }
  const img = PAL.img; if (!img){ pc.width = 1; pc.height = 1; return; }
  const z = PAL.zoom; pc.width = img.width * z; pc.height = img.height * z; const g = pc.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, pc.width, pc.height);
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); for (let x = 0; x <= PAL.cols; x++){ g.moveTo(x * 16 * z + .5, 0); g.lineTo(x * 16 * z + .5, pc.height); } for (let y = 0; y <= PAL.rows; y++){ g.moveTo(0, y * 16 * z + .5); g.lineTo(pc.width, y * 16 * z + .5); } g.stroke();
  // tiles with properties in the open map's tileset
  const ts = E.map && PAL.file && tsForFile(PAL.file); if (ts){ g.fillStyle = 'rgba(90,150,255,.25)'; for (const id of Object.keys(ts.tileProps)){ const i = +id; g.fillRect((i % PAL.cols) * 16 * z, Math.floor(i / PAL.cols) * 16 * z, 16 * z, 16 * z); } }
  const s = PAL.sel; if (s){ g.strokeStyle = '#98a5ff'; g.lineWidth = 2; g.strokeRect(s.x * 16 * z + 1, s.y * 16 * z + 1, s.w * 16 * z - 2, s.h * 16 * z - 2); g.fillStyle = 'rgba(124,140,255,.2)'; g.fillRect(s.x * 16 * z, s.y * 16 * z, s.w * 16 * z, s.h * 16 * z); }
}
function brushCanvas(b, max = 96){
  const c = document.createElement('canvas'); const s = Math.max(1, Math.min(4, Math.floor(max / (Math.max(b.w, b.h) * 16)) || 1)); const sc = Math.min(s, max / (Math.max(b.w, b.h) * 16));
  c.width = Math.max(1, Math.round(b.w * 16 * sc)); c.height = Math.max(1, Math.round(b.h * 16 * sc)); const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const order = Object.keys(b.layers).sort((x, y) => { const A = layerRank(x === '*' ? 'Back' : x), B = layerRank(y === '*' ? 'Back' : y); return A[0] - B[0] || A[1] - B[1]; });
  for (const ln of order){ const cells = b.layers[ln]; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++){ const cell = cells[y * b.w + x]; if (!cell) continue; const img = imgSync(cell.file); if (!img) continue;
    drawTileTo(g, {img, columns: Math.floor(img.width / 16), tw: 16, th: 16, ih: img.height}, cell.local, cell.flags, x * 16 * sc, y * 16 * sc, 16 * sc); } }
  return c;
}
function renderBrushBox(){
  const bx = $('#brushBox'); if (!bx) return; const b = E.brush;
  if (!b){ bx.innerHTML = '<div class="note">Drag over tiles above to make a brush. Right-drag on the map copies tiles from it (Shift = every layer).</div>'; return; }
  bx.innerHTML = `<div class="card row" style="align-items:flex-start;margin:0"><div id="bPrev" class="brushPrev"></div><div class="col grow"><b class="small">${esc(b.label || 'Brush')}</b>
    <span class="small dim">${b.w}×${b.h} · ${Object.keys(b.layers).map(l => l === '*' ? 'active layer' : l).join(', ')}</span>
    <div class="row" style="gap:3px"><button class="btn sm" data-t="cw" title="Rotate clockwise (R)">↻ R</button><button class="btn sm" data-t="flipH" title="Flip left-right (X)">⇋ X</button><button class="btn sm" data-t="flipV" title="Flip up-down (Y)">⇅ Y</button><button class="btn sm" id="bStamp" title="Save as an object">★ Save</button></div>
    <span class="small dim">Rotated / flipped tiles work in .tmx maps loaded through SMAPI.</span></div></div>`;
  $('#bPrev', bx).appendChild(brushCanvas(b, 110));
  $$('[data-t]', bx).forEach(el => el.onclick = () => { E.brush = transformBrush(E.brush, el.dataset.t); renderBrushBox(); draw(); });
  $('#bStamp', bx).onclick = () => saveBrushAsStamp();
}

/* ---------- Inspect ---------- */
const TILE_PROP_PRESETS = ['Action', 'TouchAction', 'Passable', 'Water', 'Diggable', 'NoSpawn', 'Type', 'NPCBarrier', 'Shadow', 'NoFurniture', 'TemporaryBarrier', 'Placeable', 'Buildable'];
function renderInspect(){
  const p = $('#p-inspect'); if (!p) return; const m = E.map;
  if (!m || !E.inspect){ p.innerHTML = `<div class="note">Use the 🔍 Inspect tool (<kbd>Q</kbd>) and click a tile to see every layer's tile and edit its properties (Action, TouchAction, Passable, Water…).</div>${E.sel ? '<button class="btn" id="insSel">Edit properties of the selection</button>' : ''}`; const s = $('#insSel', p); if (s) s.onclick = renderInspectSel; return; }
  const {x, y} = E.inspect; const w = walkGrid()[y * m.W + x]; const wl = ['empty (no Back tile)', 'walkable', 'blocked by a Buildings tile', 'water', 'blocked by furniture', 'blocked (Passable F)'][w];
  p.innerHTML = `<h3>Tile ${x}, ${y} <span class="grow"></span><span class="pill ${w === 1 ? 'ok' : 'warn'}">${wl}</span></h3>` + m.layers.map(L => {
    const g = L.data[y * m.W + x]; const ts = tsFor(m, g); const own = tdataAt(m, L.name, x, y) || {}; const sp = ts ? ts.tileProps[(g & GMASK) - ts.firstgid] || {} : {};
    if (!ts && !Object.keys(own).length) return `<div class="li" style="opacity:.5"><span class="nm">${esc(L.name)}</span><span class="sub">empty</span></div>`;
    return `<div class="card" data-l="${esc(L.name)}"><div class="row"><canvas width="32" height="32" data-prev="${esc(L.name)}" class="brushPrev"></canvas><div class="grow"><b>${esc(L.name)}</b><div class="small dim">${ts ? `${esc(ts.name)} #${(g & GMASK) - ts.firstgid}${g & (FH | FV | FD) ? ' (rotated/flipped)' : ''}` : 'no tile'}</div></div>${ts ? `<button class="btn sm" data-pickt="${esc(L.name)}" title="Use as brush">💧</button>` : ''}</div>
      ${Object.keys(sp).length ? `<div class="small mut" style="margin-top:4px" title="These come with the tilesheet (every use of this tile)">Sheet: ${Object.entries(sp).map(([k, v]) => `<span class="pill">${esc(k)}=${esc(v)}</span>`).join(' ')}</div>` : ''}
      ${/^paths$/i.test(L.name) && pathsInfoAt(x, y) ? (pi => `<div class="small" style="margin-top:4px;color:var(--gold)">🌱 Paths ${pi.i}: <b>${esc(pi.info[0])}</b> — ${esc(pi.info[1])} <span class="dim">(${esc(pi.info[2])})</span></div>`)(pathsInfoAt(x, y)) : ''}
      <div class="kv" style="margin-top:5px">${Object.entries(own).map(([k, v]) => `<input value="${esc(k)}" data-ok="${esc(k)}" data-kk><input value="${esc(v)}" data-ok="${esc(k)}" data-vv><button class="btn sm ghost bad" data-rm="${esc(k)}">✕</button>`).join('')}</div>
      <div class="row" style="margin-top:4px"><select data-add data-combo><option value="">＋ Property…</option>${TILE_PROP_PRESETS.map(k => `<option value="${k}">${k}${PROP_HELP[k] ? ' — ' + esc(PROP_HELP[k].desc.split('. ')[0].slice(0, 70)) : ''}</option>`).join('')}<option value="*">Custom…</option></select></div></div>`; }).join('') +
    `<div class="note"><button class="btn sm" id="insGuide" style="float:right">📖 Guide</button>Tile properties are saved as TileData objects, as the game's own maps do. Common ones: <code>Action Warp 10 5 Town</code>, <code>TouchAction Warp Town 10 5</code>, <code>Passable T</code>, <code>Water T</code>, <code>NoSpawn All</code>.</div>`;
  { const gb = $('#insGuide', p); if (gb) gb.onclick = () => propGuide('Action'); }
  for (const L of m.layers){ const cvp = $(`[data-prev="${CSS.escape(L.name)}"]`, p); if (!cvp) continue; const g = L.data[y * m.W + x]; const ts = tsFor(m, g); if (ts){ const c = cvp.getContext('2d'); c.imageSmoothingEnabled = false; drawTileTo(c, ts, (g & GMASK) - ts.firstgid, g, 0, 0, 32); } }
  $$('[data-l]', p).forEach(card => { const ln = card.dataset.l;
    const setP = (fn, label) => { structural(label, () => { const o = tdataAt(m, ln, x, y, true); fn(o); if (!Object.keys(o).length) m.tdata[ln].delete(y * m.W + x); }); renderInspect(); };
    $$('[data-kk]', card).forEach(inp => inp.onchange = () => setP(o => { const v = o[inp.dataset.ok]; delete o[inp.dataset.ok]; if (inp.value.trim()) o[inp.value.trim()] = v; }, 'rename tile property'));
    $$('[data-vv]', card).forEach(inp => inp.onchange = () => setP(o => { o[inp.dataset.ok] = inp.value; }, 'edit tile property'));
    $$('[data-rm]', card).forEach(b => b.onclick = () => setP(o => { delete o[b.dataset.rm]; }, 'remove tile property'));
    const add = $('[data-add]', card); if (add) add.onchange = async () => { let k = add.value; if (k === '*') k = await ask('Tile property', {label: 'Name'}); if (!k) return renderInspect(); setP(o => { o[k] = o[k] ?? (k === 'Passable' || k === 'Water' ? 'T' : ''); }, 'add tile property'); };
    const pk = $('[data-pickt]', card); if (pk) pk.onclick = () => { const L = layerByName(ln); const c = cellFromMap(L, x, y); if (c){ selectLayer(ln); setBrush({w: 1, h: 1, layers: {'*': [c]}, label: `${stripExt(c.file.name)} #${c.local}`}); } };
  });
}
async function renderInspectSel(){
  if (!E.sel) return; showRight('inspect'); const s = E.sel; const p = $('#p-inspect');
  p.innerHTML = `<h3>Selection ${s.w}×${s.h} at ${s.x}, ${s.y}</h3><div class="form"><label>Layer</label><select id="isL">${E.map.layers.map(l => `<option ${l.name === E.layer ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
   <label>Property</label><input id="isK" list="isKL" placeholder="Passable"><datalist id="isKL">${TILE_PROP_PRESETS.map(k => `<option value="${k}">`).join('')}</datalist><label>Value</label><input id="isV" placeholder="T"></div>
   <div class="row" style="margin-top:8px"><button class="btn pri" id="isSet">Set on all ${s.w * s.h} tiles</button><button class="btn bad" id="isClr">Remove it from all</button></div>`;
  const go = remove => { const ln = $('#isL', p).value, k = $('#isK', p).value.trim(), v = $('#isV', p).value; if (!k) return;
    structural(remove ? 'remove property' : 'set property', () => { for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++){ const o = tdataAt(E.map, ln, x, y, true); if (remove) delete o[k]; else o[k] = v; if (!Object.keys(o).length) E.map.tdata[ln].delete(y * E.map.W + x); } });
    status(`${remove ? 'Removed' : 'Set'} ${esc(k)} on ${s.w * s.h} tiles`); };
  $('#isSet', p).onclick = () => go(false); $('#isClr', p).onclick = () => go(true);
}

/* ---------- Objects (stamps) ---------- */
function stampToJSON(b){ return {w: b.w, h: b.h, label: b.label, layers: Object.fromEntries(Object.entries(b.layers).map(([l, cells]) => [l, cells.map(c => c ? [c.file.key, c.local, c.flags >>> 0] : null)]))}; }
function stampFromJSON(o){ const layers = {}; let missing = 0; for (const [l, cells] of Object.entries(o.layers)) layers[l] = cells.map(c => { if (!c) return null; const f = AS.files.get(c[0]); if (!f){ missing++; return null; } return {file: f, local: c[1], flags: c[2]}; }); return {w: o.w, h: o.h, layers, label: o.name || o.label, missing}; }
async function saveBrushAsStamp(b = E.brush){
  if (!b) return status('Nothing in the brush');
  let layers = b.layers;
  if (layers['*'] && Object.keys(layers).length === 1 && b.h > 1){ // one-layer art from a sheet: split into solid base + overhang
    const r = await modal(`<h2>Save as object</h2><div class="form"><label>Name</label><input id="stN" value="${esc(b.label || '')}" autofocus><label>Category</label><input id="stC" value="Objects" list="stCats"><datalist id="stCats">${[...new Set(LIB.stamps.map(s => s.cat))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <label>Layers</label><select id="stMode"><option value="split">Bottom rows on Buildings (solid), the rest on Front</option><option value="one">Whatever layer is active when placing</option><option value="back">All on Back</option><option value="front">All on Front</option></select>
      <label>Solid rows</label><input type="number" id="stRows" value="1" min="0" max="${b.h}"></div><div class="foot"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Save</button></div>`,
      {onOpen: d => { $('[data-x]', d).onclick = () => closeModal(null); $('[data-ok]', d).onclick = () => closeModal({name: $('#stN', d).value.trim(), cat: $('#stC', d).value.trim() || 'Objects', mode: $('#stMode', d).value, rows: +$('#stRows', d).value}); }});
    if (!r || !r.name) return; const cells = layers['*'];
    if (r.mode === 'split'){ const bl = new Array(b.w * b.h).fill(null), fr = new Array(b.w * b.h).fill(null); cells.forEach((c, i) => { (Math.floor(i / b.w) >= b.h - r.rows ? bl : fr)[i] = c; }); layers = {}; if (bl.some(Boolean)) layers.Buildings = bl; if (fr.some(Boolean)) layers.Front = fr; }
    else if (r.mode === 'back') layers = {Back: cells}; else if (r.mode === 'front') layers = {Front: cells};
    return addStamp({...b, layers}, r.name, r.cat);
  }
  const name = await ask('Save as object', {value: b.label || '', note: 'It keeps each layer, so a house or tree goes down whole. R rotates it while placing.'}); if (!name) return;
  addStamp(b, name, 'Objects');
}
function addStamp(b, name, cat){ LIB.stamps.push({id: uid(), name, cat, ...stampToJSON(b), name}); saveLib(); renderStamps(); showRight('stamps'); toast(`Saved object <b>${esc(name)}</b>`, 'ok'); }
function saveSelAsStamp(){ if (!E.sel) return; const b = captureRect(E.sel, true); if (!b) return status('Nothing in the selection'); saveBrushAsStamp(b); }
function renderStamps(){
  const p = $('#p-stamps'); if (!p) return; const q = (p.querySelector('#stQ') || {}).value || '';
  const cats = {}; for (const s of LIB.stamps) if (!q || s.name.toLowerCase().includes(q.toLowerCase())) (cats[s.cat || 'Objects'] ||= []).push(s);
  p.innerHTML = `<div class="note">Objects are multi-tile, multi-layer pieces (a house, a tree, a fence run) that go down as one unit. Make one by selecting an area with ⬚ and pressing <b>★ Object</b>, by right-dragging on the map with Shift held, or from tiles in the palette (★ Save).</div>
    <input id="stQ" placeholder="Search objects…" value="${esc(q)}" style="width:100%;margin-bottom:6px">
    ${Object.keys(cats).length ? Object.entries(cats).map(([c, list]) => `<h3>${esc(c)} <span class="dim">${list.length}</span></h3><div class="chips">${list.map(s => `<div class="chip" data-s="${s.id}" title="${esc(s.name)} · ${s.w}×${s.h} · ${Object.keys(s.layers).join(', ')}"><span class="x" data-del="${s.id}">✕</span></div>`).join('')}</div>`).join('') : '<div class="dim">No objects saved yet.</div>'}`;
  const qi = $('#stQ', p); qi.oninput = () => { const pos = qi.selectionStart; renderStamps(); const n = $('#stQ'); n.focus(); n.setSelectionRange(pos, pos); };
  for (const el of $$('[data-s]', p)){ const s = LIB.stamps.find(x => x.id === el.dataset.s); const b = stampFromJSON(s);
    const files = new Set(); for (const cells of Object.values(b.layers)) for (const c of cells) if (c) files.add(c.file);
    Promise.all([...files].map(imgOf)).then(() => { el.insertBefore(brushCanvas(b, 56), el.firstChild); });
    el.onclick = e => { if (e.target.dataset.del){ e.stopPropagation(); return; } if (b.missing) toast(`${b.missing} tile(s) of this object come from a sheet that isn't connected`, 'bad'); setBrush(b); status(`Placing object <b>${esc(s.name)}</b> — R rotates, X / Y flip`); };
    el.oncontextmenu = e => { e.preventDefault(); popMenu(e.clientX, e.clientY, [{label: 'Rename…', fn: async () => { const n = await ask('Rename object', {value: s.name}); if (n){ s.name = n; saveLib(); renderStamps(); } }}, {label: 'Category…', fn: async () => { const n = await ask('Category', {value: s.cat}); if (n){ s.cat = n; saveLib(); renderStamps(); } }}, '-', {label: 'Delete', fn: () => { LIB.stamps = LIB.stamps.filter(x => x !== s); saveLib(); renderStamps(); }}]); }; }
  $$('[data-del]', p).forEach(x => x.onclick = async e => { e.stopPropagation(); const s = LIB.stamps.find(z => z.id === x.dataset.del); if (await confirmBox('Delete object', `Delete <b>${esc(s.name)}</b>?`, 'Delete', true)){ LIB.stamps = LIB.stamps.filter(z => z !== s); saveLib(); renderStamps(); } });
}

