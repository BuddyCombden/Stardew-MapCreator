/* ================================================================ editor state, rendering, camera */
const E = {
  map: null, dirty: false, cam: {x: 0, y: 0, z: 2}, layer: 'Back', tool: 'brush',
  brush: null,            // {w,h,layers:{name|'*':[cell|null]}, label}  cell = {file, local, flags}
  view: Object.assign({grid: true, walk: false, props: false, warps: true, anim: true, dim: false}, pref('view', {})),
  sel: null, selAll: false, clip: null,
  hover: null, drag: null, eraser: 1,
  undo: [], redo: [], season: pref('season', 'spring'),
  furnArmed: null, furnRot: 0, furnSel: null,
  rectStart: null, lastPaint: null,
  inspect: null,
  scene: null,           // cutscene playback state (cutscene.js)
};
const cv = () => $('#cv');
let CTX = null, DPR = 1;
const CH = 32; // chunk size in tiles

/* ---------- opening a map ---------- */
async function attachMap(map){
  E.map = map; E.undo = []; E.redo = []; E.sel = null; E.furnSel = null; E.inspect = null; E.dirty = false;
  map.chunks = new Map(); map.walkVer = -1; map.ver = 0;
  sortLayers(map);
  for (const L of map.layers){ L.visible = !/^paths$/i.test(L.name); L.opacity = 1; } // editor-only view settings; the game never draws Paths
  if (!map.layers.some(l => l.name === E.layer)) E.layer = (map.layers.find(l => l.name === 'Back') || map.layers[0] || {}).name || 'Back';
  await loadSheetImages(map);
  fitView(); renderAllPanels(); draw(); drawMini();
}
async function loadSheetImages(map){
  const info = map.src && map.src.kind && map.src.kind !== 'new' ? map.src : (map.savedRel ? {kind:'work', rel: map.savedRel} : null);
  const nT = map.tilesets.length; let dT = 0; const lid = 'sheets-' + (map.name || ''); if (nT > 1) loading(lid, '🖼 Tilesheets for ' + esc(map.name || 'map'), 0, `0 of ${nT}`);
  try { await Promise.all(map.tilesets.map(async ts => {
    if (!ts.file || ts.season !== E.season){
      const f = resolveSheet(ts.image, info, E.season) || ts.fileHint || null;
      ts.file = ts.file && ts.season === undefined && !f ? ts.file : (f || ts.file || null); ts.season = E.season;
    }
    ts.img = await loadImage(ts.file); dT++; if (nT > 1) loading(lid, '🖼 Tilesheets for ' + esc(map.name || 'map'), dT / nT, `${dT} of ${nT} · ${esc(ts.image || '')}`);
    if (ts.img){ if (!ts.iw){ ts.iw = ts.img.width; ts.ih = ts.img.height; } if (!ts.columns) ts.columns = Math.floor(ts.iw / ts.tw); if (!ts.tilecount) ts.tilecount = ts.columns * Math.floor(ts.ih / ts.th); }
  })); } finally { loaded(lid); }
  const miss = map.tilesets.filter(t => !t.img);
  if (miss.length) toast(`Tilesheet${miss.length > 1 ? 's' : ''} not found: ${miss.map(t => esc(t.image)).join(', ')}. Connect the Game content / Mods folders, or the sheet may come from a mod that isn't installed.`, 'bad', 7000);
  invalidateAll();
}
function tsFor(map, gid){ const g = gid & GMASK; if (!g) return null; const T = map.tilesets; let lo = 0, hi = T.length - 1, r = null; while (lo <= hi){ const mid = (lo + hi) >> 1; if (T[mid].firstgid <= g){ r = mid; lo = mid + 1; } else hi = mid - 1; } return r === null ? null : T[r]; }
function layerByName(n){ return E.map && E.map.layers.find(l => l.name === n); }
function activeLayer(){ return layerByName(E.layer); }

