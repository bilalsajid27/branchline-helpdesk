/* Branchline Help Desk: simulated Windows desktop. Every GUI action runs the equivalent PowerShell
   command through the same engine (and shows it in the PowerShell window), so GUI and command line always agree. */
(function () {
'use strict';
const S = window.SIM;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lc = s => String(s || '').toLowerCase();
const q = s => '"' + String(s).replace(/"/g, '') + '"';
let X = null; // { ss, env, sc, run, peek, note, log, term, toast, el }

/* ---------- app catalogue ---------- */
/* Remote Server Administration Tools: a technician can open the AD/DNS/GPO consoles on any Windows computer they sign in to (RSAT is part of the IT image). */
const RSAT = m => m.role === 'server' || m.role === 'workstation';
const APPS = {
  srvmgr: { n: 'Server Manager', t: 'SM', c: '#3a5a78', when: m => m.role === 'server' },
  aduc: { n: 'Active Directory Users and Computers', s: 'AD Users & Computers', t: 'AD', c: '#6b4f9a', when: RSAT },
  gpmc: { n: 'Group Policy Management', s: 'Group Policy', t: 'GP', c: '#2f7d6d', when: RSAT },
  dns: { n: 'DNS Manager', s: 'DNS', t: 'DN', c: '#25628f', when: RSAT },
  dhcp: { n: 'DHCP', t: 'DH', c: '#8a5a1c', when: m => !!m.services.DHCPServer },
  events: { n: 'Event Viewer', t: 'EV', c: '#7a3b3b', when: () => true },
  services: { n: 'Services', t: 'SV', c: '#4b565e', when: () => true },
  printers: { n: 'Printers & Scanners', s: 'Printers', t: 'PR', c: '#56607a', when: () => true },
  explorer: { n: 'File Explorer', t: 'FE', c: '#b88a14', when: () => true },
  netconn: { n: 'Network Connections', s: 'Network', t: 'NC', c: '#1f6f8b', when: () => true },
  taskmgr: { n: 'Task Manager', t: 'TM', c: '#2d6a3e', when: () => true },
  creds: { n: 'Credential Manager', s: 'Credentials', t: 'CR', c: '#6a5b2d', when: m => m.role !== 'server' },
  datetime: { n: 'Date & Time', t: 'DT', c: '#3d4f5f', when: () => true },
  security: { n: 'Windows Security', s: 'Security', t: 'WS', c: '#1d5e9e', when: () => true },
  firewall: { n: 'Windows Defender Firewall', s: 'Firewall', t: 'FW', c: '#9a3a22', when: () => true },
  pos: { n: 'KH POS Console', s: 'POS Console', t: 'POS', c: '#e8251a', when: m => !!m.services.KHPosAgent },
  erp: { n: 'KH ERP Admin', s: 'ERP Admin', t: 'ERP', c: '#0b0d0e', when: m => !m.services.KHPosAgent },
  mail: { n: 'KH Mail Admin', s: 'Mail Admin', t: 'MA', c: '#5b2d6a', when: m => m.name.startsWith('HQ-') },
  browser: { n: 'Web Browser', s: 'Browser', t: 'WB', c: '#2a7a9a', when: () => true },
  rdp: { n: 'Remote Desktop Connection', s: 'Remote Desktop', t: 'RD', c: '#33566e', when: () => true },
  settings: { n: 'Settings', t: '⚙', c: '#3d4f5f', when: () => true },
  compmgmt: { n: 'Computer Management', s: 'Computer Mgmt', t: 'CM', c: '#5a4a3a', when: () => true },
  taskschd: { n: 'Task Scheduler', t: 'TS', c: '#4a5a3a', when: () => true },
  ps: { n: 'Windows PowerShell', s: 'PowerShell', t: '>_', c: '#012456', when: () => true }
};
const PINNED = ['explorer', 'ps', 'rdp', 'browser'];
const cur = () => X.env.machines[X.env.cur];
const G = () => { const all = X.ss.gui || (X.ss.gui = {}); return all[X.env.cur] || (all[X.env.cur] = { app: null, open: [], start: false, st: {} }); };
const st = id => { const g = G(); return g.st[id + '@' + X.env.cur] || (g.st[id + '@' + X.env.cur] = {}); };
const avail = m => Object.keys(APPS).filter(k => APPS[k].when(m));

/* ---------- actions ---------- */
function act(line, via) { const r = X.run(line, via || (APPS[G().app] || {}).n); redraw(); if (r && r.e !== undefined && r.e) X.toast(firstLine(r.e)); return r; }
function quiet(line) { return X.peek(line); }
function firstLine(t) { return String(t).split('\n').find(l => l.trim()) || ''; }
function out(r) { return r ? (r.e !== undefined ? r.e : r.out) || '' : ''; }

/* ---------- desktop shell ---------- */
function render(el, ctx) {
  X = Object.assign(ctx, { el }); const g = G(), m = cur();
  if (g.app && !avail(m).includes(g.app)) g.app = null;
  g.open = g.open.filter(a => avail(m).includes(a));
  const remote = X.env.cur !== X.env.home;
  const apps = avail(m);
  const icons = (m.role === 'server' ? ['recycle', 'srvmgr', 'aduc', 'dns', 'dhcp', 'gpmc', 'explorer', 'ps', 'rdp', 'browser'] : ['recycle', 'pos', 'explorer', 'settings', 'ps', 'rdp', 'browser', 'mail', 'erp', 'aduc', 'dns'])
    .filter(a => apps.includes(a));
  el.innerHTML = `<div class="desk ${remote ? 'remote' : ''}">
    <div class="dtop">${remote ? `<span class="rdpbar"><b>${esc(m.name)}</b> · Remote Desktop · ${esc(m.ip || '')}${m.user ? ' · signed in: ' + esc(S.NB + '\\' + m.user) : ''}${(X.env.rdpStack || []).length > 1 ? ' · via ' + esc(X.env.rdpStack.slice(1).join(' › ')) : ''}</span><button class="dbtn" id="gdisc">Disconnect</button>` : `<span><b>${esc(m.name)}</b> · ${X.env.cur === X.sc.start ? 'your session' : 'console'} · ${esc(m.os)}</span>`}</div>
    <div class="dbody">
      <div class="dicons">${icons.map(a => iconHtml(a)).join('')}</div>
      ${g.app ? windowHtml(g.app) : `<div class="dwall"><div class="wm">${esc(m.name)}</div><div class="small">${esc(m.os)} · ${esc(m.ip || 'no IP address')}${m.role === 'server' ? ' · Windows Server' : ''}</div><p class="small">Open a tool from the desktop or the Start menu. Every change you make in a tool also appears as a PowerShell command in the PowerShell window.</p></div>`}
      ${g.start ? startHtml(apps) : ''}
    </div>
    <div class="dtask ${new Set(PINNED.concat(g.open)).size > 5 ? 'compact' : ''}"><button class="dstart" id="gstart" aria-expanded="${g.start}" aria-label="Start"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M0 0h8v8H0zM10 0h8v8h-8zM0 10h8v8H0zM10 10h8v8h-8z" fill="currentColor"/></svg></button>
      ${[...new Set(PINNED.filter(a => apps.includes(a)).concat(g.open))].map(a => `<button class="dtb ${g.app === a ? 'on' : ''} ${g.open.includes(a) ? 'run' : ''}" data-app="${a}" title="${esc(APPS[a].n)}"><span class="ti" style="background:${APPS[a].c}">${esc(APPS[a].t)}</span><span class="tl">${esc(APPS[a].s || APPS[a].n)}</span></button>`).join('')}
      <span class="dclock">${esc(m.name)}<br>${clock(m)}</span></div>
  </div>`;
  el.querySelectorAll('[data-app]').forEach(b => b.onclick = () => openApp(b.dataset.app));
  el.querySelector('#gstart').onclick = () => { g.start = !g.start; redraw(); };
  const d = el.querySelector('#gdisc'); if (d) d.onclick = () => { act('exit', 'Remote Desktop: Disconnect'); X.toast('Disconnected. Back on ' + X.env.cur + '.'); };
  const cl = el.querySelector('#gclose'); if (cl) cl.onclick = () => { g.open = g.open.filter(a => a !== g.app); g.app = null; redraw(); };
  const mn = el.querySelector('#gmin'); if (mn) mn.onclick = () => { g.app = null; redraw(); };
  const sf = el.querySelector('#gsfind'); if (sf) { sf.focus(); sf.oninput = () => { const v = lc(sf.value); el.querySelectorAll('.smenu [data-app]').forEach(b => { b.hidden = v && !lc(b.textContent).includes(v); }); }; }
  if (g.app) { const body = el.querySelector('.wbody'); APPS[g.app].bind && APPS[g.app].bind(body); if (g.scroll) { body.scrollTop = g.scroll; g.scroll = 0; } if (g.focus) { g.focus = false; const pr = body.querySelector('.props'); if (pr) pr.scrollIntoView({ block: 'nearest' }); } }
}
function clock(m) { const d = m.clockBad ? '01/01/2019' : '05/12/2026'; const t = m.clockBad ? '08:14' : '10:' + (31 + (m.clockSkew || 0)); return esc(t + ' ' + d); }
function iconHtml(a) { return `<button class="dicon" data-app="${a}"><span class="ti big" style="background:${APPS[a].c}">${esc(APPS[a].t)}</span><span>${esc(APPS[a].s || APPS[a].n)}</span></button>`; }
function startHtml(apps) {
  const groups = [['Windows Administrative Tools', ['srvmgr', 'aduc', 'adtrusts', 'schema', 'dssite', 'adsiedit', 'compmgmt', 'dhcp', 'dns', 'events', 'gpmc', 'services', 'taskschd', 'taskmgr']], ['Settings & system', ['settings', 'sysprops', 'netconn', 'printers', 'datetime', 'security', 'firewall', 'creds', 'explorer']], ['Karak House', ['pos', 'erp', 'mail', 'vpn']], ['Accessories', ['rdp', 'browser', 'ps']]];
  return `<div class="smenu" role="menu"><input id="gsfind" placeholder="Type to search apps" aria-label="Search apps">${groups.map(([h, l]) => { const x = l.filter(a => apps.includes(a)); return x.length ? `<div class="sg"><h4>${h}</h4>${x.map(a => `<button data-app="${a}" role="menuitem"><span class="ti" style="background:${APPS[a].c}">${esc(APPS[a].t)}</span>${esc(APPS[a].n)}</button>`).join('')}</div>` : ''; }).join('')}</div>`;
}
function windowHtml(a) {
  let body; try { body = APPS[a].view(); } catch (e) { body = `<p class="neg">This tool hit an error: ${esc(e.message)}</p>`; }
  return `<div class="win" role="region" aria-label="${esc(APPS[a].n)}"><div class="wtitle"><span class="ti" style="background:${APPS[a].c}">${esc(APPS[a].t)}</span><b>${esc(APPS[a].n)}</b><span class="wm2">${esc(X.env.cur)}</span>
    <button class="wbtn" id="gmin" aria-label="Minimise">–</button><button class="wbtn x" id="gclose" aria-label="Close">×</button></div><div class="wbody">${body}</div></div>`;
}
function openApp(a) { const g = G(); g.start = false; if (!g.open.includes(a)) g.open.push(a); g.app = a; if (APPS[a].onopen) APPS[a].onopen(); redraw(); }
function redraw() { if (!X || !X.el.isConnected) return; const b = X.el.querySelector('.wbody'); if (b) G().scroll = b.scrollTop; render(X.el, X); }
const on = (root, sel, ev, fn) => root.querySelectorAll(sel).forEach(e => e[ev] = fn.bind(null, e));
const val = (root, sel) => { const e = root.querySelector(sel); return e ? e.value.trim() : ''; };
function tabs(id, list) { const s = st(id); s.tab = s.tab || list[0][0]; return `<div class="wtabs" role="tablist">${list.map(([k, n]) => `<button role="tab" data-wt="${k}" aria-selected="${s.tab === k}">${esc(n)}</button>`).join('')}</div>`; }
function bindTabs(root, id) { on(root, '[data-wt]', 'onclick', b => { st(id).tab = b.dataset.wt; redraw(); }); }
function table(head, rows, opt) { opt = opt || {}; return `<table class="wt"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${head.length}" class="small">${esc(opt.empty || '(empty)')}</td></tr>`}</tbody></table>`; }
const pre = t => `<pre class="wpre">${esc(t)}</pre>`;
const kvs = list => `<dl class="wkv">${list.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
const badge = (t, cls) => `<span class="bdg ${cls || ''}">${esc(t)}</span>`;

/* ---------- PowerShell ---------- */
APPS.ps.view = () => '<div class="psmount"></div>';
APPS.ps.bind = root => { root.classList.add('pswin'); X.term(root.querySelector('.psmount')); };

/* ---------- Remote Desktop ---------- */
APPS.rdp.view = () => {
  const s = st('rdp'), env = X.env; const f = lc(s.f || '');
  const list = Object.values(env.machines).filter(m => m.name !== X.env.cur).map(m => ({ n: m.name, ip: m.ip, u: m.user, os: m.os, role: m.role }))
    .concat(Object.values(env.ad.computers).filter(k => !env.machines[k.name]).map(k => ({ n: k.name, ip: '', u: '', os: k.os, role: '' })))
    .filter(x => !f || lc(x.n + ' ' + (x.u || '') + ' ' + (x.u ? (S.getU(env, x.u) || {}).name : '')).includes(f)).sort((a, b) => a.n.localeCompare(b.n));
  return `<div class="wform"><p>Enter the name or IP address of the computer you want to connect to.</p>
    <div class="wrow"><label style="flex:1">Computer <input id="rdpc" placeholder="e.g. GUL-LT-AKHAN or 10.0.0.30" autocomplete="off" value="${esc(s.c || '')}"></label><button class="wb pri" id="rdpgo" style="align-self:end">Connect</button></div>
    <label>User name <input value="${esc(S.NB)}\\it.tech" disabled></label></div>
    <h3 class="wh">Browse the network</h3><div class="wrow"><input id="rdpf" placeholder="Filter by computer or user name (e.g. ayesha)" value="${esc(s.f || '')}" aria-label="Filter"><button class="wb" id="rdpfg">Filter</button></div>
    ${table(['Computer', 'Signed-in user', 'Operating system', ''], list.slice(0, 80).map(x => `<tr><td>🖥 ${esc(x.n)}</td><td>${x.u ? esc((S.getU(env, x.u) || {}).name || x.u) : '<span class="small">-</span>'}</td><td>${esc(x.os || '')}</td><td><button class="wb sm" data-rdp="${esc(x.n)}">Connect</button></td></tr>`), { empty: 'No computers match.' })}
    <p class="small">PowerShell equivalent: mstsc /v:&lt;computer&gt;. You can Remote Desktop again from inside a remote session; Disconnect goes back one hop.</p>`;
};
APPS.rdp.bind = root => {
  const s = st('rdp');
  const go = c => { if (!c) return; s.c = ''; const r = X.run('mstsc /v:' + c, 'Remote Desktop Connection'); if (r && r.e) { X.toast(firstLine(r.e)); s.c = c; redraw(); return; } X.note('Enter-PSSession ' + X.env.cur); X.toast('Connected to ' + X.env.cur + '.'); redraw(); };
  root.querySelector('#rdpgo').onclick = () => go(val(root, '#rdpc')); root.querySelector('#rdpc').onkeydown = e => { if (e.key === 'Enter') go(val(root, '#rdpc')); };
  const fl = () => { s.f = val(root, '#rdpf'); redraw(); }; root.querySelector('#rdpfg').onclick = fl; root.querySelector('#rdpf').onkeydown = e => { if (e.key === 'Enter') fl(); };
  on(root, '[data-rdp]', 'onclick', b => go(b.dataset.rdp));
};


/* ---------- Server Manager ---------- */
APPS.srvmgr.view = () => {
  const m = cur(), s = st('srvmgr'); const roles = [];
  if (m.services.NTDS) roles.push('AD DS'); if (m.services.DNS && !m.services.DNS.decoy) roles.push('DNS'); if (m.services.DHCPServer) roles.push('DHCP'); roles.push('File and Storage Services');
  if (m.services.MSSQLSERVER) roles.push('SQL Server'); if (Object.keys(m.services).some(k => /^(ErpSyncAgent|KHReportSvc|KHPriceSync)$/.test(k))) roles.push('Karak House app services');
  const bad = Object.values(m.services).filter(x => x.start === 'Automatic' && x.status !== 'Running');
  const errs = ['System', 'Application'].reduce((n, l) => n + m.events[l].filter(e => e.type === 'Error').length, 0);
  s.page = s.page || 'dash';
  const tools = ['aduc', 'adtrusts', 'schema', 'dssite', 'adsiedit', 'compmgmt', 'dhcp', 'dns', 'events', 'gpmc', 'services', 'taskschd', 'firewall', 'datetime'].filter(a => APPS[a] && APPS[a].when(m));
  const extra = ['Component Services', 'Computer Management', 'Defragment and Optimize Drives', 'Disk Cleanup', 'iSCSI Initiator', 'Performance Monitor', 'Registry Editor', 'Resource Monitor', 'System Configuration', 'System Information', 'Windows Server Backup'];
  const menu = s.menu === 'tools' ? `<div class="mdrop">${tools.map(a => `<button data-open="${a}">${esc(APPS[a].n)}</button>`).join('')}${extra.filter(x => x !== 'Computer Management').map(x => `<button data-na="${esc(x)}">${esc(x)}</button>`).join('')}</div>`
    : s.menu === 'manage' ? `<div class="mdrop" style="right:120px">${['Add Roles and Features', 'Remove Roles and Features', 'Add Servers', 'Create Server Group', 'Server Manager Properties'].map(x => `<button data-na="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : '';
  let body = '';
  if (s.page === 'dash') body = `<div class="smwel"><h3>WELCOME TO SERVER MANAGER</h3><ol><li>Configure this local server</li><li>Add roles and features</li><li>Add other servers to manage</li><li>Create a server group</li><li>Connect this server to cloud services</li></ol></div>
    <h3 class="wh">Roles and server groups</h3><div class="tiles">${roles.map(r => `<div class="tile">${esc(r)}<br><small>Manageability · Events · Services${r === 'DNS' && bad.some(x => x.name === 'DNS') || r === 'DHCP' && bad.some(x => x.name === 'DHCPServer') ? ' <b style="color:#ffb4ae">(1 stopped)</b>' : ''}</small></div>`).join('')}<div class="tile">Local Server<br><small>${bad.length ? '<b style="color:#ffb4ae">' + bad.length + ' services stopped</b>' : 'Services OK'} · ${errs} errors</small></div></div>`;
  if (s.page === 'local') body = `<h3 class="wh">PROPERTIES For ${esc(m.name)}</h3>${kvs([['Computer name', esc(m.name)], ['Domain', esc(S.DOMAIN)], ['Windows Defender Firewall', 'Domain: On'], ['Remote management', 'Enabled'], ['Remote Desktop', 'Enabled'], ['NIC Teaming', 'Disabled'], ['Ethernet', esc(m.ip || 'no address') + (m.dhcp ? ', IPv6 enabled (DHCP)' : ' (static)')], ['Operating system version', esc(m.os)], ['Last installed updates', 'Today at 03:10'], ['Windows Update', 'Download updates only, using Windows Update'], ['Time zone', '(UTC+05:00) Islamabad, Karachi'], ['Processors', 'Intel(R) Xeon(R) Silver 4310 CPU @ 2.10GHz'], ['Installed memory (RAM)', '32 GB'], ['Total disk space', '930.9 GB']])}
    <h3 class="wh">SERVICES</h3>${table(['Server Name', 'Display Name', 'Service Name', 'Status', 'Start Type'], bad.map(x => `<tr><td>${esc(m.name)}</td><td>${esc(x.display)}</td><td>${esc(x.name)}</td><td>${badge(x.status, 'red')}</td><td>${esc(x.start)}</td></tr>`), { empty: 'All automatic services are running.' })}
    <h3 class="wh">EVENTS</h3>${table(['Server Name', 'ID', 'Severity', 'Source', 'Log', 'Date and Time'], ['System', 'Application'].flatMap(l => m.events[l].filter(e => e.type === 'Error' || e.type === 'Warning').map(e => `<tr><td>${esc(m.name)}</td><td>${esc(e.id)}</td><td>${esc(e.type)}</td><td>${esc(e.source)}</td><td>${l}</td><td>${esc(e.time)}</td></tr>`)).slice(0, 12), { empty: 'No errors or warnings.' })}`;
  if (s.page === 'all') body = table(['Server Name', 'IPv4 Address', 'Manageability', 'Last Update'], [`<tr><td>${esc(m.name)}</td><td>${esc(m.ip)}</td><td>Online - Performance counters not started</td><td>05/12/2026 10:30</td></tr>`]);
  if (s.page === 'files') body = table(['Share', 'Local Path', 'Protocol', 'Availability Type'], (m.services.LanmanServer && !m.services.LanmanServer.decoy ? ['Lahore', 'Karachi', 'North', 'Finance'].map(x => `<tr><td>${x}</td><td>D:\\Shares\\${x}</td><td>SMB</td><td>Not Clustered</td></tr>`) : []).concat(['ADMIN$', 'C$', 'IPC$'].map(x => `<tr><td>${x}</td><td>${x === 'IPC$' ? '' : 'C:\\' + (x === 'ADMIN$' ? 'Windows' : '')}</td><td>SMB</td><td>Not Clustered</td></tr>`)));
  return `<div class="smbar"><b>Server Manager › ${{ dash: 'Dashboard', local: 'Local Server', all: 'All Servers', files: 'File and Storage Services' }[s.page]}</b><span><button class="mb" data-menu="manage">Manage</button><button class="mb" data-menu="tools">Tools</button><button class="mb" data-na="View">View</button><button class="mb" data-na="Help">Help</button></span>${menu}</div>
    <div class="split"><nav class="wtree">${[['dash', 'Dashboard'], ['local', 'Local Server'], ['all', 'All Servers'], ['files', 'File and Storage Services']].map(([k, n]) => `<button data-pg="${k}" class="${s.page === k ? 'on' : ''}">${n}</button>`).join('')}${roles.filter(r => /AD DS|DNS|DHCP/.test(r)).map(r => `<button data-open="${{ 'AD DS': 'aduc', DNS: 'dns', DHCP: 'dhcp' }[r]}">${esc(r)}</button>`).join('')}</nav><div class="wmain">${body}</div></div>`;
};
APPS.srvmgr.bind = root => {
  const s = st('srvmgr');
  on(root, '[data-open]', 'onclick', b => { s.menu = null; openApp(b.dataset.open); });
  on(root, '[data-menu]', 'onclick', b => { s.menu = s.menu === b.dataset.menu ? null : b.dataset.menu; redraw(); });
  on(root, '[data-pg]', 'onclick', b => { s.page = b.dataset.pg; s.menu = null; if (s.page === 'local') quiet('Get-Service'); redraw(); });
  on(root, '[data-na]', 'onclick', b => { s.menu = null; X.toast(b.dataset.na + ' is not needed for these tickets.'); redraw(); });
};


/* ---------- Active Directory Users and Computers ---------- */
function ouLabel(dn) { return dn.split(',').filter(p => /^OU=|^CN=/i.test(p)).map(p => p.slice(3)).reverse().join(' › '); }
const BUILTIN = [['Administrator', 'User', 'Built-in account for administering the computer/domain'], ['Guest', 'User', 'Built-in account for guest access (disabled)'], ['krbtgt', 'User', 'Key Distribution Center Service Account'],
  ['Domain Admins', 'Security Group - Global', 'Designated administrators of the domain'], ['Domain Users', 'Security Group - Global', 'All domain users'], ['Domain Computers', 'Security Group - Global', 'All workstations and servers joined to the domain'],
  ['Domain Controllers', 'Security Group - Global', 'All domain controllers in the domain'], ['Enterprise Admins', 'Security Group - Universal', 'Designated administrators of the enterprise'], ['Schema Admins', 'Security Group - Universal', 'Designated administrators of the schema'],
  ['Group Policy Creator Owners', 'Security Group - Global', 'Members in this group can modify group policy for the domain'], ['Protected Users', 'Security Group - Global', 'Members of this group are afforded additional protections'], ['DnsAdmins', 'Security Group - Domain Local', 'DNS Administrators Group'], ['Cert Publishers', 'Security Group - Domain Local', 'Members of this group are permitted to publish certificates']];
const ADROOT = () => S.BASEDN;
function adChildren(dn) { const env = X.env; const d = lc(dn); return env.ad.ous.filter(o => lc(o).endsWith(',' + d) && o.split(',').length === dn.split(',').length + 1).sort((a, b) => a.localeCompare(b)); }
function adContents(dn) {
  const env = X.env, d = ',' + lc(dn);
  const users = Object.values(env.ad.users).filter(u => lc(u.dn).endsWith(d) && lc(u.dn).split(',').length === lc(dn).split(',').length + 1);
  const comps = Object.values(env.ad.computers).filter(k => lc(k.ou) === lc(dn));
  const groups = Object.values(env.ad.groups).filter(g => g.dn && lc(g.dn.split(',').slice(1).join(',')) === lc(dn));
  return { users, comps, groups };
}
/* which domain controller the console is bound to (like the real one: the DC the computer locates, or the one picked in Change Domain Controller) */
const dcOnline = n => { const env = X.env, m = env.machines[n]; if (!m || m.up === false) return false; if (env.dc && env.dc.active) { if (!S.dcUp(env, n)) return false; } else if (!m.services.NTDS) return false; return !!S.reach(env, cur(), m.ip).ok; };
const dcList = () => { const env = X.env; return env.dc && env.dc.active ? Object.keys(env.dc.dcs) : ['HQ-DC01', 'HQ-DC02'].filter(n => env.machines[n]); };
const dcSite = n => { const env = X.env; return (env.dc && env.dc.dcs && env.dc.dcs[n] && env.dc.dcs[n].site) || 'Lahore-HQ'; };
function adDc(s) {
  const env = X.env; if (cur().workgroup) return null;
  if (s && s.dc) return dcOnline(s.dc) ? s.dc : null;
  if (env.dc && env.dc.active && S.dcLocate) return S.dcLocate(env, cur()).dc || null;
  return 'HQ-DC01';
}
const adSrv = s => (s && s.dc ? ' -Server ' + s.dc : '');
/* an account created on one DC is only listed by DCs that have received that change */
const adSeen = (dc, u) => { const env = X.env; if (!env.dc || !env.dc.active || !S.dcLatest || !dc) return true; const cr = S.dcLatest(env, 'create', u.sam); return !cr || S.dcHas(env, dc, cr); };
const fsmoOf = r => { const f = (X.env.dc && X.env.dc.fsmo) || {}; return f[r] || 'HQ-DC01'; };
function dcPicker(s, cur0, id) {
  return `<fieldset class="wfs"><legend>Change Directory Server</legend><p class="small">Current Directory Server: ${esc(cur0 ? cur0 + '.' + S.DOMAIN : '(none)')}</p><label class="chk"><input type="radio" checked disabled> This Domain Controller or AD LDS instance</label>
    ${table(['Name', 'Site', 'DC Type', 'DC Version', 'Status'], dcList().map(n => { const on = dcOnline(n); return `<tr class="sel ${s.pick === n ? 'on' : ''}" data-dcpick="${esc(n)}"><td>${esc(n + '.' + S.DOMAIN)}</td><td>${esc(dcSite(n))}</td><td>GC</td><td>Windows Server 2022</td><td>${on ? 'Online' : '<b class="neg">Unavailable</b>'}</td></tr>`; }), { empty: 'No domain controllers found.' })}
    <div class="wrow"><button class="wb pri" id="${id}ok">OK</button><button class="wb" id="${id}no">Cancel</button></div></fieldset>`;
}
function opsMasters(s, dc) {
  const R3 = [['rid', 'RID', 'RIDMaster', 'The operations master manages the allocation of RID pools to other Domain Controllers. Only one server in the domain performs this role.'], ['pdc', 'PDC', 'PDCEmulator', 'The operations master emulates the functions of a primary domain controller (PDC) for pre-Windows 2000 clients. It is also the time source and the place password changes go first.'], ['infra', 'Infrastructure', 'InfrastructureMaster', 'The infrastructure master ensures that cross-domain object references are correctly handled. Only one server in the domain performs this role.']];
  const t = R3.find(x => x[0] === s.ops) || R3[0];
  return `<fieldset class="wfs"><legend>Operations Masters</legend><div class="wtabs">${R3.map(x => `<button data-opst="${x[0]}" aria-selected="${x[0] === t[0]}">${x[1]}</button>`).join('')}</div><p class="small">${esc(t[3])}</p>
    ${kvs([['Operations master', esc(fsmoOf(t[0]) + '.' + S.DOMAIN)], ['To transfer the operations master role to the following computer, click Change', esc((dc || '?') + '.' + S.DOMAIN)]])}
    <div class="wrow"><button class="wb" data-opschg="${t[2]}" ${dc && dc !== fsmoOf(t[0]) ? '' : 'disabled'}>Change…</button><button class="wb" id="adopsclose">Close</button></div><p class="small">To move a role to another DC, first use Change Domain Controller to connect to that DC. A role can only be transferred while its current holder is online (seizing needs ntdsutil or -Force).</p></fieldset>`;
}
APPS.aduc.view = () => {
  const s = st('aduc'), env = X.env, ad = env.ad, base = ADROOT();
  s.open = s.open || { [base]: true, [S.ROOT]: true };
  s.node = s.node || S.ROOT;
  const tops = [['CN=Builtin,' + base, 'Builtin'], ['CN=Computers,' + base, 'Computers'], ['OU=Domain Controllers,' + base, 'Domain Controllers'], ['CN=ForeignSecurityPrincipals,' + base, 'ForeignSecurityPrincipals'], [S.ROOT, 'Karak House'], ['CN=Managed Service Accounts,' + base, 'Managed Service Accounts'], ['CN=Users,' + base, 'Users']];
  const nodeBtn = (dn, label, depth, kids) => `<button class="${s.node === dn && !s.find ? 'on' : ''}" data-node="${esc(dn)}" style="padding-left:${8 + depth * 14}px">${kids ? `<span class="tw" data-tw="${esc(dn)}">${s.open[dn] ? '▾' : '▸'}</span>` : '<span class="tw"></span>'}${/^CN=/.test(dn) ? '📁' : '📂'} ${esc(label)}</button>`;
  const branch = (dn, depth) => { const kids = adChildren(dn); let h = nodeBtn(dn, dn.split(',')[0].slice(3), depth, kids.length); if (s.open[dn]) kids.forEach(k => { h += branch(k, depth + 1); }); return h; };
  let tree = `<button class="${s.node === 'q:' ? 'on' : ''}" data-node="q:"><span class="tw"></span>📁 Saved Queries</button><button data-node="q:locked" class="${s.node === 'q:locked' ? 'on' : ''}" style="padding-left:30px">🔎 Locked-out users</button><button data-node="q:disabled" class="${s.node === 'q:disabled' ? 'on' : ''}" style="padding-left:30px">🔎 Disabled accounts</button>`;
  tree += nodeBtn(base, S.DOMAIN, 0, 1);
  if (s.open[base]) tops.forEach(([dn, n]) => { tree += dn === S.ROOT ? branch(dn, 1) : nodeBtn(dn, n, 1, 0); });
  const uRow = u => `<tr class="sel ${s.sel === 'u:' + u.sam ? 'on' : ''}" data-sel="u:${esc(u.sam)}"><td>👤 ${esc(u.name)}</td><td>User</td><td>${esc(u.desc || u.title || '')}</td><td>${u.locked ? badge('Locked out', 'red') : ''}${!u.enabled ? badge('Disabled', 'grey') : ''}${u.pwdExpired ? badge('Password expired', 'amber') : ''}${u.expired ? badge('Account expired', 'amber') : ''}</td>${s.find ? `<td class="small">${esc(ouLabel(u.dn.split(',').slice(1).join(',')).replace(/ › /g, '/'))}</td>` : ''}</tr>`;
  const cRow = k => `<tr class="sel ${s.sel === 'c:' + k.name ? 'on' : ''}" data-sel="c:${esc(k.name)}"><td>🖥 ${esc(k.name)}</td><td>Computer</td><td>${esc(k.desc || k.os || '')}</td><td>${k.enabled ? '' : badge('Disabled', 'grey')}</td>${s.find ? `<td class="small">${esc(ouLabel(k.ou).replace(/ › /g, '/'))}</td>` : ''}</tr>`;
  const gRow = g => `<tr class="sel ${s.sel === 'g:' + g.name ? 'on' : ''}" data-sel="g:${esc(g.name)}"><td>👥 ${esc(g.name)}</td><td>Security Group - ${esc(g.scope || 'Global')}</td><td>${esc(g.desc || '')}</td><td></td>${s.find ? '<td class="small">Karak House/Head Office/Groups</td>' : ''}</tr>`;
  const oRow = dn => `<tr class="sel" data-node="${esc(dn)}"><td>📂 ${esc(dn.split(',')[0].slice(3))}</td><td>Organizational Unit</td><td></td><td></td></tr>`;
  const bRow = ([n, t, d]) => `<tr><td>${/Group/.test(t) ? '👥' : '👤'} ${esc(n)}</td><td>${esc(t)}</td><td>${esc(d)}</td><td>${n === 'Guest' ? badge('Disabled', 'grey') : ''}</td></tr>`;
  let rows = [], title = '';
  const dc = adDc(s);
  const users = Object.values(ad.users).filter(u => adSeen(dc, u));
  if (s.find) {
    const f = lc(s.find), ty = s.ftype || 'ucg';
    title = 'Find: ' + ({ ucg: 'Users, Contacts, and Groups', c: 'Computers', ou: 'Organizational Units' }[ty]) + ' named "' + s.find + '" in ' + S.DOMAIN;
    if (ty === 'ucg') rows = users.filter(u => lc(u.name + ' ' + u.sam + ' ' + (u.title || '')).includes(f)).map(uRow).concat(Object.values(ad.groups).filter(g => lc(g.name).includes(f)).map(gRow));
    if (ty === 'c') rows = Object.values(ad.computers).filter(k => lc(k.name + ' ' + (k.desc || '')).includes(f)).map(cRow);
    if (ty === 'ou') rows = ad.ous.filter(o => lc(o.split(',')[0]).includes(f)).map(oRow);
  } else if (s.node === 'q:') { title = 'Saved Queries'; rows = ['Locked-out users', 'Disabled accounts'].map(n => `<tr><td>🔎 ${n}</td><td>Saved query</td><td></td><td></td></tr>`); }
  else if (s.node === 'q:locked') { title = 'Locked-out users'; rows = users.filter(u => u.locked).map(uRow); }
  else if (s.node === 'q:disabled') { title = 'Disabled accounts'; rows = users.filter(u => !u.enabled).map(uRow); }
  else if (s.node === 'CN=Users,' + base) { title = 'Users'; rows = BUILTIN.map(bRow).concat(users.filter(u => lc(u.dn).endsWith(',cn=users,' + lc(base))).map(uRow)); }
  else if (s.node === 'CN=Builtin,' + base) { title = 'Builtin'; rows = [['Account Operators', 'Security Group - Domain Local', 'Members can administer domain user and group accounts'], ['Administrators', 'Security Group - Domain Local', 'Administrators have complete and unrestricted access'], ['Backup Operators', 'Security Group - Domain Local', 'Backup Operators can override security restrictions for backing up files'], ['Print Operators', 'Security Group - Domain Local', 'Members can administer printers installed on domain controllers'], ['Remote Desktop Users', 'Security Group - Domain Local', 'Members are granted the right to logon remotely'], ['Server Operators', 'Security Group - Domain Local', 'Members can administer domain servers'], ['Users', 'Security Group - Domain Local', 'Users are prevented from making accidental or intentional system-wide changes']].map(bRow); }
  else if (s.node === base) { title = S.DOMAIN; rows = tops.map(([dn, n]) => `<tr class="sel" data-node="${esc(dn)}"><td>${/^CN=/.test(dn) ? '📁' : '📂'} ${esc(n)}</td><td>${/^CN=/.test(dn) ? 'Container' : 'Organizational Unit'}</td><td>${{ Builtin: '', Computers: 'Default container for upgraded computer accounts', 'Domain Controllers': 'Default container for domain controllers', Users: 'Default container for upgraded user accounts', 'Karak House': 'Company directory' }[n] || ''}</td><td></td></tr>`); }
  else { title = ouLabel(s.node).replace(/ › /g, ' / ') || s.node; const c = adContents(s.node); c.users = c.users.filter(u => adSeen(dc, u)); rows = adChildren(s.node).map(oRow).concat(c.users.sort((a, b) => a.name.localeCompare(b.name)).map(uRow), c.groups.map(gRow), c.comps.sort((a, b) => a.name.localeCompare(b.name)).map(cRow)); }
  const sel = s.sel;
  return `<div class="smbar"><span><button class="mb" data-na="File">File</button><button class="mb" data-act="menu">Action</button><button class="mb" data-na="View">View</button><button class="mb" data-na="Help">Help</button></span>
    <span class="tb">${sel && sel[0] === 'u' ? '<button class="wb sm" data-tool="reset">Reset Password…</button><button class="wb sm" data-tool="toggle">Enable/Disable</button><button class="wb sm" data-tool="addg">Add to a group…</button><button class="wb sm" data-tool="moveu">Move…</button>' : ''}${sel && sel[0] === 'c' ? '<button class="wb sm" data-tool="move">Move…</button>' + (isDcObj(sel.slice(2)) ? '<button class="wb sm" data-tool="delc">Delete</button>' : '') : ''}<button class="wb sm" data-tool="find">🔍 Find…</button><button class="wb sm" data-tool="chdc">Change Domain Controller…</button></span></div>
    ${s.menu ? `<div class="mdrop">${['New › User', 'New › Group', 'New › Organizational Unit'].map(x => `<button data-na="${esc(x)}">${esc(x)}</button>`).join('')}<button data-tool="find">Find…</button><button data-na="Change Domain…">Change Domain…</button><button data-tool="chdc">Change Domain Controller…</button><button data-na="Raise domain functional level…">Raise domain functional level…</button><button data-tool="ops">Operations Masters…</button><button data-tool="refresh">Refresh</button><button data-na="Export List…">Export List…</button></div>` : ''}
    <div class="split"><nav class="wtree adtree" aria-label="Directory"><span class="small" style="padding:2px 8px">Active Directory Users and Computers [${esc(dc ? dc + '.' + S.DOMAIN : 'not connected')}]</span>${tree}</nav>
    <div class="wmain">${s.chdc ? dcPicker(s, dc, 'adchdc') : ''}${s.ops ? opsMasters(s, dc) : ''}${!dc ? `<div class="werr"><h3>Naming information cannot be located</h3><p>${cur().workgroup ? 'This computer is not joined to a domain.' : s.dc ? 'The server ' + esc(s.dc) + ' is not operational. (It is down, or this computer cannot reach it.)' : 'The specified domain either does not exist or could not be contacted. (No domain controller answered for ' + esc(S.DOMAIN) + ' from ' + esc(cur().name) + '.)'}</p><p class="small">Use Change Domain Controller to pick a DC that is online, or check this computer's network and DNS settings.</p></div>` : ''}${s.findOpen ? `<fieldset class="wfs"><legend>Find Users, Contacts, and Groups</legend><div class="wrow"><label>Find: <select id="adftype"><option value="ucg" ${s.ftype !== 'c' && s.ftype !== 'ou' ? 'selected' : ''}>Users, Contacts, and Groups</option><option value="c" ${s.ftype === 'c' ? 'selected' : ''}>Computers</option><option value="ou" ${s.ftype === 'ou' ? 'selected' : ''}>Organizational Units</option></select></label><label>In: <select disabled><option>${esc(S.DOMAIN)}</option></select></label></div><div class="wrow"><label style="flex:1">Name: <input id="adfind" value="${esc(s.find || '')}" placeholder="e.g. Ayesha, akhan, GUL-POS"></label><button class="wb pri" id="adgo">Find Now</button><button class="wb" id="adclr">Clear All</button></div></fieldset>` : ''}
    <p class="small">${esc(title)} · ${rows.length} object(s)</p>
    ${table(['Name', 'Type', 'Description', ''].concat(s.find ? ['In Folder'] : []), rows, { empty: 'There are no items to show in this view.' })}
    ${s.sel ? adProps(s) : ''}</div></div>`;
};
/* ---------- Windows dialogs save like the real ones: nothing changes until Apply or OK; Cancel throws the changes away ---------- */
const PD = {};
const pdm = k => PD[k] || (PD[k] = {});
const pv = (k, n, d) => (pdm(k)[n] ? pdm(k)[n].v : d);
function pset(k, n, v, cur, cmd, app, err) { if (v === cur && !err) delete pdm(k)[n]; else pdm(k)[n] = { v, cmd, app, err }; }
function dlgBar(k) { const n = Object.keys(pdm(k)).length; return `<div class="dlgbar"><span class="small dirtymsg">${n ? n + ' change' + (n > 1 ? 's' : '') + ' not applied yet' : ''}</span><button class="wb pri" id="${k.replace(/\W/g, '_')}-ok">OK</button><button class="wb" id="${k.replace(/\W/g, '_')}-cancel">Cancel</button><button class="wb" id="${k.replace(/\W/g, '_')}-apply" ${n ? '' : 'disabled'}>Apply</button></div>`; }
function dlgCommit(k) {
  const list = Object.values(pdm(k)); const bad = list.find(x => x.err); if (bad) { X.toast(bad.err); return false; }
  for (const x of list) { if (!x.cmd) continue; const r = X.run(x.cmd, x.app); if (r && r.e) { X.toast(firstLine(r.e)); delete PD[k]; redraw(); return false; } }
  delete PD[k]; return true;
}
function dlgBind(root, k, close) {
  const id = k.replace(/\W/g, '_'); const g = s => root.querySelector('#' + id + '-' + s);
  if (g('apply')) g('apply').onclick = () => { if (dlgCommit(k)) X.toast('Changes applied.'); redraw(); };
  if (g('ok')) g('ok').onclick = () => { if (dlgCommit(k)) { close && close(); } redraw(); };
  if (g('cancel')) g('cancel').onclick = () => { const n = Object.keys(pdm(k)).length; delete PD[k]; close && close(); if (n) X.toast('Changes discarded.'); redraw(); };
}
function adProps(s) {
  const env = X.env, [type, id] = [s.sel.slice(0, 1), s.sel.slice(2)];
  if (type === 'u') {
    const u = S.getU(env, id); if (!u || !adSeen(adDc(s), u)) return ''; s.ptab = s.ptab || 'general';
    const groups = S.groupsOf(env, u.sam);
    const K = 'adu:' + u.sam;
    const allG = Object.values(env.ad.groups).map(g => g.name).filter(g => !groups.includes(g) && !pdm(K)['g+' + g]);
    const first = u.name.split(' ')[0], last = u.name.split(' ').slice(1).join(' ');
    let body = '';
    if (s.ptab === 'general') body = `<div class="wgrid"><label>First name <input value="${esc(first)}" disabled></label><label>Last name <input value="${esc(last)}" disabled></label><label>Display name <input value="${esc(u.name)}" disabled></label><label>Description <input value="${esc(u.desc || u.title || '')}" disabled></label><label>Office <input value="${esc(u.office || '')}" disabled></label><label>Telephone number <input value="${esc(u.phone || '')}" disabled></label><label>E-mail <input value="${esc(u.mail || '')}" disabled></label><label>Web page <input disabled></label></div>`;
    if (s.ptab === 'account') body = `<div class="wgrid"><label>User logon name <input value="${esc(u.sam)}@${esc(S.DOMAIN)}" disabled></label><label>User logon name (pre-Windows 2000) <input value="${esc(S.NB)}\\${esc(u.sam)}" disabled></label></div>
      <div class="wrow"><button class="wb" data-na="Logon Hours">Logon Hours…</button><button class="wb" data-na="Log On To">Log On To…</button></div>
      <label class="chk"><input type="checkbox" id="adunlockchk" ${u.locked ? '' : 'disabled'} ${pv(K, 'unlock', false) ? 'checked' : ''}> Unlock account.${u.locked ? ' <b class="neg">This account is currently locked out on this Active Directory Domain Controller.</b>' : ''}</label>
      <fieldset class="wfs"><legend>Account options</legend>
        <label class="chk"><input type="checkbox" data-opt="ChangePasswordAtLogon" ${pv(K, 'ChangePasswordAtLogon', !!u.mustChange) ? 'checked' : ''}> User must change password at next logon</label>
        <label class="chk"><input type="checkbox" disabled> User cannot change password</label>
        <label class="chk"><input type="checkbox" data-opt="PasswordNeverExpires" ${pv(K, 'PasswordNeverExpires', !!u.neverExpires) ? 'checked' : ''}> Password never expires</label>
        <label class="chk"><input type="checkbox" disabled> Store password using reversible encryption</label>
        <label class="chk"><input type="checkbox" id="addisabled" ${pv(K, 'dis', !u.enabled) ? 'checked' : ''}> Account is disabled</label>
        <label class="chk"><input type="checkbox" disabled> Smart card is required for interactive logon</label>
        <label class="chk"><input type="checkbox" disabled> Account is sensitive and cannot be delegated</label>
        <label class="chk"><input type="checkbox" disabled> Do not require Kerberos preauthentication</label></fieldset>
      <fieldset class="wfs"><legend>Account expires</legend><label class="chk"><input type="radio" name="adexpm" value="never" ${(pv(K, 'exp', u.expires || '') ? '' : 'checked')}> Never</label><label class="chk"><input type="radio" name="adexpm" value="end" ${(pv(K, 'exp', u.expires || '') ? 'checked' : '')}> End of: <input id="adexp" placeholder="dd/mm/yyyy" value="${esc(pv(K, 'exp', u.expires || '') === '-' ? '' : pv(K, 'exp', u.expires || ''))}" aria-label="Expiry date"></label>${u.expired ? badge('Expired', 'amber') : ''}</fieldset>
      <p class="small">Password last set ${esc(u.pwdLast)}${u.pwdExpired ? ' · <b class="neg">password expired</b>' : ''} · bad logon count ${esc(u.bad || 0)}</p>
      `;
    const padd = Object.keys(pdm(K)).filter(x => x.startsWith('g+')).map(x => x.slice(2)), prm = Object.keys(pdm(K)).filter(x => x.startsWith('g-')).map(x => x.slice(2));
    if (s.ptab === 'member') body = `${table(['Name', 'Active Directory Domain Services Folder', ''], groups.concat(padd).map(g => `<tr class="${prm.includes(g) ? 'dim' : ''}"><td>${esc(g)}${padd.includes(g) ? ' <i class="small">(added, press Apply)</i>' : prm.includes(g) ? ' <i class="small">(removed, press Apply)</i>' : ''}</td><td>${esc(S.DOMAIN)}/${g === 'Domain Users' ? 'Users' : 'Groups'}</td><td>${g === 'Domain Users' ? '' : `<button class="wb sm" data-rmg="${esc(g)}">${prm.includes(g) || padd.includes(g) ? 'Undo' : 'Remove'}</button>`}</td></tr>`))}
      <div class="wrow"><select id="adaddg" aria-label="Group to add"><option value="">Add… (choose a group)</option>${allG.map(g => `<option>${esc(g)}</option>`).join('')}</select><button class="wb" data-ad="addg">Add</button></div><p class="small">Primary group: Domain Users. Changes take effect at the user's next sign-in.</p>`;
    if (s.ptab === 'address') body = `<div class="wgrid"><label>Street <input value="${esc(u.street || '')}" disabled></label><label>P.O. Box <input disabled></label><label>City <input value="${esc(u.city || '')}" disabled></label><label>State/province <input value="${esc({ Lahore: 'Punjab', Rawalpindi: 'Punjab', Karachi: 'Sindh', Islamabad: 'Islamabad Capital Territory' }[u.city] || '')}" disabled></label><label>Zip/Postal Code <input value="${esc({ Lahore: '54660', Karachi: '75500', Islamabad: '44000', Rawalpindi: '46000' }[u.city] || '')}" disabled></label><label>Country/region <input value="Pakistan" disabled></label></div>`;
    if (s.ptab === 'profile') body = `<fieldset class="wfs"><legend>User profile</legend><label>Profile path <input disabled></label><label>Logon script <input value="${/Branches/.test(u.dn) ? '' : 'hq-logon.cmd'}" disabled></label></fieldset><fieldset class="wfs"><legend>Home folder</legend><label class="chk"><input type="radio" checked disabled> Local path</label><label class="chk"><input type="radio" disabled> Connect H: to \\\\HQ-FS01\\Home$\\${esc(u.sam)}</label></fieldset>`;
    if (s.ptab === 'tel') body = `<div class="wgrid"><label>Home <input disabled></label><label>Mobile <input value="${esc(u.mobile || '')}" disabled></label><label>Pager <input disabled></label><label>Fax <input disabled></label><label>IP phone <input disabled></label></div>`;
    if (s.ptab === 'org') body = `<div class="wgrid"><label>Job Title <input value="${esc(u.title || '')}" disabled></label><label>Department <input value="${esc(u.dept || '')}" disabled></label><label>Company <input value="${esc(u.company || 'Karak House')}" disabled></label><label>Manager <input value="${esc(u.manager ? ((S.getU(env, u.manager) || {}).name || u.manager) : '')}" disabled></label><label>Employee ID <input value="${esc(u.employeeID || '')}" disabled></label></div><h4>Direct reports</h4>${table(['Name', 'Title'], Object.values(env.ad.users).filter(x => x.manager === u.sam).map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.title)}</td></tr>`), { empty: 'None' })}<div></div>`;
    if (s.ptab === 'dialin') body = `<fieldset class="wfs"><legend>Network Access Permission</legend><label class="chk"><input type="radio" disabled> Allow access</label><label class="chk"><input type="radio" disabled> Deny access</label><label class="chk"><input type="radio" checked disabled> Control access through NPS Network Policy</label></fieldset>`;
    if (s.ptab === 'rc') body = `<label class="chk"><input type="checkbox" checked disabled> Enable remote control</label><label class="chk"><input type="checkbox" checked disabled> Require user's permission</label>`;
    if (s.ptab === 'reset') body = `<div class="wform"><h4>Reset Password</h4><label>New password <input type="password" id="adp1" autocomplete="new-password"></label><label>Confirm password <input type="password" id="adp2" autocomplete="new-password"></label>
      <label class="chk"><input type="checkbox" id="admust" checked> User must change password at next logon</label><p class="small">The user must log off and then log on again for the change to take effect.</p><label class="chk"><input type="checkbox" id="adunl"> Unlock the user's account</label>
      <p class="small">Account Lockout Status on this Domain Controller: ${u.locked ? '<b class="neg">Locked out</b>' : 'Unlocked'}</p>
      <div class="wrow"><button class="wb pri" data-ad="reset">OK</button><button class="wb" data-pt="general">Cancel</button></div></div>`;
    if (s.ptab === 'moveu') body = `<p>Move object into container:</p><div class="wrow"><select id="admoveu" aria-label="Move to"><option value="">Choose a container…</option>${env.ad.ous.map(o => `<option value="${esc(o)}">${esc(ouLabel(o))}</option>`).join('')}</select><button class="wb pri" data-ad="moveu">OK</button></div>`;
    const T = [['general', 'General'], ['address', 'Address'], ['account', 'Account'], ['profile', 'Profile'], ['tel', 'Telephones'], ['org', 'Organization'], ['member', 'Member Of'], ['dialin', 'Dial-in'], ['rc', 'Remote control']];
    return `<div class="props" id="aduprops"><h3 class="wh">${esc(u.name)} Properties</h3><div class="wtabs">${T.map(([k, n]) => `<button data-pt="${k}" aria-selected="${s.ptab === k}">${n}</button>`).join('')}</div>${body}${/^(reset|moveu)$/.test(s.ptab) ? '' : dlgBar(K)}</div>`;
  }
  if (type === 'c') {
    const k = S.getC(env, id); if (!k) return ''; s.ptab = s.ptab || 'general';
    const T = [['general', 'General'], ['os', 'Operating System'], ['member', 'Member Of'], ['deleg', 'Delegation'], ['loc', 'Location'], ['managed', 'Managed By'], ['attr', 'Attribute Editor'], ['move', 'Move…']];
    let body = '';
    if (s.ptab === 'general') body = kvs([['Computer name (pre-Windows 2000)', esc(k.name)], ['DNS name', esc(lc(k.name) + '.' + S.DOMAIN)], ['DC Type', /Domain Controllers/.test(k.ou) ? 'GC' : 'Workstation or server'], ['Description', esc(k.desc || '')], ['Object', esc(S.DOMAIN + '/' + ouLabel(k.ou).replace(/ › /g, '/'))]]);
    if (s.ptab === 'os') body = kvs([['Name', esc(k.os || 'Windows')], ['Version', /2022/.test(k.os || '') ? '10.0 (20348)' : /2019/.test(k.os || '') ? '10.0 (17763)' : '10.0 (22631)'], ['Service pack', '']]);
    if (s.ptab === 'member') body = table(['Name'], [`<tr><td>${/Domain Controllers/.test(k.ou) ? 'Domain Controllers' : 'Domain Computers'}</td></tr>`]);
    if (s.ptab === 'deleg') body = '<label class="chk"><input type="radio" checked disabled> Do not trust this computer for delegation</label><label class="chk"><input type="radio" disabled> Trust this computer for delegation to any service (Kerberos only)</label>';
    if (s.ptab === 'loc') body = '<label>Location <input disabled></label>';
    if (s.ptab === 'managed') body = '<label>Name <input disabled></label>';
    if (s.ptab === 'move') body = `<p>Move object into container:</p><div class="wrow"><select id="admove" aria-label="Move to"><option value="">Choose a container…</option><option value="CN=Computers,${esc(S.BASEDN)}">Computers</option>${env.ad.ous.map(o => `<option value="${esc(o)}">${esc(ouLabel(o))}</option>`).join('')}</select><button class="wb pri" data-ad="move">OK</button></div>`;
    if (s.ptab === 'attr') body = `<p class="small">Attribute Editor (View › Advanced Features)</p>${table(['Attribute', 'Value'], [['cn', k.name], ['distinguishedName', 'CN=' + k.name + ',' + k.ou], ['dNSHostName', lc(k.name) + '.' + S.DOMAIN], ['operatingSystem', k.os || 'Windows'], ['pwdLastSet', k.pwdLastSet || '21/11/2026 08:14:02'], ['userAccountControl', /Domain Controllers/.test(k.ou) ? '0x82000 = (SERVER_TRUST_ACCOUNT | TRUSTED_FOR_DELEGATION)' : '0x1000 = (WORKSTATION_TRUST_ACCOUNT)'], ['whenCreated', '12/03/2024 11:20:41']].map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`))}`;
    const del = s.delc === k.name ? `<fieldset class="wfs"><legend>Deleting Domain Controller</legend><p>You are attempting to delete a Domain Controller object without running the Removal Wizard. Use this only when ${esc(k.name)} is gone for good: the roles it holds move to ${esc(adDc(s) || '?')} and its metadata is cleaned up.</p><label class="chk"><input type="checkbox" id="addelperm"> Delete this Domain Controller anyway. It is permanently offline and can no longer be removed using the removal wizard.</label><div class="wrow"><button class="wb" id="addelok">Delete</button><button class="wb" id="addelno">Cancel</button></div></fieldset>` : '';
    return `<div class="props"><h3 class="wh">${esc(k.name)} Properties</h3><div class="wtabs">${T.map(([kk, n]) => `<button data-pt="${kk}" aria-selected="${s.ptab === kk}">${n}</button>`).join('')}</div>${del}${body}</div>`;
  }
  const g = S.getG(env, id); if (!g) return '';
  return `<div class="props"><h3 class="wh">${esc(g.name)} Properties</h3><div class="wtabs"><button aria-selected="true">Members</button></div><p class="small">${esc(g.desc || '')}</p>${table(['Name', 'Active Directory Domain Services Folder'], g.members.map(x => `<tr><td>${esc((S.getU(env, x) || {}).name || x)}</td><td>${esc(S.DOMAIN)}</td></tr>`), { empty: 'No members' })}</div>`;
}
APPS.aduc.bind = root => {
  const s = st('aduc');
  on(root, '[data-tw]', 'onclick', (b, e) => { e.stopPropagation(); s.open[b.dataset.tw] = !s.open[b.dataset.tw]; redraw(); });
  on(root, '[data-node]', 'onclick', b => { const n = b.dataset.node; s.node = n; s.find = ''; s.sel = null; s.open[n] = true; let p = n; while (p.includes(',')) { p = p.split(',').slice(1).join(','); s.open[p] = true; } if (n === 'q:locked') quiet('Search-ADAccount -LockedOut'); if (n === 'q:disabled') quiet('Search-ADAccount -AccountDisabled'); if (/^OU=Domain Controllers,/i.test(n)) quiet('Get-ADDomainController -Filter *'); else if (/^OU=/.test(n)) { quiet('Get-ADUser -Filter * -SearchBase ' + q(n) + adSrv(s)); if (adContents(n).comps.length) quiet('Get-ADComputer -Filter * -SearchBase ' + q(n)); } redraw(); });
  const ft = root.querySelector('#adftype'); if (ft) ft.onchange = () => { s.ftype = ft.value; };
  const f = () => { s.find = val(root, '#adfind'); s.ftype = (root.querySelector('#adftype') || {}).value || 'ucg'; s.sel = null; if (s.find) quiet(s.ftype === 'c' ? 'Get-ADComputer -Filter "Name -like \'*' + s.find + '*\'"' : 'Get-ADUser -Filter "Name -like \'*' + s.find + '*\'"' + adSrv(s)); redraw(); };
  const fg = root.querySelector('#adgo'); if (fg) { fg.onclick = f; root.querySelector('#adfind').onkeydown = e => { if (e.key === 'Enter') f(); }; }
  const c = root.querySelector('#adclr'); if (c) c.onclick = () => { s.find = ''; redraw(); };
  on(root, '[data-act]', 'onclick', () => { s.menu = !s.menu; redraw(); });
  on(root, '[data-na]', 'onclick', b => { s.menu = false; X.toast(b.dataset.na + ' is not needed for these tickets.'); redraw(); });
  on(root, '[data-sel]', 'onclick', r => {
    s.sel = r.dataset.sel; s.ptab = 'general'; G().focus = true; const id = s.sel.slice(2);
    if (s.sel[0] === 'u') quiet('Get-ADUser ' + id + ' -Properties *' + adSrv(s)); if (s.sel[0] === 'c') quiet('Get-ADComputer ' + id + ' -Properties *'); if (s.sel[0] === 'g') quiet('Get-ADGroupMember ' + q(id));
    redraw();
  });
  on(root, '[data-tool]', 'onclick', b => {
    const t = b.dataset.tool; G().focus = true;
    if (t === 'find') { s.menu = false; s.findOpen = !s.findOpen; redraw(); return; }
    if (t === 'chdc') { s.menu = false; s.chdc = !s.chdc; s.pick = null; redraw(); return; }
    if (t === 'ops') { s.menu = false; s.ops = s.ops || 'rid'; quiet('Get-ADDomain'); redraw(); return; }
    if (t === 'refresh') { s.menu = false; redraw(); return; }
    if (t === 'delc') { s.delc = s.sel.slice(2); redraw(); return; }
    if (t === 'reset') s.ptab = 'reset'; if (t === 'addg') s.ptab = 'member'; if (t === 'move') s.ptab = 'move'; if (t === 'moveu') s.ptab = 'moveu';
    if (t === 'toggle') { const u = S.getU(X.env, s.sel.slice(2)); act((u.enabled ? 'Disable' : 'Enable') + '-ADAccount ' + u.sam, H_ADUC); return; }
    if (s.ptab === 'member') quiet('Get-ADPrincipalGroupMembership ' + s.sel.slice(2)); redraw();
  });
  on(root, '[data-pt]', 'onclick', b => { s.ptab = b.dataset.pt; if (s.ptab === 'member' && s.sel[0] === 'u') quiet('Get-ADPrincipalGroupMembership ' + s.sel.slice(2)); if (s.ptab === 'attr' && s.sel[0] === 'c') quiet('Get-ADComputer ' + s.sel.slice(2) + ' -Properties PasswordLastSet'); redraw(); });
  on(root, '[data-dcpick]', 'onclick', r => { s.pick = r.dataset.dcpick; redraw(); });
  const e1 = x => root.querySelector(x);
  if (e1('#adchdcok')) e1('#adchdcok').onclick = () => { const n = s.pick; if (!n) { X.toast('Select a domain controller first.'); return; } if (!dcOnline(n)) { X.toast('The server ' + n + ' is unavailable. Pick a DC whose status is Online.'); return; } s.dc = n; s.chdc = false; s.sel = null; X.log('ADUC connected to ' + n); X.toast('Connected to ' + n + '.'); redraw(); };
  if (e1('#adchdcno')) e1('#adchdcno').onclick = () => { s.chdc = false; redraw(); };
  on(root, '[data-opst]', 'onclick', b => { s.ops = b.dataset.opst; redraw(); });
  on(root, '[data-opschg]', 'onclick', b => { const dc = adDc(s); if (!dc) return; const r = act('Move-ADDirectoryServerOperationMasterRole -Identity ' + dc + ' -OperationMasterRole ' + b.dataset.opschg, H_ADUC); if (!(r && r.e)) X.toast('The operations master role was successfully transferred to ' + dc + '.'); });
  if (e1('#adopsclose')) e1('#adopsclose').onclick = () => { s.ops = null; redraw(); };
  if (e1('#addelno')) e1('#addelno').onclick = () => { s.delc = null; redraw(); };
  if (e1('#addelok')) e1('#addelok').onclick = () => { if (!e1('#addelperm').checked) { X.toast('Tick "permanently offline" first, or demote the DC normally.'); return; } const conn = adDc(s); const n = s.delc; if (!conn || conn === n) { X.toast('Connect to a different, online DC first (Change Domain Controller).'); return; } act('ntdsutil "metadata cleanup" connections "connect to server ' + conn + '" q "remove selected server ' + n + '" q q', H_ADUC); s.delc = null; s.sel = null; redraw(); };
  const id = s.sel ? s.sel.slice(2) : '';
  const uo = s.sel && s.sel[0] === 'u' ? S.getU(X.env, id) : null; const K = uo ? 'adu:' + uo.sam : '';
  on(root, '[data-opt]', 'onchange', b => { pset(K, b.dataset.opt, b.checked, b.dataset.opt === 'ChangePasswordAtLogon' ? !!uo.mustChange : !!uo.neverExpires, 'Set-ADUser ' + id + ' -' + b.dataset.opt + ' $' + b.checked, H_ADUC); redraw(); });
  const ulc = root.querySelector('#adunlockchk'); if (ulc) ulc.onchange = () => { pset(K, 'unlock', ulc.checked, false, 'Unlock-ADAccount ' + id, H_ADUC); redraw(); };
  const dsc = root.querySelector('#addisabled'); if (dsc) dsc.onchange = () => { pset(K, 'dis', dsc.checked, !uo.enabled, (dsc.checked ? 'Disable' : 'Enable') + '-ADAccount ' + id, H_ADUC); redraw(); };
  const expf = () => { const mode = (root.querySelector('[name=adexpm]:checked') || {}).value, d = val(root, '#adexp'); if (mode === 'never') pset(K, 'exp', '', uo.expires || '', 'Clear-ADAccountExpiration ' + id, H_ADUC); else if (!/^\d{2}\/\d{2}\/\d{4}$/.test(d)) pset(K, 'exp', d || '-', uo.expires || '', null, H_ADUC, 'Enter the account expiry date as dd/mm/yyyy.'); else pset(K, 'exp', d, uo.expires || '', 'Set-ADAccountExpiration ' + id + ' -DateTime ' + q(d), H_ADUC); redraw(); };
  on(root, '[name=adexpm]', 'onchange', expf); const exi = root.querySelector('#adexp'); if (exi) exi.onchange = expf;
  on(root, '[data-rmg]', 'onclick', b => { const g = b.dataset.rmg; if (pdm(K)['g+' + g]) delete pdm(K)['g+' + g]; else if (pdm(K)['g-' + g]) delete pdm(K)['g-' + g]; else pset(K, 'g-' + g, true, false, 'Remove-ADGroupMember ' + q(g) + ' -Members ' + id + ' -Confirm:$false', H_ADUC); redraw(); });
  if (K) dlgBind(root, K, () => { s.sel = null; });
  on(root, '[data-ad]', 'onclick', b => {
    const k = b.dataset.ad;
    if (k === 'applyacct') {
      const u = S.getU(X.env, id); const ul = root.querySelector('#adunlockchk'), dis = root.querySelector('#addisabled');
      if (ul && ul.checked && u.locked) X.run('Unlock-ADAccount ' + id, H_ADUC);
      if (dis && dis.checked === u.enabled) X.run((dis.checked ? 'Disable' : 'Enable') + '-ADAccount ' + id, H_ADUC);
      const mode = (root.querySelector('[name=adexpm]:checked') || {}).value, d = val(root, '#adexp');
      if (mode === 'never' && u.expires) X.run('Clear-ADAccountExpiration ' + id, H_ADUC);
      if (mode === 'end' && d !== u.expires) { if (!/^\d{2}\/\d{2}\/\d{4}$/.test(d)) { X.toast('Enter the date as dd/mm/yyyy.'); redraw(); return; } X.run('Set-ADAccountExpiration ' + id + ' -DateTime ' + q(d), H_ADUC); }
      X.toast('Changes applied.'); redraw();
    }
    if (k === 'addg') { const g = val(root, '#adaddg'); if (g) { pset(K, 'g+' + g, true, false, 'Add-ADGroupMember ' + q(g) + ' -Members ' + id, H_ADUC); redraw(); } }
    if (k === 'move') { const o = val(root, '#admove'); if (o) act('Move-ADObject ' + id + ' -TargetPath ' + q(o), H_ADUC); }
    if (k === 'moveu') { const o = val(root, '#admoveu'); if (o) act('Move-ADObject ' + id + ' -TargetPath ' + q(o), H_ADUC); }
    if (k === 'reset') {
      const p1 = root.querySelector('#adp1').value, p2 = root.querySelector('#adp2').value;
      if (!p1 || p1 !== p2) return X.toast('The passwords do not match.'); if (/["\s]/.test(p1)) return X.toast('Use a password without spaces or quotes here.');
      const r = X.run('Set-ADAccountPassword ' + id + ' -Reset -NewPassword ' + q(p1) + adSrv(s), H_ADUC);
      if (r && r.e) { X.toast(firstLine(r.e)); redraw(); return; }
      if (root.querySelector('#admust').checked) X.run('Set-ADUser ' + id + ' -ChangePasswordAtLogon $true', H_ADUC); if (root.querySelector('#adunl').checked) X.run('Unlock-ADAccount ' + id, H_ADUC);
      X.toast('The password for ' + id + ' has been changed.'); s.ptab = 'general'; redraw();
    }
  });
};
const H_ADUC = 'Active Directory Users and Computers';
const isDcObj = n => { const env = X.env; return !!(env.dc && env.dc.active && env.dc.dcs[n]); };


/* ---------- Group Policy Management ---------- */
APPS.gpmc.onopen = () => quiet('Get-GPO -All');
APPS.gpmc.view = () => {
  const s = st('gpmc'), gp = X.env.ad.gpos; s.sel = s.sel || gp[0].name; const g = gp.find(x => x.name === s.sel) || gp[0];
  return `<div class="split"><nav class="wtree">Group Policy Objects${gp.map(x => `<button data-gp="${esc(x.name)}" class="${x.name === g.name ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</nav>
    <div class="wmain"><h3 class="wh">${esc(g.name)}</h3><p>${esc(g.desc)}</p><h4>Links (Scope)</h4>${table(['Location', 'Enforced', 'Link enabled'], g.links.map(l => `<tr><td>${esc(ouLabel(l) || l)}</td><td>No</td><td>Yes</td></tr>`))}
    <p class="small">A GPO only applies to computers and users inside the OUs it is linked to. Computers in the default Computers container get only the domain-level policy.</p></div></div>`;
};
APPS.gpmc.bind = root => on(root, '[data-gp]', 'onclick', b => { st('gpmc').sel = b.dataset.gp; redraw(); });

/* ---------- DNS Manager ---------- */
APPS.dns.onopen = () => quiet('Get-DnsServerResourceRecord -ZoneName karakhouse.local');
APPS.dns.view = () => {
  const s = st('dns'), env = X.env, me = cur(), active = !!(env.dc && env.dc.active);
  /* the console connects to the local DNS server on a DC, otherwise to the head office DNS server (like the "Connect to DNS Server" step) */
  const pickSrv = () => { if (me.dnsInternal && me.services.DNS && !me.services.DNS.decoy) return me; if (!active) return env.machines['HQ-DC01']; return ['HQ-DC01', 'HQ-DC02'].map(n => env.machines[n]).find(x => x && x.up !== false && x.services.DNS && x.services.DNS.status === 'Running' && S.reach(env, me, x.ip).ok) || env.machines['HQ-DC01']; };
  const dc = (s.srv && env.machines[s.srv]) || pickSrv(); const sn = dc.name;
  const up = dc.up !== false && dc.services.DNS && dc.services.DNS.status === 'Running' && (!active || dc === me || S.reach(env, me, dc.ip).ok);
  s.node = s.node || 'fwd';
  const tree = [['srv', sn], ['fwd', 'Forward Lookup Zones › karakhouse.local'], ['msdcs', 'Forward Lookup Zones › _msdcs.karakhouse.local'], ['rev', 'Reverse Lookup Zones › 0.0.10.in-addr.arpa'], ['tp', 'Trust Points'], ['cf', 'Conditional Forwarders'], ['logs', 'Global Logs › DNS Events']];
  const row = cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  const ns = active && env.dc.ns.length ? env.dc.ns : ['hq-dc01.karakhouse.local', 'hq-dc02.karakhouse.local'];
  let body = '';
  if (!up && s.node !== 'logs') body = `<div class="werr"><h3>The server ${esc(sn)} could not be contacted.</h3><p>The error was: The RPC server is unavailable.${dc.services.DNS && dc.services.DNS.status !== 'Running' ? ' (The DNS Server service on ' + esc(sn) + ' is not running.)' : ''}</p><p class="small">Start the DNS Server service on ${esc(sn)} (Services), or connect to another DNS server.</p><div class="wrow">${['HQ-DC01', 'HQ-DC02'].concat(active ? Object.keys(env.dc.dcs) : []).filter((n, i, a) => a.indexOf(n) === i && env.machines[n] && n !== sn).map(n => `<button class="wb" data-dnssrv="${esc(n)}">Connect to ${esc(n)}</button>`).join('')}</div></div>`;
  else if (s.node === 'fwd') { const recs = S.zoneRecords(env); const srv = active && S.dcZoneRows ? S.dcZoneRows(env, S.DOMAIN).filter(r => r[1] === 'SRV') : [];
    body = `${table(['Name', 'Type', 'Data', 'Timestamp', ''], [row(['(same as parent folder)', 'Start of Authority (SOA)', '[412], hq-dc01.karakhouse.local., hostmaster.karakhouse.local.', 'static', ''])]
      .concat(ns.map(x => row(['(same as parent folder)', 'Name Server (NS)', esc(x) + '.', 'static', active ? `<button class="wb sm" data-delns="${esc(x)}">Delete</button>` : ''])))
      .concat(active ? ['_msdcs', '_sites', '_tcp', '_udp', 'DomainDnsZones', 'ForestDnsZones'].map(f => row(['📁 ' + f, '', '', '', ''])) : [])
      .concat(srv.map(r => row([esc(r[0]), 'Service Location (SRV)', esc(r[2]), '05/12/2026 08:00:00', ''])))
      .concat(recs.map(r => s.edit === r.name ? row([esc(r.name), 'Host (A)', `<input id="dnsedip" value="${esc(r.ip)}" aria-label="IP address" size="12">`, '', '<button class="wb sm pri" id="dnsedok">OK</button><button class="wb sm" id="dnsedno">Cancel</button>']) : row([esc(r.name), 'Host (A)', esc(r.ip), /^(hq-|erpdb|intranet|erp|helpdesk)/.test(r.name) ? 'static' : '05/12/2026 08:00:00', `<button class="wb sm" data-edit="${esc(r.name)}">Properties</button><button class="wb sm" data-del="${esc(r.name)}">Delete</button>`]))))}
    <fieldset class="wfs"><legend>New Host (A or AAAA)…</legend><div class="wrow"><input id="dnsn" placeholder="Name (uses parent domain name if blank)" aria-label="Name"><input id="dnsi" placeholder="IP address" aria-label="IP address"><button class="wb pri" id="dnsadd">Add Host</button></div><label class="chk"><input type="checkbox" disabled> Create associated pointer (PTR) record</label></fieldset>`; }
  else if (s.node === 'msdcs') body = active && S.dcZoneRows ? table(['Name', 'Type', 'Data'], [row(['(same as parent folder)', 'Start of Authority (SOA)', '[88], hq-dc01.karakhouse.local.'])].concat(S.dcZoneRows(env, '_msdcs.' + S.DOMAIN).map(r => row([esc(r[0]), { SRV: 'Service Location (SRV)', CNAME: 'Alias (CNAME)', NS: 'Name Server (NS)' }[r[1]] || r[1], esc(r[2])]))))
    : table(['Name', 'Type', 'Data'], ['(same as parent folder) | Start of Authority (SOA) | [88], hq-dc01.karakhouse.local.', '📁 dc | |', '📁 domains | |', '📁 gc | |', '📁 pdc | |', 'f1c9a2b4-… | Alias (CNAME) | hq-dc01.karakhouse.local.', '7e44d0aa-… | Alias (CNAME) | hq-dc02.karakhouse.local.'].map(x => `<tr>${x.split(' | ').map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  else if (s.node === 'rev') body = table(['Name', 'Type', 'Data'], ['(same as parent folder) | Start of Authority (SOA) | [57], hq-dc01.karakhouse.local.', '10.0.0.10 | Pointer (PTR) | hq-dc01.karakhouse.local.', '10.0.0.11 | Pointer (PTR) | hq-dc02.karakhouse.local.', '10.0.0.20 | Pointer (PTR) | hq-fs01.karakhouse.local.'].map(x => `<tr>${x.split(' | ').map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  else if (s.node === 'cf') body = '<p class="small">There are no items to show in this view.</p>';
  else if (s.node === 'tp') body = '<p class="small">There are no items to show in this view.</p>';
  else if (s.node === 'logs') body = table(['Level', 'Date and Time', 'Source', 'Event ID'], [['Information', '05/12/2026 03:00:11', 'DNS-Server-Service', 2], ['Information', '05/12/2026 03:00:12', 'DNS-Server-Service', 4]].concat(up ? [] : [['Error', '05/12/2026 09:12:10', 'DNS-Server-Service', 4000]]).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  else body = kvs([['Server', esc(sn)], ['Status', up ? 'Running' : 'Not responding'], ['Forwarders', '8.8.8.8, 1.1.1.1'], ['Root hints', '13 servers']]);
  return `<div class="split"><nav class="wtree">DNS${tree.map(([k, n]) => `<button data-dn="${k}" class="${s.node === k ? 'on' : ''}">${esc(n)}</button>`).join('')}</nav><div class="wmain">${body}</div></div>`;
};
APPS.dns.bind = root => {
  const s = st('dns'); const Z = 'karakhouse.local';
  on(root, '[data-dn]', 'onclick', b => { s.node = b.dataset.dn; s.edit = null; if (s.node === 'fwd') quiet('Get-DnsServerResourceRecord -ZoneName ' + Z); if (s.node === 'msdcs') quiet('Get-DnsServerResourceRecord -ZoneName _msdcs.' + Z); redraw(); });
  on(root, '[data-dnssrv]', 'onclick', b => { s.srv = b.dataset.dnssrv; redraw(); });
  on(root, '[data-del]', 'onclick', b => act('Remove-DnsServerResourceRecord -ZoneName ' + Z + ' -Name ' + b.dataset.del + ' -RRType A -Force', 'DNS Manager'));
  on(root, '[data-delns]', 'onclick', b => act('Remove-DnsServerResourceRecord -ZoneName ' + Z + ' -Name "@" -RRType NS -RecordData ' + b.dataset.delns + ' -Force', 'DNS Manager › Name Servers'));
  on(root, '[data-edit]', 'onclick', b => { s.edit = b.dataset.edit; quiet('Get-DnsServerResourceRecord -ZoneName ' + Z + ' -Name ' + s.edit); redraw(); });
  const no = root.querySelector('#dnsedno'); if (no) no.onclick = () => { s.edit = null; redraw(); };
  const ok = root.querySelector('#dnsedok'); if (ok) ok.onclick = () => {
    const ip = val(root, '#dnsedip'), n = s.edit; if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) { X.toast('Enter a valid IPv4 address.'); return; }
    const r0 = (S.zoneRecords(X.env).find(r => r.name === n) || {}).ip; s.edit = null; if (r0 === ip) { redraw(); return; }
    const r = X.run('Remove-DnsServerResourceRecord -ZoneName ' + Z + ' -Name ' + n + ' -RRType A -Force', 'DNS Manager › Properties'); if (r && r.e) { X.toast(firstLine(r.e)); redraw(); return; }
    act('Add-DnsServerResourceRecordA -ZoneName ' + Z + ' -Name ' + n + ' -IPv4Address ' + ip, 'DNS Manager › Properties');
  };
  const a = root.querySelector('#dnsadd'); if (a) a.onclick = () => { const n = val(root, '#dnsn'), i = val(root, '#dnsi'); if (!n || !i) return; act('Add-DnsServerResourceRecordA -ZoneName ' + Z + ' -Name ' + n + ' -IPv4Address ' + i, 'DNS Manager'); };
};


/* ---------- DHCP ---------- */
APPS.dhcp.view = () => {
  const m = cur(), sv = m.services.DHCPServer, s = st('dhcp');
  if (sv.status !== 'Running') return `<div class="split"><nav class="wtree">DHCP<button class="on">🔴 ${esc(lc(m.name))}.${esc(S.DOMAIN)}</button></nav><div class="werr"><h3>Cannot find the DHCP Server.</h3><p>The DHCP server on ${esc(m.name)} is not responding: The RPC server is unavailable. The DHCP Server service is ${esc(sv.status)} (startup type ${esc(sv.start)}).</p><button class="wb" data-open="services">Open Services</button></div></div>`;
  const sc = m.scope; s.tab = s.tab || (sc ? 'leases' : 'srv'); s.chk = s.chk || [];
  const net = (m.ip || '').split('.').slice(0, 3).join('.');
  const nodes = [['srv', 'IPv4 › Server Options']];
  if (sc) nodes.push(['pool', 'Scope [' + sc.id + '] ' + sc.name + ' › Address Pool'], ['leases', '  Address Leases'], ['resv', '  Reservations'], ['opts', '  Scope Options'], ['stats', '  Display Statistics…'], ['props', '  Properties']);
  else nodes.push(['fo', 'IPv4 › Failover relationship']);
  nodes.push(['pol', 'IPv4 › Policies'], ['filt', 'IPv4 › Filters'], ['v6', 'IPv6']);
  const size = sc ? +sc.end.split('.')[3] - +sc.start.split('.')[3] + 1 : 0;
  let body = '';
  if (s.tab === 'leases') body = `${table(['', 'Client IP Address', 'Name', 'Lease Expiration', 'Type', 'Unique ID'], sc.leases.map(l => `<tr><td><input type="checkbox" data-lchk="${esc(l.ip)}" ${s.chk.includes(l.ip) ? 'checked' : ''} aria-label="Select ${esc(l.ip)}"></td><td>${esc(l.ip)}</td><td>${esc(l.host)}</td><td>${esc(l.exp)}</td><td>DHCP</td><td>${esc(l.mac)}</td></tr>`))}
    <div class="wrow"><input id="dhpat" placeholder="Select names like… (e.g. android*)" aria-label="Pattern"><button class="wb" id="dhsel">Select</button><button class="wb pri" id="dhdel">Delete (${s.chk.length})</button></div>`;
  if (s.tab === 'pool') body = table(['Start IP Address', 'End IP Address', 'Description'], [`<tr><td>${esc(sc.start)}</td><td>${esc(sc.end)}</td><td>Address range for distribution</td></tr>`, `<tr><td>${esc(net)}.60</td><td>${esc(net)}.61</td><td>IP Addresses excluded from distribution</td></tr>`]);
  if (sc) S.scopeOpts(sc); const DK = 'dhcp:' + m.name;
  if (s.tab === 'resv') body = `${table(['Reservation', 'IP address', 'MAC address (Unique ID)', ''], sc.resv.map(r => `<tr><td>[${esc(r.ip)}] ${esc(r.name)}</td><td>${esc(r.ip)}</td><td>${esc(r.mac)}</td><td><button class="wb sm" data-rdel="${esc(r.ip)}">Delete</button></td></tr>`), { empty: 'No reservations.' })}
    <div class="wrow"><button class="wb" id="dhnewr">New Reservation…</button></div>
    ${s.newr ? `<fieldset class="wfs" id="dhnr"><legend>New Reservation</legend><div class="wgrid"><label>Reservation name <input id="nrname"></label><label>IP address <input id="nrip" value="${esc(net)}."></label><label>MAC address <input id="nrmac" placeholder="00-1B-82-4C-9A-11"></label><label>Description <input id="nrdesc"></label></div><label class="chk"><input type="radio" checked disabled> Supported types: Both (DHCP and BOOTP)</label><div class="wrow"><button class="wb pri" id="nradd">Add</button><button class="wb" id="nrclose">Close</button></div></fieldset>` : ''}`;
  if (s.tab === 'opts') body = `${table(['Option Name', 'Vendor', 'Value', 'Policy Name'], [['003 Router', 'Standard', sc.opt.router], ['006 DNS Servers', 'Standard', sc.opt.dns.join(', ')], ['015 DNS Domain Name', 'Standard', sc.opt.domain || S.DOMAIN], ['051 Lease', 'Standard', sc.lease]].map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td>${esc(r[2])}</td><td>None</td></tr>`))}<div class="wrow"><button class="wb" id="dhcfgopt">Configure Options…</button></div>
    ${s.cfgopt ? `<fieldset class="wfs" id="dhopt"><legend>Scope Options</legend><div class="wtabs"><button aria-selected="true">General</button><button data-na="Advanced">Advanced</button></div><label class="chk"><input type="checkbox" checked disabled> 003 Router</label><label>IP address <input id="opr" value="${esc(pv(DK, 'router', sc.opt.router))}"></label><label class="chk"><input type="checkbox" checked disabled> 006 DNS Servers</label><label>IP addresses (comma separated) <input id="opd" value="${esc(pv(DK, 'dns', sc.opt.dns.join(',')))}"></label><label class="chk"><input type="checkbox" checked disabled> 015 DNS Domain Name</label><label>String value <input value="${esc(sc.opt.domain || S.DOMAIN)}" disabled></label>${dlgBar(DK)}</fieldset>` : ''}`;
  if (s.tab === 'srv') body = table(['Option Name', 'Vendor', 'Value', 'Policy Name'], ( [['006 DNS Servers', 'Standard', '10.0.0.10, 10.0.0.11'], ['015 DNS Domain Name', 'Standard', S.DOMAIN], ['042 NTP Servers', 'Standard', '10.0.0.10']]).map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td>${esc(r[2])}</td><td>None</td></tr>`));
  if (s.tab === 'stats') body = kvs([['Total Addresses', size], ['In Use', sc.leases.length + ' (' + Math.round(sc.leases.length / size * 100) + '%)'], ['Available', Math.max(0, S.scopeFree(sc)) + ' (' + Math.round(Math.max(0, S.scopeFree(sc)) / size * 100) + '%)']]);
  if (s.tab === 'props') body = `<div class="wform"><label>Scope name <input value="${esc(sc.name)}" disabled></label><label>Start IP address <input value="${esc(sc.start)}" disabled></label><label>End IP address <input id="dhend" value="${esc(pv(DK + 'p', 'end', sc.end))}"></label><label>Subnet mask <input value="255.255.255.0" disabled></label><label>Lease duration for DHCP clients (d.hh:mm:ss) <input id="dhlease" value="${esc(pv(DK + 'p', 'lease', sc.lease))}"></label><label>Description <input disabled></label></div>${dlgBar(DK + 'p')}`;
  if (s.tab === 'fo') body = `<p>Failover relationship with ${esc(m.name.replace(/02$/, '01'))}: this server is the standby partner and is now serving addresses.</p>`;
  if (/pol|filt|v6/.test(s.tab)) body = '<p class="small">There are no items to show in this view.</p>';
  return `<div class="split"><nav class="wtree">DHCP › ${esc(lc(m.name))}.${esc(S.DOMAIN)}${nodes.map(([k, n]) => `<button data-dt="${k}" class="${s.tab === k ? 'on' : ''}" style="padding-left:${n.startsWith('  ') ? 24 : 8}px">${esc(n.trim())}</button>`).join('')}</nav><div class="wmain">${body}</div></div>`;
};
APPS.dhcp.onopen = () => { const m = cur(); if (m.services.DHCPServer.status === 'Running' && m.scope) { quiet('Get-DhcpServerv4Scope'); } };
APPS.dhcp.bind = root => {
  const s = st('dhcp'), m = cur();
  on(root, '[data-open]', 'onclick', b => openApp(b.dataset.open));
  on(root, '[data-dt]', 'onclick', b => { s.tab = b.dataset.dt; if (s.tab === 'stats') quiet('Get-DhcpServerv4ScopeStatistics'); if (s.tab === 'leases') quiet('Get-DhcpServerv4Lease -ScopeId ' + m.scope.id); redraw(); });
  on(root, '[data-lchk]', 'onchange', b => { const ip = b.dataset.lchk; s.chk = b.checked ? s.chk.concat(ip) : s.chk.filter(x => x !== ip); redraw(); });
  const sel = root.querySelector('#dhsel'); if (sel) sel.onclick = () => { const p = val(root, '#dhpat'); if (!p) return; const re = S.wild(p); s.chk = [...new Set(s.chk.concat(m.scope.leases.filter(l => re.test(l.host)).map(l => l.ip)))]; redraw(); };
  const del = root.querySelector('#dhdel'); if (del) del.onclick = () => { if (!s.chk.length) return; act('Remove-DhcpServerv4Lease -ScopeId ' + m.scope.id + ' -IPAddress ' + s.chk.join(','), 'DHCP'); s.chk = []; redraw(); };
  if (!m.scope) return; const DK = 'dhcp:' + m.name, sc = m.scope;
  const pe = root.querySelector('#dhend'); if (pe) pe.onchange = () => { pset(DK + 'p', 'end', pe.value.trim(), sc.end, 'Set-DhcpServerv4Scope -ScopeId ' + sc.id + ' -EndRange ' + pe.value.trim(), 'DHCP › Scope Properties'); redraw(); };
  const pl = root.querySelector('#dhlease'); if (pl) pl.onchange = () => { pset(DK + 'p', 'lease', pl.value.trim(), sc.lease, 'Set-DhcpServerv4Scope -ScopeId ' + sc.id + ' -LeaseDuration ' + pl.value.trim(), 'DHCP › Scope Properties'); redraw(); };
  dlgBind(root, DK + 'p', () => { s.tab = 'leases'; });
  const f2 = (id, fn) => { const e = root.querySelector(id); if (e) e.onclick = fn; };
  f2('#dhnewr', () => { s.newr = true; redraw(); }); f2('#nrclose', () => { s.newr = false; redraw(); });
  f2('#nradd', () => { const ip = val(root, '#nrip'), mac = val(root, '#nrmac').toUpperCase().replace(/[:.]/g, '-'), n = val(root, '#nrname') || 'Reservation'; if (!S.isIp(ip)) return X.toast('Enter a valid IP address.'); if (!/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/.test(mac)) return X.toast('Enter the MAC address like 00-1B-82-4C-9A-11.'); const r = act('Add-DhcpServerv4Reservation -ScopeId ' + sc.id + ' -IPAddress ' + ip + ' -ClientId ' + mac + ' -Name ' + q(n), 'DHCP › New Reservation'); if (r && !r.e) { X.toast('Reservation ' + n + ' added.'); } });
  on(root, '[data-rdel]', 'onclick', b => act('Remove-DhcpServerv4Reservation -ScopeId ' + sc.id + ' -IPAddress ' + b.dataset.rdel, 'DHCP › Reservations › Delete'));
  f2('#dhcfgopt', () => { s.cfgopt = true; redraw(); });
  const orr = root.querySelector('#opr'); if (orr) orr.onchange = () => { const v = orr.value.trim(); pset(DK, 'router', v, sc.opt.router, S.isIp(v) ? 'Set-DhcpServerv4OptionValue -ScopeId ' + sc.id + ' -Router ' + v : null, 'DHCP › Scope Options', S.isIp(v) ? '' : 'The router address is not a valid IP address.'); redraw(); };
  const od = root.querySelector('#opd'); if (od) od.onchange = () => { const v = od.value.replace(/\s/g, ''); const ok = v.split(',').every(S.isIp); pset(DK, 'dns', v, sc.opt.dns.join(','), ok ? 'Set-DhcpServerv4OptionValue -ScopeId ' + sc.id + ' -DnsServer ' + v : null, 'DHCP › Scope Options', ok ? '' : 'Enter DNS server IP addresses separated by commas.'); redraw(); };
  dlgBind(root, DK, () => { s.cfgopt = false; });
};


