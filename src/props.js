/* ================================================================ map properties explained, Map tab, music, lighting preview, layers */
const WIKI = 'https://stardewvalleywiki.com/Modding:Maps';
const LIGHT_TYPES = {1: ['Lantern', 'lantern'], 2: ['Window', 'windowLight'], 4: ['Sconce', 'sconceLight'], 5: ['Cauldron (green)', 'greenLight'], 6: ['Indoor window', 'indoorWindowLight'], 7: ['Projector', 'projectorLight'], 8: ['Fish tank', 'fishTankLight'], 9: ['Winter tree lights', 'treeLights'], 10: ['Pinpoint', 'pinpointLight']};
/* fmt = what goes in the value; grp = how many words make one entry (for the decoded table) */
const PROP_HELP = {
  AmbientLight: {fmt: '<r> <g> <b>', ex: '100 100 45', desc: 'How dark the location is, and its tint. Each number (0–255) is how much of that colour is taken away from everything: 0 0 0 is fully lit, 110 110 110 is a dim room, 100 100 45 a warm cellar (blue is kept, so it looks yellow), 0 180 180 the red darkroom. 255 255 255 is special: lighting is turned off (fully bright, like the greenhouse). Light sources (Light) cut through it. Turn on 💡 Light to see it.'},
  Light: {fmt: '<x> <y> <type> …', ex: '6 4 2  12 4 2', grp: 3, cols: ['x', 'y', 'type'], xy: [0, 1], desc: 'Light sources, three numbers each: the tile and the kind of glow. Types: 1 lantern, 2 window, 4 sconce, 5 cauldron (green), 6 indoor window, 7 projector, 8 fish tank, 9 winter tree lights, 10 pinpoint. They only show where the location is dark (AmbientLight, or outdoors at night).'},
  DayTiles: {fmt: '<layer> <x> <y> <tile> …', ex: 'Front 6 1 256', grp: 4, cols: ['layer', 'x', 'y', 'tile'], xy: [1, 2], desc: 'Tiles the game puts back each morning, four words each: layer, tile position, and the tile number in the sheet that tile already uses. Paired with NightTiles: e.g. a window that is lit by daylight in the day and dark (or lamp-lit) at night.'},
  NightTiles: {fmt: '<layer> <x> <y> <tile> …', ex: 'Front 6 1 1253', grp: 4, cols: ['layer', 'x', 'y', 'tile'], xy: [1, 2], desc: 'Tiles swapped in when it gets dark (same four-word format as DayTiles). Typically windows, lamps and signs that light up at night. 💡 Light shows them.'},
  Warp: {fmt: '<x> <y> <location> <toX> <toY> …', ex: '-1 30 Town 79 54', grp: 5, cols: ['x', 'y', 'to', 'toX', 'toY'], xy: [0, 1], desc: 'Edge warps, five words each: stepping on tile x,y (often just off the map edge, like -1 or the width) sends the player to that location and tile. Edit them in the Warps section.'},
  NPCWarp: {fmt: '<x> <y> <location> <toX> <toY> …', grp: 5, cols: ['x', 'y', 'to', 'toX', 'toY'], xy: [0, 1], desc: 'Warps only NPCs use when they work out their routes. Same format as Warp.'},
  Doors: {fmt: '<x> <y> <sheet id> <tile> …', ex: '13 11 1 120', grp: 4, cols: ['x', 'y', 'sheet', 'tile'], xy: [0, 1], desc: 'Doors that swing open as someone walks through, four words each: the door\'s tile, the tilesheet ID (the "name" of a sheet on this map, e.g. 1) and the tile number of the closed door on the Buildings layer.'},
  Music: {fmt: '<track id>', ex: 'springtown', desc: 'The background music. Since 1.6 the game prefers the Music fields in Data/Locations; this property still works for maps without them. none = silence.'},
  Outdoors: {fmt: 'T or F', ex: 'T', desc: 'T makes it an outdoor location: weather, day/night darkening, seasonal tilesheets, trees and crops behave as outside.'},
  ViewportFollowPlayer: {fmt: 'T', desc: 'The camera always follows the player, even on a map smaller than the screen.'},
  Trees: {fmt: '<x> <y> <type> …', grp: 3, cols: ['x', 'y', 'type'], xy: [0, 1], desc: 'Wild trees planted when the location is created: tile and tree type (1 oak, 2 maple, 3 pine, 6 palm, 7 mushroom, 8 mahogany).'},
  BrookSounds: {fmt: '<x> <y> <type> …', grp: 3, cols: ['x', 'y', 'type'], xy: [0, 1], desc: 'Ambient water sounds placed at tiles (type 0 is a babbling brook).'},
  LocationContext: {fmt: '<context id>', ex: 'Island', desc: 'Which location context (Data/LocationContexts) it belongs to — its weather, seasons and pass-out rules. Usually set in Data/Locations instead.'},
  CanCaskHere: {fmt: 'T', desc: 'Casks can be used here (normally only in cellars).'},
  ForceAllowTreePlanting: {fmt: 'T', desc: 'Fruit and wild trees can be planted here even though it isn\'t a farm.'},
  IsFarm: {fmt: 'T', desc: 'Old (before 1.6): marks the map as a farm. Use Data/Locations now.'},
  IsGreenhouse: {fmt: 'T', desc: 'Old (before 1.6): crops ignore seasons. Use Data/Locations now.'},
  NoFurniture: {fmt: 'T', desc: 'Furniture can\'t be placed here.'},
  BackgroundColor: {fmt: '<r> <g> <b>', desc: 'The colour drawn behind the map where there are no tiles (SMAPI).'},
  TouchAction: {tile: true, fmt: '<action> …', ex: 'Warp Town 10 5', desc: 'Runs when the player steps on the tile (Back layer): Warp <location> <x> <y>, MagicWarp, Door, Sleep, PoolEntrance, ChangeIntoSwimsuit… '},
  Action: {tile: true, fmt: '<action> …', ex: 'Warp 10 5 Town', desc: 'Runs when the player clicks the tile (Buildings layer): Warp <x> <y> <location>, LockedDoorWarp, Message "<key>", Garbage <id>, Shop, Mailbox, Letter… '},
  Passable: {tile: true, fmt: 'T / F', desc: 'On Back: F makes the floor unwalkable. On Buildings: any value lets the player walk through that tile.'},
  Water: {tile: true, fmt: 'T', desc: 'The tile is water (fishing, watering cans fill, the player can\'t walk on it).'},
  Diggable: {tile: true, fmt: 'T', desc: 'The hoe can till it; artifact spots and clay can appear.'},
  NoSpawn: {tile: true, fmt: 'All / Grass / Tree / True', desc: 'Stops things spawning on this tile: All (or True), only Grass, only Tree.'},
  Type: {tile: true, fmt: 'Dirt / Stone / Grass / Wood', desc: 'The ground material: footstep sounds, and whether it can be tilled.'},
  NPCBarrier: {tile: true, fmt: 'T', desc: 'NPCs won\'t path through this tile.'},
  Shadow: {tile: true, fmt: 'T', desc: 'The tile counts as shade (e.g. no shadows drawn twice).'},
  TemporaryBarrier: {tile: true, fmt: 'T', desc: 'Blocks walking until something removes it (used for event and quest barriers).'},
  Placeable: {tile: true, fmt: 'T', desc: 'Items can be placed on this Buildings tile anyway.'},
  Buildable: {tile: true, fmt: 'T', desc: 'Farm buildings can be built on this tile.'},
};
function propGuide(focus){
  const map = Object.entries(PROP_HELP).filter(([, h]) => !h.tile), tile = Object.entries(PROP_HELP).filter(([, h]) => h.tile);
  const row = ([k, h]) => `<dt id="pg-${k}">${k} <span class="dim" style="font-family:var(--font)">${esc(h.fmt)}</span></dt><dd>${esc(h.desc)}${h.ex ? ` Example: <code>${esc(h.ex)}</code>` : ''}</dd>`;
  modal(`<h2>Map and tile properties, explained</h2><div class="note">Map properties are set on the whole map (Map tab). Tile properties are set on single tiles (🔍 Inspect). The values are always text; lists are just words separated by spaces, read in groups. More detail on the wiki's <a href="${WIKI}" target="_blank" style="color:var(--acc2)">Modding:Maps</a> page.</div>
    <div class="guide" style="columns:2;column-gap:26px"><h3>Map properties</h3><dl>${map.map(row).join('')}</dl><h3>Tile properties</h3><dl>${tile.map(row).join('')}</dl></div>
    <div class="foot"><button class="btn pri" data-x>Close</button></div>`, {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(); $$('dt,dd', d).forEach(x => x.style.breakInside = 'avoid'); if (focus){ const el = $('#pg-' + CSS.escape(focus), d); if (el){ el.scrollIntoView({block: 'center'}); el.style.background = 'var(--accs)'; } } }});
}
const groupsOf = (v, n) => { const w = String(v || '').trim().split(/\s+/).filter(Boolean); const out = []; for (let i = 0; i + n - 1 < w.length; i += n) out.push(w.slice(i, i + n)); return out; };