/* ---------- chunks ---------- */
function invalidateAll(){ if (!E.map) return; E.map.chunks.clear(); E.map.ver++; }
function invalidateTile(layer, x, y){ const m = E.map; const c = m.chunks.get(layer + '|' + Math.floor(x / CH) + ',' + Math.floor(y / CH)); if (c) c.dirty = true; m.ver++; }
function drawTileTo(c, ts, local, flags, dx, dy, s){
  if (!ts || !ts.img || !ts.columns) return false;
  const sx = (local % ts.columns) * ts.tw, sy = Math.floor(local / ts.columns) * ts.th;
  if (sy >= ts.ih) return false;
  if (!(flags & (FH | FV | FD))){ c.drawImage(ts.img, sx, sy, ts.tw, ts.th, dx, dy, s, s); return true; }
  c.save(); c.translate(dx + s / 2, dy + s / 2); c.scale(flags & FH ? -1 : 1, flags & FV ? -1 : 1); if (flags & FD) c.transform(0, 1, 1, 0, 0, 0);
  c.drawImage(ts.img, sx, sy, ts.tw, ts.th, -s / 2, -s / 2, s, s); c.restore(); return true;
}
function buildChunk(L, cx, cy){
  const m = E.map; const key = L.name + '|' + cx + ',' + cy; let ch = m.chunks.get(key);
  if (!ch){ ch = {cv: new OffscreenCanvas(CH * TILE, CH * TILE), dirty: true, anims: [], empty: true}; m.chunks.set(key, ch); }
  if (!ch.dirty) return ch;
  const c = ch.cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, CH * TILE, CH * TILE); ch.anims = []; ch.empty = true;
  const x1 = Math.min(m.W, (cx + 1) * CH), y1 = Math.min(m.H, (cy + 1) * CH);
  const NOV = E.view.light ? (nightOverrides(m)[L.name] || null) : null;
  for (let y = cy * CH; y < y1; y++) for (let x = cx * CH; x < x1; x++){
    const g = NOV && NOV.has(y * m.W + x) ? NOV.get(y * m.W + x) : L.data[y * m.W + x]; if (!(g & GMASK)) continue; const ts = tsFor(m, g); if (!ts) continue; const local = (g & GMASK) - ts.firstgid;
    if (ts.anims[local]){ ch.anims.push([x, y, g, ts, local]); ch.empty = false; continue; }
    if (drawTileTo(c, ts, local, g, (x - cx * CH) * TILE, (y - cy * CH) * TILE, TILE)) ch.empty = false;
  }
  ch.dirty = false; return ch;
}
function animFrame(ts, local, t){ const fr = ts.anims[local]; const tot = fr.reduce((a, f) => a + f[1], 0) || 1; let k = t % tot; for (const f of fr){ if (k < f[1]) return f[0]; k -= f[1]; } return fr[0][0]; }

/* ---------- camera ---------- */
function resizeCanvas(){ const c = cv(), r = c.getBoundingClientRect(); DPR = window.devicePixelRatio || 1; c.width = Math.max(1, Math.round(r.width * DPR)); c.height = Math.max(1, Math.round(r.height * DPR)); CTX = c.getContext('2d'); draw(); }
function viewW(){ return cv().width / DPR; } function viewH(){ return cv().height / DPR; }
function fitView(){ const m = E.map; if (!m) return; const z = Math.min((viewW() - 40) / (m.W * TILE), (viewH() - 40) / (m.H * TILE)); E.cam.z = clamp(z, 0.08, 8); E.cam.x = (m.W * TILE) / 2 - viewW() / 2 / E.cam.z; E.cam.y = (m.H * TILE) / 2 - viewH() / 2 / E.cam.z; updZoom(); }
function zoomAt(mx, my, factor){ const z0 = E.cam.z, z1 = clamp(z0 * factor, 0.06, 16); const wx = E.cam.x + mx / z0, wy = E.cam.y + my / z0; E.cam.z = z1; E.cam.x = wx - mx / z1; E.cam.y = wy - my / z1; updZoom(); draw(); drawMini(); }
function setZoom(z){ zoomAt(viewW() / 2, viewH() / 2, z / E.cam.z); }
function centerOn(tx, ty, z){ if (z) E.cam.z = z; E.cam.x = (tx + .5) * TILE - viewW() / 2 / E.cam.z; E.cam.y = (ty + .5) * TILE - viewH() / 2 / E.cam.z; updZoom(); draw(); drawMini(); }
function updZoom(){ $('#zoomLbl').textContent = Math.round(E.cam.z * 100) + '%'; }
function screenToTile(mx, my){ return {x: Math.floor((E.cam.x + mx / E.cam.z) / TILE), y: Math.floor((E.cam.y + my / E.cam.z) / TILE), fx: (E.cam.x + mx / E.cam.z) / TILE, fy: (E.cam.y + my / E.cam.z) / TILE}; }
const inMap = (x, y) => E.map && x >= 0 && y >= 0 && x < E.map.W && y < E.map.H;

