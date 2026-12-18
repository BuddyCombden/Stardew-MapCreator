/* ================================================================ searchable dropdowns
   Every <select> with many options (or data-combo) is upgraded automatically: the select stays in the page (hidden) and
   keeps its value and change handlers; a text box in front of it filters the options as you type. */
const COMBO_MIN = 9;
let COMBO_POP = null;
function enhanceSelect(sel){
  if (sel._combo || sel.dataset.nocombo !== undefined) return;
  if (sel.options.length < COMBO_MIN && sel.dataset.combo === undefined) return;
  const wrap = document.createElement('span'); wrap.className = 'combo ' + sel.className; wrap.style.cssText = sel.style.cssText; wrap.title = sel.title || '';
  const inp = document.createElement('input'); inp.className = 'comboIn'; inp.autocomplete = 'off'; inp.spellcheck = false; wrap.appendChild(inp);
  const caret = document.createElement('span'); caret.className = 'comboCaret'; caret.textContent = '▾'; wrap.appendChild(caret);
  sel.after(wrap); sel.style.display = 'none'; sel._combo = wrap;
  const cur = () => { const o = sel.options[sel.selectedIndex]; return o ? o : null; };
  const show = () => { const o = cur(); const placeholder = !o || o.value === ''; inp.value = placeholder ? '' : o.textContent.trim(); inp.placeholder = o ? o.textContent.trim() : 'Search…'; };
  show(); sel.addEventListener('change', show); sel._comboShow = show;
  let items = [], hi = 0;
  const open = () => {
    closeCombo(); const pop = document.createElement('div'); pop.className = 'comboPop'; document.body.appendChild(pop); COMBO_POP = {pop, sel, inp};
    const r = inp.getBoundingClientRect(); const below = innerHeight - r.bottom, above = r.top; const up = below < 240 && above > below;
    pop.style.left = r.left + 'px'; pop.style.minWidth = Math.max(r.width, 220) + 'px'; pop.style.maxWidth = Math.max(r.width, 420) + 'px';
    if (up){ pop.style.bottom = (innerHeight - r.top + 2) + 'px'; pop.style.maxHeight = Math.min(360, above - 10) + 'px'; } else { pop.style.top = (r.bottom + 2) + 'px'; pop.style.maxHeight = Math.min(360, below - 10) + 'px'; }
    filter(''); };
  const filter = q => {
    const pop = COMBO_POP && COMBO_POP.sel === sel ? COMBO_POP.pop : null; if (!pop) return;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean); items = []; let html = '', lastG = null;
    for (const o of sel.options){ if (o.disabled && o.value === '') continue; const g = o.parentElement && o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '';
      const hay = (o.textContent + ' ' + o.value + ' ' + g).toLowerCase(); if (words.length && !words.every(w => hay.includes(w))) continue;
      if (g !== lastG && g){ html += `<div class="comboG">${esc(g)}</div>`; } lastG = g;
      html += `<div class="comboI ${o.value === sel.value ? 'cur' : ''}" data-i="${items.length}">${esc(o.textContent.trim())}</div>`; items.push(o); if (items.length > 600) break; }
    pop.innerHTML = html || '<div class="comboG" style="text-transform:none">No matches</div>';
    hi = Math.max(0, items.findIndex(o => o.value === sel.value && !words.length)); mark();
    $$('.comboI', pop).forEach(el => { el.onmousedown = e => { e.preventDefault(); pick(items[+el.dataset.i]); }; el.onmousemove = () => { hi = +el.dataset.i; mark(false); }; });
  };
  const mark = (scroll = true) => { const pop = COMBO_POP && COMBO_POP.pop; if (!pop) return; $$('.comboI', pop).forEach(el => el.classList.toggle('hi', +el.dataset.i === hi)); const el = $(`.comboI[data-i="${hi}"]`, pop); if (el && scroll) el.scrollIntoView({block: 'nearest'}); };
  const pick = o => { closeCombo(); if (!o) return; const changed = sel.value !== o.value; sel.value = o.value; show(); inp.blur(); if (changed || o.value === '') sel.dispatchEvent(new Event('change', {bubbles: true})); };
  inp.onfocus = () => { inp.select(); open(); };
  inp.onclick = () => { if (!COMBO_POP || COMBO_POP.sel !== sel) open(); };
  caret.onmousedown = e => { e.preventDefault(); inp.focus(); };
  inp.oninput = () => { if (!COMBO_POP || COMBO_POP.sel !== sel) open(); filter(inp.value); };
  inp.onkeydown = e => { if (e.key === 'ArrowDown'){ e.preventDefault(); hi = Math.min(items.length - 1, hi + 1); mark(); } else if (e.key === 'ArrowUp'){ e.preventDefault(); hi = Math.max(0, hi - 1); mark(); }
    else if (e.key === 'Enter'){ e.preventDefault(); pick(items[hi]); } else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); closeCombo(); show(); inp.blur(); } else if (e.key === 'Tab') { closeCombo(); show(); } };
  inp.onblur = () => setTimeout(() => { if (COMBO_POP && COMBO_POP.sel === sel && document.activeElement !== inp){ closeCombo(); show(); } }, 120);
}
function closeCombo(){ if (COMBO_POP){ COMBO_POP.pop.remove(); COMBO_POP = null; } }
function enhanceAll(root = document){ for (const s of root.querySelectorAll('select')) enhanceSelect(s); }
new MutationObserver(muts => { for (const m of muts) for (const n of m.addedNodes){ if (n.nodeType !== 1) continue; if (n.tagName === 'OPTION' || n.tagName === 'OPTGROUP'){ const s = n.closest('select'); if (s){ if (s._combo) s._comboShow(); else enhanceSelect(s); } continue; } if (n.tagName === 'SELECT') enhanceSelect(n); else if (n.querySelector) enhanceAll(n); } })
  .observe(document.documentElement, {childList: true, subtree: true});
window.addEventListener('resize', closeCombo);
document.addEventListener('scroll', e => { if (COMBO_POP && !COMBO_POP.pop.contains(e.target)) closeCombo(); }, true);
