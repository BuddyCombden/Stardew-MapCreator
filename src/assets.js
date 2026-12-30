/* ================================================================ assets: folders, index, catalogs
   Folders are read where they are (File System Access API). Only folder *handles* and the list of file paths are
   remembered (IndexedDB "mc-map-creator"); no map, tilesheet or sprite is ever copied into the browser. */
const KINDS = {
  vanilla: {label:'Game content', hint:'Your unpacked game Content folder — e.g. Stardew Assets\\Vanilla', mode:'read', icon:'🎮'},
  mods:    {label:'Mods',         hint:'Your Mods folder — e.g. Stardew Assets\\Mods (Content Patcher packs are read for maps, tilesheets, furniture and NPCs)', mode:'read', icon:'🧩'},
  src:     {label:'Mod source',   hint:'Optional: your C# mod projects — e.g. Binning Revamped\\src. Cutscenes built in code (Data/Events loaded from C#) are read from the .cs files', mode:'read', icon:'🛠', optional: true},
  work:    {label:'Workspace',    hint:'Where your maps are saved — e.g. Stardew Assets\\New. Maps go in maps\\, library data in _mapcreator\\', mode:'readwrite', icon:'💾'},
};
const IDX_V = {vanilla:4, mods:5, work:1, src:1};
const AS = {
  h: {vanilla:null, mods:null, work:null, src:null},       // directory handles
  state: {vanilla:'none', mods:'none', work:'none', src:'none'}, // none | needperm | loading | ok | error
  info: {vanilla:'', mods:'', work:'', src:''},
  files: new Map(),       // "kind:rel/lower" -> LazyFile
  byName: new Map(),      // basename (no ext, lower) -> [LazyFile] (png only)
  assets: new Map(),      // content-patcher / vanilla asset name (lower, no ext) -> LazyFile
  maps: [],               // catalog: {key, kind, name, rel, file, pack, asset, loaded, group}
  packs: [],              // {dir, uid, name}
  furn: [], furnById: new Map(),
  chars: [],              // {name, file, portrait, kind, pack}
  events: new Map(),      // location lower -> [{file, kind}]
  ver: 0,
};
class LazyFile {
  constructor(kind, rel, handle){ this.kind = kind; this.rel = rel; this.name = rel.split('/').pop(); this._h = handle || null; }
  get key(){ return this.kind + ':' + this.rel.toLowerCase(); }
  async getFile(){ if (!this._p){ this._p = (async () => { let h = this._h; if (!h){ const segs = this.rel.split('/'); const d = await dirAt(this.kind, segs.slice(0, -1)); h = await d.getFileHandle(segs[segs.length - 1]); } return h.getFile(); })(); this._p.catch(() => { this._p = null; }); } return this._p; }
  async text(){ return (await this.getFile()).text(); }
  async arrayBuffer(){ return (await this.getFile()).arrayBuffer(); }
  forget(){ this._p = null; }
}
const DIRC = new Map();
async function dirAt(kind, segs, create=false){
  let d = AS.h[kind]; if (!d) throw new Error(KINDS[kind].label + ' folder not connected');
  let path = kind;
  for (const s of segs){ if (!s) continue; path += '/' + s.toLowerCase(); let c = !create && DIRC.get(path);
    if (!c){ c = await getDirCI(d, s, create); if (!create) DIRC.set(path, c); } d = c; }
  return d;
}
async function getDirCI(d, name, create){ // case-insensitive (Windows paths in mod json are often mis-cased)
  try { return await d.getDirectoryHandle(name, {create}); } catch(e){
    if (create) throw e; const l = name.toLowerCase(); for await (const [n, h] of d.entries()) if (h.kind === 'directory' && n.toLowerCase() === l) return h; throw e; }
}
function fileAt(kind, rel){ return AS.files.get(kind + ':' + String(rel).replace(/\\/g,'/').toLowerCase()) || null; }