/* ---------- drawing ---------- */
let DRAW_Q = false;
function draw(){ if (DRAW_Q) return; DRAW_Q = true; requestAnimationFrame(() => { DRAW_Q = false; drawNow(); }); }
function drawNow(){
  const c = CTX; if (!c) return; const W = cv().width, H = cv().height;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#07080a'; c.fillRect(0, 0, W, H);
  const m = E.map; if (!m) return;
  const z = E.cam.z * DPR; c.imageSmoothingEnabled = false;
  c.setTransform(z, 0, 0, z, -E.cam.x * z, -E.cam.y * z);
  c.fillStyle = '#000'; c.fillRect(0, 0, m.W * TILE, m.H * TILE);
  const vx0 = Math.max(0, Math.floor(E.cam.x / (CH * TILE))), vy0 = Math.max(0, Math.floor(E.cam.y / (CH * TILE)));
  const vx1 = Math.min(Math.ceil(m.W / CH) - 1, Math.floor((E.cam.x + W / z) / (CH * TILE))), vy1 = Math.min(Math.ceil(m.H / CH) - 1, Math.floor((E.cam.y + H / z) / (CH * TILE)));
  const t = E.view.anim ? performance.now() : 0; let anyAnim = false;
  const drawLayer = L => {
    if (!L.visible) return;
    c.globalAlpha = L.opacity * (E.view.dim && L.name !== E.layer ? 0.3 : 1);
    for (let cy = vy0; cy <= vy1; cy++) for (let cx = vx0; cx <= vx1; cx++){
      const ch = buildChunk(L, cx, cy); if (ch.empty) continue;
      c.drawImage(ch.cv, cx * CH * TILE, cy * CH * TILE);
      for (const [x, y, g, ts] of ch.anims){ anyAnim = true; drawTileTo(c, ts, animFrame(ts, (g & GMASK) - ts.firstgid, t), g, x * TILE, y * TILE, TILE); }
    }
    c.globalAlpha = 1;
  };
  const below = m.layers.filter(l => !isAboveActors(l.name)), above = m.layers.filter(l => isAboveActors(l.name));
  for (const L of below) drawLayer(L);
  drawObjects(c, t);           // furniture + cutscene actors, sorted by y like the game
  for (const L of above) drawLayer(L);
  if (E.view.light) drawLighting(c);
  drawOverlays(c, z);
  if (E.scene && E.scene.playing) drawSceneOverlay(c, t);
  if ((anyAnim && E.view.anim) || (E.scene && E.scene.playing) || (E.view.anim && (m.junimos || []).length)) draw();
}
function drawObjects(c, t){
  const items = [];
  for (const f of E.map.furniture) items.push({y: f.y + furnGeom(f).bh, fn: () => drawFurniture(c, f, f === E.furnSel ? 1 : 0)});
  if (E.scene) for (const a of sceneActors()) items.push({y: a.y + .5, fn: () => drawActor(c, a, t)});
  if (E.scene) for (const j of sceneJunimos()) items.push({y: j.y + .9, fn: () => drawSceneJunimo(c, j)});
  const jt = performance.now(); for (const j of E.map.junimos || []){ const st = jState(j, jt); items.push({y: st.y + .9, fn: () => drawJunimo(c, j, jt, E.tool === 'junimo' && j === JSEL)}); }
  items.sort((a, b) => a.y - b.y); for (const it of items) it.fn();
}
function drawOverlays(c, z){
  const m = E.map, lw = 1 / z;
  if (E.view.walk) drawWalk(c);
  if (E.view.props) drawPropMarks(c);
  if (E.view.grid && E.cam.z >= 0.45){
    c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = lw; c.beginPath();
    const x0 = Math.max(0, Math.floor(E.cam.x / TILE)), x1 = Math.min(m.W, Math.ceil((E.cam.x + viewW() / E.cam.z) / TILE));
    const y0 = Math.max(0, Math.floor(E.cam.y / TILE)), y1 = Math.min(m.H, Math.ceil((E.cam.y + viewH() / E.cam.z) / TILE));
    for (let x = x0; x <= x1; x++){ c.moveTo(x * TILE, y0 * TILE); c.lineTo(x * TILE, y1 * TILE); }
    for (let y = y0; y <= y1; y++){ c.moveTo(x0 * TILE, y * TILE); c.lineTo(x1 * TILE, y * TILE); }
    c.stroke();
  }
  c.strokeStyle = '#353c48'; c.lineWidth = 2 * lw; c.strokeRect(0, 0, m.W * TILE, m.H * TILE);
  if (E.view.warps) drawWarps(c, z);
  if (E.tool === 'light' || E.view.light) drawLightMarks(c, lw);
  if (E.tool === 'junimo' && (m.junimos || []).length) drawJunimoPaths(c, lw);
  if (E.sel){ const s = E.sel; c.fillStyle = 'rgba(124,140,255,.12)'; c.fillRect(s.x * TILE, s.y * TILE, s.w * TILE, s.h * TILE); c.setLineDash([4 * lw, 3 * lw]); c.strokeStyle = '#98a5ff'; c.lineWidth = 1.5 * lw; c.strokeRect(s.x * TILE, s.y * TILE, s.w * TILE, s.h * TILE); c.setLineDash([]); }
  if (E.mark){ c.setLineDash([3 * lw, 2 * lw]); c.strokeStyle = '#e8c35a'; c.lineWidth = 2.5 * lw; c.strokeRect(E.mark.x * TILE - 2 * lw, E.mark.y * TILE - 2 * lw, TILE + 4 * lw, TILE + 4 * lw); c.setLineDash([]); }
  if (E.inspect){ c.strokeStyle = '#e8c35a'; c.lineWidth = 2 * lw; c.strokeRect(E.inspect.x * TILE, E.inspect.y * TILE, TILE, TILE); }
  // tool ghost
  const h = E.hover; if (!h || E.drag && E.drag.pan) return;
  if (E.tool === 'brush' && E.brush && !E.scene?.playing){
    c.globalAlpha = .7; paintBrushGhost(c, h.x, h.y); paintFurnGhost(c, h.x, h.y); c.globalAlpha = 1;
    c.strokeStyle = '#7c8cff'; c.lineWidth = 1.5 * lw; c.strokeRect(h.x * TILE, h.y * TILE, E.brush.w * TILE, E.brush.h * TILE);
  } else if (E.tool === 'erase'){ c.fillStyle = 'rgba(228,111,97,.3)'; c.fillRect(h.x * TILE, h.y * TILE, E.eraser * TILE, E.eraser * TILE); c.strokeStyle = '#e46f61'; c.lineWidth = 1.5 * lw; c.strokeRect(h.x * TILE, h.y * TILE, E.eraser * TILE, E.eraser * TILE); }
  else if (E.tool === 'fill' && E.brush && inMap(h.x, h.y)){ drawFillPreview(c, lw); }
  else if (E.tool === 'junimo' && inMap(h.x, h.y)){ c.strokeStyle = junimoAt(h.x, h.y) ? '#fff' : 'rgba(120,220,90,.9)'; c.lineWidth = 1.5 * lw; c.setLineDash(E.drag && E.drag.junimoMove ? [] : [3 * lw, 2 * lw]); c.strokeRect(h.x * TILE + 1, h.y * TILE + 1, TILE - 2, TILE - 2); c.setLineDash([]); }
  else if (E.tool === 'light' && inMap(h.x, h.y)){ const d = E.drag && E.drag.lightMove != null; c.strokeStyle = lightAt(h.x, h.y) && !d ? '#fff' : 'rgba(255,214,102,.9)'; c.lineWidth = 1.5 * lw; c.beginPath(); c.arc(h.x * TILE + 8, h.y * TILE + 8, 6, 0, Math.PI * 2); c.stroke(); }
  else if ((E.tool === 'rect' || E.tool === 'select' || E.tool === 'pick') && E.rectStart){ const r = normRect(E.rectStart, h); c.fillStyle = E.tool === 'rect' ? 'rgba(124,140,255,.25)' : 'rgba(124,140,255,.12)'; c.fillRect(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE); c.strokeStyle = '#98a5ff'; c.lineWidth = 1.5 * lw; c.strokeRect(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE);
    c.fillStyle = '#fff'; c.font = `${12 * lw}px sans-serif`; c.fillText(`${r.w}×${r.h}`, r.x * TILE + 2 * lw, r.y * TILE - 3 * lw); }
  else if (E.furnHeld){ const H = E.furnHeld; const f = {...H.f, x: h.x - H.ox, y: h.y - H.oy}; c.globalAlpha = .8; drawFurniture(c, f, 2); c.globalAlpha = 1; }
  else if (E.tool === 'furn' && E.furnArmed){ const f = {id: E.furnArmed.id, x: h.x, y: h.y, rot: E.furnRot}; c.globalAlpha = .75; drawFurniture(c, f, 2); c.globalAlpha = 1; }
  else if (E.drag && E.drag.capture){ const r = normRect(E.drag.capture, h); c.setLineDash([3 * lw, 3 * lw]); c.strokeStyle = '#e8c35a'; c.lineWidth = 1.5 * lw; c.strokeRect(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE); c.setLineDash([]); }
  else if (inMap(h.x, h.y)){ c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = lw; c.strokeRect(h.x * TILE, h.y * TILE, TILE, TILE); }
}
const normRect = (a, b) => ({x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1});