/* ---------- music ---------- */
const MUSIC = {ids: new Set(['none']), files: new Map(), names: {}};
async function readMusic(){
  MUSIC.ids = new Set(['none']); MUSIC.files = new Map();
  const jf = fileAt('vanilla', 'Data/JukeboxTracks.json'); if (jf){ try { for (const [k, v] of Object.entries(parseLoose(await jf.text()) || {})){ if (k !== '_disabled_') MUSIC.ids.add(k); for (const a of (v && v.AlternativeTrackIds) || []) MUSIC.ids.add(a); } } catch(e){} }
  const lf = fileAt('vanilla', 'Data/Locations.json'); if (lf){ try { for (const v of Object.values(parseLoose(await lf.text()) || {})){ if (v && v.MusicDefault) MUSIC.ids.add(v.MusicDefault); for (const m of (v && v.Music) || []) if (m && m.Track) MUSIC.ids.add(m.Track); } } catch(e){} }
  for (const [id, f] of CP.audio || []){ MUSIC.ids.add(id); MUSIC.files.set(id, f); }
  for (const f of AS.files.values()) if (f.kind === 'work' && /\.(ogg|wav|mp3)$/i.test(f.rel)) { const id = stripExt(f.name); MUSIC.ids.add(id); if (!MUSIC.files.has(id)) MUSIC.files.set(id, f); }
}
let AUDIO = null;
async function playMusic(id){ stopMusic(); const f = MUSIC.files.get(id); if (!f){ toast(`No audio file for <b>${esc(id)}</b>. Game tracks are packed inside the game's sound banks; to hear them here, extract them and put them in your workspace's <code>music</code> folder named by track id (e.g. <code>springtown.ogg</code>).`, '', 8000); return false; }
  try { AUDIO = new Audio(URL.createObjectURL(await f.getFile())); AUDIO.loop = true; AUDIO.volume = pref('musicVol', .6); await AUDIO.play(); AUDIO._id = id; renderMapProps(); return true; } catch(e){ toast('Could not play it: ' + esc(e.message), 'bad'); return false; } }
