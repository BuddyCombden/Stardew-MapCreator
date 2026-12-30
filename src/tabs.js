/* ================================================================ map tabs, refreshing files */
const TABS = []; let TAB = -1;
const TAB_FIELDS = ['map', 'undo', 'redo', 'dirty', 'layer', 'sel', 'inspect', 'furnSel', 'mark'];
function saveTabState(){ if (TAB < 0 || !TABS[TAB]) return; const t = TABS[TAB]; for (const f of TAB_FIELDS) t[f] = E[f]; t.cam = {...E.cam}; t.sc = {...SC}; }
function loadTabState(i){ const t = TABS[i]; for (const f of TAB_FIELDS) E[f] = t[f]; if (t.cam) E.cam = {...t.cam}; SC = t.sc ? {...t.sc} : {sel: 0, cmd: -1, actor: null}; }
function leaveTransient(){ if (E.furnHeld) putBackHeld(); if (E.scene && (E.scene.playing || E.scene.paused)) sceneStop(true); E.scene = {playing: false}; E.rectStart = null; E.pick = null; E.drag = null; E.op = null; FILLC = null; if (E.tool === 'scene') E.tool = 'select'; }
function tabKey(t){ const m = t.map; return m && (m.savedRel ? 'work:' + m.savedRel.toLowerCase() : m.src && m.src.key) || null; }
async function openMapInTab(map){ // a new tab, made active
  leaveTransient(); saveTabState(); TABS.push({}); TAB = TABS.length - 1;
  await attachMap(map); saveTabState(); renderTabs(); rememberTabs();
}
async function switchTab(i){
  if (i === TAB || !TABS[i]) return; leaveTransient(); saveTabState(); TAB = i; loadTabState(i);
  const m = E.map; if (m.needsSheets){ m.needsSheets = false; await reloadSheets(m); }
  updZoom(); renderAllPanels(); renderLibrary(); renderTabs(); draw(); drawMini(); renderPlayer(); rememberTabs();
}
async function closeTab(i){
  const t = i === TAB ? null : TABS[i]; const dirty = t ? t.dirty : E.dirty; const map = t ? t.map : E.map;
  if (dirty && !(await confirmBox('Close without saving?', `<b>${esc(map.name)}</b> has changes that aren't saved.`, 'Close it', true))) return;
  if (i === TAB){ leaveTransient(); TABS.splice(i, 1); TAB = -1;
    if (TABS.length){ const n = Math.min(i, TABS.length - 1); TAB = n; loadTabState(n); if (E.map.needsSheets){ E.map.needsSheets = false; await reloadSheets(E.map); } }
    else { E.map = null; E.undo = []; E.redo = []; E.dirty = false; E.sel = null; E.inspect = null; E.furnSel = null; } }
  else { TABS.splice(i, 1); if (i < TAB) TAB--; }
  updZoom(); renderAllPanels(); renderLibrary(); renderTabs(); draw(); drawMini(); renderPlayer(); rememberTabs();
}
function findTab(key){ for (let i = 0; i < TABS.length; i++){ const k = i === TAB ? (E.map && (E.map.savedRel ? 'work:' + E.map.savedRel.toLowerCase() : E.map.src.key)) : tabKey(TABS[i]); if (k && k === key) return i; } return -1; }
function rememberTabs(){ saveTabState(); LIB.openTabs = TABS.map(tabKey).filter(Boolean); LIB.lastMap = TAB >= 0 ? tabKey(TABS[TAB]) : null; saveLib(); }
function anyDirty(){ saveTabState(); return TABS.some(t => t.dirty); }
function renderTabs(){
  const bar = $('#mapTabs'); if (!bar) return; saveTabState();
  bar.style.display = TABS.length ? '' : 'none';
  bar.innerHTML = TABS.map((t, i) => { const m = t.map; const src = m.savedRel ? 'mine' : m.src.kind === 'vanilla' ? 'game' : m.src.kind === 'mods' ? 'mod' : 'new';
    return `<div class="mtab ${i === TAB ? 'on' : ''}" data-ti="${i}" title="${esc(m.name)} — ${src}${t.dirty ? ' · not saved' : ''}\nMiddle-click to close"><span class="mt-src ${src}"></span><span class="mt-nm">${esc(m.name)}</span>${t.dirty ? '<span class="mt-dirty">●</span>' : ''}<span class="mt-x" data-tx="${i}" title="Close">✕</span></div>`; }).join('') +
    `<button class="mtab-add" title="New map (Ctrl+N)">＋</button>`;
  $$('.mtab', bar).forEach(el => { const i = +el.dataset.ti;
    el.onmousedown = e => { if (e.button === 1){ e.preventDefault(); closeTab(i); } };
    el.onclick = e => { if (e.target.dataset.tx !== undefined){ e.stopPropagation(); closeTab(i); return; } switchTab(i); };
    el.oncontextmenu = e => { e.preventDefault(); popMenu(e.clientX, e.clientY, [{label: 'Close', fn: () => closeTab(i)}, {label: 'Close the others', fn: async () => { for (let j = TABS.length - 1; j >= 0; j--) if (j !== i) await closeTab(j); }}, {label: 'Save', disabled: i !== TAB, fn: () => saveMap(false)}]); }; });
  $('.mtab-add', bar).onclick = newMapDialog;
  const on = $('.mtab.on', bar); if (on) on.scrollIntoView({block: 'nearest', inline: 'nearest'});
}
/* reopen the tabs from last time as their folders come in */
let RESTORE = null;
async function restoreTabs(){
  if (!RESTORE) RESTORE = {pending: [...(LIB.openTabs && LIB.openTabs.length ? LIB.openTabs : LIB.lastMap ? [LIB.lastMap] : [])], active: LIB.lastMap, busy: false};
  if (RESTORE.busy || !RESTORE.pending.length) return; RESTORE.busy = true;
  try { for (const k of [...RESTORE.pending]){ const m = AS.maps.find(x => x.key === k); if (!m) continue; RESTORE.pending = RESTORE.pending.filter(x => x !== k); if (findTab(k) < 0) await openEntry(m, {quiet: true, restoring: true}); }
    const ai = RESTORE.active ? findTab(RESTORE.active) : -1; if (ai >= 0 && ai !== TAB) await switchTab(ai);
    if (TABS.length) status(`Reopened ${TABS.length} map${TABS.length > 1 ? 's' : ''} from last time`); }
  finally { RESTORE.busy = false; }
}

