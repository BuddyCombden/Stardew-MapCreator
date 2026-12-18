/* ================================================================ map model, TMX / TBIN reading, TMX writing */
function readProps(node){ const out = {}; if (!node) return out; const pr = [...node.children].find(c => c.tagName === 'properties'); if (!pr) return out;
  for (const p of pr.children) if (p.tagName === 'property') out[p.getAttribute('name')] = p.getAttribute('value') ?? p.textContent; return out; }
async function decodeLayer(dataEl, n){
  const enc = dataEl.getAttribute('encoding'), comp = dataEl.getAttribute('compression');
  if (enc === 'csv'){ const parts = dataEl.textContent.split(/[\s,]+/).filter(Boolean); const a = new Uint32Array(n); for (let i = 0; i < Math.min(n, parts.length); i++) a[i] = Number(parts[i]) >>> 0; return a; }
  if (enc === 'base64'){
    let bytes = Uint8Array.from(atob(dataEl.textContent.trim()), c => c.charCodeAt(0));
    if (comp === 'zlib' || comp === 'gzip'){ const ds = new DecompressionStream(comp === 'zlib' ? 'deflate' : 'gzip'); bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer()); }
    else if (comp) throw new Error('Unsupported layer compression: ' + comp);
    const a = new Uint32Array(n); const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); for (let i = 0; i < n && i * 4 + 3 < bytes.length; i++) a[i] = dv.getUint32(i * 4, true); return a;
  }
  const a = new Uint32Array(n); let i = 0; for (const t of dataEl.children) if (t.tagName === 'tile') a[i++] = Number(t.getAttribute('gid') || 0) >>> 0; return a;
}
function newMapModel(name, W, H){
  return {name, W, H, tw:16, th:16, props:[], tilesets:[], layers:[], tdata:{}, furniture:[], cutscenes:[], notes:'', src:{kind:'new'}, nextId:1};
}
function parseTilesetEl(el, firstgid){
  const img = [...el.children].find(c => c.tagName === 'image'); const tw = +el.getAttribute('tilewidth') || 16, th = +el.getAttribute('tileheight') || 16;
  const iw = img ? +img.getAttribute('width') || 0 : 0, ih = img ? +img.getAttribute('height') || 0 : 0;
  const ts = {firstgid, name: el.getAttribute('name') || '', tw, th, image: img ? img.getAttribute('source') : '', iw, ih,
    columns: +el.getAttribute('columns') || (iw ? Math.floor(iw / tw) : 0), tilecount: +el.getAttribute('tilecount') || 0, tileProps:{}, anims:{}};
  for (const t of el.children) if (t.tagName === 'tile'){ const id = +t.getAttribute('id'); const p = readProps(t); if (Object.keys(p).length) ts.tileProps[id] = p;
    const an = [...t.children].find(c => c.tagName === 'animation'); if (an){ const fr = [...an.children].filter(c => c.tagName === 'frame').map(c => [+c.getAttribute('tileid'), +c.getAttribute('duration') || 100]); if (fr.length > 1) ts.anims[id] = fr; } }
  return ts;
}
async function parseTMX(text, src){
  const doc = new DOMParser().parseFromString(text, 'application/xml'); const m = doc.querySelector('map'); if (!m) throw new Error('not a TMX map');
  const W = +m.getAttribute('width'), H = +m.getAttribute('height'), N = W * H;
  const map = newMapModel(src.name, W, H); map.tw = +m.getAttribute('tilewidth') || 16; map.th = +m.getAttribute('tileheight') || 16; map.src = src;
  map.props = Object.entries(readProps(m));
  for (const el of m.children){
    if (el.tagName === 'tileset'){ const fg = +el.getAttribute('firstgid');
      if (el.getAttribute('source')){ // external .tsx next to the map
        const dir = src.rel ? src.rel.split('/').slice(0, -1).join('/') : ''; const f = fileAt(src.kind, normPath((dir ? dir + '/' : '') + el.getAttribute('source').replace(/\\/g, '/')));
        if (f){ const d = new DOMParser().parseFromString(await f.text(), 'application/xml'); map.tilesets.push(parseTilesetEl(d.querySelector('tileset'), fg)); }
        else map.tilesets.push({firstgid: fg, name: el.getAttribute('source'), image: stripExt(el.getAttribute('source')), columns:0, tilecount:0, tw:16, th:16, tileProps:{}, anims:{}, missing:true}); }
      else map.tilesets.push(parseTilesetEl(el, fg)); }
    else if (el.tagName === 'layer'){ const d = [...el.children].find(c => c.tagName === 'data');
      map.layers.push({name: el.getAttribute('name'), data: d ? await decodeLayer(d, N) : new Uint32Array(N), visible: el.getAttribute('visible') !== '0', opacity: +(el.getAttribute('opacity') ?? 1), props: readProps(el), locked:false}); }
    else if (el.tagName === 'objectgroup'){ const lname = el.getAttribute('name');
      for (const o of el.children){ if (o.tagName !== 'object') continue; const p = readProps(o); if (!Object.keys(p).length) continue;
        const x = +o.getAttribute('x') || 0, y = +o.getAttribute('y') || 0, w = +o.getAttribute('width') || map.tw, h = +o.getAttribute('height') || map.th;
        const x0 = Math.floor(x / map.tw), y0 = Math.floor(y / map.th), x1 = Math.max(x0, Math.ceil((x + w) / map.tw) - 1), y1 = Math.max(y0, Math.ceil((y + h) / map.th) - 1);
        for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tx >= 0 && ty >= 0 && tx < W && ty < H) Object.assign(tdataAt(map, lname, tx, ty, true), p); } }
  }
  map.tilesets.sort((a, b) => a.firstgid - b.firstgid);
  return map;
}
function parseTBIN(buf, src){
  const dv = new DataView(buf); let o = 0; const td = new TextDecoder();
  const u8 = () => dv.getUint8(o++), i32 = () => { const v = dv.getInt32(o, true); o += 4; return v; }, f32 = () => { const v = dv.getFloat32(o, true); o += 4; return v; };
  const str = () => { const n = i32(); const s = td.decode(new Uint8Array(buf, o, n)); o += n; return s; };
  const size = () => [i32(), i32()];
  const props = () => { const n = i32(), p = {}; for (let i = 0; i < n; i++){ const k = str(), t = u8(); p[k] = t === 0 ? (u8() ? 'T' : 'F') : t === 1 ? String(i32()) : t === 2 ? String(f32()) : str(); } return p; };
  if (td.decode(new Uint8Array(buf, 0, Math.min(6, buf.byteLength))) !== 'tBIN10') throw new Error('not a tbin map'); o = 6;
  str(); str(); const mprops = props();
  const sheets = []; const ns = i32(); let gid = 1;
  for (let i = 0; i < ns; i++){ const id = str(); str(); const image = str(), sz = size(), tl = size(); size(); size(); const sp = props();
    const tileProps = {}; for (const [k, v] of Object.entries(sp)){ const m = k.match(/^@TileIndex@(\d+)@(.+)$/); if (m) (tileProps[+m[1]] ||= {})[m[2]] = v; }
    sheets.push({firstgid: gid, name: id, tw: tl[0] || 16, th: tl[1] || 16, image, columns: sz[0], tilecount: sz[0] * sz[1], iw: sz[0] * (tl[0] || 16), ih: sz[1] * (tl[1] || 16), tileProps, anims:{}}); gid += Math.max(1, sz[0] * sz[1]); }
  const byId = new Map(sheets.map(s => [s.name, s]));
  const raw = []; const nl = i32(); const tprops = [];
  for (let i = 0; i < nl; i++){ const id = str(); const vis = u8(); str(); const [W, H] = size(); size(); props();
    const g = new Uint32Array(W * H); let cur = null;
    for (let y = 0; y < H; y++){ let x = 0; while (x < W){ const c = u8();
      if (c === 78) x += i32();
      else if (c === 84) cur = byId.get(str()) || null;
      else if (c === 83){ const idx = i32(); u8(); const p = props(); if (cur) g[y * W + x] = cur.firstgid + idx; if (Object.keys(p).length) tprops.push([id, x, y, p]); x++; }
      else if (c === 65){ const interval = i32(); const fc = i32(); let first = null, f = 0; const frames = [];
        while (f < fc){ const d = u8(); if (d === 84) cur = byId.get(str()) || null; else if (d === 83){ const idx = i32(); u8(); props(); if (cur){ if (!first) first = cur.firstgid + idx; frames.push([cur, idx]); } f++; } else throw new Error('bad animation frame'); }
        const p = props(); if (first){ g[y * W + x] = first; const sh = frames[0][0]; if (frames.every(fr => fr[0] === sh) && !sh.anims[frames[0][1]]) sh.anims[frames[0][1]] = frames.map(fr => [fr[1], interval]); }
        if (Object.keys(p).length) tprops.push([id, x, y, p]); x++; }
      else throw new Error('bad tile data'); } }
    raw.push([id, W, H, g, !!vis]); }
  const MW = Math.max(0, ...raw.map(r => r[1])), MH = Math.max(0, ...raw.map(r => r[2]));
  const map = newMapModel(src.name, MW, MH); map.src = src; map.props = Object.entries(mprops); map.tilesets = sheets;
  for (const [id, W, H, g, vis] of raw){ let L = g; if (W !== MW || H !== MH){ L = new Uint32Array(MW * MH); for (let y = 0; y < H; y++) L.set(g.subarray(y * W, (y + 1) * W), y * MW); } map.layers.push({name: id, data: L, visible: vis, opacity: 1, props:{}, locked:false}); }
  for (const [l, x, y, p] of tprops) Object.assign(tdataAt(map, l, x, y, true), p);
  return map;
}
function tdataAt(map, layer, x, y, create){ const L = map.tdata[layer] || (create ? (map.tdata[layer] = new Map()) : null); if (!L) return null; const i = y * map.W + x; let o = L.get(i); if (!o && create){ o = {}; L.set(i, o); } return o || null; }
function mapProp(map, k){ const e = map.props.find(p => p[0].toLowerCase() === k.toLowerCase()); return e ? e[1] : null; }
function setMapProp(map, k, v){ const i = map.props.findIndex(p => p[0].toLowerCase() === k.toLowerCase()); if (v == null || v === ''){ if (i >= 0) map.props.splice(i, 1); } else if (i >= 0) map.props[i][1] = v; else map.props.push([k, v]); }

