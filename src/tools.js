/* ================================================================ editing: history, brushes, tools, furniture */
const IMGS = new Map(); // file key -> bitmap (sync access once loaded)
async function imgOf(file){ if (!file) return null; const b = await loadImage(file); if (b) IMGS.set(file.key, b); return b; }
const imgSync = file => file ? IMGS.get(file.key) || null : null;

/* ---------- history ---------- */
function markDirty(){ if (!E.map) return; E.dirty = true; E.map.ver++; updTitle(); miniSoon(); scheduleAutosave(); }
function beginOp(label){ E.op = {label, tiles: new Map()}; }
function setTile(L, x, y, gid){ const m = E.map; if (!L || L.locked || x < 0 || y < 0 || x >= m.W || y >= m.H) return; const i = y * m.W + x; const old = L.data[i]; if (old === gid) return;
  const k = L.name + '|' + i; if (E.op && !E.op.tiles.has(k)) E.op.tiles.set(k, [L.name, i, old]); L.data[i] = gid >>> 0; invalidateTile(L.name, x, y); }
function endOp(){ const op = E.op; E.op = null; if (!op || !op.tiles.size) return;
  const list = [...op.tiles.values()].map(([n, i, old]) => [n, i, old, layerByName(n).data[i]]);
  E.undo.push({type: 'tiles', label: op.label, list}); if (E.undo.length > 200) E.undo.shift(); E.redo = []; markDirty(); updUndo(); draw(); }
function snapshot(){ const m = E.map; return {W: m.W, H: m.H, props: m.props.map(p => [...p]), layers: m.layers.map(l => ({...l, data: l.data.slice(), props: {...l.props}})),
  tilesets: m.tilesets.map(t => ({...t, tileProps: JSON.parse(JSON.stringify(t.tileProps)), anims: t.anims})), tdata: Object.fromEntries(Object.entries(m.tdata).map(([k, v]) => [k, new Map([...v].map(([i, p]) => [i, {...p}]))])),
  furniture: m.furniture.map(f => ({...f})), cutscenes: JSON.stringify(m.cutscenes), junimos: JSON.stringify(m.junimos || [])}; }
function restoreSnap(s){ const m = E.map; Object.assign(m, {W: s.W, H: s.H, props: s.props.map(p => [...p]), layers: s.layers.map(l => ({...l, data: l.data.slice(), props: {...l.props}})),
  tilesets: s.tilesets.map(t => ({...t})), tdata: Object.fromEntries(Object.entries(s.tdata).map(([k, v]) => [k, new Map([...v].map(([i, p]) => [i, {...p}]))])), furniture: s.furniture.map(f => ({...f})), cutscenes: JSON.parse(s.cutscenes)});
  { const ids = (m.junimos || []).map(j => j.id); m.junimos = JSON.parse(s.junimos || '[]'); if (JSEL) JSEL = m.junimos.find(j => j.id === JSEL.id) || null; }
  if (!m.layers.some(l => l.name === E.layer)) E.layer = (m.layers[0] || {}).name; }
function structural(label, fn){ if (!E.map) return; const before = snapshot(); const r = fn(); const after = snapshot();
  E.undo.push({type: 'snap', label, before, after}); if (E.undo.length > 200) E.undo.shift(); E.redo = []; invalidateAll(); markDirty(); updUndo(); draw(); return r; }
function undo(){ const h = E.undo.pop(); if (!h) return; applyHist(h, true); E.redo.push(h); status('Undid: ' + esc(h.label)); }
function redo(){ const h = E.redo.pop(); if (!h) return; applyHist(h, false); E.undo.push(h); status('Redid: ' + esc(h.label)); }
function applyHist(h, back){
  if (h.type === 'tiles'){ for (const [n, i, o, nw] of h.list){ const L = layerByName(n); if (!L) continue; L.data[i] = back ? o : nw; invalidateTile(n, i % E.map.W, Math.floor(i / E.map.W)); } }
  else { restoreSnap(back ? h.before : h.after); invalidateAll(); renderAllPanels(); }
  markDirty(); updUndo(); draw();
}
function updUndo(){ $('#bUndo').disabled = !E.undo.length; $('#bRedo').disabled = !E.redo.length; $('#bUndo').title = E.undo.length ? 'Undo ' + E.undo[E.undo.length - 1].label + ' (Ctrl+Z)' : 'Undo (Ctrl+Z)'; }