/* ---------- Event Viewer ---------- */
APPS.events.view = () => {
  const s = st('events'), m = cur(); s.log = s.log || 'System'; s.lvl = s.lvl || 'All';
  const all = ['Application', 'Security', 'System'];
  let l = s.log === 'Admin' ? all.flatMap(n => m.events[n].filter(e => /Error|Warning|Critical/.test(e.type)).map(e => Object.assign({ log: n }, e))) : /^(Setup|Forwarded)$/.test(s.log) || s.log.startsWith('A:') ? [] : m.events[s.log];
  if (s.lvl !== 'All') l = l.filter(e => e.type.includes(s.lvl));
  const e = l[s.i || 0];
  const apps = ['Hardware Events', 'Internet Explorer', 'Key Management Service', 'Microsoft › Windows', 'Windows PowerShell'].concat(m.services.NTDS ? ['Directory Service', 'DFS Replication', 'DNS Server'] : []);
  return `<div class="split"><nav class="wtree">Event Viewer (Local)<button data-log="Admin" class="${s.log === 'Admin' ? 'on' : ''}">📁 Custom Views › Administrative Events</button><b style="padding:6px 8px 2px">Windows Logs</b>${['Application', 'Security', 'Setup', 'System', 'Forwarded'].map(n => `<button data-log="${n}" class="${s.log === n ? 'on' : ''}" style="padding-left:18px">${n === 'Forwarded' ? 'Forwarded Events' : n}${m.events[n] ? ' (' + m.events[n].length + ')' : ''}</button>`).join('')}<b style="padding:6px 8px 2px">Applications and Services Logs</b>${apps.map(n => `<button data-log="A:${esc(n)}" class="${s.log === 'A:' + n ? 'on' : ''}" style="padding-left:18px">${esc(n)}</button>`).join('')}<button data-na="Subscriptions">Subscriptions</button></nav>
    <div class="wmain"><div class="wrow"><b>${esc(s.log.replace(/^A:/, ''))}</b><span class="small">Number of events: ${l.length}</span><label>Filter Current Log: <select id="evlvl">${['All', 'Critical', 'Error', 'Warning', 'Information', 'Audit Failure', 'Audit Success'].map(x => `<option ${x === s.lvl ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    ${table(['Level', 'Date and Time', 'Source', 'Event ID', 'Task Category'], l.slice(0, 80).map((x, i) => `<tr class="sel ${i === (s.i || 0) ? 'on' : ''}" data-ev="${i}"><td>${lvlIcon(x.type)} ${esc(x.type)}</td><td>${esc(x.time)}</td><td>${esc(x.source)}</td><td>${esc(x.id)}</td><td>${x.log ? esc(x.log) : 'None'}</td></tr>`), { empty: 'There are no events in this log.' })}
    ${e ? `<div class="props"><h4>Event ${esc(e.id)}, ${esc(e.source)}</h4><div class="wtabs"><button aria-selected="true">General</button><button data-na="Details">Details</button></div>${pre(e.msg)}${kvs([['Log Name', esc(e.log || s.log)], ['Source', esc(e.source)], ['Event ID', esc(e.id)], ['Level', esc(e.type)], ['Logged', esc(e.time)], ['Computer', esc(lc(m.name) + '.' + S.DOMAIN)]])}</div>` : ''}</div></div>`;
};
const lvlIcon = t => /Error|Failure|Critical/.test(t) ? '<span class="lv r">!</span>' : /Warning/.test(t) ? '<span class="lv a">!</span>' : '<span class="lv b">i</span>';
APPS.events.onopen = () => { const s = st('events'); s.log = s.log || 'System'; if (/^(Application|Security|System)$/.test(s.log)) quiet('Get-EventLog -LogName ' + s.log + ' -Newest 30'); };
APPS.events.bind = root => {
  const s = st('events');
  on(root, '[data-log]', 'onclick', b => { s.log = b.dataset.log; s.i = 0; if (/^(Application|Security|System)$/.test(s.log)) quiet('Get-EventLog -LogName ' + s.log + ' -Newest 30'); if (s.log === 'Admin') ['Application', 'System'].forEach(l => quiet('Get-EventLog -LogName ' + l + ' -EntryType Error')); redraw(); });
  on(root, '[data-ev]', 'onclick', b => { s.i = +b.dataset.ev; G().focus = true; redraw(); });
  on(root, '[data-na]', 'onclick', b => X.toast(b.dataset.na + ' view is not needed here.'));
  root.querySelector('#evlvl').onchange = e => { s.lvl = e.target.value; s.i = 0; redraw(); };
};


/* ---------- Services ---------- */
APPS.services.onopen = () => quiet('Get-Service');
const DEPS = { Spooler: ['Remote Procedure Call (RPC)', 'HTTP Service'], DNS: ['Remote Procedure Call (RPC)', 'Security Accounts Manager'], DHCPServer: ['Remote Procedure Call (RPC)', 'Network Store Interface Service', 'Windows Event Log'], W32Time: [], KHPosAgent: ['Workstation', 'DNS Client'], FbrFiscalBridge: ['KH POS Agent'] };
APPS.services.view = () => {
  const s = st('services'), m = cur(); const list = Object.values(m.services).sort((a, b) => a.display.localeCompare(b.display));
  const v = s.sel && m.services[s.sel]; s.ptab = s.ptab || 'general'; const SK = 'svc:' + m.name + ':' + s.sel;
  const desc = x => ({ Spooler: 'This service spools print jobs and handles interaction with the printer.', W32Time: 'Maintains date and time synchronization on all clients and servers in the network.', DNS: 'Enables DNS clients to resolve DNS names by answering DNS queries and dynamic DNS update requests.', DHCPServer: 'Performs TCP/IP configuration for DHCP clients.', KHPosAgent: 'Karak House point-of-sale agent: connects the till to the branch database.', FbrFiscalBridge: 'Sends invoices to the FBR fiscal gateway and returns invoice numbers.', WinRM: 'Windows Remote Management (WinRM) service implements the WS-Management protocol for remote management.' }[x.name] || x.display + ' service.');
  let pane = '';
  if (v) {
    let body = '';
    if (s.ptab === 'general') body = `${kvs([['Service name', esc(v.name)], ['Display name', esc(v.display)], ['Description', esc(desc(v))], ['Path to executable', v.name.startsWith('KH') || v.name === 'FbrFiscalBridge' || /Sync|Report|Price/.test(v.name) ? '"C:\\KH\\' + esc(v.name) + '\\' + esc(v.name) + '.exe"' : 'C:\\Windows\\system32\\svchost.exe -k netsvcs'], ['Service status', esc(v.status)]])}
      <div class="wrow"><label>Startup type: <select id="svst">${['Automatic (Delayed Start)', 'Automatic', 'Manual', 'Disabled'].map(x => `<option ${x === pv(SK, 'start', v.start) ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      <div class="wrow"><button class="wb" data-sa="Start-Service" ${v.status === 'Running' ? 'disabled' : ''}>Start</button><button class="wb" data-sa="Stop-Service" ${v.status !== 'Running' ? 'disabled' : ''}>Stop</button><button class="wb" disabled>Pause</button><button class="wb" disabled>Resume</button><button class="wb" data-sa="Restart-Service" ${v.status !== 'Running' ? 'disabled' : ''}>Restart</button></div>
      <label>Start parameters: <input disabled></label>`;
    if (s.ptab === 'logon') body = `<label class="chk"><input type="radio" ${v.account ? '' : 'checked'} disabled> Local System account</label><label class="chk"><input type="checkbox" disabled> Allow service to interact with desktop</label><label class="chk"><input type="radio" ${v.account ? 'checked' : ''} disabled> This account: <input value="${v.account ? esc(S.NB + '\\' + v.account) : ''}" disabled></label>
      ${v.account ? `<div class="wform"><label>Password: <input type="password" id="svp1" autocomplete="off" placeholder="••••••••••••"></label><label>Confirm password: <input type="password" id="svp2" autocomplete="off" placeholder="••••••••••••"></label></div>` : ''}`;
    if (s.ptab === 'recovery') body = `<div class="wform"><label>First failure: <select disabled><option>${v.name === 'DNS' ? 'Take No Action' : 'Restart the Service'}</option></select></label><label>Second failure: <select disabled><option>${v.name === 'DNS' ? 'Take No Action' : 'Restart the Service'}</option></select></label><label>Subsequent failures: <select disabled><option>Take No Action</option></select></label><label>Reset fail count after: <input value="1" disabled> days</label></div>`;
    if (s.ptab === 'deps') body = `<h4>This service depends on the following system components</h4>${table(['Component'], (DEPS[v.name] || ['Remote Procedure Call (RPC)']).map(x => `<tr><td>${esc(x)}</td></tr>`), { empty: 'No dependencies' })}<h4>The following system components depend on this service</h4>${table(['Component'], Object.keys(DEPS).filter(k => (DEPS[k] || []).includes(v.display)).map(k => `<tr><td>${esc((m.services[k] || { display: k }).display)}</td></tr>`), { empty: 'No dependencies' })}`;
    pane = `<div class="props" id="svprops"><h3 class="wh">${esc(v.display)} (Local Computer) Properties</h3><div class="wtabs">${[['general', 'General'], ['logon', 'Log On'], ['recovery', 'Recovery'], ['deps', 'Dependencies']].map(([k, n]) => `<button data-pt="${k}" aria-selected="${s.ptab === k}">${n}</button>`).join('')}</div>${body}${dlgBar(SK)}</div>`;
  }
  return `<div class="smbar"><b>Services (Local) · ${list.length} services</b><span><button class="mb" data-na="File">File</button><button class="mb" data-na="Action">Action</button><button class="mb" data-na="View">View</button><button class="mb" data-na="Help">Help</button></span></div>
  ${table(['Name', 'Description', 'Status', 'Startup Type', 'Log On As'], list.map(x => `<tr class="sel ${s.sel === x.name ? 'on' : ''}" data-svc="${esc(x.name)}"><td>⚙ ${esc(x.display)}</td><td class="small">${esc(desc(x).slice(0, 48))}…</td><td>${x.status === 'Running' ? 'Running' : ''}</td><td>${esc(x.start)}</td><td>${esc(x.account ? S.NB + '\\' + x.account : /^(Dnscache|nsi|lmhosts|W32Time|WinRM|BFE|mpssvc|iphlpsvc)$/.test(x.name) ? 'Local Service' : /Lanman|Dhcp|CryptSvc|Dnscache/.test(x.name) ? 'Network Service' : 'Local System')}</td></tr>`))}${pane}`;
};
APPS.services.bind = root => {
  const s = st('services');
  on(root, '[data-svc]', 'onclick', r => { G().focus = true; s.sel = r.dataset.svc; s.ptab = 'general'; quiet('Get-Service ' + s.sel); redraw(); });
  on(root, '[data-pt]', 'onclick', b => { s.ptab = b.dataset.pt; redraw(); });
  on(root, '[data-na]', 'onclick', () => X.toast('Select a service and use its Properties below.'));
  on(root, '[data-sa]', 'onclick', b => act(b.dataset.sa + ' ' + s.sel, 'Services'));
  if (!s.sel) return; const SK = 'svc:' + cur().name + ':' + s.sel;
  const stp = root.querySelector('#svst'); if (stp) stp.onchange = () => { const v = stp.value; const c = cur().services[s.sel].start; pset(SK, 'start', v, c, 'Set-Service ' + s.sel + ' -StartupType ' + v.replace(' (Delayed Start)', ''), 'Services'); redraw(); };
  const pwf = () => { const a = root.querySelector('#svp1').value, b = root.querySelector('#svp2').value; if (!a && !b) { delete pdm(SK).pw; return; } pset(SK, 'pw', a, null, a === b && !/\s/.test(a) ? 'sc config ' + s.sel + ' password= ' + a : null, 'Services › Log On', a !== b ? 'The password and confirmation password do not match.' : /\s/.test(a) ? 'Use a password without spaces here.' : ''); const n = Object.keys(pdm(SK)).length; const ap = root.querySelector('#' + SK.replace(/\W/g, '_') + '-apply'); if (ap) ap.disabled = !n; };
  ['#svp1', '#svp2'].forEach(x => { const e = root.querySelector(x); if (e) e.oninput = pwf; });
  dlgBind(root, SK, () => { s.sel = null; });
};


/* ---------- Printers ---------- */
APPS.printers.onopen = () => quiet('Get-Printer');
APPS.printers.view = () => {
  const s = st('printers'), m = cur(), env = X.env;
  if (!S.spoolerOk(m)) return `<div class="werr"><h3>Printers & scanners</h3><p>Operation could not be completed (error 0x000006ba). The local print spooler service is not running. Please restart the spooler or restart the machine.</p><button class="wb" data-open="services">Open Services</button></div>`;
  const p = m.printers.find(x => x.name === s.sel); s.tab = s.tab || 'general'; const PK = 'prn:' + m.name + ':' + s.sel;
  const list = `<h3 class="wh">Printers & scanners</h3><div class="wrow"><button class="wb" data-na="Add device">Add device</button><button class="wb" data-na="Add manually">Add manually</button></div>${m.printers.map(x => `<button class="prrow ${x.name === s.sel ? 'on' : ''}" data-pr="${esc(x.name)}"><span class="ti big" style="background:#56607a">🖨</span><span><b>${esc(x.name)}</b><br><span class="small">${esc(S.printerStatus(env, m, x) === 'Normal' ? (x.jobs.length ? x.jobs.length + ' document(s) in queue' : 'Idle') : S.printerStatus(env, m, x))}</span></span></button>`).join('')}
    <h4>Printer preferences</h4><label class="chk"><input type="checkbox" checked disabled> Let Windows manage my default printer</label><label class="chk"><input type="checkbox" disabled> Download drivers and device software over metered connections</label><div class="wrow"><button class="wb" data-na="Print server properties">Print server properties</button><button class="wb" data-na="Troubleshoot">Troubleshoot</button></div>`;
  if (!p) return list;
  let body = '';
  if (s.tab === 'general') body = `${kvs([['Location', ''], ['Comment', ''], ['Model', esc(p.driver)], ['Features', 'Color: No · Double-sided: ' + (/HP/.test(p.driver) ? 'Yes' : 'No') + ' · Staple: No'], ['Paper available', esc(p.paper)], ['Status', esc(S.printerStatus(env, m, p))]])}<div class="wrow"><button class="wb" data-pt="pref">Preferences…</button><button class="wb pri" id="prtestpage">Print Test Page</button>${m.services.KHPosAgent && p.name === 'Receipt-Front' ? '<button class="wb" id="prtest">Print test receipt (POS)</button>' : ''}</div>`;
  if (s.tab === 'queue') body = `${table(['Document Name', 'Status', 'Owner', 'Pages', 'Size', 'Submitted', ''], p.jobs.map(j => `<tr><td>${esc(j.doc)}</td><td>${esc(j.status)}</td><td>${esc(m.user || 'POS')}</td><td>1</td><td>${esc(j.size)}</td><td>${esc(j.t || '10:1' + (j.id % 10) + ' 05/12/2026')}</td><td><button class="wb sm" data-cancel="${esc(j.id)}">Cancel</button></td></tr>`), { empty: 'No documents in the queue.' })}<div class="wrow"><button class="wb" data-na="Pause Printing">Pause Printing</button><button class="wb" id="prcancelall">Cancel All Documents</button></div>`;
  if (s.tab === 'sharing') body = `<label class="chk"><input type="checkbox" disabled> Share this printer</label><label>Share name: <input value="${esc(p.name)}" disabled></label><label class="chk"><input type="checkbox" checked disabled> Render print jobs on client computers</label><div class="wrow"><button class="wb" data-na="Additional Drivers">Additional Drivers…</button></div>`;
  if (s.tab === 'ports') body = `<p>Print to the following port(s). Documents will print to the first free checked port.</p>${table(['', 'Port', 'Description', 'Printer'], Object.keys(m.pports).map(k => `<tr><td><input type="radio" name="prport" value="${esc(k)}" ${k === pv(PK, 'port', p.port) ? 'checked' : ''} aria-label="${esc(k)}"></td><td>${esc(k)}</td><td>${m.pports[k].addr ? 'Standard TCP/IP Port' : k === 'PORTPROMPT:' ? 'Local Port' : k === 'FILE:' ? 'Print to File' : 'Printer Port'}</td><td>${esc(m.printers.filter(x => x.port === k).map(x => x.name).join(', '))}</td></tr>`))}
    <div class="wrow"><button class="wb" id="praddshow">Add Port…</button><button class="wb" data-na="Delete Port">Delete Port</button><button class="wb" id="prcfgport">Configure Port…</button></div>
    ${s.addport ? `<fieldset class="wfs"><legend>Add Standard TCP/IP Printer Port</legend><div class="wgrid"><label>Printer Name or IP Address <input id="prnewip"></label><label>Port Name <input id="prnewname" placeholder="IP_&lt;address&gt;"></label></div><div class="wrow"><button class="wb pri" id="praddport">Finish</button></div></fieldset>` : ''}
    ${s.cfgport ? `<fieldset class="wfs"><legend>Configure Standard TCP/IP Port Monitor</legend>${kvs([['Port Name', esc(p.port)], ['Printer Name or IP Address', esc((m.pports[p.port] || {}).addr || '-')], ['Protocol', 'Raw, Port Number 9100'], ['SNMP Status Enabled', 'Yes']])}</fieldset>` : ''}`;
  if (s.tab === 'adv') { const store = env.driverStore.filter(d => !m.drivers.includes(d)); body = `<label class="chk"><input type="radio" checked disabled> Always available</label><div class="wrow"><label>Priority: <input value="1" disabled></label></div><div class="wrow"><label>Driver: <select id="prdrv">${m.drivers.map(d => `<option ${d === pv(PK, 'drv', p.driver) ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label><button class="wb" id="prnewdrv">New Driver…</button></div>
    ${s.newdrv ? `<fieldset class="wfs"><legend>Add Printer Driver Wizard: choose from the driver store</legend><div class="wrow"><select id="prstore" aria-label="Driver">${store.map(d => `<option>${esc(d)}</option>`).join('') || '<option value="">(no other drivers)</option>'}</select><button class="wb pri" id="pradddrv">Install</button></div></fieldset>` : ''}
    <label class="chk"><input type="radio" checked disabled> Spool print documents so program finishes printing faster</label><label class="chk"><input type="checkbox" disabled> Hold mismatched documents</label><label class="chk"><input type="checkbox" checked disabled> Print spooled documents first</label><label class="chk"><input type="checkbox" checked disabled> Enable advanced printing features</label>
    <div class="wrow"><button class="wb" data-na="Printing Defaults">Printing Defaults…</button><button class="wb" data-na="Print Processor">Print Processor…</button><button class="wb" data-na="Separator Page">Separator Page…</button></div>`; }
  if (s.tab === 'color') body = '<p>Color Management: this device uses the default color profile (sRGB). No changes are needed for receipt or office printing.</p><div class="wrow"><button class="wb" data-na="Color Management">Color Management…</button></div>';
  if (s.tab === 'security') body = table(['Group or user names', 'Print', 'Manage this printer', 'Manage documents'], [['Everyone', '✓', '', ''], ['CREATOR OWNER', '', '', '✓'], ['ALL APPLICATION PACKAGES', '✓', '', ''], ['Administrators (' + esc(m.name) + '\\Administrators)', '✓', '✓', '✓']].map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`));
  if (s.tab === 'device') body = `${table(['Setting', 'Value'], [['Form To Tray Assignment', 'Auto Select'], ['Installable Options', 'Automatic Configuration: Off'], ['Duplex Unit', /HP/.test(p.driver) ? 'Installed' : 'Not Installed'], ['Printer Memory', '128 MB']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`))}`;
  if (s.tab === 'pref') body = `<div class="wform"><label>Paper size: <select id="prpaper">${(p.driver === 'Generic / Text Only' ? ['58mm Roll', 'Letter'] : ['58mm Roll', '80mm Roll', 'A4']).map(x => `<option ${x === pv(PK, 'paper', p.paper) ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Orientation: <select disabled><option>Portrait</option></select></label><label>Print quality: <select disabled><option>Normal</option></select></label><label>Copies: <input value="1" disabled></label></div>`;
  const T = [['general', 'General'], ['queue', 'See what\'s printing'], ['sharing', 'Sharing'], ['ports', 'Ports'], ['adv', 'Advanced'], ['color', 'Color Management'], ['security', 'Security'], ['device', 'Device Settings'], ['pref', 'Printing preferences']];
  return `<div class="split"><div>${list}</div><div class="wmain"><h3 class="wh">${esc(p.name)} Properties</h3><div class="wtabs">${T.map(([k, n]) => `<button data-pt="${k}" aria-selected="${s.tab === k}">${n}</button>`).join('')}</div>${body}${s.tab === 'queue' ? '' : dlgBar(PK)}</div></div>`;
};
APPS.printers.bind = root => {
  const s = st('printers'), m = cur();
  on(root, '[data-open]', 'onclick', b => openApp(b.dataset.open));
  on(root, '[data-na]', 'onclick', b => X.toast(b.dataset.na + ' is not needed for these tickets.'));
  on(root, '[data-pr]', 'onclick', b => { s.sel = b.dataset.pr; s.tab = 'general'; s.addport = s.cfgport = s.newdrv = false; redraw(); });
  on(root, '[data-pt]', 'onclick', b => { s.tab = b.dataset.pt; if (s.tab === 'queue') quiet('Get-PrintJob -PrinterName ' + q(s.sel)); if (s.tab === 'pref') quiet('Get-PrintConfiguration -PrinterName ' + q(s.sel)); if (s.tab === 'ports') quiet('Get-PrinterPort'); if (s.tab === 'adv') quiet('Get-PrinterDriver'); redraw(); });
  on(root, '[data-cancel]', 'onclick', b => act('Remove-PrintJob -PrinterName ' + q(s.sel) + ' -ID ' + b.dataset.cancel, 'Printers › Queue'));
  const f = (id, fn) => { const e = root.querySelector(id); if (e) e.onclick = fn; };
  f('#prcancelall', () => { const p = m.printers.find(x => x.name === s.sel); p.jobs.slice().forEach(j => X.run('Remove-PrintJob -PrinterName ' + q(s.sel) + ' -ID ' + j.id, 'Printers › Cancel All Documents')); redraw(); });
  f('#praddshow', () => { s.addport = !s.addport; redraw(); }); f('#prcfgport', () => { s.cfgport = !s.cfgport; redraw(); }); f('#prnewdrv', () => { s.newdrv = !s.newdrv; redraw(); });
  const PK = 'prn:' + m.name + ':' + s.sel, pp = m.printers.find(x => x.name === s.sel) || {};
  on(root, '[name=prport]', 'onchange', r => { pset(PK, 'port', r.value, pp.port, 'Set-Printer -Name ' + q(s.sel) + ' -PortName ' + q(r.value), 'Printer Properties › Ports'); redraw(); });
  const dv = root.querySelector('#prdrv'); if (dv) dv.onchange = () => { pset(PK, 'drv', dv.value, pp.driver, 'Set-Printer -Name ' + q(s.sel) + ' -DriverName ' + q(dv.value), 'Printer Properties › Advanced'); redraw(); };
  const pa = root.querySelector('#prpaper'); if (pa) pa.onchange = () => { pset(PK, 'paper', pa.value, pp.paper, 'Set-PrintConfiguration -PrinterName ' + q(s.sel) + ' -PaperSize ' + q(pa.value), 'Printing preferences'); redraw(); };
  dlgBind(root, PK, () => { s.tab = 'general'; });
  f('#praddport', () => { const ip = val(root, '#prnewip'); if (!S.isIp(ip)) return X.toast('Enter a valid IP address.'); const n = val(root, '#prnewname') || 'IP_' + ip; act('Add-PrinterPort -Name ' + q(n) + ' -PrinterHostAddress ' + q(ip), 'Printer Properties › Add Port'); s.addport = false; redraw(); });
  f('#pradddrv', () => { const d = val(root, '#prstore'); if (d) { act('Add-PrinterDriver -Name ' + q(d), 'Add Printer Driver Wizard'); s.newdrv = false; redraw(); } });
  f('#prtest', () => act('posctl testprint', 'Printers › Print test receipt'));
  f('#prtestpage', () => { const r = act('rundll32 printui.dll,PrintUIEntry /k /n ' + q(s.sel), 'Printer Properties › Print Test Page'); if (r && !r.e) X.toast('A test page has been sent to your printer. See the Printer output tab.'); });
};


/* ---------- File Explorer ---------- */
APPS.explorer.view = () => {
  const s = st('explorer'), m = cur(); s.path = s.path || 'C:';
  const pfx = lc(s.path) + '\\'; const dirs = new Set(), files = [];
  Object.keys(m.files).forEach(k => { if (!lc(k).startsWith(pfx)) return; const rest = k.slice(pfx.length); const i = rest.indexOf('\\'); if (i >= 0) dirs.add(rest.slice(0, i)); else files.push(k); });
  const up = s.path.includes('\\') ? s.path.slice(0, s.path.lastIndexOf('\\')) : null;
  const quick = ['C:\\Users\\Public\\Documents', 'C:\\Windows\\System32\\drivers\\etc', 'C:\\KH', 'C:\\Windows\\System32\\spool\\PRINTERS'].filter(p => Object.keys(m.files).some(k => lc(k).startsWith(lc(p) + '\\')));
  return `<div class="split"><nav class="wtree">Quick access<button data-go="C:">This PC › Local Disk (C:)</button>${quick.map(p => `<button data-go="${esc(p)}">${esc(p.split('\\').pop())}</button>`).join('')}</nav>
    <div class="wmain"><div class="wrow">${up !== null ? `<button class="wb" data-go="${esc(up)}">↑ Up</button>` : ''}<input id="fepath" value="${esc(s.path)}" aria-label="Address"><button class="wb" id="fego">Go</button></div>
    ${table(['Name', 'Type', ''], [...dirs].sort().map(d => `<tr class="sel" data-go="${esc(s.path + '\\' + d)}"><td>📁 ${esc(d)}</td><td>File folder</td><td></td></tr>`).concat(files.sort().map(f => { const n = f.split('\\').pop(); return `<tr><td>📄 ${esc(n)}</td><td>${esc(ftype(n))}</td><td><button class="wb sm" data-openf="${esc(f)}">${/\.msi$/i.test(n) ? 'Install' : 'Open'}</button> <button class="wb sm" data-delf="${esc(f)}">Delete</button></td></tr>`; })), { empty: 'This folder is empty.' })}</div></div>`;
};
const ftype = n => /\.msi$/i.test(n) ? 'Windows Installer Package' : /\.ini$/i.test(n) ? 'Configuration settings' : /\.txt$/i.test(n) ? 'Text Document' : /\.(spl|shd)$/i.test(n) ? 'Spool file' : /\.locked$/i.test(n) ? 'LOCKED File' : n.includes('.') ? n.split('.').pop().toUpperCase() + ' File' : 'File';
APPS.explorer.bind = root => {
  const s = st('explorer');
  const go = p => { s.path = p.replace(/\\+$/, '') || 'C:'; if (s.path.includes('\\')) quiet('dir ' + q(s.path)); redraw(); };
  on(root, '[data-go]', 'onclick', b => go(b.dataset.go));
  root.querySelector('#fego').onclick = () => go(val(root, '#fepath'));
  on(root, '[data-openf]', 'onclick', b => { const f = b.dataset.openf; if (/\.msi$/i.test(f)) act('msiexec /i ' + q(f) + ' /qn', 'File Explorer'); else act('notepad ' + q(f), 'File Explorer › Open with Notepad'); });
  on(root, '[data-delf]', 'onclick', b => act('Remove-Item ' + q(b.dataset.delf), 'File Explorer › Delete'));
};

/* ---------- Network Connections ---------- */
APPS.netconn.view = () => {
  const s = st('netconn'), m = cur();
  const status = !m.link ? 'Network cable unplugged' : !m.ip ? 'Identifying…' : m.ip.startsWith('169.254') ? 'Unidentified network' : S.DOMAIN;
  const adapters = `<div class="adapters"><button class="adapter ${s.ad !== 'wifi' ? 'on' : ''}" data-ad="eth"><div class="ti big" style="background:#1f6f8b">ETH</div><div><b>Ethernet</b><br><span class="${m.link && m.ip && !m.ip.startsWith('169.254') ? '' : 'neg'}">${esc(status)}</span><br><span class="small">Intel(R) Ethernet Connection I219-LM</span></div></button>
    ${m.laptop ? '<button class="adapter" data-ad="wifi"><div class="ti big" style="background:#6b7780">WiFi</div><div><b>Wi-Fi</b><br><span class="small">Not connected</span><br><span class="small">Intel(R) Wi-Fi 6 AX201</span></div></button>' : ''}
    <button class="adapter" data-ad="bt"><div class="ti big" style="background:#9ba7af">BT</div><div><b>Bluetooth Network Connection</b><br><span class="small">Disabled</span></div></button></div>`;
  let body = `<div class="wrow"><button class="wb" data-na="Disable this network device">Disable this network device</button><button class="wb" data-na="Diagnose">Diagnose this connection</button><button class="wb" data-na="Rename">Rename this connection</button><button class="wb" id="ncstat">View status of this connection</button><button class="wb" id="ncprop">Change settings of this connection</button></div>`;
  if (s.view === 'det') body += `<fieldset class="wfs"><legend>Ethernet Status</legend>${kvs([['IPv4 Connectivity', m.ip && !m.ip.startsWith('169.254') ? 'Internet' : 'No network access'], ['Media State', m.link ? 'Enabled' : 'Media disconnected'], ['Duration', '02:41:17'], ['Speed', m.link ? '1.0 Gbps' : '-']])}<div class="wrow"><button class="wb" id="ncdet">Details…</button><button class="wb" data-na="Wireless Properties">Properties</button><button class="wb" data-na="Disable">Disable</button><button class="wb" data-na="Diagnose">Diagnose</button></div>${s.det ? pre(s.det) : ''}</fieldset>`;
  if (s.view === 'items') body += `<fieldset class="wfs"><legend>Ethernet Properties</legend><p class="small">Connect using: Intel(R) Ethernet Connection I219-LM</p><p>This connection uses the following items:</p>${['Client for Microsoft Networks', 'File and Printer Sharing for Microsoft Networks', 'QoS Packet Scheduler', 'Internet Protocol Version 4 (TCP/IPv4)', 'Microsoft Network Adapter Multiplexor Protocol', 'Microsoft LLDP Protocol Driver', 'Internet Protocol Version 6 (TCP/IPv6)', 'Link-Layer Topology Discovery Responder', 'Link-Layer Topology Discovery Mapper I/O Driver'].map((x, i) => `<label class="chk"><input type="checkbox" ${i === 4 ? '' : 'checked'} disabled> <input type="radio" name="ncitem" value="${i}" ${s.item === i ? 'checked' : ''} aria-label="Select ${esc(x)}"> ${esc(x)}</label>`).join('')}
    <div class="wrow"><button class="wb" data-na="Install">Install…</button><button class="wb" data-na="Uninstall">Uninstall</button><button class="wb pri" id="ncitemprop">Properties</button></div></fieldset>`;
  if (s.view === 'prop') {
    const st4 = s.form || { mode: m.dhcp ? 'auto' : 'static', ip: m.ip, mask: m.mask || '255.255.255.0', gw: m.gw, dmode: m.dnsManual ? 'manual' : 'auto', d1: m.dns[0] || '', d2: m.dns[1] || '' };
    s.form = st4;
    body += `<fieldset class="wfs"><legend>Internet Protocol Version 4 (TCP/IPv4) Properties</legend><div class="wtabs"><button aria-selected="true">General</button><button data-na="Alternate Configuration">Alternate Configuration</button></div>
      <label class="chk"><input type="radio" name="ipm" value="auto" ${st4.mode === 'auto' ? 'checked' : ''}> Obtain an IP address automatically</label><label class="chk"><input type="radio" name="ipm" value="static" ${st4.mode === 'static' ? 'checked' : ''}> Use the following IP address:</label>
      <div class="wgrid"><label>IP address <input id="nip" value="${esc(st4.ip)}" ${st4.mode === 'auto' ? 'disabled' : ''}></label><label>Subnet mask <input id="nmask" value="${esc(st4.mask)}" ${st4.mode === 'auto' ? 'disabled' : ''}></label><label>Default gateway <input id="ngw" value="${esc(st4.gw)}" ${st4.mode === 'auto' ? 'disabled' : ''}></label></div>
      <label class="chk"><input type="radio" name="dnm" value="auto" ${st4.dmode === 'auto' ? 'checked' : ''} ${st4.mode === 'static' ? 'disabled' : ''}> Obtain DNS server address automatically</label><label class="chk"><input type="radio" name="dnm" value="manual" ${st4.dmode === 'manual' || st4.mode === 'static' ? 'checked' : ''}> Use the following DNS server addresses:</label>
      <div class="wgrid"><label>Preferred DNS server <input id="nd1" value="${esc(st4.d1)}" ${st4.dmode === 'auto' && st4.mode !== 'static' ? 'disabled' : ''}></label><label>Alternate DNS server <input id="nd2" value="${esc(st4.d2)}" ${st4.dmode === 'auto' && st4.mode !== 'static' ? 'disabled' : ''}></label></div>
      <label class="chk"><input type="checkbox" disabled> Validate settings upon exit</label>
      <div class="wrow"><button class="wb" data-na="Advanced TCP/IP Settings">Advanced…</button><span style="flex:1"></span><button class="wb pri" id="ncok">OK</button><button class="wb" id="nccancel">Cancel</button></div></fieldset>`;
  }
  return `<div class="smbar"><b>Control Panel › Network and Internet › Network Connections</b></div>${adapters}${body}`;
};
APPS.netconn.bind = root => {
  const s = st('netconn'), m = cur();
  on(root, '[data-na]', 'onclick', b => X.toast(b.dataset.na + ' is not needed for these tickets.'));
  on(root, '[data-ad]', 'onclick', b => { s.ad = b.dataset.ad; if (s.ad !== 'eth') X.toast(s.ad === 'wifi' ? 'Wi-Fi is not connected on this machine.' : 'This adapter is disabled.'); redraw(); });
  root.querySelector('#ncstat').onclick = () => { s.view = 'det'; s.det = ''; redraw(); };
  root.querySelector('#ncprop').onclick = () => { s.view = 'items'; s.item = null; redraw(); };
  const d = root.querySelector('#ncdet'); if (d) d.onclick = () => { s.det = out(quiet('ipconfig /all')); redraw(); };
  on(root, '[name=ncitem]', 'onchange', b => { s.item = +b.value; });
  const ip = root.querySelector('#ncitemprop'); if (ip) ip.onclick = () => { if (s.item === 3) { s.view = 'prop'; s.form = null; redraw(); } else if (s.item === 6) X.toast('IPv6 is left at its defaults here.'); else X.toast(s.item == null ? 'Select an item first.' : 'This component has no settings to change here.'); };
  if (s.view !== 'prop') return;
  const keep = () => { const f = s.form; ['ip', 'mask', 'gw', 'd1', 'd2'].forEach(k => { const e = root.querySelector('#n' + k); if (e && !e.disabled) f[k] = e.value.trim(); }); };
  on(root, '[name=ipm]', 'onchange', b => { keep(); s.form.mode = b.value; if (b.value === 'static') s.form.dmode = 'manual'; redraw(); });
  on(root, '[name=dnm]', 'onchange', b => { keep(); s.form.dmode = b.value; redraw(); });
  root.querySelector('#nccancel').onclick = () => { s.view = null; redraw(); };
  root.querySelector('#ncok').onclick = () => {
    keep(); const f = s.form; const via = 'Ethernet Properties › IPv4';
    if (f.mode === 'auto' && !m.dhcp) X.run('netsh interface ip set address "Ethernet" dhcp', via);
    if (f.mode === 'static') { if (!S.isIp(f.ip) || !S.isIp(f.mask)) return X.toast('Enter a valid IP address and subnet mask.'); if (f.ip !== m.ip || f.gw !== m.gw || m.dhcp) X.run('netsh interface ip set address "Ethernet" static ' + f.ip + ' ' + f.mask + (f.gw ? ' ' + f.gw : ''), via); }
    if (f.dmode === 'auto' && f.mode === 'auto' && m.dnsManual) X.run('netsh interface ip set dns "Ethernet" dhcp', via);
    if (f.dmode === 'manual' || f.mode === 'static') { const l = [f.d1, f.d2].filter(S.isIp); if (!l.length) return X.toast('Enter a DNS server address.'); if (l.join(',') !== m.dns.join(',') || !m.dnsManual) X.run('Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses ' + l.join(','), via); }
    s.view = null; redraw();
  };
};


/* ---------- Task Manager ---------- */
APPS.taskmgr.onopen = () => quiet('tasklist');
const SYSPROC = [['System', 4, '0.1 MB'], ['Registry', 120, '48.2 MB'], ['smss.exe', 412, '1.0 MB'], ['csrss.exe', 604, '5.1 MB'], ['wininit.exe', 688, '6.3 MB'], ['services.exe', 760, '9.8 MB'], ['lsass.exe', 776, '22.4 MB'], ['svchost.exe', 900, '28.1 MB'], ['svchost.exe', 952, '12.6 MB'], ['svchost.exe', 1204, '41.7 MB'], ['svchost.exe', 1388, '18.0 MB'], ['winlogon.exe', 1052, '7.7 MB'], ['dwm.exe', 1176, '64.3 MB'], ['MsMpEng.exe', 3020, '182.5 MB'], ['SearchIndexer.exe', 4116, '36.9 MB'], ['explorer.exe', 5512, '98.1 MB'], ['RuntimeBroker.exe', 6032, '15.2 MB'], ['taskmgr.exe', 7344, '24.0 MB']];
APPS.taskmgr.view = () => {
  const s = st('taskmgr'), m = cur(); s.tab = s.tab || 'proc';
  const procs = SYSPROC.map(([n, pid, mem]) => ({ name: n, pid, mem, status: 'Running', sys: 1 })).concat(m.services.Spooler.status === 'Running' ? [{ name: 'spoolsv.exe', pid: 2840, mem: '11.4 MB', status: 'Running', sys: 1 }] : []).concat(m.procs);
  let body = '';
  if (s.tab === 'proc' || s.tab === 'details') body = table(s.tab === 'proc' ? ['Name', 'Status', 'CPU', 'Memory', ''] : ['Name', 'PID', 'Status', 'User name', 'Memory', ''], procs.map((p, i) => `<tr class="sel ${s.sel === p.pid ? 'on' : ''}" data-pp="${p.pid}"><td>${esc(p.name)}</td>${s.tab === 'details' ? `<td>${esc(p.pid)}</td>` : ''}<td>${p.status === 'Not Responding' ? badge('Not responding', 'red') : ''}</td><td>${s.tab === 'proc' ? (p.name === 'svch0st.exe' || /upd|patch/.test(p.name) ? '38%' : (i * 7 % 3) / 10 + '%') : esc(p.sys ? 'SYSTEM' : m.user || 'it.tech')}</td><td>${esc(p.mem)}</td><td>${p.sys ? '' : ''}</td></tr>`))
    + `<div class="wrow"><button class="wb" id="tmend" ${s.sel == null ? 'disabled' : ''}>End task</button><button class="wb" data-na="Run new task">Run new task</button><button class="wb" data-na="Efficiency mode">Efficiency mode</button></div>`;
  if (s.tab === 'perf') body = kvs([['CPU', '14% 2.10 GHz'], ['Memory', '6.1/16.0 GB (38%)'], ['Disk 0 (C:)', 'SSD 2%'], ['Ethernet', m.link ? 'S: 0 R: 24.0 Kbps' : 'Not connected']]);
  if (s.tab === 'startup') body = table(['Name', 'Publisher', 'Status', 'Startup impact'], [['Microsoft OneDrive', 'Microsoft Corporation', 'Enabled', 'High'], ['Windows Security notification icon', 'Microsoft Corporation', 'Enabled', 'Low'], ['KH ERP Client updater', 'Karak House', 'Enabled', 'Low']].concat(m.procs.some(p => /svch0st|upd|patch/.test(p.name)) ? [[m.procs.find(p => /svch0st|upd|patch/.test(p.name)).name, '', 'Enabled', 'Not measured']] : []).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  if (s.tab === 'users') body = table(['User', 'Status', 'CPU', 'Memory'], [[m.user || 'it.tech', '', '3%', '512 MB']].map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  if (s.tab === 'svc') body = `<p class="small">Use the Services console for startup types and log on accounts.</p><div class="wrow"><button class="wb" data-open="services">Open Services</button></div>`;
  return `${tabs('taskmgr', [['proc', 'Processes'], ['perf', 'Performance'], ['startup', 'Startup apps'], ['users', 'Users'], ['details', 'Details'], ['svc', 'Services']])}${body}`;
};
APPS.taskmgr.bind = root => {
  const s = st('taskmgr');
  bindTabs(root, 'taskmgr');
  on(root, '[data-open]', 'onclick', b => openApp(b.dataset.open));
  on(root, '[data-na]', 'onclick', b => X.toast(b.dataset.na + ' is not needed here.'));
  on(root, '[data-pp]', 'onclick', r => { s.sel = +r.dataset.pp; redraw(); });
  const e = root.querySelector('#tmend'); if (e) e.onclick = () => {
    const m = cur(); const p = m.procs.find(x => x.pid === s.sel);
    if (!p) { X.toast(SYSPROC.some(x => x[1] === s.sel) || s.sel === 2840 ? 'Access is denied. (Ending a critical Windows process would shut down the computer.)' : 'Select a process.'); return; }
    act('taskkill /pid ' + p.pid + ' /f', 'Task Manager › End task'); s.sel = null; redraw();
  };
};


/* ---------- Credential Manager ---------- */
APPS.creds.onopen = () => quiet('cmdkey /list');
APPS.creds.view = () => { const m = cur(); return `<h3 class="wh">Windows Credentials</h3>${table(['Internet or network address', 'User', 'Saved', ''], m.creds.map(k => `<tr><td>${esc(k.target)}</td><td>${esc(k.user)}</td><td>${esc(k.note || '')}</td><td><button class="wb sm" data-rmc="${esc(k.target)}">Remove</button></td></tr>`), { empty: 'No Windows credentials saved.' })}`; };
APPS.creds.bind = root => on(root, '[data-rmc]', 'onclick', b => act('cmdkey /delete:' + b.dataset.rmc, 'Credential Manager › Remove'));

/* ---------- Date & Time ---------- */
APPS.datetime.onopen = () => { const s = st('datetime'); s.d = out(quiet('Get-Date')); s.w = out(quiet('w32tm /query /status')); };
APPS.datetime.view = () => {
  const s = st('datetime'), m = cur(), w = m.services.W32Time; s.tab = s.tab || 'dt';
  let body = '';
  if (s.tab === 'dt') body = `<div class="bigclock">${clock(m)}</div><div class="wrow"><button class="wb" id="dtchg">Change date and time…</button></div>${s.chg ? `<fieldset class="wfs"><legend>Date and Time Settings</legend><div class="wgrid"><label>Date <input id="dtd" value="${m.clockBad ? '01/01/2019' : '05/12/2026'}"></label><label>Time <input id="dtt" value="${m.clockBad ? '08:14' : '10:' + (31 + (m.clockSkew || 0))}"></label></div><div class="wrow"><button class="wb pri" id="dtset">OK</button><button class="wb" id="dtcancel">Cancel</button></div><p class="small">Domain computers normally take their time from the domain controller (Internet Time tab).</p></fieldset>` : ''}${kvs([['Time zone', '(UTC+05:00) Islamabad, Karachi'], ['Daylight saving time', 'Not observed in this time zone']])}<div class="wrow"><button class="wb" data-na="Change time zone">Change time zone…</button></div>`;
  if (s.tab === 'clocks') body = '<label class="chk"><input type="checkbox" disabled> Show this clock</label><label>Select time zone <select disabled><option>(UTC+04:00) Abu Dhabi, Muscat</option></select></label>';
  if (s.tab === 'inet') body = `<p>This computer is set to automatically synchronize with '${m.role === 'server' && m.services.NTDS ? 'time.windows.com' : 'HQ-DC01.' + esc(S.DOMAIN)}' (domain hierarchy).</p>${kvs([['Windows Time service', esc(w.status) + ' · startup ' + esc(w.start)], ['Time source', m.clockBad ? 'Local CMOS Clock' : m.clockSkew ? 'Free-running System Clock' : 'HQ-DC01.' + esc(S.DOMAIN)]])}<div class="wrow"><button class="wb pri" id="dtsync">Sync now</button></div>${s.w ? pre(s.w) : ''}`;
  return `${tabs('datetime', [['dt', 'Date and Time'], ['clocks', 'Additional Clocks'], ['inet', 'Internet Time']])}${body}`;
};
APPS.datetime.bind = root => { bindTabs(root, 'datetime'); on(root, '[data-na]', 'onclick', b => X.toast(b.dataset.na + ': domain computers take their time from the domain controller. Use Sync now.')); const cg = root.querySelector('#dtchg'); if (cg) cg.onclick = () => { st('datetime').chg = !st('datetime').chg; redraw(); }; const dc = root.querySelector('#dtcancel'); if (dc) dc.onclick = () => { st('datetime').chg = false; redraw(); }; const ds = root.querySelector('#dtset'); if (ds) ds.onclick = () => { act('Set-Date -Date ' + q(val(root, '#dtd') + ' ' + val(root, '#dtt')), 'Date & Time › Change date and time'); st('datetime').chg = false; APPS.datetime.onopen(); redraw(); }; const d = root.querySelector('#dtsync'); if (d) d.onclick = () => { act('w32tm /resync', 'Date & Time › Internet Time › Sync now'); APPS.datetime.onopen(); redraw(); }; };


/* ---------- Windows Security ---------- */
APPS.security.onopen = () => quiet('Get-MpComputerStatus');
APPS.security.view = () => {
  const s = st('security'), m = cur(); const a = m.av || { rt: true, threats: [] }; const act2 = a.threats.filter(t => t.found && t.status === 'Active'); s.tab = s.tab || 'home';
  const nav = [['home', 'Home'], ['virus', 'Virus & threat protection'], ['acct', 'Account protection'], ['fw', 'Firewall & network protection'], ['app', 'App & browser control'], ['dev', 'Device security'], ['perf', 'Device performance & health'], ['fam', 'Family options'], ['hist', 'Protection history']];
  let body = '';
  if (s.tab === 'home') body = `<h3 class="wh">Security at a glance</h3><div class="tiles2">${[['virus', 'Virus & threat protection', a.rt && !act2.length ? 'No action needed.' : 'Actions recommended.'], ['acct', 'Account protection', 'No action needed.'], ['fw', 'Firewall & network protection', 'No action needed.'], ['app', 'App & browser control', 'No action needed.'], ['dev', 'Device security', 'View status and manage hardware security features'], ['perf', 'Device performance & health', 'No action needed.']].map(([k, n, t]) => `<button class="sec ${/Actions/.test(t) ? 'warn' : ''}" data-sec="${k}"><b>${n}</b><br><span class="small">${t}</span></button>`).join('')}</div>`;
  if (s.tab === 'virus') body = `<h3 class="wh">Current threats</h3>${act2.length ? table(['Threat', 'Location', 'Status'], act2.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.path)}</td><td>${badge('Active', 'red')}</td></tr>`)) + '<div class="wrow"><button class="wb pri" id="avrm">Start actions</button></div>' : '<p>No current threats.</p>'}
    <p class="small">Last scan: ${a.scanned ? 'today' : '3 days ago'} (quick scan).</p><div class="wrow"><button class="wb" data-scan="QuickScan">Quick scan</button></div>
    <fieldset class="wfs"><legend>Scan options</legend><label class="chk"><input type="radio" name="scanopt" value="QuickScan" checked> Quick scan</label><label class="chk"><input type="radio" name="scanopt" value="FullScan"> Full scan</label><label class="chk"><input type="radio" name="scanopt" value="CustomScan" disabled> Custom scan</label><label class="chk"><input type="radio" disabled> Microsoft Defender Antivirus (offline scan)</label><div class="wrow"><button class="wb pri" id="avscan">Scan now</button></div></fieldset>
    <h3 class="wh">Virus & threat protection settings</h3><label class="chk"><input type="checkbox" id="avrt" ${a.rt ? 'checked' : ''}> Real-time protection ${a.rt ? '' : badge('Off', 'red')}</label><label class="chk"><input type="checkbox" checked disabled> Cloud-delivered protection</label><label class="chk"><input type="checkbox" checked disabled> Automatic sample submission</label><label class="chk"><input type="checkbox" checked disabled> Tamper Protection</label>
    <h3 class="wh">Virus & threat protection updates</h3><p class="small">Security intelligence version 1.421.1820.0, last update ${esc(a.sig || '05/12/2026 06:00')}</p>`;
  if (s.tab === 'hist') body = table(['Date', 'Threat', 'Status'], a.threats.filter(t => t.found || t.status !== 'Active').map(t => `<tr><td>05/12/2026</td><td>${esc(t.name)}</td><td>${t.status === 'Active' ? 'Active' : 'Quarantined'}</td></tr>`), { empty: 'No recent protection history.' });
  if (s.tab === 'fw') body = `${kvs([['Domain network', 'Firewall is on.'], ['Private network', 'Firewall is on.'], ['Public network', 'Firewall is on.']])}<div class="wrow"><button class="wb" data-open="firewall">Advanced settings</button></div>`;
  if (/acct|app|dev|perf|fam/.test(s.tab)) body = `<p>${{ acct: 'Windows Hello and dynamic lock are managed by your organisation.', app: 'Reputation-based protection is on. SmartScreen for Microsoft Edge is on.', dev: 'Core isolation: Memory integrity on. Security processor (TPM 2.0) ready.', perf: 'Storage capacity, battery life and apps: no issues.', fam: 'Family options are not available on work devices.' }[s.tab]}</p>`;
  return `<div class="split"><nav class="wtree">Windows Security${nav.map(([k, n]) => `<button data-sec="${k}" class="${s.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav><div class="wmain">${body}</div></div>`;
};
APPS.security.bind = root => {
  const s = st('security'), m = cur(); const a = m.av || { rt: true };
  on(root, '[data-sec]', 'onclick', b => { s.tab = b.dataset.sec; if (s.tab === 'virus' || s.tab === 'hist') quiet('Get-MpThreatDetection'); redraw(); });
  on(root, '[data-open]', 'onclick', b => openApp(b.dataset.open));
  const rt = root.querySelector('#avrt'); if (rt) rt.onchange = () => act('Set-MpPreference -DisableRealtimeMonitoring $' + (rt.checked ? 'false' : 'true'), 'Windows Security');
  const scan = t => { const r = act('Start-MpScan -ScanType ' + t, 'Windows Security'); X.toast(firstLine(out(r))); quiet('Get-MpThreatDetection'); };
  on(root, '[data-scan]', 'onclick', b => scan(b.dataset.scan));
  const sn = root.querySelector('#avscan'); if (sn) sn.onclick = () => scan((root.querySelector('[name=scanopt]:checked') || {}).value || 'QuickScan');
  const rm = root.querySelector('#avrm'); if (rm) rm.onclick = () => act('Remove-MpThreat', 'Windows Security › Start actions');
  void a;
};


/* ---------- Firewall ---------- */
APPS.firewall.onopen = () => quiet('Get-NetFirewallRule');
const FWIN = ['Core Networking - Destination Unreachable (ICMPv6-In)', 'Core Networking - Dynamic Host Configuration Protocol (DHCP-In)', 'Core Networking - Internet Group Management Protocol (IGMP-In)', 'Core Networking Diagnostics - ICMP Echo Request (ICMPv4-In)', 'File and Printer Sharing (Echo Request - ICMPv4-In)', 'File and Printer Sharing (SMB-In)', 'File and Printer Sharing (Spooler Service - RPC)', 'Remote Desktop - User Mode (TCP-In)', 'Remote Desktop - User Mode (UDP-In)', 'Remote Event Log Management (RPC)', 'Remote Service Management (RPC)', 'Windows Management Instrumentation (WMI-In)', 'Windows Remote Management (HTTP-In)'];
APPS.firewall.view = () => {
  const s = st('firewall'), m = cur(); s.tab = s.tab || 'in';
  const extra = m.services.NTDS ? ['Active Directory Domain Controller - LDAP (TCP-In)', 'Active Directory Domain Controller - SAM/LSA (NP-TCP-In)', 'DNS (TCP, Incoming)', 'DNS (UDP, Incoming)', 'Kerberos Key Distribution Center (TCP-In)'] : m.services.DHCPServer ? ['DHCP Server v4 (UDP-In)', 'DHCP Server Failover (TCP-In)'] : [];
  const rules = (m.fw || []).map(r => Object.assign({ mine: 1 }, r)).concat(FWIN.concat(extra).sort().map(n => ({ name: n, remote: 'Any', action: 'Allow', dir: 'Inbound' })));
  let body = '';
  if (s.tab === 'in') body = `${table(['Name', 'Group', 'Profile', 'Enabled', 'Action', 'Remote Address', ''], rules.map(r => `<tr><td>${r.mine ? '🛡 ' : ''}${esc(r.name)}</td><td>${r.mine ? '' : esc(r.name.split(' - ')[0].split(' (')[0])}</td><td>${r.mine ? 'All' : 'Domain'}</td><td>Yes</td><td>${lc(r.action) === 'block' ? badge('Block', 'red') : 'Allow'}</td><td>${esc(r.remote)}</td><td>${r.mine ? `<button class="wb sm" data-rmr="${esc(r.name)}">Delete</button>` : ''}</td></tr>`))}
    <div class="wrow"><button class="wb pri" id="fwnew">New Rule…</button><button class="wb" data-na="Filter by Profile">Filter by Profile</button><button class="wb" data-na="Filter by State">Filter by State</button></div>
    ${s.wiz ? `<fieldset class="wfs"><legend>New Inbound Rule Wizard</legend><label class="chk"><input type="radio" name="fwtype" checked> Custom (scope: remote IP address)</label><label class="chk"><input type="radio" disabled> Program</label><label class="chk"><input type="radio" disabled> Port</label><label class="chk"><input type="radio" disabled> Predefined</label>
      <div class="wgrid"><label>Which remote IP addresses does this rule apply to? <input id="fwip" placeholder="These IP addresses: e.g. 10.40.1.32"></label><label>Action <select id="fwa"><option value="Block">Block the connection</option><option value="Allow">Allow the connection</option></select></label><label>Name <input id="fwn" placeholder="Block infected PC"></label></div>
      <div class="wrow"><button class="wb pri" id="fwadd">Finish</button><button class="wb" id="fwcancel">Cancel</button></div></fieldset>` : ''}`;
  if (s.tab === 'out') body = table(['Name', 'Action'], ['Core Networking - DNS (UDP-Out)', 'Core Networking - Dynamic Host Configuration Protocol (DHCP-Out)', 'File and Printer Sharing (SMB-Out)', 'Network Discovery (UPnP-Out)'].map(n => `<tr><td>${esc(n)}</td><td>Allow</td></tr>`));
  if (s.tab === 'cs') body = '<p class="small">There are no items to show in this view.</p>';
  if (s.tab === 'mon') body = kvs([['Domain Profile is Active', 'Windows Defender Firewall is on.'], ['Inbound connections that do not match a rule', 'Blocked'], ['Outbound connections', 'Allowed']]);
  return `<div class="split"><nav class="wtree">Windows Defender Firewall with Advanced Security${[['in', 'Inbound Rules'], ['out', 'Outbound Rules'], ['cs', 'Connection Security Rules'], ['mon', 'Monitoring']].map(([k, n]) => `<button data-fwt="${k}" class="${s.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav><div class="wmain">${body}</div></div>`;
};
APPS.firewall.bind = root => {
  const s = st('firewall');
  on(root, '[data-fwt]', 'onclick', b => { s.tab = b.dataset.fwt; redraw(); });
  on(root, '[data-na]', 'onclick', b => X.toast(b.dataset.na + ' is not needed here.'));
  on(root, '[data-rmr]', 'onclick', b => act('Remove-NetFirewallRule -DisplayName ' + q(b.dataset.rmr), 'Firewall'));
  const f = (id, fn) => { const e = root.querySelector(id); if (e) e.onclick = fn; };
  f('#fwnew', () => { s.wiz = true; redraw(); }); f('#fwcancel', () => { s.wiz = false; redraw(); });
  f('#fwadd', () => { const ip = val(root, '#fwip'), n = val(root, '#fwn') || 'Block ' + ip; if (!S.isIp(ip)) return X.toast('Enter a single IP address.'); act('New-NetFirewallRule -DisplayName ' + q(n) + ' -Direction Inbound -RemoteAddress ' + ip + ' -Action ' + val(root, '#fwa'), 'New Inbound Rule Wizard'); s.wiz = false; redraw(); });
};


/* ---------- KH POS Console ---------- */
const MENU = [['Karak Chai', 180], ['Doodh Patti', 160], ['Chicken Karahi (Half)', 1450], ['Mutton Karahi (Half)', 2350], ['Chicken Tikka', 690], ['Seekh Kabab (4)', 780], ['Daal Mash', 520], ['Garlic Naan', 80], ['Roghni Naan', 90], ['Paratha', 70], ['Mint Margarita', 250], ['Gulab Jamun (2)', 220]];
APPS.pos.onopen = () => { st('pos').out = out(quiet('posctl status')); };
APPS.pos.view = () => {
  const s = st('pos'), m = cur(), env = X.env; s.tab = s.tab || 'sale'; s.bill = s.bill || [];
  const k = S.findFile(m, S.POSINI); const ini = k ? m.files[k] : ''; const a = m.services.KHPosAgent;
  const on = S.posOnline(env, m), agent = a.status === 'Running', fis = S.fiscalOk(env, m);
  const code = S.ini(ini, 'StoreCode'), till = m.name.slice(-1);
  const head = `<div class="poshead"><b>KH POS</b><span>${esc(S.ini(ini, 'StoreName') || code)} · Till ${esc(till)} · Cashier: ${esc((S.getU(env, m.user || '') || {}).name || 'Shift cashier')}</span><span class="pill ${on ? 'ok' : 'bad'}">${on ? '● ONLINE' : agent ? '● OFFLINE MODE' : '● AGENT NOT RUNNING'}</span><span class="pill ${fis ? 'ok' : 'warn'}">FBR ${fis ? 'OK' : 'PENDING ' + ((m.fiscal || {}).pending || 0)}</span><span>${clock(m)}</span></div>`;
  if (!agent && s.tab !== 'diag') return `${head}<div class="werr" style="margin:16px"><h3>Cannot connect to KH POS Agent</h3><p>The KH POS Agent service on this till is not running (status: ${esc(a.status)}, startup: ${esc(a.start)}). The till cannot take payments or reach the branch database until it is running.</p><div class="wrow"><button class="wb pri" id="posretry">Retry</button><button class="wb" data-ptab="diag">Diagnostics</button><button class="wb" data-open="services">Open Services</button></div></div>`;
  const nav = [['sale', 'Sale'], ['queue', 'Offline queue (' + (m.offlineQueue || 0) + ')'], ['day', 'Day end'], ['dev', 'Devices'], ['fbr', 'FBR fiscal'], ['set', 'Settings (manager)'], ['diag', 'Diagnostics'], ['about', 'About']];
  let body = '';
  const tot = s.bill.reduce((x, [n, p, q]) => x + p * q, 0);
  if (s.tab === 'sale') body = `${on ? '' : '<div class="posbanner">OFFLINE MODE: sales are saved on this till and will upload when it reconnects. Card payments are unavailable.</div>'}
    <div class="possale"><div class="posgrid">${MENU.map(([n, p], i) => `<button data-item="${i}"><b>${esc(n)}</b><span>Rs ${p}</span></button>`).join('')}</div>
    <div class="posbill"><h4>Table 6 · Dine-in</h4>${s.bill.length ? s.bill.map(([n, p, q], i) => `<div class="pbl"><span>${q} × ${esc(n)}</span><span>${(p * q).toLocaleString('en-US')}</span><button class="wb sm" data-rm="${i}" aria-label="Remove">×</button></div>`).join('') : '<p class="small">Tap items to add them to the bill.</p>'}
      <div class="pbl"><span>Sales tax 16%</span><span>${Math.round(tot * 0.16).toLocaleString('en-US')}</span><span></span></div><div class="pbl tot"><span>TOTAL</span><span>Rs ${Math.round(tot * 1.16).toLocaleString('en-US')}</span><span></span></div>
      <div class="wrow"><button class="wb pri" data-pay="cash" ${s.bill.length ? '' : 'disabled'}>Cash</button><button class="wb pri" data-pay="card" ${s.bill.length ? '' : 'disabled'}>Card</button><button class="wb" id="posvoid" ${s.bill.length ? '' : 'disabled'}>Void</button><button class="wb" id="posdrawer">No sale (open drawer)</button></div></div></div>`;
  if (s.tab === 'queue') body = `<p>${m.offlineQueue ? m.offlineQueue + ' bills were saved while the till was offline.' : 'No bills waiting. Everything is uploaded.'}</p>${table(['Bill', 'Time', 'Amount', 'Status'], Array.from({ length: Math.min(8, m.offlineQueue || 0) }, (_, i) => `<tr><td>${esc(code)}-0${till}-${118700 + i}</td><td>0${8 + (i >> 2)}:${String(10 + i * 7).slice(-2)}</td><td>Rs ${(1200 + i * 345).toLocaleString('en-US')}</td><td>${badge('Waiting', 'amber')}</td></tr>`), { empty: 'Queue is empty.' })}<div class="wrow"><button class="wb pri" id="possync" ${m.offlineQueue ? '' : 'disabled'}>Sync now</button></div>`;
  if (s.tab === 'day') body = `<h4>X report (current shift, not closed)</h4>${kvs([['Bills', String(41 + (m.offlineQueue || 0))], ['Cash sales', 'Rs 58,420'], ['Card sales', 'Rs 33,910'], ['Voids', '2 (Rs 640)'], ['Offline bills not uploaded', String(m.offlineQueue || 0)]])}<div class="wrow"><button class="wb" id="posx">Print X report</button><button class="wb pri" id="posz">Close day (Z report)</button></div>`;
  if (s.tab === 'dev') body = table(['Device', 'Connection', 'Status', ''], [['Receipt printer', 'Network · ' + esc(S.ini(ini, 'ReceiptPrinter') || 'Receipt-Front'), S.printerOk(env, m, S.ini(ini, 'ReceiptPrinter') || 'Receipt-Front') ? 'Ready' : 'Not ready', '<button class="wb sm" id="postp">Test print</button>'], ['Cash drawer', 'Via receipt printer (RJ11)', 'Closed', '<button class="wb sm" id="posdrawer2">Open</button>'], ['Customer display', 'USB', 'Connected', ''], ['Card terminal', 'Network', on ? 'Ready' : 'Offline (needs POS online)', ''], ['Barcode scanner', 'USB HID', 'Connected', '']].map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`));
  if (s.tab === 'fbr') body = `${pre(s.fbr || out(quiet('posctl fiscal')))}<div class="wrow"><button class="wb" id="fbrref">Refresh</button><button class="wb pri" id="fbrsync">Upload pending invoices</button></div>`;
  if (s.tab === 'set') { let sec = '';
    body = `<p class="small">Manager settings, stored in ${esc(k || S.POSINI)}. The POS agent reads them when it starts.</p><div class="wform">${ini.split('\n').map(l => { const h = /^\[(.+)\]/.exec(l); if (h) { sec = h[1]; return `<h4 style="margin:8px 0 0">${esc(sec)}</h4>`; } const kv2 = /^\s*(\w+)\s*=(.*)$/.exec(l); return kv2 ? `<label>${esc(kv2[1])} <input data-ini="${esc(kv2[1])}" value="${esc(kv2[2].trim())}"></label>` : ''; }).join('')}
    <div class="wrow"><button class="wb pri" id="possave">Save settings</button><button class="wb" id="postest">Test database connection</button></div></div>`; }
  if (s.tab === 'diag') body = `${pre(s.out || out(quiet('posctl status')))}<h4>Agent log (latest)</h4>${pre([agent ? '10:2' + (X.env.tick % 10) + ':04 INFO  Agent running, DB ' + (a.loadedIp || '-') + ':1433 ' + (on ? 'connected' : 'UNREACHABLE (retry in 30s)') : '03:20:02 WARN  Service stopped by Service Control Manager', '10:12:40 INFO  Receipt printer ' + (S.ini(ini, 'ReceiptPrinter') || 'Receipt-Front') + ' ' + (S.printerOk(env, m, S.ini(ini, 'ReceiptPrinter') || 'Receipt-Front') ? 'ready' : 'NOT READY'), '10:12:41 INFO  Fiscal bridge ' + (fis ? 'connected' : 'NOT CONNECTED'), '08:00:03 INFO  Config loaded from ' + (k || S.POSINI)].join('\n'))}
    <div class="wrow"><button class="wb" id="posref">Refresh</button><button class="wb pri" id="posrst">Restart POS agent</button><button class="wb" id="postest2">Test database connection</button><button class="wb" data-open="services">Open Services</button></div>`;
  if (s.tab === 'about') body = kvs([['Application', 'KH POS 6.2.14'], ['Agent', 'KHPosAgent 6.2.14 (' + esc(a.status) + ', ' + esc(a.start) + ')'], ['Terminal', esc(m.name) + ' · ' + esc(m.ip || 'no IP')], ['Branch server (pos.ini)', esc(S.ini(ini, 'ServerIP'))], ['Licence', 'Valid until 30/06/2027']]);
  return `${head}<div class="posbody"><nav class="posnav">${nav.map(([kk, n]) => `<button data-ptab="${kk}" class="${s.tab === kk ? 'on' : ''}">${esc(n)}</button>`).join('')}</nav><div class="wmain">${body}</div></div>`;
};
APPS.pos.bind = root => {
  const s = st('pos'), m = cur();
  on(root, '[data-ptab]', 'onclick', b => { s.tab = b.dataset.ptab; if (s.tab === 'diag') s.out = out(quiet('posctl status')); if (s.tab === 'fbr') s.fbr = out(quiet('posctl fiscal')); redraw(); });
  on(root, '[data-open]', 'onclick', b => openApp(b.dataset.open));
  on(root, '[data-item]', 'onclick', b => { const [n, p] = MENU[+b.dataset.item]; const e = s.bill.find(x => x[0] === n); if (e) e[2]++; else s.bill.push([n, p, 1]); redraw(); });
  on(root, '[data-rm]', 'onclick', b => { s.bill.splice(+b.dataset.rm, 1); redraw(); });
  on(root, '[data-pay]', 'onclick', b => {
    if (b.dataset.pay === 'card' && !S.posOnline(X.env, m)) return X.toast('Card terminal unavailable: the till is OFFLINE. Take cash or fix the connection.');
    const r = X.run('posctl bill', 'KH POS › Sale › ' + (b.dataset.pay === 'card' ? 'Card' : 'Cash')); s.bill = []; X.toast(firstLine(out(r))); redraw();
  });
  const f = (id, fn) => { const e = root.querySelector(id); if (e) e.onclick = fn; };
  f('#posvoid', () => { s.bill = []; redraw(); }); f('#posdrawer', () => X.toast('Cash drawer opened (no sale). Logged for the manager.')); f('#posdrawer2', () => X.toast('Cash drawer opened.'));
  f('#posretry', () => { s.out = out(quiet('posctl status')); X.toast(m.services.KHPosAgent.status === 'Running' ? 'Connected to the POS agent.' : 'Still cannot connect to KH POS Agent.'); redraw(); });
  f('#possync', () => { act('posctl sync', 'KH POS › Offline queue › Sync now'); });
  f('#posx', () => X.toast('X report printed.')); f('#posz', () => X.toast(S.posOnline(X.env, m) ? (m.offlineQueue ? 'Cannot close the day: ' + m.offlineQueue + ' offline bills are not uploaded yet.' : 'Day closed. Z report printed and sent to HQ.') : 'Cannot close the day while the till is OFFLINE.'));
  f('#postp', () => act('posctl testprint', 'KH POS › Devices › Test print'));
  f('#posref', () => { s.out = out(quiet('posctl status')); redraw(); });
  f('#posrst', () => { act('posctl restart', 'KH POS › Diagnostics'); s.out = out(quiet('posctl status')); redraw(); });
  const tdb = () => { const ip = S.ini(m.files[S.findFile(m, S.POSINI)], 'ServerIP'); const r = X.run('Test-NetConnection ' + ip + ' -Port 1433', 'KH POS › Test database connection'); X.toast(/TcpTestSucceeded\s*:\s*True/i.test(out(r)) ? 'Database ' + ip + ':1433 answered.' : 'No answer from ' + ip + ':1433.'); redraw(); };
  f('#postest', tdb); f('#postest2', tdb);
  f('#fbrref', () => { s.fbr = out(quiet('posctl fiscal')); redraw(); });
  f('#fbrsync', () => { act('posctl fiscal sync', 'KH POS › FBR'); s.fbr = out(quiet('posctl fiscal')); redraw(); });
  f('#possave', () => {
    const k = S.findFile(m, S.POSINI); if (!k) return; let t = m.files[k];
    root.querySelectorAll('[data-ini]').forEach(e => { const key = e.dataset.ini, v = e.value.trim(); t = t.replace(new RegExp('^(\\s*' + key + '\\s*=).*$', 'im'), '$1' + v); });
    if (t === m.files[k]) return X.toast('No changes.');
    S.writeFile(X.env, k, t); S.tickWorld(X.env, X.sc); X.log('KH POS › Settings saved to ' + k + ' (ServerIP=' + S.ini(t, 'ServerIP') + ')');
    X.toast('Settings saved. Restart the POS agent (Diagnostics) to load them.'); redraw();
  });
};

/* ---------- KH ERP Admin ---------- */
APPS.erp.view = () => {
  const s = st('erp'), env = X.env; s.tab = s.tab || 'sessions'; let body = '';
  if (s.tab === 'users') body = `<div class="wrow"><input id="erpu" placeholder="User name (e.g. kjaved)" value="${esc(s.u || '')}" aria-label="User"><button class="wb" id="erpgo">Look up</button>${s.u ? `<button class="wb" id="erpunl">Unlock ERP account</button>` : ''}</div>${s.uout ? pre(s.uout) : ''}`;
  if (s.tab === 'sessions') body = `${table(['Session', 'User', 'Host', 'Started', 'Last activity', 'State', ''], env.erp.sessions.map(x => `<tr><td>${esc(x.id)}</td><td>${esc(x.user)}</td><td>${esc(x.host)}</td><td>${esc(x.start)}</td><td>${esc(x.last)}</td><td>${/^idle/i.test(x.state) ? badge(x.state, 'grey') : /no heartbeat/.test(x.state) ? badge(x.state, 'amber') : esc(x.state)}</td><td><button class="wb sm" data-kill="${esc(x.id)}">End</button></td></tr>`), { empty: 'No active sessions.' })}
    <div class="wrow"><button class="wb" id="erpidle">End idle sessions</button></div>`;
  if (s.tab === 'lic') body = pre(s.lic || '');
  if (s.tab === 'sync') body = `${pre(s.sync || '')}<div class="wrow"><button class="wb pri" id="erpretry">Retry sync now</button></div>`;
  return `${tabs('erp', [['sessions', 'Sessions'], ['users', 'Users'], ['lic', 'Licences'], ['sync', 'Branch sync']])}${body}`;
};
APPS.erp.onopen = () => quiet('erpadmin sessions');
APPS.erp.bind = root => {
  const s = st('erp');
  on(root, '[data-wt]', 'onclick', b => { s.tab = b.dataset.wt; if (s.tab === 'lic') s.lic = out(quiet('erpadmin licences')); if (s.tab === 'sync') s.sync = out(quiet('erpadmin sync status')); if (s.tab === 'sessions') quiet('erpadmin sessions'); redraw(); });
  const f = (id, fn) => { const e = root.querySelector(id); if (e) e.onclick = fn; };
  const look = () => { s.u = val(root, '#erpu'); if (s.u) s.uout = out(quiet('erpadmin user ' + s.u)); redraw(); };
  f('#erpgo', look); const iu = root.querySelector('#erpu'); if (iu) iu.onkeydown = e => { if (e.key === 'Enter') look(); };
  f('#erpunl', () => { act('erpadmin unlock ' + s.u, 'KH ERP Admin'); s.uout = out(quiet('erpadmin user ' + s.u)); redraw(); });
  on(root, '[data-kill]', 'onclick', b => act('erpadmin kill-session ' + b.dataset.kill, 'KH ERP Admin › Sessions'));
  f('#erpidle', () => act('erpadmin kill-idle', 'KH ERP Admin › Sessions'));
  f('#erpretry', () => { act('erpadmin sync retry', 'KH ERP Admin › Sync'); s.sync = out(quiet('erpadmin sync status')); redraw(); });
};

/* ---------- KH Mail Admin ---------- */
APPS.mail.view = () => {
  const s = st('mail'), env = X.env; s.tab = s.tab || 'msgs';
  const users = Object.values(env.ad.users).filter(u => !/^svc_/.test(u.sam)).sort((a, b) => a.name.localeCompare(b.name));
  const sel = (id, v) => `<select id="${id}" aria-label="Mailbox"><option value="">Choose a mailbox…</option>${users.map(u => `<option value="${esc(u.sam)}" ${v === u.sam ? 'selected' : ''}>${esc(u.name)} (${esc(u.sam)})</option>`).join('')}</select>`;
  let body = '';
  if (s.tab === 'msgs') {
    const l = s.mb ? env.mail.messages.filter(x => x.to.some(t => lc(t) === lc(s.mb)) || lc(x.fromUser || '') === lc(s.mb)) : [];
    const msg = env.mail.messages.find(x => x.id === s.msg);
    body = `<div class="wrow">${sel('mbsel', s.mb)}</div>${s.mb ? table(['Id', 'Received', 'From', 'Subject'], l.map(x => `<tr class="sel ${s.msg === x.id ? 'on' : ''}" data-msg="${x.id}"><td>${x.id}</td><td>${esc(x.time)}</td><td>${esc(x.from)}</td><td>${esc(x.subject)}</td></tr>`), { empty: 'Mailbox is empty.' }) : '<p class="small">Pick a mailbox to see its messages.</p>'}
      ${msg ? `<div class="props"><h4>Message ${msg.id}: ${esc(msg.subject)}</h4><div class="wrow"><button class="wb" id="mhdr">Headers</button><button class="wb" id="mtrace">Message trace</button><button class="wb pri" id="mpurge">Purge from all mailboxes</button><button class="wb" id="mblock">Block sender domain</button></div>${s.mout ? pre(s.mout) : ''}</div>` : ''}`;
  }
  if (s.tab === 'users') {
    const u = s.us; const rules = u ? env.mail.rules[lc(u)] || [] : [];
    body = `<div class="wrow">${sel('usel', u)}</div>${u ? `<h4>Sign-in log</h4>${pre(s.sout || '')}<h4>Inbox rules</h4>${table(['Name', 'Condition', 'Action', 'Created', ''], rules.map(r => `<tr><td><code>${esc(JSON.stringify(r.name))}</code></td><td>${esc(r.cond)}</td><td>${esc(r.action)}</td><td>${esc(r.created || '')}</td><td><button class="wb sm" data-rmrule="${esc(r.name)}">Delete</button></td></tr>`), { empty: 'No inbox rules.' })}
      <div class="wrow"><button class="wb pri" id="mrevoke">Sign out all sessions</button><span class="small">Active sessions: ${env.mail.sessions[lc(u)] || 0}</span></div><p class="small">Reset the password in Active Directory before signing out sessions, or the attacker signs straight back in.</p>` : ''}`;
  }
  if (s.tab === 'block') body = `${table(['Blocked sender domains'], env.mail.blocked.map(d => `<tr><td>${esc(d)}</td></tr>`), { empty: 'None.' })}<div class="wrow"><input id="bdom" placeholder="domain.com" aria-label="Domain"><button class="wb pri" id="badd">Block</button></div>`;
  return `${tabs('mail', [['msgs', 'Messages'], ['users', 'Users & sign-ins'], ['block', 'Blocked senders']])}${body}`;
};
APPS.mail.bind = root => {
  const s = st('mail');
  on(root, '[data-wt]', 'onclick', b => { s.tab = b.dataset.wt; redraw(); });
  const mb = root.querySelector('#mbsel'); if (mb) mb.onchange = () => { s.mb = mb.value; s.msg = null; s.mout = ''; if (s.mb) quiet('Get-MailMessage -Mailbox ' + s.mb); redraw(); };
  on(root, '[data-msg]', 'onclick', r => { s.msg = +r.dataset.msg; s.mout = ''; G().focus = true; redraw(); });
  const f = (id, fn) => { const e = root.querySelector(id); if (e) e.onclick = fn; };
  f('#mhdr', () => { s.mout = out(quiet('Get-MailHeader -Id ' + s.msg)); redraw(); });
  f('#mtrace', () => { s.mout = out(quiet('Get-MessageTrace -Id ' + s.msg)); redraw(); });
  f('#mpurge', () => { act('Remove-MailMessage -Id ' + s.msg + ' -AllMailboxes', 'KH Mail Admin'); s.msg = null; redraw(); });
  f('#mblock', () => { const x = X.env.mail.messages.find(m => m.id === s.msg); const d = x && (/@([^>\s]+)/.exec(x.from) || [])[1]; if (d) act('New-BlockedSender -Domain ' + d, 'KH Mail Admin'); });
  const us = root.querySelector('#usel'); if (us) us.onchange = () => { s.us = us.value; if (s.us) { s.sout = out(quiet('Get-SignInLog -User ' + s.us)); quiet('Get-InboxRule -Mailbox ' + s.us); } redraw(); };
  on(root, '[data-rmrule]', 'onclick', b => act('Remove-InboxRule -Mailbox ' + s.us + ' -Name ' + q(b.dataset.rmrule), 'KH Mail Admin › Inbox rules'));
  f('#mrevoke', () => act('Revoke-UserSession -User ' + s.us, 'KH Mail Admin'));
  f('#badd', () => { const d = val(root, '#bdom'); if (d) act('New-BlockedSender -Domain ' + d, 'KH Mail Admin'); });
};

/* ---------- Settings ---------- */
APPS.settings.view = () => {
  const s = st('settings'), m = cur(); s.p = s.p || 'home';
  const cats = [['system', 'System', 'Display, sound, notifications, power'], ['devices', 'Bluetooth & devices', 'Printers, mouse, keyboard'], ['network', 'Network & internet', 'Ethernet, Wi-Fi, VPN'], ['personal', 'Personalisation', 'Background, colours, themes'], ['apps', 'Apps', 'Installed apps, default apps'], ['accounts', 'Accounts', 'Your accounts, sign-in options, work access'], ['time', 'Time & language', 'Date & time, region'], ['privacy', 'Privacy & security', 'Windows Security, permissions'], ['update', 'Windows Update', 'Updates, history, advanced options']];
  let body = '';
  if (s.p === 'home') body = `<div class="wrow"><input id="setq" placeholder="Find a setting" aria-label="Find a setting"><button class="wb" id="setgo">Search</button></div>${s.res ? `<div class="setres">${s.res.map(([k, n]) => `<button data-sp="${k}">${esc(n)}</button>`).join('') || '<p class="small">No results.</p>'}</div>` : ''}<div class="tiles2">${cats.map(([k, n, d]) => `<button class="sec" data-sp="${k}"><b>${n}</b><br><span class="small">${d}</span></button>`).join('')}</div>`;
  if (s.p === 'system') body = `<h3 class="wh">System › About</h3>${kvs([['Device name', esc(m.name)], ['Processor', 'Intel(R) Core(TM) i5-1245U'], ['Installed RAM', '16.0 GB'], ['System type', '64-bit operating system, x64-based processor'], ['Edition', esc(m.os)], ['Domain', esc(S.DOMAIN)]])}<div class="wrow">${['Display', 'Sound', 'Notifications', 'Power & battery', 'Storage', 'Remote Desktop', 'Clipboard'].map(x => `<button class="wb" data-na="${x}">${x}</button>`).join('')}</div>`;
  if (s.p === 'devices') body = `<div class="wrow"><button class="wb pri" data-open="printers">Printers & scanners</button>${['Bluetooth', 'Mouse', 'Touchpad', 'Typing', 'USB', 'AutoPlay'].map(x => `<button class="wb" data-na="${x}">${x}</button>`).join('')}</div>`;
  if (s.p === 'network') body = `${kvs([['Ethernet', m.link ? (m.ip && !m.ip.startsWith('169.254') ? 'Connected, ' + esc(S.DOMAIN) : 'No internet') : 'Not connected'], ['IPv4 address', esc(m.ip || '-')]])}<div class="wrow"><button class="wb pri" data-open="netconn">Advanced network settings › More network adapter options</button>${['Wi-Fi', 'VPN', 'Proxy', 'Airplane mode'].map(x => `<button class="wb" data-na="${x}">${x}</button>`).join('')}</div>`;
  if (s.p === 'apps') body = pre(out(quiet('Get-Package'))) + '<p class="small">Installed apps. Use File Explorer to run an installer (.msi).</p>';
  if (s.p === 'accounts') body = kvs([['Signed in', esc(S.NB + '\\' + (m.user || 'it.tech'))], ['Access work or school', 'Connected to ' + esc(S.NB) + ' Active Directory domain']]);
  if (s.p === 'time') body = `<div class="wrow"><button class="wb pri" data-open="datetime">Date & time</button><button class="wb" data-na="Language & region">Language & region</button><button class="wb" data-na="Typing">Typing</button></div>`;
  if (s.p === 'privacy') body = `<div class="wrow"><button class="wb pri" data-open="security">Windows Security</button><button class="wb" data-open="firewall">Windows Defender Firewall</button>${['Find my device', 'Device encryption', 'For developers', 'Location', 'Camera'].map(x => `<button class="wb" data-na="${x}">${x}</button>`).join('')}</div>`;
  if (s.p === 'update') body = `<p><b>You're up to date</b><br><span class="small">Last checked: today, 03:10</span></p><div class="wrow">${['Check for updates', 'Pause updates', 'Update history', 'Advanced options'].map(x => `<button class="wb" data-na="${x}">${x}</button>`).join('')}</div><p class="small">Some settings are managed by your organisation.</p>`;
  if (s.p === 'personal') body = '<p class="small">Some of these settings are managed by your organisation.</p>';
  return `<div class="smbar"><b>Settings${s.p !== 'home' ? ' › ' + esc(cats.find(c => c[0] === s.p)[1]) : ''}</b>${s.p !== 'home' ? '<button class="wb sm" data-sp="home">← Home</button>' : ''}</div>${body}`;
};
const SETIDX = [['printer', 'devices', 'Printers & scanners'], ['ip', 'network', 'Network adapter options (IPv4)'], ['dns', 'network', 'Change adapter DNS settings'], ['ethernet', 'network', 'Ethernet'], ['time', 'time', 'Date & time'], ['clock', 'time', 'Sync your clock'], ['virus', 'privacy', 'Virus & threat protection'], ['defender', 'privacy', 'Windows Security'], ['firewall', 'privacy', 'Firewall & network protection'], ['update', 'update', 'Windows Update'], ['app', 'apps', 'Installed apps'], ['about', 'system', 'About your PC'], ['name', 'system', 'Rename this PC'], ['remote', 'system', 'Remote Desktop'], ['account', 'accounts', 'Access work or school']];
APPS.settings.bind = root => {
  const s = st('settings');
  on(root, '[data-sp]', 'onclick', b => { s.p = b.dataset.sp; s.res = null; redraw(); });
  on(root, '[data-open]', 'onclick', b => openApp(b.dataset.open));
  on(root, '[data-na]', 'onclick', b => X.toast(b.dataset.na + ' is not needed for these tickets.'));
  const go = () => { const v = lc(val(root, '#setq')); s.res = v ? SETIDX.filter(x => v.includes(x[0]) || lc(x[2]).includes(v)).map(x => [x[1], x[2]]) : null; redraw(); };
  const g = root.querySelector('#setgo'); if (g) { g.onclick = go; root.querySelector('#setq').onkeydown = e => { if (e.key === 'Enter') go(); }; }
};


/* ---------- Computer Management ---------- */
APPS.compmgmt.view = () => {
  const s = st('compmgmt'), m = cur(); s.n = s.n || 'users';
  const nodes = [['tasks', 'System Tools › Task Scheduler'], ['events', 'System Tools › Event Viewer'], ['shares', 'System Tools › Shared Folders'], ['users', 'System Tools › Local Users and Groups'], ['perf', 'System Tools › Performance'], ['dev', 'System Tools › Device Manager'], ['disk', 'Storage › Disk Management'], ['svc', 'Services and Applications › Services']];
  let body = '';
  if (s.n === 'users') body = m.services.NTDS ? '<p>Local Users and Groups is not available on a domain controller. Use Active Directory Users and Computers.</p>' : table(['Name', 'Full Name', 'Description'], [['Administrator', '', 'Built-in account for administering the computer (disabled)'], ['DefaultAccount', '', 'A user account managed by the system.'], ['Guest', '', 'Built-in account for guest access (disabled)'], ['khadmin', 'KH Local Admin (LAPS)', 'Local admin, password managed by LAPS']].map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  if (s.n === 'shares') body = table(['Share Name', 'Folder Path', '# Client Connections'], [['ADMIN$', 'C:\\Windows', 0], ['C$', 'C:\\', 0], ['IPC$', '', 2]].concat(m.services.MSSQLSERVER ? [['POSBackup', 'D:\\Backup', 0]] : []).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  if (s.n === 'dev') body = table(['Device class', 'Devices'], [['Disk drives', 'NVMe SSD 512GB'], ['Display adapters', 'Intel(R) UHD Graphics'], ['Network adapters', 'Intel(R) Ethernet Connection I219-LM' + (m.laptop ? ', Intel(R) Wi-Fi 6 AX201' : '')], ['Print queues', m.printers.map(p => p.name).join(', ')], ['Processors', 'Intel(R) Core(TM) i5 x 8'], ['Universal Serial Bus controllers', 'USB xHCI Compliant Host Controller']].map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`));
  if (s.n === 'disk') body = table(['Volume', 'Layout', 'Type', 'File System', 'Status', 'Capacity', 'Free Space'], [['(C:)', 'Simple', 'Basic', 'NTFS', 'Healthy (Boot, Page File, Crash Dump, Primary Partition)', '475.8 GB', '312.4 GB'], ['Recovery', 'Simple', 'Basic', '', 'Healthy (Recovery Partition)', '750 MB', '750 MB']].map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
  if (s.n === 'perf') body = '<p class="small">Data Collector Sets and Reports. Not needed for these tickets.</p>';
  if (s.n === 'tasks' || s.n === 'events' || s.n === 'svc') body = `<div class="wrow"><button class="wb pri" data-open="${{ tasks: 'taskschd', events: 'events', svc: 'services' }[s.n]}">Open ${{ tasks: 'Task Scheduler', events: 'Event Viewer', svc: 'Services' }[s.n]}</button></div>`;
  return `<div class="split"><nav class="wtree">Computer Management (Local)${nodes.map(([k, n]) => `<button data-cn="${k}" class="${s.n === k ? 'on' : ''}">${n}</button>`).join('')}</nav><div class="wmain">${body}</div></div>`;
};
APPS.compmgmt.bind = root => { const s = st('compmgmt'); on(root, '[data-cn]', 'onclick', b => { s.n = b.dataset.cn; redraw(); }); on(root, '[data-open]', 'onclick', b => openApp(b.dataset.open)); };


/* ---------- Task Scheduler ---------- */
APPS.taskschd.view = () => {
  const m = cur(); const rows = [['GoogleUpdateTaskMachineCore', 'Ready', 'At log on of any user', '05/12/2026 08:02', 'The operation completed successfully. (0x0)'], ['KH-NightlyBackup', 'Ready', 'At 23:30 every day', '04/12/2026 23:30', 'The operation completed successfully. (0x0)'], ['MicrosoftEdgeUpdateTaskMachineUA', 'Ready', 'At 09:41 every day', '05/12/2026 09:41', 'The operation completed successfully. (0x0)'], ['OneDrive Reporting Task', 'Ready', 'At 10:15 every day', '05/12/2026 10:15', 'The operation completed successfully. (0x0)']]
    .concat(m.procs.some(p => /svch0st|upd|patch/.test(p.name)) ? [[m.procs.find(p => /svch0st|upd|patch/.test(p.name)).name.replace('.exe', '') + '_task', 'Running', 'At system startup', '05/12/2026 08:00', 'The task is currently running. (0x41301)']] : []);
  return `<div class="split"><nav class="wtree">Task Scheduler (Local)<button class="on">Task Scheduler Library</button><button>Microsoft › Windows</button></nav><div class="wmain">${table(['Name', 'Status', 'Triggers', 'Last Run Time', 'Last Run Result'], rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`))}<p class="small">Tip: a task you do not recognise that runs at startup can be how malware comes back after a reboot.</p></div></div>`;
};
APPS.taskschd.bind = () => {};


/* ---------- Browser ---------- */
const SECS = ['Open', 'WPA2-Personal', 'WPA2/WPA3-Personal', 'WPA3-Personal'];
const SEARCHERS = /^(www\.)?(google|bing|yahoo|duckduckgo|ask|search|baidu|yandex)(\.[a-z.]+)?$/i;
const BLOCKED = /(^|\.)(facebook|fb|instagram|youtube|youtu|tiktok|netflix|twitter|x|snapchat|twitch|reddit|primevideo|spotify|whatsapp|9gag|torrent[a-z]*|thepiratebay)\.(com|net|org|be|tv)$/i;
/* A small IT knowledge base. Every site in it is fictional (.example), written for this simulator. */
const KB = [
  { k: 'locked lockout account unlock ad active directory bad password', u: 'docs.winadmin.example/ad/account-lockout', t: 'Troubleshoot account lockouts in Active Directory', d: 'WinAdmin Docs', b: ['An account locks when bad password attempts reach the lockout threshold set in the Default Domain Policy.', 'Find it: Active Directory Users and Computers › Saved Queries › Locked-out users, or <code>Search-ADAccount -LockedOut</code>.', 'Unlock it on the Account tab ("Unlock account") or with <code>Unlock-ADAccount</code>. If it locks again, look for an old password saved on a phone, a mapped drive or Credential Manager on the user\'s PC.'] },
  { k: 'password expired reset change logon must change', u: 'docs.winadmin.example/ad/reset-password', t: 'Reset a user\'s password and require a change at next logon', d: 'WinAdmin Docs', b: ['Right-click the user › Reset Password, or select the user and use the Reset Password toolbar button.', 'Tick "User must change password at next logon" for a temporary password. Confirm who you are talking to before you reset anything.'] },
  { k: 'account expired expiry expiration contractor end date', u: 'docs.winadmin.example/ad/account-expiry', t: 'Account expires: extend or clear an expiry date', d: 'WinAdmin Docs', b: ['User Properties › Account tab › Account expires: Never, or End of a date.', 'PowerShell: <code>Clear-ADAccountExpiration</code> or <code>Set-ADAccountExpiration -DateTime</code>. Check with the manager before extending a leaver\'s account.'] },
  { k: 'group membership access denied share folder permission member of', u: 'docs.winadmin.example/ad/group-access', t: 'Give a user access to a shared folder with groups', d: 'WinAdmin Docs', b: ['Share permissions are granted to groups, not people. Add the user to the right group (Member Of tab › Add).', 'Group changes apply at the next sign-in, so the user must sign out and in again (or run klist purge).'] },
  { k: 'printer offline ip address changed moved port tcp/ip print', u: 'support.printco.example/kb/printer-offline-new-ip', t: 'Printer shows Offline after it was moved or got a new IP address', d: 'PrintCo Support', b: ['Windows prints to a TCP/IP port that stores the printer\'s IP address. If the printer now has a different address, the queue sends jobs to nowhere and shows Offline.', 'Find the printer\'s current IP from its front panel (Network › TCP/IP) or the DHCP leases.', 'Printer properties › Ports: add a Standard TCP/IP port for the new address, tick it, Apply. Then print a test page from the General tab.', 'When the PC is a user\'s laptop, connect to it with Remote Desktop so you can test from their session.'] },
  { k: 'spooler print spooler service stopped 0x000006ba printers disappear', u: 'docs.winadmin.example/print/spooler', t: 'Operation could not be completed (error 0x000006ba)', d: 'WinAdmin Docs', b: ['This error means the Print Spooler service is not running.', 'Services › Print Spooler › Start, and set Startup type to Automatic if someone changed it. Then clear stuck jobs if the queue is jammed.'] },
  { k: 'driver crash printer driver corrupt garbled receipt cut text only generic', u: 'support.printco.example/kb/driver-crash', t: 'Receipt prints half a bill or garbage after a driver update', d: 'PrintCo Support', b: ['Receipt printers need the vendor driver: a Generic / Text Only driver prints partial or unformatted bills.', 'Printer properties › Advanced › Driver: choose the correct driver (install it from the driver store with New Driver if needed). Check Printing preferences › Paper size matches the roll (80mm or 58mm).'] },
  { k: 'fbr invoice fiscal slip missing qr pos tax clock time skew', u: 'kb.posvendor.example/fbr/invoice-number-missing', t: 'Bill prints without the FBR invoice number or QR code', d: 'POS Vendor Knowledge Base', b: ['The fiscal bridge needs internet access, a running FbrFiscalBridge service and a correct system clock. TLS to the gateway fails when the clock is wrong.', 'Check: <code>posctl fiscal</code>, Services, and Date & Time › Internet Time › Sync now. After the fix, upload pending invoices.'] },
  { k: 'pos offline till server ip database serverip pos.ini branch', u: 'kb.posvendor.example/pos/offline', t: 'POS till shows OFFLINE: cannot reach branch database', d: 'POS Vendor Knowledge Base', b: ['The till reads ServerIP from pos.ini when the POS agent starts. If the branch server moved or failed over, point ServerIP at the server that is up and restart the agent.', 'Test the address first: <code>ping</code> and <code>Test-NetConnection -Port 1433</code>.'] },
  { k: 'dns not resolving dns server service stopped name resolution nslookup', u: 'docs.winadmin.example/dns/server-not-responding', t: 'Users cannot open internal sites: DNS server not responding', d: 'WinAdmin Docs', b: ['Test with <code>nslookup name server</code>. A timeout points at the DNS server itself.', 'On the DC: Services › DNS Server › Start. Check Event Viewer › DNS Server logs, and make sure clients have both DNS servers set.'] },
  { k: 'dhcp no ip 169.254 apipa scope full exhausted leases rogue', u: 'docs.winadmin.example/dhcp/scope-exhausted', t: 'PCs get 169.254.x.x: DHCP scope exhausted', d: 'WinAdmin Docs', b: ['A 169.254 address means the PC found no DHCP server or got no free lease.', 'DHCP › Scope › Display Statistics. If it is 100% in use, look at Address Leases for unknown names (phones, a rogue access point). Remove them, fix the cause, then <code>ipconfig /renew</code>.'] },
  { k: 'rdp remote desktop connect mstsc 3389 cannot connect', u: 'docs.winadmin.example/rdp/connect', t: 'Connect to a user\'s PC with Remote Desktop', d: 'WinAdmin Docs', b: ['Open Remote Desktop Connection (mstsc), type the computer name, Connect. The PC must be on, reachable and allow port 3389.', 'Use it to work in the user\'s session: test a print, check mapped drives, reproduce an error. Disconnect when done.'] },
  { k: 'service account logon failure 1069 password expired service did not start', u: 'docs.winadmin.example/services/logon-failure-1069', t: 'Service failed to start: error 1069 (logon failure)', d: 'WinAdmin Docs', b: ['The service runs as a domain account whose password expired or changed.', 'Reset the account password in AD (and consider Password never expires for service accounts), then update the password on the service\'s Log On tab and start it.'] },
  { k: 'access point wifi setup new ap ssid vlan guest isolation channel', u: 'support.apvendor.example/ap/first-setup', t: 'Set up a new access point: management IP, SSIDs and channels', d: 'AP Vendor Support', b: ['Browse to the AP\'s default address and sign in, then change the admin password first.', 'Give it a static management IP in the branch range, create staff and guest SSIDs (guest on its own VLAN with client isolation), use channels 1, 6 or 11 on 2.4 GHz, and Save & apply.'] },
  { k: 'switch port shutdown err-disabled interface down cisco no shutdown', u: 'forum.sysadmins.example/t/switch-port-down', t: 'Device on a switch port has no link: port administratively down', d: 'SysAdmins Forum', b: ['<code>show interfaces status</code> shows "disabled" for a port someone shut.', '<code>configure terminal</code>, <code>interface Gi0/x</code>, <code>no shutdown</code>, then <code>write memory</code>.'] },
  { k: 'router acl access list blocking 1433 sql deny', u: 'forum.sysadmins.example/t/acl-blocks-sql', t: 'Branch cannot reach HQ SQL: an ACL line is denying the port', d: 'SysAdmins Forum', b: ['<code>show access-lists</code> shows hit counts per line. A deny for tcp 1433 with rising hits is the culprit.', 'Remove the line with <code>ip access-list extended NAME</code> › <code>no &lt;seq&gt;</code> and save.'] },
  { k: 'phishing clicked link credentials email reset sessions mfa', u: 'security.incident.example/playbooks/phishing-click', t: 'Playbook: a staff member clicked a phishing link', d: 'Incident Response Playbooks', b: ['Reset the password, revoke sessions, check mailbox rules for forwarding, scan the PC, and block the sender and URL.', 'Ask the user what they entered. Record the timeline.'] },
  { k: 'ransomware encrypted files isolate network infected', u: 'security.incident.example/playbooks/ransomware', t: 'Playbook: ransomware on a workstation', d: 'Incident Response Playbooks', b: ['Isolate first: unplug the network cable or block the PC at the firewall. Do not pay and do not reboot.', 'Find the process and the scheduled task that starts it, remove the threat, and restore files from backup.'] },
  { k: 'erp licence license seats sessions sync erp', u: 'help.erpvendor.example/admin/licences', t: 'ERP: "No free licences" when staff sign in', d: 'ERP Vendor Help', b: ['Every signed-in user uses a seat. Stale sessions from closed PCs keep seats busy.', 'ERP Admin › Sessions: end idle sessions, or raise the seat count if the business bought more.'] }
];
function bUrl(raw) {
  let t = String(raw || '').trim(); if (!t) return { kind: 'newtab', url: '' };
  if (/^(about:|kh:)/i.test(t)) return { kind: 'newtab', url: '' };
  if (/\s/.test(t) || (!/[./:]/.test(t) && !/^(intranet|erp|helpdesk|localhost)$/i.test(t) && !SEARCHERS.test(t))) return { kind: 'search', q: t, url: 'https://search.example/?q=' + encodeURIComponent(t) };
  if (!/^[a-z]+:\/\//i.test(t)) t = (S.isIp(t.split(/[/:]/)[0]) || /^(intranet|erp|helpdesk|localhost)\b/i.test(t) || /\.local\b/i.test(t) ? 'http://' : 'https://') + t;
  const host = lc(t.replace(/^[a-z]+:\/\//i, '').replace(/[/:?#].*$/, '')); const path = (t.replace(/^[a-z]+:\/\/[^/]*/i, '') || '/');
  if (SEARCHERS.test(host) || host === 'search.example') { const q2 = /[?&]q=([^&]*)/.exec(t); return q2 && q2[1] ? { kind: 'search', q: decodeURIComponent(q2[1]), url: t } : { kind: 'searchhome', url: 'https://search.example/' }; }
  return { kind: 'site', url: t, host, path };
}
const errPage = (code, title, msg, tips) => `<div class="bpage berr"><div class="bico">🛈</div><h3>${title}</h3><p>${msg}</p>${tips ? `<p class="small">Try:</p><ul class="small">${tips.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}<p class="small bcode">${code}</p></div>`;
function bInternet(env, m) {
  if (!m.link) return 'ERR_INTERNET_DISCONNECTED';
  if (!m.ip || m.ip.startsWith('169.254')) return 'ERR_NETWORK_CHANGED';
  if (!S.reach(env, m, '8.8.8.8').ok) return 'ERR_INTERNET_DISCONNECTED';
  const dnsOk = m.dns.some(d => { const dd = d === '127.0.0.1' ? m.ip : d; const h = env.hosts[dd]; return S.reach(env, m, dd).ok && h && (h.dnsPublic || (h.dnsInternal && (!h.services || !h.services.DNS || h.services.DNS.status === 'Running'))); });
  return dnsOk ? '' : 'DNS_PROBE_FINISHED_BAD_CONFIG';
}
function searchPage(qq) {
  const words = lc(qq).split(/\W+/).filter(w => w.length > 2);
  const hits = KB.map(x => ({ x, n: words.filter(w => x.k.includes(w) || lc(x.t).includes(w)).length })).filter(h => h.n).sort((a, b) => b.n - a.n).map(h => h.x);
  const res = hits.length ? hits.slice(0, 6) : KB.slice(0, 3);
  return `<div class="bpage srch"><div class="srchbar"><b class="slogo">Web search</b><input id="bq" value="${esc(qq || '')}" aria-label="Search the web"><button class="wb" id="bqgo">Search</button></div>
    ${qq ? `<p class="small">About ${(hits.length * 41300 + 1720).toLocaleString('en-US')} results${hits.length ? '' : ' · no close matches, showing popular IT pages'}</p>${res.map(x => `<div class="sres"><span class="small">${esc(x.d)} · https://${esc(x.u)}</span><br><a href="#" data-go="https://${esc(x.u)}">${esc(x.t)}</a><p class="small">${x.b[0].replace(/<[^>]+>/g, '').slice(0, 170)}…</p></div>`).join('')}` : '<p class="small">Search IT how-tos, vendor support pages and forums.</p>'}</div>`;
}
function intranetPage(path, env) {
  const nav = window.ITDOCS ? window.ITDOCS.nav : [['/', 'Home'], ['/ipplan', 'Branch IP plan'], ['/printers', 'Printers'], ['/runbooks', 'IT runbooks'], ['/contacts', 'IT contacts']];
  let body = window.ITDOCS ? window.ITDOCS.page(path || '/', env, { table, kvs, esc }) || '' : '';
  if (path === '/' || path === '') body = `<h3>Welcome to the Karak House intranet</h3><p>Announcements</p><ul><li>Clifton branch reopening after renovation: new receipt printers installed.</li><li>Reminder: IT will never ask for your password by phone or email.</li><li>Month-end: ERP closes at 22:00 on the last day of the month.</li></ul>`;
  if (path.startsWith('/ipplan')) body = `<h3>Branch IP plan</h3>${table(['Branch', 'Subnet', 'Gateway', 'Server', 'Receipt printer', 'Office printer', 'AP mgmt', 'DHCP pool'], Object.keys(S.NETS).map(k => { const n = S.NETS[k]; return `<tr><td>${esc(k === 'HQ' ? 'Head Office' : (S.BRANCH[k] || [k])[0])}</td><td>${n}.0/24</td><td>${n}.1</td><td>${k === 'HQ' ? '10.0.0.10 (DC01), .11 (DC02)' : n + '.10 (primary), ' + n + '.11 (secondary)'}</td><td>${n}.60</td><td>${n}.61</td><td>${n}.5</td><td>${n}.100 - ${n}.200</td></tr>`; }))}<p class="small">Static range .2-.99, DHCP .100-.200. Ask the network team before you use a static address.</p>`;
  if (path.startsWith('/printers')) body = `<h3>Printers</h3>${table(['Name', 'Address', 'Model', 'Used for'], Object.values(env.hosts).filter(h => /-PRN-/.test(h.name)).map(h => `<tr><td>${esc(h.name)}</td><td>${esc(h.ip)}</td><td>${/RCPT/.test(h.name) ? 'Epson TM-T88VI (80mm)' : 'HP LaserJet M404'}</td><td>${/RCPT/.test(h.name) ? 'Customer bills, FBR slip' : 'Office, A4'}</td></tr>`))}<p class="small">Printers keep their reserved address. If one was moved, check its front panel for the address it has now.</p>`;
  if (path.startsWith('/runbooks')) body = `<h3>IT runbooks</h3><ol><li><b>Branch server down:</b> confirm with ping, point POS ServerIP at the secondary server, restart the POS agent, raise a hardware ticket.</li><li><b>DHCP failover:</b> if the branch DHCP server is down, start the DHCP Server role on the standby and check its scope.</li><li><b>New AP:</b> management IP .5 (second AP .6), staff SSID VLAN 20, guest SSID VLAN 30 with isolation, 2.4 GHz channel 1/6/11.</li><li><b>Printer moved:</b> update the TCP/IP port on each PC that uses it. Use Remote Desktop to test from the user's own session.</li><li><b>Suspected malware:</b> isolate first, then investigate.</li></ol>`;
  if (path.startsWith('/contacts')) body = `<h3>IT contacts</h3>${table(['Team', 'Extension', 'Hours'], [['Service desk', '1100', '08:00 - 23:00'], ['Network team', '1140', '09:00 - 18:00'], ['ERP support', '1160', '09:00 - 18:00'], ['Security (urgent)', '1199', '24/7']].map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`))}`;
  return `<div class="bpage intra"><div class="ihead">Karak House intranet <span>${nav.map(([p, n]) => `<a href="#" data-go="http://intranet.karakhouse.local${p}">${n}</a>`).join('')}</span></div>${body || '<h3>404</h3><p>Page not found.</p>'}</div>`;
}
function devicePage(env, h, d, url) {
  if (d && d.type === 'ap') return apPage(d);
  if (d) return errPage('ERR_CONNECTION_REFUSED', 'This site can\'t be reached', `<b>${esc(h.ip)}</b> refused to connect. The web interface on ${esc(d.name)} is disabled.`, ['Manage this device over SSH: <code>ssh ' + esc(h.ip) + '</code> in PowerShell']);
  if (/-PRN-/.test(h.name)) return `<div class="bpage ews"><div class="aphead">${/RCPT/.test(h.name) ? 'Epson TM-T88VI' : 'HP LaserJet M404'} · Embedded Web Server · ${esc(h.name)}</div>${kvs([['Status', 'Ready'], ['IP address', esc(h.ip) + ' (DHCP reservation)'], ['Host name', esc(h.name)], ['Toner / paper', /RCPT/.test(h.name) ? 'Paper roll OK' : 'Black toner 62%'], ['Pages printed', '18,402'], ['Raw port 9100', 'Enabled']])}<p class="small">Settings are locked by the administrator.</p></div>`;
  if (/^(10\.0\.0\.30)$/.test(h.ip) || /intranet|erp|helpdesk/.test(url)) return null;
  if ((h.ports || []).includes(80) || (h.ports || []).includes(443)) return `<div class="bpage"><h3>IIS Windows Server</h3><p class="small">Internet Information Services: default page on ${esc(h.name || h.ip)}.</p></div>`;
  return errPage('ERR_CONNECTION_REFUSED', 'This site can\'t be reached', `<b>${esc(h.name || h.ip)}</b> refused to connect.`, ['Checking the address', 'Checking whether a web server runs on this machine']);
}
function sitePage(u, env, m) {
  const host = u.host;
  if (BLOCKED.test(host)) return `<div class="bpage berr blk"><div class="bico">⛔</div><h3>This site is blocked</h3><p><b>${esc(host)}</b> is in the category <b>Social media &amp; streaming</b>, which is blocked on Karak House devices by the web filter.</p><p class="small">If you need it for work, raise a request with the service desk (ext. 1100).</p></div>`;
  const internal = S.isIp(host) || host.endsWith('.local') || !host.includes('.') ;
  if (internal) {
    if (!m.link) return errPage('ERR_INTERNET_DISCONNECTED', 'No internet', 'There is something wrong with the proxy server, or the address is incorrect.', ['Checking the network cables, modem and router', 'Reconnecting to Wi-Fi']);
    const r = S.resolve(env, m, host);
    if (!r.ok) return errPage(r.r === 'nx' ? 'DNS_PROBE_FINISHED_NXDOMAIN' : 'DNS_PROBE_FINISHED_NO_INTERNET', 'This site can\'t be reached', r.r === 'nx' ? `<b>${esc(host)}</b>'s server IP address could not be found.` : `<b>${esc(host)}</b>: the DNS server did not respond.`, ['Checking the address', 'Checking the DNS server settings: <code>nslookup ' + esc(host) + '</code>', 'Running Windows Network Diagnostics']);
    const rc = S.reach(env, m, r.ip);
    if (!rc.ok) return errPage('ERR_CONNECTION_TIMED_OUT', 'This site can\'t be reached', `<b>${esc(host)}</b> took too long to respond.`, ['Checking the connection: <code>ping ' + esc(r.ip) + '</code>', 'Checking that the device is powered on', 'Checking the default gateway and firewall']);
    const h = env.hosts[r.ip] || {}; const d = h.dev ? S.dev(env, h.dev) : null;
    const w = WEB.find(x => x.internal && x.match(host, r.ip, env, u)); if (w) { st('browser').web = w.id; return w.view(u, env, m, r.ip); }
    if (r.ip === '10.0.0.30') {
      if (/^erp/.test(host)) return erpWeb();
      if (/^helpdesk/.test(host)) return `<div class="bpage intra"><div class="ihead">Karak House Service Desk portal</div><h3>Raise a request</h3><p class="small">Staff can raise requests here or call ext. 1100. You are signed in as an IT technician, so new requests go to the same queue you are working.</p>${kvs([['Open tickets in your queue', 'see the ticket dashboard'], ['Service status', 'ERP: up · Mail: up · POS sync: up']])}</div>`;
      return intranetPage(u.path, env);
    }
    return devicePage(env, h, d, host) || intranetPage(u.path, env);
  }
  const net = bInternet(env, m);
  if (net === 'ERR_INTERNET_DISCONNECTED') return errPage(net, 'No internet', 'Your computer is not connected to the internet.', ['Checking the network cable', 'Checking the default gateway: <code>ipconfig</code>, <code>ping ' + esc(m.gw || 'gateway') + '</code>', 'Running Windows Network Diagnostics']);
  if (net === 'ERR_NETWORK_CHANGED') return errPage(net, 'Your connection was interrupted', 'A network change was detected (no valid IP address).', ['<code>ipconfig /renew</code>']);
  if (net) return errPage(net, 'This site can\'t be reached', `<b>${esc(host)}</b>'s DNS address could not be found. The DNS server is not responding.`, ['Checking the DNS settings on the network adapter', '<code>nslookup ' + esc(host) + '</code>']);
  const w = WEB.find(x => !x.internal && x.match(host, null, env, u)); if (w) { st('browser').web = w.id; return w.view(u, env, m); }
  const kb = KB.find(x => ('https://' + x.u).startsWith('https://' + host + (u.path === '/' ? '' : u.path)) && u.path !== '/') || KB.find(x => x.u === host + u.path);
  if (kb) return `<div class="bpage doc"><div class="dhead">${esc(kb.d)}</div><h3>${esc(kb.t)}</h3>${kb.b.map(p => `<p>${p}</p>`).join('')}<p class="small">Was this page helpful? · Related: ${KB.filter(x => x !== kb && x.d === kb.d).slice(0, 2).map(x => `<a href="#" data-go="https://${esc(x.u)}">${esc(x.t)}</a>`).join(' · ')}</p></div>`;
  if (host === 'fiscal-gateway.example') return `<div class="bpage"><pre class="wpre">{"status":"ok","service":"fiscal-gateway","message":"POST invoices to /api/v1/invoices. Browsers are not supported."}</pre></div>`;
  const list = KB.filter(x => x.u.startsWith(host + '/'));
  if (list.length) return `<div class="bpage doc"><div class="dhead">${esc(list[0].d)}</div><h3>${esc(list[0].d)}: articles</h3><ul>${list.map(x => `<li><a href="#" data-go="https://${esc(x.u)}">${esc(x.t)}</a></li>`).join('')}</ul></div>`;
  return `<div class="bpage"><h3>${esc(host)}</h3><p>The page loaded (HTTP 200, 0.4 s).</p><p class="small">This simulator does not keep copies of real websites. Use the Web search home page to find IT help pages, or the bookmarks bar for Karak House sites.</p></div>`;
}
function erpWeb() {
  return `<div class="bpage intra"><div class="ihead">KH ERP (web)</div><div class="wform" style="max-width:320px"><h3>Sign in</h3><label>User name <input id="erpu" placeholder="${esc(S.NB)}\\user"></label><label>Password <input type="password" id="erpp" autocomplete="off"></label><div class="wrow"><button class="wb pri" id="erplogin">Sign in</button></div><p class="small">Administrators: use the KH ERP Admin tool for licences, sessions and sync.</p></div></div>`;
}
APPS.browser.view = () => {
  const s = st('browser'), env = X.env, m = cur(); s.hist = s.hist || ['']; s.hi = s.hi == null ? 0 : s.hi;
  const url = s.hist[s.hi] || ''; const u = bUrl(url);
  let page;
  if (u.kind === 'newtab') page = `<div class="bpage srch"><div class="srchbar"><b class="slogo">Web search</b><input id="bq" aria-label="Search the web" placeholder="Search the web"><button class="wb" id="bqgo">Search</button></div><div class="tiles2">${[['http://intranet.karakhouse.local', 'Intranet'], ['http://erp.karakhouse.local', 'ERP'], ['http://helpdesk.karakhouse.local', 'Service desk'], ['http://intranet.karakhouse.local/ipplan', 'Branch IP plan']].map(([l, n]) => `<button class="sec" data-go="${l}"><b>${n}</b><br><span class="small">${esc(l.replace('http://', ''))}</span></button>`).join('')}</div></div>`;
  else if (u.kind === 'search' || u.kind === 'searchhome') { const net = bInternet(env, m); page = net ? errPage(net, net === 'ERR_INTERNET_DISCONNECTED' ? 'No internet' : 'This site can\'t be reached', net === 'ERR_INTERNET_DISCONNECTED' ? 'Your computer is not connected to the internet.' : 'search.example\'s DNS address could not be found.', ['Checking the network cable and the default gateway', 'Running <code>ipconfig /all</code>']) : searchPage(u.q || ''); }
  else page = sitePage(u, env, m);
  const lock = /^https/i.test(url) ? '🔒' : url ? 'ⓘ' : '';
  return `<div class="brow"><button class="wb sm" id="bback" ${s.hi > 0 ? '' : 'disabled'} aria-label="Back">←</button><button class="wb sm" id="bfwd" ${s.hi < s.hist.length - 1 ? '' : 'disabled'} aria-label="Forward">→</button><button class="wb sm" id="brel" aria-label="Reload">⟳</button><span class="small">${lock}</span><input id="burl" value="${esc(u.kind === 'search' ? url : url)}" placeholder="Search or type a web address" aria-label="Address"><button class="wb" id="bgo">Go</button></div>
    <div class="bmarks">${[['', '★ New tab'], ['http://intranet.karakhouse.local', 'Intranet'], ['http://erp.karakhouse.local', 'ERP'], ['http://helpdesk.karakhouse.local', 'Service desk'], ['https://search.example/', 'Web search']].concat(m.name.startsWith('HQ-') ? [['https://kh-fw01.karakhouse.local', 'KH-FW01 firewall'], ['http://hq-mon01.karakhouse.local:3000', 'Grafana'], ['https://admin.m365.example', 'M365 admin'], ['https://console.aws.example/ec2', 'AWS console']] : []).map(([l, n]) => `<a href="#" data-go="${l}">${n}</a>`).join('')}</div>${page}`;
};
function apPage(d) {
  const s = st('browser'); const logged = s.login === d.name + '|' + d.admin.pw; s.aptab = s.aptab || 'status';
  if (!logged) return `<div class="bpage ap"><div class="aphead">${esc(d.model)} · ${esc(d.name)}</div><div class="wform" style="max-width:320px"><h3>Sign in</h3><label>User name <input id="apu" value="admin"></label><label>Password <input type="password" id="appw0" autocomplete="off"></label><div class="wrow"><button class="wb pri" id="aplogin">Sign in</button><button class="wb" id="apvault">Fill from IT password vault</button></div>${d.admin.def ? '<p class="small">Factory default credentials are printed on the label: admin / admin.</p>' : ''}</div></div>`;
  let body = '';
  if (s.aptab === 'status') body = `${kvs([['Model', esc(d.model)], ['Firmware', esc(d.fw)], ['Management IP', esc(d.mgmt.ip) + ' (' + esc(d.mgmt.mode) + ')'], ['Gateway', esc(d.mgmt.gw)], ['2.4 GHz channel', esc(d.radio.ch24)], ['5 GHz channel', esc(d.radio.ch5)], ['Uptime', '3 days, 04:12'], ['Connected clients', String(4 + d.name.length % 9)], ['Config', d.saved ? 'Saved' : '<b class="neg">Unsaved changes</b>']])}
    <h4>Nearby networks (2.4 GHz scan)</h4>${table(['SSID', 'Channel', 'Signal'], (d.survey || []).map(x => `<tr><td>${esc(x.ssid)}</td><td>${esc(x.ch)}</td><td>${esc(x.sig)} dBm</td></tr>`), { empty: 'No other networks heard.' })}`;
  if (s.aptab === 'wifi') body = d.ssids.map((x, i) => `<fieldset class="wfs"><legend>SSID ${i + 1}</legend><div class="wgrid">
      <label>Network name <input data-ss="${i}.name" value="${esc(x.name)}"></label><label>Security <select data-ss="${i}.sec">${SECS.map(o => `<option ${o === x.sec ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
      <label>Passphrase <input data-ss="${i}.key" value="${esc(x.key)}"></label><label>VLAN ID <input data-ss="${i}.vlan" value="${esc(x.vlan)}" inputmode="numeric"></label><label>Band <select disabled><option>2.4 GHz + 5 GHz</option></select></label><label>Max clients <input value="64" disabled></label></div>
      <label class="chk"><input type="checkbox" data-ss="${i}.iso" ${x.iso ? 'checked' : ''}> Client isolation</label><label class="chk"><input type="checkbox" data-ss="${i}.hidden" ${x.hidden ? 'checked' : ''}> Hide SSID</label><label class="chk"><input type="checkbox" data-ss="${i}.on" ${x.on ? 'checked' : ''}> Enabled</label><label class="chk"><input type="checkbox" disabled> Fast roaming (802.11r)</label><label class="chk"><input type="checkbox" checked disabled> Band steering</label>
      <div class="wrow"><button class="wb" data-ssave="${i}">Apply SSID ${i + 1}</button><button class="wb" data-sdel="${i}">Delete</button></div></fieldset>`).join('') + `<div class="wrow"><input id="apnew" placeholder="New SSID name" aria-label="New SSID name"><button class="wb" id="apadd">Add SSID</button></div>`;
  if (s.aptab === 'radio') body = `<div class="wform"><label>2.4 GHz channel <select id="apc24">${['Auto', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(c => `<option ${String(c) === String(d.radio.ch24) ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>2.4 GHz channel width <select disabled><option>20 MHz</option></select></label><label>2.4 GHz transmit power <select disabled><option>Medium</option></select></label><label>5 GHz channel <select id="apc5">${['Auto', 36, 40, 44, 48, 149, 153, 157, 161].map(c => `<option ${String(c) === String(d.radio.ch5) ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>5 GHz channel width <select disabled><option>80 MHz</option></select></label><label>Country <select disabled><option>Pakistan (PK)</option></select></label><div class="wrow"><button class="wb" id="apradio">Apply</button></div></div>`;
  if (s.aptab === 'mgmt') body = `<div class="wform"><label>Management IP (static) <input id="apip" value="${esc(d.mgmt.ip)}"></label><label>Subnet mask <input value="255.255.255.0" disabled></label><label>Gateway <input id="apgw" value="${esc(d.mgmt.gw)}"></label><label>Management VLAN <input value="1" disabled></label><div class="wrow"><button class="wb" id="apmgmt">Apply</button></div>
    <fieldset class="wfs"><legend>Admin password</legend><label>New password <input type="password" id="apnp" autocomplete="new-password"></label><div class="wrow"><button class="wb" id="appw">Change password</button></div><p class="small">At least 12 characters.</p></fieldset>
    <fieldset class="wfs"><legend>Services</legend><label class="chk"><input type="checkbox" checked disabled> HTTPS management</label><label class="chk"><input type="checkbox" disabled> SSH</label><label class="chk"><input type="checkbox" disabled> SNMP</label><label>NTP server <input value="10.0.0.10" disabled></label><label>Syslog server <input disabled></label></fieldset></div>`;
  if (s.aptab === 'clients') body = table(['Client', 'SSID', 'Signal', 'IP'], Array.from({ length: 3 + d.name.length % 4 }, (_, i) => `<tr><td>${['POS-Tablet', 'Manager-Phone', 'Kitchen-Display', 'Staff-Phone', 'Laptop', 'Rider-Phone'][i]}</td><td>${esc((d.ssids[i % Math.max(1, d.ssids.length)] || { name: '-' }).name)}</td><td>-${52 + i * 6} dBm</td><td>${esc(d.mgmt.ip.split('.').slice(0, 3).join('.'))}.${120 + i}</td></tr>`));
  if (s.aptab === 'sys') body = `<div class="wrow"><button class="wb" data-apna="Firmware upgrade">Firmware upgrade</button><button class="wb" data-apna="Backup configuration">Backup configuration</button><button class="wb" data-apna="Reboot">Reboot</button><button class="wb" data-apna="Factory reset">Factory reset</button></div><p class="small">Time zone: (UTC+05:00) Karachi · LED: On</p>`;
  return `<div class="bpage ap"><div class="aphead">${esc(d.model)} · ${esc(d.name)} <span>${d.saved ? '' : '<b class="neg">Unsaved changes</b> '}<button class="wb pri" id="apsave">Save &amp; apply</button></span></div>
    <div class="wtabs">${[['status', 'Status'], ['wifi', 'Wireless'], ['radio', 'Radio'], ['clients', 'Clients'], ['mgmt', 'Management'], ['sys', 'System']].map(([k, n]) => `<button data-at="${k}" aria-selected="${s.aptab === k}">${n}</button>`).join('')}</div>${body}</div>`;
}
APPS.browser.bind = root => {
  const s = st('browser'), env = X.env;
  const nav = raw => { const u = bUrl(raw); s.hist = s.hist.slice(0, s.hi + 1).concat(u.url); s.hi = s.hist.length - 1; if (u.url) X.note('browse ' + u.url); redraw(); };
  root.querySelector('#bgo').onclick = () => nav(val(root, '#burl')); root.querySelector('#burl').onkeydown = e => { if (e.key === 'Enter') nav(val(root, '#burl')); };
  root.querySelector('#bback').onclick = () => { if (s.hi > 0) { s.hi--; redraw(); } };
  root.querySelector('#bfwd').onclick = () => { if (s.hi < s.hist.length - 1) { s.hi++; redraw(); } };
  root.querySelector('#brel').onclick = () => redraw();
  on(root, '[data-go]', 'onclick', (a, e) => { if (e) e.preventDefault(); nav(a.dataset.go); });
  const qg = root.querySelector('#bqgo'); if (qg) { const go = () => { const v = val(root, '#bq'); if (v) nav('https://search.example/?q=' + encodeURIComponent(v)); }; qg.onclick = go; root.querySelector('#bq').onkeydown = e => { if (e.key === 'Enter') go(); }; }
  const el = root.querySelector('#erplogin'); if (el) el.onclick = () => X.toast('Sign-in failed: this page is for store staff. Use the KH ERP Admin tool for admin tasks.');
  on(root, '[data-apna]', 'onclick', b => X.toast(b.dataset.apna + ' is not needed for these tickets.'));
  const u = bUrl(s.hist[s.hi] || ''); if (u.kind !== 'site') return;
  const wb = s.web && WEB.find(x => x.id === s.web); if (wb && root.querySelector('[data-web="' + wb.id + '"]')) { wb.bind(root, u, env, nav); return; }
  const host = u.host; const r = S.resolve(env, cur(), host); const h = r.ok ? env.hosts[r.ip] : null; const d = h && h.dev ? S.dev(env, h.dev) : null;
  if (!d || d.type !== 'ap') return;
  const set = (key, v, label) => { const r = S.apSet(env, d.name, key, v); X.log('AP web admin (' + d.name + '): ' + (label || key + ' = ' + v) + (r ? '  -> ' + r : '')); S.tickWorld(env, X.sc); if (r) X.toast(r); return r; };
  const f = (id, fn) => { const e = root.querySelector(id); if (e) e.onclick = fn; };
  f('#apvault', () => { const i = root.querySelector('#appw0'); if (i) i.value = d.admin.def ? '' : 'K@rak-Net-2026!'; if (d.admin.def) X.toast('No vault entry for this device yet (it is not commissioned). Try the factory default on its label.'); });
  f('#aplogin', () => { const p = root.querySelector('#appw0').value; const r = set('login', p, 'sign in'); if (!r) { s.login = d.name + '|' + d.admin.pw; s.aptab = 'status'; } redraw(); });
  on(root, '[data-at]', 'onclick', b => { s.aptab = b.dataset.at; redraw(); });
  f('#apsave', () => { set('save', '', 'Save & apply'); X.toast('Configuration saved.'); redraw(); });
  on(root, '[data-ssave]', 'onclick', b => {
    const i = +b.dataset.ssave, x = d.ssids[i]; let err = '';
    ['name', 'sec', 'key', 'vlan'].forEach(k => { const e = root.querySelector(`[data-ss="${i}.${k}"]`); const v = e.value.trim(); if (String(x[k]) !== v && !err) err = set('ssid' + i + '.' + k, v, 'SSID ' + (i + 1) + ' ' + k + ' = ' + (k === 'key' ? '********' : v)); });
    ['iso', 'hidden', 'on'].forEach(k => { const e = root.querySelector(`[data-ss="${i}.${k}"]`); if (x[k] !== e.checked && !err) err = set('ssid' + i + '.' + k, e.checked ? 'true' : 'false'); });
    if (!err) X.toast('SSID ' + (i + 1) + ' updated. Click Save & apply to keep it.'); redraw();
  });
  on(root, '[data-sdel]', 'onclick', b => { set('delssid', b.dataset.sdel, 'delete SSID ' + (+b.dataset.sdel + 1)); redraw(); });
  f('#apadd', () => { const n = val(root, '#apnew'); if (n) { set('addssid', n, 'add SSID ' + n); redraw(); } });
  f('#apradio', () => { const a = val(root, '#apc24'), b = val(root, '#apc5'); if (String(a) !== String(d.radio.ch24)) set('ch24', a); if (String(b) !== String(d.radio.ch5)) set('ch5', b); redraw(); });
  f('#apmgmt', () => { const ip = val(root, '#apip'), gw = val(root, '#apgw'); const old = d.mgmt.ip; const r = set('mgmt', ip + ' ' + gw, 'management IP = ' + ip + ', gateway ' + gw); if (!r && ip !== old) { s.hist = s.hist.slice(0, s.hi + 1).concat('http://' + ip); s.hi = s.hist.length - 1; X.toast('The AP moved to ' + ip + '. The browser followed it.'); } redraw(); });
  f('#appw', () => { const p = root.querySelector('#apnp').value; const r = set('adminpw', p, 'admin password changed'); if (!r) { s.login = d.name + '|' + d.admin.pw; X.toast('Admin password changed.'); } redraw(); });
};

const WEB = [];
window.GUI = { render, apps: APPS, web: WEB, h: { esc, st, act, quiet, table, kvs, badge, on, val, redraw, cur, G, out, firstLine, q, X: () => X, openApp: a => openApp(a) } };
})();
