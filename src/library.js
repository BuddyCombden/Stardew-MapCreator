/* ================================================================ library, opening, saving, exporting */
let LIB = {favorites: [], stamps: [], characters: [], recent: [], thumbs: {}};
try { Object.assign(LIB, JSON.parse(localStorage.getItem('mc.lib') || '{}')); } catch(e){}
let libTimer = null;
function saveLib(){ try { localStorage.setItem('mc.lib', JSON.stringify(LIB)); } catch(e){}
  clearTimeout(libTimer); libTimer = setTimeout(async () => { if (AS.state.work !== 'ok') return; try { await workWrite('_mapcreator/library.json', JSON.stringify(LIB, null, 1)); } catch(e){ console.warn(e); } }, 800); }
async function loadLibFromWork(){
  const t = await workRead('_mapcreator/library.json'); if (!t) { saveLib(); return; }
  try { const w = JSON.parse(t); const fav = new Set([...(w.favorites || []), ...LIB.favorites]);
    const merge = (a, b) => { const m = new Map((a || []).map(x => [x.id, x])); for (const x of b || []) if (!m.has(x.id)) m.set(x.id, x); return [...m.values()]; };
    LIB = {...LIB, ...w, favorites: [...fav], stamps: merge(w.stamps, LIB.stamps), characters: merge(w.characters, LIB.characters)}; saveLib(); } catch(e){ toast('library.json in the workspace could not be read', 'bad'); }
}
const isFav = k => LIB.favorites.includes(k);
function toggleFav(k){ LIB.favorites = isFav(k) ? LIB.favorites.filter(x => x !== k) : [...LIB.favorites, k]; saveLib(); renderLibrary(); }