/* ---------- tilesets on the current map ---------- */
function tsForFile(file){ return E.map.tilesets.find(t => t.file && t.file.key === file.key) || E.map.tilesets.find(t => t.file && t.file.kind === 'work' && file.kind !== 'work' && (originOf(E.map, t.file) || {}).key === file.key) || null; }
function ensureTs(file){
  let ts = tsForFile(file); if (ts) return ts; const img = imgSync(file); if (!img) return null; const m = E.map;
  const fg = m.tilesets.reduce((a, t) => Math.max(a, t.firstgid + (t.tilecount || 1)), 1);
  const cols = Math.floor(img.width / 16), rows = Math.floor(img.height / 16);
  const isVanillaMaps = file.kind === 'vanilla' && /^maps\/[^/]+\.png$/i.test(file.rel);
  let name = stripExt(file.name); if (!isVanillaMaps) name = 'z_' + name; let n = name, k = 2; while (m.tilesets.some(t => t.name === n)) n = name + '_' + k++;
  ts = {firstgid: fg, name: n, image: defaultSheetSource(file), tw: 16, th: 16, iw: img.width, ih: img.height, columns: cols, tilecount: cols * rows, tileProps: {}, anims: {}, file, img, season: E.season};
  m.tilesets.push(ts); m.tilesets.sort((a, b) => a.firstgid - b.firstgid);
  inheritTileProps(ts); renderLayers(); return ts;
}
function defaultSheetSource(file){ // how a TMX should name this sheet so SMAPI finds it
  const r = file.rel.replace(/\\/g, '/');
  if (file.kind === 'vanilla'){ const m = r.match(/^Maps\/(.+)\.png$/i); if (m) return m[1]; return '../' + stripExt(r); }
  const an = CP.names.get(file.key); if (an) return /^maps\//i.test(an) ? an.slice(5) : '../' + an;
  return stripExt(file.name);
}
const PROPCACHE = new Map(); // sheet image name -> {tileProps, anims} borrowed from a game map that uses it
async function inheritTileProps(ts){
  const nm = stripExt(baseName(ts.image)).toLowerCase().replace(/^(spring|summer|fall|winter)_/, ''); if (!nm) return;
  let got = PROPCACHE.get(nm);
  if (got === undefined){ PROPCACHE.set(nm, null); got = null;
    const maps = AS.maps.filter(m => m.kind === 'vanilla' && /\.tmx$/i.test(m.rel)); const pri = ['Town', 'Farm', 'Forest', 'Mountain', 'Beach', 'SeedShop', 'FarmHouse', 'Saloon', 'Mine'];
    maps.sort((a, b) => (pri.indexOf(b.name) + 1 ? 1 : 0) - (pri.indexOf(a.name) + 1 ? 1 : 0));
    const re = new RegExp('<image source="(?:spring_|summer_|fall_|winter_)?' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\.png)?"', 'i');
    for (const mi of maps.slice(0, 80)){ let txt; try { txt = await mi.file.text(); } catch(e){ continue; } if (!re.test(txt)) continue;
      try { const pm = await parseTMX(txt, {kind: 'vanilla', rel: mi.rel, name: mi.name}); const t = pm.tilesets.find(t => re.test(`<image source="${t.image}"`)); if (t && (Object.keys(t.tileProps).length || Object.keys(t.anims).length)){ got = {tileProps: t.tileProps, anims: t.anims, from: mi.name}; break; } } catch(e){} }
    PROPCACHE.set(nm, got); }
  if (got && !Object.keys(ts.tileProps).length){ ts.tileProps = JSON.parse(JSON.stringify(got.tileProps)); ts.anims = got.anims; invalidateAll(); draw(); status(`Tile properties (water, passable…) for ${esc(ts.name)} copied from the game's ${esc(got.from)} map`); }
}

/* ---------- brushes ---------- */
function brushFromSheet(file, x0, y0, w, h, cols){ const cells = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push({file, local: (y0 + y) * cols + x0 + x, flags: 0});
  return {w, h, layers: {'*': cells}, label: `${stripExt(file.name)} #${y0 * cols + x0}${w * h > 1 ? ` (${w}×${h})` : ''}`}; }
async function setBrush(b, keepTool){ E.brush = b; if (b){ const files = new Set(); for (const cells of Object.values(b.layers)) for (const c of cells) if (c) files.add(c.file); await Promise.all([...files].map(imgOf)); }
  if (!keepTool) setTool('brush'); renderBrushBox(); renderInfo(); draw(); }
