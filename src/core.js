"use strict";
/* ================================================================ core: helpers, storage, dialogs */
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 10);
const baseName = p => String(p || '').split(/[\\/]/).pop();
const stripExt = p => String(p || '').replace(/\.[^./\\]+$/, '');
const TILE = 16, FH = 0x80000000, FV = 0x40000000, FD = 0x20000000, GMASK = 0x1FFFFFFF;
const DIRS = ['up', 'right', 'down', 'left'];

function toast(msg, kind='', ms=4200){
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.innerHTML = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), ms);
}
/* ---------- loading progress: a bar along the top and a card listing what's loading ---------- */
const LOADS = new Map(); let LOADT = 0;
function loading(id, label, frac, detail){ const o = LOADS.get(id) || {t0: performance.now()}; Object.assign(o, {label, frac, detail}); LOADS.set(id, o); renderLoads(); }
function loaded(id){ if (!LOADS.delete(id)) return; renderLoads(); }
function renderLoads(){ if (LOADT) return; LOADT = requestAnimationFrame(() => { LOADT = 0; drawLoads(); }); }
function drawLoads(){
  let top = $('#loadTop'), card = $('#loadCard');
  if (!top){ top = document.createElement('div'); top.id = 'loadTop'; top.innerHTML = '<i></i>'; document.body.appendChild(top); card = document.createElement('div'); card.id = 'loadCard'; document.body.appendChild(card); }
  const L = [...LOADS.values()];
  if (!L.length){ top.classList.remove('on'); card.classList.remove('on'); return; }
  const known = L.filter(o => o.frac != null); const avg = known.length ? known.reduce((s, o) => s + clamp(o.frac, 0, 1), 0) / L.length : null;
  top.classList.add('on'); top.classList.toggle('ind', avg == null); $('i', top).style.width = avg == null ? '' : (avg * 100).toFixed(1) + '%';
  card.classList.add('on');
  card.innerHTML = L.map(o => `<div class="ld"><div class="ldh"><span>${o.label}</span><span class="dim">${o.frac != null ? Math.round(clamp(o.frac, 0, 1) * 100) + '%' : ''}</span></div><div class="prog ${o.frac == null ? 'ind' : ''}"><i style="${o.frac == null ? '' : 'width:' + (clamp(o.frac, 0, 1) * 100).toFixed(1) + '%'}"></i></div>${o.detail ? `<div class="ldd">${o.detail}</div>` : ''}</div>`).join('');
}
function status(msg){ $('#stMsg').innerHTML = msg || ''; }
function progress(frac){ const p = $('#stProg'); if (frac == null){ p.style.display = 'none'; return; } p.style.display = ''; $('i', p).style.width = (clamp(frac,0,1)*100).toFixed(1) + '%'; }

/* small UI prefs live in localStorage; maps, tilesheets and art never do (they stay on disk) */
const PREF = (() => { let p = {}; try { p = JSON.parse(localStorage.getItem('mc.prefs') || '{}'); } catch(e){} return p; })();
function savePrefs(){ try { localStorage.setItem('mc.prefs', JSON.stringify(PREF)); } catch(e){} }
function pref(k, d){ return PREF[k] === undefined ? d : PREF[k]; }
function setPref(k, v){ PREF[k] = v; savePrefs(); }