/* ---------- the Maps list ---------- */
let LIBTAB = pref('libTab', 'mine'); const LIBOPEN = new Set(pref('libOpen', []));
function renderLibrary(){
  $$('#libSeg .btn').forEach(b => b.classList.toggle('on', b.dataset.lib === LIBTAB));
  const box = $('#libList'); const q = $('#libSearch').value.trim().toLowerCase(); const cur = E.map && (E.map.savedRel ? 'work:' + E.map.savedRel.toLowerCase() : E.map.src.key);
  let packQ = '', textQ = q; const pm = q.match(/^@(\S+)\s*(.*)$/); if (pm){ packQ = pm[1]; textQ = pm[2]; }
  const words = textQ.split(/\s+/).filter(Boolean); const hay = m => (m.name + ' ' + (m.asset || '') + ' ' + m.rel + ' ' + (m.pack || '')).toLowerCase();
  const match = m => words.every(w => hay(m).includes(w)) && (!packQ || String(m.pack || '').toLowerCase().includes(packQ));
  const row = m => `<div class="li ${m.key === cur ? 'on' : ''}" data-k="${esc(m.key)}" title="${esc(m.kind + ': ' + m.rel)}${m.asset ? '\n' + esc(m.asset) : ''}"><span class="star ${isFav(m.key) ? 'on' : ''}" data-fav="${esc(m.key)}">★</span><span class="nm">${esc(m.name)}</span><span class="sub">${m.kind === 'mods' ? esc(m.pack) + (m.loaded ? '' : ' · file') : m.kind === 'vanilla' ? (m.group ? esc(m.group) : '') : 'mine'}</span></div>`;
  if (q && LIBTAB !== 'fav'){ // searching looks everywhere, whatever tab is open
    const hits = AS.maps.filter(match); const rank = m => (m.name.toLowerCase() === textQ ? 0 : m.name.toLowerCase().startsWith(textQ) ? 1 : 2) * 10 + ({work: 0, vanilla: 1, mods: 2}[m.kind] || 3) + (m.kind === 'mods' && !m.loaded ? 1 : 0);
    hits.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    const lbl = {work: 'My maps', vanilla: 'Game', mods: 'Mods'};
    box.innerHTML = hits.length ? ['work', 'vanilla', 'mods'].map(k => { const l = hits.filter(m => m.kind === k); return l.length ? `<div class="grp">${lbl[k]} <span class="dim">${l.length}</span></div><div class="list">${l.slice(0, 300).map(row).join('')}</div>` : ''; }).join('')
      : `<div class="note">No map matches “${esc(q)}”.${AS.state.mods !== 'ok' || AS.state.vanilla !== 'ok' ? ' Some folders aren\'t connected (Sources tab).' : ' If it\'s in a mod, try ⟳ Rescan on the Mods folder (Sources tab).'}</div>`;
  } else if (LIBTAB === 'mine'){
    const mine = AS.maps.filter(m => m.kind === 'work' && match(m)).sort((a, b) => a.name.localeCompare(b.name));
    box.innerHTML = AS.state.work !== 'ok' ? `<div class="note warn">Connect a <b>Workspace</b> folder to save and list your own maps.</div><button class="btn pri" id="lbW">💾 Connect Workspace…</button>`
      : (mine.length ? `<div class="thumbs">${mine.map(m => `<div class="thumb ${m.key === cur ? 'on' : ''}" data-k="${esc(m.key)}"><div class="im" data-th="${esc(m.name)}"></div><span class="star ${isFav(m.key) ? 'on' : ''}" data-fav="${esc(m.key)}">★</span><div class="cap"><span class="nm">${esc(m.name)}</span></div></div>`).join('')}</div>`
        : `<div class="note">No maps here yet. <b>＋ New</b> makes one; opening a game or mod map and saving makes a copy here.</div>`);
    const w = $('#lbW', box); if (w) w.onclick = () => pickFolder('work');
    $$('[data-th]', box).forEach(async el => { const f = fileAt('work', '_mapcreator/thumbs/' + el.dataset.th + '.png'); if (!f) return; f.forget(); try { el.style.backgroundImage = `url(${URL.createObjectURL(await f.getFile())})`; } catch(e){} });
  } else if (LIBTAB === 'fav'){
    const favs = LIB.favorites.map(k => AS.maps.find(m => m.key === k) || {key: k, name: k.split('/').pop().replace(/\.\w+$/, ''), kind: k.split(':')[0], rel: k, missing: true}).filter(match);
    box.innerHTML = favs.length ? `<div class="list">${favs.map(m => m.missing ? `<div class="li" style="opacity:.5" title="Its folder isn't connected"><span class="star on" data-fav="${esc(m.key)}">★</span><span class="nm">${esc(m.name)}</span><span class="sub">not connected</span></div>` : row(m)).join('')}</div>` : '<div class="note">Star (★) any map to keep it here — your own, the game\'s or a mod\'s.</div>';
  } else {
    const kind = LIBTAB === 'game' ? 'vanilla' : 'mods';
    if (AS.state[kind] !== 'ok'){ box.innerHTML = `<div class="note warn">Connect the ${KINDS[kind].label} folder to list these maps.</div><button class="btn" data-pick="${kind}">${KINDS[kind].icon} Connect…</button>`; $('[data-pick]', box).onclick = () => pickFolder(kind); return; }
    const list = AS.maps.filter(m => m.kind === kind && match(m));
    const groups = new Map(); for (const m of list){ const g = kind === 'vanilla' ? (m.group || 'Maps') : m.pack + (m.code ? ' · C# mod map files' : m.loaded ? '' : ' · other map files'); (groups.get(g) || groups.set(g, []).get(g)).push(m); }
    const keys = [...groups.keys()].sort((a, b) => kind === 'vanilla' ? (a === 'Maps' ? -1 : b === 'Maps' ? 1 : a.localeCompare(b)) : a.localeCompare(b));
    const open = g => q || keys.length < 3 || LIBOPEN.has(kind + '|' + g);
    box.innerHTML = keys.length ? keys.map(g => { const items = groups.get(g).sort((a, b) => a.name.localeCompare(b.name));
      return `<div class="grp" data-g="${esc(g)}">${open(g) ? '▾' : '▸'} ${esc(g)} <span class="dim">${items.length}</span></div>${open(g) ? `<div class="list">${items.map(row).join('')}</div>` : ''}`; }).join('') : '<div class="dim">No maps match.</div>';
    $$('[data-g]', box).forEach(el => el.onclick = () => { const k = kind + '|' + el.dataset.g; LIBOPEN.has(k) ? LIBOPEN.delete(k) : LIBOPEN.add(k); setPref('libOpen', [...LIBOPEN]); renderLibrary(); });
  }
  $$('[data-fav]', box).forEach(s => s.onclick = e => { e.stopPropagation(); toggleFav(s.dataset.fav); });
  $$('[data-k]', box).forEach(el => { el.onclick = () => { const m = AS.maps.find(x => x.key === el.dataset.k); if (m) openEntry(m); };
    el.oncontextmenu = e => { e.preventDefault(); const m = AS.maps.find(x => x.key === el.dataset.k); if (!m) return;
      popMenu(e.clientX, e.clientY, [{label: 'Open', fn: () => openEntry(m)}, {label: isFav(m.key) ? 'Remove from favourites' : '★ Add to favourites', fn: () => toggleFav(m.key)}, {label: 'Open a copy (Save as…)', fn: async () => { await openEntry(m); if (E.map) saveMap(true); }}, {label: 'Copy file path', fn: () => copyText(m.rel, 'Path copied')}]); }; });
}