function cellFromMap(L, x, y){ const g = L.data[y * E.map.W + x]; if (!(g & GMASK)) return null; const ts = tsFor(E.map, g); if (!ts || !ts.file) return null; return {file: ts.file, local: (g & GMASK) - ts.firstgid, flags: g & (FH | FV | FD)}; }
function captureRect(r, allLayers){
  const m = E.map; const layers = {}; let any = false;
  const src = allLayers ? m.layers.filter(l => l.visible) : [activeLayer()];
  for (const L of src){ const cells = []; let has = false; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++){ const c = inMap(x, y) ? cellFromMap(L, x, y) : null; cells.push(c); if (c) has = true; }
    if (has){ layers[allLayers ? L.name : '*'] = cells; any = true; } }
  const furniture = allLayers ? m.furniture.filter(f => f.x >= r.x && f.y >= r.y && f.x < r.x + r.w && f.y < r.y + r.h).map(f => ({id: f.id, dx: f.x - r.x, dy: f.y - r.y, rot: f.rot || 0, mode: f.mode || 'auto'})) : [];
  if (!any && !furniture.length) return null; if (!any) layers['*'] = new Array(r.w * r.h).fill(null);
  return {w: r.w, h: r.h, layers, furniture: furniture.length ? furniture : null, label: `${allLayers ? 'All layers' : E.layer} ${r.w}×${r.h} from ${m.name}${furniture.length ? ` + ${furniture.length} furniture` : ''}`};
}
// orientation maths: a tile's flags as a 2×2 matrix, composed with rotate / flip, back to flags
function flagsToM(f){ const h = f & FH ? -1 : 1, v = f & FV ? -1 : 1; return f & FD ? [0, h, v, 0] : [h, 0, 0, v]; }
function mToFlags(M){ if (M[1] === 0){ return (M[0] < 0 ? FH : 0) | (M[3] < 0 ? FV : 0); } return FD | (M[1] < 0 ? FH : 0) | (M[2] < 0 ? FV : 0); }
const mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]];
function transformBrush(b, kind){ // 'cw' | 'flipH' | 'flipV'
  const R = kind === 'cw' ? [0, -1, 1, 0] : kind === 'flipH' ? [-1, 0, 0, 1] : [1, 0, 0, -1];
  const nw = kind === 'cw' ? b.h : b.w, nh = kind === 'cw' ? b.w : b.h; const layers = {};
  for (const [ln, cells] of Object.entries(b.layers)){ const out = new Array(nw * nh).fill(null);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++){ const c = cells[y * b.w + x]; let nx, ny;
      if (kind === 'cw'){ nx = b.h - 1 - y; ny = x; } else if (kind === 'flipH'){ nx = b.w - 1 - x; ny = y; } else { nx = x; ny = b.h - 1 - y; }
      out[ny * nw + nx] = c ? {...c, flags: mToFlags(mul(R, flagsToM(c.flags)))} : null; }
    layers[ln] = out; }
  if (b.furniture) status('Furniture in the brush keeps its own facing; rotate placed pieces with the furniture tool');
  return {...b, w: nw, h: nh, layers, furniture: b.furniture && kind !== 'cw' ? b.furniture.map(f => ({...f, dx: kind === 'flipH' ? b.w - 1 - f.dx : f.dx, dy: kind === 'flipV' ? b.h - 1 - f.dy : f.dy})) : b.furniture && b.furniture.map(f => ({...f, dx: b.h - 1 - f.dy, dy: f.dx}))};
}
function brushLayerNames(b){ return Object.keys(b.layers).map(n => n === '*' ? E.layer : n); }
function paintBrushAt(x0, y0, b = E.brush, tileW, tileH){ // tileW/H: tile the pattern over an area
  if (!b) return; const w = tileW || b.w, h = tileH || b.h;
  for (const [ln, cells] of Object.entries(b.layers)){ const L = layerByName(ln === '*' ? E.layer : ln); if (!L) continue;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const c = cells[(y % b.h) * b.w + (x % b.w)]; if (!c){ if (ln !== '*' || b.w * b.h > 1) continue; }
      if (!c) continue; const ts = ensureTs(c.file); if (!ts) continue; setTile(L, x0 + x, y0 + y, (ts.firstgid + c.local) | c.flags); } }
}
function paintBrushGhost(c, x0, y0){
  const b = E.brush; for (const [ln, cells] of Object.entries(b.layers)) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++){ const cell = cells[y * b.w + x]; if (!cell) continue;
    const img = imgSync(cell.file); if (!img) continue; const cols = Math.floor(img.width / 16);
    drawTileTo(c, {img, columns: cols, tw: 16, th: 16, ih: img.height}, cell.local, cell.flags, (x0 + x) * TILE, (y0 + y) * TILE, TILE); }
}function paintFurnGhost(c, x0, y0){ const b = E.brush; if (!b || !b.furniture) return; for (const f of b.furniture) drawFurniture(c, {id: f.id, x: x0 + f.dx, y: y0 + f.dy, rot: f.rot}, 0); }

