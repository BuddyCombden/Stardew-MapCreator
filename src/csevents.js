/* ================================================================ cutscenes written in C# (Mod source folder)
   A C# mod can build an event in code: OnAssetRequested → IsEquivalentTo("Data/Events/<location>") → string.Join("/", "cmd", $"…", …).
   The script is put back together from the .cs files: string constants and => properties, ModId from manifest.json, T("key") from
   i18n/default.json (with the mod's / and " replacements), the dictionary key, and the location. */
const CSEV = {ver: -1, list: [], busy: null};
function csStrings(src){ // every C# string literal with its position: "…", $"…", @"…", $@"…"
  const out = []; const re = /(\$@|@\$|\$|@)?"((?:[^"\\\n]|\\.|"")*)"/g; let m;
  while ((m = re.exec(src))) out.push({at: m.index, end: re.lastIndex, interp: !!(m[1] && m[1].includes('$')), verb: !!(m[1] && m[1].includes('@')), raw: m[2]});
  return out;
}
/* lex one C# string starting at i (at the prefix or the quote): handles $"…{T("key")}…", \" and "" */
function csLex(src, i){
  let j = i, interp = false, verb = false; while (src[j] === '$' || src[j] === '@'){ if (src[j] === '$') interp = true; else verb = true; j++; }
  if (src[j] !== '"') return null; j++; const start = j; let depth = 0;
  while (j < src.length){ const ch = src[j];
    if (depth > 0){ if (ch === '"'){ const inner = csLex(src, j); j = inner ? inner.end : j + 1; continue; } if (ch === '{') depth++; else if (ch === '}') depth--; j++; continue; }
    if (!verb && ch === '\\'){ j += 2; continue; }
    if (verb && ch === '"' && src[j + 1] === '"'){ j += 2; continue; }
    if (interp && ch === '{'){ if (src[j + 1] === '{'){ j += 2; continue; } depth = 1; j++; continue; }
    if (ch === '"') break; if (ch === '\n' && !verb) break; j++; }
  return {raw: src.slice(start, j), interp, verb, end: j + 1, at: i};
}
function csArgStrings(args){ const out = []; for (let i = 0; i < args.length; i++){ const ch = args[i]; if (ch === '"' || ((ch === '$' || ch === '@') && /[$@"]/.test(args[i + 1]))){ const L = csLex(args, i); if (L){ out.push(L); i = L.end - 1; } } } return out; }
function csUnescape(s, verb){ return verb ? s.replace(/""/g, '"') : s.replace(/\\(["\\nrt0])/g, (_, c) => ({n: '\n', r: '', t: '\t', '0': ''}[c] ?? c)); }
function csStrip(src){ return src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:"])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length)); }
async function csEventsAll(){
  if (CSEV.ver === AS.ver) return CSEV.list; if (CSEV.busy) return CSEV.busy;
  CSEV.busy = (async () => {
    const files = [...AS.files.values()].filter(f => f.kind === 'src'); const list = [];
    const cs = files.filter(f => /\.cs$/i.test(f.rel)); if (!cs.length){ CSEV.ver = AS.ver; CSEV.list = []; CSEV.busy = null; return []; }
    const texts = new Map(); for (const f of cs){ try { texts.set(f, csStrip(await f.text())); } catch(e){} }
    // project of a file = the folder holding the nearest manifest.json
    const mans = []; for (const f of files.filter(f => /(^|\/)manifest\.json$/i.test(f.rel))){ try { const j = parseLoose(await f.text()); mans.push({dir: f.rel.replace(/manifest\.json$/i, ''), id: j.UniqueID || '', name: j.Name || j.UniqueID || f.rel}); } catch(e){} }
    const i18n = new Map(); for (const f of files.filter(f => /i18n\/default\.json$/i.test(f.rel))){ try { i18n.set(f.rel.replace(/i18n\/default\.json$/i, ''), parseLoose(await f.text()) || {}); } catch(e){} }
    const projOf = rel => mans.filter(m => rel.toLowerCase().startsWith(m.dir.toLowerCase())).sort((a, b) => b.dir.length - a.dir.length)[0] || {dir: '', id: '', name: 'C# mod'};
    for (const [f, src] of texts){
      if (!/Data\/Events\//.test(src)) continue;
      const P = projOf(f.rel); const tr = i18n.get(P.dir) || [...i18n.entries()].find(([d]) => P.dir.toLowerCase().startsWith(d.toLowerCase()))?.[1] || {};
      // symbols across the project: Name => "…" / Name = "…" / string Name = Other.Name
      const lit = new Map(), alias = new Map();
      for (const [g, s] of texts){ if (!g.rel.toLowerCase().startsWith(P.dir.toLowerCase())) continue;
        const re = /\b(\w+)\s*(?:=>|=)\s*(\$?@?"(?:[^"\\\n]|\\.)*")\s*[;,)]/g; let m; while ((m = re.exec(s))) if (!lit.has(m[1])) lit.set(m[1], m[2]);
        const ra = /\b(?:string|var)\s+(\w+)\s*=\s*([\w.]+)\s*;/g; while ((m = ra.exec(s))) alias.set(m[1], m[2]); }
      const evalL = (L, depth = 0) => { if (!L) return ''; if (!L.interp) return csUnescape(L.raw, L.verb);
        let out = '', i = 0; const r = L.raw; while (i < r.length){ const ch = r[i];
          if (ch === '{' && r[i + 1] === '{'){ out += '{'; i += 2; continue; } if (ch === '}' && r[i + 1] === '}'){ out += '}'; i += 2; continue; }
          if (ch === '{'){ let d = 1, j = i + 1; while (j < r.length && d){ if (r[j] === '"'){ const inner = csLex(r, j); j = inner ? inner.end : j + 1; continue; } if (r[j] === '{') d++; else if (r[j] === '}') d--; j++; } out += evalExpr(r.slice(i + 1, j - 1).trim(), depth + 1); i = j; continue; }
          if (!L.verb && ch === '\\'){ out += csUnescape(r.slice(i, i + 2), false); i += 2; continue; }
          if (L.verb && ch === '"' && r[i + 1] === '"'){ out += '"'; i += 2; continue; }
          out += ch; i++; }
        return out; };
      const evalLit = (q, depth = 0) => evalL(csLex(q, 0), depth);
      const evalExpr = (ex, depth = 0) => { if (depth > 8) return '';
        const t = ex.match(/^T\(\s*"([^"]+)"\s*\)$/); if (t){ const v = tr[t[1]]; return v == null ? `[${t[1]}]` : String(v).replace(/\//g, ' ').replace(/"/g, "'"); }
        const id = ex.replace(/:.*$/, '').split('.').pop().replace(/\(\)$/, '');
        if (/^ModId$|UniqueID$/i.test(id)) return P.id || 'ModId';
        if (lit.has(id)) return evalLit(lit.get(id), depth + 1);
        if (alias.has(id)) return evalExpr(alias.get(id), depth + 1);
        return `{${ex}}`; };
      const re = /IsEquivalentTo\(\s*(\$?@?"(?:[^"\\\n]|\\.)*")\s*\)/g; let m; const blocks = [];
      while ((m = re.exec(src))){ const loc = evalLit(m[1]); if (/^Data\/Events\//i.test(loc)) blocks.push({at: re.lastIndex, loc: loc.slice(12)}); else blocks.push({at: re.lastIndex, loc: null}); }
      blocks.forEach((b, bi) => { if (!b.loc) return; const end = bi + 1 < blocks.length ? blocks[bi + 1].at : src.length; const part = src.slice(b.at, end);
        // local aliases in this block (string J = X.CommandName;)
        const ra = /\b(?:string|var)\s+(\w+)\s*=\s*([\w.]+)\s*;/g; let a; while ((a = ra.exec(part))) alias.set(a[1], a[2]);
        const joins = []; const rj = /string\.Join\(\s*"\/"\s*,/g; let j;
        while ((j = rj.exec(part))){ let i = rj.lastIndex, depth = 1; const startI = i;
          while (i < part.length && depth){ const ch = part[i]; if (ch === '"' || ((ch === '$' || ch === '@') && /[$@"]/.test(part[i + 1]))){ const L = csLex(part, i); if (L){ i = L.end; continue; } } if (ch === '(') depth++; else if (ch === ')') depth--; i++; }
          const args = part.slice(startI, i - 1); const bits = csArgStrings(args).map(L => evalL(L));
          joins.push({v: bits.join('/'), at: i}); rj.lastIndex = i; }
        const keys = []; const rk = /\[\s*(\$?@?"(?:[^"\\\n]|\\.)*")\s*\]\s*=/g; let k; while ((k = rk.exec(part))) keys.push(evalLit(k[1]));
        joins.forEach((jn, ji) => { if (!isEventScript(jn.v)) return; list.push({loc: b.loc, k: keys[ji] || keys[0] || `${P.id}_CodeEvent${ji + 1}/`, v: jn.v, from: P.name + ' (C#)', file: f.rel}); });
      });
    }
    CSEV.list = list; CSEV.ver = AS.ver; CSEV.busy = null; return list;
  })(); return CSEV.busy;
}
function locMatches(evLoc, name){ const a = String(evLoc).toLowerCase(), n = String(name).toLowerCase(); if (a === n) return true; const short = a.replace(/^.*[_.]/, ''); return a.endsWith('_' + n) || n === short || n.startsWith(short + '_'); }

/* ---------- Binning Revamped's cave Junimos in cutscenes: BinningRevampedJunimo spawn | do | clear (CaveJunimos.cs) ---------- */
const CJ_SPEED = 1.6; // tiles per second, cave_junimos.json default
function cjParseDir(s){ return ({u: 0, r: 1, d: 2, l: 3})[String(s || '').toLowerCase()[0]] ?? -1; }
function cjParse(text){ const p = String(text || '').trim().split(/\s+/).filter(Boolean); if (!p.length) return null; const op = p[0].toLowerCase(); const st = {op};
  const range = (s, d) => { const m = String(s || '').match(/^(\d+)(?:-(\d+))?$/); return m ? [+m[1], +(m[2] || m[1])] : [d, d]; };
  if (op === 'walk'){ st.dir = cjParseDir(p[1]); st.amount = p[2] != null ? +p[2] : 1; }
  else if (op === 'face') st.dir = cjParseDir(p[1]);
  else if (op === 'anim'){ st.name = (p[1] || 'idle').toLowerCase(); [st.min, st.max] = range(p[2], 1); st.dir = cjParseDir(p[3]); }
  else if (op === 'carry') st.item = p[1] != null && !isNaN(+p[1]) ? +p[1] : -1;
  else if (op === 'hold' || op === 'pause') st.amount = p[1] != null ? +p[1] : 500;
  else if (op === 'again'){ st.amount = +p[1] || 1; [st.min, st.max] = range(p[2], 1); }
  else if (!['drop', 'greet', 'sway'].includes(op)) return null;
  return st; }
function cjAnimInfo(j){ const d = j.dir, F = (a, b) => Array.from({length: b - a + 1}, (_, i) => a + i);
  switch (j.anim){ case 'walk': case 'bounce': return [d === 0 ? F(32, 39) : d === 1 || d === 3 ? F(16, 23) : F(0, 7), d === 3, j.anim === 'walk' ? 100 : 160];
    case 'cheer': return [F(12, 15), false, 160]; case 'search': return [F(12, 15), false, 600]; case 'wave': return [F(28, 31), false, 250];
    case 'carry': return [F(44, 47), false, 240]; case 'hold': return [[44], false, 1000];
    default: return [d === 0 ? F(40, 43) : d === 1 || d === 3 ? F(24, 27) : F(8, 11), d === 3, j.anim === 'excited' ? 160 : j.anim === 'rest' ? 300 : 240]; } }
function cjSetAnim(j, anim, dir){ if (j.anim === anim && j.dir === dir) return; j.anim = anim; j.dir = dir; j.clock = 0; }
function cjBegin(j, s){
  switch (s.op){
    case 'walk': case 'sway': j.moveDir = s.op === 'sway' ? (j.swayRight ? 1 : 3) : (s.dir < 0 ? j.facing : s.dir); if (s.op === 'sway') j.swayRight = !j.swayRight;
      j.left = s.op === 'sway' ? .5 : Math.max(0, s.amount); if (j.carry >= 0) cjSetAnim(j, 'carry', 2); else { j.facing = j.moveDir; cjSetAnim(j, 'walk', j.moveDir); } return j.left <= 0;
    case 'face': if (s.dir >= 0) j.facing = s.dir; if (j.carry < 0) cjSetAnim(j, ['walk', 'bounce', 'idle', 'excited', 'rest'].includes(j.anim) ? j.anim : 'idle', j.facing); return true;
    case 'anim': { if (s.name !== 'carry') j.carry = -1; if (s.dir >= 0) j.facing = s.dir; cjSetAnim(j, s.name, ['cheer', 'search', 'wave', 'carry'].includes(s.name) ? 2 : j.facing);
      const cyc = s.min + Math.floor(Math.random() * (s.max - s.min + 1)); const [fr, , ms] = cjAnimInfo(j); j.stepLeft = cyc >= 999 ? Infinity : cyc * fr.length * ms; return j.stepLeft <= 0; }
    case 'carry': j.carry = s.item >= 0 ? s.item % 7 : Math.floor(Math.random() * 7); cjSetAnim(j, 'carry', 2); return true;
    case 'drop': j.carry = -1; cjSetAnim(j, 'idle', j.facing); return true;
    case 'hold': j.carry = Math.floor(Math.random() * 7); cjSetAnim(j, 'hold', 2); j.stepLeft = s.amount; return false;
    case 'pause': j.stepLeft = s.amount; return false;
    case 'again': { const back = Math.max(1, s.amount | 0); j.againLeft ||= {}; let left = j.againLeft[j.idx]; if (left == null) left = s.min + Math.floor(Math.random() * (s.max - s.min + 1));
      if (left > 0){ j.againLeft[j.idx] = left - 1; j.idx = Math.max(0, j.idx - back) - 1; } else delete j.againLeft[j.idx]; return true; }
    default: return true; } }
function cjRun(j, s, dt){ if (s.op === 'walk' || s.op === 'sway'){ const st = Math.min(j.left, CJ_SPEED * dt / 1000); const v = [[0, -1], [1, 0], [0, 1], [-1, 0]][j.moveDir] || [0, 1]; j.x += v[0] * st; j.y += v[1] * st; j.left -= st; return j.left <= 1e-4; }
  if (s.op === 'anim' || s.op === 'hold' || s.op === 'pause'){ j.stepLeft -= dt; return j.stepLeft <= 0; } return true; }
function cjStep(st, dt){ if (!st.jun) return; for (const j of st.jun.values()){ j.clock = (j.clock || 0) + dt; let guard = 0;
  while (j.idx < j.steps.length && guard++ < 50){ const s = j.steps[j.idx]; if (!j.started){ j.started = true; if (cjBegin(j, s)){ j.idx++; j.started = false; continue; } } if (cjRun(j, s, dt)){ j.idx++; j.started = false; dt = 0; continue; } break; } } }
function cjInstant(j){ let guard = 0; while (j.idx < j.steps.length && guard++ < 200){ const s = j.steps[j.idx]; if (cjBegin(j, s) || s.op === 'pause' || s.op === 'hold' || (s.op === 'anim' && j.stepLeft === Infinity)){ if (s.op === 'walk' || s.op === 'sway'){ const v = [[0, -1], [1, 0], [0, 1], [-1, 0]][j.moveDir] || [0, 1]; j.x += v[0] * j.left; j.y += v[1] * j.left; j.left = 0; } if (s.op === 'anim' && j.stepLeft === Infinity) break; j.idx++; continue; }
  if (s.op === 'walk' || s.op === 'sway'){ const v = [[0, -1], [1, 0], [0, 1], [-1, 0]][j.moveDir] || [0, 1]; j.x += v[0] * j.left; j.y += v[1] * j.left; j.left = 0; } j.idx++; } }
function cjCommand(st, s, instant){
  const t = tokens(s); const a = t.slice(1).map(x => x.v); const act = (a[0] || '').toLowerCase(), id = a[1]; st.jun ||= new Map();
  if (act === 'spawn'){ const j = {id, x: +a[2] || 10, y: +a[3] || 8, tint: a[4] || '#ffffff', overlay: /^hat$/i.test(a[5] || '') ? 'hat' : 'glasses', facing: 2, anim: 'wave', dir: 2, carry: -1, clock: 0, steps: [cjParse('anim wave 999')], idx: 0, started: false, born: performance.now()}; st.jun.set(id, j); }
  else if (act === 'do'){ const j = st.jun.get(id); if (j){ const q = s.match(/"([^"]*)"/); const txt = q ? q[1] : a.slice(2).join(' '); j.steps = txt.split('|').map(x => cjParse(x)).filter(Boolean); j.idx = 0; j.started = false; if (instant) cjInstant(j); } }
  else if (act === 'clear') st.jun.clear();
  return null;
}
function sceneJunimos(){ const S = E.scene; if (!S) return []; const st = (S.playing || S.paused) && S.st ? S.st : (E.tool === 'scene' || S.pinned) ? S.preview : null; return st && st.jun ? [...st.jun.values()] : []; }
function drawSceneJunimo(c, j){
  const A = junimoArt(); const [frames, flip, ms] = cjAnimInfo(j); const step = Math.floor((j.clock || 0) / Math.max(1, ms)) % frames.length; const frame = frames[step];
  const px = Math.round(j.x * TILE), py = Math.round(j.y * TILE);
  const base = jLayer(A.base, frame, j.tint); const ov = frame < 48 ? jLayer(j.overlay === 'hat' ? jFileFor('hat') : jFileFor('glasses'), frame) : null;
  c.save(); c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(px + 8, py + 15, 5, 2, 0, 0, Math.PI * 2); c.fill();
  if (flip){ c.translate(px + 16, py); c.scale(-1, 1); } else c.translate(px, py); if (base) c.drawImage(base, 0, 0); if (ov) c.drawImage(ov, 0, 0); c.restore();
  if (j.carry >= 0 && A.carry){ const im = imgSync(A.carry); const bob = j.anim === 'carry' && step % 2 === 1 ? 1 : 0; if (im) c.drawImage(im, j.carry * 16, 0, 16, 16, px, py - 10 + bob, 16, 16); else imgOf(A.carry).then(() => draw()); }
}