/* ---------- open / new ---------- */
async function guardDirty(){ if (!E.map || !E.dirty) return true; return await confirmBox('Unsaved changes', `<b>${esc(E.map.name)}</b> has changes that aren't saved. Leave it anyway?`, 'Leave without saving', true); }
async function openEntry(entry, {quiet = false, restoring = false} = {}){
  const open = findTab(entry.key); if (open >= 0){ await switchTab(open); return; }
  status(`Opening ${esc(entry.name)}…`);
  try {
    const src = {kind: entry.kind, rel: entry.rel, name: entry.name, key: entry.key, pack: entry.pack};
    entry.file.forget && entry.file.forget();
    const map = /\.tbin$/i.test(entry.rel) ? parseTBIN(await entry.file.arrayBuffer(), src) : await parseTMX(await entry.file.text(), src);
    if (entry.kind === 'work'){ map.savedRel = entry.rel; await readSidecar(map); const n = await syncSheetCopies(map); if (n) toast(`Updated ${n} tilesheet cop${n === 1 ? 'y' : 'ies'} next to <b>${esc(map.name)}</b> from the changed original${n === 1 ? '' : 's'}`, 'ok'); }
    await openMapInTab(map);
    LIB.recent = [entry.key, ...LIB.recent.filter(k => k !== entry.key)].slice(0, 20); saveLib();
    renderLibrary(); if (!quiet) status(`Opened <b>${esc(map.name)}</b> (${map.W}×${map.H}, ${map.layers.length} layers)${entry.kind !== 'work' ? ' — saving will ask for a new name, the original is never changed' : ''}`);
    if (entry.kind === 'work' && !restoring) checkAutosave(entry);
  } catch(e){ console.error(e); toast(`Couldn't open ${esc(entry.name)}: ${esc(e.message)}`, 'bad', 8000); status(''); }
}
async function readSidecar(map){
  const t = await workRead(map.savedRel.replace(/\.(tmx|tbin)$/i, '.mapcreator.json')); if (!t) return;
  let sc; try { sc = JSON.parse(t); } catch(e){ toast('The map\'s .mapcreator.json could not be read', 'bad'); return; }
  map.furniture = (sc.furniture || []).map(f => ({uid: uid(), mode: 'auto', rot: 0, ...f})); map.cutscenes = sc.cutscenes || []; map.notes = sc.notes || ''; map.origin = sc.origin || null; map.sheetOrigins = sc.sheetOrigins || {}; map.junimos = sc.junimos || [];
  for (const [ln, i, gid, prev] of sc.baked || []){ const L = map.layers.find(l => l.name === ln); if (L && L.data[i] === gid >>> 0) L.data[i] = prev >>> 0; } // furniture goes back to being whole pieces
  for (const ln of sc.addedLayers || []){ const L = map.layers.find(l => l.name === ln); if (L && !L.data.some(Boolean)) map.layers = map.layers.filter(l => l !== L); }
}
async function newMapDialog(){
  const r = await modal(`<h2>New map</h2><div class="form">
    <label>Name</label><input id="nmN" value="Custom_${'NewMap'}" autofocus>
    <label>Size</label><span class="row"><input type="number" id="nmW" value="40" min="1" max="500"> × <input type="number" id="nmH" value="30" min="1" max="500"> tiles</span>
    <label>Kind</label><select id="nmK"><option value="out">Outdoors (Outdoors T)</option><option value="in">Indoors</option></select>
    <label>Fill Back with</label><select id="nmF"><option value="none">Nothing</option>${E.brush ? '<option value="brush" selected>The current brush</option>' : ''}</select>
    <label>Layers</label><span class="small mut">Back, Buildings, Paths, Front, AlwaysFront (add more on the Layers tab)</span></div>
    <div class="note">Game location names usually start with <code>Custom_</code> plus your mod's name, so they don't clash with other mods.</div>
    <div class="foot"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Create</button></div>`,
    {onOpen: d => { $('[data-x]', d).onclick = () => closeModal(null); $('[data-ok]', d).onclick = () => closeModal({n: $('#nmN', d).value.trim().replace(/[^\w\-]/g, '_'), w: +$('#nmW', d).value, h: +$('#nmH', d).value, k: $('#nmK', d).value, f: $('#nmF', d).value}); }});
  if (!r || !r.n || r.w < 1 || r.h < 1) return;
  const m = newMapModel(r.n, clamp(r.w, 1, 500), clamp(r.h, 1, 500));
  for (const n of ['Back', 'Buildings', 'Paths', 'Front', 'AlwaysFront']) m.layers.push({name: n, data: new Uint32Array(m.W * m.H), visible: true, opacity: 1, props: {}, locked: false});
  if (r.k === 'out') m.props.push(['Outdoors', 'T']); else m.props.push(['Outdoors', 'F']);
  await openMapInTab(m); E.layer = 'Back';
  if (r.f === 'brush' && E.brush){ beginOp('fill'); paintBrushAt(0, 0, E.brush, m.W, m.H); E.op && (E.op.label = 'fill'); endOp(); E.undo = []; updUndo(); }
  E.dirty = true; updTitle(); renderAllPanels(); toast(`New map <b>${esc(m.name)}</b>. Pick tiles on the right and paint; Ctrl+S saves it to your workspace.`, 'ok');
}