function stopMusic(){ if (AUDIO){ AUDIO.pause(); URL.revokeObjectURL(AUDIO.src); AUDIO = null; } }
function musicSelectHTML(cur){ const ids = [...MUSIC.ids].sort((a, b) => a.localeCompare(b)); if (cur && !MUSIC.ids.has(cur)) ids.unshift(cur);
  const has = ids.filter(i => MUSIC.files.has(i)), no = ids.filter(i => !MUSIC.files.has(i));
  return `<select data-combo id="mpMusic" class="grow">${has.length ? `<optgroup label="Playable here">${has.map(i => `<option ${i === cur ? 'selected' : ''}>${esc(i)}</option>`).join('')}</optgroup>` : ''}<optgroup label="Game tracks">${no.map(i => `<option ${i === cur ? 'selected' : ''}>${esc(i)}</option>`).join('')}</optgroup></select>`; }

/* ---------- lighting preview (💡) ---------- */
const LIGHTTEX = {};
function ambientOf(m){
  const v = mapProp(m, 'AmbientLight'); const outdoors = /^t/i.test(mapProp(m, 'Outdoors') || '');
  if (v){ const a = v.trim().split(/\s+/).map(Number); if (a.length >= 3 && a.every(n => !isNaN(n))){ if (a[0] >= 255 && a[1] >= 255 && a[2] >= 255) return {rgb: null, why: 'AmbientLight 255 255 255 turns lighting off'}; return {rgb: a.slice(0, 3), why: 'AmbientLight ' + v}; } }
  if (outdoors) return {rgb: [150, 150, 30], why: 'Outdoors at night (approximate)', night: true};
  return {rgb: null, why: 'no AmbientLight, so it\'s drawn fully lit — only NightTiles change'};
}
function nightOverrides(m){ // NightTiles as {layer: Map(index -> gid)}, with the tile's own sheet
  if (m._night && m._night.ver === m.ver) return m._night.ov; const ov = {};
  for (const [ln, x, y, t] of groupsOf(mapProp(m, 'NightTiles'), 4)){ const L = m.layers.find(l => l.name === ln); if (!L || !inMapM(m, +x, +y)) continue; const i = +y * m.W + +x; const ts = tsFor(m, L.data[i]) || m.tilesets[0]; if (!ts) continue; (ov[ln] ||= new Map()).set(i, ts.firstgid + +t); }
  m._night = {ver: m.ver, ov}; return ov;
}
/* The game's light textures hold the colour they take away from the darkness, so a window texture is blue and lights orange,
   the cauldron's is magenta and lights green, and the projector's is black and lights white. White textures (sconce, fish tank,
   pinpoint, tree lights) are meant to be coloured by code; here they light white. */