async function ensureBrushLayers(){ const miss = brushLayerNames(E.brush).filter(n => !layerByName(n)); if (!miss.length) return;
  structural('add layers ' + miss.join(', '), () => { for (const n of miss) E.map.layers.push({name: n, data: new Uint32Array(E.map.W * E.map.H), visible: true, opacity: 1, props: {}, locked: false}); sortLayers(E.map); }); renderLayers(); }

/* ---------- tools ---------- */
const TOOLS = {select: ['⬚ Select'], brush: ['🖌 Brush'], erase: ['⌫ Erase'], fill: ['🪣 Fill'], rect: ['▭ Rectangle'], pick: ['💧 Eyedropper'], furn: ['🪑 Furniture'], light: ['💡 Lights'], junimo: ['🗑 Junimo'], inspect: ['🔍 Inspect']};
function setTool(t){ if (t !== 'furn' && E.furnHeld) putBackHeld(); if (t !== 'scene' && E.scene && (E.scene.playing || E.scene.paused)) sceneStop(true); E.tool = t; E.rectStart = null; if (t !== 'furn') E.furnArmed = null; renderHud(); renderInfo(); renderPlayer(); draw(); const s = TOOLS[t]; $('#stTool').innerHTML = s ? `<b>${s[0]}</b>` : '';
  if (t === 'junimo') showRight('chars');
  if (t === 'light') showRight('marks'); else if (t !== 'light' && LT.sel >= 0){ LT.sel = -1; }
  if (t === 'furn') showRight('furn'); if (t === 'inspect') showRight('inspect'); }
function floodFill(x, y){
  const L = activeLayer(); if (!L || !E.brush || !inMap(x, y)) return; const m = E.map, target = L.data[y * m.W + x]; const seen = new Uint8Array(m.W * m.H); const stack = [[x, y]]; let n = 0;
  beginOp('fill'); const b = E.brush, cells = b.layers['*'] || Object.values(b.layers)[0];
  while (stack.length){ const [cx, cy] = stack.pop(); if (!inMap(cx, cy)) continue; const i = cy * m.W + cx; if (seen[i] || L.data[i] !== target) continue; seen[i] = 1; n++;
    if (n > 200000) break;
    const c = cells[(((cy - y) % b.h) + b.h) % b.h * b.w + (((cx - x) % b.w) + b.w) % b.w]; if (c){ const ts = ensureTs(c.file); if (ts) setTile(L, cx, cy, (ts.firstgid + c.local) | c.flags); }
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]); }
  endOp(); status(`Filled ${n} tiles`);
}
function eraseAt(x, y){ const L = activeLayer(); for (let dy = 0; dy < E.eraser; dy++) for (let dx = 0; dx < E.eraser; dx++) setTile(L, x + dx, y + dy, 0); }
function eyedrop(x, y){
  if (!inMap(x, y)) return; const L = activeLayer(); const c = L && cellFromMap(L, x, y);
  if (!c){ const top = [...E.map.layers].reverse().find(l => l.visible && cellFromMap(l, x, y)); status(`Nothing on <b>${esc(E.layer)}</b> here${top ? ` — the top tile is on <b>${esc(top.name)}</b> (switch layers with ${keyOf('layer.up')} / ${keyOf('layer.down')})` : ''}`); return; }
  setBrush({w: 1, h: 1, layers: {'*': [c]}, label: `${stripExt(c.file.name)} #${c.local}`}); palShowFile(c.file, c.local);
}
function lineCells(a, b){ const out = []; let x0 = a.x, y0 = a.y; const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0), sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1; let err = dx + dy;
  for (;;){ out.push({x: x0, y: y0}); if (x0 === b.x && y0 === b.y) break; const e2 = 2 * err; if (e2 >= dy){ err += dy; x0 += sx; } if (e2 <= dx){ err += dx; y0 += sy; } } return out; }