/* IndexedDB: folder handles and the folder index (paths only) */
let _db = null;
function idb(){
  if (_db) return _db;
  _db = new Promise((res, rej) => { const q = indexedDB.open('mc-map-creator', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  return _db;
}
async function kvGet(k){ try { const db = await idb(); return await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch(e){ return undefined; } }
async function kvSet(k, v){ try { const db = await idb(); await new Promise(res => { const q = db.transaction('kv','readwrite').objectStore('kv').put(v, k); q.onsuccess = res; q.onerror = res; }); } catch(e){} }
async function kvDel(k){ try { const db = await idb(); await new Promise(res => { const q = db.transaction('kv','readwrite').objectStore('kv').delete(k); q.onsuccess = res; q.onerror = res; }); } catch(e){} }

/* modal dialogs */
const dlgEl = () => $('#dlg');
function modal(html, {wide=false, onOpen=null}={}){
  const d = dlgEl(); d.innerHTML = html; d.style.width = wide ? 'min(900px,94vw)' : '';
  return new Promise(res => {
    d._res = res; d.returnValue = '';
    d.onclose = () => { const r = d._result; d._result = undefined; res(r); };
    d.showModal(); if (onOpen) onOpen(d);
    const f = d.querySelector('[autofocus]') || d.querySelector('input,select,textarea'); if (f) { f.focus(); if (f.select) f.select(); }
  });
}
function closeModal(result){ const d = dlgEl(); d._result = result; d.close(); }
async function ask(title, {label='Name', value='', placeholder='', ok='OK', note=''}={}){
  return modal(`<h2>${esc(title)}</h2>${note?`<div class="note">${note}</div>`:''}<div class="form"><label>${esc(label)}</label><input id="askIn" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus></div>
    <div class="foot"><button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>${esc(ok)}</button></div>`,
    {onOpen: d => { const go = () => closeModal($('#askIn', d).value.trim() || null);
      $('[data-ok]', d).onclick = go; $('[data-x]', d).onclick = () => closeModal(null);
      $('#askIn', d).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; }});
}
async function confirmBox(title, text, ok='OK', bad=false){
  return modal(`<h2>${esc(title)}</h2><div>${text}</div><div class="foot"><button class="btn" data-x>Cancel</button><button class="btn ${bad?'bad':'pri'}" data-ok autofocus>${esc(ok)}</button></div>`,
    {onOpen: d => { $('[data-ok]', d).onclick = () => closeModal(true); $('[data-x]', d).onclick = () => closeModal(false); $('[data-ok]', d).focus(); }});
}
function popMenu(x, y, items){
  $$('.menu').forEach(m => m.remove());
  const m = document.createElement('div'); m.className = 'menu';
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" ${it.disabled?'disabled style="opacity:.4"':''}><span>${it.label}</span><span class="dim">${it.key||''}</span></button>`).join('');
  document.body.appendChild(m);
  const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 6) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
  m.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; m.remove(); items[+b.dataset.i].fn(); };
  setTimeout(() => document.addEventListener('mousedown', function h(e){ if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', h); } }), 0);
}
function download(blob, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function copyText(t, what='Copied'){ try { await navigator.clipboard.writeText(t); toast(what + ' to the clipboard', 'ok'); } catch(e){ toast('Clipboard blocked — select and copy by hand', 'bad'); } }

/* JSON as SMAPI / Content Patcher accept it (comments, trailing commas, unquoted keys, single quotes) — from the BinEditor */
function stripJsonc(text){
  text=String(text).replace(/^﻿/,'');
  const n=text.length, out=[]; let i=0, last='';
  const needComma=()=> last==='"'||last==='}'||last===']'||/[0-9a-z]/i.test(last);
  while (i<n){ const c=text[i];
    if (c==='"'){ if (needComma()) out.push(',');
      let j=i+1, s='"';
      while (j<n){ const d=text[j];
        if (d==='\\'){ s+=d+(text[j+1]||''); j+=2; continue; }
        if (d==='"'){ s+='"'; j++; break; }
        const code=d.charCodeAt(0); if (code<32){ s+= d==='\n'?'\\n': d==='\r'?'\\r': d==='\t'?'\\t' : '\\u'+code.toString(16).padStart(4,'0'); j++; continue; }
        s+=d; j++; }
      out.push(s); i=j; last='"'; continue; }
    if (c==="'"){ if (needComma()) out.push(',');
      let j=i+1, s='"';
      while (j<n){ const d=text[j];
        if (d==='\\'){ const e=text[j+1]||''; s+= e==="'"? "'" : d+e; j+=2; continue; }
        if (d==="'"){ j++; break; }
        if (d==='"'){ s+='\\"'; j++; continue; }
        const code=d.charCodeAt(0); if (code<32){ s+= d==='\n'?'\\n': d==='\r'?'\\r': d==='\t'?'\\t' : '\\u'+code.toString(16).padStart(4,'0'); j++; continue; }
        s+=d; j++; }
      out.push(s+'"'); i=j; last='"'; continue; }
    if (c==='/' && text[i+1]==='/'){ while (i<n && text[i]!=='\n') i++; continue; }
    if (c==='/' && text[i+1]==='*'){ i+=2; while (i<n && !(text[i]==='*'&&text[i+1]==='/')) i++; i+=2; continue; }
    if (c===' '||c==='\n'||c==='\r'||c==='\t'){ out.push(c); i++; continue; }
    if (c===','){ if (last===','||last==='['||last==='{'||last===''){ i++; continue; } out.push(c); last=','; i++; continue; }
    if (c==='}'||c===']'){ for (let k=out.length-1;k>=0;k--){ if (/^\s+$/.test(out[k])) continue; if (out[k]===',') out[k]=''; break; } out.push(c); last=c; i++; continue; }
    if (c==='{'||c==='['){ if (needComma()) out.push(','); out.push(c); last=c; i++; continue; }
    if (/[0-9a-z_\-]/i.test(c) || (c==='.' && /[0-9]/.test(text[i+1]||''))){ let j=i; while (j<n && /[0-9a-z_.+\-]/i.test(text[j])) j++; let w=text.slice(i,j);
      if (needComma()) out.push(',');
      let k=j; while (k<n && /\s/.test(text[k])) k++;
      if (text[k]===':') w='"'+w+'"'; else if (/^-?\./.test(w)) w=w.replace('.','0.');
      out.push(w); last=w[w.length-1]; i=j; continue; }
    out.push(c); last=c; i++; }
  return out.join('');
}
function parseLoose(text){ const t = stripJsonc(text); if (!t.trim()) return null; return JSON.parse(t); }