/* ---------- walkability (the game's rule, roughly GameLocation.isTilePassable) ---------- */
const WK = {VOID: 0, WALK: 1, BLOCK: 2, WATER: 3, FURN: 4, PASSF: 5};
function tileProps(map, layerName, x, y){
  const L = map.layers.find(l => l.name === layerName); if (!L) return null; const g = L.data[y * map.W + x]; if (!(g & GMASK)) return null;
  const ts = tsFor(map, g); const p = Object.assign({}, ts ? ts.tileProps[(g & GMASK) - ts.firstgid] || {} : {}); const own = tdataAt(map, layerName, x, y); if (own) Object.assign(p, own); return p;
}
function walkGrid(){
  const m = E.map; if (m.walkVer === m.ver && m.walk) return m.walk;
  const W = m.W, Hh = m.H, out = new Uint8Array(W * Hh); const back = layerByName('Back'), bld = layerByName('Buildings');
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++){
    const i = y * W + x;
    if (!back || !(back.data[i] & GMASK)){ out[i] = WK.VOID; continue; }
    const bp = tileProps(m, 'Back', x, y) || {};
    if (bp.Passable === 'F'){ out[i] = WK.PASSF; continue; }
    if (bp.Water && bp.Water !== 'F'){ out[i] = WK.WATER; continue; }
    if (bld && (bld.data[i] & GMASK)){ const p = tileProps(m, 'Buildings', x, y) || {}; if (!('Passable' in p) || p.Passable === 'F'){ out[i] = WK.BLOCK; continue; } }
    out[i] = WK.WALK;
  }
  for (const f of m.furniture){ const g = furnGeom(f); if (g.type === 'rug') continue; for (let y = f.y; y < f.y + g.bh; y++) for (let x = f.x; x < f.x + g.bw; x++) if (inMap(x, y) && out[y * W + x] === WK.WALK) out[y * W + x] = WK.FURN; }
  m.walk = out; m.walkVer = m.ver; return out;
}
const STRIPE = {};
function stripePat(c, rgb, alpha, dir){ const k = rgb + alpha + dir; if (!STRIPE[k]){ const o = new OffscreenCanvas(8, 8), g = o.getContext('2d'); g.strokeStyle = `rgba(${rgb},${alpha})`; g.lineWidth = 3;
  for (let i = -8; i <= 16; i += 8){ g.beginPath(); if (dir > 0){ g.moveTo(i, 8); g.lineTo(i + 8, 0); } else { g.moveTo(i, 0); g.lineTo(i + 8, 8); } g.stroke(); } STRIPE[k] = o; }
  return c.createPattern(STRIPE[k], 'repeat'); }
