/* Branchline Help Desk: simulated Windows / AD / network engine.
   Everything here is fake. Scenarios build an environment with S.newEnv() + helpers,
   and the terminal calls S.run(env, line). */
(function () {
'use strict';
const S = window.SIM = {};
const DOMAIN = 'karakhouse.local', NB = 'KARAKHOUSE', BASEDN = 'DC=karakhouse,DC=local';
const HOSTS = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
const SPOOL = 'C:\\Windows\\System32\\spool\\PRINTERS';
const POSINI = 'C:\\KH\\POS\\pos.ini';
Object.assign(S, { DOMAIN, NB, BASEDN, HOSTS, SPOOL, POSINI });

const SVC = {
  Spooler: 'Print Spooler', Dnscache: 'DNS Client', W32Time: 'Windows Time', LanmanWorkstation: 'Workstation',
  WinRM: 'Windows Remote Management (WS-Management)', Dhcp: 'DHCP Client', EventLog: 'Windows Event Log',
  KHPosAgent: 'KH POS Agent', FbrFiscalBridge: 'FBR Fiscal Bridge', DHCPServer: 'DHCP Server', DNS: 'DNS Server',
  NTDS: 'Active Directory Domain Services', MSSQLSERVER: 'SQL Server (MSSQLSERVER)', ErpSyncAgent: 'KH ERP Branch Sync Agent',
  LanmanServer: 'Server'
};
const NETS = { HQ: '10.0.0', DHA: '10.10.1', GUL: '10.20.1', JT: '10.30.1', F7: '10.40.1', SDR: '10.50.1', CLF: '10.60.1' };
const BRANCH = {
  GUL: ['Gulberg', 'Lahore'], JT: ['Johar Town', 'Lahore'], DHA: ['DHA Phase 6', 'Karachi'], CLF: ['Clifton', 'Karachi'],
  F7: ['F-7 Markaz', 'Islamabad'], SDR: ['Saddar', 'Rawalpindi'], HQ: ['Head Office', 'Lahore']
};
S.NETS = NETS; S.BRANCH = BRANCH;

const lc = s => String(s == null ? '' : s).toLowerCase();
const s24 = ip => String(ip).split('.').slice(0, 3).join('.');
const isIp = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(String(s));
const E = msg => ({ e: msg });
S.lc = lc; S.s24 = s24;

function ou(...parts) { return parts.map(p => 'OU=' + p).join(',') + ',' + BASEDN; }
/* Company directory layout (like a real AD):
   Karak House > Head Office > IT | Finance | HR | Operations | Marketing | Supply Chain | Executive | Computers | Servers | Groups | Service Accounts
   Karak House > Branches > <City> > <Branch> > Users | Workstations | POS | Servers */
const ROOT = 'OU=Karak House,' + BASEDN;
const BKEY = { GUL: /gulberg/i, JT: /johar/i, DHA: /\bdha\b/i, CLF: /clifton/i, F7: /f-?7/i, SDR: /saddar/i };
const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi'];
const DEPTS = ['IT', 'Finance', 'HR', 'Operations', 'Marketing', 'Supply Chain', 'Executive'];
function deptOf(title) {
  const t = String(title || '');
  if (/financ|account|payroll|audit/i.test(t)) return 'Finance';
  if (/\bIT\b|technician|help ?desk|network|system|developer|security/i.test(t)) return 'IT';
  if (/\bHR\b|human|recruit|talent/i.test(t)) return 'HR';
  if (/marketing|brand|social/i.test(t)) return 'Marketing';
  if (/supply|procure|purchas|warehouse|logistic|store keeper/i.test(t)) return 'Supply Chain';
  if (/\bCEO\b|\bCOO\b|\bCFO\b|director|chief/i.test(t)) return 'Executive';
  return 'Operations';
}
function brCode(where, title) {
  if (where === 'HQ' || where === 'SVC' || !where) return 'HQ';
  if (BRANCH[where]) return where;
  const inCity = Object.keys(BRANCH).filter(k => k !== 'HQ' && BRANCH[k][1] === where);
  return inCity.find(k => BKEY[k].test(title || '')) || inCity[0] || 'HQ';
}
function place(kind, where, title) {
  const code = brCode(where, title);
  if (code === 'HQ') {
    if (kind === 'Users') return 'OU=' + deptOf(title) + ',OU=Head Office,' + ROOT;
    if (/^(Workstations|IT|Computers|POS)$/.test(kind)) return 'OU=Computers,OU=Head Office,' + ROOT;
    return 'OU=' + kind + ',OU=Head Office,' + ROOT;
  }
  return 'OU=' + kind + ',OU=' + BRANCH[code][0] + ',OU=' + BRANCH[code][1] + ',OU=Branches,' + ROOT;
}
function userDn(name, where, title) { return 'CN=' + name + ',' + (where === 'SVC' ? place('Service Accounts', 'HQ') : place('Users', where, title)); }
S.ou = (kind, where, title) => place(kind, where || 'HQ', title);
S.deptFor = (where, title) => {
  if (where === 'SVC') return 'IT';
  if (brCode(where, title) === 'HQ') return deptOf(title);
  const t = String(title || '');
  return /account/i.test(t) ? 'Finance' : /cashier|supervisor|waiter|host/i.test(t) ? 'Front of House' : /kitchen|cook|chef|tandoor/i.test(t) ? 'Kitchen' : /manager/i.test(t) ? 'Branch Management' : /rider|delivery/i.test(t) ? 'Delivery' : 'Operations';
};
Object.assign(S, { ROOT, place, userDn, deptOf, brCode, DEPTS, CITIES });

function kv(pairs) {
  const w = Math.max(...pairs.map(p => p[0].length));
  return pairs.map(([k, v]) => k.padEnd(w) + ' : ' + (v === undefined || v === null ? '' : v)).join('\n');
}
function tbl(cols, rows) {
  const w = cols.map((c, i) => Math.max(c.length, ...rows.map(r => String(r[i]).length)));
  const line = r => r.map((v, i) => String(v).padEnd(w[i])).join('  ').replace(/\s+$/, '');
  return [line(cols), line(cols.map(c => '-'.repeat(c.length))), ...rows.map(line)].join('\n');
}
S.kv = kv; S.tbl = tbl;

/* ---------- environment ---------- */
S.newEnv = function () {
  const env = {
    now: '05/12/2026 10:30', machines: {}, hosts: {}, dns: {}, publicDns: {},
    dnsServers: ['10.0.0.10', '10.0.0.11'], dhcpScopes: {},
    ad: { users: {}, groups: {}, computers: {}, ous: [], gpos: [] },
    mail: { messages: [], blocked: [], rules: {}, signins: {}, sessions: {} },
    erp: { users: {}, sessions: [], sync: { pending: 0, last: '05/12/2026 10:00', error: '' } },
    driverStore: ['Generic / Text Only', 'ThermalPro TPX80 v2.1', 'ThermalPro TPX80 v3.4', 'HP Universal Printing PCL 6'],
    badDrivers: [], flags: {}, actions: [], tick: 0, cur: null, home: null, receiptSeq: 0, lastReceipt: null
  };
  for (const k in NETS) addHost(env, { ip: NETS[k] + '.1', name: k + '-RTR', router: true, ports: [22, 443] });
  addHost(env, { ip: '8.8.8.8', name: 'dns.google', pub: true, dnsPublic: true, ports: [53, 443] });
  addHost(env, { ip: '8.8.4.4', name: 'dns.google', pub: true, dnsPublic: true, ports: [53, 443], noName: true });
  addHost(env, { ip: '1.1.1.1', name: 'one.one.one.one', pub: true, dnsPublic: true, ports: [53, 443] });
  addHost(env, { ip: '203.0.113.10', name: 'fiscal-gateway.example', pub: true, ports: [443] });
  addHost(env, { ip: '142.250.181.68', name: 'www.google.com', pub: true, ports: [80, 443] });

  // OUs
  const HO = 'OU=Head Office,' + ROOT, BRS = 'OU=Branches,' + ROOT;
  env.ad.ous = [ROOT, HO, ...DEPTS.map(d => 'OU=' + d + ',' + HO), 'OU=Computers,' + HO, 'OU=Servers,' + HO, 'OU=Groups,' + HO, 'OU=Service Accounts,' + HO, BRS, 'OU=Disabled Accounts,' + ROOT];
  CITIES.forEach(c => {
    env.ad.ous.push('OU=' + c + ',' + BRS);
    Object.keys(BRANCH).filter(k => k !== 'HQ' && BRANCH[k][1] === c).forEach(k => ['', 'Users', 'Workstations', 'POS', 'Servers'].forEach(x => env.ad.ous.push((x ? 'OU=' + x + ',' : '') + 'OU=' + BRANCH[k][0] + ',OU=' + c + ',' + BRS)));
  });
  // groups
  const G = (name, desc) => env.ad.groups[lc(name)] = { name, desc, members: [], dn: 'CN=' + name + ',OU=Groups,OU=Head Office,' + ROOT, scope: 'Global', type: 'Security' };
  G('Domain Users', 'All domain users'); G('Domain Admins', 'Designated administrators of the domain');
  G('GG-Branch-Cashiers', 'POS cashiers, all branches'); G('GG-Branch-Managers', 'Branch managers and supervisors');
  G('GG-ERP-Users', 'ERP basic access'); G('GG-ERP-CashUp', 'ERP Daily Cash-Up module (supervisors)');
  G('GG-ERP-Admins', 'ERP full administration (IT only)'); G('GG-HQ-Finance', 'Head office finance team');
  G('GG-IT-Helpdesk', 'IT help desk staff'); G('GG-Area-Managers', 'Regional area managers');
  // users
  const U = (sam, name, city, title, groups, extra) => {
    const o = Object.assign({
      sam, name, title, dept: S.deptFor ? S.deptFor(city, title) : deptOf(title),
      dn: userDn(name, city, title),
      enabled: true, locked: false, bad: 0, pwdExpired: false, pwdLast: '14/10/2026 09:02', lastLogon: '05/12/2026 08:55',
      lastBad: '', mustChange: false, neverExpires: false, pwd: 'Welcome#2026', mail: sam + '@' + 'karakhouse.example'
    }, extra || {});
    env.ad.users[lc(sam)] = o;
    ['Domain Users', ...groups].forEach(g => env.ad.groups[lc(g)].members.push(sam));
    return o;
  };
  U('it.tech', 'IT Tech (you)', 'HQ', 'IT Support Technician', ['GG-IT-Helpdesk', 'GG-ERP-Users']);
  U('administrator', 'Administrator', 'HQ', 'Built-in administrator', ['Domain Admins']);
  U('akhan', 'Ayesha Khan', 'Lahore', 'Cashier - Gulberg', ['GG-Branch-Cashiers']);
  U('utariq', 'Usman Tariq', 'Lahore', 'Cashier - Gulberg', ['GG-Branch-Cashiers']);
  U('fqureshi', 'Faisal Qureshi', 'Lahore', 'Branch Accountant - Gulberg', ['GG-ERP-Users']);
  U('ranwar', 'Rabia Anwar', 'Lahore', 'Branch Accountant - Johar Town', ['GG-ERP-Users']);
  U('kjaved', 'Kamran Javed', 'Lahore', 'Branch Manager - Johar Town', ['GG-Branch-Managers', 'GG-ERP-Users', 'GG-ERP-CashUp']);
  U('ofarooq', 'Omar Farooq', 'Karachi', 'Branch Manager - DHA', ['GG-Branch-Managers', 'GG-ERP-Users', 'GG-ERP-CashUp']);
  U('zmalik', 'Zainab Malik', 'Karachi', 'Branch Manager - Clifton', ['GG-Branch-Managers', 'GG-ERP-Users', 'GG-ERP-CashUp']);
  U('hbaig', 'Hina Baig', 'Karachi', 'Shift Supervisor - Clifton', ['GG-Branch-Cashiers', 'GG-ERP-Users']);
  U('sraza', 'Sana Raza', 'Islamabad', 'Branch Manager - F-7', ['GG-Branch-Managers', 'GG-ERP-Users', 'GG-ERP-CashUp']);
  U('tmehmood', 'Tariq Mehmood', 'Rawalpindi', 'Branch Manager - Saddar', ['GG-Branch-Managers', 'GG-ERP-Users', 'GG-ERP-CashUp']);
  U('niqbal', 'Nadia Iqbal', 'HQ', 'Finance Officer', ['GG-HQ-Finance', 'GG-ERP-Users']);
  U('mhussain', 'Maryam Hussain', 'HQ', 'Area Manager - Karachi', ['GG-Area-Managers', 'GG-ERP-Users', 'GG-ERP-CashUp']);
  U('hsiddiqui', 'Hamza Siddiqui', 'Lahore', 'Kitchen Lead - Gulberg', []);
  U('svc_erpsync', 'svc_erpsync', 'SVC', 'Service account - ERP branch sync', ['GG-ERP-Users'], { dept: 'IT', lastLogon: '04/12/2026 23:00' });

  // GPOs
  env.ad.gpos = [
    { name: 'Default Domain Policy', links: [BASEDN], scope: 'Both', desc: 'Password policy: 90 day max age, lockout after 5 bad attempts for 30 min' },
    { name: 'KH-Workstation-Baseline', links: [ROOT], scope: 'Computer', desc: 'Screen lock, Windows Update, Defender settings' },
    { name: 'KH-Defender-ASR', links: [ROOT], scope: 'Computer', desc: 'Attack surface reduction rules, tamper protection' },
    { name: 'KH-Server-Hardening', links: ['OU=Servers,OU=Head Office,' + ROOT, ...Object.keys(BRANCH).filter(k => k !== 'HQ').map(k => place('Servers', k))], scope: 'Computer', desc: 'RDP restricted to IT, SMBv1 off, audit policy' },
    { name: 'HQ-Drive-Maps', links: ['OU=Computers,OU=Head Office,' + ROOT], scope: 'Computer', desc: 'Maps H: home and P: departmental shares', drive: 'P:  \\\\HQ-FS01\\Departments' },
    { name: 'Branch-POS-Lockdown', links: Object.keys(BRANCH).filter(k => k !== 'HQ').map(k => place('POS', k)), scope: 'Computer', desc: 'Kiosk shell for POS terminals' },
    { name: 'Branch-Lahore-Drives', links: ['GUL', 'JT'].map(k => place('Workstations', k)), scope: 'Computer', desc: 'Maps S: to \\\\HQ-FS01\\Lahore and deploys Kitchen-KOT printer', drive: 'S:  \\\\HQ-FS01\\Lahore' },
    { name: 'Branch-Karachi-Drives', links: ['DHA', 'CLF'].map(k => place('Workstations', k)), scope: 'Computer', desc: 'Maps S: to \\\\HQ-FS01\\Karachi', drive: 'S:  \\\\HQ-FS01\\Karachi' },
    { name: 'Branch-North-Drives', links: ['F7', 'SDR'].map(k => place('Workstations', k)), scope: 'Computer', desc: 'Maps S: to \\\\HQ-FS01\\North', drive: 'S:  \\\\HQ-FS01\\North' }
  ];

  // HQ servers
  S.addMachine(env, { name: 'HQ-DC01', ip: '10.0.0.10', role: 'server', os: 'Windows Server 2022 Standard', dhcp: false, ou: 'OU=Domain Controllers,' + BASEDN,
    ports: [53, 88, 135, 389, 445, 636, 3268, 5985], services: { NTDS: {}, DNS: {} }, dnsInternal: true });
  S.addMachine(env, { name: 'HQ-DC02', ip: '10.0.0.11', role: 'server', os: 'Windows Server 2022 Standard', dhcp: false, ou: 'OU=Domain Controllers,' + BASEDN,
    ports: [53, 88, 135, 389, 445, 636, 3268, 5985], services: { NTDS: {}, DNS: {} }, dnsInternal: true });
  S.addMachine(env, { name: 'HQ-FS01', ip: '10.0.0.20', role: 'server', os: 'Windows Server 2022 Standard', dhcp: false, ou: place('Servers', 'HQ'), ports: [135, 445, 5985], services: { LanmanServer: {} } });
  S.addMachine(env, { name: 'HQ-APP01', ip: '10.0.0.30', role: 'server', os: 'Windows Server 2022 Standard', dhcp: false, ou: place('Servers', 'HQ'), ports: [135, 443, 445, 5985],
    services: { ErpSyncAgent: { account: 'svc_erpsync', pwd: 'Welcome#2026' } } });
  S.addMachine(env, { name: 'HQ-ERPDB01', ip: '10.0.0.45', role: 'server', os: 'Windows Server 2022 Standard', dhcp: false, ou: place('Servers', 'HQ'), ports: [135, 445, 1433, 5985], services: { MSSQLSERVER: {} } });
  env.dns['erpdb.' + DOMAIN] = '10.0.0.45';
  S.addMachine(env, { name: 'HQ-IT-01', ip: '10.0.0.101', role: 'workstation', ou: place('Computers', 'HQ'), user: 'it.tech' });
  env.erp.users = {};
  Object.values(env.ad.users).forEach(u => { env.erp.users[lc(u.sam)] = { status: 'Active', fails: 0, last: '05/12/2026 08:50' }; });
  return env;
};

function addHost(env, h) {
  h.up = h.up !== false; h.ports = h.ports || []; env.hosts[h.ip] = h;
  if (h.name && !h.noName) { const f = h.name.includes('.') ? lc(h.name) : lc(h.name) + '.' + DOMAIN; env.dns[f] = h.ip; if (h.pub) env.publicDns[f] = h.ip; }
  return h;
}
S.addHost = addHost;

const DEFAULT_HOSTS = '# Copyright (c) 1993-2009 Microsoft Corp.\n#\n# This is a sample HOSTS file used by Microsoft TCP/IP for Windows.\n#\n# localhost name resolution is handled within DNS itself.\n#\t127.0.0.1       localhost\n#\t::1             localhost\n';

S.addMachine = function (env, o) {
  const m = Object.assign({
    name: '', os: 'Windows 11 Pro 23H2', role: 'workstation', ip: '', mask: '255.255.255.0', gw: '', dns: null, dhcp: true, link: true, up: true,
    ports: [135, 445, 3389, 5985], services: {}, files: {}, printers: [], pports: {}, drivers: [], events: { System: [], Application: [], Security: [] },
    procs: [], creds: [], gpoApplied: null, clockBad: false, user: null, icmp: true
  }, o);
  m.mac = m.mac || macFor(m.name);
  m.leaseIp = m.leaseIp || m.ip;
  if (!m.gw && m.leaseIp && !m.leaseIp.startsWith('169.254')) m.gw = s24(m.leaseIp) + '.1';
  if (!m.dns) m.dns = m.dnsInternal ? ['127.0.0.1', m.ip === '10.0.0.10' ? '10.0.0.11' : '10.0.0.10'] : ['10.0.0.10', '10.0.0.11'];
  m.leaseDns = m.leaseDns || ['10.0.0.10', '10.0.0.11'];
  ['Dhcp', 'Dnscache', 'EventLog', 'LanmanWorkstation', 'W32Time', 'WinRM', 'Spooler'].forEach(n => { if (!m.services[n]) m.services[n] = {}; });
  for (const k in m.services) m.services[k] = Object.assign({ name: k, display: SVC[k] || k, status: 'Running', start: 'Automatic' }, m.services[k]);
  if (!m.files[HOSTS]) m.files[HOSTS] = DEFAULT_HOSTS;
  env.machines[m.name] = m;
  if (m.ip) env.hosts[m.ip] = m;
  env.dns[lc(m.name) + '.' + DOMAIN] = m.leaseIp || m.ip;
  if (m.ou) env.ad.computers[lc(m.name)] = { name: m.name, ou: m.ou, os: m.os, enabled: true, lastLogon: '05/12/2026 07:58' };
  if (!m.gpoApplied) m.gpoApplied = gposFor(env, m.ou || BASEDN);
  return m;
};
function macFor(n) { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; const b = [0x00, 0x1A, 0x2B, (h >> 16) & 255, (h >> 8) & 255, h & 255]; return b.map(x => x.toString(16).padStart(2, '0').toUpperCase()).join('-'); }

S.setIp = function (env, m, ip) {
  if (m.ip && env.hosts[m.ip] === m) delete env.hosts[m.ip];
  m.ip = ip; if (ip && !ip.startsWith('169.254')) env.hosts[ip] = m;
};
S.ev = function (m, log, e) { m.events[log].unshift(Object.assign({ time: '05/12/2026 10:29:00', type: 'Error', source: '', id: 0, msg: '' }, e)); };
S.did = (env, type, target) => env.actions.some(a => a.type === type && (!target || lc(a.target) === lc(target)));
S.actIndex = (env, type, target) => { let i = -1; env.actions.forEach((a, j) => { if (a.type === type && (!target || lc(a.target) === lc(target))) i = j; }); return i; };
function act(env, type, target, extra) { env.actions.push(Object.assign({ type, target, tick: env.tick }, extra || {})); }
S.act = act;

/* POS basics: agent service, pos.ini, receipt printer */
S.pos = function (env, m, code, opt) {
  opt = opt || {};
  const net = NETS[code];
  m.services.KHPosAgent = Object.assign({ name: 'KHPosAgent', display: SVC.KHPosAgent, status: 'Running', start: 'Automatic' }, opt.agent || {});
  m.services.FbrFiscalBridge = Object.assign({ name: 'FbrFiscalBridge', display: SVC.FbrFiscalBridge, status: 'Running', start: 'Automatic' }, opt.bridge || {});
  m.files[POSINI] = '; KH POS Agent configuration\n[Store]\nStoreCode=' + code + '\nStoreName=' + BRANCH[code].join(', ') +
    '\n\n[Server]\nServerIP=' + (opt.server || net + '.10') + '\nBackupServerIP=' + (opt.backup || '') + '\nPort=1433\nDatabase=KH_POS_' + code +
    '\n\n[Printer]\nReceiptPrinter=Receipt-Front\n\n[Fiscal]\nFbrPosId=' + (110000 + net.length * 731 + code.charCodeAt(0)) + '\nBridge=FbrFiscalBridge\n';
  m.services.KHPosAgent.loadedIp = opt.server || net + '.10';
  m.procs.push({ name: 'KHPos.exe', pid: 3120, mem: '214,880 K', status: 'Running' });
  m.drivers = ['ThermalPro TPX80 v3.4', 'Microsoft Print To PDF'];
  m.pports['IP_' + net + '.60'] = { addr: net + '.60' };
  m.printers.push({ name: 'Receipt-Front', port: 'IP_' + net + '.60', driver: 'ThermalPro TPX80 v3.4', paper: '80mm Roll', jobs: [] });
  m.printers.push({ name: 'Microsoft Print to PDF', port: 'PORTPROMPT:', driver: 'Microsoft Print To PDF', paper: 'A4', jobs: [] });
  m.pports['PORTPROMPT:'] = { addr: '' };
  if (!env.hosts[net + '.60']) addHost(env, { ip: net + '.60', name: code + '-PRN-RCPT', ports: [9100, 80] });
  m.fiscal = Object.assign({ pending: 0, lastNo: '1201' + code.charCodeAt(0) + '05122610' + '2916' }, opt.fiscal || {});
  return m;
};
S.branchServer = function (env, code, n, extra) {
  const net = NETS[code];
  const name = code + '-SRV0' + (n || 1);
  return S.addMachine(env, Object.assign({ name, ip: net + '.1' + (n ? n - 1 : 0), role: 'server', os: 'Windows Server 2019 Standard', dhcp: false,
    ou: place('Servers', code), ports: [135, 445, 1433, 5985], services: { MSSQLSERVER: {}, LanmanServer: {} } }, extra || {}));
};
S.ini = (text, key) => { const m = new RegExp('^\\s*' + key + '\\s*=\\s*(.*)$', 'im').exec(text || ''); return m ? m[1].trim() : ''; };

/* ---------- networking ---------- */
function reach(env, m, ip) { return S.reach(env, m, ip); }
function reach0(env, m, ip) {
  if (ip === '127.0.0.1' || ip === m.ip) return { ok: true, local: true };
  if (!m.link) return { ok: false, r: 'nolink' };
  if (!m.ip || m.ip.startsWith('169.254')) return { ok: false, r: 'noip' };
  const same = s24(ip) === s24(m.ip);
  if (!same) {
    const g = env.hosts[m.gw];
    if (!g || !g.up || s24(m.gw) !== s24(m.ip)) return { ok: false, r: 'gw' };
  }
  const h = env.hosts[ip];
  if (!h || !h.up) return { ok: false, r: 'down', same };
  if (S.netHook) { const x = S.netHook(env, m, ip, same, h); if (x) return x; }
  return { ok: true, same, h };
}
S.reach = reach0;
function hostsLookup(m, name) {
  const t = findFile(m, HOSTS); if (!t) return null;
  const f = name.includes('.') ? name : name + '.' + DOMAIN;
  for (const line of m.files[t].split('\n')) {
    const l = line.replace(/#.*/, '').trim(); if (!l) continue;
    const [ip, ...names] = l.split(/\s+/);
    if (names.some(n => lc(n) === name || lc(n) === f)) return ip;
  }
  return null;
}
function resolve(env, m, name, opts) { return S.resolve(env, m, name, opts); }
function resolve0(env, m, name, opts) {
  opts = opts || {};
  if (isIp(name)) return { ok: true, ip: name };
  const n = lc(name).replace(/\.$/, '');
  if (n === 'localhost' || n === lc(m.name)) return { ok: true, ip: m.ip || '127.0.0.1' };
  if (!opts.noHosts) { const h = hostsLookup(m, n); if (h) return { ok: true, ip: h, src: 'hosts' }; }
  const fq = n.includes('.') ? n : n + '.' + DOMAIN;
  const list = opts.server ? [opts.server] : m.dns.map(d => d === '127.0.0.1' ? m.ip : d);
  for (const d of list) {
    if (!reach(env, m, d).ok) continue;
    const srv = env.hosts[d];
    if (!srv || !(srv.dnsInternal || srv.dnsPublic)) continue;
    if (srv.dnsInternal && srv.services && srv.services.DNS && srv.services.DNS.status !== 'Running') continue;
    const ip = srv.dnsInternal ? env.dns[fq] || env.dns[n] || (n.includes('.') && !n.endsWith('.' + DOMAIN) && !(srv.noForward) ? env.publicDns[n] : undefined) : env.publicDns[n]; /* internal DNS forwards other names to the internet */
    return ip ? { ok: true, ip, src: 'dns', server: d, fq: env.dns[fq] ? fq : n } : { ok: false, r: 'nx', server: d };
  }
  return { ok: false, r: 'timeout', server: list[0] };
}
S.resolve = resolve0;

/* ---------- printing / POS ---------- */
function printer(m, name) { return m.printers.find(p => lc(p.name) === lc(name)); }
function spoolerOk(m) { return m.services.Spooler && m.services.Spooler.status === 'Running'; }
function printerReach(env, m, p) {
  const port = m.pports[p.port]; if (!port || !port.addr) return p.port === 'PORTPROMPT:';
  const r = reach(env, m, port.addr); return r.ok && r.h && r.h.ports.includes(9100);
}
function printerStatus(env, m, p) {
  if (p.jobs.some(j => j.status === 'Error')) return 'Error';
  return printerReach(env, m, p) ? 'Normal' : 'Offline';
}
S.printerOk = (env, m, name) => { const p = printer(m, name); return !!p && spoolerOk(m) && printerStatus(env, m, p) === 'Normal' && !env.badDrivers.includes(p.driver); };
function crashSpooler(env, m, p) {
  m.services.Spooler.status = 'Stopped';
  S.ev(m, 'Application', { time: env.now + ':' + String(10 + env.tick % 50).padStart(2, '0'), type: 'Error', source: 'Application Error', id: 1000,
    msg: 'Faulting application name: spoolsv.exe, version: 10.0.22621.2506\nFaulting module name: TPX80UI.dll, version: 2.1.0.7\nException code: 0xc0000005' });
  S.ev(m, 'System', { time: env.now + ':' + String(10 + env.tick % 50).padStart(2, '0'), type: 'Error', source: 'Service Control Manager', id: 7031,
    msg: 'The Print Spooler service terminated unexpectedly. It has done this ' + (++m.crashes || (m.crashes = 1)) + ' time(s).' });
  act(env, 'spoolercrash', m.name);
}
S.posOnline = function (env, m) {
  const a = m.services.KHPosAgent; if (!a || a.status !== 'Running') return false;
  const ip = a.loadedIp; const r = reach(env, m, ip);
  return r.ok && r.h && r.h.ports.includes(1433);
};
function fiscalOk(env, m) {
  const b = m.services.FbrFiscalBridge;
  return b && b.status === 'Running' && !m.clockBad && reach(env, m, '203.0.113.10').ok;
}
S.fiscalOk = fiscalOk;
S.receipt = function (env, m, who) {
  const iniKey = findFile(m, POSINI); const pname = iniKey ? S.ini(m.files[iniKey], 'ReceiptPrinter') : 'Receipt-Front';
  const p = printer(m, pname);
  const code = iniKey ? S.ini(m.files[iniKey], 'StoreCode') : 'GUL';
  const r = { printer: pname, store: BRANCH[code] ? BRANCH[code].join(', ') : code, code, by: who || 'test', seq: ++env.receiptSeq };
  if (!p) r.error = 'Printer ' + pname + ' not found';
  else if (!spoolerOk(m)) r.error = 'The print spooler service is not running. Nothing was printed.';
  else if (env.badDrivers.includes(p.driver)) { crashSpooler(env, m, p); r.error = 'Print job sent, then the spooler crashed (driver ' + p.driver + '). Nothing came out.'; }
  else if (p.jobs.some(j => j.status === 'Error')) r.error = 'Job added to the queue behind an errored job. Nothing came out.';
  else if (!printerReach(env, m, p)) r.error = 'Printer is offline (no reply on ' + (m.pports[p.port] || {}).addr + ':9100). Job is waiting in the queue.';
  if (r.error) { if (p && !r.error.includes('crashed') && spoolerOk(m)) p.jobs.push({ id: 40 + env.receiptSeq, doc: 'Receipt ' + code + '-01-' + (88400 + env.receiptSeq), status: 'Spooling', size: '4.1 KB' }); env.lastReceipt = r; return r; }
  r.generic = p.driver === 'Generic / Text Only';
  r.narrow = /58/.test(p.paper);
  r.fiscal = fiscalOk(env, m);
  r.fiscalNo = r.fiscal ? '1201' + code.length + '0512261031' + (4400 + env.receiptSeq) : null;
  r.pending = m.fiscal ? m.fiscal.pending : 0;
  r.offline = !S.posOnline(env, m);
  if (!r.fiscal && m.fiscal) m.fiscal.pending++;
  env.lastReceipt = r;
  return r;
};

/* ---------- AD helpers ---------- */
function getU(env, id) {
  if (!id) return null; let k = lc(String(id).replace(/^.*\\/, '').replace(/@.*$/, ''));
  return env.ad.users[k] || Object.values(env.ad.users).find(u => lc(u.name) === lc(id)) || null;
}
function getG(env, id) { return id ? env.ad.groups[lc(id)] || null : null; }
function groupsOf(env, sam) { return Object.values(env.ad.groups).filter(g => g.members.some(x => lc(x) === lc(sam))).map(g => g.name); }
S.getU = getU; S.groupsOf = groupsOf;
function gposFor(env, dn) { return env.ad.gpos.filter(g => g.links.some(l => lc(dn).endsWith(lc(l)))).map(g => g.name); }
function compDn(c) { return 'CN=' + c.name + ',' + c.ou; }
function notFound(cmd, id) { return E(cmd + " : Cannot find an object with identity: '" + id + "' under: '" + BASEDN + "'."); }
function complexOk(p) { return p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p); }
function newPwd(raw) { const m = /-NewPassword\s+(?:\(\s*ConvertTo-SecureString\s+(?:-String\s+)?)?["']([^"']+)["']/i.exec(raw); return m ? m[1] : null; }

/* ---------- files ---------- */
function normPath(p) { return String(p || '').replace(/\//g, '\\').replace(/\\+$/, ''); }
function findFile(m, p) { const n = lc(normPath(p)); return Object.keys(m.files).find(k => lc(k) === n) || null; }
S.findFile = findFile;
S.writeFile = function (env, path, text) {
  const m = env.machines[env.cur]; const k = findFile(m, path) || normPath(path);
  m.files[k] = text; act(env, 'edit', k, { on: m.name });
};

/* ---------- command parsing ---------- */
function tokenize(line) { const out = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let x; while ((x = re.exec(line))) out.push(x[1] !== undefined ? x[1] : x[2] !== undefined ? x[2] : x[3]); return out; }
function parseArgs(t) {
  const pos = [], named = {};
  for (let i = 0; i < t.length; i++) {
    const a = t[i];
    if (/^-[A-Za-z][\w:$]*$/.test(a)) {
      let [k, v] = a.slice(1).split(':'); k = lc(k);
      if (v !== undefined) { named[k] = v; continue; }
      const nx = t[i + 1];
      if (nx !== undefined && !/^-[A-Za-z]/.test(nx)) { named[k] = nx; i++; } else named[k] = true;
    } else pos.push(a);
  }
  return { pos, named };
}
const C = {};
const reg = (names, fn) => names.split(' ').forEach(n => { C[lc(n)] = fn; });
S.commandNames = [];

/* ---------- commands: general ---------- */
const HELP = `Simulated Windows / PowerShell commands. Tab completes a command name, Up and Down recall history.

NETWORK       ipconfig [/all | /release | /renew | /flushdns]    ping <host>    nslookup <name> [server]
              tracert <host>    Test-NetConnection <host> [-Port <n>]
              Get-DnsClientServerAddress    Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses <ip>,<ip>
              netsh interface ip set dns "Ethernet" static <ip>   |   netsh interface ip set dns "Ethernet" dhcp
REMOTE        Enter-PSSession <computer>    exit
SYSTEM        hostname   whoami   Get-Date   w32tm /query /status   w32tm /resync
              tasklist [/v]   taskkill /im <name> /f   Get-Process   Stop-Process -Name <n> -Force
              cmdkey /list   cmdkey /delete:<target>
SERVICES      Get-Service [name]   Start-Service <n>   Stop-Service <n>   Restart-Service <n>
              Set-Service <n> -StartupType Automatic|Manual|Disabled    sc query <n>    sc config <n> password= <pwd>
EVENT LOGS    Get-EventLog -LogName System|Application|Security [-Newest 10] [-EntryType Error]
FILES         dir <folder>   type <file>   notepad <file>   Remove-Item <path>
ACTIVE DIR    Get-ADUser <user> -Properties *     Get-ADUser -Filter "Name -like '*khan*'"     Search-ADAccount -LockedOut
              Unlock-ADAccount <user>     Set-ADAccountPassword <user> -Reset -NewPassword "<password>"
              Set-ADUser <user> -ChangePasswordAtLogon $true     Enable-ADAccount <user>    Disable-ADAccount <user>
              Get-ADGroup -Filter *    Get-ADGroupMember <group>    Add-ADGroupMember <group> -Members <user>
              Remove-ADGroupMember <group> -Members <user>    Get-ADPrincipalGroupMembership <user>
              Get-ADComputer <pc> | -Filter 'Name -like "SDR-*"'    Resolve-DnsName <name>    Get-ADOrganizationalUnit -Filter *    Move-ADObject <pc> -TargetPath "<OU DN>"
GROUP POLICY  Get-GPO -All    gpupdate /force    gpresult /r    net use
PRINTING      Get-Printer    Get-PrinterPort    Add-PrinterPort -Name <name> -PrinterHostAddress <ip>
              Get-PrinterDriver    Add-PrinterDriver -Name "<driver>"
              Set-Printer -Name <printer> -PortName <port>      Set-Printer -Name <printer> -DriverName "<driver>"
              Get-PrintJob -PrinterName <p>    Remove-PrintJob -PrinterName <p> -ID <n>
              Get-PrintConfiguration -PrinterName <p>    Set-PrintConfiguration -PrinterName <p> -PaperSize "80mm Roll"
POS / FBR *   posctl status | restart | testprint | fiscal | fiscal sync
ERP *         erpadmin user <user> | sessions | kill-session <id> | unlock <user> | sync status | sync retry
MAIL & SEC *  Get-MailMessage -Mailbox <user>    Get-MailHeader -Id <n>    Get-MessageTrace -Id <n>
              Remove-MailMessage -Id <n> -AllMailboxes    New-BlockedSender -Domain <domain>
              Get-SignInLog -User <user>    Revoke-UserSession -User <user>
              Get-InboxRule -Mailbox <user>    Remove-InboxRule -Mailbox <user> -Name "<rule>"

* Company tools in this simulator, not real Windows commands. Pipelines are simplified: run commands one at a time.`;
reg('help ? Get-Help man', () => HELP);
reg('cls clear Clear-Host', () => ({ clear: true }));
reg('hostname', c => c.m.name);
reg('whoami', () => lc(NB) + '\\it.tech');
reg('Get-Date date time', c => c.m.clockBad ? '\nTuesday, 1 January 2019 08:14:52\n' : '\nSaturday, 5 December 2026 10:' + (31 + (c.m.clockSkew || 0)) + ':07\n');
reg('echo Write-Host Write-Output', c => c.a.pos.join(' '));

/* ---------- network ---------- */
reg('ipconfig', c => {
  const m = c.m, sw = lc(c.a.pos[0] || '');
  if (sw === '/flushdns') { act(c.env, 'flushdns', m.name); return 'Windows IP Configuration\n\nSuccessfully flushed the DNS Resolver Cache.'; }
  if (sw === '/displaydns') return 'Windows IP Configuration\n\n    (cache shows recently resolved names; use nslookup to query DNS directly)';
  if (sw === '/release') {
    if (!m.dhcp) return E('The operation failed as no adapter is in the state permissible for this operation.');
    if (!m.link) return E('No operation can be performed on Ethernet while it has its media disconnected.');
    S.setIp(c.env, m, ''); act(c.env, 'release', m.name);
    return 'Windows IP Configuration\n\nEthernet adapter Ethernet:\n\n   Connection-specific DNS Suffix  . :\n   Default Gateway . . . . . . . . . :';
  }
  if (sw === '/renew') {
    if (!m.dhcp) return E('The operation failed as no adapter is in the state permissible for this operation.');
    const r = S.dhcpRenew(c.env, m);
    if (!r) return E('An error occurred while renewing interface Ethernet : unable to contact your DHCP server. Request has timed out.');
    return 'Windows IP Configuration\n\n' + ipBlock(c.env, m, false);
  }
  const all = sw === '/all';
  let out = 'Windows IP Configuration\n\n';
  if (all) out += kv([['   Host Name . . . . . . . . . . . .', m.name], ['   Primary Dns Suffix  . . . . . . .', DOMAIN], ['   Node Type . . . . . . . . . . . .', 'Hybrid'], ['   IP Routing Enabled. . . . . . . .', 'No']]) + '\n\n';
  return out + ipBlock(c.env, m, all);
});
function ipBlock(env, m, all) {
  const L = [];
  L.push('Ethernet adapter Ethernet:\n');
  if (!m.link) {
    L.push('   Media State . . . . . . . . . . . : Media disconnected');
    L.push('   Connection-specific DNS Suffix  . :');
    if (all) { L.push('   Description . . . . . . . . . . . : Intel(R) Ethernet Connection I219-LM'); L.push('   Physical Address. . . . . . . . . : ' + m.mac); L.push('   DHCP Enabled. . . . . . . . . . . : ' + (m.dhcp ? 'Yes' : 'No')); }
    return L.join('\n');
  }
  L.push('   Connection-specific DNS Suffix  . : ' + (m.dhcp ? DOMAIN : ''));
  if (all) {
    L.push('   Description . . . . . . . . . . . : Intel(R) Ethernet Connection I219-LM');
    L.push('   Physical Address. . . . . . . . . : ' + m.mac);
    L.push('   DHCP Enabled. . . . . . . . . . . : ' + (m.dhcp ? 'Yes' : 'No'));
  }
  if (!m.ip) { L.push('   Default Gateway . . . . . . . . . :'); return L.join('\n'); }
  if (m.ip.startsWith('169.254')) {
    L.push('   Autoconfiguration IPv4 Address. . : ' + m.ip + '(Preferred)');
    L.push('   Subnet Mask . . . . . . . . . . . : 255.255.0.0');
    L.push('   Default Gateway . . . . . . . . . :');
  } else {
    L.push('   IPv4 Address. . . . . . . . . . . : ' + m.ip + (all ? '(Preferred)' : ''));
    L.push('   Subnet Mask . . . . . . . . . . . : ' + m.mask);
    L.push('   Default Gateway . . . . . . . . . : ' + m.gw);
  }
  if (all) {
    if (m.dhcp && !m.ip.startsWith('169.254')) L.push('   DHCP Server . . . . . . . . . . . : ' + (m.dhcpFrom || m.gw));
    L.push('   DNS Servers . . . . . . . . . . . : ' + m.dns.join('\n                                       '));
    L.push('   NetBIOS over Tcpip. . . . . . . . : Enabled');
  }
  return L.join('\n');
}
S.dhcpRenew = function (env, m) {
  if (!m.link) return false;
  if (S.vlanLease) { const x = S.vlanLease(env, m); if (x !== undefined) return x; }
  const net = s24(m.leaseIp);
  const servers = env.dhcpScopes[net];
  let from = net + '.1';
  if (servers) {
    const s = servers.map(n => env.machines[n]).find(x => x && x.up && x.services.DHCPServer && x.services.DHCPServer.status === 'Running');
    if (!s) { S.setIp(env, m, '169.254.' + (m.leaseIp.split('.')[3] * 3 % 250) + '.' + (17 + m.name.length)); m.gw = ''; return false; }
    from = s.ip;
    if (s.scope) {
      const sc = s.scope; const mine = sc.leases.find(l => l.host === m.name);
      if (!mine) {
        if (S.scopeFree(sc) <= 0) { S.setIp(env, m, '169.254.' + (m.leaseIp.split('.')[3] * 3 % 250) + '.' + (17 + m.name.length)); m.gw = ''; return false; }
        sc.leases.push({ ip: m.leaseIp, host: m.name, mac: m.mac, exp: '13/12/2026 10:35', kind: 'Active' });
      }
    }
  }
  S.setIp(env, m, m.leaseIp); m.gw = net + '.1'; m.dhcpFrom = from;
  if (!m.dnsManual) m.dns = m.leaseDns.slice();
  act(env, 'renew', m.name);
  return true;
};
function pingTime(m, ip) { return s24(ip) === s24(m.ip) ? 1 : ip.startsWith('10.') ? 24 : 41; }
reg('ping', c => {
  const t = c.a.pos[0]; if (!t) return E('Usage: ping <hostname or IP address>');
  const r = resolve(c.env, c.m, t);
  if (!r.ok) return E('Ping request could not find host ' + t + '. Please check the name and try again.');
  const ip = r.ip, label = isIp(t) ? ip : t + (t.includes('.') ? '' : '.' + DOMAIN) + ' [' + ip + ']';
  const rc = reach(c.env, c.m, ip);
  const L = ['', 'Pinging ' + label + ' with 32 bytes of data:'];
  if (rc.r === 'nolink' || rc.r === 'noip') {
    for (let i = 0; i < 4; i++) L.push('PING: transmit failed. General failure.');
    L.push('', 'Ping statistics for ' + ip + ':', '    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss),');
    return { e: L.join('\n') };
  }
  const h = rc.h;
  if (!rc.ok || (h && h.icmp === false)) {
    for (let i = 0; i < 4; i++) L.push(rc.r === 'gw' ? 'Reply from ' + c.m.ip + ': Destination host unreachable.' : 'Request timed out.');
    L.push('', 'Ping statistics for ' + ip + ':', '    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss),');
    return { e: L.join('\n') };
  }
  const base = rc.local ? 0 : pingTime(c.m, ip), times = [base, base + 2, base + 1, base].map(x => x < 1 ? '<1' : '=' + x);
  const ttl = h && h.pub ? 117 : (h && /linux|rtr/i.test(h.name || '') ? 64 : 128);
  times.forEach(tm => L.push('Reply from ' + ip + ': bytes=32 time' + tm + 'ms TTL=' + ttl));
  L.push('', 'Ping statistics for ' + ip + ':', '    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),', 'Approximate round trip times in milli-seconds:',
    '    Minimum = ' + base + 'ms, Maximum = ' + (base + 2) + 'ms, Average = ' + (base + 1) + 'ms');
  act(c.env, 'ping', ip, { ok: true });
  return L.join('\n');
});
reg('nslookup', c => {
  const t = c.a.pos[0]; const srvArg = c.a.pos[1];
  if (!t) return E('Usage: nslookup <name> [dns-server]');
  const m = c.m;
  let srvIp = srvArg ? (isIp(srvArg) ? srvArg : resolve(c.env, m, srvArg).ip) : m.dns[0];
  if (srvIp === '127.0.0.1') srvIp = m.ip;
  const sh = c.env.hosts[srvIp];
  const sName = sh ? (sh.pub ? sh.name : lc(sh.name) + '.' + DOMAIN) : 'UnKnown';
  if (!srvIp || !reach(c.env, m, srvIp).ok) return { e: 'DNS request timed out.\n    timeout was 2 seconds.\nServer:  UnKnown\nAddress:  ' + (srvIp || '') + '\n\n*** Request to UnKnown timed-out' };
  const r = resolve(c.env, m, t, { noHosts: true, server: srvIp });
  const head = 'Server:  ' + sName + '\nAddress:  ' + srvIp + '\n';
  if (isIp(t)) { const h = c.env.hosts[t]; return h && h.name ? head + '\nName:    ' + (h.pub ? h.name : lc(h.name) + '.' + DOMAIN) + '\nAddress:  ' + t : { e: head + '\n*** ' + sName + " can't find " + t + ': Non-existent domain' }; }
  if (!r.ok) return { e: head + '\n*** ' + sName + " can't find " + t + ': Non-existent domain' };
  const nm = t.includes('.') ? lc(t) : lc(t) + '.' + DOMAIN;
  act(c.env, 'nslookup', lc(t));
  return head + '\n' + (sh && sh.pub ? 'Non-authoritative answer:\n' : '') + 'Name:    ' + nm + '\nAddress:  ' + r.ip;
});
reg('Resolve-DnsName', c => {
  const t = c.a.named.name || c.a.pos[0]; if (!t) return E('Resolve-DnsName : Cannot validate argument on parameter \'Name\'. The argument is null or empty.');
  const r = S.run(c.env, 'nslookup ' + t + (c.a.named.server ? ' ' + c.a.named.server : ''));
  const txt = r && (r.out || r.e || (typeof r === 'string' ? r : '')) || '';
  const ip = /Name:\s+(\S+)\s*\nAddress:\s+(\S+)/.exec(txt);
  if (!ip) return E('Resolve-DnsName : ' + t + ' : ' + (/timed/.test(txt) ? 'This operation returned because the timeout period expired' : 'DNS name does not exist'));
  if (isIp(t)) return tbl(['Name', 'Type', 'TTL', 'Section', 'NameHost'], [[t.split('.').reverse().join('.') + '.in-addr.arpa', 'PTR', '1200', 'Answer', ip[1]]]);
  return tbl(['Name', 'Type', 'TTL', 'Section', 'IPAddress'], [[ip[1], 'A', '1200', 'Answer', ip[2]]]);
});
reg('tracert traceroute', c => {
  const t = c.a.pos[0]; if (!t) return E('Usage: tracert <host>');
  const r = resolve(c.env, c.m, t); if (!r.ok) return E('Unable to resolve target system name ' + t + '.');
  const ip = r.ip, m = c.m, L = ['', 'Tracing route to ' + t + ' [' + ip + ']', 'over a maximum of 30 hops:', ''];
  const rc = reach(c.env, m, ip);
  if (rc.r === 'nolink' || rc.r === 'noip') return E('Unable to contact IP driver. General failure.');
  let hop = 1;
  const line = (ms, name) => L.push(String(hop++).padStart(3) + '   ' + [ms, ms, ms].map(x => (x + ' ms').padStart(6)).join(' ') + '  ' + name);
  const stars = () => L.push(String(hop++).padStart(3) + '      *        *        *     Request timed out.');
  if (s24(ip) !== s24(m.ip)) {
    if (rc.r === 'gw') { stars(); stars(); stars(); L.push('', 'Trace complete.'); return { e: L.join('\n') }; }
    line(1, m.gw);
    if (ip.startsWith('10.')) line(18, s24(ip) + '.1');
    else { line(9, '172.16.200.1'); line(22, '72.14.236.' + (ip.length * 7)); }
  }
  if (rc.ok) line(pingTime(m, ip), (rc.h && rc.h.name ? (rc.h.pub ? rc.h.name : lc(rc.h.name) + '.' + DOMAIN) + ' [' + ip + ']' : ip));
  else { stars(); stars(); stars(); }
  L.push('', 'Trace complete.');
  return rc.ok ? L.join('\n') : { e: L.join('\n') };
});
reg('Test-NetConnection tnc', c => {
  const t = c.a.pos[0] || c.a.named.computername; if (!t) return E('Usage: Test-NetConnection <host> -Port <n>');
  const port = c.a.named.port ? parseInt(c.a.named.port, 10) : null;
  const r = resolve(c.env, c.m, t);
  if (!r.ok) return { e: 'WARNING: Name resolution of ' + t + ' failed\n\nComputerName   : ' + t + '\nRemoteAddress  :\nPingSucceeded  : False' };
  const rc = reach(c.env, c.m, r.ip);
  const rows = [['ComputerName', t], ['RemoteAddress', r.ip]];
  if (port) {
    const ok = rc.ok && rc.h && rc.h.ports.includes(port) && (!S.portHook || S.portHook(c.env, c.m, r.ip, port));
    rows.push(['RemotePort', port], ['InterfaceAlias', 'Ethernet'], ['SourceAddress', c.m.ip || ''], ['TcpTestSucceeded', ok ? 'True' : 'False']);
    act(c.env, 'tnc', r.ip, { port, ok });
    const pre = ok ? '' : 'WARNING: TCP connect to (' + r.ip + ' : ' + port + ') failed\n';
    return ok ? '\n' + kv(rows) : { e: pre + '\n' + kv(rows) };
  }
  const ok = rc.ok && rc.h && rc.h.icmp !== false;
  rows.push(['InterfaceAlias', 'Ethernet'], ['SourceAddress', c.m.ip || ''], ['PingSucceeded', ok ? 'True' : 'False'], ['PingReplyDetails (RTT)', ok ? pingTime(c.m, r.ip) + ' ms' : '0 ms']);
  return ok ? '\n' + kv(rows) : { e: 'WARNING: Ping to ' + r.ip + ' failed with status: TimedOut\n\n' + kv(rows) };
});
reg('Get-DnsClientServerAddress', c => tbl(['InterfaceAlias', 'Interface', 'Address', 'ServerAddresses'], [['Ethernet', '12', 'IPv4', '{' + c.m.dns.join(', ') + '}']]));
reg('Set-DnsClientServerAddress', c => {
  const m = c.m;
  if (c.a.named.resetserveraddresses) { m.dnsManual = false; m.dns = m.leaseDns.slice(); act(c.env, 'dns', m.name, { to: m.dns.join(',') }); return ''; }
  const v = c.a.named.serveraddresses; if (!v || v === true) return E('Set-DnsClientServerAddress : Missing -ServerAddresses (or use -ResetServerAddresses for DHCP).');
  const list = String(v + ' ' + c.a.pos.join(' ')).split(/[\s,()"]+/).filter(isIp);
  if (!list.length) return E('Set-DnsClientServerAddress : Invalid address.');
  m.dns = list; m.dnsManual = true; act(c.env, 'dns', m.name, { to: list.join(',') }); return '';
});
reg('netsh', c => {
  const raw = lc(c.raw), m = c.m;
  if (/show (config|addresses|dnsservers)/.test(raw)) return '\nConfiguration for interface "Ethernet"\n    DHCP enabled:                         ' + (m.dhcp ? 'Yes' : 'No') + '\n    IP Address:                           ' + (m.ip || 'none') + '\n    Default Gateway:                      ' + (m.gw || 'none') + '\n    ' + (m.dnsManual ? 'Statically Configured DNS Servers:    ' : 'DNS servers configured through DHCP:  ') + m.dns.join('\n                                          ');
  if (/set dns(servers)?/.test(raw)) {
    if (/\bdhcp\b/.test(raw)) { m.dnsManual = false; m.dns = m.leaseDns.slice(); act(c.env, 'dns', m.name, { to: m.dns.join(',') }); return 'Ok.'; }
    const ip = c.a.pos.find(isIp) || (/address=(\S+)/.exec(raw) || [])[1];
    if (!ip || !isIp(ip)) return E('The syntax supplied for this command is not valid. Example: netsh interface ip set dns "Ethernet" static 10.0.0.10');
    m.dns = [ip]; m.dnsManual = true; act(c.env, 'dns', m.name, { to: ip }); return 'Ok.';
  }
  if (/add dns(servers)?/.test(raw)) { const ip = c.a.pos.find(isIp); if (!ip) return E('Specify an IP address.'); m.dns.push(ip); m.dnsManual = true; act(c.env, 'dns', m.name, { to: m.dns.join(',') }); return 'Ok.'; }
  return E('Supported here: netsh interface ip show config | set dns "Ethernet" static <ip> | set dns "Ethernet" dhcp | add dns "Ethernet" <ip> index=2');
});
reg('Enter-PSSession etsn', c => {
  const t = c.a.pos[0] || c.a.named.computername; if (!t) return E('Usage: Enter-PSSession <computer>');
  if (c.env.cur !== c.env.home) return E('You are already in a remote session. Type exit first.');
  const r = resolve(c.env, c.m, t);
  const err = 'Enter-PSSession : Connecting to remote server ' + t + ' failed with the following error message : WinRM cannot complete the operation. Verify that the specified computer name is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled.';
  if (!r.ok) return E(err);
  const tm = S.connectable(c.env, c.m, r.ip, 'WinRM');
  if (!tm) return E(err);
  c.env.cur = tm.name; act(c.env, 'pssession', tm.name);
  return '';
});
reg('exit Exit-PSSession logout', c => { if (c.env.cur === c.env.home) return 'You are on your starting machine. (Nothing to exit.)'; c.env.cur = c.env.home; return ''; });

/* ---------- system ---------- */
reg('w32tm', c => {
  const raw = lc(c.raw), m = c.m, s = m.services.W32Time;
  if (!s || s.status !== 'Running') return E('The following error occurred: The service has not been started. (0x80070426)');
  if (/\/resync/.test(raw)) {
    if (!reach(c.env, m, '10.0.0.10').ok) return E('Sending resync command to local computer\nThe computer did not resync because no time data was available.');
    m.clockBad = false; m.clockSkew = 0; act(c.env, 'timesync', m.name);
    return 'Sending resync command to local computer\nThe command completed successfully.';
  }
  if (/\/query/.test(raw)) return kv([['Leap Indicator', '0(no warning)'], ['Stratum', m.clockBad ? '1 (primary reference - syncd by radio clock)' : '3 (secondary reference - syncd by (S)NTP)'],
    ['Last Successful Sync Time', m.clockBad || m.clockSkew ? 'unspecified' : '05/12/2026 10:12:03'], ['Source', m.clockBad ? 'Local CMOS Clock' : m.clockSkew ? 'Free-running System Clock' : 'HQ-DC01.' + DOMAIN], ['Poll Interval', '10 (1024s)']]);
  return E('Usage: w32tm /query /status | w32tm /resync');
});
function procTable(m, v) {
  const rows = m.procs.map(p => v ? [p.name, p.pid, 'Console', '1', p.mem, p.status] : [p.name, p.pid, 'Console', '1', p.mem]);
  const base = [['System', 4, 'Services', '0', '1,204 K', 'Running'], ['explorer.exe', 5512, 'Console', '1', '98,112 K', 'Running']].map(r => v ? r : r.slice(0, 5));
  return tbl(v ? ['Image Name', 'PID', 'Session Name', 'Session#', 'Mem Usage', 'Status'] : ['Image Name', 'PID', 'Session Name', 'Session#', 'Mem Usage'], base.concat(rows));
}
reg('tasklist', c => '\n' + procTable(c.m, /\/v/i.test(c.raw)));
reg('Get-Process ps', c => tbl(['ProcessName', 'Id', 'Responding', 'WS(K)'], [['explorer', 5512, 'True', '98112']].concat(c.m.procs.map(p => [p.name.replace(/\.exe$/i, ''), p.pid, p.status === 'Not Responding' ? 'False' : 'True', p.mem.replace(/[^\d]/g, '')]))));
function killProc(c, name, pid, force) {
  const m = c.m;
  const p = m.procs.find(x => (name && (lc(x.name) === lc(name) || lc(x.name) === lc(name) + '.exe')) || (pid && String(x.pid) === String(pid)));
  if (!p) return E('ERROR: The process "' + (name || pid) + '" not found.');
  if (p.status === 'Not Responding' && !force) return E('ERROR: The process "' + p.name + '" with PID ' + p.pid + ' could not be terminated.\nReason: This process can only be terminated forcefully (with /F option).');
  m.procs = m.procs.filter(x => x !== p); act(c.env, 'kill', p.name, { on: m.name });
  return 'SUCCESS: The process "' + p.name + '" with PID ' + p.pid + ' has been terminated.';
}
reg('taskkill', c => {
  const t = c.t; let name = null, pid = null; const force = t.some(x => lc(x) === '/f');
  t.forEach((x, i) => { if (lc(x) === '/im') name = t[i + 1]; if (lc(x) === '/pid') pid = t[i + 1]; });
  if (!name && !pid) return E('ERROR: Invalid syntax. Use: taskkill /im <name.exe> /f  or  taskkill /pid <n> /f');
  return killProc(c, name, pid, force);
});
reg('Stop-Process kill', c => { const r = killProc(c, c.a.named.name || c.a.pos[0], c.a.named.id, !!c.a.named.force); return r.e ? r : ''; });
reg('cmdkey', c => {
  const m = c.m, t = c.t[1] || '';
  if (/^\/list/i.test(t)) {
    if (!m.creds.length) return '\nCurrently stored credentials:\n\n* NONE *';
    return '\nCurrently stored credentials:\n\n' + m.creds.map(k => '    Target: ' + k.target + '\n    Type: ' + k.type + '\n    User: ' + k.user + '\n    ' + (k.note || 'Local machine persistence')).join('\n\n');
  }
  const d = /^\/delete:(.+)$/i.exec(t);
  if (d) {
    const tg = lc(d[1]).replace(/^domain:target=/, '');
    const before = m.creds.length; m.creds = m.creds.filter(k => !lc(k.target).endsWith(tg));
    if (m.creds.length === before) return E('\nCMDKEY: Element not found.');
    act(c.env, 'cmdkeydel', tg, { on: m.name }); return '\nCMDKEY: Credential deleted successfully.';
  }
  return E('Usage: cmdkey /list   |   cmdkey /delete:<target>');
});

/* ---------- services ---------- */
function svc(m, n) { if (!n) return null; const k = Object.keys(m.services).find(x => lc(x) === lc(n) || lc(m.services[x].display) === lc(n)); return k ? m.services[k] : null; }
function wild(p) { return new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'); }
reg('Get-Service gsv', c => {
  const n = c.a.pos[0] || c.a.named.name;
  let list = Object.values(c.m.services);
  if (n) { const re = wild(n); list = list.filter(s => re.test(s.name) || re.test(s.display)); if (!list.length) return E("Get-Service : Cannot find any service with service name '" + n + "'."); }
  return tbl(['Status', 'Name', 'DisplayName'], list.map(s => [s.status, s.name, s.display])) + (n ? '' : '');
});
function startSvc(c, s) {
  const env = c.env, m = c.m;
  if (s.status === 'Running') return '';
  if (s.start === 'Disabled') return E("Start-Service : Service '" + s.display + ' (' + s.name + ")' cannot be started due to the following error: Cannot start service " + s.name + " on computer '.'.\n    The service cannot be started, either because it is disabled or because it has no enabled devices associated with it.");
  const fail = svcCheck(env, m, s);
  if (fail) { return E("Start-Service : Failed to start service '" + s.display + ' (' + s.name + ")'.\n" + fail); }
  s.status = 'Running'; s.startedTick = env.tick;
  if (s.name === 'KHPosAgent') { const k = findFile(m, POSINI); s.loadedIp = k ? S.ini(m.files[k], 'ServerIP') : ''; }
  act(env, 'start', s.name, { on: m.name });
  return '';
}
function svcCheck(env, m, s) {
  if (s.name === 'FbrFiscalBridge' && m.clockBad) {
    S.ev(m, 'Application', { time: '01/01/2019 08:15:10', type: 'Error', source: 'FbrFiscalBridge', id: 3021, msg: 'TLS handshake with fiscal gateway failed: the remote certificate is not yet valid (NotBefore 2026-03-01, local time 2019-01-01). Bridge stopping. Invoices will queue locally.' });
    return '    Event 3021: TLS handshake with fiscal gateway failed (certificate not yet valid). See the Application log.';
  }
  if (s.account) {
    const u = getU(env, s.account);
    if (!u || u.pwdExpired || u.pwd !== s.pwd || !u.enabled || u.locked) {
      const why = !u ? 'unknown account' : u.pwdExpired ? 'The password for this account has expired.' : !u.enabled ? 'Account is disabled.' : u.locked ? 'The referenced account is currently locked out.' : 'The user name or password is incorrect.';
      S.ev(m, 'System', { time: env.now + ':4' + env.tick % 10, type: 'Error', source: 'Service Control Manager', id: 7038, msg: 'The ' + s.name + ' service was unable to log on as ' + NB + '\\' + s.account + ' with the currently configured password due to the following error:\n' + why });
      S.ev(m, 'System', { time: env.now + ':4' + env.tick % 10, type: 'Error', source: 'Service Control Manager', id: 7000, msg: 'The ' + s.display + ' service failed to start due to the following error:\nThe service did not start due to a logon failure.' });
      return '    The service did not start due to a logon failure. (System log has details.)';
    }
  }
  if (s.name === 'DHCPServer' && !m.up) return 'host down';
  return null;
}
reg('Start-Service sasv', c => { const n = c.a.pos[0] || c.a.named.name; const s = svc(c.m, n); if (!s) return E("Start-Service : Cannot find any service with service name '" + n + "'."); return startSvc(c, s); });
reg('Stop-Service spsv', c => { const n = c.a.pos[0] || c.a.named.name; const s = svc(c.m, n); if (!s) return E("Stop-Service : Cannot find any service with service name '" + n + "'."); s.status = 'Stopped'; act(c.env, 'stop', s.name, { on: c.m.name }); return ''; });
reg('Restart-Service', c => {
  const n = c.a.pos[0] || c.a.named.name; const s = svc(c.m, n); if (!s) return E("Restart-Service : Cannot find any service with service name '" + n + "'.");
  if (s.start === 'Disabled') return E("Restart-Service : Service '" + s.display + ' (' + s.name + ")' cannot be started because it is disabled.");
  s.status = 'Stopped'; act(c.env, 'restart', s.name, { on: c.m.name });
  const r = startSvc(c, s); return r.e ? r : "WARNING: Waiting for service '" + s.display + ' (' + s.name + ")' to start...";
});
reg('Set-Service', c => {
  const n = c.a.pos[0] || c.a.named.name; const s = svc(c.m, n); if (!s) return E("Set-Service : Service " + n + " was not found on computer '.'.");
  const st = c.a.named.startuptype;
  if (st) { const v = { automatic: 'Automatic', manual: 'Manual', disabled: 'Disabled', automaticdelayedstart: 'Automatic' }[lc(st)]; if (!v) return E('Set-Service : Invalid -StartupType. Use Automatic, Manual or Disabled.'); s.start = v; act(c.env, 'startup', s.name, { to: v, on: c.m.name }); }
  if (c.a.named.status) { if (lc(c.a.named.status) === 'running') { const r = startSvc(c, s); if (r.e) return r; } else if (lc(c.a.named.status) === 'stopped') s.status = 'Stopped'; }
  return '';
});
reg('sc sc.exe', c => {
  const sub = lc(c.t[1]), s = svc(c.m, c.t[2]);
  if (!sub || !c.t[2]) return E('Usage: sc query <service> | sc start <service> | sc stop <service> | sc config <service> start= auto | password= <pwd>');
  if (!s) return E('[SC] OpenService FAILED 1060:\n\nThe specified service does not exist as an installed service.');
  if (sub === 'query' || sub === 'qc') return '\nSERVICE_NAME: ' + s.name + '\n        DISPLAY_NAME       : ' + s.display + '\n        STATE              : ' + (s.status === 'Running' ? '4  RUNNING' : '1  STOPPED') + '\n        START_TYPE         : ' + ({ Automatic: '2   AUTO_START', Manual: '3   DEMAND_START', Disabled: '4   DISABLED' }[s.start]) + (s.account ? '\n        SERVICE_START_NAME : ' + NB + '\\' + s.account : '');
  if (sub === 'start') { const r = startSvc(c, s); return r.e ? r : '\nSERVICE_NAME: ' + s.name + '\n        STATE              : 2  START_PENDING'; }
  if (sub === 'stop') { s.status = 'Stopped'; return '\nSERVICE_NAME: ' + s.name + '\n        STATE              : 3  STOP_PENDING'; }
  if (sub === 'config') {
    const i = c.t.findIndex(x => lc(x) === 'password='); const j = c.t.findIndex(x => lc(x) === 'start=');
    if (i > 0 && c.t[i + 1]) { s.pwd = c.t[i + 1]; act(c.env, 'svcpwd', s.name, { on: c.m.name }); }
    if (j > 0 && c.t[j + 1]) s.start = { auto: 'Automatic', demand: 'Manual', disabled: 'Disabled' }[lc(c.t[j + 1])] || s.start;
    if (i < 0 && j < 0) return E('Usage: sc config <service> password= <pwd>   (note the space after "=")');
    return '[SC] ChangeServiceConfig SUCCESS';
  }
  return E('Unsupported sc sub-command.');
});

/* ---------- event logs ---------- */
function evlog(c, logName) {
  const name = Object.keys(c.m.events).find(k => lc(k) === lc(logName));
  if (!name) return E('Get-EventLog : The event log \'' + logName + '\' on computer \'.\' does not exist. Try System, Application or Security.');
  let list = c.m.events[name].slice();
  const et = c.a.named.entrytype; if (et) list = list.filter(e => lc(e.type).includes(lc(et)));
  const src = c.a.named.source; if (src) list = list.filter(e => wild('*' + src + '*').test(e.source));
  const id = c.a.named.instanceid || c.a.named.id; if (id) list = list.filter(e => String(e.id) === String(id));
  const n = parseInt(c.a.named.newest || c.a.named.maxevents, 10) || 10;
  list = list.slice(0, n);
  act(c.env, 'eventlog', name, { on: c.m.name });
  if (!list.length) return 'No matching entries in the ' + name + ' log.';
  return list.map(e => kv([['TimeGenerated', e.time], ['EntryType', e.type], ['Source', e.source], ['EventID', e.id], ['Message', e.msg.replace(/\n/g, '\n                ')]])).join('\n\n');
}
reg('Get-EventLog', c => { const l = c.a.named.logname || c.a.pos[0]; if (!l) return E('Usage: Get-EventLog -LogName System|Application|Security [-Newest 10] [-EntryType Error]'); return evlog(c, l); });
reg('Get-WinEvent eventvwr', c => { const l = c.a.named.logname || c.a.pos[0]; if (!l) return E('Usage: Get-WinEvent -LogName System|Application|Security [-MaxEvents 10]'); return evlog(c, l); });

/* ---------- files ---------- */
reg('type cat Get-Content gc more', c => {
  const p = c.a.pos[0] || c.a.named.path; if (!p) return E('Usage: type <file>');
  const k = findFile(c.m, p); if (!k) return E("Get-Content : Cannot find path '" + p + "' because it does not exist.");
  act(c.env, 'read', k, { on: c.m.name }); return c.m.files[k];
});
reg('dir ls Get-ChildItem gci', c => {
  const p = lc(normPath(c.a.pos[0] || c.a.named.path || 'C:'));
  const kids = new Map();
  Object.keys(c.m.files).forEach(k => { if (lc(k).startsWith(p + '\\')) { const rest = k.slice(p.length + 1); const part = rest.split('\\')[0]; kids.set(part, rest.includes('\\') ? '<DIR>' : String(c.m.files[k].length)); } });
  if (!kids.size) return E("Get-ChildItem : Cannot find path '" + (c.a.pos[0] || p) + "' or it is empty in this simulator.");
  return '\n    Directory: ' + normPath(c.a.pos[0] || 'C:') + '\n\n' + tbl(['Mode', 'LastWriteTime', 'Length', 'Name'], [...kids].map(([n, s]) => [s === '<DIR>' ? 'd-----' : '-a----', '05/12/2026 09:41', s === '<DIR>' ? '' : s, n]));
});
reg('notepad notepad.exe edit', c => {
  const p = c.a.pos[0]; if (!p) return E('Usage: notepad <file>');
  const k = findFile(c.m, p); if (!k) return E('Notepad: Cannot find the ' + p + ' file.');
  return { editor: k, out: 'Opening ' + k + ' in Notepad...' };
});
reg('Remove-Item del rm erase', c => {
  const p = normPath(c.a.pos[0] || c.a.named.path); if (!p) return E('Usage: Remove-Item <path>');
  const m = c.m; let del = [];
  if (p.endsWith('*')) { const dir = lc(p.replace(/\\?\*$/, '')); del = Object.keys(m.files).filter(k => lc(k).startsWith(dir + '\\')); }
  else { const k = findFile(m, p); if (k) del = [k]; }
  if (!del.length) return E("Remove-Item : Cannot find path '" + p + "' because it does not exist.");
  if (lc(p).startsWith(lc(SPOOL))) {
    if (spoolerOk(m)) return E("Remove-Item : Cannot remove item " + del[0] + ": The process cannot access the file because it is being used by another process. (Stop the Spooler service first.)");
    m.printers.forEach(pr => { pr.jobs = []; });
  }
  if (del.some(k => /system32\\drivers\\etc\\hosts$/i.test(k))) return E('Remove-Item : Access to the path is denied. (Edit the hosts file with notepad instead of deleting it.)');
  del.forEach(k => delete m.files[k]); act(c.env, 'delete', p, { on: m.name, n: del.length });
  return '';
});

/* ---------- Active Directory ---------- */
function userOut(env, u, full) {
  const parts = u.name.split(' ');
  const rows = [['DistinguishedName', u.dn], ['Enabled', u.enabled ? 'True' : 'False'], ['GivenName', parts[0]], ['Name', u.name], ['ObjectClass', 'user'],
    ['SamAccountName', u.sam], ['Surname', parts.slice(1).join(' ')], ['UserPrincipalName', u.sam + '@' + DOMAIN]];
  if (full) rows.push(['BadLogonCount', u.bad], ['Department', u.dept], ['LastBadPasswordAttempt', u.lastBad], ['LastLogonDate', u.lastLogon], ['LockedOut', u.locked ? 'True' : 'False'],
    ['MemberOf', '{' + groupsOf(env, u.sam).filter(g => g !== 'Domain Users').map(g => 'CN=' + g).join(', ') + '}'], ['PasswordExpired', u.pwdExpired ? 'True' : 'False'],
    ['PasswordLastSet', u.pwdLast], ['PasswordNeverExpires', u.neverExpires ? 'True' : 'False'], ['pwdLastSet (must change)', u.mustChange ? '0  (user must change password at next logon)' : 'set'], ['Title', u.title]);
  if (full) rows.sort((a, b) => a[0].localeCompare(b[0]));
  return '\n' + kv(rows);
}
reg('Get-ADUser', c => {
  const f = c.a.named.filter;
  if (f) {
    const m = /'\*?([^'*]+)\*?'|"\*?([^"*]+)\*?"/.exec(c.raw.replace(/-Filter\s+/i, '')) || [];
    const q = lc(m[1] || m[2] || (f === '*' ? '' : String(f).replace(/\*/g, '')));
    const list = Object.values(c.env.ad.users).filter(u => !q || lc(u.name).includes(q) || lc(u.sam).includes(q));
    act(c.env, 'adsearch', q);
    return list.length ? tbl(['SamAccountName', 'Name', 'Enabled', 'Title'], list.map(u => [u.sam, u.name, u.enabled ? 'True' : 'False', u.title])) : 'No users matched.';
  }
  const id = c.a.named.identity || c.a.pos[0]; if (!id) return E('Usage: Get-ADUser <samAccountName> -Properties *   or   Get-ADUser -Filter "Name -like \'*khan*\'"');
  const u = getU(c.env, id); if (!u) return notFound('Get-ADUser', id);
  act(c.env, 'aduser', u.sam);
  return userOut(c.env, u, !!c.a.named.properties);
});
reg('Search-ADAccount', c => {
  const n = c.a.named; let list = Object.values(c.env.ad.users), what = '';
  if (n.lockedout) { list = list.filter(u => u.locked); what = 'locked'; }
  else if (n.accountdisabled) list = list.filter(u => !u.enabled);
  else if (n.passwordexpired) list = list.filter(u => u.pwdExpired);
  else return E('Usage: Search-ADAccount -LockedOut | -AccountDisabled | -PasswordExpired');
  act(c.env, 'adsearch', what);
  return list.length ? tbl(['SamAccountName', 'Name', 'LockedOut', 'Enabled', 'PasswordExpired'], list.map(u => [u.sam, u.name, u.locked ? 'True' : 'False', u.enabled ? 'True' : 'False', u.pwdExpired ? 'True' : 'False'])) : '';
});
function withUser(cmd, fn) { return c => { const id = c.a.named.identity || c.a.pos[0]; if (!id) return E('Usage: ' + cmd + ' <user>'); const u = getU(c.env, id); if (!u) return notFound(cmd, id); return fn(c, u) || ''; }; }
reg('Unlock-ADAccount', withUser('Unlock-ADAccount', (c, u) => { u.locked = false; u.bad = 0; act(c.env, 'unlock', u.sam); }));
reg('Enable-ADAccount', withUser('Enable-ADAccount', (c, u) => { u.enabled = true; act(c.env, 'enable', u.sam); }));
reg('Disable-ADAccount', withUser('Disable-ADAccount', (c, u) => { u.enabled = false; act(c.env, 'disable', u.sam); }));
reg('Set-ADAccountPassword', withUser('Set-ADAccountPassword', (c, u) => {
  if (!c.a.named.reset) return E('Set-ADAccountPassword : Use -Reset to set a new password without the old one (help desk reset).');
  const p = newPwd(c.raw);
  if (!p) return E('Set-ADAccountPassword : Supply the new password, e.g.  -NewPassword "Karak#Dec2026"  (the real cmdlet takes ConvertTo-SecureString or prompts).');
  if (!complexOk(p)) return E('Set-ADAccountPassword : The password does not meet the length, complexity, or history requirement of the domain. (8+ chars, upper, lower and a number.)');
  if (p === u.pwd) return E('Set-ADAccountPassword : The password does not meet the password history requirement of the domain.');
  u.pwd = p; u.pwdExpired = false; u.pwdLast = '05/12/2026 10:3' + (c.env.tick % 10); act(c.env, 'pwreset', u.sam);
}));
reg('Set-ADUser', withUser('Set-ADUser', (c, u) => {
  const n = c.a.named; const t = v => /^\$?true$/i.test(String(v));
  if (n.changepasswordatlogon !== undefined) { u.mustChange = t(n.changepasswordatlogon); act(c.env, 'mustchange', u.sam, { v: u.mustChange }); }
  if (n.passwordneverexpires !== undefined) { u.neverExpires = t(n.passwordneverexpires); if (u.neverExpires) u.pwdExpired = false; act(c.env, 'neverexpires', u.sam, { v: u.neverExpires }); }
  if (n.enabled !== undefined) { u.enabled = t(n.enabled); act(c.env, u.enabled ? 'enable' : 'disable', u.sam); }
  if (n.title) u.title = n.title;
}));
reg('Get-ADGroup', c => {
  const id = c.a.named.identity || c.a.pos[0];
  if (c.a.named.filter || !id) return tbl(['Name', 'Description'], Object.values(c.env.ad.groups).map(g => [g.name, g.desc]));
  const g = getG(c.env, id); if (!g) return notFound('Get-ADGroup', id);
  return '\n' + kv([['DistinguishedName', 'CN=' + g.name + ',OU=Groups,' + BASEDN], ['Description', g.desc], ['GroupScope', 'Global'], ['Name', g.name], ['MemberCount', g.members.length]]);
});
reg('Get-ADGroupMember', c => {
  const id = c.a.named.identity || c.a.pos[0]; const g = getG(c.env, id); if (!g) return notFound('Get-ADGroupMember', id || '');
  act(c.env, 'groupmembers', g.name);
  return g.members.length ? tbl(['name', 'SamAccountName', 'objectClass'], g.members.map(s => { const u = getU(c.env, s); return [u ? u.name : s, s, 'user']; })) : '(group has no members)';
});
function memberList(c) { const v = c.a.named.members || c.a.pos[1]; return v ? String(v + (c.a.pos.length > 2 ? ',' + c.a.pos.slice(2).join(',') : '')).split(/[,\s]+/).filter(Boolean) : []; }
reg('Add-ADGroupMember', c => {
  const id = c.a.named.identity || c.a.pos[0]; const g = getG(c.env, id); if (!g) return notFound('Add-ADGroupMember', id || '');
  const ms = memberList(c); if (!ms.length) return E('Usage: Add-ADGroupMember <group> -Members <user>');
  for (const s of ms) { const u = getU(c.env, s); if (!u) return notFound('Add-ADGroupMember', s); if (!g.members.some(x => lc(x) === lc(u.sam))) g.members.push(u.sam); act(c.env, 'groupadd', u.sam, { group: g.name }); }
  return '';
});
reg('Remove-ADGroupMember', c => {
  const id = c.a.named.identity || c.a.pos[0]; const g = getG(c.env, id); if (!g) return notFound('Remove-ADGroupMember', id || '');
  for (const s of memberList(c)) { const u = getU(c.env, s); if (!u) return notFound('Remove-ADGroupMember', s); g.members = g.members.filter(x => lc(x) !== lc(u.sam)); act(c.env, 'groupremove', u.sam, { group: g.name }); }
  return '';
});
reg('Get-ADPrincipalGroupMembership', withUser('Get-ADPrincipalGroupMembership', (c, u) => { act(c.env, 'groupsof', u.sam); return tbl(['name', 'GroupCategory', 'GroupScope'], groupsOf(c.env, u.sam).map(g => [g, 'Security', 'Global'])); }));
function getC(env, id) { if (!id) return null; const m = /^CN=([^,]+)/i.exec(id); const n = lc(m ? m[1] : id).replace(/\$$/, ''); return env.ad.computers[n] || null; }
reg('Get-ADComputer', c => {
  if (c.a.named.filter) {
    const f = String(c.a.named.filter).replace(/^["'{\s]+|["'}\s]+$/g, '');
    const lm = /name\s+-(?:like|eq)\s+["']?([^"'}]+)["']?/i.exec(f);
    const re = lm ? new RegExp('^' + lm[1].trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i') : /./;
    const list = Object.values(c.env.ad.computers).filter(k => f === '*' || re.test(k.name)).sort((x, y) => x.name < y.name ? -1 : 1);
    act(c.env, 'adcomputers', f);
    if (!list.length) return '';
    return tbl(['Name', 'DNSHostName', 'Enabled', 'DistinguishedName'], list.map(k => [k.name, lc(k.name) + '.' + DOMAIN, k.enabled ? 'True' : 'False', compDn(k)]));
  }
  const id = c.a.named.identity || c.a.pos[0]; const k = getC(c.env, id); if (!k) return notFound('Get-ADComputer', id || '');
  act(c.env, 'adcomputer', k.name);
  const rows = [['DistinguishedName', compDn(k)], ['DNSHostName', lc(k.name) + '.' + DOMAIN], ['Enabled', k.enabled ? 'True' : 'False'], ['Name', k.name], ['ObjectClass', 'computer'], ['SamAccountName', k.name + '$']];
  if (c.a.named.properties) rows.push(['OperatingSystem', k.os], ['LastLogonDate', k.lastLogon], ['whenCreated', k.created || '12/03/2025 11:20:41']);
  return '\n' + kv(rows);
});
reg('Get-ADOrganizationalUnit', c => tbl(['DistinguishedName'], c.env.ad.ous.map(o => [o])).replace(/^/, '') + '\n\n(Plus the default container CN=Computers,' + BASEDN + ' for new computers.)');
reg('Move-ADObject', c => {
  const id = c.a.named.identity || c.a.pos[0]; const tp = c.a.named.targetpath || c.a.pos[1];
  if (!id || !tp) return E('Usage: Move-ADObject <computer or DN> -TargetPath "OU=...,DC=karakhouse,DC=local"');
  const k = getC(c.env, id); if (!k) return notFound('Move-ADObject', id);
  const ouDn = c.env.ad.ous.find(o => lc(o) === lc(tp.replace(/\s*,\s*/g, ',')));
  if (!ouDn) return E("Move-ADObject : Directory object not found (the target path '" + tp + "' does not exist). Use Get-ADOrganizationalUnit -Filter * to list OUs.");
  k.ou = ouDn; act(c.env, 'move', k.name, { to: ouDn }); return '';
});
reg('Get-GPO', c => {
  act(c.env, 'gpo', 'all');
  return c.env.ad.gpos.map(g => kv([['DisplayName', g.name], ['GpoStatus', 'AllSettingsEnabled'], ['Description', g.desc], ['LinkedTo', g.links.join('\n                ')]])).join('\n\n');
});
reg('gpupdate', c => {
  const m = c.m;
  if (!reach(c.env, m, '10.0.0.10').ok && !reach(c.env, m, '10.0.0.11').ok) return E('Updating policy...\n\nComputer policy could not be updated successfully. The following errors were encountered:\nThe processing of Group Policy failed because of lack of network connectivity to a domain controller.');
  const k = c.env.ad.computers[lc(m.name)];
  m.gpoApplied = gposFor(c.env, k ? k.ou : BASEDN); act(c.env, 'gpupdate', m.name);
  return 'Updating policy...\n\nComputer Policy update has completed successfully.\nUser Policy update has completed successfully.';
});
reg('gpresult', c => {
  const m = c.m, k = c.env.ad.computers[lc(m.name)];
  act(c.env, 'gpresult', m.name);
  const notApplied = c.env.ad.gpos.filter(g => !m.gpoApplied.includes(g.name) && g.scope !== 'User');
  return '\nRSOP data for ' + NB + '\\it.tech on ' + m.name + ' : Logging Mode\n\nCOMPUTER SETTINGS\n------------------\n    ' + (k ? compDn(k).replace(k.ou, k.ou) : m.name) +
    (k && /CN=Computers/i.test(k.ou) ? '' : '') + '\n    Last time Group Policy was applied: 05/12/2026 at ' + (c.env.flags.gpTime || '07:58:12') + '\n    Group Policy was applied from:      HQ-DC01.' + DOMAIN +
    '\n\n    Applied Group Policy Objects\n    -----------------------------\n' + m.gpoApplied.map(g => '        ' + g).join('\n') +
    '\n\n    The following GPOs were not applied because they were filtered out\n    -------------------------------------------------------------------\n' +
    notApplied.slice(0, 3).map(g => '        ' + g.name + '\n            Filtering:  Not Applied (Unknown Reason) / not linked to this computer\'s OU').join('\n');
});
reg('net', c => {
  if (lc(c.t[1]) === 'use') {
    const drives = c.env.ad.gpos.filter(g => c.m.gpoApplied.includes(g.name) && g.drive).map(g => 'OK           ' + g.drive + '      Microsoft Windows Network');
    return 'New connections will be remembered.\n\n' + (drives.length ? 'Status       Local     Remote                    Network\n-------------------------------------------------------------------------------\n' + drives.join('\n') + '\nThe command completed successfully.' : 'There are no entries in the list.');
  }
  if (lc(c.t[1]) === 'user' && c.t[2]) { const u = getU(c.env, c.t[2]); if (!u) return E('The user name could not be found.'); return kv([['User name', u.sam], ['Full Name', u.name], ['Account active', u.enabled ? (u.locked ? 'Locked' : 'Yes') : 'No'], ['Password last set', u.pwdLast], ['Password expires', u.pwdExpired ? 'Expired' : u.neverExpires ? 'Never' : 'in ' + 49 + ' days']]); }
  return E('Supported: net use   |   net user <user> /domain');
});

/* ---------- printing ---------- */
const needSpool = (c, cmd) => spoolerOk(c.m) ? null : E(cmd + ' : The spooler service is not reachable. Ensure the spooler service is running.');
reg('Get-Printer', c => { const e = needSpool(c, 'Get-Printer'); if (e) return e; act(c.env, 'printers', c.m.name); let l = c.m.printers; const n = c.a.named.name || c.a.pos[0]; if (n) l = l.filter(p => wild(n).test(p.name)); return tbl(['Name', 'PortName', 'DriverName', 'PrinterStatus', 'Jobs'], l.map(p => [p.name, p.port, p.driver, printerStatus(c.env, c.m, p), p.jobs.length])); });
reg('Get-PrinterPort', c => { const e = needSpool(c, 'Get-PrinterPort'); if (e) return e; act(c.env, 'ports', c.m.name); return tbl(['Name', 'PrinterHostAddress'], Object.keys(c.m.pports).map(k => [k, c.m.pports[k].addr])); });
reg('Add-PrinterPort', c => {
  const e = needSpool(c, 'Add-PrinterPort'); if (e) return e;
  const n = c.a.named.name, a = c.a.named.printerhostaddress;
  if (!n || !a || !isIp(a)) return E('Usage: Add-PrinterPort -Name "IP_10.10.1.57" -PrinterHostAddress "10.10.1.57"');
  if (c.m.pports[n]) return E('Add-PrinterPort : The specified port already exists.');
  c.m.pports[n] = { addr: a }; act(c.env, 'addport', n, { addr: a }); return '';
});
reg('Get-PrinterDriver', c => { const e = needSpool(c, 'Get-PrinterDriver'); if (e) return e; return tbl(['Name', 'PrinterEnvironment', 'MajorVersion'], c.m.drivers.map(d => [d, 'Windows x64', 4])) + '\n\n(Drivers in the local driver store you can add: ' + c.env.driverStore.filter(d => !c.m.drivers.includes(d)).join('; ') + ')'; });
reg('Add-PrinterDriver', c => {
  const e = needSpool(c, 'Add-PrinterDriver'); if (e) return e;
  const n = c.a.named.name || c.a.pos[0]; const d = c.env.driverStore.find(x => lc(x) === lc(n));
  if (!d) return E('Add-PrinterDriver : The specified driver does not exist in the driver store. Available: ' + c.env.driverStore.join('; '));
  if (!c.m.drivers.includes(d)) c.m.drivers.push(d); act(c.env, 'adddriver', d); return '';
});
reg('Set-Printer', c => {
  const e = needSpool(c, 'Set-Printer'); if (e) return e;
  const p = printer(c.m, c.a.named.name || c.a.pos[0]); if (!p) return E('Set-Printer : The specified printer was not found.');
  if (c.a.named.portname) { const k = Object.keys(c.m.pports).find(x => lc(x) === lc(c.a.named.portname)); if (!k) return E('Set-Printer : The specified port does not exist. Create it first with Add-PrinterPort.'); p.port = k; act(c.env, 'setport', p.name, { port: k }); }
  if (c.a.named.drivername) { const d = c.m.drivers.find(x => lc(x) === lc(c.a.named.drivername)); if (!d) return E('Set-Printer : The printer driver is not installed. Add it first with Add-PrinterDriver.'); p.driver = d; act(c.env, 'setdriver', p.name, { driver: d }); }
  return '';
});
reg('Get-PrintConfiguration', c => { const e = needSpool(c, 'Get-PrintConfiguration'); if (e) return e; const p = printer(c.m, c.a.named.printername || c.a.pos[0]); if (!p) return E('Get-PrintConfiguration : The specified printer was not found.'); act(c.env, 'printconfig', p.name); return tbl(['PrinterName', 'ComputerName', 'Collate', 'Color', 'DuplexingMode', 'PaperSize'], [[p.name, c.m.name, 'True', 'False', 'OneSided', p.paper]]) + '\n\n(Paper sizes this driver offers: ' + (p.driver === 'Generic / Text Only' ? '58mm Roll, Letter' : '58mm Roll, 80mm Roll, A4') + ')'; });
reg('Set-PrintConfiguration', c => {
  const e = needSpool(c, 'Set-PrintConfiguration'); if (e) return e;
  const p = printer(c.m, c.a.named.printername || c.a.pos[0]); if (!p) return E('Set-PrintConfiguration : The specified printer was not found.');
  const ps = c.a.named.papersize; const ok = p.driver === 'Generic / Text Only' ? ['58mm Roll', 'Letter'] : ['58mm Roll', '80mm Roll', 'A4'];
  const v = ok.find(x => lc(x) === lc(ps)); if (!v) return E('Set-PrintConfiguration : Paper size "' + ps + '" is not supported by driver ' + p.driver + '. Supported: ' + ok.join(', '));
  p.paper = v; act(c.env, 'paper', p.name, { v }); return '';
});
reg('Get-PrintJob', c => { const e = needSpool(c, 'Get-PrintJob'); if (e) return e; const p = printer(c.m, c.a.named.printername || c.a.pos[0]); if (!p) return E('Usage: Get-PrintJob -PrinterName <printer>'); act(c.env, 'jobs', p.name); return p.jobs.length ? tbl(['Id', 'ComputerName', 'PrinterName', 'DocumentName', 'SubmittedTime', 'JobStatus', 'Size'], p.jobs.map(j => [j.id, c.m.name, p.name, j.doc, j.t || '05/12/2026 10:1' + (j.id % 10), j.status, j.size])) : '(queue is empty)'; });
reg('Remove-PrintJob', c => {
  const e = needSpool(c, 'Remove-PrintJob'); if (e) return e; const p = printer(c.m, c.a.named.printername || c.a.pos[0]); const id = c.a.named.id;
  if (!p || !id) return E('Usage: Remove-PrintJob -PrinterName <printer> -ID <n>');
  const j = p.jobs.find(x => String(x.id) === String(id)); if (!j) return E('Remove-PrintJob : The specified print job was not found.');
  p.jobs = p.jobs.filter(x => x !== j); act(c.env, 'removejob', p.name, { id: j.id, status: j.status }); return '';
});

/* ---------- POS / fiscal ---------- */
reg('posctl', c => {
  const m = c.m, sub = lc(c.t[1] || 'status'), k = findFile(m, POSINI);
  if (!m.services.KHPosAgent) return E("posctl: KH POS Agent is not installed on " + m.name + ". (Run posctl on a POS terminal.)");
  const a = m.services.KHPosAgent;
  if (sub === 'status') {
    act(c.env, 'posstatus', m.name);
    const on = S.posOnline(c.env, m); const pr = printer(m, S.ini(m.files[k], 'ReceiptPrinter')) || {};
    return '\n' + kv([['Store', S.ini(m.files[k], 'StoreName') + ' (' + S.ini(m.files[k], 'StoreCode') + ')'], ['POS agent', 'KHPosAgent ' + a.status],
      ['DB server (loaded)', a.status === 'Running' ? (a.loadedIp || '-') + ':1433' : '-'], ['DB server (pos.ini)', S.ini(m.files[k], 'ServerIP') + ':1433'],
      ['Mode', on ? 'ONLINE' : 'OFFLINE - sales are queued locally (' + (m.offlineQueue || 23) + ' bills waiting)'],
      ['Receipt printer', pr.name ? pr.name + ' (' + (spoolerOk(m) ? printerStatus(c.env, m, pr) : 'spooler stopped') + ')' : 'not found'],
      ['FBR fiscal bridge', fiscalOk(c.env, m) ? 'Connected - invoices are fiscalised' : 'NOT CONNECTED - ' + (m.fiscal ? m.fiscal.pending : 0) + ' invoices pending upload']]) +
      (a.status === 'Running' && a.loadedIp !== S.ini(m.files[k], 'ServerIP') ? '\n\nNote: pos.ini changed since the agent started. Restart KHPosAgent to load it.' : '');
  }
  if (sub === 'restart') { a.status = 'Stopped'; const r = startSvc(c, a); act(c.env, 'restart', 'KHPosAgent', { on: m.name }); return r.e ? r : 'KH POS Agent restarted. Loaded DB server ' + a.loadedIp; }
  if (sub === 'testprint') { const r = S.receipt(c.env, m, 'test'); act(c.env, 'testprint', m.name); return r.error ? { e: 'Test receipt: ' + r.error, receipt: r } : { out: 'Test receipt sent to ' + r.printer + '. Open the Printer output tab to see what came out.', receipt: r }; }
  if (sub === 'fiscal') {
    if (lc(c.t[2]) === 'sync') {
      if (!fiscalOk(c.env, m)) return E('Fiscal sync failed: bridge is not connected to the FBR gateway. Check the FbrFiscalBridge service, the system clock and internet access.');
      const n = m.fiscal.pending; m.fiscal.pending = 0; act(c.env, 'fiscalsync', m.name, { n });
      return 'Uploading ' + n + ' pending invoices to the FBR gateway...\n' + (n ? 'Uploaded ' + n + '/' + n + '. All invoices now have FBR invoice numbers.' : 'Nothing to upload.');
    }
    act(c.env, 'fiscal', m.name);
    const b = m.services.FbrFiscalBridge;
    return '\n' + kv([['Bridge service', b.status], ['Gateway', 'fiscal-gateway.example:443 (' + (reach(c.env, m, '203.0.113.10').ok ? 'reachable' : 'unreachable') + ')'], ['Local clock', m.clockBad ? '01/01/2019 08:14 (!)' : '05/12/2026 10:31'],
      ['Pending invoices', m.fiscal.pending], ['Last FBR invoice no.', m.fiscal.lastNo], ['Status', fiscalOk(c.env, m) ? 'OK' : 'NOT ISSUING FBR INVOICE NUMBERS']]);
  }
  return E('Usage: posctl status | restart | testprint | fiscal | fiscal sync');
});

/* ---------- ERP ---------- */
reg('erpadmin', c => {
  const env = c.env, sub = lc(c.t[1] || ''), arg = c.t[2];
  if (sub === 'user') {
    const u = getU(env, arg); if (!u) return E('erpadmin: no ERP user linked to "' + arg + '"');
    const e = env.erp.users[lc(u.sam)] || { status: 'Active', fails: 0 }; const gs = groupsOf(env, u.sam);
    act(env, 'erpuser', u.sam);
    const mods = [['Sales & Inventory', gs.includes('GG-ERP-Users')], ['Daily Cash-Up', gs.includes('GG-ERP-CashUp')], ['Finance / GL', gs.includes('GG-HQ-Finance')], ['Purchase approvals', gs.includes('GG-Branch-Managers')], ['ERP Administration', gs.includes('GG-ERP-Admins')]];
    const tok = env.flags.token && env.flags.token[lc(u.sam)];
    return '\n' + kv([['ERP user', u.sam + ' (' + u.name + ')'], ['ERP account', e.status + (e.fails ? ' (' + e.fails + ' failed logins)' : '')], ['Last login', e.last || '-']]) +
      '\n\nModule access (from AD group membership):\n' + mods.map(([n, ok]) => '  ' + n.padEnd(20) + (ok ? 'ALLOWED' : 'DENIED')).join('\n') +
      (tok ? '\n\nNote: the user\'s current Windows sign-in token was issued with these groups: ' + tok.join(', ') : '');
  }
  if (sub === 'unlock') { const u = getU(env, arg); if (!u) return E('erpadmin: unknown user'); const e = env.erp.users[lc(u.sam)]; e.status = 'Active'; e.fails = 0; act(env, 'erpunlock', u.sam); return 'ERP account ' + u.sam + ' unlocked.'; }
  if (sub === 'sessions') {
    act(env, 'erpsessions', '');
    return env.erp.sessions.length ? tbl(['SessionId', 'User', 'Host', 'Started', 'LastActivity', 'State'], env.erp.sessions.map(s => [s.id, s.user, s.host, s.start, s.last, s.state])) : '(no active ERP sessions)';
  }
  if (sub === 'kill-session') { const s = env.erp.sessions.find(x => lc(x.id) === lc(arg) || lc(x.user) === lc(arg)); if (!s) return E('erpadmin: session not found. Run erpadmin sessions'); env.erp.sessions = env.erp.sessions.filter(x => x !== s); act(env, 'erpkill', s.user, { id: s.id }); return 'Session ' + s.id + ' (' + s.user + ') ended. Any unsaved draft in that session was discarded.'; }
  if (sub === 'sync') {
    const ag = env.machines['HQ-APP01'].services.ErpSyncAgent; const sy = env.erp.sync;
    if (lc(arg) === 'retry') {
      if (ag.status !== 'Running') return E('erpadmin: ErpSyncAgent on HQ-APP01 is not running. Nothing can be synced.');
      const n = sy.pending; sy.pending = 0; sy.error = ''; sy.last = '05/12/2026 10:3' + env.tick % 10; act(env, 'erpsync', '', { n });
      return 'Replaying ' + n + ' queued branch transactions...\nDone. ' + n + ' transactions posted to head office ERP. Queue is empty.';
    }
    act(env, 'erpsyncstatus', '');
    return '\n' + kv([['Sync agent (HQ-APP01)', ag.status], ['Queued branch transactions', sy.pending], ['Last successful sync', sy.last], ['Last error', sy.error || '-']]);
  }
  return E('Usage: erpadmin user <user> | unlock <user> | sessions | kill-session <id> | sync status | sync retry');
});

/* ---------- mail & security (simulated cloud admin tools) ---------- */
function msg(env, id) { return env.mail.messages.find(m => String(m.id) === String(id)); }
reg('Get-MailMessage', c => {
  const u = getU(c.env, c.a.named.mailbox || c.a.pos[0]); if (!u) return E('Usage: Get-MailMessage -Mailbox <user>');
  act(c.env, 'mailbox', u.sam);
  const l = c.env.mail.messages.filter(m => m.to.some(x => lc(x) === lc(u.sam)) || lc(m.fromUser || '') === lc(u.sam));
  return l.length ? tbl(['Id', 'Received', 'From', 'Subject'], l.map(m => [m.id, m.time, m.from, m.subject])) : '(mailbox is empty)';
});
reg('Get-MailHeader', c => {
  const m = msg(c.env, c.a.named.id || c.a.pos[0]); if (!m) return E('Usage: Get-MailHeader -Id <n>');
  act(c.env, 'header', String(m.id));
  return '\n' + kv([['From', m.from], ['Reply-To', m.replyTo || m.from], ['Return-Path', m.returnPath || m.from], ['Subject', m.subject], ['Received', m.time + ' from ' + m.origin],
    ['Authentication-Results', 'spf=' + m.spf + '; dkim=' + m.dkim + '; dmarc=' + m.dmarc], ['Links in body', (m.links || []).join(', ') || 'none'], ['Body preview', m.body]]);
});
reg('Get-MessageTrace', c => {
  const m = msg(c.env, c.a.named.id || c.a.pos[0]); if (!m) return E('Usage: Get-MessageTrace -Id <n>');
  act(c.env, 'trace', String(m.id));
  return 'Message ' + m.id + ' "' + m.subject + '"\nDelivered to ' + m.to.length + ' mailboxes: ' + m.to.join(', ') + (m.clicks !== undefined ? '\nLink clicks recorded by the mail gateway: ' + (m.clicks.length ? m.clicks.join(', ') : 'none') : '');
});
reg('Remove-MailMessage', c => {
  const m = msg(c.env, c.a.named.id || c.a.pos[0]); if (!m) return E('Usage: Remove-MailMessage -Id <n> -AllMailboxes');
  if (!c.a.named.allmailboxes) { act(c.env, 'purge1', String(m.id)); return 'Removed message ' + m.id + ' from one mailbox only. Add -AllMailboxes to purge every copy (' + m.to.length + ' mailboxes).'; }
  c.env.mail.messages = c.env.mail.messages.filter(x => x !== m); act(c.env, 'purge', String(m.id));
  return 'Purged ' + m.to.length + ' copies of message ' + m.id + ' ("' + m.subject + '").';
});
reg('New-BlockedSender', c => {
  const d = lc(c.a.named.domain || c.a.named.address || c.a.pos[0] || ''); if (!d) return E('Usage: New-BlockedSender -Domain <domain>');
  if (/karakhouse\.(pk|local)$/.test(d)) return E('New-BlockedSender : Refusing to block your own company domain.');
  c.env.mail.blocked.push(d); act(c.env, 'block', d); return 'Mail from ' + d + ' will now be rejected at the gateway.';
});
reg('Get-SignInLog', c => {
  const u = getU(c.env, c.a.named.user || c.a.pos[0]); if (!u) return E('Usage: Get-SignInLog -User <user>');
  act(c.env, 'signins', u.sam);
  const l = c.env.mail.signins[lc(u.sam)] || [{ t: '05/12/2026 08:55', ip: '10.0.0.101', loc: 'Lahore, PK (office)', app: 'Windows sign-in', res: 'Success' }];
  return tbl(['Time', 'IP address', 'Location', 'App', 'Result'], l.map(s => [s.t, s.ip, s.loc, s.app, s.res]));
});
reg('Revoke-UserSession', c => {
  const u = getU(c.env, c.a.named.user || c.a.pos[0]); if (!u) return E('Usage: Revoke-UserSession -User <user>');
  c.env.mail.sessions[lc(u.sam)] = 0; act(c.env, 'revoke', u.sam); return 'All refresh tokens and web sessions for ' + u.sam + ' revoked. Every device must sign in again.';
});
reg('Get-InboxRule', c => {
  const u = getU(c.env, c.a.named.mailbox || c.a.pos[0]); if (!u) return E('Usage: Get-InboxRule -Mailbox <user>');
  act(c.env, 'rules', u.sam); const l = c.env.mail.rules[lc(u.sam)] || [];
  return l.length ? l.map(r => kv([['Name', r.name], ['Enabled', 'True'], ['Conditions', r.cond], ['Actions', r.action], ['Created', r.created]])).join('\n\n') : '(no inbox rules)';
});
reg('Remove-InboxRule', c => {
  const u = getU(c.env, c.a.named.mailbox || c.a.pos[0]); const n = c.a.named.name || c.a.named.identity || c.a.pos[1];
  if (!u || !n) return E('Usage: Remove-InboxRule -Mailbox <user> -Name "<rule name>"');
  const l = c.env.mail.rules[lc(u.sam)] || []; const r = l.find(x => lc(x.name) === lc(n)); if (!r) return E('Remove-InboxRule : The rule "' + n + '" was not found.');
  c.env.mail.rules[lc(u.sam)] = l.filter(x => x !== r); act(c.env, 'removerule', u.sam, { name: r.name }); return '';
});

S.commandNames = ['help', 'cls', 'hostname', 'whoami', 'Get-Date', 'ipconfig', 'ping', 'nslookup', 'tracert', 'Test-NetConnection', 'Get-DnsClientServerAddress', 'Set-DnsClientServerAddress', 'netsh', 'Enter-PSSession', 'exit',
  'w32tm', 'tasklist', 'taskkill', 'Get-Process', 'Stop-Process', 'cmdkey', 'Get-Service', 'Start-Service', 'Stop-Service', 'Restart-Service', 'Set-Service', 'sc', 'Get-EventLog', 'Get-WinEvent',
  'type', 'dir', 'notepad', 'Remove-Item', 'Get-ADUser', 'Search-ADAccount', 'Unlock-ADAccount', 'Enable-ADAccount', 'Disable-ADAccount', 'Set-ADAccountPassword', 'Set-ADUser', 'Get-ADGroup', 'Get-ADGroupMember',
  'Add-ADGroupMember', 'Remove-ADGroupMember', 'Get-ADPrincipalGroupMembership', 'Get-ADComputer', 'Resolve-DnsName', 'Get-ADOrganizationalUnit', 'Move-ADObject', 'Get-GPO', 'gpupdate', 'gpresult', 'net', 'Get-Printer', 'Get-PrinterPort',
  'Add-PrinterPort', 'Get-PrinterDriver', 'Add-PrinterDriver', 'Set-Printer', 'Get-PrintConfiguration', 'Set-PrintConfiguration', 'Get-PrintJob', 'Remove-PrintJob', 'posctl', 'erpadmin', 'Get-MailMessage', 'Get-MailHeader',
  'Get-MessageTrace', 'Remove-MailMessage', 'New-BlockedSender', 'Get-SignInLog', 'Revoke-UserSession', 'Get-InboxRule', 'Remove-InboxRule'];

/* ---------- run ---------- */
function tickWorld(env, scn) {
  for (const m of Object.values(env.machines)) {
    if (!spoolerOk(m)) continue;
    for (const p of m.printers) {
      if (!p.jobs.length) continue;
      if (env.badDrivers.includes(p.driver)) { crashSpooler(env, m, p); break; }
      if (p.jobs[0].status !== 'Error' && printerReach(env, m, p)) { const n = p.jobs.length; p.jobs = p.jobs.filter(j => j.status === 'Error'); if (n !== p.jobs.length) act(env, 'printed', p.name, { n: n - p.jobs.length }); }
    }
  }
  if (scn && scn.tick) scn.tick(env);
}
S.tickWorld = tickWorld;
S.run = function (env, raw, scn) {
  raw = String(raw || '').trim(); if (!raw) return { out: '' };
  let line = raw;
  if (line.includes('|')) {
    const parts = line.split('|').map(s => s.trim());
    const right = lc(parts[1].split(/\s+/)[0]);
    if (/^(select|select-object|fl|ft|format-list|format-table|out-string|sort|sort-object|more)$/.test(right)) line = parts[0];
    else if (lc(parts[parts.length - 1]).startsWith('remove-dhcpserverv4lease')) {
      const la = parseArgs(tokenize(parts[0]).slice(1)); const w = parts.length > 2 ? /hostname\s+-like\s+["']?([^"'\s]+)/i.exec(parts[1]) : null;
      return S.run(env, 'Remove-DhcpServerv4Lease -ScopeId ' + (la.named.scopeid || '') + (w ? ' -HostName "' + w[1] + '"' : ''), scn);
    }
    else if (/^(unlock-adaccount|enable-adaccount|disable-adaccount)$/.test(right)) {
      const lt = tokenize(parts[0]); const la = parseArgs(lt.slice(1)); let ids = [];
      if (lc(lt[0]) === 'get-aduser') ids = [la.named.identity || la.pos[0]];
      else if (lc(lt[0]) === 'search-adaccount' && la.named.lockedout) ids = Object.values(env.ad.users).filter(u => u.locked).map(u => u.sam);
      const outs = ids.map(id => S.run(env, parts[1].split(/\s+/)[0] + ' ' + id, scn));
      return { out: outs.map(o => o.out || '').join('\n') };
    } else return { e: 'Pipelines are simplified in this simulator. Run the commands one at a time (for example Unlock-ADAccount <user>).' };
  }
  const t = tokenize(line); const name = lc(t[0]);
  const fn = C[name];
  env.tick++;
  let res;
  if (!fn) res = { e: t[0] + " : The term '" + t[0] + "' is not recognized as the name of a cmdlet, function, script file, or operable program.\nType help to see the commands this simulator understands." };
  else {
    const m = env.machines[env.cur];
    try { res = fn({ env, m, t, a: parseArgs(t.slice(1)), raw: line }); } catch (err) { res = { e: 'Simulator error: ' + err.message }; }
    if (typeof res === 'string') res = { out: res };
    if (!res) res = { out: '' };
  }
  S.tickWorld(env, scn);
  return res;
};
S.connectable = function (env, m, ip, kind) {
  const rc = reach(env, m, ip); const tm = rc.ok && rc.h && rc.h.services ? rc.h : null;
  if (!tm) return null;
  if (kind === 'WinRM' && (!tm.services.WinRM || tm.services.WinRM.status !== 'Running')) return null;
  if (kind === 'RDP' && !tm.ports.includes(3389)) return null;
  return tm;
};
Object.assign(S, { reg, C, svc, printer, printerStatus, spoolerOk, printerReach, gposFor, compDn, getG, getC, wild, E, isIp, act, startSvc, ouDn: ou, ouRaw: ou, complexOk, tokenize, parseArgs, normPath, macFor, crashSpooler });
S.prompt = env => (env.cur !== env.home ? '[' + env.cur + ']: ' : '') + 'PS C:\\Users\\it.tech> ';
})();
