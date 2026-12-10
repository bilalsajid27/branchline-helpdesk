/* Branchline Help Desk: File Explorer that behaves like Windows.
   Select (click, Ctrl+click, Shift+click, Ctrl+A), open (double-click / Enter), New folder (Ctrl+Shift+N), Rename (F2), Cut / Copy / Paste
   (Ctrl+X / C / V), Delete to the Recycle Bin (Delete), permanent delete (Shift+Delete, with a prompt), Undo (Ctrl+Z) and Redo (Ctrl+Y),
   right-click menu, and the Recycle Bin (desktop icon and navigation pane) with Restore / Delete / Empty.
   Changes with a real PowerShell equivalent run it (so they show in the PowerShell log); Recycle Bin moves are logged as GUI steps. */
(function () {
'use strict';
const S = window.SIM, GUI = window.GUI; if (!S || !GUI || !S.fs) return;
const APPS = GUI.apps, h = GUI.h, FS = S.fs, esc = h.esc, q = h.q, lc = S.lc;
const BIN = '::bin';
const X = () => h.X(), cur = () => h.cur(), st = () => h.st('explorer');
const ftype = n => /\.msi$/i.test(n) ? 'Windows Installer Package' : /\.ini$/i.test(n) ? 'Configuration settings' : /\.txt$/i.test(n) ? 'Text Document' : /\.(spl|shd)$/i.test(n) ? 'Spool file' : /\.locked$/i.test(n) ? 'LOCKED File' : /\.log$/i.test(n) ? 'Text Document' : /\.ps1$/i.test(n) ? 'Windows PowerShell Script' : n.includes('.') ? n.split('.').pop().toUpperCase() + ' File' : 'File';
const size = t => { const b = String(t || '').length; return b < 1024 ? (b ? '1 KB' : '0 KB') : Math.ceil(b / 1024) + ' KB'; };
const short = p => p.split('\\').pop();

/* ---------- logging and the undo stack ---------- */
function log(t) { const x = X(); if (x && x.log) x.log('File Explorer › ' + t); }
function tick() { const x = X(); if (x && S.tickWorld) S.tickWorld(x.env, x.sc); }
function push(entry) { const s = st(); s.undo = (s.undo || []).concat([entry]).slice(-50); s.redo = []; }
function runOk(line, via) { const r = h.act(line, 'File Explorer › ' + via); return !(r && r.e); }
const LABEL = { del: 'Delete', ren: 'Rename', move: 'Move', copy: 'Copy', new: 'New folder', restore: 'Restore' };

function recycle(paths) {
  const x = X(), m = cur(), done = [];
  for (const p of paths) {
    const r = FS.recycle(x.env, m, p);
    if (r.e) { x.toast(r.e); break; }
    done.push({ id: r.id, path: r.path });
  }
  if (done.length) { log('Delete: ' + done.map(d => d.path).join(', ') + ' moved to the Recycle Bin'); tick(); }
  return done;
}
function restoreIds(ids) {
  const x = X(), m = cur(), done = [];
  for (const id of ids) { const r = FS.restore(x.env, m, id); if (!r.e) done.push(r.path); }
  if (done.length) { log('Restore: ' + done.join(', ') + ' put back from the Recycle Bin'); tick(); }
  return done;
}
/* one step back (dir < 0) or forward (dir > 0) for an undo entry; returns false when it can no longer be done */
function apply(e, back) {
  const m = cur();
  if (e.t === 'del') {
    if (back) { const ok = restoreIds(e.items.map(i => i.id)); if (!ok.length) return false; e.paths = ok; return true; }
    const d = recycle(e.paths); if (!d.length) return false; e.items = d; return true;
  }
  if (e.t === 'restore') {
    if (back) { const d = recycle(e.paths); if (!d.length) return false; e.items = d; return true; }
    const ok = restoreIds(e.items.map(i => i.id)); if (!ok.length) return false; e.paths = ok; return true;
  }
  if (e.t === 'ren') { const [a, b] = back ? [e.to, e.from] : [e.from, e.to]; if (!FS.exists(m, a)) return false; return runOk('Rename-Item ' + q(a) + ' ' + q(short(b)), back ? 'Undo Rename' : 'Redo Rename'); }
  if (e.t === 'move') { let ok = false; for (const [a, b] of e.pairs) { const [f, t] = back ? [b, a] : [a, b]; if (FS.exists(m, f) && runOk('Move-Item ' + q(f) + ' ' + q(t), back ? 'Undo Move' : 'Redo Move')) ok = true; } return ok; }
  if (e.t === 'copy') {
    if (back) { let ok = false; for (const [, b] of e.pairs) if (FS.exists(m, b) && runOk('Remove-Item ' + q(b) + ' -Recurse', 'Undo Copy')) ok = true; return ok; }
    let ok = false; for (const [a, b] of e.pairs) if (FS.exists(m, a) && !FS.exists(m, b) && runOk('Copy-Item ' + q(a) + ' ' + q(b) + ' -Recurse', 'Redo Copy')) ok = true; return ok;
  }
  if (e.t === 'new') { if (back) return FS.exists(m, e.path) && runOk('Remove-Item ' + q(e.path) + ' -Recurse', 'Undo New folder'); return !FS.exists(m, e.path) && runOk('New-Item ' + q(e.path) + ' -ItemType Directory', 'Redo New folder'); }
  return false;
}
function undo() {
  const s = st(), x = X(); const e = (s.undo || []).pop();
  if (!e) return x.toast('Nothing to undo.');
  if (apply(e, true)) { (s.redo = s.redo || []).push(e); x.toast('Undo ' + LABEL[e.t] + (e.t === 'del' ? ': restored ' + e.paths.map(short).join(', ') : '') + '  (Ctrl+Y to redo)'); }
  else x.toast('Can\'t undo ' + LABEL[e.t] + ': the item has changed or is gone since then.');
  s.sel = []; h.redraw();
}
function redo() {
  const s = st(), x = X(); const e = (s.redo || []).pop();
  if (!e) return x.toast('Nothing to redo.');
  if (apply(e, false)) { (s.undo = s.undo || []).push(e); x.toast('Redo ' + LABEL[e.t]); }
  else x.toast('Can\'t redo ' + LABEL[e.t] + ': the item has changed since then.');
  s.sel = []; h.redraw();
}

/* ---------- actions ---------- */
function del(paths) { if (!paths.length) return; const d = recycle(paths); if (d.length) push({ t: 'del', items: d, paths: d.map(i => i.path) }); st().sel = []; h.redraw(); }
function delForever(paths) { let ok = 0; for (const p of paths) { if (runOk('Remove-Item ' + q(p) + ' -Recurse -Force', 'Delete permanently')) ok++; else break; } const s = st(); s.confirm = null; s.sel = []; if (ok) X().toast(ok + ' item' + (ok > 1 ? 's' : '') + ' permanently deleted. This can\'t be undone.'); h.redraw(); }
function newFolder() {
  const s = st(), m = cur(); if (s.path === BIN) return;
  const n = FS.free(m, s.path, 'New folder'); const p = s.path + '\\' + n;
  if (runOk('New-Item ' + q(p) + ' -ItemType Directory', 'New › Folder')) { push({ t: 'new', path: p }); s.sel = [p]; s.ren = p; }
  h.redraw();
}
function rename(p, nn) {
  const s = st(); s.ren = null; nn = String(nn || '').trim();
  if (!nn || nn === short(p)) return h.redraw();
  const to = FS.parentOf(p) + '\\' + nn;
  if (runOk('Rename-Item ' + q(p) + ' ' + q(nn), 'Rename')) { push({ t: 'ren', from: p, to }); s.sel = [to]; }
  h.redraw();
}
function clip(mode) { const s = st(); if (!(s.sel || []).length) return; s.clip = { mode, paths: s.sel.slice(), on: cur().name }; X().toast((mode === 'cut' ? 'Cut ' : 'Copied ') + s.sel.length + ' item' + (s.sel.length > 1 ? 's' : '') + '. Open the target folder and press Ctrl+V.'); h.redraw(); }
function paste() {
  const s = st(), m = cur(), c = s.clip; if (!c || s.path === BIN) return;
  if (c.on !== m.name) return X().toast('The clipboard holds items from ' + c.on + '. Copy files between machines over the network instead.');
  const pairs = [];
  for (const p of c.paths) {
    if (!FS.exists(m, p)) continue;
    if (lc(s.path + '\\').startsWith(lc(p) + '\\')) { X().toast('The destination folder is a subfolder of the source folder.'); continue; }
    if (c.mode === 'cut') {
      if (lc(FS.parentOf(p)) === lc(s.path)) continue;
      const to = s.path + '\\' + short(p); if (FS.exists(m, to)) { X().toast('The destination already has an item named "' + short(p) + '".'); continue; }
      if (runOk('Move-Item ' + q(p) + ' ' + q(to), 'Paste (move)')) pairs.push([p, to]); else break;
    } else {
      const name = FS.exists(m, s.path + '\\' + short(p)) ? FS.free(m, s.path, short(p), true) : short(p);
      const to = s.path + '\\' + name; if (runOk('Copy-Item ' + q(p) + ' ' + q(to) + ' -Recurse', 'Paste (copy)')) pairs.push([p, to]); else break;
    }
  }
  if (pairs.length) { push({ t: c.mode === 'cut' ? 'move' : 'copy', pairs }); s.sel = pairs.map(x => x[1]); }
  if (c.mode === 'cut') s.clip = null;
  h.redraw();
}
function restoreSel(ids) { const s = st(); const items = ids.map(id => ({ id })); const ok = restoreIds(ids); if (ok.length) push({ t: 'restore', items, paths: ok }); s.sel = []; h.redraw(); }
function purgeSel(ids) { const x = X(), m = cur(); ids.forEach(id => FS.purge(x.env, m, id)); log('Recycle Bin › Delete: ' + ids.length + ' item(s) permanently deleted'); const s = st(); s.sel = []; s.confirm = null; h.redraw(); }
function emptyBin() { const x = X(), m = cur(); const r = FS.empty(x.env, m); log('Empty Recycle Bin (' + r.n + ' item(s))'); const s = st(); s.sel = []; s.confirm = null; h.redraw(); }
function go(p) {
  const s = st(); s.sel = []; s.ren = null; s.menu = null; s.confirm = null;
  if (p === BIN) { s.path = BIN; return h.redraw(); }
  const m = cur(); let d = FS.norm(p) || 'C:';
  const f = FS.fileKey(m, d); if (f) { h.act('notepad ' + q(f), 'File Explorer › Open with Notepad'); return; }
  const k = FS.dirKey(m, d); if (!k) { X().toast('Windows can\'t find \'' + p + '\'. Check the spelling and try again.'); return h.redraw(); }
  s.path = k; if (k.includes('\\')) h.quiet('dir ' + q(k)); h.redraw();
}
function open(p, kind) { if (kind === 'd') return go(p); if (/\.msi$/i.test(p)) h.act('msiexec /i ' + q(p) + ' /qn', 'File Explorer'); else h.act('notepad ' + q(p), 'File Explorer › Open with Notepad'); }

/* ---------- view ---------- */
function rows() {
  const s = st(), m = cur();
  if (s.path === BIN) return (m.recycle || []).map(it => ({ key: 'bin:' + it.id, id: it.id, name: it.name, kind: it.sn.isDir ? 'd' : 'f', cols: [it.orig, it.when, it.sn.isDir ? 'File folder' : ftype(it.name), it.sn.isDir ? '' : size(it.sn.files[it.sn.root])] }));
  const l = FS.list(m, s.path) || { dirs: [], files: [] };
  return l.dirs.map(n => ({ key: s.path + '\\' + n, name: n, kind: 'd', cols: ['05/12/2026 09:41', 'File folder', ''] }))
    .concat(l.files.map(k => ({ key: k, name: short(k), kind: 'f', cols: ['05/12/2026 09:41', ftype(short(k)), size(m.files[k])] })));
}
APPS.explorer.view = () => {
  const s = st(), m = cur(); s.path = s.path || 'C:'; if (s.path !== BIN && !FS.dirKey(m, s.path)) s.path = 'C:';
  s.sel = (s.sel || []).filter(Boolean); const bin = s.path === BIN; const R = rows();
  const keys = new Set(R.map(r => r.key)); s.sel = s.sel.filter(k => keys.has(k));
  const nsel = s.sel.length, cut = s.clip && s.clip.mode === 'cut' && s.clip.on === m.name ? new Set(s.clip.paths.map(lc)) : new Set();
  const up = !bin && s.path.includes('\\') ? s.path.slice(0, s.path.lastIndexOf('\\')) : null;
  const quick = ['C:\\Users\\Public\\Documents', 'C:\\Windows\\System32\\drivers\\etc', 'C:\\KH', 'C:\\Windows\\System32\\spool\\PRINTERS'].filter(p => FS.dirKey(m, p));
  const nbin = (m.recycle || []).length, U = (s.undo || []).length, Rd = (s.redo || []).length;
  const B = (id, t, dis, title) => `<button class="wb sm" data-fx="${id}" ${dis ? 'disabled' : ''} title="${esc(title || t)}">${t}</button>`;
  const bar = bin
    ? `${B('restore', 'Restore the selected items', !nsel)}${B('restoreall', 'Restore all items', !nbin)}${B('purge', 'Delete', !nsel, 'Delete permanently')}${B('empty', 'Empty Recycle Bin', !nbin)}<span style="flex:1"></span>${B('undo', '↶ Undo', !U, 'Undo (Ctrl+Z)')}${B('redo', '↷ Redo', !Rd, 'Redo (Ctrl+Y)')}`
    : `${B('new', '＋ New folder', false, 'New folder (Ctrl+Shift+N)')}${B('cut', '✂ Cut', !nsel, 'Cut (Ctrl+X)')}${B('copy', '⧉ Copy', !nsel, 'Copy (Ctrl+C)')}${B('paste', '📋 Paste', !s.clip, 'Paste (Ctrl+V)')}${B('ren', 'Rename', nsel !== 1, 'Rename (F2)')}${B('del', '🗑 Delete', !nsel, 'Delete (Del). Shift+Del deletes permanently')}<span style="flex:1"></span>${B('undo', '↶ Undo', !U, 'Undo ' + (U ? LABEL[s.undo[U - 1].t] : '') + ' (Ctrl+Z)')}${B('redo', '↷ Redo', !Rd, 'Redo (Ctrl+Y)')}`;
  const head = bin ? ['Name', 'Original location', 'Date deleted', 'Item type', 'Size'] : ['Name', 'Date modified', 'Type', 'Size'];
  const tr = R.map(r => {
    const on = s.sel.includes(r.key), renaming = !bin && s.ren === r.key, dim = cut.has(lc(r.key));
    const name = renaming ? `<input id="feren" value="${esc(r.name)}" aria-label="New name" style="width:min(260px,100%)">` : esc(r.name);
    const openBtn = !bin && r.kind === 'f' ? ` <button class="wb sm" data-openf="${esc(r.key)}">${/\.msi$/i.test(r.name) ? 'Install' : 'Open'}</button>` : '';
    return `<tr class="sel fe-row ${on ? 'on' : ''}" data-k="${esc(r.key)}" data-kind="${r.kind}" tabindex="0" aria-selected="${on}" style="${dim ? 'opacity:.5' : ''}"><td>${r.kind === 'd' ? '📁' : '📄'} ${name}${openBtn}</td>${r.cols.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`;
  });
  const confirm = s.confirm ? `<div class="wrow" role="alertdialog" style="background:#fff4e5;border:1px solid #e0b35a;padding:8px;border-radius:6px"><span>${esc(s.confirm.text)}</span><span style="flex:1"></span><button class="wb pri" id="feyes">Yes</button><button class="wb" id="feno">No</button></div>` : '';
  const menu = s.menu ? `<div class="fe-menu" role="menu" style="position:absolute;left:${s.menu.x}px;top:${s.menu.y}px;z-index:20;background:#fff;border:1px solid #9ba7af;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.2);display:flex;flex-direction:column;min-width:190px;padding:4px">${s.menu.items.map(([id, t, k, dis]) => `<button role="menuitem" data-fx="${id}" ${dis ? 'disabled' : ''} style="display:flex;justify-content:space-between;gap:16px;background:none;border:0;text-align:left;padding:6px 10px;border-radius:4px;font-size:13px;${dis ? 'color:#9ba7af' : ''}"><span>${t}</span><span class="small">${k || ''}</span></button>`).join('')}</div>` : '';
  return `<div class="split"><nav class="wtree">Quick access<button data-go="C:" class="${s.path === 'C:' ? 'on' : ''}">This PC › Local Disk (C:)</button>${quick.map(p => `<button data-go="${esc(p)}" class="${lc(s.path) === lc(p) ? 'on' : ''}">${esc(short(p))}</button>`).join('')}<button data-go="${BIN}" class="${bin ? 'on' : ''}">🗑 Recycle Bin${nbin ? ' (' + nbin + ')' : ''}</button></nav>
    <div class="wmain fe-main" style="position:relative"><div class="wrow">${up !== null ? `<button class="wb" data-go="${esc(up)}" title="Up (Alt+Up)">↑ Up</button>` : ''}<input id="fepath" value="${esc(bin ? 'Recycle Bin' : s.path)}" aria-label="Address"><button class="wb" id="fego">Go</button></div>
    <div class="wrow" role="toolbar" aria-label="Commands">${bar}</div>${confirm}
    <div class="fe-list" tabindex="-1">${h.table(head, tr, { empty: bin ? 'The Recycle Bin is empty.' : 'This folder is empty.' })}</div>
    <p class="small" style="margin-top:6px">${R.length} item${R.length === 1 ? '' : 's'}${nsel ? ' · ' + nsel + ' selected' : ''} · Ctrl+Z undo · Del = Recycle Bin · Shift+Del = permanent · F2 rename · right-click for more</p>${menu}</div></div>`;
};

function selKeys() { return (st().sel || []).slice(); }
function binIds() { return selKeys().map(k => +k.slice(4)); }
function fx(id) {
  const s = st(), m = cur(); s.menu = null;
  const sel = selKeys();
  const map = {
    new: newFolder, cut: () => clip('cut'), copy: () => clip('copy'), paste, undo, redo,
    ren: () => { if (sel.length === 1) { s.ren = sel[0]; h.redraw(); } },
    del: () => del(sel), delp: () => { if (sel.length) { s.confirm = { text: 'Are you sure you want to permanently delete ' + (sel.length === 1 ? '"' + short(sel[0]) + '"' : 'these ' + sel.length + ' items') + '? This can\'t be undone.', yes: () => delForever(sel) }; h.redraw(); } },
    open: () => { if (sel.length === 1) { const r = rows().find(x => x.key === sel[0]); if (r) open(r.key, r.kind); } },
    restore: () => restoreSel(binIds()), restoreall: () => restoreSel((m.recycle || []).map(i => i.id)),
    purge: () => { const ids = binIds(); if (ids.length) { s.confirm = { text: 'Are you sure you want to permanently delete ' + (ids.length === 1 ? 'this item' : 'these ' + ids.length + ' items') + '?', yes: () => purgeSel(ids) }; h.redraw(); } },
    empty: () => { const n = (m.recycle || []).length; if (n) { s.confirm = { text: 'Are you sure you want to permanently delete ' + (n === 1 ? 'this item' : 'these ' + n + ' items') + '?', yes: emptyBin }; h.redraw(); } },
    selall: () => { s.sel = rows().map(r => r.key); h.redraw(); }, refresh: () => h.redraw(), close: () => h.redraw()
  };
  (map[id] || (() => {}))();
}
APPS.explorer.bind = root => {
  const s = st();
  h.on(root, '[data-go]', 'onclick', b => go(b.dataset.go));
  root.querySelector('#fego').onclick = () => { const v = h.val(root, '#fepath'); go(/^recycle bin$/i.test(v) ? BIN : v); };
  root.querySelector('#fepath').onkeydown = e => { if (e.key === 'Enter') root.querySelector('#fego').click(); };
  h.on(root, '[data-fx]', 'onclick', b => fx(b.dataset.fx));
  h.on(root, '[data-openf]', 'onclick', (b, e) => { e.stopPropagation(); open(b.dataset.openf, 'f'); });
  h.on(root, '.fe-row', 'onclick', (r, e) => {
    if (e.target.closest('input,button')) return; const k = r.dataset.k; s.menu = null;
    if (e.ctrlKey || e.metaKey) s.sel = s.sel.includes(k) ? s.sel.filter(x => x !== k) : s.sel.concat([k]);
    else if (e.shiftKey && s.sel.length) { const all = rows().map(x => x.key); const a = all.indexOf(s.sel[s.sel.length - 1]), b = all.indexOf(k); s.sel = all.slice(Math.min(a, b), Math.max(a, b) + 1); }
    else s.sel = [k];
    h.redraw();
  });
  h.on(root, '.fe-row', 'ondblclick', (r, e) => { if (e.target.closest('input,button')) return; if (s.path === BIN) return; open(r.dataset.k, r.dataset.kind); });
  const main = root.querySelector('.fe-main');
  main.oncontextmenu = e => {
    e.preventDefault(); const r = e.target.closest('.fe-row'); const box = main.getBoundingClientRect();
    if (r && !s.sel.includes(r.dataset.k)) s.sel = [r.dataset.k];
    if (!r) s.sel = [];
    const n = s.sel.length, U = (s.undo || []).length;
    const items = s.path === BIN
      ? (n ? [['restore', 'Restore'], ['purge', 'Delete', 'Del']] : [['empty', 'Empty Recycle Bin', '', !(cur().recycle || []).length], ['undo', 'Undo ' + (U ? LABEL[s.undo[U - 1].t] : ''), 'Ctrl+Z', !U]])
      : n ? [['open', 'Open', 'Enter', n !== 1], ['cut', 'Cut', 'Ctrl+X'], ['copy', 'Copy', 'Ctrl+C'], ['ren', 'Rename', 'F2', n !== 1], ['del', 'Delete', 'Del'], ['delp', 'Delete permanently', 'Shift+Del']]
        : [['paste', 'Paste', 'Ctrl+V', !s.clip], ['undo', 'Undo ' + (U ? LABEL[s.undo[U - 1].t] : ''), 'Ctrl+Z', !U], ['redo', 'Redo', 'Ctrl+Y', !(s.redo || []).length], ['new', 'New › Folder', 'Ctrl+Shift+N'], ['selall', 'Select all', 'Ctrl+A'], ['refresh', 'Refresh', 'F5']];
    s.menu = { x: Math.max(0, Math.min(e.clientX - box.left, box.width - 200)), y: e.clientY - box.top, items }; h.redraw();
  };
  main.addEventListener('click', e => { if (s.menu && !e.target.closest('.fe-menu')) { s.menu = null; h.redraw(); } });
  const y = root.querySelector('#feyes'); if (y) { y.onclick = () => { const c = s.confirm; s.confirm = null; c.yes(); }; root.querySelector('#feno').onclick = () => { s.confirm = null; h.redraw(); }; y.focus(); }
  const ri = root.querySelector('#feren');
  if (ri) {
    ri.focus(); const v = ri.value, dot = v.lastIndexOf('.'); ri.setSelectionRange(0, dot > 0 && !FS.dirKey(cur(), s.ren) ? dot : v.length);
    let done = false; const commit = () => { if (done) return; done = true; rename(s.ren, ri.value); };
    ri.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') { done = true; s.ren = null; h.redraw(); } };
    ri.onblur = () => setTimeout(commit, 0);
  }
};

/* ---------- keyboard shortcuts (only while File Explorer is the window in front) ---------- */
function explorerActive() {
  const x = X(); if (!x || !x.el || !x.el.isConnected) return false;
  if (h.G().app !== 'explorer' || !x.el.querySelector('.fe-main')) return false;
  if (document.querySelector('.modal:not([hidden])')) return false;
  const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
  if (a && a !== document.body && !x.el.contains(a)) return false;
  return true;
}
document.addEventListener('keydown', e => {
  if (!explorerActive()) return;
  const s = st(), k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, bin = s.path === BIN;
  let hit = true;
  if (ctrl && k === 'z' && !e.shiftKey) undo();
  else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) redo();
  else if (s.confirm && e.key === 'Escape') { s.confirm = null; h.redraw(); }
  else if (s.menu && e.key === 'Escape') { s.menu = null; h.redraw(); }
  else if (e.key === 'Delete') fx(bin ? 'purge' : e.shiftKey ? 'delp' : 'del');
  else if (e.key === 'F2' && !bin) fx('ren');
  else if (e.key === 'F5') fx('refresh');
  else if (ctrl && k === 'a') fx('selall');
  else if (ctrl && e.shiftKey && k === 'n' && !bin) fx('new');
  else if (ctrl && k === 'x' && !bin) fx('cut');
  else if (ctrl && k === 'c' && !bin) fx('copy');
  else if (ctrl && k === 'v' && !bin) fx('paste');
  else if (e.key === 'Enter' && !bin && s.sel && s.sel.length === 1) fx('open');
  else if ((e.key === 'Backspace' || (e.altKey && e.key === 'ArrowUp')) && !bin && s.path.includes('\\')) go(s.path.slice(0, s.path.lastIndexOf('\\')));
  else hit = false;
  if (hit) e.preventDefault();
});

/* ---------- Recycle Bin on the desktop ---------- */
APPS.recycle = { n: 'Recycle Bin', t: '🗑', c: '#5b6b78', when: () => true, view: () => '', onopen: () => { const g = h.G(); g.open = g.open.filter(a => a !== 'recycle'); if (!g.open.includes('explorer')) g.open.push('explorer'); g.app = 'explorer'; const s = st(); s.path = BIN; s.sel = []; } };

/* ---------- Explain entries ---------- */
const EXD = window.EXPLAIN && window.EXPLAIN.D;
if (EXD) {
  const K = (names, o) => names.split('|').forEach(n => { EXD[n.toLowerCase()] = o; });
  K('rename-item|ren', { w: 'Renames a file or folder (the path stays in the same folder).', a: ['the file or folder to rename', 'the new name only, not a path'], p: { '-NewName': 'the new name' }, y: 'Give an item the name a program or a standard expects.', s: 'No output. Check with dir.' });
  K('move-item|move|mv', { w: 'Moves a file or folder to another folder (or to a new full path, which also renames it).', a: ['what to move', 'the destination folder, or the new full path'], p: { '-Destination': 'where it goes' }, y: 'Put a file where it belongs, or move it out of the way without deleting it.', s: 'No output. The item is gone from the old folder and shows in the new one.' });
  K('copy-item|copy|cp', { w: 'Copies a file or folder.', a: ['what to copy', 'the destination folder, or the new full path'], p: { '-Recurse': 'copy a folder with everything in it (without it only the empty folder is copied)', '-Destination': 'where the copy goes' }, y: 'Keep a backup before you change a file, or copy a file to where it is needed.', s: 'No output. The copy shows in the destination.' });
  K('new-item|ni|md', { w: 'Creates a new file or folder.', a: ['the full path of the new item'], p: { '-ItemType': 'Directory for a folder, File for a file', '-Value': 'text to put in a new file' }, y: 'Create a folder or file that a program expects to exist.', s: 'A line with Mode d----- (folder) or -a---- (file) and its name.' });
  K('clear-recyclebin', { w: 'Empties the Recycle Bin (items deleted from File Explorer).', y: 'Free space; after this, deleted items cannot be restored.', s: 'No output.' });
}
})();
