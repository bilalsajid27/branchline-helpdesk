/* Branchline Help Desk: Ubuntu servers. ssh into one from PowerShell and you get a bash shell with a real-looking
   file system, users and groups, sudo, systemd services, journald, cron, logrotate, apt, ufw, disk usage and scripts.
   Bash scripts really run (line by line through the same shell), so a cleanup script you write has a real effect. */
(function () {
'use strict';
const S = window.SIM, lc = S.lc, E = S.E;
const K = 1024, M = K * K, G = M * K;
const human = b => b >= G ? (b / G).toFixed(1) + 'G' : b >= M ? Math.round(b / M) + 'M' : b >= K ? Math.round(b / K) + 'K' : String(b);
const norm = p => { const out = []; p.split('/').forEach(x => { if (!x || x === '.') return; if (x === '..') out.pop(); else out.push(x); }); return '/' + out.join('/'); };
const parent = p => p === '/' ? '/' : norm(p + '/..');
const base = p => p.split('/').pop();
const glob = pat => new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');

/* ---------- building a server ---------- */
S.linuxHost = function (env, o) {
  const L = Object.assign({ name: o.name, ip: o.ip, os: 'Ubuntu 22.04.4 LTS', kernel: '5.15.0-91-generic', fs: {}, users: {}, groups: {}, cron: {}, services: {}, journal: {}, disks: [{ dev: '/dev/sda1', mount: '/', size: 40 * G, base: 9.6 * G }], pkgs: { upgradable: 0 }, ufw: { on: false, rules: [] }, uptime: '23 days', load: '0.12, 0.09, 0.05', mem: { total: 4 * G, used: 1.3 * G }, cpu: 3, procs: [], history: [], rebootNeeded: false, cloud: !!o.cloud }, o);
  const d = p => { L.fs[p] = { t: 'd', mode: '755', owner: 'root' }; };
  ['/', '/bin', '/boot', '/etc', '/etc/cron.d', '/etc/logrotate.d', '/etc/ssh', '/etc/systemd', '/etc/systemd/system', '/home', '/opt', '/root', '/srv', '/tmp', '/usr', '/usr/local', '/usr/local/bin', '/var', '/var/backups', '/var/lib', '/var/log', '/var/tmp', '/var/www'].forEach(d);
  L.fs['/tmp'].mode = '1777';
  const f = (p, c, extra) => { let q = parent(p); const chain = []; while (!L.fs[q]) { chain.push(q); q = parent(q); } chain.reverse().forEach(d); L.fs[p] = Object.assign({ t: 'f', c: c || '', size: (c || '').length, mode: '644', owner: 'root', age: 0 }, extra || {}); };
  f('/etc/os-release', 'PRETTY_NAME="Ubuntu 22.04.4 LTS"\nNAME="Ubuntu"\nVERSION_ID="22.04"\nVERSION="22.04.4 LTS (Jammy Jellyfish)"\nID=ubuntu\n');
  f('/etc/hostname', o.name.toLowerCase() + '\n');
  f('/etc/hosts', '127.0.0.1 localhost\n127.0.1.1 ' + o.name.toLowerCase() + '\n10.0.0.10 hq-dc01.karakhouse.local hq-dc01\n');
  f('/etc/ssh/sshd_config', 'Port 22\nPermitRootLogin no\nPasswordAuthentication no\nPubkeyAuthentication yes\nAllowGroups ssh-users sudo\n');
  f('/etc/logrotate.conf', 'weekly\nsu root adm\nrotate 4\ncreate\ninclude /etc/logrotate.d\n');
  f('/etc/logrotate.d/rsyslog', '/var/log/syslog\n{\n\trotate 7\n\tdaily\n\tmissingok\n\tnotifempty\n\tdelaycompress\n\tcompress\n\tpostrotate\n\t\t/usr/lib/rsyslog/rsyslog-rotate\n\tendscript\n}\n');
  f('/etc/logrotate.d/apt', '/var/log/apt/term.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n');
  f('/etc/crontab', '# /etc/crontab: system-wide crontab\nSHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n\n# m h dom mon dow user  command\n17 *    * * *   root    cd / && run-parts --report /etc/cron.hourly\n25 6    * * *   root    test -x /usr/sbin/anacron || ( cd / && run-parts --report /etc/cron.daily )\n');
  f('/var/log/syslog', 'Dec  5 10:20:01 ' + o.name.toLowerCase() + ' CRON[2211]: (root) CMD (cd / && run-parts --report /etc/cron.hourly)\nDec  5 10:24:17 ' + o.name.toLowerCase() + ' systemd[1]: Started Daily apt download activities.\n', { size: 2.1 * M });
  f('/var/log/auth.log', 'Dec  5 09:58:12 ' + o.name.toLowerCase() + ' sshd[1820]: Accepted publickey for it.tech from 10.0.0.101 port 51522 ssh2\n', { size: 340 * K });
  f('/var/log/kern.log', '', { size: 120 * K }); f('/var/log/dpkg.log', '', { size: 610 * K });
  const grp = (n, gid, members) => { L.groups[n] = { gid, members: members || [] }; };
  grp('root', 0); grp('adm', 4, ['syslog', 'it.tech']); grp('sudo', 27, ['it.tech']); grp('www-data', 33); grp('users', 100); grp('ssh-users', 1500, ['it.tech']);
  const usr = (n, uid, extra) => { L.users[n] = Object.assign({ uid, gid: uid, shell: '/bin/bash', home: '/home/' + n, locked: false, expires: '', pwSet: true, gecos: '' }, extra || {}); if (!L.groups[n]) grp(n, uid); if (L.users[n].home.startsWith('/home/')) d(L.users[n].home); };
  usr('root', 0, { home: '/root' }); usr('syslog', 104, { shell: '/usr/sbin/nologin', home: '/home/syslog' }); usr('it.tech', 1000, { gecos: 'IT Tech' });
  f('/home/it.tech/.bashrc', '# ~/.bashrc\nalias ll="ls -la"\n'); L.fs['/home/it.tech'].owner = 'it.tech';
  const svc = (n, desc, extra) => { L.services[n] = Object.assign({ desc, active: true, enabled: true, port: 0 }, extra || {}); };
  svc('ssh', 'OpenBSD Secure Shell server', { port: 22 }); svc('cron', 'Regular background program processing daemon'); svc('rsyslog', 'System Logging Service'); svc('systemd-timesyncd', 'Network Time Synchronization'); svc('ufw', 'Uncomplicated firewall');
  L.procs = [['root', 1, '/sbin/init'], ['root', 612, '/usr/sbin/cron -f'], ['syslog', 640, '/usr/sbin/rsyslogd -n'], ['root', 702, 'sshd: /usr/sbin/sshd -D']];
  env.linux = env.linux || {}; env.linux[o.name] = L;
  if (!env.hosts[o.ip]) S.addHost(env, { ip: o.ip, name: o.name, ports: [22].concat(o.ports || []), linux: o.name, pub: !!o.pub });
  else { env.hosts[o.ip].linux = o.name; if (!env.hosts[o.ip].ports.includes(22)) env.hosts[o.ip].ports.push(22); }
  if (!o.cloud) { env.dns[lc(o.name) + '.' + S.DOMAIN] = o.ip; env.dns[lc(o.name)] = o.ip; }
  return L;
};
const used = (L, mount) => { const ms = L.disks.map(x => x.mount).sort((a, b) => b.length - a.length); let sum = 0; for (const p in L.fs) { const x = L.fs[p]; if (x.t !== 'f') continue; const mp = ms.find(m => p === m || p.startsWith(m === '/' ? '/' : m + '/')); if (mp === mount) sum += x.size || 0; } return sum; };
S.lxFile = (L, p, c, extra) => { let q = parent(p); const chain = []; while (!L.fs[q]) { chain.push(q); q = parent(q); } chain.reverse().forEach(x => { L.fs[x] = { t: 'd', mode: '755', owner: 'root' }; }); L.fs[p] = Object.assign({ t: 'f', c: c || '', size: (c || '').length, mode: '644', owner: 'root', age: 0 }, extra || {}); return L.fs[p]; };
S.linuxDisk = (L, mount) => { const d = L.disks.find(x => x.mount === (mount || '/')); const u = d.base + used(L, d.mount); return { size: d.size, used: u, pct: Math.min(100, Math.round(u / d.size * 100)) }; };
S.linuxUsed = used;

/* ---------- shell ---------- */
const sh = {};
const reg = (names, fn) => names.split(' ').forEach(n => { sh[n] = fn; });
function abs(st, p) { if (!p) return st.cwd; if (p === '~') return st.home; if (p.startsWith('~/')) p = st.home + p.slice(1); return norm(p.startsWith('/') ? p : st.cwd + '/' + p); }
function children(L, dir) { const d = dir === '/' ? '/' : dir + '/'; return Object.keys(L.fs).filter(p => p !== dir && p.startsWith(d) && !p.slice(d.length).includes('/')).sort(); }
function canWrite(st, L, p) { if (st.root) return true; const x = L.fs[p] || L.fs[parent(p)]; if (!x) return false; if (x.owner === st.user) return true; if (p.startsWith('/tmp/') || p.startsWith(st.home + '/') || p === st.home) return true; return false; }
const deny = (cmd, p) => E(cmd + ': cannot open \'' + p + '\': Permission denied');
function expandGlob(L, st, arg) {
  if (!/[*?]/.test(arg)) return [arg];
  const a = abs(st, arg), dir = parent(a), re = glob(base(a)); const r = children(L, dir).filter(p => re.test(base(p)));
  return r.length ? r : [arg];
}
function lsLine(L, p) { const x = L.fs[p]; const mode = (x.t === 'd' ? 'd' : '-') + perm(x.mode); return mode + ' 1 ' + (x.owner || 'root').padEnd(8) + ' ' + (x.owner === 'it.tech' ? 'it.tech ' : 'root    ') + String(x.t === 'd' ? 4096 : Math.round(x.size || 0)).padStart(11) + ' Dec  ' + (5 - Math.min(4, Math.floor((x.age || 0) / 7))) + ' ' + (x.age ? '0' + (x.age % 9) + ':1' + (x.age % 6) : '10:2' + (base(p).length % 10)) + ' ' + base(p) + (x.t === 'd' ? '/' : ''); }
function perm(m) { m = String(m || '644').slice(-3); return m.split('').map(c => { const n = +c; return (n & 4 ? 'r' : '-') + (n & 2 ? 'w' : '-') + (n & 1 ? 'x' : '-'); }).join(''); }
function setMode(old, spec) {
  if (/^\d{3,4}$/.test(spec)) return spec.slice(-3);
  let n = String(old || '644').slice(-3).split('').map(Number); const m = /^([ugoa]*)([+-=])([rwx]+)$/.exec(spec); if (!m) return null;
  const who = m[1] || 'a', bits = (m[3].includes('r') ? 4 : 0) + (m[3].includes('w') ? 2 : 0) + (m[3].includes('x') ? 1 : 0);
  [['u', 0], ['g', 1], ['o', 2]].forEach(([w, i]) => { if (who.includes(w) || who.includes('a')) n[i] = m[2] === '+' ? n[i] | bits : m[2] === '-' ? n[i] & ~bits : bits; });
  return n.join('');
}
S.cronValid = line => {
  const t = String(line).trim(); if (!t || t.startsWith('#')) return null;
  if (/^@(reboot|yearly|annually|monthly|weekly|daily|midnight|hourly)\s+\S/.test(t)) return { when: t.split(/\s+/)[0], cmd: t.replace(/^@\S+\s+/, '') };
  const p = t.split(/\s+/); if (p.length < 6) return false;
  const rng = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
  for (let i = 0; i < 5; i++) { const ok = p[i].split(',').every(x => /^\*(\/\d+)?$/.test(x) || (/^\d+(-\d+)?(\/\d+)?$/.test(x) && x.split(/[-/]/).slice(0, 2).every((v, j) => j === 1 && x.includes('/') && !x.includes('-') ? true : +v >= rng[i][0] && +v <= rng[i][1]))); if (!ok) return false; }
  return { when: p.slice(0, 5).join(' '), cmd: p.slice(5).join(' ') };
};
S.cronJobs = (L, user) => (L.cron[user || 'root'] || '').split('\n').map(S.cronValid).filter(Boolean);

reg('pwd', (c) => c.st.cwd);
reg('whoami', c => c.st.root ? 'root' : c.st.user);
reg('hostname', c => lc(c.L.name));
reg('uname', c => /-a/.test(c.raw) ? 'Linux ' + lc(c.L.name) + ' ' + c.L.kernel + ' #101-Ubuntu SMP x86_64 x86_64 x86_64 GNU/Linux' : 'Linux');
reg('date', () => 'Sat Dec  5 10:31:07 PKT 2026');
reg('uptime', c => ' 10:31:07 up ' + c.L.uptime + ',  1 user,  load average: ' + c.L.load);
reg('clear', () => '');
reg('history', c => c.L.history.slice(-30).map((h, i) => String(i + 1).padStart(5) + '  ' + h).join('\n'));
S.shWords = function (s) { const out = []; let cur = '', q = null, any = false; for (const ch of s) { if (q) { if (ch === q) q = null; else cur += ch; } else if (ch === '"' || ch === "'") { q = ch; any = true; } else if (/\s/.test(ch)) { if (cur || any) out.push(cur); cur = ''; any = false; } else cur += ch; } if (cur || any) out.push(cur); return out; };
reg('echo', c => { const w = S.shWords(c.raw.replace(/^\s*echo\s*/, '')); const n = w[0] === '-n' || w[0] === '-e'; return (n ? w.slice(1) : w).join(' '); });
reg('cd', c => { const p = abs(c.st, c.args[0] || '~'); const x = c.L.fs[p]; if (!x) return E('-bash: cd: ' + (c.args[0]) + ': No such file or directory'); if (x.t !== 'd') return E('-bash: cd: ' + c.args[0] + ': Not a directory'); if (!c.st.root && /^\/root/.test(p)) return E('-bash: cd: ' + c.args[0] + ': Permission denied'); c.st.cwd = p; return ''; });
reg('ls ll', c => {
  const long = c.cmd === 'll' || c.flags.includes('l'), all = c.cmd === 'll' || c.flags.includes('a'), hum = c.flags.includes('h');
  const targets = c.args.length ? c.args.flatMap(a => expandGlob(c.L, c.st, a)) : [c.st.cwd];
  return targets.map(t => {
    const p = abs(c.st, t), x = c.L.fs[p]; if (!x) return 'ls: cannot access \'' + t + '\': No such file or directory';
    if (!c.st.root && p.startsWith('/root')) return 'ls: cannot open directory \'' + t + '\': Permission denied';
    const list = x.t === 'd' ? children(c.L, p).filter(q => all || !base(q).startsWith('.')) : [p];
    const body = long ? (x.t === 'd' ? 'total ' + Math.round(list.reduce((s, q) => s + (c.L.fs[q].size || 0), 0) / K) + '\n' : '') + list.map(q => { const l = lsLine(c.L, q); return hum ? l.replace(/ (\d+) Dec/, (_, n) => ' ' + human(+n).padStart(5) + ' Dec') : l; }).join('\n') : list.map(base).join('  ');
    return (targets.length > 1 ? t + ':\n' : '') + body;
  }).join('\n\n');
});
reg('cat less more', c => {
  if (!c.args.length) return E('cat: missing file operand');
  return c.args.flatMap(a => expandGlob(c.L, c.st, a)).map(a => { const p = abs(c.st, a), x = c.L.fs[p]; if (!x) return 'cat: ' + a + ': No such file or directory'; if (x.t === 'd') return 'cat: ' + a + ': Is a directory'; if (!c.st.root && (/^\/(root|etc\/shadow)/.test(p) || x.mode === '600' && x.owner !== c.st.user)) return 'cat: ' + a + ': Permission denied'; if (/\.gz$/.test(p)) return '(binary gzip data: use zcat)'; return x.c || (x.size > 10 * K ? '(' + human(x.size) + ' of log lines... use tail or grep)' : ''); }).join('\n');
});
reg('zcat', c => '(compressed rotated log)');
const headTail = (c, tail) => { const n = +(c.raw.match(/-n\s*(\d+)/) || c.raw.match(/-(\d+)/) || [0, 10])[1]; const a = c.args.filter(x => !/^\d+$/.test(x)); if (!a.length) return E((tail ? 'tail' : 'head') + ': missing file'); const p = abs(c.st, a[0]), x = c.L.fs[p]; if (!x) return E((tail ? 'tail' : 'head') + ': cannot open \'' + a[0] + '\' for reading: No such file or directory'); const lines = (x.c || '').split('\n').filter((l, i, arr) => !(i === arr.length - 1 && l === '')); return (tail ? lines.slice(-n) : lines.slice(0, n)).join('\n'); };
reg('head', c => headTail(c, false)); reg('tail', c => headTail(c, true));
reg('grep', c => {
  const a = c.args; if (!a.length) return E('Usage: grep [OPTION]... PATTERNS [FILE]...');
  const re = new RegExp(a[0].replace(/^["']|["']$/g, ''), c.flags.includes('i') ? 'i' : ''); const files = a.slice(1).flatMap(x => expandGlob(c.L, c.st, x));
  const list = c.flags.includes('r') ? files.flatMap(f => { const p = abs(c.st, f); return Object.keys(c.L.fs).filter(q => (q === p || q.startsWith(p + '/')) && c.L.fs[q].t === 'f'); }) : files.map(f => abs(c.st, f));
  if (c.pipe !== undefined) return c.pipe.split('\n').filter(l => re.test(l) !== c.flags.includes('v')).join('\n');
  return list.flatMap(p => { const x = c.L.fs[p]; if (!x || x.t !== 'f') return []; return (x.c || '').split('\n').filter(l => l && re.test(l) !== c.flags.includes('v')).map(l => (list.length > 1 ? p + ':' : '') + l); }).join('\n');
});
reg('wc', c => { const t = c.pipe !== undefined ? c.pipe : (c.L.fs[abs(c.st, c.args[0])] || {}).c || ''; const n = t.split('\n').filter(Boolean).length; return c.flags.includes('l') ? String(n) : n + ' ' + t.split(/\s+/).filter(Boolean).length + ' ' + t.length; });
reg('sort', c => (c.pipe || '').split('\n').sort((a, b) => c.flags.includes('h') || c.flags.includes('n') ? parseFloat(b) - parseFloat(a) : a.localeCompare(b)).join('\n'));
reg('mkdir', c => { for (const a of c.args) { const p = abs(c.st, a); if (c.L.fs[p]) { if (!c.flags.includes('p')) return E('mkdir: cannot create directory \'' + a + '\': File exists'); continue; } if (!c.L.fs[parent(p)] && !c.flags.includes('p')) return E('mkdir: cannot create directory \'' + a + '\': No such file or directory'); if (!canWrite(c.st, c.L, parent(p)) && !canWrite(c.st, c.L, p)) return E('mkdir: cannot create directory \'' + a + '\': Permission denied'); let q = p; const chain = []; while (!c.L.fs[q]) { chain.push(q); q = parent(q); } chain.reverse().forEach(x => { c.L.fs[x] = { t: 'd', mode: '755', owner: c.st.root ? 'root' : c.st.user }; }); } return ''; });
reg('touch', c => { for (const a of c.args) { const p = abs(c.st, a); if (!c.L.fs[parent(p)]) return E('touch: cannot touch \'' + a + '\': No such file or directory'); if (!canWrite(c.st, c.L, p)) return deny('touch', a); if (!c.L.fs[p]) c.L.fs[p] = { t: 'f', c: '', size: 0, mode: '644', owner: c.st.root ? 'root' : c.st.user, age: 0 }; } return ''; });
reg('rm', c => {
  const rec = c.flags.includes('r') || c.flags.includes('R'); let n = 0;
  for (const a of c.args.flatMap(x => expandGlob(c.L, c.st, x))) {
    const p = abs(c.st, a); const x = c.L.fs[p]; if (!x) { if (!c.flags.includes('f')) return E('rm: cannot remove \'' + a + '\': No such file or directory'); continue; }
    if (p === '/' || /^\/(etc|bin|usr|boot|var|home|root)$/.test(p)) return E('rm: refusing to remove \'' + a + '\' (the simulator protects system folders)');
    if (!canWrite(c.st, c.L, p)) return E('rm: cannot remove \'' + a + '\': Permission denied');
    if (x.t === 'd' && !rec) return E('rm: cannot remove \'' + a + '\': Is a directory');
    Object.keys(c.L.fs).filter(q => q === p || q.startsWith(p + '/')).forEach(q => { delete c.L.fs[q]; n++; });
  }
  S.act(c.env, 'lx-rm', c.L.name, { n }); return '';
});
reg('cp', c => { const [a, b] = c.args; if (!b) return E('cp: missing destination file operand'); const pa = abs(c.st, a), x = c.L.fs[pa]; if (!x) return E('cp: cannot stat \'' + a + '\': No such file or directory'); let pb = abs(c.st, b); if (c.L.fs[pb] && c.L.fs[pb].t === 'd') pb = pb + '/' + base(pa); if (!canWrite(c.st, c.L, pb)) return E('cp: cannot create regular file \'' + b + '\': Permission denied'); c.L.fs[pb] = Object.assign({}, x, { owner: c.st.root ? 'root' : c.st.user }); return ''; });
reg('mv', c => { const [a, b] = c.args; if (!b) return E('mv: missing destination file operand'); const pa = abs(c.st, a), x = c.L.fs[pa]; if (!x) return E('mv: cannot stat \'' + a + '\': No such file or directory'); let pb = abs(c.st, b); if (c.L.fs[pb] && c.L.fs[pb].t === 'd') pb = pb + '/' + base(pa); if (!canWrite(c.st, c.L, pa) || !canWrite(c.st, c.L, pb)) return E('mv: cannot move \'' + a + '\': Permission denied'); Object.keys(c.L.fs).filter(q => q === pa || q.startsWith(pa + '/')).forEach(q => { c.L.fs[pb + q.slice(pa.length)] = c.L.fs[q]; delete c.L.fs[q]; }); return ''; });
reg('chmod', c => { const [spec, ...files] = c.args; if (!files.length) return E('chmod: missing operand'); for (const a of files) { const p = abs(c.st, a), x = c.L.fs[p]; if (!x) return E('chmod: cannot access \'' + a + '\': No such file or directory'); if (!c.st.root && x.owner !== c.st.user) return E('chmod: changing permissions of \'' + a + '\': Operation not permitted'); const m = setMode(x.mode, spec); if (!m) return E('chmod: invalid mode: \'' + spec + '\''); x.mode = m; } S.act(c.env, 'lx-chmod', c.L.name, { spec }); return ''; });
reg('chown', c => { if (!c.st.root) return E('chown: changing ownership: Operation not permitted (use sudo)'); const [own, ...files] = c.args; if (!own || !files.length) return E('chown: missing operand'); const o = own.split(':')[0]; if (!c.L.users[o]) return E('chown: invalid user: \'' + own + '\''); for (const a of files) { const p = abs(c.st, a); const x = c.L.fs[p]; if (!x) return E('chown: cannot access \'' + a + '\': No such file or directory'); Object.keys(c.L.fs).filter(q => q === p || (/R/.test(c.flags) && q.startsWith(p + '/'))).forEach(q => { c.L.fs[q].owner = o; }); } S.act(c.env, 'lx-chown', c.L.name, { own: o, files }); return ''; });
reg('du', c => {
  const targets = c.args.length ? c.args.flatMap(a => expandGlob(c.L, c.st, a)) : ['.'];
  const sizeOf = p => Object.keys(c.L.fs).filter(q => (q === p || q.startsWith(p === '/' ? '/' : p + '/')) && c.L.fs[q].t === 'f').reduce((s, q) => s + (c.L.fs[q].size || 0), 0) + (p === '/' ? c.L.disks[0].base : 0);
  const depth = /--max-depth=1|-d\s*1/.test(c.raw);
  const fmt = b => c.flags.includes('h') ? human(b) : String(Math.round(b / K));
  return targets.flatMap(t => { const p = abs(c.st, t); if (!c.L.fs[p]) return ['du: cannot access \'' + t + '\': No such file or directory']; const rows = depth && c.L.fs[p].t === 'd' ? children(c.L, p).map(q => [sizeOf(q), q]) : []; rows.push([sizeOf(p), t === '.' ? '.' : t]); return rows.map(([b, q]) => fmt(b).padEnd(8) + q); }).join('\n');
});
reg('df', c => 'Filesystem      Size  Used Avail Use% Mounted on\ntmpfs           392M  1.1M  391M   1% /run\n' + c.L.disks.map(d => { const u = S.linuxDisk(c.L, d.mount); return (d.dev.padEnd(15) + ' ' + human(d.size).padStart(4) + ' ' + human(u.used).padStart(5) + ' ' + human(Math.max(0, d.size - u.used)).padStart(5) + ' ' + (u.pct + '%').padStart(4) + ' ' + d.mount); }).join('\n') + '\ntmpfs           2.0G     0  2.0G   0% /dev/shm');
reg('free', c => '               total        used        free      shared  buff/cache   available\nMem:           ' + human(c.L.mem.total) + '        ' + human(c.L.mem.used) + '        ' + human(c.L.mem.total - c.L.mem.used) + '        12M        610M        ' + human(c.L.mem.total - c.L.mem.used) + '\nSwap:          2.0G          0B        2.0G');
reg('ps', c => 'USER         PID %CPU %MEM COMMAND\n' + c.L.procs.map(p => p[0].padEnd(12) + String(p[1]).padStart(4) + '  ' + (p[3] || '0.0').padStart(4) + '  0.4 ' + p[2]).join('\n'));
reg('top htop', c => 'top - 10:31:07 up ' + c.L.uptime + ',  1 user,  load average: ' + c.L.load + '\nTasks: ' + (90 + c.L.procs.length) + ' total\n%Cpu(s): ' + (c.L.cpuPct || 4) + '.0 us\nMiB Mem : ' + Math.round(c.L.mem.total / M) + ' total, ' + Math.round(c.L.mem.used / M) + ' used\n\n  PID USER      %CPU COMMAND\n' + c.L.procs.slice().sort((a, b) => (+b[3] || 0) - (+a[3] || 0)).slice(0, 8).map(p => String(p[1]).padStart(5) + ' ' + p[0].padEnd(9) + ' ' + (p[3] || '0.0').padStart(5) + ' ' + p[2].split(' ')[0]).join('\n') + '\n(snapshot: top is not interactive here)');
reg('kill pkill', c => { const id = c.args.filter(x => !/^-/.test(x))[0]; const i = c.L.procs.findIndex(p => String(p[1]) === id || (c.cmd === 'pkill' && p[2].includes(id))); if (i < 0) return E((c.cmd) + ': (' + id + ') - No such process'); if (!c.st.root && c.L.procs[i][0] !== c.st.user) return E(c.cmd + ': (' + id + ') - Operation not permitted'); const p = c.L.procs.splice(i, 1)[0]; S.act(c.env, 'lx-kill', c.L.name, { proc: p[2] }); return ''; });
reg('id', c => { const u = c.args[0] || c.st.user; const x = c.L.users[u]; if (!x) return E('id: \'' + u + '\': no such user'); const gs = Object.keys(c.L.groups).filter(g => c.L.groups[g].members.includes(u) || c.L.groups[g].gid === x.gid); return 'uid=' + x.uid + '(' + u + ') gid=' + x.gid + '(' + u + ') groups=' + gs.map(g => c.L.groups[g].gid + '(' + g + ')').join(','); });
reg('groups', c => { const u = c.args[0] || c.st.user; if (!c.L.users[u]) return E('groups: \'' + u + '\': no such user'); return u + ' : ' + Object.keys(c.L.groups).filter(g => c.L.groups[g].members.includes(u) || g === u).join(' '); });
reg('getent', c => { if (c.args[0] === 'passwd') return Object.keys(c.L.users).map(u => { const x = c.L.users[u]; return u + ':x:' + x.uid + ':' + x.gid + ':' + x.gecos + ':' + x.home + ':' + x.shell; }).join('\n'); if (c.args[0] === 'group') return Object.keys(c.L.groups).map(g => g + ':x:' + c.L.groups[g].gid + ':' + c.L.groups[g].members.join(',')).join('\n'); return E('Usage: getent passwd|group'); });
reg('who w', c => 'it.tech  pts/0        2026-12-05 10:29 (10.0.0.101)');
reg('last lastlog', c => Object.keys(c.L.users).filter(u => c.L.users[u].uid >= 1000).map(u => u.padEnd(10) + ' pts/0   10.0.0.101   ' + (c.L.users[u].lastLogin || 'Fri Dec  4 17:0' + (u.length % 10) + '   still logged in')).join('\n') + '\n\nwtmp begins Sun Nov  1 00:00:01 2026');
const root = c => c.st.root ? null : E(c.cmd + ': Permission denied. Are you root? (use sudo)');
reg('useradd adduser', c => {
  const r = root(c); if (r) return r; const name = c.args.filter(x => !/^-/.test(x)).pop(); if (!name) return E('Usage: useradd [-m] [-s SHELL] [-G GROUPS] [-c COMMENT] LOGIN');
  if (c.L.users[name]) return E(c.cmd + ': user \'' + name + '\' already exists');
  const sm = /-s\s+(\S+)/.exec(c.raw), gm = /-G\s+(\S+)/.exec(c.raw), cm = /-c\s+"([^"]+)"/.exec(c.raw), em = /-e\s+(\S+)/.exec(c.raw);
  const uid = Math.max(1000, ...Object.values(c.L.users).map(u => u.uid)) + 1;
  const mk = c.cmd === 'adduser' || /(^|\s)-m\b/.test(c.raw);
  c.L.users[name] = { uid, gid: uid, shell: sm ? sm[1] : c.cmd === 'adduser' ? '/bin/bash' : '/bin/sh', home: '/home/' + name, locked: false, expires: em ? em[1] : '', pwSet: false, gecos: cm ? cm[1] : '' };
  c.L.groups[name] = { gid: uid, members: [] };
  if (gm) for (const g of gm[1].split(',')) { if (!c.L.groups[g]) return E('useradd: group \'' + g + '\' does not exist'); c.L.groups[g].members.push(name); }
  if (mk) { c.L.fs['/home/' + name] = { t: 'd', mode: '750', owner: name }; c.L.fs['/home/' + name + '/.bashrc'] = { t: 'f', c: '# ~/.bashrc\n', size: 3771, mode: '644', owner: name }; }
  S.act(c.env, 'lx-useradd', c.L.name, { user: name });
  return c.cmd === 'adduser' ? 'Adding user `' + name + "' ...\nAdding new group `" + name + "' (" + uid + ") ...\nAdding new user `" + name + "' (" + uid + ') with group `' + name + "' ...\nCreating home directory `/home/" + name + "' ...\nCopying files from `/etc/skel' ...\nNew password: ********\nRetype new password: ********\npasswd: password updated successfully" : '';
});
reg('usermod', c => {
  const r = root(c); if (r) return r; const name = c.args.filter(x => !/^-/.test(x)).pop(); const u = c.L.users[name]; if (!u) return E('usermod: user \'' + name + '\' does not exist');
  const gm = /-a?G\s+(\S+)/.exec(c.raw); if (gm) { const append = /-aG|-a\s+-G|-G\s+\S+\s+-a/.test(c.raw); if (!append) Object.values(c.L.groups).forEach(g => { g.members = g.members.filter(m => m !== name); }); for (const g of gm[1].split(',')) { if (!c.L.groups[g]) return E('usermod: group \'' + g + '\' does not exist'); if (!c.L.groups[g].members.includes(name)) c.L.groups[g].members.push(name); } }
  if (/-L\b/.test(c.raw)) u.locked = true; if (/-U\b/.test(c.raw)) u.locked = false;
  const sm = /-s\s+(\S+)/.exec(c.raw); if (sm) u.shell = sm[1]; const em = /-e\s+(\S+)/.exec(c.raw); if (em) u.expires = em[1];
  S.act(c.env, 'lx-usermod', c.L.name, { user: name, raw: c.raw }); return '';
});
reg('userdel deluser', c => { const r = root(c); if (r) return r; const name = c.args.filter(x => !/^-/.test(x)).pop(); const u = c.L.users[name]; if (!u) return E(c.cmd + ': user \'' + name + '\' does not exist'); delete c.L.users[name]; Object.values(c.L.groups).forEach(g => { g.members = g.members.filter(m => m !== name); }); if (/-r|--remove-home/.test(c.raw)) Object.keys(c.L.fs).filter(q => q === u.home || q.startsWith(u.home + '/')).forEach(q => delete c.L.fs[q]); c.L.procs = c.L.procs.filter(p => p[0] !== name); S.act(c.env, 'lx-userdel', c.L.name, { user: name }); return ''; });
reg('groupadd', c => { const r = root(c); if (r) return r; const g = c.args[0]; if (c.L.groups[g]) return E('groupadd: group \'' + g + '\' already exists'); c.L.groups[g] = { gid: 1100 + Object.keys(c.L.groups).length, members: [] }; return ''; });
reg('passwd', c => { const name = c.args.filter(x => !/^-/.test(x))[0] || c.st.user; if (name !== c.st.user && !c.st.root) return E('passwd: You may not view or modify password information for ' + name + '.'); const u = c.L.users[name]; if (!u) return E('passwd: user \'' + name + '\' does not exist'); if (/-l\b/.test(c.raw)) { u.locked = true; return 'passwd: password changed.'; } if (/-u\b/.test(c.raw)) { u.locked = false; return 'passwd: password changed.'; } if (/-e\b/.test(c.raw)) { u.mustChange = true; return 'passwd: password expiry information changed.'; } u.pwSet = true; S.act(c.env, 'lx-passwd', c.L.name, { user: name }); return 'New password: ********\nRetype new password: ********\npasswd: password updated successfully'; });
reg('chage', c => { const name = c.args.filter(x => !/^-/.test(x)).pop(); const u = c.L.users[name]; if (!u) return E('chage: user \'' + name + '\' does not exist in /etc/passwd'); if (/-l\b/.test(c.raw)) return 'Last password change\t\t\t\t\t: Oct 14, 2026\nPassword expires\t\t\t\t\t: never\nAccount expires\t\t\t\t\t\t: ' + (u.expires || 'never') + '\nMinimum number of days between password change\t\t: 0\nMaximum number of days between password change\t\t: 99999'; const r = root(c); if (r) return r; const em = /-E\s+(\S+)/.exec(c.raw); if (em) u.expires = em[1] === '-1' ? '' : em[1]; if (/-d\s+0/.test(c.raw)) u.mustChange = true; return ''; });
reg('sudo', () => E('sudo: usage error'));
reg('systemctl service', c => {
  const sa = c.args.filter(a => !a.startsWith('--')); let [verb, name] = sa; if (c.cmd === 'service') [name, verb] = sa; name = (name || '').replace(/\.service$/, '');
  if (verb === 'list-units' || verb === '--failed' || !verb) return Object.keys(c.L.services).map(n => (n + '.service').padEnd(36) + ' loaded ' + (c.L.services[n].active ? 'active   running' : 'inactive dead   ') + ' ' + c.L.services[n].desc).join('\n');
  const s = c.L.services[name]; if (!s) return E((verb === 'status' ? 'Unit ' : 'Failed to ' + verb + ' ') + name + '.service' + (verb === 'status' ? ' could not be found.' : ': Unit ' + name + '.service not found.'));
  if (verb === 'status') return '● ' + name + '.service - ' + s.desc + '\n     Loaded: loaded (/lib/systemd/system/' + name + '.service; ' + (s.enabled ? 'enabled' : 'disabled') + '; vendor preset: enabled)\n     Active: ' + (s.active ? 'active (running) since Sat 2026-12-05 08:00:11 PKT; 2h 31min ago' : s.failed !== false && (c.L.journal[name] || []).some(l => /fail|error|exited/i.test(l)) ? 'failed (Result: exit-code) since Sat 2026-12-05 0' + (3 + name.length % 6) + ':12:40 PKT' : 'inactive (dead)') + (s.port ? '\n   Listening: 0.0.0.0:' + s.port : '') + '\n\n' + (c.L.journal[name] || []).slice(-4).join('\n');
  const r = root(c); if (r && !/^(status|is-active|is-enabled)$/.test(verb)) return E('Failed to ' + verb + ' ' + name + '.service: Access denied. (use sudo)');
  if (verb === 'is-active') return s.active ? 'active' : 'failed'; if (verb === 'is-enabled') return s.enabled ? 'enabled' : 'disabled';
  if (/^(start|restart|reload)$/.test(verb)) { const why = S.lxCheck && S.lxCheck(c.env, c.L, name); if (why) { s.active = false; (c.L.journal[name] = c.L.journal[name] || []).push('Dec 05 10:3' + c.env.tick % 10 + ':0' + c.env.tick % 10 + ' ' + lc(c.L.name) + ' ' + name + '[' + (4000 + c.env.tick) + ']: ' + why); return E('Job for ' + name + '.service failed because the control process exited with error code.\nSee "systemctl status ' + name + '.service" and "journalctl -xeu ' + name + '.service" for details.'); } s.active = true; (c.L.journal[name] = c.L.journal[name] || []).push('Dec 05 10:3' + c.env.tick % 10 + ' ' + lc(c.L.name) + ' systemd[1]: Started ' + s.desc + '.'); S.act(c.env, 'lx-svc', c.L.name, { name, verb }); return ''; }
  if (verb === 'stop') { s.active = false; S.act(c.env, 'lx-svc', c.L.name, { name, verb }); return ''; }
  if (verb === 'enable' || verb === 'disable') { s.enabled = verb === 'enable'; if (/--now/.test(c.raw)) s.active = s.enabled; S.act(c.env, 'lx-svc', c.L.name, { name, verb }); return verb === 'enable' ? 'Created symlink /etc/systemd/system/multi-user.target.wants/' + name + '.service → /lib/systemd/system/' + name + '.service.' : 'Removed /etc/systemd/system/multi-user.target.wants/' + name + '.service.'; }
  if (verb === 'daemon-reload') return '';
  return E('Unknown command verb ' + verb + '.');
});
reg('journalctl', c => { const u = (/-u\s+(\S+)/.exec(c.raw) || [])[1]; if (!u) return Object.values(c.L.journal).flat().slice(-15).join('\n') || '-- No entries --'; return (c.L.journal[u.replace(/\.service$/, '')] || []).slice(-(+((/-n\s*(\d+)/.exec(c.raw) || [])[1] || 20))).join('\n') || '-- No entries --'; });
reg('crontab', c => {
  const u = (/-u\s+(\S+)/.exec(c.raw) || [])[1] || (c.st.root ? 'root' : c.st.user);
  if (u !== c.st.user && !c.st.root) return E('crontab: must be privileged to use -u');
  if (c.flags.includes('l')) return c.L.cron[u] ? c.L.cron[u] : E('no crontab for ' + u);
  if (c.flags.includes('r')) { delete c.L.cron[u]; return ''; }
  if (c.flags.includes('e')) return { editor: 'crontab:' + u, io: { title: 'crontab -e (' + u + ')', read: () => c.L.cron[u] || '# Edit this file to introduce tasks to be run by cron.\n#\n# m h  dom mon dow   command\n', write: t => { const bad = t.split('\n').map(S.cronValid).some(x => x === false); if (bad) return 'crontab: errors in crontab file, can\'t install. (Each line needs 5 time fields and a command, e.g. 0 2 * * * /usr/local/bin/cleanup.sh)'; c.L.cron[u] = t; S.act(c.env, 'lx-crontab', c.L.name, { user: u }); return 'crontab: installing new crontab'; } }, out: '' };
  if (c.args[0] === '-' && c.pipe !== undefined) { const t = c.pipe + '\n'; if (t.split('\n').map(S.cronValid).some(v => v === false)) return E('"-":1: bad minute\nerrors in crontab file, can\'t install.'); c.L.cron[u] = t; S.act(c.env, 'lx-crontab', c.L.name, { user: u }); return ''; }
  const f = c.args[0]; if (f) { const x = c.L.fs[abs(c.st, f)]; if (!x) return E('crontab: ' + f + ': No such file or directory'); if (x.c.split('\n').map(S.cronValid).some(v => v === false)) return E('"' + f + '": bad minute\nerrors in crontab file, can\'t install.'); c.L.cron[u] = x.c; return ''; }
  return E('usage: crontab [-u user] { -e | -l | -r | file }');
});
reg('nano vi vim editor', c => {
  const f = c.args[0]; if (!f) return E('Usage: nano <file>'); const p = abs(c.st, f);
  if (c.L.fs[p] && c.L.fs[p].t === 'd') return E(f + ' is a directory');
  if (!c.L.fs[parent(p)]) return E('[ Directory \'' + parent(p) + '\' does not exist ]');
  const ro = !canWrite(c.st, c.L, p);
  return { editor: p, io: { title: 'GNU nano 6.2  ' + p + (ro ? '  [ read-only: use sudo nano ]' : ''), read: () => (c.L.fs[p] || {}).c || '', write: t => { if (ro) return '[ Error writing ' + p + ': Permission denied ]'; const old = c.L.fs[p]; c.L.fs[p] = Object.assign({ t: 'f', mode: '644', owner: c.st.root ? 'root' : c.st.user, age: 0 }, old || {}, { c: t, size: t.length }); S.act(c.env, 'lx-edit', c.L.name, { path: p }); return '[ Wrote ' + t.split('\n').length + ' lines ]'; } }, out: '' };
});
reg('find', c => {
  const a = c.args; const start = abs(c.st, a[0] && !a[0].startsWith('-') ? a[0] : '.');
  const name = (/-i?name\s+["']?([^"'\s]+)/.exec(c.raw) || [])[1], mt = /-mtime\s+([+-]?)(\d+)/.exec(c.raw), sz = /-size\s+([+-]?)(\d+)([kMG])/.exec(c.raw), ty = (/-type\s+([fd])/.exec(c.raw) || [])[1];
  let list = Object.keys(c.L.fs).filter(p => p === start || p.startsWith(start === '/' ? '/' : start + '/'));
  if (!c.L.fs[start]) return E('find: \'' + a[0] + '\': No such file or directory');
  if (name) { const re = glob(name); list = list.filter(p => /-iname/.test(c.raw) ? new RegExp(re.source, 'i').test(base(p)) : re.test(base(p))); }
  if (ty) list = list.filter(p => c.L.fs[p].t === ty);
  if (mt) { const n = +mt[2]; list = list.filter(p => { const age = c.L.fs[p].age || 0; return mt[1] === '+' ? age > n : mt[1] === '-' ? age < n : age === n; }); }
  if (sz) { const n = +sz[2] * { k: K, M: M, G: G }[sz[3]]; list = list.filter(p => c.L.fs[p].t === 'f' && (sz[1] === '-' ? (c.L.fs[p].size || 0) < n : (c.L.fs[p].size || 0) > n)); }
  if (/-delete|-exec\s+rm/.test(c.raw)) {
    const bad = list.find(p => !canWrite(c.st, c.L, p)); if (bad) return E('find: cannot delete \'' + bad + '\': Permission denied');
    list.filter(p => c.L.fs[p] && c.L.fs[p].t === 'f').forEach(p => delete c.L.fs[p]); S.act(c.env, 'lx-find-delete', c.L.name, { n: list.length, raw: c.raw }); return '';
  }
  return list.join('\n');
});
reg('gzip', c => { for (const a of c.args) { const p = abs(c.st, a), x = c.L.fs[p]; if (!x) return E('gzip: ' + a + ': No such file or directory'); c.L.fs[p + '.gz'] = Object.assign({}, x, { size: Math.round((x.size || 0) / 9), c: '' }); delete c.L.fs[p]; } return ''; });
reg('tar', c => {
  const tk = S.tokenize(c.raw).slice(1); const opt = (tk.find(x => /^-?[a-zA-Z]+$/.test(x) && /[cxt]/.test(x) && /f/.test(x)) || '').replace(/^-/, '');
  if (!opt) return E('tar: You must specify one of the \'-Acdtrux\' options');
  const rest = tk.filter(x => x !== tk.find(y => y.replace(/^-/, '') === opt) && !/^-/.test(x)); const f = rest[0]; if (!f) return E('tar: option requires an argument -- \'f\'');
  const p = abs(c.st, f);
  if (/c/.test(opt)) {
    const srcs = rest.slice(1); if (!srcs.length) return E('tar: Cowardly refusing to create an empty archive');
    for (const x of srcs) if (!c.L.fs[abs(c.st, x)]) return E('tar: ' + x + ': Cannot stat: No such file or directory\ntar: Exiting with failure status due to previous errors');
    if (!c.L.fs[parent(p)]) return E('tar (child): ' + f + ': Cannot open: No such file or directory');
    if (!canWrite(c.st, c.L, p)) return E('tar (child): ' + f + ': Cannot open: Permission denied');
    const tot = srcs.reduce((sum, x) => { const q = abs(c.st, x); return sum + Object.keys(c.L.fs).filter(k => k === q || k.startsWith(q + '/')).reduce((t, k) => t + (c.L.fs[k].size || 0), 0); }, 0);
    c.L.fs[p] = { t: 'f', c: '', size: Math.max(1024, Math.round(tot / (/z/.test(opt) ? 5 : 1))), mode: '644', owner: c.st.root ? 'root' : c.st.user, age: 0, srcs: srcs.map(x => abs(c.st, x)) };
    S.act(c.env, 'lx-tar', c.L.name, { path: p, srcs }); return /v/.test(opt) ? srcs.map(x => x.replace(/^\//, '') + '/').join('\n') : 'tar: Removing leading `/\' from member names';
  }
  if (!c.L.fs[p]) return E('tar: ' + f + ': Cannot open: No such file or directory');
  if (/t/.test(opt)) return (c.L.fs[p].srcs || []).map(x => x.replace(/^\//, '') + '/').join('\n') || '(empty archive)';
  return '(extracted ' + f + ')';
});
reg('logrotate', c => {
  const r = root(c); if (r) return r; const f = c.args.filter(x => !x.startsWith('-')).pop() || '/etc/logrotate.conf'; const p = abs(c.st, f); const x = c.L.fs[p]; if (!x) return E('error: cannot stat ' + f + ': No such file or directory');
  const blocks = []; const re = /([^{}]+?)\s*\{([^}]*)\}/g; let m; while ((m = re.exec(x.c))) blocks.push({ paths: m[1].trim().split(/\s+/), opts: m[2] });
  if (!blocks.length) return E('error: ' + f + ':1 missing { after log file name');
  const out = [];
  for (const b of blocks) {
    const keep = +((/rotate\s+(\d+)/.exec(b.opts) || [])[1] || 4); const comp = /\bcompress\b/.test(b.opts);
    for (const pat of b.paths) {
      const files = expandGlob(c.L, c.st, pat).map(q => abs(c.st, q)).filter(q => c.L.fs[q] && c.L.fs[q].t === 'f');
      if (!files.length) { if (!/missingok/.test(b.opts)) out.push('error: stat of ' + pat + ' failed: No such file or directory'); continue; }
      for (const q of files) {
        if (/-d\b/.test(c.raw)) { out.push('considering log ' + q + '\n  log needs rotating (forced)\nrotating log ' + q + ', log->rotateCount is ' + keep + '\n' + (comp ? 'compressing log with: /bin/gzip' : '(no compression)')); continue; }
        if (!/-f\b/.test(c.raw) && (c.L.fs[q].size || 0) < 1) continue;
        for (let i = keep; i >= 1; i--) { const from = q + '.' + i + (comp ? '.gz' : ''), to = q + '.' + (i + 1) + (comp ? '.gz' : ''); if (c.L.fs[from]) { if (i === keep) delete c.L.fs[from]; else { c.L.fs[to] = c.L.fs[from]; delete c.L.fs[from]; } } }
        const old = c.L.fs[q]; c.L.fs[q + '.1' + (comp ? '.gz' : '')] = Object.assign({}, old, { size: comp ? Math.round((old.size || 0) / 10) : old.size, c: '' });
        c.L.fs[q] = Object.assign({}, old, { size: 0, c: '' });
        Object.keys(c.L.fs).filter(z => z.startsWith(q + '.') && +(z.slice(q.length + 1).split('.')[0]) > keep).forEach(z => delete c.L.fs[z]);
      }
    }
  }
  S.act(c.env, 'lx-logrotate', c.L.name, { conf: p, forced: /-f\b/.test(c.raw) });
  return out.join('\n');
});
reg('apt apt-get', c => {
  const v = c.args[0]; if (v === 'list') return c.L.pkgs.upgradable ? 'Listing... Done\n' + Array.from({ length: Math.min(8, c.L.pkgs.upgradable) }, (_, i) => ['openssl', 'libssl3', 'linux-image-generic', 'openssh-server', 'sudo', 'curl', 'tzdata', 'systemd'][i] + '/jammy-updates,jammy-security 3.0.2-0ubuntu1.1' + i + ' amd64 [upgradable from: 3.0.2-0ubuntu1.1' + (i ? i - 1 : 0) + ']').join('\n') + (c.L.pkgs.upgradable > 8 ? '\n... ' + (c.L.pkgs.upgradable - 8) + ' more' : '') : 'Listing... Done';
  const r = root(c); if (r) return E('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock, are you root?');
  const net = S.lxNet ? S.lxNet(c.env, c.L) : true; if (!net && /update|upgrade|install/.test(v)) return E('Ign:1 http://archive.ubuntu.com/ubuntu jammy InRelease\nErr:1 http://archive.ubuntu.com/ubuntu jammy InRelease\n  Temporary failure resolving \'archive.ubuntu.com\'\nW: Some index files failed to download. They have been ignored, or old ones used instead.');
  if (v === 'update') { c.L.pkgs.updated = true; return 'Hit:1 http://archive.ubuntu.com/ubuntu jammy InRelease\nGet:2 http://security.ubuntu.com/ubuntu jammy-security InRelease [110 kB]\nReading package lists... Done\n' + (c.L.pkgs.upgradable ? c.L.pkgs.upgradable + ' packages can be upgraded. Run \'apt list --upgradable\' to see them.' : 'All packages are up to date.'); }
  if (v === 'upgrade' || v === 'full-upgrade' || v === 'dist-upgrade') { if (!c.L.pkgs.updated) return 'Reading package lists... Done\n0 upgraded (package lists are old: run apt update first).'; const n = c.L.pkgs.upgradable; c.L.pkgs.upgradable = 0; if (n) c.L.rebootNeeded = true; S.act(c.env, 'lx-upgrade', c.L.name, { n }); return n ? 'The following packages will be upgraded:\n  ' + n + ' packages\n' + n + ' upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\nSetting up linux-image-5.15.0-94-generic ...\n*** System restart required ***' : '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'; }
  if (v === 'install') { const p = c.args.filter(x => !x.startsWith('-')).slice(1); (c.L.pkgs.installed = c.L.pkgs.installed || []).push(...p); return 'Reading package lists... Done\nSetting up ' + p.join(' ') + ' ...'; }
  return E('E: Invalid operation ' + v);
});
reg('reboot', c => { const r = root(c); if (r) return r; c.L.rebootNeeded = false; c.L.uptime = '1 min'; c.L.kernel = '5.15.0-94-generic'; Object.values(c.L.services).forEach(s => { s.active = s.enabled && !(S.lxCheck && S.lxCheck(c.env, c.L, Object.keys(c.L.services).find(k => c.L.services[k] === s))); }); S.act(c.env, 'lx-reboot', c.L.name); c.env.lsh = (c.env.lshStack || []).pop() || null; return 'Connection to ' + c.L.ip + ' closed by remote host.\n(The server is rebooting. ssh to it again in a moment.)'; });
reg('ufw', c => {
  const r = root(c); if (r) return E('ERROR: You need to be root to run this script');
  const v = c.args[0], u = c.L.ufw;
  if (v === 'status') return 'Status: ' + (u.on ? 'active' : 'inactive') + (u.on ? '\n\nTo                         Action      From\n--                         ------      ----\n' + u.rules.map((x, i) => (/numbered/.test(c.raw) ? '[' + String(i + 1).padStart(2) + '] ' : '') + x.to.padEnd(26) + ' ' + x.action.toUpperCase().padEnd(11) + ' ' + x.from).join('\n') : '');
  if (v === 'enable') { u.on = true; return 'Firewall is active and enabled on system startup'; } if (v === 'disable') { u.on = false; return 'Firewall stopped and disabled on system startup'; }
  if (v === 'allow' || v === 'deny') { const m = /from\s+(\S+)\s+to\s+any\s+port\s+(\d+)(?:\s+proto\s+(\w+))?/.exec(c.raw); const to = m ? m[2] + (m[3] ? '/' + m[3] : '') : c.args[1]; const from = m ? m[1] : 'Anywhere'; u.rules.push({ to, action: v, from }); S.act(c.env, 'lx-ufw', c.L.name, { raw: c.raw }); return 'Rule added'; }
  if (v === 'delete') { const n = +c.args[1]; if (!u.rules[n - 1]) return E('ERROR: Could not find rule \'' + c.args[1] + '\''); u.rules.splice(n - 1, 1); return 'Rule deleted'; }
  return E('ERROR: Invalid syntax');
});
reg('ip ifconfig', c => { if (c.cmd === 'ip' && c.args[0] && /^r/.test(c.args[0])) return 'default via ' + c.L.ip.split('.').slice(0, 3).join('.') + '.1 dev eth0 proto dhcp src ' + c.L.ip + ' metric 100\n' + c.L.ip.split('.').slice(0, 3).join('.') + '.0/24 dev eth0 proto kernel scope link src ' + c.L.ip; return '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536\n    inet 127.0.0.1/8 scope host lo\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP\n    link/ether 02:42:0a:00:00:' + c.L.ip.split('.')[3] + ' brd ff:ff:ff:ff:ff:ff\n    inet ' + c.L.ip + '/24 brd ' + c.L.ip.split('.').slice(0, 3).join('.') + '.255 scope global eth0'; });
reg('ss netstat', c => 'State   Recv-Q Send-Q Local Address:Port  Peer Address:Port Process\n' + Object.keys(c.L.services).filter(n => c.L.services[n].active && c.L.services[n].port).map(n => 'LISTEN  0      4096         0.0.0.0:' + String(c.L.services[n].port).padEnd(6) + '      0.0.0.0:*     users:(("' + n + '"))').join('\n'));
reg('ping', c => { const t = c.args.filter(x => !x.startsWith('-'))[0]; const ok = S.lxNet ? S.lxNet(c.env, c.L, t) : true; return ok ? 'PING ' + t + ' 56(84) bytes of data.\n64 bytes from ' + t + ': icmp_seq=1 ttl=117 time=12.4 ms\n64 bytes from ' + t + ': icmp_seq=2 ttl=117 time=12.1 ms\n\n--- ' + t + ' ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss' : E('PING ' + t + ' 56(84) bytes of data.\n\n--- ' + t + ' ping statistics ---\n4 packets transmitted, 0 received, 100% packet loss'); });
reg('curl wget', c => { const u = c.args.filter(x => !x.startsWith('-'))[0] || ''; const port = +((/:(\d+)/.exec(u) || [])[1] || 80); const local = /localhost|127\.0\.0\.1/.test(u); if (local) { const s = Object.keys(c.L.services).find(n => c.L.services[n].port === port && c.L.services[n].active); return s ? (S.lxCurl && S.lxCurl(c.env, c.L, s, u)) || 'HTTP/1.1 200 OK (' + s + ')' : E('curl: (7) Failed to connect to localhost port ' + port + ' after 0 ms: Connection refused'); } const ok = S.lxNet ? S.lxNet(c.env, c.L, u) : true; return ok ? 'HTTP/1.1 200 OK' : E('curl: (6) Could not resolve host: ' + u.replace(/^https?:\/\//, '').split('/')[0]); });
reg('sed', c => {
  const m = /(?:^|\s)(?:-i\s+)?'?s([\/|#])(.*?)\1(.*?)\1(g?)'?\s+(\S+)\s*$/.exec(c.raw.replace(/^sed\s+/, ' ')); if (!m) return E('sed: the simulator supports: sed -i \'s/old/new/g\' <file>');
  const p = abs(c.st, m[5]), x = c.L.fs[p]; if (!x) return E('sed: can\'t read ' + m[5] + ': No such file or directory');
  let re; try { re = new RegExp(m[2], m[4] ? 'g' : ''); } catch (e) { return E('sed: -e expression #1: invalid regular expression'); }
  const txt = (x.c || '').replace(re, m[3].replace(/\\\//g, '/'));
  if (!/-i\b/.test(c.raw)) return txt;
  if (!canWrite(c.st, c.L, p)) return E('sed: couldn\'t open temporary file ' + parent(p) + '/sedXXXX: Permission denied');
  x.c = txt; x.size = txt.length; S.act(c.env, 'lx-edit', c.L.name, { path: p }); return '';
});
reg('ssh', c => {
  const t = c.args.find(x => !/^-/.test(x) && !/\.pem$/.test(x)) || ''; const user = t.includes('@') ? t.split('@')[0] : c.st.user; const host = t.replace(/^.*@/, '');
  if (!host) return E('usage: ssh [-i identity_file] [user@]hostname');
  if (!S.lxHop) return E('ssh: connect to host ' + host + ' port 22: Connection timed out');
  const key = (/-i\s+(\S+)/.exec(c.raw) || [])[1]; if (key) { const kp = abs(c.st, key); if (!c.L.fs[kp]) return E('Warning: Identity file ' + key + ' not accessible: No such file or directory.'); if (c.L.fs[kp].mode !== '600' && c.L.fs[kp].mode !== '400') return E('@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0' + c.L.fs[kp].mode + ' for \'' + key + '\' are too open.\nThis private key will be ignored.\n' + user + '@' + host + ': Permission denied (publickey).'); }
  const r = S.lxHop(c.env, c.L, host, user, { agent: c.st.agent, key: !!key }); if (typeof r === 'string') return E(r);
  const T = c.env.linux[r.host]; if (!T.users[user]) return E(user + '@' + host + ': Permission denied (publickey).');
  c.env.lshStack = (c.env.lshStack || []).concat([Object.assign({}, c.st)]);
  c.env.lsh = { host: T.name, user, cwd: T.users[user].home, home: T.users[user].home, root: false, vars: {}, agent: c.st.agent };
  S.act(c.env, 'lx-login', T.name, { user, via: c.L.name });
  return 'Welcome to ' + T.os + ' (GNU/Linux ' + T.kernel + ' x86_64)\n\n  Usage of /:   ' + S.linuxDisk(T).pct + '% of ' + human(T.disks[0].size) + '\n  IPv4 address for eth0: ' + T.ip + '\n' + (T.pkgs.upgradable ? '\n' + T.pkgs.upgradable + ' updates can be applied immediately.\n' : '') + (T.rebootNeeded ? '*** System restart required ***\n' : '') + 'Last login: Thu Dec  3 22:14:09 2026 from ' + c.L.ip;
});
reg('which', c => c.args.map(a => sh[a] ? '/usr/bin/' + a : '').filter(Boolean).join('\n'));
reg('man help', c => 'Commands: ls cd pwd cat head tail grep find du df free top ps kill mkdir touch rm cp mv chmod chown nano echo (with > >>) bash ./script.sh\n  crontab -l|-e  systemctl status|start|stop|restart|enable  journalctl -u <svc>  logrotate -d|-f <conf>  gzip tar\n  useradd usermod userdel passwd chage id groups getent  apt update|upgrade|list --upgradable  ufw status|allow|deny|delete  ip a  ss -tlnp  curl  reboot  exit\nPrefix with sudo for admin commands. Scripts run line by line: variables, comments, && and ; are supported.');

/* ---------- running a line ---------- */
function vars(st, s) { return s.replace(/\$\{?(\w+)\}?/g, (m, v) => v === 'HOME' ? st.home : v === 'USER' ? st.user : st.vars && st.vars[v] !== undefined ? st.vars[v] : m === '$(date +%F)' ? '2026-12-05' : ''); }
function runOne(env, L, st, line) {
  line = line.replace(/\$\(date \+%F\)/g, '2026-12-05').replace(/\$\(date \+%Y%m%d\)/g, '20261205');
  line = vars(st, line).trim(); if (!line || line.startsWith('#')) return '';
  const asg = /^(\w+)=(.*)$/.exec(line); if (asg && !/\s/.test(asg[2].replace(/^["'].*["']$/, ''))) { st.vars = st.vars || {}; st.vars[asg[1]] = asg[2].replace(/^["']|["']$/g, ''); return ''; }
  if (/^(set -e|set -euo pipefail|#!)/.test(line)) return '';
  let sudo = false; if (/^sudo\s+/.test(line)) { sudo = true; line = line.replace(/^sudo\s+(-i\s*)?/, ''); if (!line) { st.root = true; return ''; } }
  if (sudo && !st.root && !(L.groups.sudo.members.includes(st.user))) return E(st.user + ' is not in the sudoers file.  This incident will be reported.');
  if (/^su\s*-?\s*$/.test(line) && sudo) { st.root = true; return ''; }
  let redir = null; const rm = /\s(>>?)\s*(\S+)\s*$/.exec(line); if (rm && !/^(crontab|find)\b/.test(line)) { redir = { app: rm[1] === '>>', path: rm[2] }; line = line.slice(0, rm.index); }
  const parts = line.split(/\s+\|\s+/); let pipe;
  let out = '';
  for (let part of parts) {
    let psudo = sudo; if (/^sudo\s+/.test(part)) { if (!st.root && !L.groups.sudo.members.includes(st.user)) return E(st.user + ' is not in the sudoers file.  This incident will be reported.'); psudo = true; part = part.replace(/^sudo\s+/, ''); }
    const t = S.tokenize(part); let cmd = t[0];
    const wasRoot = st.root; if (psudo) st.root = true;
    let r;
    const fx = L.fs[abs(st, cmd)] && /\//.test(cmd) ? L.fs[abs(st, cmd)] : L.fs['/usr/local/bin/' + cmd] || null;
    if (fx && fx.builtin && S.lxBuiltins && S.lxBuiltins[fx.builtin]) { const args = t.slice(1).filter(a => !/^-/.test(a) || /^-\d/.test(a)); r = S.lxBuiltins[fx.builtin]({ env, L, st, cmd, raw: part, args, flags: '', pipe }); }
    else if (/^(\.\/|\/|bash$|sh$)/.test(cmd) && (cmd === 'bash' || cmd === 'sh' || /\.sh$/.test(cmd) || L.fs[abs(st, cmd)])) r = runScript(env, L, st, cmd === 'bash' || cmd === 'sh' ? t[1] : cmd, cmd === 'bash' || cmd === 'sh');
    else if (cmd === 'tee') { const p = abs(st, t.filter(x => !x.startsWith('-'))[1] || ''); if (!canWrite(st, L, p)) r = E('tee: ' + p + ': Permission denied'); else { const old = L.fs[p]; const txt = (/-a/.test(part) && old ? old.c : '') + (pipe || '') + '\n'; L.fs[p] = Object.assign({ t: 'f', mode: '644', owner: st.root ? 'root' : st.user, age: 0 }, old || {}, { c: txt, size: txt.length }); r = pipe || ''; } }
    else {
      const fn = sh[cmd];
      if (!fn) r = E(cmd + ': command not found');
      else { const args = t.slice(1).filter(a => !/^-[a-zA-Z]+$/.test(a) || /^-\d+$/.test(a)); const flags = t.slice(1).filter(a => /^-[a-zA-Z]+$/.test(a)).join('').replace(/-/g, ''); r = fn({ env, L, st, cmd, raw: part, args: args.filter(a => !/^-(n|u|s|G|c|e|E|d)$/.test(a)), flags, pipe }); }
    }
    st.root = wasRoot;
    if (r && r.e !== undefined) return r;
    if (r && r.editor) return r;
    pipe = typeof r === 'string' ? r : (r && r.out) || '';
    out = pipe;
  }
  if (redir) {
    const p = abs(st, redir.path); if (!L.fs[parent(p)]) return E('-bash: ' + redir.path + ': No such file or directory');
    const asRoot = sudo && false; if (!canWrite(Object.assign({}, st, { root: st.root || asRoot }), L, p)) return E('-bash: ' + redir.path + ': Permission denied' + (sudo ? ' (sudo does not apply to the > redirection: use | sudo tee ' + redir.path + ')' : ''));
    const old = L.fs[p]; const txt = (redir.app && old ? old.c : '') + out + '\n';
    L.fs[p] = Object.assign({ t: 'f', mode: '644', owner: st.root ? 'root' : st.user, age: 0 }, old || {}, { c: txt, size: (redir.app && old ? old.size : 0) + out.length + 1 });
    S.act(env, 'lx-write', L.name, { path: p }); return '';
  }
  return out;
}
function runScript(env, L, st, path, viaBash) {
  const p = abs(st, path || ''); const x = L.fs[p];
  if (!x) return E('-bash: ' + path + ': No such file or directory');
  if (!viaBash && !/[1357]$|[1357].$|^[1357]/.test(String(x.mode).slice(-3)) && !/x/.test(perm(x.mode).slice(st.root || x.owner === st.user ? 0 : 6, st.root || x.owner === st.user ? 3 : 9))) return E('-bash: ' + path + ': Permission denied (the script is not executable: chmod +x ' + path + ')');
  if (st.depth > 3) return E('script nesting too deep');
  const sub = Object.assign({}, st, { vars: Object.assign({}, st.vars), depth: (st.depth || 0) + 1 });
  const out = []; S.act(env, 'lx-script', L.name, { path: p });
  for (const line of (x.c || '').split('\n')) {
    for (const seg of line.split(/\s*(?:&&|;)\s*/)) {
      const r = runOne(env, L, sub, seg); if (r && r.e !== undefined) { out.push(r.e); if (/set -e/.test(x.c)) return { out: out.join('\n') }; } else if (r && typeof r === 'string') out.push(r);
    }
  }
  return out.filter(Boolean).join('\n');
}
S.lxRunScript = (env, L, path, user) => runScript(env, L, { user: user || 'root', root: (user || 'root') === 'root', cwd: '/', home: '/root', vars: {} }, path, true);
/* Dry-run cron: run every root and user job once on a copy of the server and report what changed. */
S.lxCronDryRun = function (env, L) {
  const copy = JSON.parse(JSON.stringify(L)); const fake = Object.assign({}, env, { actions: [] });
  for (const u of Object.keys(copy.cron)) for (const j of S.cronJobs(copy, u)) { const st = { user: u, root: u === 'root', cwd: '/', home: u === 'root' ? '/root' : '/home/' + u, vars: {} }; for (const seg of j.cmd.split(/\s*(?:&&|;)\s*/)) runOne(fake, copy, st, seg.replace(/\s*>>?\s*\S+\s+2>&1\s*$/, '').replace(/\s*2>&1\s*$/, '')); }
  return copy;
};

/* ---------- PowerShell: ssh into a Linux server ---------- */
const origSsh = S.C.ssh;
S.reg('ssh', c => {
  const t = c.t.slice(1).find((x, i, arr) => !x.startsWith('-') && !/^-i$/i.test(arr[i - 1] || '') && !/\.pem$/i.test(x)) || ''; const host = t.replace(/^.*@/, ''); const user = t.includes('@') ? t.split('@')[0] : 'it.tech';
  const r = S.resolve(c.env, c.m, host); const h = r.ok ? c.env.hosts[r.ip] : null;
  if (!h || !h.linux) return origSsh(c);
  const L = c.env.linux[h.linux];
  const rc = S.lxReach ? S.lxReach(c.env, c.m, L) : S.reach(c.env, c.m, r.ip);
  if (!rc.ok) return E('ssh: connect to host ' + host + ' port 22: Connection timed out');
  if (S.lxSshCheck) { const why = S.lxSshCheck(c.env, c.m, L, user, c.raw); if (why) return E(why); }
  if (!L.users[user]) return E(user + '@' + host + ': Permission denied (publickey).');
  if (L.users[user].locked) return E(user + '@' + host + ': Permission denied (publickey). (account locked)');
  c.env.lsh = { host: L.name, user, cwd: L.users[user].home, home: L.users[user].home, root: false, vars: {}, agent: /(^|\s)-A\b/.test(c.raw) }; c.env.lshStack = [];
  S.act(c.env, 'ssh', L.name, { user }); S.act(c.env, 'lx-login', L.name, { user });
  const d = S.linuxDisk(L);
  return 'Welcome to ' + L.os + ' (GNU/Linux ' + L.kernel + ' x86_64)\n\n  System load:  ' + L.load.split(',')[0] + '               Processes:             ' + (100 + L.procs.length) + '\n  Usage of /:   ' + d.pct + '% of ' + human(d.size) + '   Users logged in:       1\n  Memory usage: ' + Math.round(L.mem.used / L.mem.total * 100) + '%                IPv4 address for eth0: ' + L.ip + '\n\n' + (L.pkgs.upgradable ? L.pkgs.upgradable + ' updates can be applied immediately.\n' : '') + (L.rebootNeeded ? '*** System restart required ***\n' : '') + 'Last login: Fri Dec  4 17:02:11 2026 from 10.0.0.101';
});
const origRun = S.run;
S.run = function (env, raw, scn) {
  if (!env.lsh) return origRun(env, raw, scn);
  const r0 = String(raw || '').trim(); if (!r0) return { out: '' };
  env.tick++; const L = env.linux[env.lsh.host], st = env.lsh;
  L.history.push(r0);
  if (/^(exit|logout)$/.test(r0)) { if (st.root && st.sudoShell) { st.root = false; st.sudoShell = false; return { out: 'logout' }; } const back = (env.lshStack || []).pop(); env.lsh = back || null; return { out: 'logout\nConnection to ' + L.ip + ' closed.' }; }
  if (/^sudo\s+(-i|su\s*-?)\s*$/.test(r0)) { if (!L.groups.sudo.members.includes(st.user)) return { e: st.user + ' is not in the sudoers file.  This incident will be reported.' }; st.root = true; st.sudoShell = true; st.cwd = '/root'; return { out: '' }; }
  let res; const outs = [];
  try {
    for (const seg of r0.split(/\s*(?:&&|;)\s*/)) { const r = runOne(env, L, st, seg); if (r && r.e !== undefined) { res = { e: [...outs, r.e].filter(Boolean).join('\n') }; break; } if (r && r.editor) { res = Object.assign({ out: outs.join('\n') }, r); break; } outs.push(r); }
  } catch (err) { res = E('Simulator error: ' + err.message); }
  if (!res) res = { out: outs.filter(x => x !== '').join('\n') };
  if (S.tickWorld) S.tickWorld(env, scn);
  return res;
};
const origPrompt = S.prompt;
S.prompt = env => env.lsh ? (env.lsh.root ? 'root' : env.lsh.user) + '@' + lc(env.lsh.host) + ':' + (env.lsh.cwd === env.lsh.home ? '~' : env.lsh.cwd.replace(env.lsh.home, '~')) + (env.lsh.root ? '# ' : '$ ') : origPrompt(env);
S.commandNames.push('ssh');
/* typing a whole file in nano (used by the self-test): @lxwrite HOST /path ::: line1\nline2 */
S.guiOps = S.guiOps || {};
S.guiOps.lxwrite = (env, t, line) => { const [head, body] = line.split(' ::: '); const [, host, path] = head.trim().split(/\s+/); const L = env.linux[host]; const txt = body.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); const old = L.fs[path]; S.lxFile(L, path, txt, old ? { mode: old.mode, owner: old.owner } : {}); S.act(env, 'lx-edit', host, { path }); return ''; };
})();