function lightGlow(img){
  const o = new OffscreenCanvas(img.width, img.height); const g = o.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, img.width, img.height); const p = d.data;
  let s = 0, n = 0; for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 128){ s += p[i] + p[i + 1] + p[i + 2]; n++; }
  const white = n && s / n / 3 > 235;
  if (!white) for (let i = 0; i < p.length; i += 4){ p[i] = 255 - p[i]; p[i + 1] = 255 - p[i + 1]; p[i + 2] = 255 - p[i + 2]; }
  g.putImageData(d, 0, 0); return o;
}
function drawLighting(c){
  const m = E.map; const A = ambientOf(m); if (!A.rgb) return;
  const key = m.ver + '|' + A.rgb.join(','); const R = 4; // lightmap at a quarter of the map's pixels
  if (!m._lm || m._lm.key !== key){
    const o = new OffscreenCanvas(Math.max(1, Math.ceil(m.W * 16 / R)), Math.max(1, Math.ceil(m.H * 16 / R))); const g = o.getContext('2d');
    g.fillStyle = `rgb(${255 - A.rgb[0]},${255 - A.rgb[1]},${255 - A.rgb[2]})`; g.fillRect(0, 0, o.width, o.height); g.globalCompositeOperation = 'lighter'; let pending = false;
    for (const [x, y, t] of [...groupsOf(mapProp(m, 'Light'), 3), ...pathsLights(m)]){ const L = LIGHT_TYPES[+t]; if (!L) continue; const img = LIGHTTEX[L[1]];
      if (img === undefined){ LIGHTTEX[L[1]] = null; const f = fileAt('vanilla', 'LooseSprites/Lighting/' + L[1] + '.png'); if (f){ imgOf(f).then(b => { LIGHTTEX[L[1]] = b ? lightGlow(b) : null; m._lm = null; draw(); }); pending = true; continue; } }
      if (!img){ const cx = (+x * 16 + 8) / R, cy = (+y * 16 + 8) / R, r = 40 / R; const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2); continue; }
      const w = img.width / 4 / R, h = img.height / 4 / R; g.drawImage(img, (+x * 16 + 8) / R - w / 2, (+y * 16 + 8) / R - h / 2, w, h); }
    m._lm = pending ? null : {key, cv: o}; if (pending) return;
  }
  c.save(); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true; c.drawImage(m._lm.cv, 0, 0, m.W * 16, m.H * 16); c.restore();
}

