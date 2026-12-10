/* Branchline Help Desk: Windows file system operations like the real thing.
   Folders (including empty ones), Remove-Item on folders (-Recurse), Rename-Item, Move-Item, Copy-Item, New-Item / mkdir,
   and the Recycle Bin (File Explorer deletes go there and can be restored; PowerShell Remove-Item deletes permanently, as in Windows).
   The machine keeps files as a flat map m.files[path] = text; empty folders live in m.dirs; the Recycle Bin is m.recycle. */
(function () {
'use strict';
const S = window.SIM, reg = S.reg, C = S.C, E = S.E, lc = S.lc, tbl = S.tbl, act = S.act;
const norm = p => S.normPath(String(p || '').replace(/^["']|["']$/g, '')).replace(/^c:(?=\\|$)/i, 'C:');
const parentOf = p => p.includes('\\') ? p.slice(0, p.lastIndexOf('\\')) : null;
const base = p => p.split('\\').pop();
const isRoot = p => /^[a-z]:$/i.test(p);
const dirsOf = m => m.dirs || (m.dirs = []);
const binOf = m => m.recycle || (m.recycle = []);
const under = (k, p) => lc(k).startsWith(lc(p) + '\\');
const now = () => '05/12/2026 10:' + String(31 + Math.floor(Math.random() * 20)).padStart(2, '0');

/* ---------- lookups ---------- */
function fileKey(m, p) { return S.findFile(m, p); }
function dirKey(m, p) {
  p = norm(p); if (!p) return null; if (isRoot(p)) return p.toUpperCase();
  const k = Object.keys(m.files).find(x => under(x, p)); if (k) return k.slice(0, p.length);
  const d = dirsOf(m).find(x => lc(x) === lc(p) || under(x, p)); if (d) return d.slice(0, p.length);
  return null;
}
function exists(m, p) { return fileKey(m, p) || dirKey(m, p); }
function list(m, dir) {
  const d = dirKey(m, dir); if (!d) return null;
  const dirs = new Map(), files = [];
  const add = k => { const rest = k.slice(d.length + 1); const i = rest.indexOf('\\'); if (i >= 0) dirs.set(lc(rest.slice(0, i)), rest.slice(0, i)); else if (rest) return true; return false; };
  Object.keys(m.files).forEach(k => { if (under(k, d) && add(k)) files.push(k); });
  dirsOf(m).forEach(x => { if (!under(x, d)) return; const rest = x.slice(d.length + 1); const n = rest.split('\\')[0]; if (n) dirs.set(lc(n), n); });
  return { path: d, dirs: [...dirs.values()].sort((a, b) => a.localeCompare(b)), files: files.sort((a, b) => a.localeCompare(b)) };
}
/* everything at or under path p, as a snapshot that can be put back */
function snap(m, p) {
  const f = fileKey(m, p);
  if (f) return { root: f, isDir: false, files: { [f]: m.files[f] }, dirs: [] };
  const d = dirKey(m, p); if (!d) return null;
  const files = {}; Object.keys(m.files).forEach(k => { if (under(k, d)) files[k] = m.files[k]; });
  const dirs = dirsOf(m).filter(x => lc(x) === lc(d) || under(x, d));
  if (!Object.keys(files).length && !dirs.some(x => lc(x) === lc(d))) dirs.push(d);
  return { root: d, isDir: true, files, dirs };
}
function keepParent(m, p) { const par = parentOf(p); if (par && !isRoot(par) && !dirKey(m, par)) dirsOf(m).push(par); }
function drop(m, sn) {
  Object.keys(sn.files).forEach(k => delete m.files[k]);
  m.dirs = dirsOf(m).filter(x => !(lc(x) === lc(sn.root) || under(x, sn.root)));
  keepParent(m, sn.root);
}
function put(m, sn, to) {
  to = to || sn.root; const re = k => to + k.slice(sn.root.length);
  Object.keys(sn.files).forEach(k => { const old = fileKey(m, re(k)); if (old && old !== re(k)) delete m.files[old]; m.files[re(k)] = sn.files[k]; });
  sn.dirs.forEach(x => { const n = re(x); if (!dirsOf(m).some(y => lc(y) === lc(n))) m.dirs.push(n); });
  // a parent that was only kept alive as an empty folder no longer needs the marker
  m.dirs = m.dirs.filter(x => !Object.keys(m.files).some(k => under(k, x)) || false);
  m.dirs = m.dirs.filter(x => !m.dirs.some(y => under(y, x)));
}
/* what Windows would refuse to delete or move */
function guard(m, sn, verb) {
  const keys = Object.keys(sn.files);
  if (/^C:(\\Windows(\\System32)?)?$/i.test(sn.root) || /^C:\\Windows\\System32\\(drivers|drivers\\etc|spool|spool\\PRINTERS)$/i.test(sn.root)) return 'Access to the path \'' + sn.root + '\' is denied.';
  if (keys.some(k => /system32\\drivers\\etc\\hosts$/i.test(k))) return 'Access to the path is denied. (Edit the hosts file with notepad instead of ' + verb + ' it.)';
  if (keys.some(k => under(k, S.SPOOL)) && S.spoolerOk(m)) return 'The process cannot access the file because it is being used by another process. (Stop the Spooler service first.)';
  return null;
}
function spoolSide(m, sn) { if (Object.keys(sn.files).some(k => under(k, S.SPOOL))) (m.printers || []).forEach(pr => { pr.jobs = []; }); }

/* ---------- operations (shared by PowerShell and File Explorer) ---------- */
const FS = S.fs = {
  norm, parentOf, base, list, exists, fileKey, dirKey, snap,
  remove(env, m, p) { const sn = snap(m, p); if (!sn) return { e: "Cannot find path '" + p + "' because it does not exist." }; const g = guard(m, sn, 'deleting'); if (g) return { e: g }; spoolSide(m, sn); drop(m, sn); act(env, 'delete', sn.root, { on: m.name, n: Object.keys(sn.files).length }); return { path: sn.root }; },
  recycle(env, m, p) {
    const sn = snap(m, p); if (!sn) return { e: "Cannot find path '" + p + "' because it does not exist." }; const g = guard(m, sn, 'deleting'); if (g) return { e: g };
    spoolSide(m, sn); drop(m, sn); m.recycleSeq = (m.recycleSeq || 0) + 1;
    const it = { id: m.recycleSeq, name: base(sn.root), orig: parentOf(sn.root), when: now(), sn }; binOf(m).unshift(it);
    act(env, 'delete', sn.root, { on: m.name, n: Object.keys(sn.files).length, recycled: true }); return { id: it.id, path: sn.root };
  },
  restore(env, m, id) {
    const i = binOf(m).findIndex(x => x.id === id); if (i < 0) return { e: 'That item is no longer in the Recycle Bin.' };
    const it = m.recycle.splice(i, 1)[0]; const clash = exists(m, it.sn.root);
    put(m, it.sn); act(env, 'restore', it.sn.root, { on: m.name, n: Object.keys(it.sn.files).length }); return { path: it.sn.root, replaced: !!clash };
  },
  purge(env, m, id) { const i = binOf(m).findIndex(x => x.id === id); if (i < 0) return { e: 'That item is no longer in the Recycle Bin.' }; const it = m.recycle.splice(i, 1)[0]; act(env, 'purge', it.sn.root, { on: m.name }); return { path: it.sn.root }; },
  empty(env, m) { const n = binOf(m).length; m.recycle = []; act(env, 'emptybin', m.name, { n }); return { n }; },
  rename(env, m, p, nn) {
    nn = String(nn || '').replace(/^["']|["']$/g, '').trim(); if (!nn || /[\\/:*?"<>|]/.test(nn)) return { e: 'A file name can\'t contain any of the following characters: \\ / : * ? " < > |' };
    const sn = snap(m, p); if (!sn) return { e: "Cannot rename because item at '" + p + "' does not exist." };
    const to = (parentOf(sn.root) || '') + '\\' + nn; if (lc(to) !== lc(sn.root) && exists(m, to)) return { e: 'Cannot create a file when that file already exists.' };
    const g = guard(m, sn, 'renaming'); if (g) return { e: g };
    drop(m, sn); put(m, sn, to); act(env, 'rename', sn.root, { on: m.name, to }); return { from: sn.root, path: to };
  },
  /* Move-Item / Copy-Item semantics: an existing folder as destination means "into it", otherwise dest is the new full path */
  target(m, src, dest) { const d = dirKey(m, dest); return d ? d + '\\' + base(src) : norm(dest); },
  move(env, m, p, dest) {
    const sn = snap(m, p); if (!sn) return { e: "Cannot find path '" + p + "' because it does not exist." };
    const to = FS.target(m, sn.root, dest); if (lc(to) === lc(sn.root)) return { path: to, same: true };
    if (lc(to).startsWith(lc(sn.root) + '\\')) return { e: 'The destination folder is a subfolder of the source folder.' };
    if (!parentOf(to)) return { e: "Cannot find path '" + dest + "' because it does not exist." };
    if (exists(m, to)) return { e: 'Cannot create a file when that file already exists.' };
    const g = guard(m, sn, 'moving'); if (g) return { e: g };
    drop(m, sn); put(m, sn, to); act(env, 'move', sn.root, { on: m.name, to }); return { from: sn.root, path: to };
  },
  copy(env, m, p, dest, recurse) {
    const sn = snap(m, p); if (!sn) return { e: "Cannot find path '" + p + "' because it does not exist." };
    const to = FS.target(m, sn.root, dest); if (lc(to) === lc(sn.root)) return { e: "Cannot overwrite the item " + sn.root + " with itself." };
    if (lc(to).startsWith(lc(sn.root) + '\\')) return { e: 'The destination folder is a subfolder of the source folder.' };
    const cp = recurse || !sn.isDir ? sn : { root: sn.root, isDir: true, files: {}, dirs: [sn.root] };
    put(m, { root: cp.root, isDir: cp.isDir, files: Object.assign({}, cp.files), dirs: cp.dirs.slice() }, to); act(env, 'copy', sn.root, { on: m.name, to }); return { path: to };
  },
  mkdir(env, m, p) {
    p = norm(p); if (!p || isRoot(p)) return { e: 'Usage: New-Item <path> -ItemType Directory' };
    if (fileKey(m, p) || dirKey(m, p)) return { e: "An item with the specified name " + p + " already exists." };
    dirsOf(m).push(p); m.dirs = m.dirs.filter(x => !under(p, x)); act(env, 'mkdir', p, { on: m.name }); return { path: p };
  },
  touch(env, m, p, text) { p = norm(p); if (fileKey(m, p)) return { e: "The file '" + p + "' already exists." }; if (dirKey(m, p)) return { e: "An item with the specified name " + p + " already exists." }; m.files[p] = text || ''; m.dirs = dirsOf(m).filter(x => !under(p, x)); act(env, 'newfile', p, { on: m.name }); return { path: p }; },
  /* a free name like Windows does: "New folder (2)", "pos - Copy.ini" */
  free(m, dir, name, copy) {
    const dot = !copy || name.lastIndexOf('.') <= 0 ? -1 : name.lastIndexOf('.'); const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    const mk = i => copy ? stem + ' - Copy' + (i > 1 ? ' (' + i + ')' : '') + ext : (i > 1 ? name + ' (' + i + ')' : name);
    for (let i = 1; ; i++) { if (!exists(m, dir + '\\' + mk(i))) return mk(i); }
  }
};

/* ---------- PowerShell commands ---------- */
const SW = ['recurse', 'force', 'confirm', 'whatif', 'passthru'];
function args(c) { const pos = c.a.pos.filter(x => !/^\/[a-z]$/i.test(x)); SW.forEach(k => { if (typeof c.a.named[k] === 'string') pos.push(c.a.named[k]); }); return pos; }
const sw = (c, k) => c.a.named[k] !== undefined;
const fail = (cmd, msg) => E(cmd + ' : ' + msg);

const origRemove = C['remove-item'];
reg('Remove-Item del rm erase rd rmdir ri', c => {
  const pos = args(c); const p = norm(pos[0] || c.a.named.path || c.a.named.literalpath); if (!p) return E('Usage: Remove-Item <path> [-Recurse] [-Force]');
  const m = c.m;
  if (p.endsWith('*')) { // wildcard: original behaviour, but the folder itself stays (as in Windows)
    const dir = dirKey(m, p.replace(/\\?\*$/, '')); const r = origRemove(Object.assign({}, c, { a: { pos: [p], named: {} } }));
    if (dir && !(r && r.e) && !dirKey(m, dir) && !isRoot(dir)) dirsOf(m).push(dir); return r;
  }
  if (fileKey(m, p)) { const sn = snap(m, p); const r = origRemove(Object.assign({}, c, { a: { pos: [sn.root], named: {} } })); if (!(r && r.e)) keepParent(m, sn.root); return r; }
  const d = dirKey(m, p); if (!d) return fail('Remove-Item', "Cannot find path '" + p + "' because it does not exist.");
  const l = list(m, d); const recurse = sw(c, 'recurse') || c.a.pos.some(x => /^\/s$/i.test(x));
  if ((l.dirs.length || l.files.length) && !recurse) return E('Confirm\nThe item at ' + d + ' has children and the Recurse parameter was not specified. If you continue, all children will be removed with the item.\n(This simulator cannot answer prompts: run it again with -Recurse to delete the folder and everything in it.)');
  const r = FS.remove(c.env, m, d); return r.e ? fail('Remove-Item', 'Cannot remove item ' + d + ': ' + r.e) : '';
});
reg('Rename-Item ren rni', c => {
  const pos = args(c); const p = pos[0] || c.a.named.path, nn = c.a.named.newname || pos[1]; if (!p || !nn) return E('Usage: Rename-Item <path> <new name>');
  if (/\\/.test(String(nn).replace(/^["']|["']$/g, ''))) return fail('Rename-Item', 'Cannot rename the specified target, because it represents a path or device name. (Give only the new name; use Move-Item to move it.)');
  const r = FS.rename(c.env, c.m, norm(p), nn); return r.e ? fail('Rename-Item', r.e) : '';
});
reg('Move-Item move mv mi', c => {
  const pos = args(c); const p = pos[0] || c.a.named.path, d = c.a.named.destination || pos[1]; if (!p || !d) return E('Usage: Move-Item <path> <destination folder or new path>');
  const r = FS.move(c.env, c.m, norm(p), norm(d)); return r.e ? fail('Move-Item', r.e) : '';
});
reg('Copy-Item copy cp cpi', c => {
  const pos = args(c); const p = pos[0] || c.a.named.path, d = c.a.named.destination || pos[1]; if (!p || !d) return E('Usage: Copy-Item <path> <destination> [-Recurse]');
  const r = FS.copy(c.env, c.m, norm(p), norm(d), sw(c, 'recurse') || lc(c.t[0]) === 'copy'); return r.e ? fail('Copy-Item', r.e) : '';
});
reg('New-Item ni', c => {
  const pos = args(c); const p = norm(pos[0] || c.a.named.path || (c.a.named.name ? '' : '')); const name = c.a.named.name;
  const full = name ? norm((p || 'C:') + '\\' + name) : p; if (!full) return E('Usage: New-Item <path> -ItemType Directory|File [-Value <text>]');
  const kind = lc(c.a.named.itemtype || c.a.named.type || 'file');
  const r = /^d/.test(kind) ? FS.mkdir(c.env, c.m, full) : FS.touch(c.env, c.m, full, c.a.named.value);
  if (r.e) return fail('New-Item', r.e);
  return '\n    Directory: ' + parentOf(r.path) + '\n\n' + tbl(['Mode', 'LastWriteTime', 'Length', 'Name'], [[/^d/.test(kind) ? 'd-----' : '-a----', '05/12/2026 10:31', /^d/.test(kind) ? '' : String((c.a.named.value || '').length), base(r.path)]]);
});
reg('mkdir md', c => { const p = args(c)[0]; if (!p) return E('Usage: mkdir <folder>'); return C['new-item'](Object.assign({}, c, { a: { pos: [p], named: { itemtype: 'Directory' } } })); });
reg('Clear-RecycleBin', c => { const r = FS.empty(c.env, c.m); return r.n ? '' : ''; });
reg('dir ls Get-ChildItem gci', c => {
  const raw = c.a.pos[0] || c.a.named.path || 'C:'; const p = norm(raw); const m = c.m;
  const f = fileKey(m, p);
  if (f) { return '\n    Directory: ' + parentOf(f) + '\n\n' + tbl(['Mode', 'LastWriteTime', 'Length', 'Name'], [['-a----', '05/12/2026 09:41', String(m.files[f].length), base(f)]]); }
  const l = list(m, p); if (!l) return E("Get-ChildItem : Cannot find path '" + raw + "' because it does not exist.");
  const rows = l.dirs.map(n => ['d-----', '05/12/2026 09:41', '', n]).concat(l.files.map(k => ['-a----', '05/12/2026 09:41', String(m.files[k].length), base(k)]));
  if (!rows.length) return '';
  return '\n    Directory: ' + (isRoot(l.path) ? l.path + '\\' : l.path) + '\n\n' + tbl(['Mode', 'LastWriteTime', 'Length', 'Name'], rows);
});

/* help text: add the new file commands */
const origHelp = C.help;
if (origHelp) reg('help', c => { const r = origHelp(c); const add = '\nFILE OPS      mkdir <folder>   New-Item <path> -ItemType Directory|File   Rename-Item <path> <name>\n              Move-Item <path> <dest>   Copy-Item <path> <dest> -Recurse   Remove-Item <folder> -Recurse   Clear-RecycleBin'; if (typeof r === 'string') return r + add; if (r && r.out) return Object.assign({}, r, { out: r.out + add }); return r; });
})();