/* ---------- saving ---------- */
async function saveMap(forceAs){
  const m = E.map; if (!m) return;
  if (AS.state.work !== 'ok'){ if (AS.h.work && AS.state.work === 'needperm') await reconnectAll(); if (AS.state.work !== 'ok'){ toast('Connect a <b>Workspace</b> folder first — that\'s where your maps are saved.', 'bad'); showLeft('src'); return; } }
  let name = m.name, rel = m.savedRel;
  if (forceAs || !rel){
    const sug = m.savedRel ? m.name + '_copy' : m.src.kind === 'new' ? m.name : (/^Custom_/.test(m.name) ? m.name : 'Custom_' + m.name);
    name = await ask(forceAs || m.src.kind === 'new' ? 'Save as' : 'Save a copy', {value: sug, ok: 'Save', note: m.src.kind === 'vanilla' || m.src.kind === 'mods' ? `This is a ${m.src.kind === 'vanilla' ? 'game' : 'mod'} map, so it's saved as a new map in your workspace — the original file is never changed.` : 'Saved to <code>maps\\</code> in your workspace.'});
    if (!name) return; name = name.replace(/[^\w\-. ]/g, '_');
    rel = 'maps/' + name + '.tmx';
    if (rel !== m.savedRel && await workExists(rel) && !(await confirmBox('Replace?', `<b>${esc(name)}.tmx</b> already exists in your workspace. Replace it?`, 'Replace', true))) return;
  }
  try {
    status('Saving…');
    const res = await buildSave(m, rel);
    await workWrite(rel, res.tmx);
    await workWrite(rel.replace(/\.(tmx|tbin)$/i, '.mapcreator.json'), JSON.stringify(res.sidecar, null, 1));
    try { const th = await renderMapImage(m, 320 / Math.max(m.W * 16, m.H * 16 * 4 / 3)); await workWrite('_mapcreator/thumbs/' + name + '.png', th); } catch(e){ console.warn(e); }
    if (!m.savedRel || m.savedRel !== rel){ if (!m.origin && m.src.kind !== 'new' && m.src.kind !== 'work') m.origin = {kind: m.src.kind, rel: m.src.rel, name: m.src.name}; }
    m.savedRel = rel; m.name = name; m.src = {kind: 'work', rel, name, key: 'work:' + rel.toLowerCase()};
    if (!AS.maps.some(x => x.key === m.src.key)) AS.maps.push({key: m.src.key, kind: 'work', name, rel, file: fileAt('work', rel), group: ''});
    E.dirty = false; LIB.lastMap = m.src.key; LIB.recent = [m.src.key, ...LIB.recent.filter(k => k !== m.src.key)].slice(0, 20); saveLib();
    updTitle(); renderLibrary(); rememberTabs(); renderTabs(); status(`Saved <b>${esc(rel)}</b>${res.copied.length ? ` · copied ${res.copied.length} mod tilesheet(s) next to it` : ''}${res.baked ? ` · ${res.baked} furniture tiles written into the layers` : ''}`);
    toast(`💾 Saved <b>${esc(name)}</b>${res.climb ? '<br><span class="mut small">Uses ../ tilesheet paths (needs SMAPI 4.4 or later).</span>' : ''}`, 'ok');
    clearAutosave(name);
  } catch(e){ console.error(e); toast('Save failed: ' + esc(e.message), 'bad', 8000); status(''); }
}
async function buildSave(m, rel){
  // furniture becomes real map tiles in the saved file only; the editor keeps it as whole pieces
  for (const f of m.furniture){ const fl = furnTexFile(furnDef(f.id)); if (fl) await imgOf(fl); }
  const baked = [], addedLayers = []; const layers = m.layers.map(l => ({...l, data: l.data.slice()}));
  for (const f of m.furniture) for (const c of bakeCells(f)){
    let L = layers.find(l => l.name === c.layer); if (!L){ L = {name: c.layer, data: new Uint32Array(m.W * m.H), visible: true, opacity: 1, props: {}}; layers.push(L); addedLayers.push(c.layer); }
    if (!inMapM(m, c.x, c.y)) continue; const ts = ensureTs(c.file); if (!ts) continue; const i = c.y * m.W + c.x; const gid = ((ts.firstgid + c.local) | c.flags) >>> 0;
    baked.push([L.name, i, gid, L.data[i]]); L.data[i] = gid; }
  const copied = []; let climb = false; const dir = rel.split('/').slice(0, -1).join('/');
  const srcFor = new Map();
  for (const ts of m.tilesets){ let s = ts.image;
    if (ts.file){
      if (ts.file.kind === 'work'){ s = relPath(dir, ts.file.rel); }
      else { const d = defaultSheetSource(ts.file); const known = ts.file.kind === 'vanilla' || CP.names.has(ts.file.key);
        if (known) s = d; else { // a png a Content Patcher pack doesn't Load: copy it next to the map
          const target = dir + '/' + ts.file.name; const src = await ts.file.getFile(); let write = !(await workExists(target));
          if (!write){ try { const ex = await (await dirAt('work', target.split('/').slice(0, -1))).getFileHandle(ts.file.name).then(h => h.getFile()); write = await blobsDiffer(src, ex); } catch(e){ write = true; } }
          if (write){ await workWrite(target, src); copied.push(ts.file.name); } (m.sheetOrigins ||= {})[target.toLowerCase()] = ts.file.key; s = ts.file.name; } }
      if (/^\.\.\//.test(s)) climb = true; }
    srcFor.set(ts, s); }
  sortLayers({layers});
  const tmx = writeTMX({...m, layers}, ts => srcFor.get(ts));
  const sidecar = {format: 1, app: 'Binning Map Creator', saved: new Date().toISOString(), size: [m.W, m.H], origin: m.origin || null,
    furniture: m.furniture.map(f => ({id: f.id, x: f.x, y: f.y, rot: f.rot || 0, mode: f.mode || 'auto'})), baked, addedLayers, cutscenes: m.cutscenes, notes: m.notes || '', sheetOrigins: m.sheetOrigins || {}, junimos: m.junimos || []};
  return {tmx, sidecar, copied, climb, baked: baked.length};
}
const inMapM = (m, x, y) => x >= 0 && y >= 0 && x < m.W && y < m.H;
function relPath(fromDir, to){ const a = fromDir.split('/').filter(Boolean), b = to.split('/').filter(Boolean); let i = 0; while (i < a.length && i < b.length - 1 && a[i].toLowerCase() === b[i].toLowerCase()) i++; return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/'); }

/* ---------- autosave (into the workspace, never the browser) ---------- */
let autoTimer = null;
function scheduleAutosave(){ clearTimeout(autoTimer); autoTimer = setTimeout(autosave, 45000); }
async function autosave(){ const m = E.map; if (!m || !E.dirty || AS.state.work !== 'ok') return;
  try { const name = m.savedRel ? m.name : '_unsaved_' + m.name; const res = await buildSave(m, 'maps/' + name + '.tmx');
    await workWrite('_mapcreator/autosave/' + name + '.tmx', res.tmx); await workWrite('_mapcreator/autosave/' + name + '.mapcreator.json', JSON.stringify({...res.sidecar, autosave: true, forRel: m.savedRel || null}));
    status(`Autosaved a backup of <b>${esc(m.name)}</b> (${new Date().toLocaleTimeString()})`); } catch(e){ console.warn('autosave', e); } }
async function clearAutosave(name){ for (const n of [name + '.tmx', name + '.mapcreator.json']){ try { const d = await dirAt('work', ['_mapcreator', 'autosave']); await d.removeEntry(n); } catch(e){} } }
async function checkAutosave(entry){
  try { const d = await dirAt('work', ['_mapcreator', 'autosave']); const fh = await d.getFileHandle(entry.name + '.tmx'); const af = await fh.getFile(); const mf = await entry.file.getFile();
    if (af.lastModified > mf.lastModified + 2000 && await confirmBox('Unsaved work found', `There's an autosaved backup of <b>${esc(entry.name)}</b> from ${new Date(af.lastModified).toLocaleString()}, newer than the saved map. Load the backup?`, 'Load backup')){
      const map = await parseTMX(await af.text(), {kind: 'work', rel: entry.rel, name: entry.name, key: entry.key}); map.savedRel = entry.rel;
      try { const sc = JSON.parse(await (await (await d.getFileHandle(entry.name + '.mapcreator.json')).getFile()).text()); map.furniture = sc.furniture || []; map.cutscenes = sc.cutscenes || []; map.notes = sc.notes || '';
        for (const [ln, i, gid, prev] of sc.baked || []){ const L = map.layers.find(l => l.name === ln); if (L && L.data[i] === gid >>> 0) L.data[i] = prev >>> 0; } } catch(e){}
      await attachMap(map); E.dirty = true; updTitle(); } } catch(e){}
}

/* ---------- images / exports ---------- */
async function renderMapImage(m, scale = 1, {furniture = true} = {}){
  const W = Math.max(1, Math.round(m.W * 16 * scale)), H = Math.max(1, Math.round(m.H * 16 * scale)); const o = new OffscreenCanvas(W, H); const g = o.getContext('2d'); g.imageSmoothingEnabled = scale < 1; g.scale(scale, scale);
  g.fillStyle = '#000'; g.fillRect(0, 0, m.W * 16, m.H * 16);
  const draw1 = L => { if (!L.visible) return; for (let cy = 0; cy < Math.ceil(m.H / CH); cy++) for (let cx = 0; cx < Math.ceil(m.W / CH); cx++){ const ch = buildChunk(L, cx, cy); if (!ch.empty) g.drawImage(ch.cv, cx * CH * TILE, cy * CH * TILE); for (const [x, y, gid, ts, local] of ch.anims) drawTileTo(g, ts, local, gid, x * 16, y * 16, 16); } };
  for (const L of m.layers.filter(l => !isAboveActors(l.name))) draw1(L);
  if (furniture) for (const f of [...m.furniture].sort((a, b) => a.y - b.y)) drawFurniture(g, f, 0);
  for (const L of m.layers.filter(l => isAboveActors(l.name))) draw1(L);
  return await o.convertToBlob({type: 'image/png'});
}
function exportMenu(e){
  const r = e.target.getBoundingClientRect(); const m = E.map;
  popMenu(r.left, r.bottom + 4, [
    {label: '🖼 Map image (PNG, 1×)', disabled: !m, fn: async () => download(await renderMapImage(m, 1), m.name + '.png')},
    {label: '🖼 Map image (PNG, 2×)', disabled: !m, fn: async () => download(await renderMapImage(m, 2), m.name + '@2x.png')},
    '-',
    {label: '🧩 Content Patcher snippet…', disabled: !m, fn: cpSnippetDialog},
    {label: '🪑 Furniture placement list (JSON)', disabled: !m || !m.furniture.length, fn: exportFurnitureList},
    {label: '🎬 Cutscenes as Data/Events (JSON)', disabled: !m || !m.cutscenes.length, fn: exportEventsJson},
    '-',
    {label: '⤓ Download the .tmx (with furniture baked in)', disabled: !m, fn: async () => { const res = await buildSave(m, 'maps/' + m.name + '.tmx'); download(new Blob([res.tmx], {type: 'text/xml'}), m.name + '.tmx'); }},
  ]);
}
function exportFurnitureList(){ const m = E.map; const out = {Location: m.name, Furniture: m.furniture.map(f => ({Id: f.id, X: f.x, Y: f.y, Rotation: f.rot || 0}))};
  const txt = JSON.stringify(out, null, 2); saveExport(m.name + '.furniture.json', txt); }
async function saveExport(name, txt){
  if (AS.state.work === 'ok'){ try { await workWrite('exports/' + name, txt); toast(`Saved <b>exports\\${esc(name)}</b> in your workspace`, 'ok'); return; } catch(e){} }
  download(new Blob([txt], {type: 'application/json'}), name);
}
function cpSnippetDialog(){
  const m = E.map; const loc = m.name; const json = {
    Changes: [
      {LogName: `Load ${loc}`, Action: 'Load', Target: `Maps/${loc}`, FromFile: `assets/${loc}.tmx`},
      {LogName: `Add location ${loc}`, Action: 'EditData', Target: 'Data/Locations', Entries: {[loc]: {DisplayName: loc.replace(/^Custom_/, '').replace(/_/g, ' '), DefaultArrivalTile: {X: Math.floor(m.W / 2), Y: Math.floor(m.H / 2)}, CreateOnLoad: {MapPath: `Maps/${loc}`}}}},
      ...(m.cutscenes.length ? [{LogName: `Events for ${loc}`, Action: 'EditData', Target: `Data/Events/${loc}`, Entries: Object.fromEntries(m.cutscenes.map(c => [eventKey(c), sceneToScript(c)]))}] : []),
    ]};
  const txt = JSON.stringify(json, null, 2);
  modal(`<h2>Content Patcher snippet</h2><div class="note">Copy the map's <code>.tmx</code> (and any tilesheets saved beside it) into your mod's <code>assets</code> folder, then add these to <code>content.json</code>. Edit the arrival tile to suit.</div>
    <textarea rows="18" id="cpTxt" readonly>${esc(txt)}</textarea><div class="foot"><button class="btn" data-sv>Save to exports\\</button><button class="btn" data-cp>Copy</button><button class="btn pri" data-x>Close</button></div>`,
    {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(); $('[data-cp]', d).onclick = () => copyText(txt); $('[data-sv]', d).onclick = () => saveExport(loc + '.content.json', txt); }});
}