/* ---------- the Map tab ---------- */
const MSEC = pref('mapSecs', {notes: true, props: true, warps: true, map: false});
function sec(id, title, body, extra = ''){ return `<details class="sec" data-sec="${id}" ${MSEC[id] ? 'open' : ''}><summary>${title}<span class="grow"></span>${extra}</summary><div class="in">${body}</div></details>`; }
const MAP_PROP_PRESETS = {Outdoors: 'T', Music: 'none', AmbientLight: '110 110 110', Light: '', DayTiles: '', NightTiles: '', Doors: '', ViewportFollowPlayer: 'T', Trees: '', BrookSounds: '', NPCWarp: '', LocationContext: 'Default', CanCaskHere: 'T', ForceAllowTreePlanting: 'T', NoFurniture: 'T', BackgroundColor: '0 0 0'};
function renderMapProps(){
  const p = $('#p-mapprops'); const m = E.map; if (!p) return; if (!m){ p.innerHTML = '<div class="mut">Open a map first.</div>'; return; }
  const props = m.props.filter(([k]) => k !== 'Warp'); const warps = mapWarps(m).filter(w => w.kind === 'edge'); const doors = mapWarps(m).filter(w => w.kind !== 'edge');
  const propRow = ([k, v], i) => { const h = PROP_HELP[k]; let valEl;
    if (k === 'Music') valEl = `<span class="row grow" style="flex-wrap:nowrap">${musicSelectHTML(v)}<button class="btn sm" id="mpPlay" title="Play / stop">${AUDIO && AUDIO._id === v ? '■' : '▶'}</button></span>`;
    else valEl = `<input value="${esc(v)}" data-i="${i}" data-k="v" class="grow" placeholder="${esc(h ? h.fmt : '')}">`;
    let dec = '';
    if (h && h.grp && v){ const gs = groupsOf(v, h.grp);
      dec = `<details ${pref('pd:' + k, false) ? 'open' : ''} data-pd="${esc(k)}"><summary class="small mut" style="cursor:pointer">${gs.length} entr${gs.length === 1 ? 'y' : 'ies'} — show as a table</summary><table class="ptab">${gs.map((e, j) => `<tr data-xy="${e[h.xy[0]]},${e[h.xy[1]]}" data-ent="${j}"><td>${j + 1}</td>${e.map((w, c) => `<td>${esc(w)}${k === 'Light' && c === 2 && LIGHT_TYPES[+w] ? ` <span class="dim">${esc(LIGHT_TYPES[+w][0])}</span>` : ''}</td>`).join('')}${/Tiles$/.test(k) ? `<td><canvas width="16" height="16" data-tp="${esc(e.join(' '))}"></canvas></td>` : ''}<td><button class="btn sm ghost" data-goxy title="Show on the map">👁</button><button class="btn sm ghost bad" data-rment title="Remove this entry">✕</button></td></tr>`).join('')}</table>
        ${k === 'Light' ? '<button class="btn sm" data-addlight style="margin-top:3px">＋ Add a light (pick a tile)</button>' : /Tiles$/.test(k) ? '<button class="btn sm" data-addtile style="margin-top:3px" title="Pick a tile; uses the active layer and the brush\'s first tile">＋ Add from the brush (pick a tile)</button>' : ''}</details>`; }
    else if (h && h.grp && !v && (k === 'Light' || /Tiles$/.test(k))) dec = `<button class="btn sm" ${k === 'Light' ? 'data-addlight' : 'data-addtile'}>＋ Add (pick a tile)</button>`;
    return `<div class="prow" data-pk="${esc(k)}" data-pi="${i}"><div class="pk"><input value="${esc(k)}" data-i="${i}" data-k="k" style="width:34%;font-weight:600">${valEl}<button class="btn sm ghost" data-help title="What is this?">ⓘ</button><button class="btn sm ghost bad" data-rmp="${i}">✕</button></div>
      ${h ? `<div class="ph">${esc(h.desc.split('. ')[0])}.</div>` : '<div class="ph dim">Not a property this editor knows — it may come from a mod.</div>'}${dec}</div>`; };
  const A = ambientOf(m);
  p.innerHTML =
    sec('notes', 'Notes', `<textarea id="mpNotes" rows="3" placeholder="Anything to remember about this map (saved with it)">${esc(m.notes || '')}</textarea>`) +
    sec('props', `Properties <span class="dim">${props.length}</span>`, `<div class="row" style="margin-bottom:4px"><select id="mpAddSel" class="grow" data-combo><option value="">＋ Add a property…</option>${Object.keys(MAP_PROP_PRESETS).filter(k => mapProp(m, k) == null).map(k => `<option value="${k}">${k} — ${esc((PROP_HELP[k] || {}).desc ? PROP_HELP[k].desc.split('. ')[0] : '')}</option>`).join('')}<option value="*">Custom name…</option></select><button class="btn sm" id="mpGuide">📖 Guide</button></div>
      ${props.map((e) => propRow(e, m.props.indexOf(e))).join('') || '<div class="dim small">No properties.</div>'}
      <div class="note" style="margin-top:6px">💡 Light preview: <b>${esc(A.why)}</b>${E.view.light ? '' : ' — <a href="#" id="mpLightOn" style="color:var(--acc2)">turn it on</a>'}</div>`) +
    sec('warps', `Warps <span class="dim">${warps.length}</span>`, `<div class="row" style="margin-bottom:4px"><button class="btn sm" id="wpAdd" title="Click a tile on the map, then fill in where it goes">＋ Pick on map</button><span class="small dim">x y → location toX toY</span></div>
      <div id="wpList">${warps.map(w => `<div class="warp" data-w="${w.i}"><input type="number" value="${w.x}" data-k="x"><input type="number" value="${w.y}" data-k="y"><input value="${esc(w.to)}" data-k="to" list="locList"><input type="number" value="${w.tx}" data-k="tx"><input type="number" value="${w.ty}" data-k="ty"><button class="btn sm ghost" data-go title="Show">👁</button><button class="btn sm ghost bad" data-rm>✕</button></div>`).join('') || '<div class="dim small">No warps yet.</div>'}</div>
      ${doors.length ? `<div class="small mut" style="margin-top:6px">Door / touch warps (tile properties): ${doors.map(w => `<a href="#" data-goto="${w.x},${w.y}">${w.x},${w.y} → ${esc(w.to)}</a>`).join(' · ')}</div>` : ''}
      <datalist id="locList">${[...new Set(AS.maps.filter(x => x.kind !== 'mods' || x.loaded).map(x => x.name))].sort().map(n => `<option value="${esc(n)}">`).join('')}</datalist>`) +
    sec('map', 'Map', `<div class="form"><label>Name</label><input id="mpName" value="${esc(m.name)}"><label>Size</label><span class="row">${m.W} × ${m.H} tiles <button class="btn sm" id="mpResize">Resize…</button></span></div>`);
  $$('details.sec', p).forEach(d => d.ontoggle = () => { MSEC[d.dataset.sec] = d.open; setPref('mapSecs', MSEC); });
  $$('details[data-pd]', p).forEach(d => d.ontoggle = () => setPref('pd:' + d.dataset.pd, d.open));
  $('#mpNotes', p).onchange = e => { m.notes = e.target.value; markDirty(); };
  $('#mpName', p).onchange = e => { const v = e.target.value.trim().replace(/[^\w\- ]/g, ''); if (v){ m.name = v; markDirty(); } };
  $('#mpResize', p).onclick = resizeDialog; $('#mpGuide', p).onclick = () => propGuide();
  const lo = $('#mpLightOn', p); if (lo) lo.onclick = e => { e.preventDefault(); toggleView('light'); renderMapProps(); };
  // properties
  $$('.prow', p).forEach(row => { const i = +row.dataset.pi, k = row.dataset.pk;
    $$('input[data-k]', row).forEach(inp => inp.onchange = () => { structural('edit map property', () => { if (inp.dataset.k === 'k') m.props[i][0] = inp.value.trim(); else m.props[i][1] = inp.value; }); renderMapProps(); });
    $('[data-rmp]', row).onclick = () => { structural('remove map property', () => m.props.splice(i, 1)); renderMapProps(); };
    $('[data-help]', row).onclick = () => propGuide(k);
    const ms = $('#mpMusic', row); if (ms){ ms.onchange = () => { structural('music', () => m.props[i][1] = ms.value); if (AUDIO) playMusic(ms.value); renderMapProps(); };
      $('#mpPlay', row).onclick = () => { if (AUDIO && AUDIO._id === ms.value){ stopMusic(); renderMapProps(); } else playMusic(ms.value); }; }
    const h = PROP_HELP[k];
    $$('[data-goxy]', row).forEach(b => b.onclick = () => { const [x, y] = b.closest('tr').dataset.xy.split(',').map(Number); E.mark = {x, y}; centerOn(clamp(x, 0, m.W - 1), clamp(y, 0, m.H - 1), Math.max(E.cam.z, 2.5)); });
    $$('[data-rment]', row).forEach(b => b.onclick = () => { const j = +b.closest('tr').dataset.ent; const gs = groupsOf(m.props[i][1], h.grp); gs.splice(j, 1); structural('remove ' + k + ' entry', () => m.props[i][1] = gs.map(e => e.join(' ')).join(' ')); renderMapProps(); });
    $$('canvas[data-tp]', row).forEach(cvp => { const [ln, x, y, t] = cvp.dataset.tp.split(' '); const L = layerByName(ln); if (!L || !inMap(+x, +y)) return; const ts = tsFor(m, L.data[+y * m.W + +x]) || m.tilesets[0]; if (ts && ts.img){ const g = cvp.getContext('2d'); g.imageSmoothingEnabled = false; drawTileTo(g, ts, +t, 0, 0, 0, 16); } });
  });
  $$('[data-addlight]', p).forEach(b => b.onclick = async () => { const t = await modal(`<h2>Add a light</h2><div class="form"><label>Type</label><select id="ltT">${Object.entries(LIGHT_TYPES).map(([n, [l]]) => `<option value="${n}">${n} — ${esc(l)}</option>`).join('')}</select></div><div class="foot"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Pick the tile…</button></div>`, {onOpen: d => { $('[data-x]', d).onclick = () => closeModal(null); $('[data-ok]', d).onclick = () => closeModal($('#ltT', d).value); }});
    if (!t) return; E.pick = {label: 'Click where the light goes', cb: tt => { structural('add light', () => setMapProp(m, 'Light', ((mapProp(m, 'Light') || '') + ` ${tt.x} ${tt.y} ${t}`).trim())); if (!E.view.light) toggleView('light'); renderMapProps(); }}; renderHud(); });
  $$('[data-addtile]', p).forEach(b => b.onclick = () => { const k = b.closest('.prow').dataset.pk; const c = E.brush && Object.values(E.brush.layers)[0].find(Boolean); if (!c) return toast('Pick a tile into the brush first — it\'s the tile that will be swapped in', 'bad');
    E.pick = {label: `Click the tile to swap on ${E.layer} (${k})`, cb: tt => { const L = activeLayer(); const ts = tsFor(m, L.data[tt.y * m.W + tt.x]); if (ts && ts.file && ts.file.key !== c.file.key) toast(`Careful: the tile there is from ${esc(ts.name)} but the brush is from ${esc(stripExt(c.file.name))}; ${k} uses the sheet already on that tile.`, 'bad', 7000);
      structural('add ' + k, () => setMapProp(m, k, ((mapProp(m, k) || '') + ` ${E.layer} ${tt.x} ${tt.y} ${c.local}`).trim())); renderMapProps(); }}; renderHud(); });
  $('#mpAddSel', p).onchange = async e => { let k = e.target.value; if (!k) return; if (k === '*'){ k = await ask('Map property', {label: 'Name'}); if (!k) return renderMapProps(); }
    structural('add map property', () => m.props.push([k, MAP_PROP_PRESETS[k] ?? ''])); MSEC.props = true; renderMapProps(); };
  // warps
  $('#wpAdd', p).onclick = () => { E.pick = {label: 'Click the tile the player steps on to warp', cb: async t => {
    const to = await ask('Warp destination', {label: 'Location', placeholder: 'Town', note: `From tile ${t.x}, ${t.y}. Then set the arrival tile in the list.`}); if (!to) return;
    structural('add warp', () => setMapProp(m, 'Warp', ((mapProp(m, 'Warp') || '') + ` ${t.x} ${t.y} ${to.replace(/\s/g, '')} 0 0`).trim())); renderMapProps(); }}; renderHud(); };
  const rewriteWarps = list => setMapProp(m, 'Warp', list.map(w => `${w.x} ${w.y} ${w.to} ${w.tx} ${w.ty}`).join(' '));
  $$('#wpList .warp', p).forEach(row => { const i = +row.dataset.w;
    $$('input', row).forEach(inp => inp.onchange = () => { const list = mapWarps(m).filter(w => w.kind === 'edge'); const w = list.find(x => x.i === i); const k = inp.dataset.k; w[k] = k === 'to' ? inp.value.trim() : +inp.value; structural('edit warp', () => rewriteWarps(list)); });
    $('[data-rm]', row).onclick = () => { const list = mapWarps(m).filter(w => w.kind === 'edge' && w.i !== i); structural('remove warp', () => rewriteWarps(list)); renderMapProps(); };
    $('[data-go]', row).onclick = () => { const w = mapWarps(m).find(x => x.i === i && x.kind === 'edge'); E.mark = {x: w.x, y: w.y}; centerOn(clamp(w.x, 0, m.W - 1), clamp(w.y, 0, m.H - 1), Math.max(E.cam.z, 2)); }; });
  $$('[data-goto]', p).forEach(a => a.onclick = e => { e.preventDefault(); const [x, y] = a.dataset.goto.split(',').map(Number); centerOn(x, y, Math.max(E.cam.z, 2)); E.inspect = {x, y}; showRight('inspect'); });
}