/* ---------- connecting folders ---------- */
async function pickFolder(kind){
  if (!window.showDirectoryPicker){ toast('This needs Chrome or Edge (the File System Access API).', 'bad'); return; }
  let h; try { h = await showDirectoryPicker({id:'mc-' + kind, mode: KINDS[kind].mode}); } catch(e){ return; }
  if (kind === 'vanilla' && !(await looksLikeContent(h))) { if (!(await confirmBox('That doesn\'t look like the game Content folder', `“${esc(h.name)}” has no <b>Maps</b> folder. Use it anyway?`, 'Use it'))) return; }
  await kvSet('h:' + kind, h); await kvDel('idx:' + kind);
  await loadFolder(kind, h, true, true);
}
/* One pick for everything: the folder that holds Vanilla (or Content (unpacked)), Mods and New. */
const ROOT_NAMES = {vanilla: ['Vanilla', 'Content (unpacked)', 'Content'], mods: ['Mods'], work: ['New']};
async function childDir(h, name){ try { return await getDirCI(h, name, false); } catch(e){ return null; } }
async function pickAssetsRoot(){
  if (!window.showDirectoryPicker){ toast('This needs Chrome or Edge (the File System Access API).', 'bad'); return; }
  let h; try { h = await showDirectoryPicker({id: 'mc-root', mode: 'readwrite'}); } catch(e){ return; }
  if ((await h.requestPermission({mode: 'readwrite'})) !== 'granted') return;
  const found = {};
  for (const name of ROOT_NAMES.vanilla){ const d = await childDir(h, name); if (d && await looksLikeContent(d)){ found.vanilla = d; break; } }
  if (!found.vanilla && await looksLikeContent(h)){ toast(`“${esc(h.name)}” is a Content folder itself — connected it as Game content. Pick the folder above it to connect Mods and New too.`, 'warn', 8000); found.vanilla = h; }
  const mods = await childDir(h, 'Mods'); if (mods) found.mods = mods;
  let work = await childDir(h, 'New'); if (!work){ for await (const [n, e] of h.entries()) if (e.kind === 'directory' && !ROOT_NAMES.vanilla.concat('Mods').some(x => x.toLowerCase() === n.toLowerCase()) && (await childDir(e, '_mapcreator'))){ work = e; break; } }
  if (work) found.work = work;
  const kinds = Object.keys(found); if (!kinds.length){ toast(`No Vanilla, Mods or New folder inside “${esc(h.name)}”. Connect each folder on its own instead.`, 'bad', 8000); return; }
  for (const k of kinds){ await kvSet('h:' + k, found[k]); await kvDel('idx:' + k); }
  for (const k of kinds) await loadFolder(k, found[k], false, true);
  const missing = Object.keys(KINDS).filter(k => !found[k] && !KINDS[k].optional);
  toast(`Connected ${kinds.map(k => `${KINDS[k].label} = <b>${esc(found[k].name)}</b>`).join(', ')}${missing.length ? `. Not found: ${missing.map(k => KINDS[k].label + ' (' + ROOT_NAMES[k][0] + ')').join(', ')}` : ''}.`, missing.length ? 'warn' : 'ok', 8000);
}
async function reachable(h){ try { for await (const _ of h.entries()) break; return true; } catch(e){ return e.name !== 'NotFoundError'; } }
async function looksLikeContent(h){ try { await h.getDirectoryHandle('Maps'); return true; } catch(e){ return false; } }
async function forgetFolder(kind){ await kvDel('h:' + kind); await kvDel('idx:' + kind); AS.h[kind] = null; AS.state[kind] = 'none'; dropKind(kind); rebuildCatalogs(); renderSources(); renderLibrary(); }
async function restoreFolders(){ // runs on start: reconnect silently when Chrome kept the permission, else offer one click
  let need = [];
  for (const kind of Object.keys(KINDS)){
    const h = await kvGet('h:' + kind); if (!h) continue; AS.h[kind] = h;
    let p = 'prompt'; try { p = await h.queryPermission({mode: KINDS[kind].mode}); } catch(e){}
    if (p === 'granted') await loadFolder(kind, h, false, false); else { AS.state[kind] = 'needperm'; need.push(kind); }
  }
  renderSources(); return need;
}
async function reconnectAll(){
  for (const kind of Object.keys(KINDS)){ const h = AS.h[kind]; if (!h || AS.state[kind] !== 'needperm') continue;
    let p = 'denied'; try { p = await h.requestPermission({mode: KINDS[kind].mode}); } catch(e){}
    if (p === 'granted') await loadFolder(kind, h, false, false); }
  renderSources(); afterSourcesChanged();
}
async function loadFolder(kind, h, ask, rescan, opts = {}){
  try {
    if (ask){ const p = await h.requestPermission({mode: KINDS[kind].mode}); if (p !== 'granted'){ AS.state[kind] = 'needperm'; renderSources(); return false; } }
    AS.h[kind] = h;
    loading(kind, `${KINDS[kind].icon} ${KINDS[kind].label}`, null, 'Opening ' + esc(h.name) + '…');
    if (!(await reachable(h))){ AS.state[kind] = 'moved'; AS.info[kind] = 'moved or renamed'; dropKind(kind); rebuildCatalogs(); renderSources(); renderEmpty(); return false; }
    AS.state[kind] = 'loading'; renderSources(); DIRC.clear();
    let rels;
    const idx = rescan ? null : await kvGet('idx:' + kind);
    AS.fromCache ||= {};
    if (kind !== 'work' && idx && idx.v === IDX_V[kind] && idx.root === h.name){ rels = await cachedScan(kind, h, idx); AS.fromCache[kind] = true; }
    else { rels = await fullScan(kind, h, opts.quiet); AS.fromCache[kind] = false; }
    loading(kind, `${KINDS[kind].icon} ${KINDS[kind].label}`, .98, `${rels.length.toLocaleString()} files · building the catalogue…`);
    dropKind(kind);
    for (const r of rels){ const f = new LazyFile(kind, r); AS.files.set(f.key, f); }
    AS.state[kind] = 'ok';
    await rebuildCatalogs(kind);
    renderSources(); afterSourcesChanged();
    return true;
  } catch(e){ console.error(e); AS.state[kind] = 'error'; AS.info[kind] = e.message; renderSources(); toast(`Couldn't read ${esc(h.name)}: ${esc(e.message)}`, 'bad'); return false; }
  finally { progress(null); loaded(kind); }
}
function dropKind(kind){ for (const k of [...AS.files.keys()]) if (k.startsWith(kind + ':')) AS.files.delete(k); }
const LOCALE = /\.(de-DE|es-ES|fr-FR|hu-HU|it-IT|ja-JP|ko-KR|pt-BR|ru-RU|tr-TR|zh-CN|th-TH)\.[a-z]+$/i;
const isCP = man => !!(man && man.ContentPackFor && /ContentPatcher/i.test(man.ContentPackFor.UniqueID || ''));
function keepVanilla(rel){ // the parts of Content the editor needs
  const l = rel.toLowerCase(); if (LOCALE.test(rel)) return false;
  if (/^maps\/.*\.(tmx|tbin|png|tsx)$/.test(l)) return true;
  if (/^tilesheets\/[^/]+\.png$/.test(l)) return true;
  if (/^(characters|portraits)\/[^/]+\.png$/.test(l)) return true;
  if (/^data\/(furniture|characters)\.json$/.test(l)) return true;
  if (/^data\/events\/[^/]+\.json$/.test(l)) return true;
  if (/^strings\/(furniture|npcnames)\.json$/.test(l)) return true;
  if (/^loosesprites\/cursors\.png$/.test(l)) return true;
  if (/^loosesprites\/lighting\/[^/]+\.png$/.test(l)) return true;
  if (/^data\/(jukeboxtracks|locations|audiochanges)\.json$/.test(l)) return true;
  return false;
}
async function walk(kind, dh, path, out, meta, depth=0, code=false){
  const ents = []; for await (const e of dh.entries()) ents.push(e); meta.seen += ents.length;
  if (meta.seen - (meta.lshown || 0) > 300){ meta.lshown = meta.seen; loading(meta.lid || kind, meta.llabel || `${KINDS[kind].icon} ${KINDS[kind].label}`, meta.total ? Math.min(.97, meta.seen / meta.total) : null, `${meta.quiet ? 'Checking for new files' : 'Scanning'} · ${meta.seen.toLocaleString()}${meta.total ? ' of about ' + meta.total.toLocaleString() : ''} entries`); }
  if (!meta.quiet && meta.seen - meta.shown > 500){ meta.shown = meta.seen; status(`Scanning ${KINDS[kind].label}… ${meta.seen.toLocaleString()} entries`); }
  if (kind === 'mods'){
    const mf = ents.find(([n, e]) => e.kind === 'file' && n.toLowerCase() === 'manifest.json');
    if (mf){ let man = null; try { man = parseLoose(await (await mf[1].getFile()).text()); } catch(e){}
      meta.manifests[(path ? path + '/' : '') + mf[0]] = String((man && man.Version) || '');
      out.push((path ? path + '/' : '') + mf[0]);
      code = !isCP(man); } // a code (C#) mod: only its maps and images are kept (e.g. BinningRevamped/assets/DumpsterCave.tmx)
  }
  for (const [name, e] of ents){
    const rel = (path ? path + '/' : '') + name;
    if (e.kind === 'directory'){
      if (name.startsWith('.')) continue;
      if (kind === 'src' && /^(bin|obj|packages|node_modules|TestResults)$/i.test(name)) continue;
      if (kind === 'mods' && /^(cache|\.cache|backups?|logs?|savedata|data[_ ]?backup)$/i.test(name)) continue; // generated files (SinZational's cache holds hundreds of .tbin copies)
      if (kind === 'vanilla' && depth === 0 && !/^(maps|tilesheets|characters|portraits|data|strings|loosesprites)$/i.test(name)) continue;
      if (kind === 'vanilla' && /^(characters|portraits|tilesheets|strings)$/i.test(path)) continue;
      if (kind === 'vanilla' && /^loosesprites$/i.test(path) && !/^lighting$/i.test(name)) continue;
      if (kind === 'vanilla' && /^data$/i.test(path) && !/^events$/i.test(name)) continue;
      await walk(kind, e, rel, out, meta, depth + 1, code);
    } else {
      if (kind === 'vanilla'){ if (keepVanilla(rel)) out.push(rel); }
      else if (kind === 'mods'){ if (/manifest\.json$/i.test(name)) continue; if ((code ? /\.(tmx|tbin|tsx|png)$/i : /\.(json|tmx|tbin|tsx|png|ogg|wav|mp3)$/i).test(name) && !LOCALE.test(name)) out.push(rel); }
      else if (kind === 'src'){ if (/\.cs$/i.test(name) || /(^|\/)i18n\/[^/]+\.json$/i.test(rel) || /^manifest\.json$/i.test(name)) out.push(rel); }
      else if (/\.(json|tmx|tbin|tsx|png|txt|ogg|wav|mp3)$/i.test(name)) out.push(rel);
    }
  }
}
async function fullScan(kind, h, quiet){
  const meta = {seen:0, shown:0, manifests:{}, total: (await kvGet('seen:' + kind)) || 0}; const out = []; status(`Scanning ${KINDS[kind].label}…`);
  await walk(kind, h, '', out, meta); kvSet('seen:' + kind, meta.seen);
  const tops = []; for await (const [n, e] of h.entries()) if (e.kind === 'directory' && !n.startsWith('.')) tops.push(n);
  if (kind !== 'work'){ await kvSet('idx:' + kind, {v: IDX_V[kind], root: h.name, files: out, tops, manifests: meta.manifests, scanned: new Date().toISOString(), seen: meta.seen});
    if (!quiet) toast(`${KINDS[kind].icon} Indexed ${esc(KINDS[kind].label)}: ${out.length.toLocaleString()} files kept of ${meta.seen.toLocaleString()} looked at. Next time it loads from the index.`, 'ok'); }
  AS.info[kind] = `${out.length.toLocaleString()} files · scanned ${new Date().toLocaleString()}`;
  status(''); return out;
}
async function cachedScan(kind, h, idx){
  status(`Reading ${KINDS[kind].label} from the index…`);
  let files = idx.files.slice(), redo = new Set(), drop = new Set(), tops = idx.tops || [];
  if (kind === 'mods'){ // new / removed top folders, and mods whose manifest version changed
    const now = []; for await (const [n, e] of h.entries()) if (e.kind === 'directory' && !n.startsWith('.')) now.push(n);
    for (const t of now) if (!tops.includes(t)) redo.add(t);
    for (const t of tops) if (!now.includes(t)) drop.add(t);
    tops = now;
    const mans = Object.entries(idx.manifests || {}); let i = 0;
    await Promise.all(Array.from({length: 8}, async () => { while (i < mans.length){ const [mp, ver] = mans[i++]; const dir = mp.split('/').slice(0, -1).join('/');
      if ([...drop].some(d => dir === d || dir.startsWith(d + '/'))) continue;
      if (i % 25 === 0) loading(kind, `${KINDS[kind].icon} ${KINDS[kind].label}`, i / mans.length * .5, `Checking mod versions · ${i} of ${mans.length}`);
      try { const man = parseLoose(await new LazyFile(kind, mp).text()); if (String((man && man.Version) || '') !== ver) redo.add(dir); } catch(e){ redo.add(dir); } } }));
    redo = new Set([...redo].filter(d => ![...redo].some(o => o !== d && d.startsWith(o + '/'))));
  }
  const under = (p, set) => { for (const d of set) if (p === d || p.startsWith(d + '/')) return true; return false; };
  files = files.filter(p => !under(p, drop) && !under(p, redo));
  const manifests = Object.fromEntries(Object.entries(idx.manifests || {}).filter(([p]) => !under(p, drop) && !under(p, redo)));
  const meta = {seen:0, shown:0, manifests};
  for (const d of redo){ try { const sub = await dirAt(kind, d.split('/')); await walk(kind, sub, d, files, meta, d.split('/').length); } catch(e){} }
  if (redo.size || drop.size){ await kvSet('idx:' + kind, {...idx, files, tops, manifests: meta.manifests, updated: new Date().toISOString()});
    toast(`${esc(KINDS[kind].label)}: ${redo.size} new or updated folder${redo.size === 1 ? '' : 's'} scanned${drop.size ? `, ${drop.size} removed` : ''}`); }
  AS.info[kind] = `${files.length.toLocaleString()} files · from the index (${new Date(idx.updated || idx.scanned).toLocaleDateString()})`;
  status(''); return files;
}