/* selection / clipboard */
function copySel(cut){ if (!E.sel) return status('Select an area first (M)'); const b = captureRect(E.sel, E.selAll); if (!b){ status('Nothing in the selection'); return; } E.clip = b;
  if (cut && b.furniture) structural('cut furniture', () => { E.map.furniture = E.map.furniture.filter(f => !(f.x >= E.sel.x && f.y >= E.sel.y && f.x < E.sel.x + E.sel.w && f.y < E.sel.y + E.sel.h)); });
  if (cut){ beginOp('cut'); for (const ln of Object.keys(b.layers)){ const L = layerByName(ln === '*' ? E.layer : ln); for (let y = E.sel.y; y < E.sel.y + E.sel.h; y++) for (let x = E.sel.x; x < E.sel.x + E.sel.w; x++) setTile(L, x, y, 0); } endOp(); }
  status(`${cut ? 'Cut' : 'Copied'} ${E.sel.w}×${E.sel.h}${E.selAll ? ' (all layers)' : ''} — Ctrl+V to paste`); }
async function paste(){ if (!E.clip) return; await setBrush(E.clip); status('Click to place the pasted tiles (R rotates, X / Y flip)'); }
function deleteSel(){ if (!E.sel) return; beginOp('delete'); const layers = E.selAll ? E.map.layers : [activeLayer()];
  for (const L of layers) for (let y = E.sel.y; y < E.sel.y + E.sel.h; y++) for (let x = E.sel.x; x < E.sel.x + E.sel.w; x++) setTile(L, x, y, 0); endOp(); }