/* ---------- Add layer ---------- */
const LAYER_INFO = [
  ['Back', 'The ground: grass, floors, paths, water. Every walkable tile needs one.'],
  ['Back2', 'Ground details drawn over Back: rugs, path edges, shadows, decals. Walkable.'],
  ['Back3', 'More ground details over Back2.'],
  ['Buildings', 'Solid things: walls, cliffs, fences, furniture bases, counters. Blocks walking unless the tile has Passable.'],
  ['Buildings2', 'Details over Buildings (drawn after it). Only the Buildings layer itself blocks walking.'],
  ['Paths', 'Invisible markers read when the location loads: tree, grass and bush spawns, light spots. Never drawn in game.'],
  ['Front', 'Drawn over the player: roof edges, tree tops, the top of walls and tall furniture, so you can walk behind them.'],
  ['Front2', 'More overhead details, drawn after Front.'],
  ['Front3', 'More overhead details, drawn after Front2.'],
  ['AlwaysFront', 'Always on top of everything, including the player at any position: high canopies, ceilings, overhead beams.'],
  ['AlwaysFront2', 'More always-on-top details.'],
];
async function addLayerDialog(){
  const m = E.map; if (!m) return;
  const n = await modal(`<h2>Add a layer</h2><div class="note">Layers are drawn in the game's order no matter where you add them: each one goes into its right place (Back2 straight after Back, and so on).</div>
    <div class="list">${LAYER_INFO.map(([n, d]) => { const has = !!layerByName(n); return `<div class="li" ${has ? 'style="opacity:.45"' : `data-n="${n}"`}><b style="width:110px;flex-shrink:0">${n}</b><span class="small mut" style="flex:1;white-space:normal">${esc(d)}</span>${has ? '<span class="pill">on the map</span>' : '<button class="btn sm">Add</button>'}</div>`; }).join('')}</div>
    <h3>Other name</h3><div class="row"><input id="alN" class="grow" placeholder="e.g. Back4, Front-1"><button class="btn" id="alAdd">Add</button></div>
    <div class="foot"><button class="btn" data-x>Close</button></div>`, {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(null); $$('[data-n]', d).forEach(el => el.onclick = () => closeModal(el.dataset.n)); $('#alAdd', d).onclick = () => closeModal($('#alN', d).value.trim() || null); }});
  if (!n) return; if (layerByName(n)) return toast('There is already a layer called ' + esc(n), 'bad');
  structural('add layer ' + n, () => { m.layers.push({name: n, data: new Uint32Array(m.W * m.H), visible: !/^paths$/i.test(n) || true, opacity: 1, props: {}, locked: false}); sortLayers(m); }); selectLayer(n);
}
