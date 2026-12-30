/* ================================================================ startup, keys, wiring */
let TRIED_LAST = false, LIB_LOADED = false;
async function afterSourcesChanged(){
  if (AS.state.work === 'ok' && !LIB_LOADED){ LIB_LOADED = true; await loadLibFromWork(); }
  SPRITE.clear(); renderLibrary(); renderSources(); renderPaletteSheets(); FP.limit = 240; renderFurnPanel(); renderStamps(); renderEmpty();
  if ($('#p-chars').classList.contains('on')) renderCharsPanel();
  if (E.map && E.map.tilesets.some(t => !t.img)) { for (const t of E.map.tilesets) if (!t.img) t.file = null; await loadSheetImages(E.map); draw(); drawMini(); }
  if (E.map) draw();
  await restoreTabs();
}
function toggleView(k){ E.view[k] = !E.view[k]; setPref('view', E.view); syncView(); if (k === 'light' && E.map){ invalidateAll(); E.map._lm = null; if ($('#p-mapprops').classList.contains('on')) renderMapProps(); } draw(); }
function syncView(){ $$('#viewSeg [data-view]').forEach(b => b.classList.toggle('on', !!E.view[b.dataset.view])); }
function showHelp(){
  const K = (k, d) => `<div><span>${d}</span><span>${k.split(' ').map(x => `<kbd>${x}</kbd>`).join(' ')}</span></div>`;
  const groups = {}; for (const [a, [l, , g]] of Object.entries(ACTIONS)) (groups[g] ||= []).push(K(keyOf(a), l));
  modal(`<h2>Keys &amp; tips</h2><div class="khelp">${Object.entries(groups).map(([g, l]) => `<h4>${g}</h4>${l.join('')}`).join('')}
    <h4>Mouse</h4>${K('Wheel', 'Zoom at the mouse')}${K('Space drag', 'Pan (or middle mouse)')}${K('Right-drag', 'Copy tiles from the map')}${K('Shift Right-drag', '…from every layer')}${K('Alt click', 'Eyedropper')}${K('Shift click', 'Brush: straight line')}${K('Arrows', 'Pan')}
    <h4>File &amp; edit</h4>${K('Ctrl S', 'Save')}${K('Ctrl Shift S', 'Save as')}${K('Ctrl N', 'New map')}${K('Ctrl O', 'Find a map')}${K('Ctrl Z', 'Undo')}${K('Ctrl Y', 'Redo')}${K('Ctrl C', 'Copy')}${K('Ctrl X', 'Cut')}${K('Ctrl V', 'Paste as brush')}${K('Del', 'Clear selection / delete furniture')}${K('Esc', 'Cancel / deselect')}
    <h4>Cutscenes</h4>${K('Shift click', 'Walk the selected actor there')}${K('Ctrl click', 'Turn to face')}${K('Space', 'Next line while playing')}
  </div><div class="row" style="margin-top:8px"><button class="btn" data-kb>⌨ Change keys…</button></div>
  <h3 style="margin-top:14px">How it fits together</h3><div class="small mut" style="line-height:1.5">
   <b>Sources</b>: connect your Stardew Assets folder once (Vanilla = game content, Mods, New = workspace), or each folder on its own; they're reloaded on every start (pick <i>Allow on every visit</i> in Chrome).<br>
   <b>Game and mod maps</b> open read-only — saving always asks for a new name in your workspace. Your own maps save in place, with a backup autosaved every 45 seconds.<br>
   <b>Walkable filter</b> (K): green stripes = walkable, red = blocked (Buildings layer without Passable), blue = water, orange = furniture, dark = no floor.<br>
   <b>Furniture</b> rotates like it does in the game and stays a whole piece while you edit; when saved it's written into the map's layers (bottom on Buildings, top on Front, rugs on Back2), and its placement is kept in <code>Name.mapcreator.json</code> so it stays editable.<br>
   <b>Cutscenes</b> are game events; they play on the map with each character's real walking frames, emotes and dialogue boxes, and export as Data/Events for Content Patcher.</div>
  <div class="foot"><button class="btn pri" data-x>Close</button></div>`, {wide: true, onOpen: d => { $('[data-x]', d).onclick = () => closeModal(); $('[data-kb]', d).onclick = () => { closeModal(); setTimeout(keysDialog, 50); }; }});
}
function isTyping(e){ const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }
function onKey(e){
  if ($('#dlg').open) return;
  const k = e.key, ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k.toLowerCase() === 's'){ e.preventDefault(); saveMap(e.shiftKey); return; }
  if (ctrl && k.toLowerCase() === 'n'){ e.preventDefault(); newMapDialog(); return; }
  if (ctrl && k.toLowerCase() === 'o'){ e.preventDefault(); showLeft('lib'); $('#libSearch').focus(); return; }
  if (isTyping(e)) return;
  if (E.scene && E.scene.playing && E.scene.dlg && E.scene.dlg.choices && E.scene.dlg.page >= E.scene.dlg.pages.length - 1){ const d = E.scene.dlg;
    if (/^[1-9]$/.test(k)){ e.preventDefault(); pickChoice(+k - 1); return; }
    if (k === 'ArrowDown' || k === 'ArrowUp' || k.toLowerCase() === 's' || k.toLowerCase() === 'w'){ e.preventDefault(); d.hi = (d.hi + (k === 'ArrowDown' || k.toLowerCase() === 's' ? 1 : -1) + d.choices.length) % d.choices.length; renderDialogue(); return; }
    if (k === ' ' || k === 'Enter'){ e.preventDefault(); pickChoice(d.hi || 0); return; } }
  if (E.scene && E.scene.playing){ const a0 = KEYMAP.get(keyDesc(e)); if (E.scene.dlg && (k === ' ' || k === 'Enter')){ e.preventDefault(); sceneAdvance(); } else if (a0 && a0.startsWith('scene.')){ e.preventDefault(); runAction(a0, e); } else if (k === ' '){ e.preventDefault(); sceneAdvance(); } else if (k === 'Escape') sceneStop(); return; }
  if (ctrl && k.toLowerCase() === 'z'){ e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (ctrl && k.toLowerCase() === 'y'){ e.preventDefault(); redo(); return; }
  if (ctrl && k.toLowerCase() === 'c'){ e.preventDefault(); copySel(false); return; }
  if (ctrl && k.toLowerCase() === 'x'){ e.preventDefault(); copySel(true); return; }
  if (ctrl && k.toLowerCase() === 'v'){ e.preventDefault(); paste(); return; }
  if (ctrl) return;
  if (k === ' '){ e.preventDefault(); if (!SPACE){ SPACE = true; cv().classList.add('pan'); } return; }
  if (!E.map && k !== '?') return;
  const kd = keyDesc(e); const act = kd && !e.altKey && KEYMAP.get(kd);
  if (act && (E.map || act === 'help' || act === 'keys' || act === 'files.refresh')){ if (runAction(act, e) !== false) { e.preventDefault(); return; } }
  if (!E.map) return;
  switch (k){
    case 'Delete': case 'Backspace': if (E.tool === 'junimo' && JSEL && (E.map.junimos || []).includes(JSEL)){ removeJunimo(JSEL); } else if (E.tool === 'light' && LT.sel >= 0){ removeLight(LT.sel); } else if (E.furnHeld){ removeHeld(); } else if (E.tool === 'furn' && E.furnSel) deleteSelFurn(); else if (E.sel) deleteSel(); break;
    case 'Escape': // cancel what's in progress; otherwise go back to the Select tool; on Select, clear the selection
      if (E.furnHeld){ putBackHeld(); } else if (E.rectStart){ E.rectStart = null; E.drag = null; } else if (E.pick){ E.pick = null; }
      else if (E.tool !== 'select'){ setTool('select'); status('Select tool'); }
      else if (E.sel){ E.sel = null; } else if (E.furnSel){ E.furnSel = null; renderFurnSel(); } else if (E.inspect){ E.inspect = null; renderInspect(); } else if (E.mark){ E.mark = null; }
      renderHud(); renderInfo(); draw(); break;
    case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': { e.preventDefault(); const s = 64 / E.cam.z * (e.shiftKey ? 4 : 1); if (k === 'ArrowLeft') E.cam.x -= s; if (k === 'ArrowRight') E.cam.x += s; if (k === 'ArrowUp') E.cam.y -= s; if (k === 'ArrowDown') E.cam.y += s; draw(); drawMini(); break; }
  }
}
function bindResizer(side){
  const el = document.createElement('div'); el.className = 'resizer'; const aside = $(side === 'l' ? '#left' : '#right'); aside.style.position = 'relative'; el.style[side === 'l' ? 'right' : 'left'] = '-3px'; aside.appendChild(el);
  el.onpointerdown = e => { el.setPointerCapture(e.pointerId); const x0 = e.clientX, w0 = aside.getBoundingClientRect().width;
    el.onpointermove = ev => { const w = clamp(w0 + (side === 'l' ? ev.clientX - x0 : x0 - ev.clientX), 200, 640); document.documentElement.style.setProperty(side === 'l' ? '--lw' : '--rw', w + 'px'); resizeCanvas(); };
    el.onpointerup = () => { el.onpointermove = null; setPref(side + 'w', aside.getBoundingClientRect().width); }; };
  const w = pref(side + 'w', 0); if (w) document.documentElement.style.setProperty(side === 'l' ? '--lw' : '--rw', w + 'px');
}
async function init(){
  // tabs
  $$('#ltabs button').forEach(b => b.onclick = () => showLeft(b.dataset.t));
  $$('#rtabs button').forEach(b => b.onclick = () => { showRight(b.dataset.t); if (b.dataset.t === 'scene' && curScene()) enterSceneTool(); else if (E.tool === 'scene' && !(E.scene && E.scene.playing)) setTool('brush'); });
  $$('#libSeg .btn').forEach(b => b.onclick = () => { LIBTAB = b.dataset.lib; setPref('libTab', LIBTAB); renderLibrary(); });
  $('#libSearch').oninput = () => renderLibrary(); $('#libClear').onclick = () => { $('#libSearch').value = ''; renderLibrary(); };
  $('#libSearch').onkeydown = e => { if (e.key === 'Escape'){ e.target.value = ''; renderLibrary(); } if (e.key === 'Enter'){ const f = $('#libList [data-k]'); if (f) f.click(); } };
  // top bar
  $('#bNew').onclick = newMapDialog; $('#bOpen').onclick = () => { showLeft('lib'); $('#libSearch').focus(); };
  $('#bSave').onclick = () => saveMap(false); $('#bSaveAs').onclick = () => saveMap(true); $('#bExport').onclick = exportMenu;
  $('#bUndo').onclick = undo; $('#bRedo').onclick = redo; $('#bHelp').onclick = showHelp; $('#bKeys').onclick = keysDialog; $('#bRefresh').onclick = refreshFiles;
  $$('#viewSeg [data-view]').forEach(b => b.onclick = () => toggleView(b.dataset.view)); syncView();
  $('#season').value = E.season; $('#season').onchange = async e => { E.season = e.target.value; setPref('season', E.season); if (E.map){ for (const t of E.map.tilesets) t.season = null; await loadSheetImages(E.map); draw(); drawMini(); } };
  $('#zoomLbl').onclick = () => { fitView(); draw(); drawMini(); }; $('#zoomLbl').style.cursor = 'pointer';
  // canvas
  const c = cv(); c.addEventListener('pointerdown', onDown); c.addEventListener('pointermove', onMove); c.addEventListener('pointerup', onUp); c.addEventListener('pointercancel', onUp);
  c.addEventListener('wheel', onWheel, {passive: false}); c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('pointerleave', () => { E.hover = null; draw(); });
  const mini = $('#mini'); mini.onpointerdown = e => { mini.setPointerCapture(e.pointerId); miniNav(e); mini.onpointermove = miniNav; }; mini.onpointerup = () => mini.onpointermove = null;
  $('#dlgBox').onclick = sceneAdvance;
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', e => { if (e.key === ' '){ SPACE = false; cv().classList.remove('pan'); } });
  window.addEventListener('resize', () => { resizeCanvas(); drawMini(); });
  window.addEventListener('beforeunload', e => { if (anyDirty()){ e.preventDefault(); e.returnValue = ''; } });
  new ResizeObserver(() => resizeCanvas()).observe($('#cv'));
  bindResizer('l'); bindResizer('r');
  showLeft(pref('ltab', 'lib')); showRight(pref('rtab', 'tiles'));
  resizeCanvas(); renderSources(); renderLibrary(); renderAllPanels(); updUndo(); setTool('brush');
  setInterval(() => { if (E.dirty) autosave(); }, 60000);
  if (!window.showDirectoryPicker) toast('This app needs <b>Chrome or Edge</b> to read your folders.', 'bad', 10000);
  const need = await restoreFolders();
  if (need.length) status(`Click <b>Reconnect folders</b> to reload ${need.map(k => KINDS[k].label).join(', ')}`);
  await afterSourcesChanged();
  setTimeout(backgroundCheck, 1500);
}
window.addEventListener('DOMContentLoaded', init);