/* ---------- pointer input ---------- */
let SPACE = false;
function canvasPos(e){ const r = cv().getBoundingClientRect(); return {mx: e.clientX - r.left, my: e.clientY - r.top}; }
function onDown(e){
  if (!E.map) return; cv().setPointerCapture(e.pointerId); const {mx, my} = canvasPos(e); const t = screenToTile(mx, my);
  if (e.button === 1 || (e.button === 0 && SPACE)){ E.drag = {pan: true, mx, my, cx: E.cam.x, cy: E.cam.y}; cv().classList.add('panning'); return; }
  if (E.scene && E.scene.playing){ if (e.button === 0) sceneAdvance(); return; }
  if (e.button === 2){ E.drag = {capture: {x: t.x, y: t.y}, shift: e.shiftKey}; return; }
  if (e.button !== 0) return;
  if (E.pick){ const p = E.pick; E.pick = null; renderHud(); p.cb(t); return; }
  if (e.altKey){ eyedrop(t.x, t.y); return; }
  if (E.tool === 'scene'){ sceneMapClick(t, e); return; }
  if (E.tool === 'select' && (e.ctrlKey || e.metaKey) && E.view.warps){ const w = warpAt(t); if (w){ E.drag = null; followWarp(w); return; } }
  switch (E.tool){
    case 'brush': if (!E.brush){ status('Pick tiles from the palette first (right panel), or right-drag on the map to copy some'); return; }
      ensureBrushLayers().then(() => {}); beginOp('paint');
      if (e.shiftKey && E.lastPaint){ for (const c of lineCells(E.lastPaint, t)) paintBrushAt(c.x, c.y); } else paintBrushAt(t.x, t.y);
      E.lastPaint = {x: t.x, y: t.y}; E.drag = {paint: true, last: {x: t.x, y: t.y}, furnAt: E.brush.furniture ? {x: t.x, y: t.y} : null}; draw(); break;
    case 'erase': beginOp('erase'); eraseAt(t.x, t.y); E.drag = {erase: true, last: {x: t.x, y: t.y}}; draw(); break;
    case 'fill': if (!E.brush){ status('Pick a tile to fill with first'); return; } floodFill(t.x, t.y); break;
    case 'rect': case 'select': E.rectStart = {x: clamp(t.x, 0, E.map.W - 1), y: clamp(t.y, 0, E.map.H - 1)}; E.drag = {rect: true}; break;
    case 'pick': E.rectStart = {x: clamp(t.x, 0, E.map.W - 1), y: clamp(t.y, 0, E.map.H - 1)}; E.drag = {pickArea: true, shift: e.shiftKey}; break;
    case 'inspect': E.inspect = {x: t.x, y: t.y}; renderInspect(); draw(); break;
    case 'furn': furnDown(t, e); break;
    case 'light': lightDown(t, e); break;
    case 'junimo': junimoDown(t, e); break;
  }
}
function onMove(e){
  if (!E.map) return; const {mx, my} = canvasPos(e); const t = screenToTile(mx, my);
  const d = E.drag;
  if (d && d.pan){ E.cam.x = d.cx - (mx - d.mx) / E.cam.z; E.cam.y = d.cy - (my - d.my) / E.cam.z; draw(); drawMini(); return; }
  const changed = !E.hover || E.hover.x !== t.x || E.hover.y !== t.y; E.hover = {x: t.x, y: t.y};
  if (changed){ updCell(t); renderInfo(); if (E.tool === 'scene') sceneHover(t); }
  if (d && d.paint && changed){ for (const c of lineCells(d.last, t)) paintBrushAt(c.x, c.y); d.last = {x: t.x, y: t.y}; E.lastPaint = d.last; }
  if (d && d.erase && changed){ for (const c of lineCells(d.last, t)) eraseAt(c.x, c.y); d.last = {x: t.x, y: t.y}; }
  if (d && d.furnMove && changed){ const f = d.furnMove; f.x = t.x - d.ox; f.y = t.y - d.oy; d.moved = true; E.map.ver++; renderFurnSel(); }
  if (d && d.actorMove && changed) sceneDragActor(d, t);
  if (changed || d) draw();
}
function onUp(e){
  const d = E.drag; E.drag = null; cv().classList.remove('panning'); if (!E.map) return;
  const {mx, my} = canvasPos(e); const t = screenToTile(mx, my);
  if (!d) return;
  if (d.paint || d.erase){ endOp(); if (d.furnAt && E.brush && E.brush.furniture){ const at = d.furnAt, list = E.brush.furniture; structural('paste furniture', () => { for (const f of list) E.map.furniture.push({uid: uid(), id: f.id, x: at.x + f.dx, y: at.y + f.dy, rot: f.rot, mode: f.mode}); }); renderFurnSel(); } }
  else if (d.rect && E.rectStart){ const r = normRect(E.rectStart, {x: clamp(t.x, 0, E.map.W - 1), y: clamp(t.y, 0, E.map.H - 1)}); E.rectStart = null;
    if (E.tool === 'select'){ E.sel = r.w * r.h > 1 || !E.sel ? r : null; renderHud(); renderInfo(); }
    else if (E.tool === 'rect' && E.brush){ ensureBrushLayers().then(() => { beginOp('rectangle'); if (e.altKey){ const L = activeLayer(); for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) setTile(L, x, y, 0); } else paintBrushAt(r.x, r.y, E.brush, r.w, r.h); endOp(); }); } }
  else if (d.pickArea && E.rectStart){ const r = normRect(E.rectStart, {x: clamp(t.x, 0, E.map.W - 1), y: clamp(t.y, 0, E.map.H - 1)}); E.rectStart = null;
    if (r.w === 1 && r.h === 1) eyedrop(r.x, r.y); else { const b = captureRect(r, d.shift || e.shiftKey); if (b){ setBrush(b, true); status(`Picked ${r.w}×${r.h} from ${d.shift || e.shiftKey ? 'every layer' : esc(E.layer)} — switching to the brush`); setTool('brush'); } else status(`Nothing on ${esc(E.layer)} in that area`); } }
  else if (d.capture){ const r = normRect(d.capture, t); const fu = r.w === 1 && r.h === 1 && furnAt(t.x, t.y); const lu = r.w === 1 && r.h === 1 && (E.tool === 'light' || E.view.light) && lightAt(t.x, t.y); const ju = r.w === 1 && r.h === 1 && (E.map.junimos || []).length && junimoAt(t.x, t.y); if (ju){ JSEL = ju; junimoMenu(ju, e.clientX, e.clientY); } else if (lu) lightMenu(lu, e.clientX, e.clientY); else if (fu) furnMenu(fu, e.clientX, e.clientY); else if (r.w === 1 && r.h === 1) eyedrop(t.x, t.y); else { const b = captureRect(r, d.shift || e.shiftKey); if (b){ setBrush(b); status(`Copied ${r.w}×${r.h} into the brush${d.shift ? ' (all layers)' : ''} — Ctrl+Shift+S on the Objects tab saves it as an object`); } } }
  else if (d.lightMove != null){ lightDrop(d, t); }
  else if (d.junimoMove){ junimoDrop(d, t); }
  else if (d.furnHold){ if (E.furnHeld && (t.x !== d.x0 || t.y !== d.y0)) dropHeld(t); }
  else if (d.furnMove){ if (d.moved){ const f = d.furnMove; const nx = f.x, ny = f.y; f.x = d.x0; f.y = d.y0; structural('move furniture', () => { f.x = nx; f.y = ny; }); } }
  else if (d.actorMove) sceneDropActor(d, t);
  draw();
}
function onWheel(e){ e.preventDefault(); if (!E.map) return; const {mx, my} = canvasPos(e);
  if (e.ctrlKey && E.tool === 'furn' && (E.furnArmed || E.furnHeld)){ E.furnHeld ? rotateHeld(e.deltaY > 0 ? 1 : -1) : rotateArmed(e.deltaY > 0 ? 1 : -1); return; }
  const f = Math.pow(1.0018, -e.deltaY * (e.deltaMode === 1 ? 30 : 1)); zoomAt(mx, my, f); }