/* layer draw order as the game does it: Back*, Buildings*, Paths, Front*, AlwaysFront*; Back2 after Back, etc. */
const LAYER_BASE = ['back', 'buildings', 'paths', 'front', 'alwaysfront'];
function layerRank(name){ const m = String(name).match(/^(alwaysfront|back|buildings|front|paths)(-?\d*)$/i); if (!m) return [9, 0, name];
  return [LAYER_BASE.indexOf(m[1].toLowerCase()), m[2] ? +m[2] : 0, name]; }
function sortLayers(map){ map.layers.sort((a, b) => { const A = layerRank(a.name), B = layerRank(b.name); return A[0] - B[0] || A[1] - B[1] || String(A[2]).localeCompare(B[2]); }); }
const isAboveActors = name => { const r = layerRank(name)[0]; return r >= 3 && r < 9; };

/* ---------- writing TMX ---------- */
function xa(s){ return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;'); }
function propsXml(obj, ind){ const e = Array.isArray(obj) ? obj : Object.entries(obj || {}); if (!e.length) return '';
  return `${ind}<properties>\n${e.map(([k, v]) => `${ind} <property name="${xa(k)}" value="${xa(v)}"/>`).join('\n')}\n${ind}</properties>\n`; }
function writeTMX(map, sheetSource){
  let out = `<?xml version="1.0" encoding="UTF-8"?>\n<map version="1.10" tiledversion="1.10.2" orientation="orthogonal" renderorder="right-down" width="${map.W}" height="${map.H}" tilewidth="${map.tw}" tileheight="${map.th}" infinite="0" nextlayerid="${map.layers.length * 2 + 2}" nextobjectid="1">\n`;
  out += propsXml(map.props, ' ');
  for (const ts of map.tilesets){
    const src = sheetSource ? sheetSource(ts) : ts.image;
    out += ` <tileset firstgid="${ts.firstgid}" name="${xa(ts.name)}" tilewidth="${ts.tw}" tileheight="${ts.th}" tilecount="${ts.tilecount}" columns="${ts.columns}">\n  <image source="${xa(src)}" width="${ts.iw}" height="${ts.ih}"/>\n`;
    const ids = [...new Set([...Object.keys(ts.tileProps), ...Object.keys(ts.anims)].map(Number))].sort((a, b) => a - b);
    for (const id of ids){ out += `  <tile id="${id}">\n${propsXml(ts.tileProps[id], '   ')}`;
      if (ts.anims[id]) out += `   <animation>\n${ts.anims[id].map(([t, d]) => `    <frame tileid="${t}" duration="${d}"/>`).join('\n')}\n   </animation>\n`;
      out += `  </tile>\n`; }
    out += ` </tileset>\n`;
  }
  let lid = 1, oid = 1;
  for (const L of map.layers){
    out += ` <layer id="${lid++}" name="${xa(L.name)}" width="${map.W}" height="${map.H}">\n${propsXml(L.props, '  ')}  <data encoding="csv">\n`;
    const rows = []; for (let y = 0; y < map.H; y++){ const r = []; for (let x = 0; x < map.W; x++) r.push(L.data[y * map.W + x] >>> 0); rows.push(r.join(',')); }
    out += rows.join(',\n') + '\n  </data>\n </layer>\n';
  }
  for (const L of map.layers){ const T = map.tdata[L.name]; if (!T || !T.size) continue; const objs = [];
    for (const [i, p] of [...T.entries()].sort((a, b) => a[0] - b[0])){ if (!Object.keys(p).length) continue; const x = i % map.W, y = Math.floor(i / map.W);
      objs.push(`  <object id="${oid++}" name="TileData" x="${x * map.tw}" y="${y * map.th}" width="${map.tw}" height="${map.th}">\n${propsXml(p, '   ')}  </object>`); }
    if (objs.length) out += ` <objectgroup id="${lid++}" name="${xa(L.name)}">\n${objs.join('\n')}\n </objectgroup>\n`; }
  for (const name of Object.keys(map.tdata)) if (!map.layers.some(l => l.name === name) && map.tdata[name].size) console.warn('tile data on a missing layer', name);
  return out.replace(/nextobjectid="1"/, `nextobjectid="${oid}"`) + '</map>\n';
}
