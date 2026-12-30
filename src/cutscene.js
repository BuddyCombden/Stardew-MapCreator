/* ================================================================ characters */
const TEMPLATES = {
  npc:    {label: 'Human NPC (like Abigail)', fw: 16, fh: 32, ms: 150, walk: {down: [0, 1, 2, 3], right: [4, 5, 6, 7], up: [8, 9, 10, 11], left: [12, 13, 14, 15]}, flipLeft: false},
  junimo: {label: 'Junimo (like the game\'s Junimos)', fw: 16, fh: 16, ms: 70, walk: {down: [0, 1, 2, 3, 4, 5, 6, 7], right: [16, 17, 18, 19, 20, 21, 22, 23], up: [32, 33, 34, 35, 36, 37, 38, 39], left: [16, 17, 18, 19, 20, 21, 22, 23]}, flipLeft: true},
  custom: {label: 'Custom frame layout', fw: 16, fh: 32, ms: 150, walk: {down: [0], right: [0], up: [0], left: [0]}, flipLeft: false},
};
function charDef(c){ const T = TEMPLATES[c.template] || TEMPLATES.npc; return {fw: c.fw || T.fw, fh: c.fh || T.fh, ms: c.ms || T.ms, walk: c.template === 'custom' ? (c.walk || T.walk) : T.walk, flipLeft: c.template === 'custom' ? !!c.flipLeft : T.flipLeft}; }
const SPRITE = new Map(); // composed frame cache
/* who draws an event actor: a character you made (by name or the name it stands in for), a game / mod NPC sheet, or a stand-in */
function actorLook(name){
  const n = String(name).toLowerCase();
  const mine = LIB.characters.find(c => c.name.toLowerCase() === n) || LIB.characters.find(c => (c.mapsTo || '').toLowerCase() === n);
  if (mine) return {kind: 'custom', c: mine, key: 'c:' + mine.id + ':' + (mine.v || 0)};
  if (n === 'farmer'){ const st = LIB.farmerStandIn; if (st) { const s = LIB.characters.find(c => c.id === st); if (s) return {kind: 'custom', c: s, key: 'c:' + s.id + ':' + (s.v || 0)}; const f = charFile(st); if (f) return {kind: 'npc', file: f, key: 'n:' + f.key}; } return {kind: 'farmer', key: 'farmer'}; }
  if (/^junimo/i.test(n)){ const f = charFile('Junimo'); if (f) return {kind: 'custom', c: {id: 'vj', template: 'junimo', base: f.key, tint: '#7fd06a', overlays: []}, key: 'vj'}; }
  const f = charFile(name); if (f) return {kind: 'npc', file: f, key: 'n:' + f.key};
  return {kind: 'unknown', key: 'u'};
}
function lookDef(look){ return look.kind === 'custom' ? charDef(look.c) : look.kind === 'npc' ? charDef({template: 'npc'}) : {fw: 16, fh: 32, ms: 150, walk: TEMPLATES.npc.walk}; }
function tinted(img, sx, sy, w, h, color){
  const o = new OffscreenCanvas(w, h); const g = o.getContext('2d'); g.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  if (color && color.toLowerCase() !== '#ffffff'){ g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in'; g.drawImage(img, sx, sy, w, h, 0, 0, w, h); }
  return o;
}
function frameCanvas(look, frame){ // the composed sprite frame, or null while images load
  const ck = look.key + '|' + frame; if (SPRITE.has(ck)) return SPRITE.get(ck);
  const D = lookDef(look); const layers = [];
  if (look.kind === 'npc') layers.push({file: look.file});
  else if (look.kind === 'custom'){ layers.push({file: AS.files.get(look.c.base), tint: look.c.tint}); for (const o of look.c.overlays || []) layers.push({file: AS.files.get(o.file), tint: o.tint, alpha: o.alpha ?? 1}); }
  else return null;
  const imgs = layers.map(l => imgSync(l.file)); if (imgs.some((im, i) => !im && layers[i].file)){ Promise.all(layers.map(l => imgOf(l.file))).then(() => { draw(); }); return null; }
  const o = new OffscreenCanvas(D.fw, D.fh); const g = o.getContext('2d');
  layers.forEach((l, i) => { const im = imgs[i]; if (!im) return; const cols = Math.max(1, Math.floor(im.width / D.fw)); const sx = (frame % cols) * D.fw, sy = Math.floor(frame / cols) * D.fh; if (sy >= im.height) return;
    g.globalAlpha = l.alpha ?? 1; g.drawImage(tinted(im, sx, sy, D.fw, D.fh, l.tint), 0, 0); });
  SPRITE.set(ck, o); return o;
}
function drawFarmerStandIn(c, x, y, dir, step){ // a simple farmer-shaped stand-in (the real farmer is drawn from many layered sheets)
  const px = x * 16, py = (y + 1) * 16 - 32; const bob = step % 2 ? 1 : 0;
  c.fillStyle = '#6b4226'; c.fillRect(px + 4, py + 4 + bob, 8, 5); c.fillStyle = '#f2c79b'; c.fillRect(px + 4, py + 8 + bob, 8, 7);
  c.fillStyle = '#3b6fb6'; c.fillRect(px + 3, py + 15 + bob, 10, 9); c.fillStyle = '#2b3a55'; c.fillRect(px + 4, py + 24, 3, 7 - bob); c.fillRect(px + 9, py + 24, 3, 7 + bob - 1);
  c.fillStyle = '#000'; if (dir !== 0){ const ex = dir === 1 ? [9] : dir === 3 ? [5] : [6, 9]; for (const e of ex) c.fillRect(px + e, py + 11 + bob, 1, 2); }
}
function drawActor(c, a, t){
  if (a.hidden) return; const look = actorLook(a.name); const D = lookDef(look);
  const offx = (a.ox || 0) / 4, offy = (a.oy || 0) / 4; const jump = a.jumpT != null ? Math.sin(clamp((t - a.jumpT) / 500, 0, 1) * Math.PI) * 8 * (a.jumpH || 1) : 0;
  let frame, flip = false; const dk = DIRS[a.dir ?? 2];
  if (a.anim){ const n = a.anim.frames.length; let k = Math.floor((t - a.anim.t0) / a.anim.ms); k = a.anim.loop ? k % n : Math.min(k, n - 1); frame = a.anim.frames[k]; flip = a.anim.flip; }
  else if (a.showFrame != null) frame = a.showFrame;
  else { const seq = D.walk[dk] || [0]; frame = a.moving ? seq[Math.floor(t / D.ms) % seq.length] : seq[0]; flip = dk === 'left' && D.flipLeft; }
  const px = a.x * 16 + 8 - D.fw / 2 + offx, py = (a.y + 1) * 16 - D.fh + offy - jump;
  if (look.kind === 'farmer'){ c.save(); c.translate(offx, offy - jump); drawFarmerStandIn(c, a.x, a.y, a.dir ?? 2, a.moving ? Math.floor(t / 150) : 0); c.restore(); }
  else { const fc = frameCanvas(look, frame);
    if (fc){ c.save(); if (flip){ c.translate(px + D.fw, py); c.scale(-1, 1); c.drawImage(fc, 0, 0); } else c.drawImage(fc, px, py); c.restore(); }
    else { c.fillStyle = 'rgba(224,123,196,.75)'; c.fillRect(a.x * 16 + 3, a.y * 16 - 8, 10, 22); } }
  if (!E.scene || !(E.scene.playing || E.scene.paused) || E.scene.showNames){ c.font = 'bold 5px sans-serif'; const w = c.measureText(a.name).width; c.fillStyle = '#000b'; c.fillRect(a.x * 16 + 8 - w / 2 - 1.5, (a.y + 1) * 16 + 1, w + 3, 6.5); c.fillStyle = a.sel ? '#e8c35a' : '#fff'; c.fillText(a.name, a.x * 16 + 8 - w / 2, (a.y + 1) * 16 + 6); }
  if (a.sel){ c.strokeStyle = '#e8c35a'; c.lineWidth = .8; c.strokeRect(a.x * 16 + .5, a.y * 16 + .5, 15, 15); }
  if (a.emote && t - a.emote.t0 < 1600){ const em = SCN_IMG.emotes; if (em){ const k = Math.floor((t - a.emote.t0) / 160) % 4; const fi = a.emote.id + k; const cols = Math.floor(em.width / 16); c.drawImage(em, (fi % cols) * 16, Math.floor(fi / cols) * 16, 16, 16, px + D.fw / 2 - 8, py - 16, 16, 16); } }
  if (a.say && t < a.say.until){ c.font = '6px sans-serif'; const w = Math.min(120, c.measureText(a.say.text).width + 6); c.fillStyle = '#fffe'; c.fillRect(a.x * 16 + 8 - w / 2, py - 12, w, 9); c.fillStyle = '#3a2410'; c.fillText(a.say.text.slice(0, 40), a.x * 16 + 8 - w / 2 + 3, py - 5.5); }
}
const SCN_IMG = {};
async function loadSceneArt(){ if (!SCN_IMG.emotes){ const f = fileAt('vanilla', 'TileSheets/emotes.png'); if (f) SCN_IMG.emotes = await imgOf(f); } }

/* ---------- Characters tab ---------- */
let CHSEL = null;
function renderCharsPanel(){
  const p = $('#p-chars'); if (!p) return; const c = LIB.characters.find(x => x.id === CHSEL);
  p.innerHTML = `<div id="junimoBox"></div><h3>Characters</h3><div class="note">Make a character from a <b>base</b> spritesheet plus any <b>overlay</b> sheets drawn on top (outfits, hats, accessories), laid out like an existing one — a human NPC (16×32, four rows: down, right, up, left) or a Junimo. Use its name in cutscenes, or let it <b>stand in</b> for an existing name.</div>
   <div class="row"><button class="btn pri" id="chNew">＋ New character</button><button class="btn" id="chVJ" title="A tinted Junimo from the game's sheet">＋ Junimo</button></div>
   <h3>Your characters</h3><div class="list">${LIB.characters.map(x => `<div class="li ${x.id === CHSEL ? 'on' : ''}" data-c="${x.id}"><canvas width="16" height="32" data-cp="${x.id}" style="width:16px;height:32px;image-rendering:pixelated"></canvas><span class="nm">${esc(x.name)}</span><span class="sub">${esc((TEMPLATES[x.template] || {}).label || '')}${x.mapsTo ? ' · as ' + esc(x.mapsTo) : ''}</span></div>`).join('') || '<div class="dim">None yet.</div>'}</div>
   ${c ? charEditorHTML(c) : ''}
   <h3>Farmer in previews</h3><div class="row"><select id="chFarmer" class="grow"><option value="">Simple stand-in</option>${LIB.characters.map(x => `<option value="${x.id}" ${LIB.farmerStandIn === x.id ? 'selected' : ''}>${esc(x.name)} (yours)</option>`).join('')}${AS.chars.map(x => `<option value="${esc(x.name)}" ${LIB.farmerStandIn === x.name ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>`;
  $('#chNew', p).onclick = () => newCharacter('npc'); $('#chVJ', p).onclick = () => newCharacter('junimo');
  $('#chFarmer', p).onchange = e => { LIB.farmerStandIn = e.target.value || null; SPRITE.clear(); saveLib(); draw(); };
  $$('[data-c]', p).forEach(el => el.onclick = () => { CHSEL = el.dataset.c; renderCharsPanel(); });
  $$('[data-cp]', p).forEach(cvp => { const x = LIB.characters.find(z => z.id === cvp.dataset.cp); const look = {kind: 'custom', c: x, key: 'c:' + x.id + ':' + (x.v || 0)}; const D = charDef(x);
    const paint = () => { const fc = frameCanvas(look, (D.walk.down || [0])[0]); if (!fc) return setTimeout(paint, 300); cvp.width = D.fw; cvp.height = D.fh; cvp.getContext('2d').drawImage(fc, 0, 0); }; paint(); });
  if (c) bindCharEditor(c);
  renderJunimoPanel();
}
function pngOptions(filter){ return sheetPngs().filter(f => !filter || f.rel.toLowerCase().includes(filter)); }
function sheetPngs(){ return [...AS.files.values()].filter(f => /\.png$/i.test(f.rel) && (f.kind !== 'vanilla' || /^(characters|tilesheets|maps)\//i.test(f.rel))); }
function fileLabel(key){ const f = AS.files.get(key); return f ? (f.kind === 'vanilla' ? f.rel : f.kind === 'work' ? '(workspace) ' + f.rel : f.rel) : key ? '⚠ ' + key.split(':').slice(1).join(':') + ' (not connected)' : '—'; }
function charEditorHTML(c){
  const T = charDef(c);
  return `<div class="card" style="margin-top:8px"><div class="form">
    <label>Name</label><input id="ceN" value="${esc(c.name)}">
    <label>Layout</label><select id="ceT">${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}" ${c.template === k ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>
    <label>Stands in for</label><input id="ceM" value="${esc(c.mapsTo || '')}" list="ceNpcs" placeholder="(optional) e.g. Abigail, Junimo, farmer"><datalist id="ceNpcs">${AS.chars.map(x => `<option value="${esc(x.name)}">`).join('')}<option value="farmer"></datalist>
    <label>Base sheet</label><span class="row"><span class="small grow" style="word-break:break-all">${esc(fileLabel(c.base))}</span><button class="btn sm" data-pickf="base">Choose…</button></span>
    <label>Base tint</label><span class="row"><input type="color" id="ceTint" value="${c.tint || '#ffffff'}"><button class="btn sm ghost" id="ceTintX">none</button></span>
    ${c.template === 'custom' ? `<label>Frame size</label><span class="row"><input type="number" id="ceFW" value="${T.fw}"> × <input type="number" id="ceFH" value="${T.fh}"> px</span>
      ${DIRS.map(d => `<label>Walk ${d}</label><input data-walk="${d}" value="${(T.walk[d] || []).join(', ')}" placeholder="frame numbers, e.g. 0, 1, 2, 3">`).join('')}
      <label></label><label><input type="checkbox" id="ceFL" ${c.flipLeft ? 'checked' : ''}> Left = right frames mirrored</label><label>Frame time</label><span class="row"><input type="number" id="ceMS" value="${T.ms}"> ms</span>` : ''}
  </div>
  <h3>Overlays <span class="grow"></span><button class="btn sm" data-pickf="add">＋ Add overlay…</button></h3>
  ${(c.overlays || []).map((o, i) => `<div class="row" style="margin-bottom:4px"><span class="small grow" style="word-break:break-all">${i + 1}. ${esc(fileLabel(o.file))}</span><input type="color" data-ot="${i}" value="${o.tint || '#ffffff'}" title="Tint"><input type="range" min="0" max="1" step=".05" value="${o.alpha ?? 1}" data-oa="${i}" style="width:60px" title="Opacity"><button class="btn sm ghost" data-ou="${i}" title="Up">↑</button><button class="btn sm ghost bad" data-ox="${i}">✕</button></div>`).join('') || '<div class="dim small">No overlays — drawn from the base sheet only.</div>'}
  <h3>Preview</h3><div class="row" style="align-items:flex-end;gap:10px">${DIRS.map(d => `<div class="col" style="align-items:center"><canvas class="charPrev" data-pv="${d}" width="${T.fw}" height="${T.fh}" style="width:${T.fw * 3}px;height:${T.fh * 3}px"></canvas><span class="small dim">${d}</span></div>`).join('')}</div>
  <div class="row" style="margin-top:8px"><button class="btn sm" id="ceDup">Duplicate</button><button class="btn sm" id="ceExp" title="Copy the definition as JSON">Copy JSON</button><span class="grow"></span><button class="btn sm bad" id="ceDel">Delete</button></div></div>`;
}
function bindCharEditor(c){
  const p = $('#p-chars'); const upd = (fn, re = true) => { fn(); c.v = (c.v || 0) + 1; SPRITE.clear(); saveLib(); if (re) renderCharsPanel(); draw(); };
  $('#ceN', p).onchange = e => upd(() => c.name = e.target.value.trim() || c.name);
  $('#ceT', p).onchange = e => upd(() => { c.template = e.target.value; if (c.template === 'custom' && !c.walk){ const T = TEMPLATES.npc; c.walk = JSON.parse(JSON.stringify(T.walk)); c.fw = 16; c.fh = 32; } });
  $('#ceM', p).onchange = e => upd(() => c.mapsTo = e.target.value.trim());
  $('#ceTint', p).oninput = e => upd(() => c.tint = e.target.value, false); $('#ceTintX', p).onclick = () => upd(() => c.tint = null);
  const fw = $('#ceFW', p); if (fw){ fw.onchange = () => upd(() => c.fw = +fw.value || 16); $('#ceFH', p).onchange = e => upd(() => c.fh = +e.target.value || 32); $('#ceFL', p).onchange = e => upd(() => c.flipLeft = e.target.checked); $('#ceMS', p).onchange = e => upd(() => c.ms = +e.target.value || 150);
    $$('[data-walk]', p).forEach(inp => inp.onchange = () => upd(() => { c.walk ||= {}; c.walk[inp.dataset.walk] = inp.value.split(/[\s,]+/).filter(Boolean).map(Number).filter(n => !isNaN(n)); })); }
  $$('[data-pickf]', p).forEach(b => b.onclick = async () => { const k = await pickPng(b.dataset.pickf === 'base' ? 'Base spritesheet' : 'Overlay spritesheet'); if (!k) return; upd(() => { if (b.dataset.pickf === 'base') c.base = k; else (c.overlays ||= []).push({file: k, tint: null, alpha: 1}); }); });
  $$('[data-ot]', p).forEach(i => i.oninput = () => upd(() => c.overlays[+i.dataset.ot].tint = i.value, false));
  $$('[data-oa]', p).forEach(i => i.oninput = () => upd(() => c.overlays[+i.dataset.oa].alpha = +i.value, false));
  $$('[data-ou]', p).forEach(b => b.onclick = () => upd(() => { const i = +b.dataset.ou; if (i) [c.overlays[i - 1], c.overlays[i]] = [c.overlays[i], c.overlays[i - 1]]; }));
  $$('[data-ox]', p).forEach(b => b.onclick = () => upd(() => c.overlays.splice(+b.dataset.ox, 1)));
  $('#ceDup', p).onclick = () => { const n = JSON.parse(JSON.stringify(c)); n.id = uid(); n.name = c.name + ' copy'; LIB.characters.push(n); CHSEL = n.id; saveLib(); renderCharsPanel(); };
  $('#ceExp', p).onclick = () => copyText(JSON.stringify(c, null, 2), 'Character JSON copied');
  $('#ceDel', p).onclick = async () => { if (!(await confirmBox('Delete character', `Delete <b>${esc(c.name)}</b>? Its spritesheets aren't touched.`, 'Delete', true))) return; LIB.characters = LIB.characters.filter(x => x !== c); CHSEL = null; saveLib(); renderCharsPanel(); };
  // animated preview of the four walk cycles
  const look = {kind: 'custom', c, key: 'c:' + c.id + ':' + (c.v || 0)}; const D = charDef(c);
  const tick = () => { if (!$('#p-chars').contains($('[data-pv]', p)) || CHSEL !== c.id) return; const t = performance.now();
    for (const cvp of $$('[data-pv]', p)){ const d = cvp.dataset.pv; const seq = D.walk[d] || [0]; const fc = frameCanvas(look, seq[Math.floor(t / D.ms) % seq.length]); const g = cvp.getContext('2d'); g.clearRect(0, 0, cvp.width, cvp.height); if (!fc) continue;
      g.save(); if (d === 'left' && D.flipLeft){ g.translate(D.fw, 0); g.scale(-1, 1); } g.drawImage(fc, 0, 0); g.restore(); }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
async function newCharacter(template){
  const name = await ask('New character', {value: template === 'junimo' ? 'Junimo_' + (LIB.characters.length + 1) : 'MyNPC', note: 'This is the name you use in cutscene scripts.'}); if (!name) return;
  let base = null; if (template === 'junimo'){ const f = charFile('Junimo'); base = f ? f.key : null; } else { base = await pickPng('Base spritesheet'); if (!base) return; }
  const c = {id: uid(), name, template, base, overlays: [], tint: template === 'junimo' ? '#7fd06a' : null, mapsTo: ''}; LIB.characters.push(c); CHSEL = c.id; saveLib(); showRight('chars'); renderCharsPanel();
}
async function pickPng(title){
  return modal(`<h2>${esc(title)}</h2><div class="note">Pick from the connected folders (game Characters, mods, or your workspace — put your own art in the workspace to use it here).</div>
    <input id="ppQ" placeholder="Search… e.g. Characters/Abigail, junimo, hat" style="width:100%" autofocus><div id="ppL" class="list" style="max-height:50vh;overflow:auto;margin-top:6px"></div><div class="foot"><button class="btn" data-x>Cancel</button></div>`,
    {wide: true, onOpen: d => { const L = $('#ppL', d); const show = () => { const q = $('#ppQ', d).value.toLowerCase(); const list = pngOptions(q).sort((a, b) => (a.kind === 'work' ? -1 : 0) - (b.kind === 'work' ? -1 : 0) || a.rel.length - b.rel.length).slice(0, 150);
      L.innerHTML = list.map(f => `<div class="li" data-k="${esc(f.key)}"><span class="pill">${f.kind === 'vanilla' ? 'game' : f.kind === 'work' ? 'mine' : 'mod'}</span><span class="nm">${esc(f.rel)}</span></div>`).join('') || '<div class="dim">No images match.</div>';
      $$('[data-k]', L).forEach(el => el.onclick = () => closeModal(el.dataset.k)); }; $('#ppQ', d).oninput = show; show(); $('[data-x]', d).onclick = () => closeModal(null); }});
}

/* ================================================================ cutscene scripts */
function splitTop(s, sep){ const out = []; let cur = '', q = false; for (const ch of s){ if (ch === '"') q = !q; if (ch === sep && !q){ out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; }
function tokens(cmd){ const out = []; const re = /"([^"]*)"|(\S+)/g; let m; while ((m = re.exec(cmd))) out.push(m[1] !== undefined ? {q: true, v: m[1]} : {q: false, v: m[2]}); return out; }
function eventKey(c){ return c.id + (c.pre ? '/' + c.pre : ''); }
function sceneToScript(c){ const head = [c.music || 'none', `${c.viewport.x} ${c.viewport.y}`, c.actors.map(a => `${a.name} ${a.x} ${a.y} ${a.dir}`).join(' ')]; const body = [...(c.skippable ? ['skippable'] : []), ...c.cmds.map(s => s.trim()).filter(Boolean)];
  if (!body.length || !/^end\b/.test(body[body.length - 1])) body.push('end'); return [...head, ...body].join('/'); }
function scriptToScene(key, script){
  const kp = splitTop(key, '/'); const parts = splitTop(script, '/').map(s => s.trim());
  const c = {id: kp[0], pre: kp.slice(1).join('/'), music: parts[0] || 'none', viewport: {x: 0, y: 0}, actors: [], cmds: [], skippable: false, name: kp[0]};
  const vp = (parts[1] || '').split(/\s+/); c.viewport = {x: +vp[0] || 0, y: +vp[1] || 0};
  const ac = (parts[2] || '').split(/\s+/).filter(Boolean); for (let i = 0; i + 3 < ac.length; i += 4) c.actors.push({name: ac[i], x: +ac[i + 1], y: +ac[i + 2], dir: +ac[i + 3]});
  for (const s of parts.slice(3)){ if (!s) continue; if (s === 'skippable'){ c.skippable = true; continue; } c.cmds.push(s); }
  return c;
}
const EMOTES = [[4, 'empty …'], [8, 'question ?'], [12, 'angry'], [16, 'exclamation !'], [20, 'heart'], [24, 'sleep'], [28, 'sad'], [32, 'happy'], [36, 'x'], [40, 'pause …'], [52, 'video game'], [56, 'music note'], [60, 'blush']];
/* fields for the friendly editor: [name, type]; types: actor, int, dir, bool, text, frames, emote, str */
const CMDS = {
  move: {f: [['actor', 'actor'], ['dx', 'int'], ['dy', 'int'], ['facing', 'dir'], ['continue', 'bool']], help: 'Walk by dx, dy tiles (one axis at a time), then face a direction. "continue" lets the next command start at once.'},
  speak: {f: [['actor', 'actor'], ['text', 'text']], help: 'A dialogue box. #$b# starts a new page; $h $s $u $l $a pick a portrait.'},
  faceDirection: {f: [['actor', 'actor'], ['dir', 'dir'], ['continue', 'bool']]},
  pause: {f: [['ms', 'int']]},
  question: {f: [['fork', 'text'], ['text', 'text']], help: 'question fork<N>|null "Question#answer 0#answer 1…". Picking answer N makes the next fork command switch scripts.'},
  quickQuestion: {f: [['text', 'text']], help: 'quickQuestion Question#Answer 1#Answer 2(break)commands for 1, split by \\\\(break)commands for 2.'},
  fork: {f: [['event id', 'text']], help: 'fork [req] <id>: switch to the script with that key (in the same events file) if the last question picked the fork answer, or the req is met.'},
  splitSpeak: {f: [['actor', 'actor'], ['text', 'text']], help: 'Like speak, but "a~b~c" says the part matching the last answer picked.'},
  BinningRevampedJunimo: {f: [['action', 'text'], ['id', 'text'], ['args', 'text']], help: 'Binning Revamped: spawn <n> <x> <y> <#tint> <Hat|Glasses> <pitch> · do <n> "walk U 1|face D|anim wave 999|carry 6|sway|pause 600" · clear.'},
  emote: {f: [['actor', 'actor'], ['emote', 'emote'], ['continue', 'bool']]},
  warp: {f: [['actor', 'actor'], ['x', 'int'], ['y', 'int']], help: 'Teleport to a tile.'},
  showFrame: {f: [['actor', 'actor'], ['frame', 'int']], help: 'Show one sprite frame (0-based) until the actor moves.'},
  animate: {f: [['actor', 'actor'], ['flip', 'bool'], ['loop', 'bool'], ['ms', 'int'], ['frames', 'frames']], help: 'Play sprite frames. Stops with stopAnimation.'},
  stopAnimation: {f: [['actor', 'actor'], ['frame', 'int?']]},
  jump: {f: [['actor', 'actor'], ['intensity', 'int?']]},
  textAboveHead: {f: [['actor', 'actor'], ['text', 'text']]},
  message: {f: [['text', 'text']]},
  viewport: {f: [['x', 'int'], ['y', 'int'], ['instant', 'bool?']], help: 'Centre the camera on a tile. ("viewport move dx dy ms" pans; edit it as text.)'},
  positionOffset: {f: [['actor', 'actor'], ['x px', 'int'], ['y px', 'int']], help: 'Nudge by pixels (64 = one tile).'},
  speed: {f: [['actor', 'actor'], ['speed', 'int']], help: 'Walking speed for the next move (default 2).'},
  playMusic: {f: [['track', 'str']]}, playSound: {f: [['sound', 'str']]},
  globalFade: {f: [['speed', 'str?']]}, globalFadeToClear: {f: [['speed', 'str?']]},
  addTemporaryActor: {f: [['sprite', 'str'], ['w', 'int'], ['h', 'int'], ['x', 'int'], ['y', 'int'], ['facing', 'dir']], help: 'Bring in an actor that isn\'t in the header (sprite = Characters/ asset name).'},
  end: {f: []},
};
function cmdOp(s){ return (s.trim().split(/\s+/)[0] || ''); }

/* ---------- Cutscenes tab ---------- */
let SC = {sel: 0, cmd: -1, actor: null};
function curScene(){ return E.map && E.map.cutscenes[SC.sel] || null; }
function renderScenePanel(){
  const p = $('#p-scene'); if (!p) return; const m = E.map;
  if (!m){ p.innerHTML = '<div class="mut">Open a map first.</div>'; return; }
  const c = curScene();
  p.innerHTML = `<div class="row"><select id="scSel" class="grow">${m.cutscenes.map((s, i) => `<option value="${i}" ${i === SC.sel ? 'selected' : ''}>${esc(s.name || s.id)}</option>`).join('') || '<option>— no cutscenes on this map —</option>'}</select>
      <button class="btn sm" id="scNew">＋ New</button><button class="btn sm" id="scImp" title="Import from the game's events for this location, or paste a script">Import…</button></div>
    ${gameEventsHTML()}
    ${c ? sceneEditorHTML(c) : `<div class="note">A cutscene is a game <b>event</b>: a header (music, camera, who's where) and a list of commands. Build it here, watch it play on the map with the right sprite animations, then export it as Data/Events for Content Patcher.</div>`}`;
  $('#scSel', p).onchange = e => { SC.sel = +e.target.value; SC.cmd = -1; sceneStop(); renderScenePanel(); draw(); };
  $('#scNew', p).onclick = async () => { const id = await ask('New cutscene', {label: 'Event id', value: (m.name || 'Custom') + '_Event' + (m.cutscenes.length + 1), note: 'Event ids should be unique — prefix them with your mod id.'}); if (!id) return;
    const ctr = E.hover && inMap(E.hover.x, E.hover.y) ? E.hover : {x: Math.floor(m.W / 2), y: Math.floor(m.H / 2)};
    structural('new cutscene', () => m.cutscenes.push({id, name: id, pre: '', music: 'none', viewport: {x: ctr.x, y: ctr.y}, actors: [{name: 'farmer', x: ctr.x, y: ctr.y + 2, dir: 0}], cmds: ['pause 500'], skippable: true})); SC.sel = m.cutscenes.length - 1; SC.cmd = 0; renderScenePanel(); enterSceneTool(); };
  $('#scImp', p).onclick = importSceneDialog; bindGameEvents(p);
  if (c) bindSceneEditor(c);
}
function sceneEditorHTML(c){
  const names = sceneActorNames(c);
  return `<div class="card" style="margin-top:8px"><div class="form">
     <label>Name</label><input id="scName" value="${esc(c.name || c.id)}">
     <label>Event id</label><input id="scId" value="${esc(c.id)}">
     <label>Conditions</label><input id="scPre" value="${esc(c.pre || '')}" placeholder="e.g. f Abigail 1500/t 600 1200 (optional)">
     <label>Music</label><input id="scMus" value="${esc(c.music)}" placeholder="none, continue, or a track">
     <label>Camera</label><span class="row"><input type="number" id="scVX" value="${c.viewport.x}"><input type="number" id="scVY" value="${c.viewport.y}"><button class="btn sm" id="scVP" title="Pick on the map">📍</button><label class="small"><input type="checkbox" id="scSk" ${c.skippable ? 'checked' : ''}> skippable</label></span></div>
     <h3>Actors at the start <span class="grow"></span><select id="scAddA"><option value="">＋ Add…</option><option value="farmer">farmer</option>${LIB.characters.map(x => `<option>${esc(x.name)}</option>`).join('')}${AS.chars.map(x => `<option>${esc(x.name)}</option>`).join('')}</select></h3>
     <div class="list">${c.actors.map((a, i) => `<div class="li ${SC.actor === a.name ? 'on' : ''}" data-ai="${i}"><span class="nm">${esc(a.name)}</span><input type="number" value="${a.x}" data-ak="x" style="width:48px"><input type="number" value="${a.y}" data-ak="y" style="width:48px"><select data-ak="dir">${DIRS.map((d, k) => `<option value="${k}" ${+a.dir === k ? 'selected' : ''}>${d}</option>`).join('')}</select><button class="btn sm ghost bad" data-arm>✕</button></div>`).join('')}</div>
     <div class="small dim" style="margin-top:3px">Drag actors on the map to place them. With an actor selected, <b>Shift+click</b> a tile to add a walk there; <b>Ctrl+click</b> to turn and face it.</div></div>
   <h3>Script <span class="grow"></span><select id="scAddC"><option value="">＋ Command…</option>${Object.keys(CMDS).map(k => `<option>${k}</option>`).join('')}<option value="*">Other (type it)…</option></select></h3>
   <div id="cmdList">${c.cmds.map((s, i) => { const op = cmdOp(s); const known = CMDS[op] || /^(skippable|addLantern|specificTemporarySprite|shake|startJittering|stopJittering|ambientLight|stopMusic|makeInvisible|fade|doAction|addObject|changeLocation|question|quickQuestion|fork|switchEvent|addConversationTopic|addMailReceived|friendship|mail|removeItem|addQuest|removeQuest|awardFestivalPrize|itemAboveHead|screenFlash|glow|temporarySprite|removeSprite|removeTile|advancedMove|splitSpeak)$/.test(op);
      return `<div class="cmd ${i === SC.cmd ? 'on' : ''} ${known ? '' : 'bad'}" data-ci="${i}" draggable="true"><span class="n">${i + 1}</span><span class="op">${esc(op)}</span><span class="args">${esc(s.slice(op.length).trim())}</span></div>`; }).join('') || '<div class="dim small" style="padding:6px">No commands yet.</div>'}</div>
   <div id="cmdEd"></div>
   <div class="row" style="margin-top:8px"><button class="btn pri" id="scPlay">▶ Play</button><button class="btn" id="scPlayHere" ${SC.cmd < 0 ? 'disabled' : ''}>▶ From selected</button><select id="scSpeed" title="Playback speed">${[.5, 1, 1.5, 2, 4].map(v => `<option value="${v}" ${pref('scSpeed', 1) == v ? 'selected' : ''}>${v}×</option>`).join('')}</select><label class="small"><input type="checkbox" id="scAuto" ${pref('scAuto', false) ? 'checked' : ''}> auto-advance text</label></div>
   <div class="row" style="margin-top:6px"><button class="btn sm" id="scCopy">Copy script</button><button class="btn sm" id="scRaw">Edit as text…</button><button class="btn sm" id="scExp">Export Data/Events…</button><span class="grow"></span><button class="btn sm bad" id="scDel">Delete</button></div>`;
}
function sceneActorNames(c){ const s = new Set(c.actors.map(a => a.name)); for (const cmd of c.cmds){ const t = tokens(cmd); if (t[0] && t[0].v === 'addTemporaryActor' && t[1]) s.add(t[1].v); } return [...s]; }
function bindSceneEditor(c){
  const p = $('#p-scene'); const m = E.map;
  const edit = (label, fn, re = true) => { structural(label, fn); if (re) renderScenePanel(); draw(); };
  $('#scName', p).onchange = e => edit('rename cutscene', () => c.name = e.target.value);
  $('#scId', p).onchange = e => edit('cutscene id', () => c.id = e.target.value.trim());
  $('#scPre', p).onchange = e => edit('cutscene conditions', () => c.pre = e.target.value.trim());
  $('#scMus', p).onchange = e => edit('cutscene music', () => c.music = e.target.value.trim() || 'none');
  $('#scVX', p).onchange = e => edit('camera', () => c.viewport.x = +e.target.value); $('#scVY', p).onchange = e => edit('camera', () => c.viewport.y = +e.target.value);
  $('#scVP', p).onclick = () => { E.pick = {label: 'Click where the camera should centre', cb: t => edit('camera', () => c.viewport = {x: t.x, y: t.y})}; renderHud(); };
  $('#scSk', p).onchange = e => edit('skippable', () => c.skippable = e.target.checked);
  $('#scAddA', p).onchange = e => { const n = e.target.value; if (!n) return; const t = E.hover && inMap(E.hover.x, E.hover.y) ? E.hover : c.viewport; edit('add actor', () => c.actors.push({name: n, x: t.x, y: t.y, dir: 2})); SC.actor = n; enterSceneTool(); };
  $$('[data-ai]', p).forEach(row => { const a = c.actors[+row.dataset.ai];
    row.onclick = e => { if (e.target.closest('input,select,button')) return; SC.actor = a.name; renderScenePanel(); enterSceneTool(); centerOn(a.x, a.y); };
    $$('[data-ak]', row).forEach(inp => inp.onchange = () => edit('edit actor', () => a[inp.dataset.ak] = +inp.value));
    $('[data-arm]', row).onclick = () => edit('remove actor', () => c.actors.splice(+row.dataset.ai, 1)); });
  $('#scAddC', p).onchange = async e => { let op = e.target.value; if (!op) return; let s;
    if (op === '*'){ s = await ask('Command', {label: 'Command', placeholder: 'shake Abigail 1000', note: 'Any event command, written as the game reads it.'}); if (!s) return renderScenePanel(); }
    else s = defaultCmd(op, c);
    const at = SC.cmd >= 0 ? SC.cmd + 1 : c.cmds.length; edit('add ' + cmdOp(s), () => c.cmds.splice(at, 0, s)); SC.cmd = at; renderScenePanel(); };
  const list = $('#cmdList', p);
  $$('[data-ci]', list).forEach(el => { const i = +el.dataset.ci;
    el.onclick = () => { if (E.scene && (E.scene.playing || E.scene.paused)) sceneStop(true); SC.cmd = i; renderScenePanel(); previewAt(c, i); renderPlayer(); const t = tokens(c.cmds[i]); const an = t[1] && sceneActorNames(c).includes(t[1].v) ? t[1].v : null; if (an) SC.actor = an; };
    el.ondragstart = e => { e.dataTransfer.setData('text/plain', String(i)); };
    el.ondragover = e => { e.preventDefault(); el.style.borderTopColor = 'var(--acc)'; }; el.ondragleave = () => { el.style.borderTopColor = ''; };
    el.ondrop = e => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); if (from === i) return; edit('reorder', () => { const [x] = c.cmds.splice(from, 1); c.cmds.splice(i, 0, x); }); SC.cmd = i; renderScenePanel(); };
    el.oncontextmenu = e => { e.preventDefault(); popMenu(e.clientX, e.clientY, [{label: 'Duplicate', fn: () => { edit('duplicate', () => c.cmds.splice(i + 1, 0, c.cmds[i])); }}, {label: 'Move up', fn: () => { if (i) edit('move up', () => { [c.cmds[i - 1], c.cmds[i]] = [c.cmds[i], c.cmds[i - 1]]; }); }}, {label: 'Move down', fn: () => { if (i < c.cmds.length - 1) edit('move down', () => { [c.cmds[i + 1], c.cmds[i]] = [c.cmds[i], c.cmds[i + 1]]; }); }}, '-', {label: 'Delete', fn: () => { edit('delete command', () => c.cmds.splice(i, 1)); SC.cmd = Math.min(SC.cmd, c.cmds.length - 1); renderScenePanel(); }}]); };
  });
  if (SC.cmd >= 0 && c.cmds[SC.cmd] != null) renderCmdEditor(c, SC.cmd);
  $('#scPlay', p).onclick = () => scenePlay(c, 0); $('#scPlayHere', p).onclick = () => scenePlay(c, Math.max(0, SC.cmd));
  $('#scSpeed', p).onchange = e => setPref('scSpeed', +e.target.value); $('#scAuto', p).onchange = e => setPref('scAuto', e.target.checked);
  $('#scCopy', p).onclick = () => copyText(`"${eventKey(c)}": "${sceneToScript(c).replace(/"/g, '\\"')}"`, 'Event copied');
  $('#scRaw', p).onclick = () => rawSceneDialog(c);
  $('#scExp', p).onclick = exportEventsJson;
  $('#scDel', p).onclick = async () => { if (!(await confirmBox('Delete cutscene', `Delete <b>${esc(c.name || c.id)}</b>?`, 'Delete', true))) return; sceneStop(); edit('delete cutscene', () => m.cutscenes.splice(SC.sel, 1)); SC.sel = 0; SC.cmd = -1; renderScenePanel(); };
}
function defaultCmd(op, c){ const a = SC.actor || (c.actors[0] || {}).name || 'farmer';
  return ({move: `move ${a} 0 1 2`, speak: `speak ${a} "Hello!"`, faceDirection: `faceDirection ${a} 2`, pause: 'pause 500', emote: `emote ${a} 16`, warp: `warp ${a} ${c.viewport.x} ${c.viewport.y}`, showFrame: `showFrame ${a} 0`, animate: `animate ${a} false true 150 0 1 2 3`,
    stopAnimation: `stopAnimation ${a}`, jump: `jump ${a}`, textAboveHead: `textAboveHead ${a} "Hi!"`, message: 'message "Something happened."', viewport: `viewport ${c.viewport.x} ${c.viewport.y} true`, positionOffset: `positionOffset ${a} 0 -16`, speed: `speed ${a} 4`,
    playMusic: 'playMusic none', playSound: 'playSound dwop', globalFade: 'globalFade', globalFadeToClear: 'globalFadeToClear', addTemporaryActor: `addTemporaryActor ${a} 16 32 ${c.viewport.x} ${c.viewport.y} 2`, end: 'end'})[op] || op; }
function renderCmdEditor(c, i){
  const box = $('#cmdEd'); const s = c.cmds[i]; const op = cmdOp(s); const def = CMDS[op]; const t = tokens(s).slice(1); const names = sceneActorNames(c);
  let fields = '';
  if (def && !(op === 'viewport' && t[0] && t[0].v === 'move')) fields = def.f.map(([n, ty], k) => { const v = t[k] ? t[k].v : ''; const opt = ty.endsWith('?'); const T = ty.replace('?', '');
    if (n === 'frames') return `<label>${n}</label><input data-k="${k}" data-rest value="${esc(t.slice(k).map(x => x.v).join(' '))}" placeholder="frame numbers">`;
    if (T === 'actor') return `<label>${n}</label><select data-k="${k}">${[...new Set([...names, v].filter(Boolean))].map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
    if (T === 'dir') return `<label>${n}</label><select data-k="${k}">${DIRS.map((d, j) => `<option value="${j}" ${+v === j ? 'selected' : ''}>${j} ${d}</option>`).join('')}</select>`;
    if (T === 'bool') return `<label>${n}</label><select data-k="${k}" data-opt="${opt ? 1 : 0}">${opt ? `<option value="" ${!v ? 'selected' : ''}>—</option>` : ''}<option ${v === 'true' ? 'selected' : ''}>true</option><option ${v === 'false' || (!opt && !v) ? 'selected' : ''}>false</option></select>`;
    if (T === 'emote') return `<label>${n}</label><select data-k="${k}">${EMOTES.map(([id, l]) => `<option value="${id}" ${+v === id ? 'selected' : ''}>${id} ${l}</option>`).join('')}</select>`;
    if (T === 'text') return `<label>${n}</label><textarea data-k="${k}" data-q rows="3">${esc(v)}</textarea>`;
    return `<label>${n}</label><input data-k="${k}" value="${esc(v)}" ${T === 'int' ? 'inputmode="numeric"' : ''} placeholder="${opt ? '(optional)' : ''}">`; }).join('');
  box.innerHTML = `<div class="card" style="margin-top:6px"><div class="row"><b>${esc(op)}</b><span class="grow"></span>${op === 'move' || op === 'warp' || op === 'viewport' || op === 'faceDirection' ? '<button class="btn sm" id="ceMap">📍 Set on map</button>' : ''}<button class="btn sm ghost" id="ceUp">↑</button><button class="btn sm ghost" id="ceDn">↓</button><button class="btn sm ghost bad" id="ceRm">✕</button></div>
    ${def && def.help ? `<div class="small dim">${esc(def.help)}</div>` : ''}${fields ? `<div class="form" style="margin-top:6px">${fields}</div>` : ''}
    <div class="row" style="margin-top:6px"><input id="ceRaw" class="grow" value="${esc(s)}" style="font-family:var(--mono);font-size:12px" title="The command as the game reads it"></div></div>`;
  const commit = str => { structural('edit ' + op, () => c.cmds[i] = str); renderScenePanel(); previewAt(c, i); };
  const rebuild = () => { const parts = [op]; for (const el of $$('[data-k]', box)){ let v = el.value; if (el.dataset.opt === '1' && !v) continue; if (el.dataset.q !== undefined) v = '"' + v.replace(/"/g, "'").replace(/\//g, '-') + '"'; if (v === '' && !el.dataset.rest) continue; parts.push(v); }
    if (op === 'move' || op === 'faceDirection' || op === 'emote'){ if (parts[parts.length - 1] === 'false') parts.pop(); } return parts.join(' '); };
  $$('[data-k]', box).forEach(el => el.onchange = () => commit(rebuild()));
  $('#ceRaw', box).onchange = e => commit(e.target.value.trim());
  $('#ceRm', box).onclick = () => { structural('delete command', () => c.cmds.splice(i, 1)); SC.cmd = Math.min(i, c.cmds.length - 1); renderScenePanel(); };
  $('#ceUp', box).onclick = () => { if (!i) return; structural('move up', () => { [c.cmds[i - 1], c.cmds[i]] = [c.cmds[i], c.cmds[i - 1]]; }); SC.cmd = i - 1; renderScenePanel(); };
  $('#ceDn', box).onclick = () => { if (i >= c.cmds.length - 1) return; structural('move down', () => { [c.cmds[i + 1], c.cmds[i]] = [c.cmds[i], c.cmds[i + 1]]; }); SC.cmd = i + 1; renderScenePanel(); };
  const mp = $('#ceMap', box); if (mp) mp.onclick = () => { E.pick = {label: op === 'move' ? 'Click where the actor should walk to' : op === 'faceDirection' ? 'Click the tile to face' : 'Click a tile', cb: tt => {
    const before = simulate(c, i); const tk = tokens(s); const an = tk[1] && tk[1].v; const A = before.actors.get(an);
    if (op === 'move' && A){ const dx = tt.x - Math.round(A.x), dy = tt.y - Math.round(A.y); const face = dy > 0 ? 2 : dy < 0 ? 0 : dx > 0 ? 1 : 3;
      if (dx && dy){ const cont = tk[5] && tk[5].v === 'true' ? ' true' : ''; structural('walk', () => c.cmds.splice(i, 1, `move ${an} ${dx} 0 ${dx > 0 ? 1 : 3}`, `move ${an} 0 ${dy} ${face}${cont}`)); renderScenePanel(); previewAt(c, i + 1); }
      else commit(`move ${an} ${dx} ${dy} ${face}${tk[5] && tk[5].v === 'true' ? ' true' : ''}`); }
    else if (op === 'faceDirection' && A){ commit(`faceDirection ${an} ${faceTo(A, tt)}`); }
    else if (op === 'warp') commit(`warp ${an} ${tt.x} ${tt.y}`); else if (op === 'viewport') commit(`viewport ${tt.x} ${tt.y} true`); }}; renderHud(); };
}
const faceTo = (A, t) => { const dx = t.x - A.x, dy = t.y - A.y; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); };
async function rawSceneDialog(c){
  const r = await modal(`<h2>Edit script as text</h2><div class="note">One command per line. The first three lines are the header: music, camera "x y", and actors "name x y facing …".</div>
    <div class="form"><label>Key</label><input id="rwK" value="${esc(eventKey(c))}"></div><textarea id="rwT" rows="20" style="margin-top:6px">${esc(sceneToScript(c).split('/').join('\n'))}</textarea>
    <div class="foot"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Apply</button></div>`, {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(null); $('[data-ok]', d).onclick = () => closeModal({k: $('#rwK', d).value.trim(), t: $('#rwT', d).value}); }});
  if (!r) return; const n = scriptToScene(r.k, r.t.split('\n').map(s => s.trim()).filter(Boolean).join('/'));
  structural('edit script', () => { Object.assign(c, {...n, name: c.name || n.id}); }); renderScenePanel(); draw();
}
async function importSceneDialog(){
  const m = E.map; const loc = (GEV.pickMap === m && GEV.locPick) || sceneLocGuess(m);
  const evs = await gameEventsFor(loc);
  const r = await modal(`<h2>Import a cutscene</h2>
    ${evs.length ? `<h3>Events for ${esc(loc)} <span class="dim">${evs.length}</span></h3><div class="list" style="max-height:38vh;overflow:auto">${evs.map((e, i) => `<div class="li" data-i="${i}"><span class="nm">${esc(splitTop(e.k, '/')[0])}</span><span class="sub">${esc(e.from)} · ${esc(splitTop(e.k, '/').slice(1).join('/'))}</span></div>`).join('')}</div>` : `<div class="note">No events for <b>${esc(loc)}</b> in the connected folders.</div>`}
    <h3>Or paste one</h3><div class="form"><label>Key</label><input id="imK" placeholder="MyMod_Event1/f Abigail 500"></div><textarea id="imT" rows="6" style="margin-top:6px" placeholder="none/10 10/farmer 10 12 0 Abigail 10 9 2/skippable/speak Abigail &quot;Hi!&quot;/end"></textarea>
    <div class="foot"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Import pasted</button></div>`,
    {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(null); $$('[data-i]', d).forEach(el => el.onclick = () => closeModal(evs[+el.dataset.i])); $('[data-ok]', d).onclick = () => { const t = $('#imT', d).value.trim(); if (!t) return; let k = $('#imK', d).value.trim(), v = t; const mm = t.match(/^\s*"([^"]+)"\s*:\s*"([\s\S]*)"\s*,?\s*$/); if (mm){ k = mm[1]; v = mm[2].replace(/\\"/g, '"'); } closeModal({k: k || 'Imported', v}); }; }});
  if (!r) return; const c = scriptToScene(r.k, r.v); c.name = c.id + (r.from ? ` (${r.from})` : ''); if (r.pool){ c.forks = collectForks(r.v, r.pool); c.src = r.from; }
  structural('import cutscene', () => m.cutscenes.push(c)); SC.sel = m.cutscenes.length - 1; SC.cmd = -1; renderScenePanel(); enterSceneTool(); centerOn(c.viewport.x, c.viewport.y, Math.max(E.cam.z, 2.5));
  const unk = [...new Set(c.cmds.map(cmdOp).filter(o => !CMDS[o]))]; if (unk.length) toast(`Imported. Played back roughly or skipped: ${unk.slice(0, 12).map(esc).join(', ')}${unk.length > 12 ? '…' : ''}`, '', 7000);
}
function exportEventsJson(){ const m = E.map; if (!m.cutscenes.length) return; const loc = m.name;
  const txt = JSON.stringify({Changes: [{LogName: `Events for ${loc}`, Action: 'EditData', Target: `Data/Events/${loc}`, Entries: Object.fromEntries(m.cutscenes.flatMap(c => [[eventKey(c), sceneToScript(c)], ...Object.entries(c.forks || {})]))}]}, null, 2);
  modal(`<h2>Data/Events for ${esc(loc)}</h2><div class="note">Add this to your Content Patcher <code>content.json</code> Changes. The target must be the game location's name.</div><textarea rows="16" readonly>${esc(txt)}</textarea><div class="foot"><button class="btn" data-sv>Save to exports\\</button><button class="btn" data-cp>Copy</button><button class="btn pri" data-x>Close</button></div>`,
    {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(); $('[data-cp]', d).onclick = () => copyText(txt); $('[data-sv]', d).onclick = () => saveExport(loc + '.events.json', txt); }}); }

/* ---------- the scene tool on the map ---------- */
function enterSceneTool(){ if (!curScene()) return; E.tool = 'scene'; loadSceneArt(); if (!E.scene) E.scene = {playing: false}; previewAt(curScene(), SC.cmd); renderHud(); renderPlayer(); $('#stTool').innerHTML = '<b>🎬 Cutscene</b> — drag actors · Shift+click walks the selected actor there'; }
function sceneActors(){ if (!E.scene) return []; if ((E.scene.playing || E.scene.paused) && E.scene.st) return [...E.scene.st.actors.values()]; const c = curScene(); if (!c || (E.tool !== 'scene' && !E.scene.pinned)) return [];
  const st = E.scene.preview; return st ? [...st.actors.values()].map(a => ({...a, sel: a.name === SC.actor})) : c.actors.map(a => ({...a, sel: a.name === SC.actor})); }
function previewAt(c, i){ if (!E.scene) E.scene = {playing: false}; E.scene.preview = i >= 0 ? simulate(c, i + 1) : simulate(c, 0); draw(); }
function actorAtTile(t){ return sceneActors().find(a => Math.round(a.x) === t.x && (Math.round(a.y) === t.y || Math.round(a.y) - 1 === t.y)); }
function sceneMapClick(t, e){
  const c = curScene(); if (!c) return; const hit = actorAtTile(t);
  if (e.shiftKey && SC.actor){ const st = simulate(c, SC.cmd + 1); const A = st.actors.get(SC.actor); if (!A) return; const dx = t.x - Math.round(A.x), dy = t.y - Math.round(A.y); if (!dx && !dy) return;
    const add = []; if (dx) add.push(`move ${SC.actor} ${dx} 0 ${dx > 0 ? 1 : 3}`); if (dy) add.push(`move ${SC.actor} 0 ${dy} ${dy > 0 ? 2 : 0}`);
    const at = SC.cmd >= 0 ? SC.cmd + 1 : c.cmds.length; structural('walk ' + SC.actor, () => c.cmds.splice(at, 0, ...add)); SC.cmd = at + add.length - 1; renderScenePanel(); previewAt(c, SC.cmd); return; }
  if (e.ctrlKey && SC.actor){ const st = simulate(c, SC.cmd + 1); const A = st.actors.get(SC.actor); if (!A) return; const at = SC.cmd >= 0 ? SC.cmd + 1 : c.cmds.length;
    structural('face', () => c.cmds.splice(at, 0, `faceDirection ${SC.actor} ${faceTo({x: Math.round(A.x), y: Math.round(A.y)}, t)}`)); SC.cmd = at; renderScenePanel(); previewAt(c, SC.cmd); return; }
  if (hit){ SC.actor = hit.name; const start = c.actors.find(a => a.name === hit.name); E.drag = {actorMove: hit.name, start: !!start && SC.cmd < 0, x0: hit.x, y0: hit.y}; renderScenePanel(); draw(); }
  else { SC.actor = null; renderScenePanel(); draw(); }
}
function sceneHover(t){}
function sceneDragActor(d, t){ const c = curScene(); const a = c.actors.find(x => x.name === d.actorMove); if (!a) return; if (SC.cmd >= 0 && !d.warned){ d.warned = true; status('Dragging sets where the actor <b>starts</b>. To move them during the scene, Shift+click a tile.'); }
  a.x = t.x; a.y = t.y; previewAt(c, SC.cmd); }
function sceneDropActor(d, t){ const c = curScene(); const a = c.actors.find(x => x.name === d.actorMove); if (!a) return; const nx = a.x, ny = a.y; a.x = d.x0; a.y = d.y0; if (nx !== d.x0 || ny !== d.y0) structural('place actor', () => { a.x = nx; a.y = ny; }); renderScenePanel(); previewAt(c, SC.cmd); }

/* ---------- the event player (follows the game's commands, roughly) ---------- */
function newState(c){ const st = {actors: new Map(), cam: {x: c.viewport.x, y: c.viewport.y}, fade: 0, fadeTo: null, log: [], t: 0, ended: false};
  for (const a of c.actors) st.actors.set(a.name, {name: a.name, x: +a.x, y: +a.y, dir: +a.dir || 0, speed: 2, path: []}); return st; }
function actorOf(st, n){ let a = st.actors.get(n); if (!a && n){ a = {name: n, x: st.cam.x, y: st.cam.y, dir: 2, speed: 2, path: [], ghost: true}; st.actors.set(n, a); } return a; }
/* apply one command. instant=true: finish at once (for previews). returns a "wait" function (true = still busy) or null */
function execCmd(st, s, instant, now){
  const t = tokens(s); const op = t[0] ? t[0].v : ''; const v = k => t[k] ? t[k].v : undefined; const num = k => +v(k) || 0;
  const cont = t.length && t[t.length - 1].v === 'true';
  switch (op){
    case 'move': { // move <actor> dx dy facing [continue]  (several actors can be in one command)
      const waits = []; let k = 1;
      while (k + 3 < t.length){ if (/^(true|false)$/.test(v(k))) break; const a = actorOf(st, v(k)); if (!a) break; const dx = num(k + 1), dy = num(k + 2), f = num(k + 3);
        if (instant){ a.x += dx; a.y += dy; a.dir = f; a.anim = null; a.showFrame = null; }
        else { a.path.push({dx, dy, f}); a.anim = null; a.showFrame = null; waits.push(a); } k += 4; }
      if (instant || cont) return null; return () => waits.some(a => a.path.length || a.moving); }
    case 'faceDirection': { const a = actorOf(st, v(1)); if (a){ a.dir = num(2); a.showFrame = null; } return null; }
    case 'warp': { const a = actorOf(st, v(1)); if (a){ a.x = num(2); a.y = num(3); a.path = []; a.moving = false; } return null; }
    case 'pause': { if (instant) return null; const end = now + num(1); return n => n < end; }
    case 'speak': case 'message': case 'splitSpeak': {
      if (instant) return null; const who = op === 'message' ? null : v(1); let txt = op === 'message' ? v(1) : (t[2] ? t[2].v : '');
      if (op === 'splitSpeak'){ const parts = String(txt).split('~'); txt = parts[st.answer ?? 0] ?? parts[0]; }
      showDialogue(who, txt); return () => !!E.scene.dlg; }
    case 'question': { // question fork<N>|null "question#answer 0#answer 1…" — picking answer N arms the next "fork"
      if (instant) return null; const fk = (v(1) || '').match(/^fork(\d+)$/i); const parts = String((t[2] && t[2].v) ?? v(2) ?? '').split('#');
      showDialogue(null, parts[0], {choices: parts.slice(1), onPick: i => { st.answer = i; st.forkOK = !!fk && i === +fk[1]; }}); return () => !!E.scene.dlg; }
    case 'quickQuestion': { // quickQuestion question#answer#answer(break)cmd\cmd(break)cmd — the picked answer's commands run next
      if (instant) return null; const parts = s.slice(op.length).trim().split('(break)'); const qa = parts[0].split('#');
      showDialogue(null, qa[0], {choices: qa.slice(1), onPick: i => { st.answer = i; const S = E.scene; if (!S || !S.cmds) return;
        const add = String(parts[i + 1] || '').split('\\').map(x => x.trim()).filter(Boolean); S.cmds.splice(S.i, 0, ...add); S.map.splice(S.i, 0, ...add.map(() => null)); }}); return () => !!E.scene.dlg; }
    case 'fork': { // fork [req] <event id> — switch to that script if the last question picked the fork answer (or the req is met)
      if (instant) return null; const id = v(t.length - 1); const req = t.length > 2 ? v(1) : null; const S = E.scene;
      const jump = sc => { S.cmds = splitTop(sc, '/').map(x => x.trim()).filter(Boolean); S.map = S.cmds.map(() => null); S.i = 0; S.fork = id; };
      let busy = false;
      const go = () => { const sc = S.c.forks && S.c.forks[id]; if (sc){ jump(sc); return; }
        busy = true; findForkAnywhere(id).then(f => { busy = false; if (E.scene !== S) return; if (!f){ st.log.push(`(fork) ${id} not found`); toast(`The fork <b>${esc(id)}</b> wasn't found in any events file, so it plays on without it.`, '', 5000); return; }
          (S.c.forks ||= {})[id] = f; jump(f); }); };
      if (req){ showDialogue(null, `Preview: does the player have “${req}”? (fork to ${id})`, {choices: ['Yes — fork', 'No — carry on'], onPick: i => { if (i === 0) go(); }}); return () => !!S.dlg || busy; }
      if (st.forkOK){ st.forkOK = false; go(); } return () => busy; }
    case 'emote': { const a = actorOf(st, v(1)); if (a) a.emote = {id: num(2), t0: now}; if (instant || cont) return null; const end = now + 1300; return n => n < end; }
    case 'showFrame': { const a = actorOf(st, v(1)); if (a){ a.showFrame = num(2); a.anim = null; } return null; }
    case 'animate': { const a = actorOf(st, v(1)); if (a){ const fr = t.slice(5).map(x => +x.v).filter(x => !isNaN(x)); if (fr.length) a.anim = {flip: v(2) === 'true', loop: v(3) === 'true', ms: num(4) || 100, frames: fr, t0: now}; if (instant && a.anim && !a.anim.loop){ a.showFrame = fr[fr.length - 1]; a.anim = null; } } return null; }
    case 'stopAnimation': { const a = actorOf(st, v(1)); if (a){ a.anim = null; a.showFrame = t[2] ? num(2) : null; } return null; }
    case 'jump': { const a = actorOf(st, v(1)); if (a && !instant){ a.jumpT = now; a.jumpH = (num(2) || 8) / 8; } return null; }
    case 'textAboveHead': { const a = actorOf(st, v(1)); if (a && !instant) a.say = {text: cleanText(v(2) || ''), until: now + 3000}; return null; }
    case 'viewport': { if (v(1) === 'move'){ const dx = num(2), dy = num(3), ms = num(4) || 1000; if (instant){ st.cam.x += dx; st.cam.y += dy; } else st.camMove = {fx: st.cam.x, fy: st.cam.y, dx, dy, t0: now, ms}; return null; }
      st.cam = {x: num(1), y: num(2)}; st.camMove = null; return null; }
    case 'positionOffset': { const a = actorOf(st, v(1)); if (a){ a.ox = (a.ox || 0) + num(2); a.oy = (a.oy || 0) + num(3); } return null; }
    case 'speed': { const a = actorOf(st, v(1)); if (a) a.speed = num(2) || 2; return null; }
    case 'addTemporaryActor': { const a = actorOf(st, v(1)); if (a){ a.x = num(4); a.y = num(5); a.dir = num(6); a.ghost = false; } return null; }
    case 'removeTemporarySprites': case 'removeSprite': return null;
    case 'makeInvisible': return null;
    case 'globalFade': { if (instant){ st.fade = 1; return null; } st.fadeTo = {from: st.fade, to: 1, t0: now, ms: 600}; const end = now + 600; return n => n < end; }
    case 'globalFadeToClear': case 'fade': { if (instant){ st.fade = 0; return null; } st.fadeTo = {from: st.fade, to: v(1) === 'unfade' || op === 'globalFadeToClear' ? 0 : 1, t0: now, ms: 600}; const end = now + 600; return n => n < end; }
    case 'playMusic': case 'playSound': case 'stopMusic': if (!instant) st.log.push(`♪ ${s}`); return null;
    case 'end': st.ended = true; return null;
    case 'skippable': case '': return null;
    case 'BinningRevampedJunimo': case 'binningrevampedjunimo': return cjCommand(st, s, instant);
    default: if (!instant) st.log.push(`(skipped) ${op}`); return null;
  }
}
function simulate(c, n){ const st = newState(c); for (let i = 0; i < Math.min(n, c.cmds.length); i++){ execCmd(st, c.cmds[i], true, 0); if (st.ended) break; } for (const a of st.actors.values()) if (a.ghost && a.x === st.cam.x && a.y === st.cam.y) {} return st; }
function stepActors(st, dt, now){
  cjStep(st, dt);
  for (const a of st.actors.values()){
    if (!a.path.length){ a.moving = false; continue; }
    const seg = a.path[0]; if (!seg.started){ seg.started = true; seg.rx = seg.dx; seg.ry = seg.dy; }
    const spd = (a.speed || 2) * 60 / 64 * dt / 1000; a.moving = true;
    if (seg.rx){ const s = Math.sign(seg.rx); a.dir = s > 0 ? 1 : 3; const d = Math.min(Math.abs(seg.rx), spd); a.x += s * d; seg.rx -= s * d; if (Math.abs(seg.rx) < 1e-6){ seg.rx = 0; a.x = Math.round(a.x); } }
    else if (seg.ry){ const s = Math.sign(seg.ry); a.dir = s > 0 ? 2 : 0; const d = Math.min(Math.abs(seg.ry), spd); a.y += s * d; seg.ry -= s * d; if (Math.abs(seg.ry) < 1e-6){ seg.ry = 0; a.y = Math.round(a.y); } }
    if (!seg.rx && !seg.ry){ a.dir = seg.f; a.path.shift(); if (!a.path.length) a.moving = false; }
  }
}
function scenePlay(c, from, opts = {}){
  sceneStop(true); if (!c) return; loadSceneArt(); from = clamp(from, 0, c.cmds.length);
  const st = from > 0 ? simulate(c, from) : newState(c); for (const a of st.actors.values()){ a.path = []; a.anim = a.anim || null; }
  E.scene = {playing: true, paused: false, c, st, i: from, wait: null, last: performance.now(), speed: pref('scSpeed', 1), dlg: null, showNames: false, stopAfter: opts.stopAfter ?? null, cmds: c.cmds.slice(), map: c.cmds.map((_, k) => k), fork: null};
  E.tool = 'scene'; if (!opts.noJump) follow(st, true); renderPlayer(); renderHud(); draw(); sceneLoop();
}
function sceneLoop(){
  const S = E.scene; if (!S || !S.playing) return;
  const real = performance.now(); const dt = Math.min(100, real - S.last) * S.speed; S.last = real; S.clock = (S.clock || 0) + dt; const now = S.clock;
  stepActors(S.st, dt, now);
  if (S.st.camMove){ const k = clamp((now - S.st.camMove.t0) / S.st.camMove.ms, 0, 1); S.st.cam = {x: S.st.camMove.fx + S.st.camMove.dx * k, y: S.st.camMove.fy + S.st.camMove.dy * k}; if (k >= 1) S.st.camMove = null; }
  if (S.st.fadeTo){ const f = S.st.fadeTo; const k = clamp((now - f.t0) / f.ms, 0, 1); S.st.fade = f.from + (f.to - f.from) * k; if (k >= 1) S.st.fadeTo = null; }
  $('#fade').style.opacity = S.st.fade;
  let guard = 0;
  while (!S.wait || !S.wait(now)){
    if (S.wait) S.wait = null;
    if (S.stopAfter != null && S.i > S.stopAfter){ if (![...S.st.actors.values()].some(a => a.moving)){ S.stopAfter = null; scenePause(); return; } break; }
    if (S.st.ended || S.i >= S.cmds.length){ if (!S.st.actors.size || ![...S.st.actors.values()].some(a => a.moving)){ finishScene(); return; } break; }
    const cmd = S.cmds[S.i]; if (S.map[S.i] != null) SC.cmd = S.map[S.i]; S.i++; S.wait = execCmd(S.st, cmd, false, now); markRunning();
    if (++guard > 200) break;
  }
  if (S.dlg && S.auto && now > S.dlg.autoAt && !(S.dlg.choices && S.dlg.page >= S.dlg.pages.length - 1)) sceneAdvance();
  follow(S.st); renderPlayer(); draw(); requestAnimationFrame(sceneLoop);
}
function scenePause(){ const S = E.scene; if (!S || !S.playing) return; S.playing = false; S.paused = true; renderPlayer(); draw(); }
function sceneResume(){ const S = E.scene; if (!S || !S.paused) return; S.paused = false; S.playing = true; S.last = performance.now(); renderPlayer(); sceneLoop(); }
function scenePos(){ const S = E.scene; return S && (S.playing || S.paused) ? S.i : SC.cmd + 1; } // commands done
function sceneSetPos(c, p){ // jump (instantly) to "p commands done", paused there
  sceneStop(true); p = clamp(p, 0, c.cmds.length); SC.cmd = p - 1; const st = simulate(c, p); for (const a of st.actors.values()){ a.path = []; a.moving = false; }
  E.scene = {playing: false, paused: true, c, st, i: p, wait: null, last: performance.now(), speed: pref('scSpeed', 1), dlg: null, clock: 0, cmds: c.cmds.slice(), map: c.cmds.map((_, k) => k), fork: null}; E.tool = 'scene';
  if (pref('scFollow', true)) snapCam(st); markRunning(); renderPlayer(); renderHud(); draw(); if ($('#p-scene').classList.contains('on')) renderScenePanel(); }
function sceneTransport(what){
  const c = curScene(); if (!c) return; const S = E.scene;
  switch (what){
    case 'play': if (S && S.playing) scenePause(); else if (S && S.paused && S.c === c && S.i < (S.cmds || c.cmds).length) sceneResume(); else scenePlay(c, scenePos() >= c.cmds.length ? 0 : scenePos(), {noJump: !pref('scFollow', true)}); break;
    case 'start': sceneSetPos(c, 0); break;
    case 'back': sceneSetPos(c, scenePos() - 1); break;
    case 'fwd': { const p = scenePos(); if (p >= c.cmds.length) return; if (S && S.paused && S.c === c){ S.stopAfter = S.i; sceneResume(); } else scenePlay(c, p, {stopAfter: p, noJump: true}); break; }
    case 'end': sceneSetPos(c, c.cmds.length); break;
    case 'stop': sceneStop(); break;
    case 'snap': { const on = !pref('scFollow', true); setPref('scFollow', on); if (on){ const st = S && S.st ? S.st : simulate(c, SC.cmd + 1); snapCam(st); } renderPlayer(); draw(); break; }
  }
}
function snapCam(st){ E.cam.z = Math.max(E.cam.z, 2.5); E.cam.x = (st.cam.x + .5) * TILE - viewW() / 2 / E.cam.z; E.cam.y = (st.cam.y + .5) * TILE - viewH() / 2 / E.cam.z; updZoom(); drawMini(); }
function follow(st, jump){ if (!pref('scFollow', true)) return; if (jump){ snapCam(st); return; } const tx = (st.cam.x + .5) * TILE - viewW() / 2 / E.cam.z, ty = (st.cam.y + .5) * TILE - viewH() / 2 / E.cam.z; E.cam.x += (tx - E.cam.x) * .12; E.cam.y += (ty - E.cam.y) * .12; }
function markRunning(){ $$('#cmdList .cmd').forEach(el => el.classList.toggle('run', +el.dataset.ci === SC.cmd)); const el = $(`#cmdList .cmd[data-ci="${SC.cmd}"]`); if (el) el.scrollIntoView({block: 'nearest'}); }
function finishScene(){ const S = E.scene; status('Cutscene finished' + (S && S.st.log.length ? ` · ${S.st.log.filter(l => l.startsWith('(skipped')).length} commands skipped in preview` : '')); const c = S && S.c; if (c) sceneSetPos(c, c.cmds.length); else sceneStop(); }
function sceneStop(quiet){ const S = E.scene; if (!S) return; S.playing = false; S.paused = false; hideDialogue(); $('#fade').style.opacity = 0; E.scene = {playing: false}; if (quiet) return; if (curScene()) previewAt(curScene(), SC.cmd); renderPlayer(); renderHud(); draw(); markRunning(); }
function renderPlayer(){
  const p = $('#player'); const c = curScene(); const S = E.scene; const live = S && (S.playing || S.paused);
  if (!E.map || !c || (E.tool !== 'scene' && !live)){ p.classList.remove('on'); return; } p.classList.add('on');
  const fol = pref('scFollow', true); const sig = (S && S.playing ? 'p' : 's') + fol;
  if (p.dataset.sig !== sig){ p.dataset.sig = sig; const k = a => esc(keyOf(a));
    p.innerHTML = `<button class="btn sm" data-t="start" title="Back to the start">⏮</button><button class="btn sm" data-t="back" title="Step back one command (${k('scene.back')})">◀</button>
      <button class="btn sm pri" data-t="play" title="Play / pause (${k('scene.play')})" style="min-width:40px;justify-content:center">${S && S.playing ? '❚❚' : '▶'}</button><button class="btn sm" data-t="fwd" title="Play the next command, then pause (${k('scene.fwd')})">▶|</button>
      <button class="btn sm" data-t="end" title="Jump to the end">⏭</button><button class="btn sm" data-t="stop" title="Stop">⏹</button>
      <span class="small" id="plInfo" style="min-width:110px;text-align:center"></span>
      <button class="btn sm ${fol ? 'on' : ''}" data-t="snap" title="Camera follows the cutscene's viewport (click to snap to it now)">🎥 Follow</button>
      <select id="plSpd" data-nocombo title="Speed">${[.25, .5, 1, 1.5, 2, 4].map(v => `<option value="${v}" ${pref('scSpeed', 1) == v ? 'selected' : ''}>${v}×</option>`).join('')}</select>
      <label class="small" style="white-space:nowrap"><input type="checkbox" id="plNames" ${pref('scNames', false) ? 'checked' : ''}> names</label>`;
    $$('[data-t]', p).forEach(b => b.onclick = () => sceneTransport(b.dataset.t));
    $('#plSpd', p).onchange = e => { setPref('scSpeed', +e.target.value); if (E.scene) E.scene.speed = +e.target.value; };
    $('#plNames', p).onchange = e => { setPref('scNames', e.target.checked); draw(); }; }
  const pos = scenePos(); const L = S && S.cmds && (S.playing || S.paused) ? S.cmds : c.cmds; const cur = L[pos - 1];
  $('#plInfo', p).innerHTML = `${S && S.fork ? `<b>fork ${esc(S.fork)}</b> · ` : ''}${pos} / ${L.length}${cur ? ` · <span class="dim">${esc(cmdOp(cur))}</span>` : ' · start'}`;
  if (S) { S.auto = pref('scAuto', false); S.showNames = pref('scNames', false); }
}
function drawSceneOverlay(c, t){}
function cleanText(s){ return String(s || '').replace(/\$[a-z]\b|\$\d+/gi, '').replace(/@/g, 'Farmer').replace(/\^.*$/, '').replace(/%[a-z]+/gi, '…').trim(); }
function showDialogue(who, txt, opts = {}){
  let raw = String(txt || ''); let choices = opts.choices || null, onPick = opts.onPick || null;
  const y = raw.match(/\$y\s*'(.*)'/); // $y 'question_answer_reply_answer_reply…' in dialogue
  if (y && !choices){ const seg = y[1].split('_'); raw = raw.replace(y[0], seg[0]); const ans = [], rep = []; for (let i = 1; i + 1 < seg.length; i += 2){ ans.push(seg[i]); rep.push(seg[i + 1]); }
    choices = ans; onPick = i => { if (E.scene && rep[i]) showDialogue(who, rep[i]); }; }
  const pages = raw.split(/#\$[be]#/).map(p => p.trim()).filter(Boolean); if (!pages.length) pages.push('');
  E.scene.dlg = {who, pages, page: 0, autoAt: 0, choices: choices && choices.length ? choices : null, onPick, hi: 0}; renderDialogue();
}
function pickChoice(i){ const S = E.scene; const d = S && S.dlg; if (!d || !d.choices || d.page < d.pages.length - 1 || i < 0 || i >= d.choices.length) return;
  S.dlg = null; renderDialogue(); if (d.onPick) d.onPick(i); S.st.log.push(`(answer) ${d.choices[i]}`); }
function renderDialogue(){
  const S = E.scene; const d = S && S.dlg; const box = $('#dlgBox'); if (!d){ box.classList.remove('on'); return; }
  const raw = d.pages[d.page]; const pm = raw.match(/\$(h|s|u|l|a|\d+)\b/); const pi = pm ? ({h: 1, s: 2, u: 3, l: 4, a: 5}[pm[1]] ?? +pm[1]) : 0;
  const text = cleanText(raw); $('#dlgWho').textContent = d.who ? d.who.replace(/^farmer$/i, 'Farmer') : ''; $('#dlgText').textContent = text; box.classList.add('on');
  const ask = d.choices && d.page >= d.pages.length - 1; box.classList.toggle('ask', !!ask);
  if (ask){ const ul = document.createElement('div'); ul.className = 'dlgChoices'; d.choices.forEach((c, i) => { const b = document.createElement('div'); b.className = 'dlgCh' + (i === d.hi ? ' hi' : ''); b.innerHTML = `<span class="n">${i + 1}</span>${esc(cleanText(c))}`;
      b.onclick = e => { e.stopPropagation(); pickChoice(i); }; b.onmouseenter = () => { d.hi = i; $$('.dlgCh', box).forEach((x, k) => x.classList.toggle('hi', k === i)); }; ul.appendChild(b); }); $('#dlgText').appendChild(ul); }
  d.autoAt = S.clock + 1200 + text.length * 35;
  const pc = $('#dlgPortrait'); const g = pc.getContext('2d'); g.clearRect(0, 0, pc.width, pc.height); pc.style.display = 'none';
  const pf = d.who && (AS.chars.find(c => c.name.toLowerCase() === d.who.toLowerCase()) || {}).portrait;
  if (pf) imgOf(pf).then(im => { if (!im || !E.scene || E.scene.dlg !== d) return; const cols = Math.max(1, Math.floor(im.width / 64)); g.imageSmoothingEnabled = false; g.drawImage(im, (pi % cols) * 64, Math.floor(pi / cols) * 64, 64, 64, 0, 0, 128, 128); pc.style.display = ''; });
}
function sceneAdvance(){ const S = E.scene; if (!S || !S.dlg) return; const d = S.dlg; if (d.choices && d.page >= d.pages.length - 1){ pickChoice(d.hi || 0); return; } if (d.page < d.pages.length - 1){ d.page++; renderDialogue(); } else { S.dlg = null; renderDialogue(); } }
function hideDialogue(){ $('#dlgBox').classList.remove('on'); }

/* ---------- the game's (and mods') events for this location, listed in the Scenes tab ---------- */
const GEV = {loc: null, key: '', list: null, loading: false};
function sceneLocGuess(m){ return (m.origin && m.origin.name) || (m.src && m.src.kind !== 'new' && m.src.name) || m.name; }
function eventLocations(){ const out = new Map();
  for (const [k, fs] of AS.events) out.set(k, stripExt(fs[0].file.name));
  for (const e of CSEV.list) if (!out.has(e.loc.toLowerCase())) out.set(e.loc.toLowerCase(), e.loc);
  for (const e of CP.eventEdits) if (!out.has(e.loc.toLowerCase())) out.set(e.loc.toLowerCase(), e.loc);
  return [...out.entries()].sort((a, b) => a[1].localeCompare(b[1])); }
function isEventScript(v){ if (typeof v !== 'string') return false; const s = splitTop(v, '/'); return s.length >= 3 && /^-?\d+\s+-?\d+/.test((s[1] || '').trim()); }
async function gameEventsFor(loc){
  const l = String(loc).toLowerCase(); const evs = [];
  const pool = {}; // every entry of this location's events (forks are plain keys there)
  for (const f of AS.events.get(l) || []){ try { const o = parseLoose(await f.file.text()) || {}; for (const [k, v] of Object.entries(o)){ if (typeof v === 'string') pool[k] = v; if (isEventScript(v)) evs.push({k, v, from: 'game', pool}); } } catch(e){} }
  for (const e of CP.eventEdits) if (e.loc.toLowerCase() === l) for (const [k, v] of Object.entries(e.entries || {})){ const vv = typeof v === 'string' ? e.tok(v) : v; if (typeof vv === 'string') pool[e.tok(k)] = vv; if (isEventScript(vv)) evs.push({k: e.tok(k), v: vv, from: e.pack.name, pool}); }
  for (const e of await csEventsAll()) if (locMatches(e.loc, loc)) evs.push(e);
  return evs;
}
async function loadGameEvents(loc){ const key = String(loc).toLowerCase() + '|' + AS.ver; if (GEV.key === key && (GEV.list || GEV.loading)) return;
  GEV.loc = loc; GEV.key = key; GEV.list = null; GEV.loading = true; await csEventsAll(); const list = await gameEventsFor(loc); if (GEV.key !== key) return; GEV.list = list; GEV.loading = false; renderScenePanel(); }
const FORKS_ALL = {ver: -1, map: null};
async function findForkAnywhere(id){ // forks of events that change location live in that location's file
  if (FORKS_ALL.ver !== AS.ver){ const map = {}; for (const fs of AS.events.values()) for (const f of fs){ try { for (const [k, v] of Object.entries(parseLoose(await f.file.text()) || {})) if (typeof v === 'string' && !isEventScript(v) && map[k] == null) map[k] = v; } catch(e){} }
    for (const e of CP.eventEdits) for (const [k, v] of Object.entries(e.entries || {})){ const vv = typeof v === 'string' ? e.tok(v) : v; if (typeof vv === 'string' && !isEventScript(vv)) map[e.tok(k)] = vv; }
    FORKS_ALL.map = map; FORKS_ALL.ver = AS.ver; }
  return FORKS_ALL.map[id] || null; }
function collectForks(v, pool){ const out = {}; if (!pool) return out; const todo = [v];
  while (todo.length){ const sc = todo.pop(); for (const cmd of splitTop(sc, '/')){ const t = tokens(cmd.trim()); if (!t.length || t[0].v !== 'fork') continue; const id = t[t.length - 1].v; if (out[id] != null || typeof pool[id] !== 'string') continue; out[id] = pool[id]; todo.push(pool[id]); } }
  return out; }
function playGameEvent(ev, play){
  const m = E.map; const id = splitTop(ev.k, '/')[0]; let i = m.cutscenes.findIndex(c => c.id === id && c.src === ev.from);
  if (i < 0){ const c = scriptToScene(ev.k, ev.v); c.name = c.id + ` (${ev.from})`; c.src = ev.from; c.forks = collectForks(ev.v, ev.pool); structural('import cutscene', () => m.cutscenes.push(c)); i = m.cutscenes.length - 1; }
  else if (ev.pool && !m.cutscenes[i].forks) m.cutscenes[i].forks = collectForks(ev.v, ev.pool);
  SC.sel = i; SC.cmd = -1; renderScenePanel(); enterSceneTool(); const c = m.cutscenes[i];
  if (play) scenePlay(c, 0); else centerOn(c.viewport.x, c.viewport.y, Math.max(E.cam.z, 2.5));
}
function gameEventsHTML(){
  const m = E.map; const locs = eventLocations(); const loc = (GEV.pickMap === m && GEV.locPick) || sceneLocGuess(m); loadGameEvents(loc);
  const cur = String(loc).toLowerCase(); const opts = locs.map(([k, n]) => `<option value="${esc(n)}" ${k === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const list = GEV.list || []; const q = (GEV.q || '').toLowerCase();
  const rows = list.filter(e => !q || (e.k + ' ' + e.from).toLowerCase().includes(q) || e.v.toLowerCase().includes(q));
  return `<details class="sec" id="gevDet" ${pref('gevOpen', true) ? 'open' : ''}><summary>🎮 Game &amp; mod events <span class="dim">${GEV.loading ? '…' : list.length}</span></summary><div class="in">
    <div class="row"><span class="dim">Location</span><select id="gevLoc" data-combo class="grow">${locs.some(([k]) => k === cur) ? '' : `<option selected value="${esc(loc)}">${esc(loc)} (no events)</option>`}${opts}</select></div>
    ${list.length > 8 ? `<input id="gevQ" placeholder="Filter by id, NPC, command…" value="${esc(GEV.q || '')}" style="width:100%;margin-top:4px">` : ''}
    ${GEV.loading ? '<div class="dim small">Reading events…</div>' : rows.length ? `<div class="list" style="max-height:240px;overflow:auto;margin-top:4px">${rows.map(e => { const parts = splitTop(e.k, '/'); const on = m.cutscenes.some(c => c.id === parts[0] && c.src === e.from);
      return `<div class="li" data-gev="${list.indexOf(e)}" title="${esc(e.k)}"><span class="nm">${esc(parts[0])}${on ? ' <span class="dim">✓</span>' : ''}</span><span class="sub" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.from)}${parts.length > 1 ? ' · ' + esc(parts.slice(1).join(' / ')) : ''}</span><button class="btn sm" data-gplay title="Play it on this map">▶</button></div>`; }).join('')}</div>
      <div class="small mut" style="margin-top:4px">▶ plays it; clicking the name opens it in the editor. Either adds it to this map's cutscenes (Ctrl+Z takes it back).</div>`
      : `<div class="small mut" style="margin-top:4px">No events for ${esc(loc)}${AS.state.vanilla !== 'ok' ? ' — connect Game content (Sources)' : ''}. Pick another location above.${AS.state.src !== 'ok' ? ' Cutscenes a C# mod builds in code are found once its project is connected as <b>Mod source</b> (Sources tab).' : ''}</div>`}
  </div></details>`;
}
function bindGameEvents(p){
  const d = $('#gevDet', p); if (!d) return; d.ontoggle = () => setPref('gevOpen', d.open);
  const sel = $('#gevLoc', p); if (sel) sel.onchange = e => { GEV.locPick = e.target.value; GEV.pickMap = E.map; GEV.q = ''; renderScenePanel(); };
  const q = $('#gevQ', p); if (q) q.oninput = e => { GEV.q = e.target.value; clearTimeout(GEV.t); GEV.t = setTimeout(() => { renderScenePanel(); const n = $('#gevQ'); if (n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 150); };
  $$('[data-gev]', p).forEach(el => { const ev = GEV.list[+el.dataset.gev]; el.onclick = e => playGameEvent(ev, !!e.target.closest('[data-gplay]')); });
}