/* ---------- catalogs ---------- */
let CATALOG_BUSY = null;
async function rebuildCatalogs(changed){
  AS.byName.clear(); AS.assets.clear(); AS.maps = []; AS.packs = changed === 'mods' || !CP.packs ? [] : CP.packs.slice(); AS.events.clear();
  for (const f of AS.files.values()){
    const l = f.rel.toLowerCase();
    if (l.endsWith('.png')){ const n = stripExt(f.name).toLowerCase(); (AS.byName.get(n) || AS.byName.set(n, []).get(n)).push(f); }
    if (f.kind === 'vanilla'){
      if (/\.(png|tmx|tbin|json)$/.test(l)) AS.assets.set(stripExt(l), f);
      if (/^maps\/.*\.(tmx|tbin)$/.test(l)){ const parts = f.rel.split('/'); AS.maps.push({key: f.key, kind:'vanilla', name: stripExt(f.name), rel: f.rel, file: f, group: parts.length > 2 ? parts[1] : '', asset: 'Maps/' + stripExt(parts.slice(1).join('/'))}); }
      const ev = l.match(/^data\/events\/([^/]+)\.json$/); if (ev) (AS.events.get(ev[1]) || AS.events.set(ev[1], []).get(ev[1])).push({file: f, kind: 'vanilla'});
    } else if (f.kind === 'work'){
      if (/^maps\/[^/]+\.(tmx|tbin)$/.test(l)) AS.maps.push({key: f.key, kind:'work', name: stripExt(f.name), rel: f.rel, file: f, group: ''});
    }
  }
  const modsMaps = CP.maps || []; 
  if (AS.state.mods === 'ok' && (changed === 'mods' || !CP.read)) { try { await readContentPacks(); CP.read = true; } catch(e){ console.error(e); toast('Some mod content couldn\'t be read: ' + esc(e.message), 'bad'); } }
  else if (AS.state.mods === 'ok') AS.maps.push(...modsMaps);
  if (AS.state.mods !== 'ok'){ CP.read = false; CP.maps = []; CP.loads.clear(); CP.names.clear(); CP.audio = new Map(); CP.furnEdits = []; CP.charEdits = []; CP.eventEdits = []; }
  for (const [al, f] of CP.loads) if (!AS.assets.has(al)) AS.assets.set(al, f);
  try { await readMusic(); } catch(e){ console.error(e); }
  if (changed !== 'work'){ try { await readFurniture(); } catch(e){ console.error(e); } try { await readCharacters(); } catch(e){ console.error(e); } }
  AS.ver++;
}