/* ---------- refreshing files ---------- */
async function reloadSheets(m){ for (const t of m.tilesets){ t.file = null; t.season = null; t.img = null; } const keep = E.map; await loadSheetImages(m); if (m !== keep && m.chunks) m.chunks.clear(); m.ver = (m.ver || 0) + 1; m._lm = null; }
function clearImageCaches(){ IMG.clear(); IMGS.clear(); MASKS.clear(); SPRITE.clear(); for (const k in LIGHTTEX) delete LIGHTTEX[k]; for (const k in SCN_IMG) delete SCN_IMG[k]; PAL.img = null; PAL.imgKey = null; }
let REFRESHING = false;
async function refreshFiles(){
  if (REFRESHING) return; REFRESHING = true; $('#bRefresh').disabled = true;
  try {
    const kinds = Object.keys(KINDS).filter(k => AS.h[k] && AS.state[k] === 'ok'); if (!kinds.length){ toast('No folders are connected yet (Sources tab)', 'bad'); return; }
    const before = new Set(AS.files.keys());
    for (const k of kinds) await loadFolder(k, AS.h[k], false, true, {quiet: true});
    const after = new Set(AS.files.keys()); let added = 0, removed = 0; for (const k of after) if (!before.has(k)) added++; for (const k of before) if (!after.has(k)) removed++;
    clearImageCaches(); saveTabState();
    let synced = 0; for (const t of TABS) synced += await syncSheetCopies(t === TABS[TAB] ? E.map : t.map);
    for (let i = 0; i < TABS.length; i++){ if (i === TAB) await reloadSheets(E.map); else TABS[i].map.needsSheets = true; }
    if (PAL.file){ PAL.file = AS.files.get(PAL.file.key) || null; }
    renderPaletteSheets(); renderFurnPanel(); renderStamps(); if ($('#p-chars').classList.contains('on')) renderCharsPanel(); draw(); drawMini();
    toast(`⟳ Files refreshed: ${added} new, ${removed} gone, every image reloaded from disk${synced ? `, and ${synced} tilesheet cop${synced === 1 ? 'y' : 'ies'} next to your maps updated from the originals` : ''}.`, 'ok');
  } finally { REFRESHING = false; $('#bRefresh').disabled = false; status(''); }
}
/* on start-up the index loads instantly; then each indexed folder is quietly walked again to pick up files added since */
async function backgroundCheck(){
  for (const kind of ['vanilla', 'mods']){
    if (!AS.fromCache || !AS.fromCache[kind] || AS.state[kind] !== 'ok') continue;
    try { status(`Checking ${KINDS[kind].label} for new files…`);
      const meta = {seen: 0, shown: 0, manifests: {}, quiet: true, lid: 'bg-' + kind, llabel: `${KINDS[kind].icon} ${KINDS[kind].label}`, total: (await kvGet('seen:' + kind)) || 0}; const out = [];
      try { await walk(kind, AS.h[kind], '', out, meta); } finally { loaded('bg-' + kind); } kvSet('seen:' + kind, meta.seen);
      const now = new Set(out.map(r => kind + ':' + r.toLowerCase())); const cur = new Set([...AS.files.keys()].filter(k => k.startsWith(kind + ':')));
      let added = 0, removed = 0; for (const k of now) if (!cur.has(k)) added++; for (const k of cur) if (!now.has(k)) removed++;
      const tops = []; for await (const [n, e] of AS.h[kind].entries()) if (e.kind === 'directory' && !n.startsWith('.')) tops.push(n);
      await kvSet('idx:' + kind, {v: IDX_V[kind], root: AS.h[kind].name, files: out, tops, manifests: meta.manifests, scanned: new Date().toISOString(), seen: meta.seen});
      if (added || removed){ dropKind(kind); for (const r of out){ const f = new LazyFile(kind, r); AS.files.set(f.key, f); } await rebuildCatalogs(kind); await afterSourcesChanged();
        toast(`${KINDS[kind].icon} ${esc(KINDS[kind].label)}: found ${added} new file${added === 1 ? '' : 's'}${removed ? `, ${removed} gone` : ''} since last time.`, 'ok'); }
      AS.fromCache[kind] = false;
    } catch(e){ console.warn('background check', kind, e); }
  }
  status('');
}
