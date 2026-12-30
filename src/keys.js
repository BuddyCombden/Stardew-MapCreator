/* ================================================================ rebindable keys, the tool info box, fill preview */
const ACTIONS = {
  'tool.inspect': ['Inspect / tile properties', 'q', 'Tools'], 'tool.light': ['Lights', 'b', 'Tools'], 'tool.junimo': ['Trash Junimos', 'y', 'Tools'], 'tool.erase': ['Erase', 'e', 'Tools'], 'tool.select': ['Select', 'a', 'Tools'], 'tool.brush': ['Brush', 'd', 'Tools'],
  'tool.fill': ['Fill', 'f', 'Tools'], 'tool.furn': ['Furniture', 'z', 'Tools'], 'tool.pick': ['Eyedropper', 'c', 'Tools'], 'tool.rect': ['Rectangle', 'v', 'Tools'],
  'layer.up': ['Layer up (towards Front)', 'w', 'Layers'], 'layer.down': ['Layer down (towards Back)', 's', 'Layers'],
  'brush.rotate': ['Rotate brush / furniture', 'r', 'Brush'], 'brush.rotateBack': ['Rotate the other way', 'shift+r', 'Brush'], 'brush.flipH': ['Flip left-right', 'x', 'Brush'], 'brush.flipV': ['Flip up-down', 'shift+x', 'Brush'],
  'eraser.smaller': ['Eraser smaller', '[', 'Brush'], 'eraser.bigger': ['Eraser bigger', ']', 'Brush'],
  'view.grid': ['Grid', 'g', 'View'], 'view.walk': ['Walkable filter', 'k', 'View'], 'view.props': ['Tile properties', 'p', 'View'], 'view.warps': ['Warps', 'j', 'View'], 'view.anim': ['Animate tiles', 'n', 'View'], 'view.light': ['Lighting preview', 'h', 'View'], 'view.dim': ['Dim other layers', 'l', 'View'],
  'zoom.fit': ['Fit map', '0', 'View'], 'zoom.100': ['Zoom 100%', '1', 'View'], 'zoom.in': ['Zoom in', '=', 'View'], 'zoom.out': ['Zoom out', '-', 'View'],
  'scene.play': ['Play / pause', 'Enter', 'Cutscenes'], 'scene.back': ['Step back', ',', 'Cutscenes'], 'scene.fwd': ['Step forward', '.', 'Cutscenes'],
  'tab.next': ['Next map tab', 'Tab', 'Other'], 'tab.prev': ['Previous map tab', 'shift+Tab', 'Other'], 'files.refresh': ['Refresh files from disk', 'shift+f5', 'Other'],
  'help': ['Help', '?', 'Other'], 'keys': ['Key bindings', 'shift+k', 'Other'],
};
const TOOL_OF = {'tool.brush': 'brush', 'tool.erase': 'erase', 'tool.fill': 'fill', 'tool.rect': 'rect', 'tool.select': 'select', 'tool.pick': 'pick', 'tool.furn': 'furn', 'tool.inspect': 'inspect', 'tool.light': 'light', 'tool.junimo': 'junimo'};
let KEYS = {}; let KEYMAP = new Map();
function loadKeys(){ KEYS = {}; for (const [a, d] of Object.entries(ACTIONS)) KEYS[a] = d[1]; Object.assign(KEYS, pref('keys', {})); KEYMAP = new Map(); for (const [a, k] of Object.entries(KEYS)) if (k) KEYMAP.set(k, a); }
function keyDesc(e){ const k = e.key; if (!k || ['Shift', 'Control', 'Alt', 'Meta'].includes(k)) return null; const letter = /^[a-z]$/i.test(k) || /^(Tab|F\d+)$/.test(k); return (letter && e.shiftKey ? 'shift+' : '') + (/^[a-z]$/i.test(k) ? k.toLowerCase() : k === ' ' ? 'space' : /^F\d+$/.test(k) ? k.toLowerCase() : k); }
function keyLabel(d){ if (!d) return '—'; return d.split('+').map(p => p === 'shift' ? '⇧' : p.length === 1 ? p.toUpperCase() : p).join(''); }
const keyOf = a => keyLabel(KEYS[a]);
const keyOfTool = t => keyOf(Object.keys(TOOL_OF).find(a => TOOL_OF[a] === t));
function runAction(a, e){
  if (TOOL_OF[a]){ setTool(TOOL_OF[a]); return true; }
  if (a.startsWith('tab.') || a === 'files.refresh') {} else if (!E.map && a !== 'help' && a !== 'keys') return false;
  switch (a){
    case 'layer.up': case 'layer.down': { const L = E.map.layers; const i = L.findIndex(l => l.name === E.layer); const n = L[clamp(i + (a === 'layer.up' ? 1 : -1), 0, L.length - 1)]; if (n) selectLayer(n.name); return true; }
    case 'brush.rotate': case 'brush.rotateBack': { const dir = a === 'brush.rotate' ? 1 : -1;
      if (E.furnHeld) rotateHeld(dir); else if (E.tool === 'furn' && E.furnArmed) rotateArmed(dir); else if (E.tool === 'furn' && E.furnSel) rotateSelFurn(dir);
      else if (E.brush){ E.brush = transformBrush(E.brush, 'cw'); if (dir < 0) E.brush = transformBrush(transformBrush(E.brush, 'cw'), 'cw'); renderBrushBox(); renderInfo(); draw(); } return true; }
    case 'brush.flipH': case 'brush.flipV': if (E.brush){ E.brush = transformBrush(E.brush, a === 'brush.flipH' ? 'flipH' : 'flipV'); renderBrushBox(); renderInfo(); draw(); } return true;
    case 'eraser.smaller': E.eraser = Math.max(1, E.eraser - 1); renderHud(); draw(); return true;
    case 'eraser.bigger': E.eraser = Math.min(16, E.eraser + 1); renderHud(); draw(); return true;
    case 'zoom.fit': fitView(); draw(); drawMini(); return true;
    case 'zoom.100': setZoom(1); return true;
    case 'zoom.in': zoomAt(viewW() / 2, viewH() / 2, 1.25); return true;
    case 'zoom.out': zoomAt(viewW() / 2, viewH() / 2, 0.8); return true;
    case 'help': showHelp(); return true;
    case 'tab.next': case 'tab.prev': if (TABS.length > 1) switchTab((TAB + (a === 'tab.next' ? 1 : -1) + TABS.length) % TABS.length); return true;
    case 'files.refresh': refreshFiles(); return true;
    case 'scene.play': case 'scene.back': case 'scene.fwd': if (E.tool !== 'scene' || !curScene()) return false; sceneTransport(a.slice(6)); return true;
    case 'keys': keysDialog(); return true;
  }
  if (a.startsWith('view.')){ toggleView(a.slice(5)); return true; }
  return false;
}
function keysDialog(){
  let wait = null;
  const body = () => { const groups = {}; for (const [a, [l, , g]] of Object.entries(ACTIONS)) (groups[g] ||= []).push([a, l]);
    return Object.entries(groups).map(([g, list]) => `<h3>${g}</h3>${list.map(([a, l]) => `<div class="row" style="padding:2px 0;border-bottom:1px dashed var(--line)"><span class="grow">${esc(l)}</span><button class="btn sm ${wait === a ? 'on' : ''}" data-bind="${a}" style="min-width:72px;justify-content:center">${wait === a ? 'press a key…' : `<kbd>${esc(keyOf(a))}</kbd>`}</button>${KEYS[a] !== ACTIONS[a][1] ? `<button class="btn sm ghost" data-def="${a}" title="Back to ${esc(keyLabel(ACTIONS[a][1]))}">↺</button>` : '<span style="width:26px"></span>'}</div>`).join('')}`).join(''); };
  modal(`<h2>Key bindings</h2><div class="note">Click a key, then press the new one (letters, digits or symbols; Shift+letter works too). Esc cancels, Backspace clears. A key already in use moves over and the other action is left unbound. Ctrl shortcuts (save, undo, copy…), Space (pan) and Alt+click (eyedropper) are fixed.</div><div id="kbBody" style="columns:2;column-gap:22px"></div>
    <div class="foot"><button class="btn" data-reset>Reset all</button><button class="btn pri" data-x>Done</button></div>`, {wide: true, onOpen: d => {
    const render = () => { $('#kbBody', d).innerHTML = body(); $$('#kbBody > *', d).forEach(x => x.style.breakInside = 'avoid');
      $$('[data-bind]', d).forEach(b => b.onclick = () => { wait = b.dataset.bind; render(); });
      $$('[data-def]', d).forEach(b => b.onclick = () => { setKey(b.dataset.def, ACTIONS[b.dataset.def][1]); render(); }); };
    const setKey = (a, k) => { for (const [o, ok] of Object.entries(KEYS)) if (o !== a && ok === k) KEYS[o] = ''; KEYS[a] = k; const save = {}; for (const [x, kx] of Object.entries(KEYS)) if (kx !== ACTIONS[x][1]) save[x] = kx; setPref('keys', save); loadKeys(); };
    const onk = e => { if (!wait || !d.open){ if (!d.open) window.removeEventListener('keydown', onk, true); return; } e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape'){ wait = null; render(); return; }
      if (e.key === 'Backspace' || e.key === 'Delete'){ setKey(wait, ''); wait = null; render(); return; } const k = keyDesc(e); if (!k || e.ctrlKey || e.metaKey || e.altKey || k === 'space') return; setKey(wait, k); wait = null; render(); };
    window.addEventListener('keydown', onk, true); d.addEventListener('close', () => window.removeEventListener('keydown', onk, true), {once: true});
    $('[data-reset]', d).onclick = () => { setPref('keys', {}); loadKeys(); render(); }; $('[data-x]', d).onclick = () => closeModal();
    render(); }});
}
loadKeys();