function updCell(t){
  if (!inMap(t.x, t.y)){ $('#stCell').textContent = '—'; $('#stTile').textContent = ''; return; }
  $('#stCell').innerHTML = `tile <b>${t.x}, ${t.y}</b>`;
  const L = activeLayer(); if (!L){ $('#stTile').textContent = ''; return; } const g = L.data[t.y * E.map.W + t.x]; const ts = tsFor(E.map, g);
  $('#stTile').innerHTML = ts ? `${esc(E.layer)}: <b>${esc(ts.name)}</b> #${(g & GMASK) - ts.firstgid}${g & (FH | FV | FD) ? ' ↻' : ''}` : `${esc(E.layer)}: empty`;
}

/* ---------- furniture ---------- */
function furnDef(id){ return AS.furnById.get(id) || {id, name: id.replace(/^\(F\)/, ''), type: 'decor', src: [1, 2], box: [1, 1], rot: 1, texture: 'TileSheets/furniture', index: 0, missing: true}; }
function nextRot(d, r, dir = 1){ if (d.rot < 2) return 0; if (d.rot === 4) return (r + dir + 4) % 4; return r ? 0 : (FURN_TYPES[d.type] === 5 || FURN_TYPES[d.type] === 12 || d.raw === '724' || d.raw === '727' ? 1 : 2); }
function furnGeom(f){ // Furniture.updateRotation, in tiles
  const d = furnDef(f.id), tn = FURN_TYPES[d.type] ?? 9, rot = f.rot || 0; const file = furnTexFile(d); const img = imgSync(file);
  const cols = img ? Math.floor(img.width / 16) : 32; const sx = d.index % cols, sy = Math.floor(d.index / cols);
  const [sw, sh] = d.src, [bw, bh] = d.box; let BW = bw, BH = bh, flip = false, rect = {x: sx, y: sy, w: sw, h: sh};
  const sp = tn === 2 ? {x: -1, y: 1} : tn === 5 ? {x: -1, y: 0} : tn === 3 ? {x: -1, y: 1} : {x: 0, y: 0}; const ss = tn === 12 ? {x: 1, y: -1} : {x: 0, y: 0};
  if (bw !== bh){
    if (rot === 1 || rot === 3){ BH = bw + sp.x; BW = bh + sp.y; rect = {x: sx + sw, y: sy, w: sh - 1 + sp.y + ss.x, h: sw + 1 + sp.x + ss.y}; flip = rot === 3; }
    else if (rot === 2) rect = {x: sx + sw + sh - 1 + sp.y + ss.x, y: sy, w: sw, h: sh};
  } else { flip = rot === 3; rect.x = d.rot === 2 ? sx + (rot === 2 ? 1 : 0) * sw : sx + (rot === 3 ? 1 : rot) * sw; }
  return {d, type: d.type, bw: Math.max(1, BW), bh: Math.max(1, BH), rect, flip, file, img, cols};
}
function drawFurniture(c, f, mode){ // mode 0 normal, 1 selected, 2 ghost
  const g = furnGeom(f); const dx = f.x * TILE, dy = (f.y + g.bh - g.rect.h) * TILE;
  if (g.img){ c.save(); if (g.flip){ c.translate(dx + g.rect.w * TILE, dy); c.scale(-1, 1); c.drawImage(g.img, g.rect.x * 16, g.rect.y * 16, g.rect.w * 16, g.rect.h * 16, 0, 0, g.rect.w * TILE, g.rect.h * TILE); }
    else c.drawImage(g.img, g.rect.x * 16, g.rect.y * 16, g.rect.w * 16, g.rect.h * 16, dx, dy, g.rect.w * TILE, g.rect.h * TILE); c.restore(); }
  else { imgOf(g.file).then(() => draw()); c.fillStyle = 'rgba(232,160,60,.5)'; c.fillRect(f.x * TILE, f.y * TILE, g.bw * TILE, g.bh * TILE); }
  if (mode || E.view.walk){ const lw = 1 / (E.cam.z * DPR); c.lineWidth = 1.5 * lw; c.strokeStyle = mode === 1 ? '#e8c35a' : mode === 2 ? (furnFits(f) ? '#58bb8c' : '#e46f61') : 'rgba(232,160,60,.8)';
    c.setLineDash(mode === 2 ? [3 * lw, 2 * lw] : []); c.strokeRect(f.x * TILE, f.y * TILE, g.bw * TILE, g.bh * TILE); c.setLineDash([]);
    if (mode === 1){ c.strokeStyle = 'rgba(232,195,90,.5)'; c.strokeRect(dx, dy, g.rect.w * TILE, g.rect.h * TILE); } }
}
function furnFits(f){ const g = furnGeom(f); if (g.type === 'rug') return true; const w = walkGrid();
  for (let y = f.y; y < f.y + g.bh; y++) for (let x = f.x; x < f.x + g.bw; x++){ if (!inMap(x, y)) return false; const k = w[y * E.map.W + x]; if (k !== WK.WALK && !['painting', 'window', 'sconce'].includes(g.type)) return false; } return true; }