/* Content Patcher packs: Load targets (maps, tilesheets, sprites, textures), CustomLocations, furniture and NPC edits */
const CP = {loads: new Map(), names: new Map(), furnEdits: [], charEdits: [], eventEdits: [], audio: new Map()};
function man0(dir){ return dir ? ' · ' + esc(dir.split('/')[0]) : ''; }
async function readContentPacks(){
  CP.loads.clear(); CP.names.clear(); CP.furnEdits = []; CP.charEdits = []; CP.eventEdits = [];
  const mods = [...AS.files.values()].filter(f => f.kind === 'mods');
  const byDir = new Map(); for (const f of mods){ const d = f.rel.split('/').slice(0, -1).join('/').toLowerCase(); (byDir.get(d) || byDir.set(d, []).get(d)).push(f); }
  const all = new Map(mods.map(f => [f.rel.toLowerCase(), f]));
  const mapFiles = new Map(); // rel lower -> {pack, asset}
  const dirs = [...byDir.keys()].filter(d => all.has((d ? d + '/' : '') + 'manifest.json'));
  let n = 0;
  for (const dir of dirs){
    n++; if (n % 20 === 0){ progress(n / dirs.length); loading('cp', '🧩 Reading mod content', n / dirs.length, `${n} of ${dirs.length} mods${man0(dir)}`); status(`Reading mod content… ${n}/${dirs.length}`); await sleep(0); }
    const P = d => (dir ? dir + '/' : '') + d;
    let man; try { man = parseLoose(await all.get(P('manifest.json')).text()); } catch(e){ continue; }
    if (!man) continue;
    const pack = {dir, uid: man.UniqueID || dir, name: man.Name || man.UniqueID || dir, cp: isCP(man)};
    AS.packs.push(pack);
    if (!pack.cp || !all.has(P('content.json'))) continue;
    let i18n = {}; const i18f = all.get(P('i18n/default.json')); if (i18f){ try { i18n = parseLoose(await i18f.text()) || {}; } catch(e){} }
    const dyn = {}; const cfg = {};
    const tok = v => { let s = String(v ?? '').replace(/\{\{\s*ModId\s*\}\}/gi, pack.uid).replace(/\{\{\s*i18n\s*:\s*([^}|\s]+)[^}]*\}\}/gi, (m, k) => i18n[k] ?? m);
      for (let p = 0; p < 3 && /\{\{/.test(s); p++) s = s.replace(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g, (m, k) => { const d = dyn[k.toLowerCase()] ?? cfg[k.toLowerCase()]; return d != null ? d : m; }); return s; };
    const changes = [], seen = new Set(), customLocs = [];
    async function load(rel){ const k = P(rel.replace(/\\/g, '/')).toLowerCase(); if (seen.has(k) || !all.has(k)) return; seen.add(k);
      let d; try { d = parseLoose(await all.get(k).text()); } catch(e){ return; }
      if (k === P('content.json').toLowerCase() && d){
        for (const [ck, cv] of Object.entries(d.ConfigSchema || {})) if (cv && cv.Default != null) cfg[ck.toLowerCase()] = String(cv.Default).split(',')[0].trim();
        const cj = all.get(P('config.json')); if (cj){ try { for (const [ck, cv] of Object.entries(parseLoose(await cj.text()) || {})) cfg[ck.toLowerCase()] = String(cv); } catch(e){} }
        for (const t of d.DynamicTokens || []) if (t && t.Name && t.Value != null && !(t.Name.toLowerCase() in dyn)) dyn[t.Name.toLowerCase()] = String(t.Value);
        for (const kk in dyn) dyn[kk] = tok(dyn[kk]); }
      for (const cl of (d && d.CustomLocations) || []) if (cl && cl.Name && cl.FromMapFile) customLocs.push({name: tok(cl.Name), from: tok(cl.FromMapFile)});
      for (const c of (d && d.Changes) || []){ if (!c) continue; if (String(c.Action).toLowerCase() === 'include'){ for (const f of String(c.FromFile || '').split(',')) if (f.trim()) await load(tok(f.trim())); } else changes.push(c); } }
    await load('content.json');
    const whenOk = w => { if (!w) return true; for (const [k0, v] of Object.entries(w)){ const k = tok(k0).toLowerCase().trim(); if (!(k in cfg)) continue;
      const want = String(tok(v)).toLowerCase().split(',').map(x => x.trim()), have = cfg[k].toLowerCase().split(',').map(x => x.trim()); if (!want.some(x => have.includes(x))) return false; } return true; };
    for (const cl of customLocs){ const fk = P(cl.from.replace(/\\/g, '/')).toLowerCase(); if (all.has(fk)) mapFiles.set(fk, {pack, asset: 'Maps/' + cl.name, loc: cl.name}); }
    for (const c of changes){
      const act = String(c.Action).toLowerCase();
      if (act === 'load'){ if (!whenOk(c.When)) continue;
        for (const t of String(c.Target || '').split(',')){ const tt = tok(t.trim()).replace(/\\/g, '/'); if (!tt || /\{\{/.test(tt)) continue;
          const from = tok(String(c.FromFile || '').replace(/\{\{\s*TargetWithoutPath\s*\}\}/gi, tt.split('/').pop()).replace(/\{\{\s*Target\s*\}\}/gi, tt)); if (/\{\{/.test(from)) continue;
          const fk = P(from.replace(/\\/g, '/')).toLowerCase(); const f = all.get(fk); if (!f) continue;
          const al = stripExt(tt).toLowerCase(); if (!CP.loads.has(al)){ CP.loads.set(al, f); if (!CP.names.has(f.key)) CP.names.set(f.key, stripExt(tt)); }
          if (/^maps\//i.test(tt) && /\.(tmx|tbin)$/i.test(from) && !mapFiles.has(fk)) mapFiles.set(fk, {pack, asset: tt, loc: tt.split('/').pop()});
          if (/^characters\/[^/]+$/i.test(tt) && /\.png$/i.test(from)) CP.charEdits.push({name: tt.split('/').pop(), file: f, pack});
        } }
      else if (act === 'editdata' && c.Entries && typeof c.Entries === 'object'){
        const tg = String(c.Target || '').split(',').map(t => tok(t.trim()).replace(/\\/g, '/').toLowerCase());
        if (tg.includes('data/furniture')) for (const [k, v] of Object.entries(c.Entries)) if (typeof v === 'string') CP.furnEdits.push({id: tok(k), raw: tok(v), pack});
        for (const t of tg){ const m = t.match(/^data\/events\/(.+)$/); if (m) CP.eventEdits.push({loc: m[1], entries: c.Entries, pack, tok}); }
        if (tg.includes('data/audiochanges')) for (const [k, v] of Object.entries(c.Entries)){ if (!v || typeof v !== 'object') continue; const id = tok(v.ID || k);
          for (const fp of v.FilePaths || []){ const rel = tok(fp).replace(/\{\{\s*AbsoluteFilePath\s*:\s*([^}]+)\}\}/i, '$1').trim().replace(/\\/g, '/'); const f = all.get(P(rel).toLowerCase()); if (f){ CP.audio.set(id, f); break; } } }
      }
    }
  }
  // mod maps: the loaded ones, then any other .tmx/.tbin in the pack (EditMap pieces, alternates) as "other files"
  for (const f of mods){ const l = f.rel.toLowerCase(); if (!/\.(tmx|tbin)$/.test(l)) continue;
    const info = mapFiles.get(l); const pack = info ? info.pack : AS.packs.filter(p => l.startsWith(p.dir.toLowerCase() + '/')).sort((a, b) => b.dir.length - a.dir.length)[0];
    AS.maps.push({key: f.key, kind:'mods', name: info ? info.loc : stripExt(f.name), rel: f.rel, file: f, pack: pack ? pack.name : f.rel.split('/')[0], asset: info ? info.asset : '', loaded: !!info, code: !!(pack && !pack.cp)}); }
  CP.maps = AS.maps.filter(m => m.kind === 'mods'); CP.packs = AS.packs.slice();
  progress(null); loaded('cp'); status('');
}

/* ---------- images ---------- */
const IMG = new Map(); // file key -> Promise<ImageBitmap>
function loadImage(file){
  if (!file) return Promise.resolve(null);
  let p = IMG.get(file.key);
  if (!p){ p = file.getFile().then(b => createImageBitmap(b)).catch(e => { console.warn('image', file.rel, e); return null; }); IMG.set(file.key, p); }
  return p;
}
/* where a tilesheet image named in a map lives: next to the map, in the game's Maps folder, a CP Load target, or by name */
function resolveSheet(src, mapInfo, season){
  let s = String(src || '').replace(/\\/g, '/').trim(); if (!s) return null;
  const noext = stripExt(s);
  const tries = [];
  const seasonal = (n) => { if (!season || season === 'spring') return [n]; const m = n.match(/^(.*\/)?spring_(.+)$/i); return m ? [(m[1]||'') + season + '_' + m[2], n] : [n]; };
  const dir = mapInfo && mapInfo.rel ? mapInfo.rel.split('/').slice(0, -1).join('/') : '';
  for (const n of seasonal(noext)){
    if (mapInfo && mapInfo.kind && dir != null){ tries.push(() => fileAt(mapInfo.kind, normPath((dir ? dir + '/' : '') + n + '.png'))); tries.push(() => fileAt(mapInfo.kind, normPath((dir ? dir + '/' : '') + n))); }
    tries.push(() => AS.assets.get(normPath('maps/' + n).toLowerCase()));
    tries.push(() => AS.assets.get(normPath(n).toLowerCase()));
    tries.push(() => { const c = AS.byName.get(baseName(n).toLowerCase()); return c ? (c.find(f => f.kind === 'vanilla') || c.find(f => f.kind === (mapInfo && mapInfo.kind)) || c[0]) : null; });
  }
  for (const t of tries){ const f = t(); if (f) return f; }
  return null;
}
function normPath(p){ const out = []; for (const s of p.split('/')){ if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); }

/* ---------- furniture (Data/Furniture + Content Patcher edits) ---------- */
const FURN_TYPES = {chair:0, bench:1, couch:2, armchair:3, dresser:4, 'long table':5, painting:6, lamp:7, decor:8, other:9, bookcase:10, table:11, rug:12, window:13, fireplace:14, bed:15, torch:16, sconce:17};
const FURN_SRC = {chair:[1,2], bench:[2,2], couch:[3,2], armchair:[2,2], dresser:[2,2], 'long table':[5,3], painting:[2,2], lamp:[1,3], decor:[1,2], other:[1,2], bookcase:[2,3], table:[2,3], rug:[3,2], window:[1,2], fireplace:[2,5], torch:[1,2], sconce:[1,2], bed:[2,4], 'bed double':[3,4], 'bed child':[2,4], fishtank:[2,2]};
const FURN_BOX = {chair:[1,1], bench:[2,1], couch:[3,1], armchair:[2,1], dresser:[2,1], 'long table':[5,2], painting:[2,2], lamp:[1,1], decor:[1,1], other:[1,1], bookcase:[2,1], table:[2,2], rug:[3,2], window:[1,2], fireplace:[2,1], torch:[1,1], sconce:[1,1], bed:[2,3], 'bed double':[3,3], 'bed child':[2,3], fishtank:[2,1]};
let FURN_STR = {};
const sz2 = s => { const m = String(s || '').trim().match(/^(\d+)\s+(\d+)$/); return m ? [+m[1], +m[2]] : null; };
function locText(s){ return String(s || '').replace(/\[LocalizedText\s+Strings[\\/]+Furniture:([^\]\s]+)\]/i, (m, k) => FURN_STR[k] || k).replace(/\[LocalizedText[^\]]*\]/g, ''); }
function parseFurn(id, raw, pack){
  const f = String(raw).split('/'); const type = (f[1] || 'decor').trim().toLowerCase();
  const src = sz2(f[2]) || FURN_SRC[type] || [1, 2]; const box = sz2(f[3]) || FURN_BOX[type] || [1, 1];
  const tex = (f[9] || '').trim(); const idx = f[8] != null && f[8].trim() !== '' ? +f[8] : (/^\d+$/.test(id) ? +id : 0);
  return {id: '(F)' + id, raw: id, name: locText(f[7]) || f[0] || id, type, src, box, rot: Math.max(1, +f[4] || 1), price: +f[5] || 0,
    texture: tex ? tex.replace(/\\/g, '/') : 'TileSheets/furniture', index: idx, pack: pack ? pack.name : 'Vanilla', tags: (f[11] || '').trim()};
}
async function readFurniture(){
  AS.furn = []; AS.furnById.clear(); FURN_STR = {};
  const sf = fileAt('vanilla', 'Strings/Furniture.json'); if (sf){ try { FURN_STR = parseLoose(await sf.text()) || {}; } catch(e){} }
  const df = fileAt('vanilla', 'Data/Furniture.json');
  if (df){ try { for (const [k, v] of Object.entries(parseLoose(await df.text()) || {})) AS.furn.push(parseFurn(k, v, null)); } catch(e){ console.warn(e); } }
  for (const e of CP.furnEdits){ const f = parseFurn(e.id, e.raw, e.pack); const i = AS.furn.findIndex(x => x.id === f.id); if (i >= 0) AS.furn[i] = f; else AS.furn.push(f); }
  for (const f of AS.furn) AS.furnById.set(f.id, f);
}
function furnTexFile(f){ const t = f.texture.toLowerCase(); return AS.assets.get(t) || AS.assets.get(stripExt(t)) || (AS.byName.get(baseName(t)) || [])[0] || null; }

/* ---------- characters (NPC sprites) ---------- */
async function readCharacters(){
  const seen = new Set(); AS.chars = [];
  const add = (name, file, kind, pack) => { const k = name.toLowerCase(); if (seen.has(k)) return; seen.add(k);
    const portrait = fileAt('vanilla', 'Portraits/' + name + '.png') || AS.assets.get('portraits/' + k) || null;
    AS.chars.push({name, file, portrait, kind, pack: pack ? pack.name : 'Vanilla'}); };
  for (const e of CP.charEdits) add(e.name, e.file, 'mods', e.pack);
  for (const f of AS.files.values()){ if (f.kind !== 'vanilla') continue; const m = f.rel.match(/^Characters\/([^/]+)\.png$/i); if (m && !/_(Beach|Winter)$/i.test(m[1])) add(m[1], f, 'vanilla'); }
  AS.chars.sort((a, b) => a.name.localeCompare(b.name));
}
function charFile(name){ const c = AS.chars.find(c => c.name.toLowerCase() === String(name).toLowerCase()); return c ? c.file : (AS.assets.get('characters/' + String(name).toLowerCase()) || null); }

/* ---------- workspace (read/write) ---------- */
async function workWrite(rel, data){
  if (!AS.h.work) throw new Error('Connect a Workspace folder first (Sources tab)');
  if ((await AS.h.work.queryPermission({mode:'readwrite'})) !== 'granted' && (await AS.h.work.requestPermission({mode:'readwrite'})) !== 'granted') throw new Error('Write permission was not given');
  const segs = rel.split('/'); const d = await dirAt('work', segs.slice(0, -1), true);
  const fh = await d.getFileHandle(segs[segs.length - 1], {create: true}); const w = await fh.createWritable(); await w.write(data); await w.close();
  const lf = new LazyFile('work', rel, fh); AS.files.set(lf.key, lf); IMG.delete(lf.key); return lf;
}
async function workRead(rel){ const f = fileAt('work', rel); if (!f) return null; f.forget(); try { return await f.text(); } catch(e){ return null; } }
async function workExists(rel){ try { const segs = rel.split('/'); const d = await dirAt('work', segs.slice(0, -1)); await d.getFileHandle(segs[segs.length - 1]); return true; } catch(e){ return false; } }