/* ---------- fill preview: the area the fill tool would paint ---------- */
let FILLC = null;
function fillRegion(x, y){
  const m = E.map, L = activeLayer(); if (!L || !inMap(x, y)) return null;
  const key = `${x},${y},${E.layer},${m.ver}`; if (FILLC && FILLC.key === key) return FILLC;
  const target = L.data[y * m.W + x]; const mask = new Uint8Array(m.W * m.H); const stack = [y * m.W + x]; let n = 0, x0 = x, y0 = y, x1 = x, y1 = y;
  while (stack.length){ const i = stack.pop(); if (mask[i] || L.data[i] !== target) continue; mask[i] = 1; n++; const cx = i % m.W, cy = (i - cx) / m.W;
    if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
    if (cx > 0) stack.push(i - 1); if (cx < m.W - 1) stack.push(i + 1); if (cy > 0) stack.push(i - m.W); if (cy < m.H - 1) stack.push(i + m.W); }
  FILLC = {key, mask, n, target, ox: x, oy: y, box: {x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1}}; return FILLC;
}
function drawFillPreview(c, lw){
  const h = E.hover; if (!h || !E.brush) return; const R = fillRegion(h.x, h.y); if (!R) return; const m = E.map, b = E.brush;
  const cells = b.layers['*'] || Object.values(b.layers)[0];
  const vx0 = Math.max(R.box.x, Math.floor(E.cam.x / TILE)), vy0 = Math.max(R.box.y, Math.floor(E.cam.y / TILE));
  const vx1 = Math.min(R.box.x + R.box.w - 1, Math.ceil((E.cam.x + viewW() / E.cam.z) / TILE)), vy1 = Math.min(R.box.y + R.box.h - 1, Math.ceil((E.cam.y + viewH() / E.cam.z) / TILE));
  c.globalAlpha = .6;
  for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++){ if (!R.mask[y * m.W + x]) continue;
    const cell = cells[(((y - R.oy) % b.h) + b.h) % b.h * b.w + (((x - R.ox) % b.w) + b.w) % b.w]; if (!cell) continue; const img = imgSync(cell.file); if (!img) continue;
    drawTileTo(c, {img, columns: Math.floor(img.width / 16), tw: 16, th: 16, ih: img.height}, cell.local, cell.flags, x * TILE, y * TILE, TILE); }
  c.globalAlpha = 1; c.fillStyle = 'rgba(124,140,255,.18)';
  for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++) if (R.mask[y * m.W + x]) c.fillRect(x * TILE, y * TILE, TILE, TILE);
  c.strokeStyle = 'rgba(152,165,255,.8)'; c.lineWidth = 1.2 * lw; c.beginPath(); // outline of the region
  for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++){ if (!R.mask[y * m.W + x]) continue; const at = (xx, yy) => xx >= 0 && yy >= 0 && xx < m.W && yy < m.H && R.mask[yy * m.W + xx];
    if (!at(x, y - 1)){ c.moveTo(x * TILE, y * TILE); c.lineTo((x + 1) * TILE, y * TILE); } if (!at(x, y + 1)){ c.moveTo(x * TILE, (y + 1) * TILE); c.lineTo((x + 1) * TILE, (y + 1) * TILE); }
    if (!at(x - 1, y)){ c.moveTo(x * TILE, y * TILE); c.lineTo(x * TILE, (y + 1) * TILE); } if (!at(x + 1, y)){ c.moveTo((x + 1) * TILE, y * TILE); c.lineTo((x + 1) * TILE, (y + 1) * TILE); } }
  c.stroke();
}