function drawWalk(c){
  const m = E.map, w = walkGrid();
  const fills = {[WK.WALK]: stripePat(c, '88,215,140', .55, 1), [WK.BLOCK]: 'rgba(228,80,70,.38)', [WK.PASSF]: 'rgba(228,80,70,.38)', [WK.WATER]: stripePat(c, '90,150,255', .6, -1), [WK.FURN]: 'rgba(232,160,60,.45)', [WK.VOID]: 'rgba(0,0,0,.55)'};
  for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++){ const f = fills[w[y * m.W + x]]; if (!f) continue; c.fillStyle = f; c.fillRect(x * TILE, y * TILE, TILE, TILE); }
}
function drawPropMarks(c){
  const m = E.map; c.font = '6px sans-serif';
  for (const [ln, T] of Object.entries(m.tdata)) for (const [i, p] of T){ const keys = Object.keys(p); if (!keys.length) continue; const x = i % m.W, y = Math.floor(i / m.W);
    const col = p.Action || p.TouchAction ? '#e07bc4' : p.Passable ? '#58bb8c' : p.Water ? '#5a96ff' : '#e8c35a';
    c.fillStyle = col; c.globalAlpha = .35; c.fillRect(x * TILE, y * TILE, TILE, TILE); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = .8; c.strokeRect(x * TILE + .5, y * TILE + .5, TILE - 1, TILE - 1);
    c.fillStyle = '#fff'; c.fillText(keys[0].slice(0, 4), x * TILE + 1.5, y * TILE + 6.5); }
}
function mapWarps(m){ const out = []; const wp = String(mapProp(m, 'Warp') || '').trim().split(/\s+/);
  for (let i = 0; i + 4 < wp.length; i += 5){ const x = +wp[i], y = +wp[i + 1]; if (isNaN(x) || isNaN(y)) continue; out.push({x, y, to: wp[i + 2], tx: +wp[i + 3], ty: +wp[i + 4], kind: 'edge', i: i / 5}); }
  for (const [ln, T] of Object.entries(m.tdata)) for (const [idx, p] of T) for (const key of ['Action', 'TouchAction']){ const a = String(p[key] || '').trim().split(/\s+/); if (!a[0]) continue;
    const x = idx % m.W, y = Math.floor(idx / m.W);
    if (/^(LockedDoorWarp|Warp)$/i.test(a[0]) && key === 'Action' && a.length >= 4) out.push({x, y, to: a[3], tx: +a[1], ty: +a[2], kind: 'door'});
    else if (/^Warp$/i.test(a[0]) && key === 'TouchAction' && a.length >= 4) out.push({x, y, to: a[1], tx: +a[2], ty: +a[3], kind: 'touch'});
    else if (/^MagicWarp$/i.test(a[0]) && a.length >= 4) out.push({x, y, to: a[1], tx: +a[2], ty: +a[3], kind: 'magic'}); }
  return out; }