function furnAt(x, y){ for (const f of [...E.map.furniture].reverse()){ const g = furnGeom(f); const top = f.y + g.bh - g.rect.h; if (x >= f.x && x < f.x + Math.max(g.bw, g.rect.w) && y >= top && y < f.y + g.bh) return f; } return null; }
async function armFurniture(d){ E.furnArmed = d; E.furnRot = 0; await imgOf(furnTexFile(d)); setTool('furn'); E.furnArmed = d; renderHud(); renderFurnPanel(); draw(); status(`Placing <b>${esc(d.name)}</b> — click to place · R / Ctrl+wheel rotates · Esc stops`); }
function rotateArmed(dir = 1){ if (!E.furnArmed) return; E.furnRot = nextRot(E.furnArmed, E.furnRot, dir); draw(); }
function rotateSelFurn(dir = 1){ if (E.furnHeld){ rotateHeld(dir); return; } const f = E.furnSel; if (!f) return; const r = nextRot(furnDef(f.id), f.rot || 0, dir); structural('rotate furniture', () => { f.rot = r; }); renderFurnSel(); }
function deleteSelFurn(){ const f = E.furnSel; if (!f) return; structural('delete furniture', () => { E.map.furniture = E.map.furniture.filter(x => x !== f); }); E.furnSel = null; renderFurnSel(); }
/* baking: which map tiles a piece of furniture becomes when the map is saved */
function bakeCells(f){
  const g = furnGeom(f); if (!g.img || f.mode === 'none') return []; const out = []; const mask = alphaMask(g.file, g.img);
  const wall = ['painting', 'window', 'sconce'].includes(g.type);
  for (let cy = 0; cy < g.rect.h; cy++) for (let cx = 0; cx < g.rect.w; cx++){
    const scx = g.rect.x + (g.flip ? g.rect.w - 1 - cx : cx), scy = g.rect.y + cy; const local = scy * g.cols + scx; if (!mask[local]) continue;
    const x = f.x + cx, y = f.y + g.bh - g.rect.h + cy; const inBox = cy >= g.rect.h - g.bh;
    let layer = f.mode && f.mode !== 'auto' ? f.mode : g.type === 'rug' ? 'Back2' : wall ? 'Front' : inBox ? 'Buildings' : 'Front';
    out.push({layer, x, y, file: g.file, local, flags: g.flip ? FH : 0}); }
  return out;
}
const MASKS = new Map();
function alphaMask(file, img){ let m = MASKS.get(file.key); if (m) return m; const cols = Math.floor(img.width / 16), rows = Math.floor(img.height / 16); const o = new OffscreenCanvas(img.width, img.height); const g = o.getContext('2d', {willReadFrequently: true}); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, img.width, img.height).data; m = new Uint8Array(cols * rows);
  for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++){ let any = 0; for (let y = 0; y < 16 && !any; y++) for (let x = 0; x < 16; x++) if (px[((ty * 16 + y) * img.width + tx * 16 + x) * 4 + 3] > 8){ any = 1; break; } m[ty * cols + tx] = any; }
  MASKS.set(file.key, m); return m; }