/* ---------- the info box under the tools ---------- */
let INFO_Q = false;
function renderInfo(){ if (INFO_Q) return; INFO_Q = true; requestAnimationFrame(() => { INFO_Q = false; renderInfoNow(); }); }
function tileDesc(L, x, y){ if (!L || !inMap(x, y)) return null; const g = L.data[y * E.map.W + x]; const ts = tsFor(E.map, g); if (!ts) return null; return {ts, local: (g & GMASK) - ts.firstgid, flags: g & (FH | FV | FD), g, sheet: stripExt(baseName(ts.image)) || ts.name}; }
function tileCanvas(ts, local, flags, s = 32){ const c = document.createElement('canvas'); c.width = s; c.height = s; c.className = 'brushPrev'; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; drawTileTo(g, ts, local, flags, 0, 0, s); return c; }
function renderInfoNow(){
  const box = $('#hudInfo'); if (!box || !E.map) return; const m = E.map, h = E.hover && inMap(E.hover.x, E.hover.y) ? E.hover : null; const L = activeLayer();
  const html = []; let pic = null; const at = h ? `<span class="dim">at ${h.x}, ${h.y}</span>` : '';
  const flagTxt = f => f ? [f & FD ? 'rotated' : '', f & FH ? 'flipped ↔' : '', f & FV ? 'flipped ↕' : ''].filter(Boolean).join(', ') : '';
  const brushInfo = () => { const b = E.brush; if (!b){ html.push('<span class="dim">No brush yet — drag on the palette, or use the eyedropper.</span>'); return; }
    pic = brushCanvas(b, 64); const cells = Object.values(b.layers).flat().filter(Boolean); const sheets = [...new Set(cells.map(c => stripExt(c.file.name)))];
    const ids = cells.slice(0, 12).map(c => '#' + c.local + (c.flags ? '↻' : '')).join(' ') + (cells.length > 12 ? ` … (${cells.length})` : '');
    html.push(`<b>${b.w}×${b.h}</b> from ${sheets.map(esc).join(', ') || 'no tiles'}${b.furniture ? ` + 🪑 ${b.furniture.length} furniture` : ''}`, `<span class="small mut">${ids}</span>`, `<span class="small">Paints on: <b>${Object.keys(b.layers).map(l => l === '*' ? esc(E.layer) : esc(l)).join(', ')}</b></span>`); };
  switch (E.tool){
    case 'brush': case 'rect':
      brushInfo(); if (E.tool === 'rect' && E.rectStart && h){ const r = normRect(E.rectStart, h); html.push(`Rectangle <b>${r.w}×${r.h}</b> = ${r.w * r.h} tiles`); } else if (h) html.push(at); break;
    case 'fill': brushInfo(); if (h && E.brush){ const R = fillRegion(h.x, h.y); const d = tileDesc(L, h.x, h.y);
      html.push(`Fills <b>${R.n.toLocaleString()}</b> tile${R.n === 1 ? '' : 's'} of ${d ? `${esc(d.sheet)} #${d.local}` : 'empty'} on ${esc(E.layer)} ${at}`); } break;
    case 'erase': html.push(`Erasing <b>${E.eraser}×${E.eraser}</b> on <b>${esc(E.layer)}</b> <span class="dim">(${keyOf('eraser.smaller')} / ${keyOf('eraser.bigger')} to resize)</span>`); if (h){ const d = tileDesc(L, h.x, h.y); html.push(d ? `Under the cursor: ${esc(d.sheet)} #${d.local} ${at}` : `Empty ${at}`); if (d) pic = tileCanvas(d.ts, d.local, d.flags); } break;
    case 'pick': { if (E.rectStart && h){ const r = normRect(E.rectStart, h); html.push(`Picking <b>${r.w}×${r.h}</b> from ${E.drag && E.drag.shift ? '<b>every layer</b>' : '<b>' + esc(E.layer) + '</b>'}`); break; }
      html.push(`Click picks from <b>${esc(E.layer)}</b>; drag picks an area (Shift = every layer).`);
      if (h){ const d = tileDesc(L, h.x, h.y); if (d){ pic = tileCanvas(d.ts, d.local, d.flags); html.push(`${esc(d.sheet)} <b>#${d.local}</b> ${flagTxt(d.flags)} ${at}`); }
        else { const top = [...m.layers].reverse().find(l => l.visible && tileDesc(l, h.x, h.y)); html.push(`Nothing on ${esc(E.layer)} ${at}${top ? ` — top tile is on <b>${esc(top.name)}</b>` : ''}`); } } break; }
    case 'select': {
      const hw = h && E.view.warps && !E.rectStart && warpAt(h); if (hw) html.push(`🚪 Warp to <b>${esc(hw.to)}</b> ${hw.tx}, ${hw.ty} — <b>Ctrl+click</b> to open it`);
      const s = E.rectStart && h ? normRect(E.rectStart, h) : E.sel; if (!s){ html.push(E.view.warps ? 'Drag to select an area. Ctrl+click a warp to open its map.' : 'Drag to select an area.'); break; }
      let filled = 0, withProps = 0, walk = 0, block = 0, water = 0; const distinct = new Set(); const w = walkGrid();
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++){ if (!inMap(x, y)) continue; const i = y * m.W + x; const g = L ? L.data[i] : 0; if (g & GMASK){ filled++; distinct.add(g); }
        if (Object.keys(m.tdata).some(ln => { const o = m.tdata[ln].get(i); return o && Object.keys(o).length; })) withProps++;
        const k = w[i]; if (k === WK.WALK) walk++; else if (k === WK.WATER) water++; else if (k !== WK.VOID) block++; }
      const furn = m.furniture.filter(f => f.x >= s.x && f.y >= s.y && f.x < s.x + s.w && f.y < s.y + s.h).length;
      const used = m.layers.filter(l => { for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) if (inMap(x, y) && (l.data[y * m.W + x] & GMASK)) return true; return false; }).map(l => l.name);
      html.push(`<b>${s.w}×${s.h}</b> at ${s.x}, ${s.y} · ${s.w * s.h} tiles`, `${esc(E.layer)}: ${filled} filled, ${distinct.size} different tile${distinct.size === 1 ? '' : 's'}`,
        `<span class="small">🚶 ${walk} walkable · ⛔ ${block} blocked${water ? ` · 💧 ${water} water` : ''}${withProps ? ` · ${withProps} with properties` : ''}${furn ? ` · 🪑 ${furn}` : ''}</span>`, `<span class="small mut">Layers with tiles: ${used.map(esc).join(', ') || 'none'}</span>`);
      if (E.sel && !E.rectStart){ const b = captureRect(E.sel, E.selAll); if (b) pic = brushCanvas(b, 64); } break; }
    case 'furn': { if (E.furnHeld){ const H = E.furnHeld, d = furnDef(H.f.id); pic = furnIcon(d, 64); html.push(`✋ Holding <b>${esc(d.name)}</b> — click to put it down`, `${keyOf('brush.rotate')} rotates (now ${H.f.rot || 0}) · Esc puts it back`); if (h) html.push(furnFits({...H.f, x: h.x - H.ox, y: h.y - H.oy}) ? `<span style="color:var(--ok)">Fits</span> ${at}` : `<span style="color:var(--bad)">Blocked here</span> ${at}`); break; }
      const f = E.furnArmed || (E.furnSel && furnDef(E.furnSel.id)); if (!f){ html.push('Pick furniture on the Furniture tab, or click placed furniture to select it.'); break; }
      const g = furnGeom(E.furnArmed ? {id: f.id, x: 0, y: 0, rot: E.furnRot} : E.furnSel); pic = furnIcon(f, 64);
      html.push(`<b>${esc(f.name)}</b> <span class="pill">${esc(f.type)}</span>`, `Rotation ${E.furnArmed ? E.furnRot : E.furnSel.rot || 0} of ${f.rot} · footprint ${g.bw}×${g.bh} · sprite ${g.rect.w}×${g.rect.h}`, `<span class="small mut">${esc(f.id)} · ${esc(f.pack)}</span>`);
      if (E.furnArmed && h) html.push(furnFits({id: f.id, x: h.x, y: h.y, rot: E.furnRot}) ? `<span style="color:var(--ok)">Fits</span> ${at}` : `<span style="color:var(--bad)">Blocked here</span> ${at}`); break; }
    case 'inspect': if (!h){ html.push('Click a tile to edit its properties.'); break; }
      html.push(`Tile ${h.x}, ${h.y}`); for (const l of [...m.layers].reverse()){ const d = tileDesc(l, h.x, h.y); const o = tdataAt(m, l.name, h.x, h.y); if (!d && !o) continue;
        html.push(`<span class="small"><b>${esc(l.name)}</b>: ${d ? `${esc(d.sheet)} #${d.local}` : '—'}${o && Object.keys(o).length ? ' · ' + Object.entries(o).map(([k, v]) => `${esc(k)}=${esc(v)}`).join(', ') : ''}</span>`); } break;
    case 'light': { const ls = mapLights(m); const sel = ls.find(l => l.i === LT.sel); html.push(`💡 Click a tile to add a <b>${esc((LIGHT_TYPES[LT.type] || ['?'])[0])}</b> light (type ${LT.type}) · drag a light to move it · right-click to change or remove`);
      if (sel) html.push(`Selected: ${sel.x}, ${sel.y} — ${esc((LIGHT_TYPES[sel.t] || ['unknown'])[0])} <span class="dim">(Del removes)</span>`); html.push(`<span class="small mut">${ls.length} light${ls.length === 1 ? '' : 's'} on this map · ${esc(ambientOf(m).why)}</span>`); break; }
    case 'junimo': { const js = m.junimos || []; html.push(`🗑 Click a tile to place a Trash Junimo · click one to select · drag to move · <b>Shift+click</b> adds a path point to the selected one`);
      if (JSEL && js.includes(JSEL)) html.push(`Selected: ${JSEL.x}, ${JSEL.y}${JSEL.hat ? ' · hat' : ''}${JSEL.glasses ? ' · glasses' : ''}${JSEL.carry >= 0 ? ' · carrying item ' + JSEL.carry : ''} · ${(JSEL.path || []).length} path point(s) <span class="dim">(Del removes)</span>`);
      html.push(`<span class="small mut">${js.length} Junimo${js.length === 1 ? '' : 's'} on this map${E.view.anim ? '' : ' · turn on Anim (N) to see them move'}</span>`); break; }
    case 'scene': html.push(SC.actor ? `Actor <b>${esc(SC.actor)}</b> — Shift+click to walk, Ctrl+click to face` : 'Click an actor to select it; drag to place it.'); break;
  }
  if (h && /^paths$/i.test(E.layer)){ const pi = pathsInfoAt(h.x, h.y); if (pi) html.push(`<span style="color:var(--gold)">🌱 Paths ${pi.i}: <b>${esc(pi.info[0])}</b> — ${esc(pi.info[1])}</span>`); }
  box.innerHTML = ''; box.style.display = html.length || pic ? '' : 'none';
  const row = document.createElement('div'); row.className = 'row'; row.style.alignItems = 'flex-start'; row.style.flexWrap = 'nowrap';
  if (pic){ pic.style.maxWidth = '64px'; pic.style.maxHeight = '64px'; pic.classList.add('brushPrev'); row.appendChild(pic); }
  const t = document.createElement('div'); t.className = 'col'; t.style.gap = '2px'; t.innerHTML = html.map(x => `<div>${x}</div>`).join(''); row.appendChild(t); box.appendChild(row);
}