function drawWarps(c, z){
  const m = E.map, lw = 1 / z; c.font = `bold ${11 * lw}px sans-serif`; const labelled = new Set();
  for (const w of mapWarps(m)){ const x = clamp(w.x, 0, m.W - 1), y = clamp(w.y, 0, m.H - 1);
    c.fillStyle = w.kind === 'edge' ? 'rgba(124,140,255,.55)' : 'rgba(224,123,196,.55)'; c.fillRect(x * TILE, y * TILE, TILE, TILE);
    c.strokeStyle = '#fff'; c.lineWidth = lw; c.strokeRect(x * TILE, y * TILE, TILE, TILE);
    const lk = w.to + '|' + (w.kind === 'edge' && (x === 0 || x === m.W - 1) ? 'x' + x : 'y' + y); if (labelled.has(lk)) continue; labelled.add(lk);
    if (E.cam.z > .6){ const txt = '→ ' + w.to; c.fillStyle = '#000a'; const tw = c.measureText(txt).width; c.fillRect(x * TILE + TILE, y * TILE + 2, tw + 6 * lw, 14 * lw); c.fillStyle = '#fff'; c.fillText(txt, x * TILE + TILE + 3 * lw, y * TILE + 2 + 11 * lw); } }
}

/* ---------- minimap ---------- */
let MINI = null;
function drawMini(){
  const mc = $('#mini'), g = mc.getContext('2d'); const m = E.map; g.clearRect(0, 0, mc.width, mc.height); mc.style.display = m ? '' : 'none'; if (!m) return;
  const s = Math.min(mc.width / (m.W * TILE), mc.height / (m.H * TILE)); const ox = (mc.width - m.W * TILE * s) / 2, oy = (mc.height - m.H * TILE * s) / 2;
  if (!MINI || MINI.ver !== m.ver || MINI.map !== m){ // a cached thumbnail of the map
    const o = new OffscreenCanvas(Math.max(1, Math.round(m.W * TILE * s)), Math.max(1, Math.round(m.H * TILE * s))); const oc = o.getContext('2d'); oc.imageSmoothingEnabled = true;
    oc.scale(s, s); for (const L of m.layers){ if (!L.visible) continue; for (let cy = 0; cy < Math.ceil(m.H / CH); cy++) for (let cx = 0; cx < Math.ceil(m.W / CH); cx++){ const ch = buildChunk(L, cx, cy); if (!ch.empty) oc.drawImage(ch.cv, cx * CH * TILE, cy * CH * TILE); } }
    MINI = {ver: m.ver, map: m, cv: o, s, ox, oy}; }
  g.drawImage(MINI.cv, ox, oy);
  g.strokeStyle = '#98a5ff'; g.lineWidth = 1.5; g.strokeRect(ox + E.cam.x * s, oy + E.cam.y * s, viewW() / E.cam.z * s, viewH() / E.cam.z * s);
}
let miniTimer = null; function miniSoon(){ clearTimeout(miniTimer); miniTimer = setTimeout(drawMini, 400); }
function miniNav(e){ if (!MINI) return; const r = $('#mini').getBoundingClientRect(); const wx = (e.clientX - r.left - MINI.ox) / MINI.s, wy = (e.clientY - r.top - MINI.oy) / MINI.s; E.cam.x = wx - viewW() / 2 / E.cam.z; E.cam.y = wy - viewH() / 2 / E.cam.z; draw(); drawMini(); }
