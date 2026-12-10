/* Branchline Help Desk: domain controllers.
   Adds the AD DS side of the world: AD sites, branch DCs, FSMO roles, replication between DCs (with real error codes),
   DC locator / SRV records, SYSVOL (DFSR) state, the PDC time hierarchy, secure channels and scheduled tasks.
   Commands: repadmin, dcdiag, netdom, nltest, ntdsutil (one line), w32tm (full), dfsrmig, dfsrdiag, wmic (DFSR),
   Get-ADDomainController / Get-ADDomain / Get-ADForest / Get-ADReplicationFailure / Get-ADReplicationPartnerMetadata,
   Move-ADDirectoryServerOperationMasterRole, Install/Uninstall-ADDSDomainController, Test-ComputerSecureChannel,
   Reset-ComputerMachinePassword, Add/Remove-Computer, Get/Set-ADObject (DFSR subscription), scheduled tasks, net share.
   Loads after itdocs.js and before the scenarios. Behaviour of older commands only changes when a ticket calls S.dcOn(env). */
(function () {
'use strict';
const S = window.SIM, reg = S.reg, C = S.C, E = S.E, kv = S.kv, tbl = S.tbl, act = S.act, lc = S.lc;
const DOMAIN = S.DOMAIN, NB = S.NB, BASEDN = S.BASEDN;
const DCOU = 'OU=Domain Controllers,' + BASEDN;
const fq = n => lc(n) + '.' + DOMAIN;
const SITE_OF = { HQ: 'Lahore-HQ', GUL: 'Lahore-HQ', JT: 'Lahore-HQ', DHA: 'Karachi', CLF: 'Karachi', F7: 'North', SDR: 'North' };
const SITES = ['Lahore-HQ', 'Karachi', 'North'];
const ROLES = [['schema', 'Schema master', 'SchemaMaster'], ['naming', 'Domain naming master', 'DomainNamingMaster'], ['pdc', 'PDC', 'PDCEmulator'], ['rid', 'RID pool manager', 'RIDMaster'], ['infra', 'Infrastructure master', 'InfrastructureMaster']];
const GOODNTP = /^(\d\.)?(pk\.|asia\.)?pool\.ntp\.org$|^time\.windows\.com$/i;
const NC = ['DC=karakhouse,DC=local', 'CN=Configuration,DC=karakhouse,DC=local', 'CN=Schema,CN=Configuration,DC=karakhouse,DC=local', 'DC=DomainDnsZones,DC=karakhouse,DC=local', 'DC=ForestDnsZones,DC=karakhouse,DC=local'];
const ERR = {
  1722: ['0x6ba', 'The RPC server is unavailable.'],
  8457: ['0x2109', 'The destination server is currently rejecting replication requests.'],
  8456: ['0x2108', 'The source server is currently rejecting replication requests.'],
  8524: ['0x214c', 'The DSA operation is unable to proceed because of a DNS lookup failure.'],
  1398: ['0x576', 'There is a time and/or date difference between the client and server.'],
  8606: ['0x219e', 'Insufficient attributes were given to create an object. This object may not exist because it may have been deleted and already garbage collected.']
};
const hex = (s, n) => { let h = 0; for (const ch of s) h = (h * 131 + ch.charCodeAt(0)) >>> 0; let o = ''; while (o.length < n) { h = (h * 1103515245 + 12345) >>> 0; o += (h >>> 8).toString(16).padStart(6, '0'); } return o.slice(0, n); };
const guid = s => { const x = hex(s, 32); return x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20, 32); };
S.dcVol = n => guid('vol:' + n).toUpperCase();
S.gpoGuid = name => '{' + guid('gpo:' + name).toUpperCase() + '}';
const codeOfIp = ip => { const p = String(ip || '').split('.').slice(0, 3).join('.'); const k = Object.keys(S.NETS).find(c => S.NETS[c] === p); return k || (/^10\.(0|8)\./.test(ip) ? 'HQ' : null); };
S.siteOfIp = ip => SITE_OF[codeOfIp(ip)] || 'Lahore-HQ';
const stamp = env => '2026-12-05 10:' + String(30 + (env.tick % 29)).padStart(2, '0') + ':' + String((env.tick * 7) % 60).padStart(2, '0');
const isDc = (env, m) => !!(m && env.dc && env.dc.dcs[m.name] && m.services.NTDS);

/* ---------- model ---------- */
function mkDc(name, site, o) {
  return Object.assign({ name, site, gc: true, inDis: false, outDis: false, rollback: false, reg: true, seen: {}, inv: guid('inv:' + name), oguid: guid('dsa:' + name),
    sysvol: 'Normal', shared: true, gptMissing: {}, subEnabled: true, vol: guid('vol:' + name).toUpperCase(), time: { type: 'NT5DS', peers: '', reliable: false }, ridLow: false, orphan: false }, o || {});
}
function dcServices(m) {
  [['Netlogon', 'Netlogon'], ['DFSR', 'DFS Replication'], ['Kdc', 'Kerberos Key Distribution Center'], ['IsmServ', 'Intersite Messaging'], ['ADWS', 'Active Directory Web Services']].forEach(([n, d]) => {
    if (!m.services[n] || m.services[n].decoy) m.services[n] = { name: n, display: d, status: 'Running', start: 'Automatic' };
  });
  ['Directory Service', 'DFS Replication', 'DNS Server'].forEach(l => { if (!m.events[l]) m.events[l] = []; });
}
const origNew = S.newEnv;
S.newEnv = function () {
  const env = origNew();
  env.dc = { active: false, dcs: {}, fsmo: {}, changes: [], links: {}, ns: [], tasks: true };
  ['HQ-DC01', 'HQ-DC02'].forEach(n => { const m = env.machines[n]; if (!m) return; dcServices(m); env.dc.dcs[n] = mkDc(n, 'Lahore-HQ'); env.dc.ns.push(fq(n)); });
  ROLES.forEach(r => { env.dc.fsmo[r[0]] = 'HQ-DC01'; });
  if (env.dc.dcs['HQ-DC01']) env.dc.dcs['HQ-DC01'].time = { type: 'NTP', peers: '0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8', reliable: true };
  return env;
};
S.dcOn = env => { env.dc.active = true; return env.dc; };
/* add a domain controller (branch DC or extra HQ DC) */
S.dcAdd = function (env, name, ip, site, o) {
  o = o || {};
  const m = env.machines[name] || S.addMachine(env, { name, ip, role: 'server', os: o.os || 'Windows Server 2022 Standard', dhcp: false, ou: DCOU, ports: [53, 88, 135, 389, 445, 636, 3268, 5985], services: { NTDS: {}, DNS: {} }, dnsInternal: true, dns: o.dns || ['10.0.0.10', '127.0.0.1'] });
  dcServices(m);
  const D = env.dc.dcs[name] = mkDc(name, site, o.dc);
  env.dc.changes.forEach(c => { D.seen[c.id] = true; });
  if (!env.dc.ns.includes(fq(name))) env.dc.ns.push(fq(name));
  return m;
};
S.dcBranch = (env, code, o) => S.dcAdd(env, code + '-DC01', S.NETS[code] + '.12', SITE_OF[code], o);
const pdcName = env => env.dc.fsmo.pdc;
const dcM = (env, n) => env.machines[n];
const dcUp = (env, n) => { const m = dcM(env, n), D = env.dc.dcs[n]; return !!(m && m.up !== false && D && !D.orphan && m.services.NTDS && m.services.NTDS.status === 'Running'); };
S.dcUp = dcUp;

/* changes made on one DC that replicate to the others */
S.dcChange = function (env, origin, kind, key, data, seenBy) {
  const id = 'c' + (env.dc.changes.length + 1);
  const c = Object.assign({ id, kind, key, origin }, data || {}); env.dc.changes.push(c);
  (seenBy || [origin]).forEach(n => { if (env.dc.dcs[n]) env.dc.dcs[n].seen[id] = true; });
  return c;
};
S.dcHas = (env, n, c) => !!(c && env.dc.dcs[n] && env.dc.dcs[n].seen[c.id]);
S.dcView = function (env, n, kind, key) { const D = env.dc.dcs[n]; if (!D) return null; let last = null; env.dc.changes.forEach(c => { if (c.kind === kind && lc(c.key) === lc(key) && D.seen[c.id]) last = c; }); return last; };
S.dcLatest = (env, kind, key) => { let last = null; env.dc.changes.forEach(c => { if (c.kind === kind && lc(c.key) === lc(key)) last = c; }); return last; };

/* inbound partners (simplified KCC: HQ DCs replicate with each other and with every branch DC; branch DCs pull from an HQ DC) */
S.dcPartners = function (env, n) {
  const D = env.dc.dcs[n]; if (!D) return [];
  const all = Object.keys(env.dc.dcs).filter(x => x !== n);
  if (D.site === 'Lahore-HQ') return all;
  const hq = all.filter(x => env.dc.dcs[x].site === 'Lahore-HQ');
  return hq.length ? [hq.includes('HQ-DC01') ? 'HQ-DC01' : hq[0]].concat(all.filter(x => env.dc.dcs[x].site === D.site)) : all;
};
function resolvesFrom(env, m, name) { const r = S.resolve(env, m, name, { noHosts: true }); return r.ok; }
S.dcReplResult = function (env, dst, src) {
  const Dd = env.dc.dcs[dst], Ds = env.dc.dcs[src], md = dcM(env, dst), ms = dcM(env, src);
  if (!Dd || !Ds) return 8606;
  if (Dd.inDis || Dd.rollback) return 8457;
  if (Ds.outDis || Ds.rollback) return 8456;
  if (!Ds.reg && Ds.cnameGone) return 8524;
  if (!resolvesFrom(env, md, src)) return 8524;
  if (!ms || ms.up === false || Ds.orphan || !S.reach(env, md, ms.ip).ok || ms.services.NTDS.status !== 'Running') return 1722;
  if (Math.abs((md.clockSkew || 0) - (ms.clockSkew || 0)) > 5) return 1398;
  return 0;
};
const linkKey = (dst, src) => dst + '<' + src;
S.dcLink = (env, dst, src) => env.dc.links[linkKey(dst, src)] || (env.dc.links[linkKey(dst, src)] = { last: '2026-12-05 10:15:0' + (dst.length % 10), attempt: '', fails: 0, err: 0 });
S.dcLinkFail = (env, dst, src, err, since, fails) => Object.assign(S.dcLink(env, dst, src), { err, last: since, attempt: '2026-12-05 10:15:12', fails: fails || 1 });
/* try replication on links. scope: 'intra' (automatic, every action), 'all' (forced), or a filter function */
S.dcSync = function (env, scope) {
  const names = Object.keys(env.dc.dcs); let moved = true, guard = 0; const touched = {};
  while (moved && guard++ < 6) {
    moved = false;
    names.forEach(dst => {
      if (!dcUp(env, dst) && !(env.dc.dcs[dst].rollback)) return;
      S.dcPartners(env, dst).forEach(src => {
        const Dd = env.dc.dcs[dst], Ds = env.dc.dcs[src]; if (!Ds) return;
        const intra = Dd.site === Ds.site;
        const ok = scope === 'all' || (scope === 'intra' && intra) || (typeof scope === 'function' && scope(dst, src));
        if (!ok) return;
        const r = S.dcReplResult(env, dst, src), L = S.dcLink(env, dst, src);
        if (r) { if (!touched[linkKey(dst, src)]) { L.err = r; L.attempt = stamp(env); L.fails = (L.fails || 0) + 1; touched[linkKey(dst, src)] = 1; } return; }
        L.err = 0; L.fails = 0; L.last = L.attempt = stamp(env);
        Object.keys(Ds.seen).forEach(id => { if (!Dd.seen[id]) { Dd.seen[id] = true; moved = true; } });
      });
    });
  }
};

/* DC locator: which DC this machine authenticates against */
S.dcCandidates = function (env, m) {
  return Object.keys(env.dc.dcs).filter(n => {
    const D = env.dc.dcs[n], x = dcM(env, n);
    if (!dcUp(env, n) || D.rollback || !D.reg) return false;
    const nl = x.services.Netlogon; if (!nl || nl.status !== 'Running') return false;
    return S.reach(env, m, x.ip).ok;
  });
};
function dnsOk(env, m) { return (m.dns || []).some(d => { const ip = d === '127.0.0.1' ? m.ip : d; const h = env.hosts[ip]; return h && h.dnsInternal && h.up !== false && h.services && h.services.DNS && h.services.DNS.status === 'Running' && S.reach(env, m, ip).ok; }); }
S.dcDnsOk = dnsOk;
S.dcLocate = function (env, m) {
  if (!m) return { dc: null, why: 'nomachine' };
  if (isDc(env, m) && dcUp(env, m.name) && !env.dc.dcs[m.name].rollback) return { dc: m.name, site: env.dc.dcs[m.name].site, self: true };
  if (!dnsOk(env, m)) return { dc: null, why: 'dns' };
  const site = S.siteOfIp(m.ip), cand = S.dcCandidates(env, m);
  if (!cand.length) return { dc: null, why: 'nodc', site };
  const local = cand.filter(n => env.dc.dcs[n].site === site);
  let pick;
  if (local.length) { let h = 0; for (const ch of m.name) h += ch.charCodeAt(0); pick = m.pinDc && local.includes(m.pinDc) ? m.pinDc : local[h % local.length]; }
  else pick = cand.find(n => n === 'HQ-DC01') || cand.find(n => env.dc.dcs[n].site === 'Lahore-HQ') || cand[0];
  return { dc: pick, site, close: env.dc.dcs[pick].site === site };
};
/* register SRV records (Netlogon start, nltest /dsregdns) */
S.dcRegister = function (env, n) {
  const D = env.dc.dcs[n], m = dcM(env, n); if (!D || !m) return false;
  if (D.rollback) return false;
  const bad = (m.dns || []).filter(d => !(env.hosts[d === '127.0.0.1' ? m.ip : d] || {}).dnsInternal);
  if (!dnsOk(env, m)) {
    S.ev(m, 'System', { time: '05/12/2026 10:3' + (env.tick % 10) + ':11', type: 'Error', source: 'NETLOGON', id: 5774, msg: "The dynamic registration of the DNS record '_ldap._tcp." + D.site + "._sites.dc._msdcs." + DOMAIN + ". 600 IN SRV 0 100 389 " + fq(n) + ".' failed on the following DNS server:\n\nDNS server IP address: " + (bad[0] || m.dns[0]) + "\nReturned Response Code (RCODE): 5\nReturned Status Code: 9017\n\nFor computers and users to locate this domain controller, this record must be registered in DNS.\n\nUSER ACTION\nDetermine what might have caused this failure, resolve the problem, and initiate registration of the DNS records by the domain controller. To initiate registration of the DNS records by this domain controller, run 'nltest.exe /dsregdns' from the command prompt on the domain controller or restart Net Logon service." });
    return false;
  }
  D.reg = true; D.cnameGone = false; act(env, 'dcreg', n); return true;
};

/* ---------- world tick ---------- */
const origTick = S.tickWorld;
S.tickWorld = function (env, scn) {
  if (env.dc && env.dc.active) dcTick(env);
  return origTick(env, scn);
};
function dcTick(env) {
  const dc = env.dc;
  Object.keys(dc.dcs).forEach(n => {
    const D = dc.dcs[n], m = dcM(env, n); if (!m || D.orphan) return;
    const nl = m.services.Netlogon;
    if (nl && nl.status === 'Running' && nl.startedTick && nl.startedTick !== D.nlTick) { D.nlTick = nl.startedTick; if (!D.reg) S.dcRegister(env, n); }
    const df = m.services.DFSR;
    if (df && df.status === 'Running' && df.startedTick && df.startedTick !== D.dfTick) { D.dfTick = df.startedTick; S.dfsrPoll(env, n, true); }
    /* SYSVOL: a healthy member pulls the GPT folders from a healthy partner */
    if (D.sysvol === 'Normal' && df && df.status === 'Running' && Object.keys(D.gptMissing).length) {
      const src = S.dcPartners(env, n).find(p => { const P = dc.dcs[p], pm = dcM(env, p); return dcUp(env, p) && P.sysvol === 'Normal' && pm.services.DFSR && pm.services.DFSR.status === 'Running' && !Object.keys(P.gptMissing).length && S.reach(env, m, pm.ip).ok; });
      if (src) { D.gptMissing = {}; S.ev(m, 'DFS Replication', { time: '05/12/2026 10:3' + (env.tick % 10) + ':20', type: 'Information', source: 'DFSR', id: 4602, msg: 'The DFS Replication service successfully initialized the SYSVOL replicated folder at local path C:\\Windows\\SYSVOL\\domain. This member is now synchronized with partner ' + fq(src) + '.' }); }
    }
  });
  /* time: DCs on the domain hierarchy follow the PDC emulator */
  const pdc = dcM(env, pdcName(env));
  Object.keys(dc.dcs).forEach(n => { const D = dc.dcs[n], m = dcM(env, n); if (!m || n === pdcName(env) || D.time.type !== 'NT5DS' || !pdc || pdc.up === false) return; if (m.services.W32Time && m.services.W32Time.status === 'Running') m.clockSkew = pdc.clockSkew || 0; });
  Object.values(env.machines).forEach(m => { if (m.followDc && m.services.W32Time && m.services.W32Time.status === 'Running') { const l = S.dcLocate(env, m); if (l.dc) m.clockSkew = dcM(env, l.dc).clockSkew || 0; } });
  /* scheduled tasks that run with a stale password lock the account */
  Object.values(env.machines).forEach(m => (m.schedTasks || []).forEach(t => {
    if (t.state === 'Disabled' || t.deleted) return; const u = S.getU(env, t.user); if (!u || !t.lockout) return;
    if (t.pwd === u.pwd) { t.result = '0x0'; return; }
    t.result = '0x8007052E';
    if (!u.locked) { t.runs = (t.runs || 0) + 1; if (t.runs >= 3) { t.runs = 0; u.locked = true; u.bad = 5; env.flags.relocked = (env.flags.relocked || 0) + 1; S.dcLockEvent(env, u.sam, m.name, '05/12/2026 10:4' + (env.tick % 10)); } }
  }));
  S.dcSync(env, 'intra');
}
S.dcLockEvent = function (env, sam, caller, when) {
  const pdc = dcM(env, pdcName(env)); if (!pdc) return;
  S.ev(pdc, 'Security', { time: when + ':' + String((env.tick * 13) % 60).padStart(2, '0'), type: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4740, msg: 'A user account was locked out.\n  Subject:\n    Account Name: ' + pdcName(env) + '$\n  Account That Was Locked Out:\n    Security ID: ' + NB + '\\' + sam + '\n    Account Name: ' + sam + '\n  Additional Information:\n    Caller Computer Name: ' + caller });
};

/* ---------- SYSVOL / DFSR ---------- */
S.dfsrPoll = function (env, n, quiet) {
  const D = env.dc.dcs[n], m = dcM(env, n); if (!D) return 'not a DC';
  const sub = S.dcView(env, n, 'dfsrsub', n); const enabled = sub ? sub.val : true;
  const t = '05/12/2026 10:3' + (env.tick % 10);
  if (!enabled && D.sysvol !== 'Disabled') { D.sysvol = 'Disabled'; D.shared = false; S.ev(m, 'DFS Replication', { time: t + ':02', type: 'Warning', source: 'DFSR', id: 4114, msg: 'The replicated folder at local path C:\\Windows\\SYSVOL\\domain has been disabled. The replicated folder will not participate in replication until it is enabled. All data in the replicated folder will be treated as pre-existing data when this replicated folder is enabled.' }); act(env, 'dfsrdisabled', n); return 'disabled'; }
  if (enabled && D.sysvol === 'Disabled') {
    S.ev(m, 'DFS Replication', { time: t + ':05', type: 'Warning', source: 'DFSR', id: 4614, msg: 'The DFS Replication service initialized SYSVOL at local path C:\\Windows\\SYSVOL\\domain and is waiting to perform initial replication. The replicated folder will remain in the initial synchronization state until it has replicated with its partner.' });
    const src = S.dcPartners(env, n).find(p => dcUp(env, p) && env.dc.dcs[p].sysvol === 'Normal' && !Object.keys(env.dc.dcs[p].gptMissing).length);
    if (!src) { D.sysvol = 'Initial'; return 'waiting'; }
    D.sysvol = 'Normal'; D.shared = true; D.gptMissing = {}; D.nonAuth = true;
    S.ev(m, 'DFS Replication', { time: t + ':40', type: 'Information', source: 'DFSR', id: 4604, msg: 'The DFS Replication service successfully initialized the SYSVOL replicated folder at local path C:\\Windows\\SYSVOL\\domain. This member is now a member of the replication group and is replicating normally. Initialized from partner ' + fq(src) + '. The SYSVOL share is shared.' });
    act(env, 'dfsrnonauth', n); return 'synced';
  }
  return quiet ? '' : 'nochange';
};

/* ---------- small helpers ---------- */
function target(c, def) {
  const s = (/\/s(?:erver)?:(\S+)/i.exec(c.raw) || [])[1] || c.a.named.server || c.a.named.computername || def;
  return s ? String(s).replace(/^\\\\/, '').replace(/\..*$/, '').toUpperCase() : null;
}
function homeDc(c) { if (isDc(c.env, c.m) && dcUp(c.env, c.m.name)) return c.m.name; const l = S.dcLocate(c.env, c.m); return l.dc; }
function dcName(env, s) { if (!s) return null; const k = Object.keys(env.dc.dcs).find(n => lc(n) === lc(String(s).replace(/^\\\\/, '').replace(/\..*$/, ''))); return k || null; }
function reachDc(c, n) { const m = dcM(c.env, n); return !!(m && m.up !== false && S.reach(c.env, c.m, m.ip).ok); }
const ldapErr = n => 'Error: ' + n + ' could not be contacted. (LDAP error 0x51 Server Down / Win32 error 1722: The RPC server is unavailable.)';
const roleOf = (env, n) => ROLES.filter(r => env.dc.fsmo[r[0]] === n).map(r => r[2]);
const dsaOpts = D => [D.gc ? 'IS_GC' : '', D.inDis || D.rollback ? 'DISABLE_INBOUND_REPL' : '', D.outDis || D.rollback ? 'DISABLE_OUTBOUND_REPL' : ''].filter(Boolean).join(' ') || '(none)';

/* ---------- repadmin ---------- */
function showrepl(env, n) {
  const D = env.dc.dcs[n];
  let o = '\nRepadmin: running command /showrepl against full DC ' + fq(n) + '\n' + D.site + '\\' + n + '\nDSA Options: ' + dsaOpts(D) + '\nSite Options: (none)\nDSA object GUID: ' + D.oguid + '\nDSA invocationID: ' + D.inv + '\n\n==== INBOUND NEIGHBORS ======================================\n';
  const parts = S.dcPartners(env, n);
  NC.forEach(nc => {
    o += '\n' + nc;
    parts.forEach(p => {
      const P = env.dc.dcs[p], L = S.dcLink(env, n, p);
      o += '\n    ' + P.site + '\\' + p + ' via RPC\n        DSA object GUID: ' + P.oguid;
      if (L.err) o += '\n        Last attempt @ ' + (L.attempt || '2026-12-05 10:15:12') + ' failed, result ' + L.err + ' (' + ERR[L.err][0] + '):\n            ' + ERR[L.err][1] + '\n        ' + L.fails + ' consecutive failure(s).\n        Last success @ ' + L.last + '.';
      else o += '\n        Last attempt @ ' + L.last + ' was successful.';
    });
    o += '\n';
  });
  if (!parts.length) o += '\n(no inbound neighbors)\n';
  return o;
}
function replsummary(env) {
  const names = Object.keys(env.dc.dcs);
  const rowsSrc = [], rowsDst = [], errs = [];
  const delta = L => L.err ? (L.fails > 20 ? '03d.02h:11m:10s' : L.fails > 3 ? '05h:15m:40s' : '02h:28m:12s') : (L.last < '2026-12-05 10:00' ? '02h:28m:12s' : '   :15m:05s');
  names.forEach(n => {
    const outL = names.filter(d => S.dcPartners(env, d).includes(n)).map(d => S.dcLink(env, d, n));
    const inL = S.dcPartners(env, n).map(p => S.dcLink(env, n, p));
    const f = l => l.filter(x => x.err).length;
    if (outL.length) rowsSrc.push([n, outL.some(x => x.err) ? delta(outL.find(x => x.err)) : delta(outL[0]), f(outL) + ' /  ' + outL.length * 5, Math.round(f(outL) / outL.length * 100) + '', outL.filter(x => x.err).map(x => x.err)[0] || '']);
    if (inL.length) rowsDst.push([n, inL.some(x => x.err) ? delta(inL.find(x => x.err)) : delta(inL[0]), f(inL) + ' /  ' + inL.length * 5, Math.round(f(inL) / inL.length * 100) + '', inL.filter(x => x.err).map(x => x.err)[0] || '']);
    S.dcPartners(env, n).forEach(p => { const L = S.dcLink(env, n, p); if (L.err) errs.push('     ' + L.fails + ' - ' + p + ' -> ' + n + '  ' + L.err + ' (' + ERR[L.err][0] + '): ' + ERR[L.err][1]); });
  });
  const fmt = r => '  ' + r[0].padEnd(14) + r[1].padStart(18) + r[2].padStart(12) + r[3].padStart(6) + (r[4] ? '  (' + r[4] + ') ' + ERR[r[4]][1] : '');
  return '\nReplication Summary Start Time: 2026-12-05 10:31:02\n\nBeginning data collection for replication summary, this may take awhile:\n  ' + '.'.repeat(names.length * 4) +
    '\n\nSource DSA          largest delta    fails/total %%   error\n' + rowsSrc.map(fmt).join('\n') +
    '\n\nDestination DSA     largest delta    fails/total %%   error\n' + rowsDst.map(fmt).join('\n') + (errs.length ? '\n\nExperienced the following operational errors trying to retrieve replication information:\n' + errs.join('\n') : '') + '\n';
}
reg('repadmin repadmin.exe', c => {
  const env = c.env, t = c.t.slice(1), sub = lc(t[0] || '');
  const arg1 = t[1] && !/^\//.test(t[1]) ? t[1] : null;
  if (!sub || sub === '/?' || sub === '/help') return 'Usage: repadmin /replsummary | /showrepl [DC|*] | /syncall [DC] [/A] [/d] [/e] [/P] | /replicate <dest DC> <source DC> <naming context> | /options <DC> [+|-]DISABLE_INBOUND_REPL | DISABLE_OUTBOUND_REPL | IS_GC | /kcc [DC] | /queue [DC] | /viewlist *';
  if (sub === '/replsummary' || sub === '/replsum') { act(env, 'replsummary', ''); return replsummary(env); }
  if (sub === '/viewlist') return Object.keys(env.dc.dcs).map(n => '  DSA ' + env.dc.dcs[n].site + ' ' + n).join('\n');
  if (sub === '/showrepl' || sub === '/showreps') {
    const which = arg1 === '*' ? Object.keys(env.dc.dcs) : [arg1 ? dcName(env, arg1) : homeDc(c)];
    if (!which[0]) return E('repadmin running command /showrepl against full DC localhost\nLDAP error 81 (Server Down) Win32 Err 58.\nUse repadmin /showrepl <DC name>.');
    const out = [];
    which.forEach(n => { if (!reachDc(c, n) || !dcUp(env, n)) { out.push('\nRepadmin: running command /showrepl against full DC ' + fq(n) + '\n' + ldapErr(n)); return; } act(env, 'showrepl', n); out.push(showrepl(env, n)); });
    return out.join('\n');
  }
  if (sub === '/options') {
    const n = dcName(env, arg1) || homeDc(c); const D = env.dc.dcs[n]; if (!D) return E('Usage: repadmin /options <DC> [+|-]DISABLE_INBOUND_REPL');
    if (!reachDc(c, n)) return E(ldapErr(n));
    const before = dsaOpts(D); const ch = t.slice(arg1 ? 2 : 1).filter(x => /^[+-]/.test(x));
    if (!ch.length) { act(env, 'dsaoptions', n); return '\nCurrent DSA Options: ' + before; }
    if (D.rollback && ch.some(x => /^-DISABLE_(IN|OUT)BOUND/i.test(x))) { act(env, 'rollbackunquarantine', n); }
    ch.forEach(x => { const on = x[0] === '+', f = lc(x.slice(1)); if (f === 'disable_inbound_repl') { D.inDis = on; if (!on) D.rollback = false; } else if (f === 'disable_outbound_repl') { D.outDis = on; if (!on) D.rollback = false; } else if (f === 'is_gc') D.gc = on; });
    act(env, 'dsaoptset', n, { opts: dsaOpts(D) });
    return '\nCurrent DSA Options: ' + before + '\nNew DSA Options: ' + dsaOpts(D);
  }
  if (sub === '/syncall') {
    const n = dcName(env, arg1) || homeDc(c); if (!n) return E('SyncAll exited with fatal Win32 error: 8440 (0x20f8): The naming context specified for this replication operation is invalid.');
    if (!reachDc(c, n) || !dcUp(env, n)) return E('CALLBACK MESSAGE: Error contacting server ' + fq(n) + ' (network error): 1722 (0x6ba):\n    The RPC server is unavailable.\nSyncAll exited with fatal Win32 error: 1722');
    const flags = t.filter(x => /^\//.test(x)).join('').toLowerCase(); const push = /p/.test(flags.replace('/syncall', '')), ent = /e/.test(flags.replace('/syncall', ''));
    const D = env.dc.dcs[n];
    const okLink = (dst, src) => (push ? src === n : dst === n) && (ent || env.dc.dcs[dst].site === env.dc.dcs[src].site);
    const peers = push ? Object.keys(env.dc.dcs).filter(d => d !== n && S.dcPartners(env, d).includes(n) && (ent || env.dc.dcs[d].site === D.site)) : S.dcPartners(env, n).filter(s => ent || env.dc.dcs[s].site === D.site);
    S.dcSync(env, okLink); act(env, 'syncall', n, { push, ent });
    let o = 'Syncing all NC\'s held on ' + n + '.';
    NC.slice(0, /a/.test(flags.replace('/syncall', '')) ? 5 : 1).forEach(nc => {
      o += '\nSyncing partition: ' + nc;
      peers.forEach(p => { const dst = push ? p : n, src = push ? n : p; const r = S.dcReplResult(env, dst, src);
        o += r ? '\nCALLBACK MESSAGE: Error contacting server ' + fq(src) + ' (network error): ' + r + ' (' + ERR[r][0] + '):\n    ' + ERR[r][1] : '\nCALLBACK MESSAGE: The following replication completed successfully:\n    From: ' + fq(src) + '\n    To  : ' + fq(dst); });
    });
    const bad = peers.some(p => S.dcReplResult(env, push ? p : n, push ? n : p));
    return o + (bad ? '\nSyncAll reported the following errors (see above).' : '\nCALLBACK MESSAGE: SyncAll Finished.\nSyncAll terminated with no errors.') + (!ent && Object.keys(env.dc.dcs).some(d => env.dc.dcs[d].site !== D.site) ? '\n(Only partners in site ' + D.site + ' were synced. Add /e to include other sites.)' : '');
  }
  if (sub === '/replicate') {
    const dst = dcName(env, t[1]), src = dcName(env, t[2]); if (!dst || !src) return E('Usage: repadmin /replicate <destination DC> <source DC> DC=karakhouse,DC=local');
    if (!reachDc(c, dst)) return E(ldapErr(dst));
    S.dcSync(env, (d, s) => d === dst && s === src); const r = S.dcReplResult(env, dst, src); act(env, 'replicate', dst, { src, ok: !r });
    return r ? E('DsReplicaSync() failed with status ' + r + ' (' + ERR[r][0] + '):\n    ' + ERR[r][1]) : 'Sync from ' + src + ' to ' + dst + ' completed successfully.';
  }
  if (sub === '/kcc') { const n = dcName(env, arg1) || homeDc(c); return 'Repadmin: running command /kcc against full DC ' + fq(n) + '\nConsistency Checker for ' + n + ' is starting...\nConsistency Checker for ' + n + ' completed successfully.'; }
  if (sub === '/queue') { const n = dcName(env, arg1) || homeDc(c); return 'Repadmin: running command /queue against full DC ' + fq(n) + '\nQueue contains 0 items.'; }
  if (sub === '/showbackup') return Object.keys(env.dc.dcs).map(n => n + '\n  DC=karakhouse,DC=local   dSASignature  Last backup 2026-12-04 23:30:11').join('\n');
  return E('repadmin: unknown option ' + t[0] + '. Try repadmin /?');
});

/* ---------- dcdiag ---------- */
function dcTests(env, n, only) {
  const D = env.dc.dcs[n], m = dcM(env, n), out = [];
  const T = (name, ok, msg) => { if (only && lc(only) !== lc(name)) return; out.push({ name, ok, msg }); };
  const up = m && m.up !== false;
  if (!up) { T('Connectivity', false, '         The host ' + guid('dsa:' + n) + '._msdcs.' + DOMAIN + ' could not be resolved to an IP address. Check the DNS server, DHCP, server name, etc.\n         Got error while checking LDAP and RPC connectivity. Please check your firewall settings.'); return out; }
  const sv = m.services;
  T('Connectivity', true);
  const adv = D.reg && !D.rollback && sv.Netlogon && sv.Netlogon.status === 'Running';
  T('Advertising', adv, adv ? '' : '         Warning: DsGetDcName returned information for \\\\' + fq((S.dcCandidates(env, m).find(x => x !== n)) || 'HQ-DC01') + ', when we were trying to reach ' + n + '.\n         SERVER IS NOT RESPONDING or IS NOT CONSIDERED SUITABLE.');
  const dfsrEv = (m.events['DFS Replication'] || []).filter(e => /Warning|Error/.test(e.type));
  T('DFSREvent', !dfsrEv.length, dfsrEv.length ? '         There are warning or error events within the last 24 hours after the SYSVOL has been shared. Failing SYSVOL replication problems may cause Group Policy problems.\n         A warning event occurred.  EventID: 0x' + (dfsrEv[0].id).toString(16).toUpperCase().padStart(8, '8') + '\n            Time Generated: ' + dfsrEv[0].time + '\n            Event String: ' + dfsrEv[0].msg.split('\n')[0] : '');
  T('SysVolCheck', D.shared && D.sysvol !== 'Disabled' && D.sysvol !== 'Initial', '         The SYSVOL share is not ready on ' + n + '. Netlogon is not sharing SYSVOL (SysvolReady = 0).');
  T('KccEvent', true);
  const rh = ROLES.filter(r => !dcUp(env, env.dc.fsmo[r[0]]) || env.dc.dcs[env.dc.fsmo[r[0]]].orphan);
  T('KnowsOfRoleHolders', !rh.length, rh.map(r => '         Warning: ' + env.dc.fsmo[r[0]] + ' is the ' + r[1].replace('PDC', 'PDC Owner').replace('RID pool manager', 'Rid Owner') + ', but is not responding to DS RPC Bind.\n         [' + env.dc.fsmo[r[0]] + '] LDAP bind failed with error 1722,\n         The RPC server is unavailable.').join('\n'));
  T('MachineAccount', true);
  const shares = D.shared && sv.Netlogon && sv.Netlogon.status === 'Running';
  T('NetLogons', shares, shares ? '' : '         Unable to connect to the NETLOGON share! (\\\\' + n + '\\netlogon)\n         [' + n + '] An net use or LsaPolicy operation failed with error 67,\n         The network name cannot be found.');
  T('ObjectsReplicated', true);
  const fails = S.dcPartners(env, n).map(p => [p, S.dcLink(env, n, p)]).filter(x => x[1].err);
  T('Replications', !fails.length, fails.map(([p, L]) => '         [Replications Check,' + n + '] A recent replication attempt failed:\n            From ' + p + ' to ' + n + '\n            Naming Context: DC=karakhouse,DC=local\n            The replication generated an error (' + L.err + '):\n            ' + ERR[L.err][1] + '\n            The failure occurred at ' + L.attempt + '.\n            The last success occurred at ' + L.last + '.\n            ' + L.fails + ' failures have occurred since the last success.').join('\n') + (D.inDis || D.rollback ? '\n         ' + n + ':  Current time is 2026-12-05 10:31:02.\n            The replication of inbound changes is DISABLED (DSA option DISABLE_INBOUND_REPL).' : ''));
  const ridOk = dcUp(env, env.dc.fsmo.rid) && !D.ridLow;
  T('RidManager', ridOk, ridOk ? '' : '         Warning: rid set reference is at 100% of the current pool and the RID master ' + env.dc.fsmo.rid + ' could not be contacted.');
  const need = ['DFSR', 'IsmServ', 'Kdc', 'Netlogon', 'NTDS', 'W32Time', 'ADWS'].concat(sv.DNS ? ['DNS'] : []);
  const badS = need.filter(s => !sv[s] || sv[s].status !== 'Running' || sv[s].start !== 'Automatic');
  T('Services', !badS.length, badS.map(s => !sv[s] ? '            ' + s + ' Service is not installed on [' + n + ']' : sv[s].status !== 'Running' ? '            ' + s + ' Service is ' + sv[s].status.toLowerCase() + ' on [' + n + ']' : '            Invalid service startup type: ' + s + ' on ' + n + ', current value ' + sv[s].start.toUpperCase() + ', expected value AUTO_START').join('\n'));
  const err = m.events.System.find(e => e.type === 'Error');
  T('SystemLog', !err, err ? '         An error event occurred.  EventID: 0x' + (0xC0000000 + (err.id || 0)).toString(16).toUpperCase() + '\n            Time Generated: ' + err.time + '\n            Event String:\n            ' + err.msg.split('\n').slice(0, 3).join(' ') : '');
  T('VerifyReferences', !D.orphan);
  return out;
}
function dnsTest(env, n) {
  const D = env.dc.dcs[n], m = dcM(env, n);
  const auth = m.services.DNS && m.services.DNS.status === 'Running', basc = dnsOk(env, m) && !(m.dns || []).some(d => (env.hosts[d] || {}).dnsPublic), rreg = D.reg && !D.rollback;
  const P = x => x ? 'PASS' : 'FAIL';
  let o = '\n   Testing server: ' + D.site + '\\' + n + '\n      Starting test: DNS\n         DNS Tests are running and not hung. Please wait a few minutes...';
  if (!basc) o += '\n         TEST: Basic (Basc)\n            Warning: adapter [Ethernet] has invalid DNS server: ' + (m.dns || []).filter(d => !(env.hosts[d] || {}).dnsInternal).join(', ') + ' (not a DNS server for ' + DOMAIN + ')\n            Error: Missing A record at DNS server ' + m.dns[0] + ' : ' + fq(n);
  if (!rreg) o += '\n         TEST: Records registration (RReg)\n            Network Adapter [Ethernet]:\n               Error:\n               Missing SRV record at DNS server ' + (basc ? m.ip : m.dns[0]) + ':\n               _ldap._tcp.' + D.site + '._sites.dc._msdcs.' + DOMAIN + '\n               Error:\n               Missing SRV record at DNS server ' + (basc ? m.ip : m.dns[0]) + ':\n               _kerberos._tcp.dc._msdcs.' + DOMAIN + '\n               Error:\n               Missing CNAME record at DNS server ' + (basc ? m.ip : m.dns[0]) + ':\n               ' + D.oguid + '._msdcs.' + DOMAIN + '\n            Error: Record registrations cannot be found for all the network adapters';
  o += '\n         ......................... ' + n + ' ' + (auth && basc && rreg ? 'passed' : 'failed') + ' test DNS\n\n   Summary of DNS test results:\n\n                                            Auth Basc Forw Del  Dyn  RReg Ext\n      _________________________________________________________________\n      Domain: ' + DOMAIN + '\n         ' + n.padEnd(30) + P(auth) + ' ' + P(basc) + ' PASS PASS PASS ' + P(rreg) + ' n/a';
  return o;
}
reg('dcdiag dcdiag.exe', c => {
  const env = c.env, raw = c.raw;
  const test = (/\/test:(\w+)/i.exec(raw) || [])[1], quiet = /\/q\b/i.test(raw), all = /\/e\b/i.test(raw);
  const s = target(c); const home = s ? dcName(env, s) : homeDc(c);
  if (s && !home) return E('Directory Server Diagnosis\n\nPerforming initial setup:\n   ' + s + ' is not a domain controller in ' + DOMAIN + '. (Use /s:<DC name>.)');
  if (!home) return E('Directory Server Diagnosis\n\nPerforming initial setup:\n   Trying to find home server...\n   * Could not locate a domain controller. Ldap search capability attribute search failed on server , return value = 81');
  if (!reachDc(c, home)) return E('Directory Server Diagnosis\n\nPerforming initial setup:\n   [' + home + '] LDAP bind failed with error 1722,\n   The RPC server is unavailable.');
  act(env, 'dcdiag', all ? '*' : home, { test: test || '' });
  const list = all ? Object.keys(env.dc.dcs) : [home];
  let o = 'Directory Server Diagnosis\n\nPerforming initial setup:\n   Home Server = ' + home + '\n   * Identified AD Forest.\n   Done gathering initial info.\n';
  if (test && lc(test) === 'dns') { list.forEach(n => { o += dnsTest(env, n); }); return o; }
  list.forEach(n => {
    const res = dcTests(env, n, test);
    o += '\n   Testing server: ' + env.dc.dcs[n].site + '\\' + n;
    res.forEach(r => { if (quiet && r.ok) return; o += (quiet ? '' : '\n      Starting test: ' + r.name) + (r.ok ? '' : '\n' + r.msg) + '\n         ......................... ' + n + ' ' + (r.ok ? 'passed' : 'failed') + ' test ' + r.name; });
  });
  if (!test) {
    const fsmoOk = ROLES.every(r => dcUp(env, env.dc.fsmo[r[0]]));
    o += '\n\n   Running enterprise tests on : ' + DOMAIN + (quiet && fsmoOk ? '' : '\n      Starting test: LocatorCheck' + (fsmoOk ? '' : '\n         Warning: DcGetDcName(PDC_REQUIRED) call failed, error 1908\n         A Primary Domain Controller could not be located.\n         The server holding the PDC role is down.') + '\n         ......................... ' + DOMAIN + ' ' + (fsmoOk ? 'passed' : 'failed') + ' test LocatorCheck\n      Starting test: FsmoCheck\n         ......................... ' + DOMAIN + ' ' + (fsmoOk ? 'passed' : 'failed') + ' test FsmoCheck\n      Starting test: Intersite\n         ......................... ' + DOMAIN + ' passed test Intersite');
  }
  return o;
});

/* ---------- netdom ---------- */
reg('netdom netdom.exe', c => {
  const env = c.env, t = c.t.slice(1).map(lc);
  if (t[0] === 'query' && t[1] === 'fsmo') { act(env, 'fsmo', ''); return ROLES.map(r => r[1].padEnd(28) + fq(env.dc.fsmo[r[0]])).join('\n') + '\nThe command completed successfully.'; }
  if (t[0] === 'query' && (t[1] === 'dc' || t[1] === 'pdc')) { act(env, 'dclist', ''); if (t[1] === 'pdc') return 'Primary domain controller for the domain:\n\n' + pdcName(env) + '\nThe command completed successfully.'; return 'List of domain controllers with accounts in the domain:\n\n' + Object.keys(env.dc.dcs).join('\n') + '\nThe command completed successfully.'; }
  if (t[0] === 'resetpwd') {
    const srv = target(c); if (!srv || !dcName(env, srv)) return E('The syntax of this command is:\nNETDOM RESETPWD /Server:<domain controller> /UserD:<user> /PasswordD:*');
    if (isDc(env, c.m)) return E('NETDOM RESETPWD is run on the member computer whose secure channel is broken, not on a DC.');
    if (!reachDc(c, dcName(env, srv))) return E('The RPC server is unavailable.');
    return fixTrust(c, 'netdom') || 'The machine account password for the local machine has been successfully reset.\n\nThe command completed successfully.';
  }
  if (t[0] === 'verify') { const pc = c.t[2] || c.m.name; const m = c.env.machines[pc.toUpperCase()] || c.m; return m.trustBroken ? E('The secure channel from ' + m.name + ' to the domain ' + NB + ' is not working.\n(Status = 5 ERROR_ACCESS_DENIED)') : 'The secure channel from ' + m.name + ' to the domain ' + NB + ' has been verified.  The connection is with the machine \\\\' + fq(S.dcLocate(env, m).dc || 'HQ-DC01') + '.\n\nThe command completed successfully.'; }
  return E('Supported here: netdom query fsmo | netdom query dc | netdom query pdc | netdom resetpwd /server:<DC> /userd:KARAKHOUSE\\it.tech /passwordd:* | netdom verify <computer>');
});

/* ---------- nltest ---------- */
function flagsFor(env, n) { const D = env.dc.dcs[n]; return [n === pdcName(env) ? 'PDC' : '', D.gc ? 'GC' : '', 'DS LDAP KDC', D.time.reliable ? 'TIMESERV GTIMESERV' : 'TIMESERV', 'WRITABLE DNS_DC DNS_DOMAIN DNS_FOREST', 'FULL_SECRET WS DS_8 DS_9 DS_10'].filter(Boolean).join(' '); }
reg('nltest nltest.exe', c => {
  const env = c.env, raw = c.raw; const srvArg = (/\/server:(\S+)/i.exec(raw) || [])[1];
  let m = c.m; if (srvArg) { const r = S.resolve(env, c.m, srvArg); const h = r.ok && env.hosts[r.ip]; if (!h || !S.reach(env, c.m, r.ip).ok) return E('I_NetLogonControl failed: Status = 1722 0x6ba RPC_S_SERVER_UNAVAILABLE'); m = h; }
  if (/\/dsgetdc:/i.test(raw)) {
    act(env, 'dsgetdc', m.name);
    if (m.trustBroken) { /* the locator itself still works */ }
    const l = S.dcLocate(env, m);
    if (!l.dc) return E('Getting DC name failed: Status = 1355 0x54b ERROR_NO_SUCH_DOMAIN');
    const D = env.dc.dcs[l.dc];
    return '           DC: \\\\' + fq(l.dc) + '\n      Address: \\\\' + dcM(env, l.dc).ip + '\n     Dom Guid: ' + guid('domain') + '\n     Dom Name: ' + DOMAIN + '\n  Forest Name: ' + DOMAIN + '\n Dc Site Name: ' + D.site + '\nOur Site Name: ' + S.siteOfIp(m.ip) + '\n        Flags: ' + flagsFor(env, l.dc) + (l.close !== false ? ' CLOSE_SITE' : '') + '\nThe command completed successfully';
  }
  if (/\/dclist:/i.test(raw)) { act(env, 'dclist', ''); return 'Get list of DCs in domain \'' + DOMAIN + '\' from \'\\\\' + fq(homeDc(c) || 'HQ-DC01') + '\'.\n' + Object.keys(env.dc.dcs).map(n => '    ' + fq(n) + (n === pdcName(env) ? ' [PDC] ' : '       ') + ' [DS] Site: ' + env.dc.dcs[n].site).join('\n') + '\nThe command completed successfully'; }
  if (/\/sc_(query|verify|reset):/i.test(raw)) {
    act(env, 'scquery', m.name);
    if (isDc(env, m)) return 'Flags: 30 HAS_IP HAS_TIMESERV\nTrusted DC Name \\\\' + fq(m.name) + '\nTrusted DC Connection Status Status = 0 0x0 NERR_Success\nThe command completed successfully';
    const l = S.dcLocate(env, m);
    if (!l.dc) return E('Flags: 0\nTrusted DC Name\nTrusted DC Connection Status Status = 1311 0x51f ERROR_NO_LOGON_SERVERS\nThe command completed successfully');
    if (m.trustBroken) return E((/reset/i.test(raw) ? 'Flags: 0\nTrusted DC Name\nTrusted DC Connection Status Status = 5 0x5 ERROR_ACCESS_DENIED\n' : 'Flags: 0\nTrusted DC Name \\\\' + fq(l.dc) + '\nTrusted DC Connection Status Status = 5 0x5 ERROR_ACCESS_DENIED\n') + (/verify/i.test(raw) ? 'Trust Verification Status = 5 0x5 ERROR_ACCESS_DENIED\n' : '') + 'The command completed successfully');
    return 'Flags: 30 HAS_IP HAS_TIMESERV\nTrusted DC Name \\\\' + fq(l.dc) + '\nTrusted DC Connection Status Status = 0 0x0 NERR_Success' + (/verify/i.test(raw) ? '\nTrust Verification Status = 0 0x0 NERR_Success' : '') + '\nThe command completed successfully';
  }
  if (/\/dsregdns/i.test(raw)) {
    if (!isDc(env, m)) return E('I_NetLogonControl failed: Status = 50 0x32 ERROR_NOT_SUPPORTED (run it on a domain controller, or use /server:<DC>)');
    act(env, 'dsregdns', m.name);
    if (env.dc.dcs[m.name].rollback) return E('Flags: 0\nConnection Status = 1717 0x6b5 RPC_S_UNKNOWN_IF (Net Logon is paused on this DC)');
    return S.dcRegister(env, m.name) ? 'The command completed successfully' : E('The command completed successfully\n(Registration failed: see event 5774 from NETLOGON in the System log of ' + m.name + '.)');
  }
  return E('Supported here: nltest /dsgetdc:karakhouse.local | /dclist:karakhouse.local | /sc_query:karakhouse.local | /sc_verify:karakhouse.local | /sc_reset:karakhouse.local | /dsregdns  (add /server:<computer> to run against another machine)');
});

/* ---------- secure channel ---------- */
function fixTrust(c, how) {
  const m = c.m;
  if (!m.trustBroken) { act(c.env, 'trustok', m.name); return ''; }
  const l = S.dcLocate(c.env, m); if (!l.dc) return E('The specified domain either does not exist or could not be contacted.');
  m.trustBroken = false; const k = c.env.ad.computers[lc(m.name)]; if (k) k.pwdLastSet = '05/12/2026 10:3' + (c.env.tick % 10);
  act(c.env, 'trustfix', m.name, { how });
  S.ev(m, 'System', { time: '05/12/2026 10:3' + (c.env.tick % 10) + ':00', type: 'Information', source: 'NETLOGON', id: 5719, msg: 'The secure channel to domain ' + NB + ' was reset. Connected to \\\\' + fq(l.dc) + '.' });
  return '';
}
reg('Test-ComputerSecureChannel', c => {
  const m = c.m; if (isDc(c.env, m)) return 'True';
  act(c.env, 'sctest', m.name);
  if (c.a.named.repair) { const r = fixTrust(c, 'tcsc'); if (r) return r; return 'True'; }
  if (m.trustBroken) return 'False';
  return S.dcLocate(c.env, m).dc ? 'True' : E('Test-ComputerSecureChannel : Cannot verify the secure channel for the local computer. Operation failed with the following exception: The specified domain either does not exist or could not be contacted.');
});
reg('Reset-ComputerMachinePassword', c => { if (isDc(c.env, c.m)) return ''; const r = fixTrust(c, 'rcmp'); return r || ''; });
reg('Remove-Computer', c => { const m = c.m; if (isDc(c.env, m)) return E('Remove-Computer : This computer is a domain controller. Demote it first.'); m.workgroup = true; m.needReboot = true; act(c.env, 'unjoin', m.name); return 'WARNING: The changes will take effect after you restart the computer ' + m.name + '.'; });
reg('Add-Computer', c => {
  const m = c.m; const d = c.a.named.domainname || c.a.pos[0];
  if (!d || !/karakhouse/i.test(d)) return E('Usage: Add-Computer -DomainName karakhouse.local -Credential KARAKHOUSE\\it.tech [-Restart]');
  if (!m.workgroup && !m.trustBroken) return E('Add-Computer : Cannot add computer \'' + m.name + '\' to domain \'' + d + '\' because it is already in that domain.');
  if (!m.workgroup && m.trustBroken) return E('Add-Computer : Cannot add computer \'' + m.name + '\' to domain \'' + d + '\' because it is already in that domain. (Remove it from the domain first, or repair the secure channel.)');
  m.workgroup = false; m.trustBroken = false; m.needReboot = true; act(c.env, 'rejoin', m.name);
  if (c.a.named.restart) { S.reboot(c.env, m); return 'Joined ' + d + '. Restarting ' + m.name + '...'; }
  return 'WARNING: The changes will take effect after you restart the computer ' + m.name + '.';
});
const origReboot = S.reboot;
S.reboot = function (env, m, by) {
  const keep = m && m.gpoApplied ? m.gpoApplied.slice() : null;
  const r = origReboot(env, m, by);
  if (m) { m.needReboot = false; if (env.dc && env.dc.active && keep && env.ad.computers[lc(m.name)] && !isDc(env, m)) { const g = gpCheck(env, m); if (g.err) m.gpoApplied = keep; } }
  return r;
};

/* ---------- Group Policy against the real DC (only for DC tickets) ---------- */
function gpCheck(env, m) {
  if (m.trustBroken) return { err: 'Updating policy...\n\nComputer policy could not be updated successfully. The following errors were encountered:\n\nThe processing of Group Policy failed. Windows could not authenticate to the Active Directory service on a domain controller. (LDAP Bind function call failed). Look in the details tab for error code and description.' };
  const l = S.dcLocate(env, m);
  if (!l.dc) return { err: 'Updating policy...\n\nComputer policy could not be updated successfully. The following errors were encountered:\n\nThe processing of Group Policy failed because of lack of network connectivity to a domain controller. This may be a transient condition.' };
  const D = env.dc.dcs[l.dc]; const k = env.ad.computers[lc(m.name)];
  const gpos = S.gposFor(env, k ? k.ou : BASEDN); const miss = gpos.filter(g => D.gptMissing[g]);
  if (miss.length || !D.shared) {
    const g = miss[0] || gpos[0];
    S.ev(m, 'System', { time: '05/12/2026 10:3' + (env.tick % 10) + ':30', type: 'Error', source: 'Microsoft-Windows-GroupPolicy', id: 1058, msg: 'The processing of Group Policy failed. Windows attempted to read the file \\\\' + DOMAIN + '\\SysVol\\' + DOMAIN + '\\Policies\\' + S.gpoGuid(g) + '\\gpt.ini from a domain controller and was not successful. Group Policy settings may not be applied until this event is resolved.\nDomain controller: ' + fq(l.dc) });
    S.ev(m, 'System', { time: '05/12/2026 10:3' + (env.tick % 10) + ':30', type: 'Error', source: 'Microsoft-Windows-GroupPolicy', id: 1030, msg: 'The processing of Group Policy failed. Windows attempted to retrieve new Group Policy settings for this user or computer. Look in the details tab for error code and description. (Domain controller: ' + fq(l.dc) + ')' });
    return { err: 'Updating policy...\n\nComputer policy could not be updated successfully. The following errors were encountered:\n\nThe processing of Group Policy failed. Windows attempted to read the file \\\\' + DOMAIN + '\\SysVol\\' + DOMAIN + '\\Policies\\' + S.gpoGuid(g) + '\\gpt.ini from a domain controller and was not successful. Group Policy settings may not be applied until this event is resolved. This issue may be transient and could be caused by one or more of the following:\na) Name Resolution/Network Connectivity to the current domain controller.\nb) File Replication Service Latency (a file created on another domain controller has not replicated to the current domain controller).\nc) The Distributed File System (DFS) client has been disabled.\n\nTo diagnose the failure, review the event log or run GPRESULT /H GPReport.html from the command line to access information about Group Policy results.', dc: l.dc };
  }
  return { dc: l.dc };
}
S.dcGpCheck = gpCheck;
const origGpupdate = C.gpupdate;
reg('gpupdate', c => {
  if (!c.env.dc.active || isDc(c.env, c.m)) return origGpupdate(c);
  const g = gpCheck(c.env, c.m); if (g.err) { act(c.env, 'gpfail', c.m.name); return E(g.err); }
  c.m.gpFrom = g.dc; return origGpupdate(c);
});
const origGpresult = C.gpresult;
reg('gpresult', c => {
  const r = origGpresult(c); if (!c.env.dc.active) return r;
  const from = c.m.gpFrom || (S.dcLocate(c.env, c.m).dc || 'HQ-DC01');
  return typeof r === 'string' ? r.replace('applied from:      HQ-DC01.', 'applied from:      ' + from + '.') : r;
});
/* %LOGONSERVER% */
const origEcho = C.echo;
reg('echo Write-Host Write-Output', c => { if (/logonserver/i.test(c.raw)) { const l = S.dcLocate(c.env, c.m); act(c.env, 'logonserver', c.m.name); return '\\\\' + (l.dc || c.m.name); } return origEcho(c); });
reg('set', c => { if (/^set\s+l/i.test(c.raw)) { const l = S.dcLocate(c.env, c.m); act(c.env, 'logonserver', c.m.name); return 'LOCALAPPDATA=C:\\Users\\it.tech\\AppData\\Local\nLOGONSERVER=\\\\' + (l.dc || c.m.name); } return E('Usage here: set l   (shows LOGONSERVER and LOCALAPPDATA)'); });

/* ---------- AD PowerShell for DCs ---------- */
function dcObj(env, n) {
  const D = env.dc.dcs[n], m = dcM(env, n) || {};
  return kv([['ComputerObjectDN', 'CN=' + n + ',' + DCOU], ['Domain', DOMAIN], ['Enabled', 'True'], ['HostName', fq(n)], ['InvocationId', D.inv], ['IPv4Address', m.ip || ''], ['IsGlobalCatalog', D.gc ? 'True' : 'False'], ['IsReadOnly', 'False'], ['Name', n],
    ['OperatingSystem', m.os || 'Windows Server 2022 Standard'], ['OperationMasterRoles', '{' + roleOf(env, n).join(', ') + '}'], ['Site', D.site]]);
}
reg('Get-ADDomainController', c => {
  const env = c.env;
  if (c.a.named.discover) { const l = S.dcLocate(env, c.m); act(env, 'dsgetdc', c.m.name); if (!l.dc) return E('Get-ADDomainController : Directory object not found (no domain controller could be located: ERROR_NO_SUCH_DOMAIN)'); return '\n' + dcObj(env, l.dc); }
  if (c.a.named.filter) { act(env, 'dclist', ''); return tbl(['Name', 'Site', 'IPv4Address', 'IsGlobalCatalog', 'OperationMasterRoles'], Object.keys(env.dc.dcs).map(n => [n, env.dc.dcs[n].site, (dcM(env, n) || {}).ip || '', env.dc.dcs[n].gc ? 'True' : 'False', roleOf(env, n).join(',') || '{}'])); }
  const id = c.a.named.identity || c.a.pos[0]; const n = id ? dcName(env, id) : homeDc(c);
  if (!n) return E('Get-ADDomainController : Cannot find directory server with identity: \'' + (id || '') + '\'.');
  act(env, 'dcinfo', n); return '\n' + dcObj(env, n);
});
reg('Get-ADDomain', c => { const env = c.env; act(env, 'fsmo', 'domain'); return '\n' + kv([['DistinguishedName', BASEDN], ['DNSRoot', DOMAIN], ['DomainMode', 'Windows2016Domain'], ['NetBIOSName', NB], ['PDCEmulator', fq(env.dc.fsmo.pdc)], ['RIDMaster', fq(env.dc.fsmo.rid)], ['InfrastructureMaster', fq(env.dc.fsmo.infra)], ['ReplicaDirectoryServers', '{' + Object.keys(env.dc.dcs).map(fq).join(', ') + '}'], ['DomainControllersContainer', DCOU]]); });
reg('Get-ADForest', c => { const env = c.env; act(env, 'fsmo', 'forest'); return '\n' + kv([['Name', DOMAIN], ['ForestMode', 'Windows2016Forest'], ['RootDomain', DOMAIN], ['SchemaMaster', fq(env.dc.fsmo.schema)], ['DomainNamingMaster', fq(env.dc.fsmo.naming)], ['GlobalCatalogs', '{' + Object.keys(env.dc.dcs).filter(n => env.dc.dcs[n].gc).map(fq).join(', ') + '}'], ['Sites', '{' + SITES.join(', ') + '}']]); });
reg('Get-ADReplicationFailure', c => {
  const env = c.env; const tg = c.a.named.target || c.a.pos[0]; const list = tg && tg !== '*' ? [dcName(env, tg)].filter(Boolean) : Object.keys(env.dc.dcs);
  act(env, 'replsummary', ''); const out = [];
  list.forEach(n => S.dcPartners(env, n).forEach(p => { const L = S.dcLink(env, n, p); if (L.err) out.push(kv([['FailureCount', L.fails], ['FailureType', 'Link'], ['FirstFailureTime', L.last], ['LastError', L.err], ['Partner', 'CN=NTDS Settings,CN=' + p + ',CN=Servers,CN=' + env.dc.dcs[p].site + ',CN=Sites,CN=Configuration,' + BASEDN], ['Server', fq(n)]])); }));
  return out.length ? out.join('\n\n') : '';
});
reg('Get-ADReplicationPartnerMetadata', c => {
  const env = c.env; const tg = c.a.named.target || c.a.pos[0]; const n = tg ? dcName(env, tg) : homeDc(c); if (!n) return E('Get-ADReplicationPartnerMetadata : Cannot find directory server with identity: \'' + tg + '\'.');
  act(env, 'showrepl', n);
  return S.dcPartners(env, n).map(p => { const L = S.dcLink(env, n, p); return kv([['Server', fq(n)], ['Partner', 'CN=NTDS Settings,CN=' + p + ',CN=Servers,CN=' + env.dc.dcs[p].site + ',CN=Sites,CN=Configuration,' + BASEDN], ['Partition', 'DC=karakhouse,DC=local'], ['LastReplicationAttempt', L.attempt || L.last], ['LastReplicationResult', L.err], ['LastReplicationSuccess', L.last], ['ConsecutiveReplicationFailures', L.fails]]); }).join('\n\n');
});

/* ---------- FSMO ---------- */
const roleKey = s => { s = lc(String(s)).replace(/\s+/g, ''); return ({ '0': 'pdc', '1': 'rid', '2': 'infra', '3': 'schema', '4': 'naming', pdcemulator: 'pdc', pdc: 'pdc', ridmaster: 'rid', rid: 'rid', ridpoolmanager: 'rid', infrastructuremaster: 'infra', infrastructure: 'infra', schemamaster: 'schema', schema: 'schema', domainnamingmaster: 'naming', naming: 'naming', namingmaster: 'naming' })[s]; };
function moveRole(env, role, to, force, how) {
  const from = env.dc.fsmo[role]; if (from === to) return { ok: true, same: true };
  const online = dcUp(env, from) && !env.dc.dcs[from].orphan && S.dcReplResult(env, to, from) === 0;
  if (!online && !force) return { ok: false, err: 'The requested FSMO operation failed. The current FSMO holder could not be contacted. (' + from + ')' };
  env.dc.fsmo[role] = to; act(env, online ? 'fsmotransfer' : 'fsmoseize', role, { from, to, how, holderUp: dcUp(env, from) });
  if (role === 'rid') Object.values(env.dc.dcs).forEach(D => { if (D.name === to) D.ridLow = false; });
  if (role === 'pdc') { const D = env.dc.dcs[to]; act(env, 'pdcmoved', to); if (D.time.type === 'NT5DS') { /* new PDC with domain hierarchy = no time source */ } }
  return { ok: true, seized: !online };
}
S.dcMoveRole = moveRole;
reg('Move-ADDirectoryServerOperationMasterRole', c => {
  const env = c.env, n = dcName(env, c.a.named.identity || c.a.pos[0]);
  const rl = String(c.a.named.operationmasterrole || c.a.pos[1] || '').split(',').map(roleKey).filter(Boolean);
  if (!n || !rl.length) return E('Usage: Move-ADDirectoryServerOperationMasterRole -Identity <DC> -OperationMasterRole PDCEmulator,RIDMaster,InfrastructureMaster,SchemaMaster,DomainNamingMaster [-Force]');
  if (!dcUp(env, n) || !reachDc(c, n)) return E('Move-ADDirectoryServerOperationMasterRole : Unable to contact the server ' + n + '. This may be because this server does not exist, it is currently down, or it does not have the Active Directory Web Services running.');
  const out = [];
  for (const r of rl) { const x = moveRole(env, r, n, !!c.a.named.force, 'ps'); if (!x.ok) return E('Move-ADDirectoryServerOperationMasterRole : ' + x.err); if (x.seized) out.push('WARNING: ' + ROLES.find(y => y[0] === r)[2] + ' was SEIZED: the previous holder did not respond. Never bring the old holder back online.'); }
  return out.join('\n');
});
/* ---------- ntdsutil (one line) ---------- */
reg('ntdsutil ntdsutil.exe', c => {
  const env = c.env, toks = c.t.slice(1);
  if (!toks.length) return E('ntdsutil is interactive. In this simulator type the whole session on one line, each command in quotes, for example:\n  ntdsutil roles connections "connect to server HQ-DC02" q "seize pdc" q q\n  ntdsutil "metadata cleanup" connections "connect to server HQ-DC02" q "remove selected server HQ-DC01" q q');
  let mode = '', conn = isDc(env, c.m) ? c.m.name : homeDc(c), out = ['C:\\Windows\\system32\\ntdsutil.exe: ' + toks.map(x => /\s/.test(x) ? '"' + x + '"' : x).join(' ')];
  for (const raw of toks) {
    const x = lc(raw).trim();
    if (x === 'activate instance ntds' || x === 'ac i ntds') { out.push('Active instance set to "ntds".'); continue; }
    if (x === 'roles') { mode = 'roles'; out.push('fsmo maintenance:'); continue; }
    if (x === 'metadata cleanup') { mode = 'md'; out.push('metadata cleanup:'); continue; }
    if (x === 'connections' || x === 'conn') { out.push('server connections:'); continue; }
    if (x === 'q' || x === 'quit') { continue; }
    let mm = /^connect to server (\S+)$/.exec(x);
    if (mm) { const n = dcName(env, mm[1]); if (!n || !dcUp(env, n) || !reachDc(c, n)) { out.push('Binding to ' + mm[1] + ' ...\nDsBindWithSpnExW error 0x6ba(The RPC server is unavailable.)'); conn = null; continue; } conn = n; out.push('Binding to ' + n + ' ...\nConnected to ' + n + ' using credentials of locally logged on user.'); continue; }
    mm = /^(transfer|seize) (schema master|naming master|domain naming master|pdc|rid master|infrastructure master)$/.exec(x);
    if (mm && mode === 'roles') {
      if (!conn) { out.push('No connection. Use "connect to server <DC>" first.'); continue; }
      const r = roleKey(mm[2].replace(' master', '').replace('domain naming', 'naming')) || roleKey(mm[2]);
      const seize = mm[1] === 'seize'; const from = env.dc.fsmo[r];
      if (seize) { act(env, 'ntdsseize', r, { holderUp: dcUp(env, from) }); out.push('Attempting safe transfer of ' + mm[2] + ' FSMO before seizure.'); }
      const res = moveRole(env, r, conn, seize, 'ntdsutil');
      if (!res.ok) { out.push('ldap_modify_sW error 0x34(52 (Unavailable).\nLdap extended error message is 000020AF: SvcErr: DSID-03210AE4, problem 5002 (UNAVAILABLE)\nThe current FSMO holder could not be contacted. (' + from + ')'); continue; }
      out.push(res.seized ? 'FSMO transferred failed due to error 0x2093. Proceeding with seizure ...\nSeizure of ' + mm[2] + ' succeeded. Server "' + conn + '" knows about 5 roles' : 'Server "' + conn + '" knows about 5 roles');
      out.push(ROLES.map(y => y[1].replace('PDC', 'PDC') + ' - CN=NTDS Settings,CN=' + env.dc.fsmo[y[0]] + ',CN=Servers,CN=' + env.dc.dcs[env.dc.fsmo[y[0]]].site + ',CN=Sites,CN=Configuration,' + BASEDN).join('\n'));
      continue;
    }
    mm = /^remove selected server (.+)$/.exec(x);
    if (mm && mode === 'md') {
      const nm = (/cn=([^,]+)/.exec(mm[1]) || [0, mm[1]])[1]; const n = dcName(env, nm);
      if (!conn) { out.push('No connection. Use "connections" then "connect to server <healthy DC>" first.'); continue; }
      if (!n) { out.push('DsRemoveDsServerW error 0x2015(The directory service can perform the requested operation only on a leaf object.)\nServer "' + nm + '" not found.'); continue; }
      if (n === conn) { out.push('You cannot remove the server you are connected to.'); continue; }
      out.push(S.dcCleanup(env, n, conn, 'ntdsutil')); continue;
    }
    out.push('Error parsing Input - Invalid Syntax: "' + raw + '"');
  }
  return out.join('\n');
});
/* remove a DC's metadata (ntdsutil, Sites and Services delete, or ADUC delete) */
S.dcCleanup = function (env, n, conn, how) {
  const D = env.dc.dcs[n]; if (!D) return 'No such server.';
  const m = dcM(env, n); const live = m && m.up !== false && m.services.NTDS && !D.orphan;
  const moved = ROLES.filter(r => env.dc.fsmo[r[0]] === n).map(r => { moveRole(env, r[0], conn, true, how); return r[1]; });
  delete env.dc.dcs[n]; Object.keys(env.dc.links).forEach(k => { if (k.startsWith(n + '<') || k.endsWith('<' + n)) delete env.dc.links[k]; });
  delete env.ad.computers[lc(n)];
  act(env, 'metadatacleanup', n, { how, live });
  return 'Transferring / Seizing FSMO roles off the selected server.' + (moved.length ? ' Seized: ' + moved.join(', ') + ' to ' + conn + '.' : ' (none held)') + '\nRemoving FRS/DFSR metadata for the selected server.\nRemoving computer object - CN=' + n + ',' + DCOU + '.\n"CN=' + n + ',CN=Servers,CN=' + D.site + ',CN=Sites,CN=Configuration,' + BASEDN + '" removed from server "' + conn + '"\nThe locator (SRV and CNAME) records of ' + n + ' were removed. Check DNS for any remaining A and NS records.';
};

/* ---------- promotion / demotion ---------- */
reg('Uninstall-ADDSDomainController', c => {
  const env = c.env, m = c.m, D = env.dc.dcs[m.name];
  if (!D || !m.services.NTDS) return E('Uninstall-ADDSDomainController : This computer is not a domain controller.');
  const force = !!c.a.named.forceremoval;
  const roles = ROLES.filter(r => env.dc.fsmo[r[0]] === m.name);
  if (!force) {
    if (roles.length && !c.a.named.demoteoperationmasterrole) return E('Uninstall-ADDSDomainController : Verification of prerequisites for Active Directory Domain Services demotion failed.\nThis domain controller holds the following operations master roles: ' + roles.map(r => r[2]).join(', ') + '. Transfer them to another domain controller first (or add -DemoteOperationMasterRole to let the wizard transfer them).');
    const partner = S.dcPartners(env, m.name).find(p => dcUp(env, p) && S.dcReplResult(env, p, m.name) === 0);
    if (!partner) return E('Uninstall-ADDSDomainController : The operation failed because:\nActive Directory Domain Services could not replicate the remaining changes to another domain controller (' + (D.outDis || D.rollback ? 'error 8456: the source server is currently rejecting replication requests' : 'no replication partner could be contacted') + ').\nTo remove a domain controller that cannot replicate, use -ForceRemoval and then clean up its metadata from a healthy domain controller.');
    roles.forEach(r => moveRole(env, r[0], partner, false, 'demote'));
    S.dcSync(env, (d, s) => s === m.name);
  }
  ['NTDS', 'Netlogon', 'DFSR', 'Kdc', 'IsmServ', 'ADWS'].forEach(s => delete m.services[s]);
  if (m.services.DNS) { m.services.DNS.status = 'Stopped'; m.services.DNS.start = 'Disabled'; }
  m.dnsInternal = false; m.dns = ['10.0.0.10', '10.0.0.11'].filter(x => x !== m.ip);
  const code = codeOfIp(m.ip) || 'HQ'; const k = env.ad.computers[lc(m.name)];
  if (force) { D.orphan = true; D.reg = false; m.services.NTDS = undefined; delete m.services.NTDS; act(env, 'forcedemote', m.name); if (k) k.ou = S.ou('Servers', code); }
  else { delete env.dc.dcs[m.name]; Object.keys(env.dc.links).forEach(x => { if (x.startsWith(m.name + '<') || x.endsWith('<' + m.name)) delete env.dc.links[x]; }); env.dc.ns = env.dc.ns.filter(x => x !== fq(m.name)); if (k) k.ou = S.ou('Servers', code); act(env, 'demote', m.name); }
  m.os = m.os; S.ev(m, 'System', { time: '05/12/2026 10:3' + (env.tick % 10) + ':50', type: 'Information', source: 'User32', id: 1074, msg: 'The process C:\\Windows\\system32\\lsass.exe has initiated the restart of computer ' + m.name + ' on behalf of user ' + NB + '\\it.tech for the following reason: Operating System: Reconfiguration (Planned)' });
  return 'Message                                 Context                         RebootRequired  Status\n-------                                 -------                         --------------  ------\nOperation completed successfully        DCPromo.General.2               False           Success\n\n' + (force ? 'Active Directory Domain Services was removed FORCIBLY. The domain still has metadata for ' + m.name + ' (NTDS Settings, computer object, DNS records): clean it up from a healthy domain controller.' : m.name + ' is no longer a domain controller. Roles transferred: ' + (roles.map(r => r[2]).join(', ') || 'none') + '.') + '\n(Simulator: the server restarted and you reconnected.)';
});
reg('Install-ADDSDomainController', c => {
  const env = c.env, m = c.m;
  if (m.services.NTDS) return E('Install-ADDSDomainController : This server is already a domain controller.');
  if (!/karakhouse/i.test(String(c.a.named.domainname || ''))) return E('Usage: Install-ADDSDomainController -DomainName karakhouse.local -SiteName <site> -InstallDns -Credential KARAKHOUSE\\it.tech');
  const site = c.a.named.sitename ? SITES.find(s => lc(s) === lc(c.a.named.sitename)) : S.siteOfIp(m.ip);
  if (!site) return E('Install-ADDSDomainController : The site \'' + c.a.named.sitename + '\' does not exist. Sites: ' + SITES.join(', ') + '.');
  if (env.dc.dcs[m.name]) return E('Install-ADDSDomainController : Verification of prerequisites for Domain Controller promotion failed.\nAn Active Directory domain controller object for ' + m.name + ' already exists in the domain (CN=' + m.name + ',' + DCOU + '; NTDS Settings in site ' + env.dc.dcs[m.name].site + '). Remove the old domain controller\'s metadata (metadata cleanup on a healthy DC) before you promote this server again.');
  if (!dnsOk(env, m)) return E('Install-ADDSDomainController : Verification of prerequisites for Domain Controller promotion failed.\nA domain controller for the domain ' + DOMAIN + ' could not be contacted. Ensure that the DNS server settings of this server point at a DNS server for ' + DOMAIN + '.');
  const src = S.dcCandidates(env, m).find(n => env.dc.dcs[n].site === 'Lahore-HQ') || S.dcCandidates(env, m)[0];
  if (!src) return E('Install-ADDSDomainController : No domain controller is available to replicate from.');
  m.services.NTDS = { name: 'NTDS', display: 'Active Directory Domain Services', status: 'Running', start: 'Automatic' };
  m.services.DNS = { name: 'DNS', display: 'DNS Server', status: 'Running', start: 'Automatic' };
  m.dnsInternal = true; dcServices(m);
  const D = env.dc.dcs[m.name] = mkDc(m.name, site, { inv: guid('inv2:' + m.name + env.tick), oguid: guid('dsa2:' + m.name + env.tick), rebuilt: true });
  Object.assign(D.seen, env.dc.dcs[src].seen); D.reg = false; S.dcRegister(env, m.name);
  if (!env.dc.ns.includes(fq(m.name))) env.dc.ns.push(fq(m.name));
  env.ad.computers[lc(m.name)] = Object.assign(env.ad.computers[lc(m.name)] || { name: m.name, os: m.os, enabled: true, lastLogon: '05/12/2026 10:35' }, { ou: DCOU });
  S.dcPartners(env, m.name).forEach(p => { const L = S.dcLink(env, m.name, p); L.err = 0; L.fails = 0; L.last = stamp(env); const R = env.dc.links[linkKey(p, m.name)]; if (R) { R.err = 0; R.fails = 0; R.last = stamp(env); } });
  act(env, 'promote', m.name, { site });
  return 'Message                                 Context                         RebootRequired  Status\n-------                                 -------                         --------------  ------\nOperation completed successfully        DCPromo.General.3               False           Success\n\nReplicated the directory from ' + src + ' (initial replication). ' + m.name + ' is now a domain controller, DNS server and global catalog in site ' + site + '.\n(Simulator: the server restarted and you reconnected.)';
});

/* ---------- AD objects: DFSR SYSVOL subscription ---------- */
function subDn(n) { return 'CN=SYSVOL Subscription,CN=Domain System Volume,CN=DFSR-LocalSettings,CN=' + n + ',' + DCOU; }
function parseSub(env, id) { const mm = /CN=SYSVOL Subscription.*CN=DFSR-LocalSettings,CN=([^,]+)/i.exec(id || ''); return mm ? dcName(env, mm[1]) : null; }
reg('Get-ADObject', c => {
  const env = c.env, id = c.a.named.identity || c.a.pos[0]; const n = parseSub(env, id);
  if (!n) return E('Get-ADObject : This simulator supports the DFSR SYSVOL subscription objects, e.g.\n  Get-ADObject "' + subDn('HQ-DC02') + '" -Properties msDFSR-Enabled -Server HQ-DC02');
  const srv = dcName(env, c.a.named.server) || homeDc(c); if (!srv || !reachDc(c, srv)) return E('Get-ADObject : Unable to contact the server.');
  const v = S.dcView(env, srv, 'dfsrsub', n); act(env, 'getsub', n, { srv });
  return '\n' + kv([['DistinguishedName', subDn(n)], ['msDFSR-Enabled', v ? (v.val ? 'True' : 'False') : 'True'], ['msDFSR-Options', v && v.opt ? v.opt : '0'], ['Name', 'SYSVOL Subscription'], ['ObjectClass', 'msDFSR-Subscription'], ['(read from)', srv]]);
});
reg('Set-ADObject', c => {
  const env = c.env, id = c.a.named.identity || c.a.pos[0]; const n = parseSub(env, id);
  if (!n) return E('Set-ADObject : This simulator supports the DFSR SYSVOL subscription objects (msDFSR-Enabled, msDFSR-Options).');
  const mm = /msDFSR-Enabled["']?\s*=\s*\$?["']?(true|false)/i.exec(c.raw); const mo = /msDFSR-Options["']?\s*=\s*(\d)/i.exec(c.raw);
  if (!mm && !mo) return E('Set-ADObject : Use -Replace @{"msDFSR-Enabled"=$false}  (or $true)');
  const srv = dcName(env, c.a.named.server) || homeDc(c); if (!srv || !reachDc(c, srv)) return E('Set-ADObject : Unable to contact the server.');
  const val = mm ? lc(mm[1]) === 'true' : (S.dcView(env, srv, 'dfsrsub', n) || { val: true }).val;
  S.dcChange(env, srv, 'dfsrsub', n, { val, opt: mo ? mo[1] : undefined }); act(env, 'setsub', n, { val, srv, opt: mo ? mo[1] : undefined });
  return '';
});

/* ---------- DFSR tools ---------- */
reg('dfsrmig dfsrmig.exe', c => { const s = lc(c.t[1] || ''); if (s === '/getglobalstate') return '\nCurrent DFSR global state: \'Eliminated\'\nSucceeded.'; if (s === '/getmigrationstate') return '\nAll domain controllers have migrated successfully to the Global state (\'Eliminated\').\nMigration has reached a consistent state on all domain controllers.\nSucceeded.'; return E('Usage: dfsrmig /getglobalstate | /getmigrationstate'); });
reg('dfsrdiag dfsrdiag.exe', c => {
  const env = c.env, s = lc(c.t[1] || ''); const mem = (/\/mem(?:ber)?:(\S+)/i.exec(c.raw) || [])[1]; const n = mem ? dcName(env, mem) : (isDc(env, c.m) ? c.m.name : null);
  if (s === 'pollad') {
    if (!n) return E('[ERROR] Run dfsrdiag pollad on a domain controller, or add /member:<DC>.');
    if (!reachDc(c, n)) return E('[ERROR] Cannot connect to ' + n + ' (1722).');
    const m = dcM(env, n); if (!m.services.DFSR || m.services.DFSR.status !== 'Running') return E('[ERROR] The DFS Replication service is not running on ' + n + '.');
    act(env, 'pollad', n); S.dfsrPoll(env, n); return 'Operation Succeeded';
  }
  if (s === 'backlog') {
    const sm = dcName(env, (/\/smem:(\S+)/i.exec(c.raw) || [])[1]), rm = dcName(env, (/\/rmem:(\S+)/i.exec(c.raw) || [])[1]);
    if (!sm || !rm) return E('Usage: dfsrdiag backlog /rgname:"Domain System Volume" /rfname:"SYSVOL Share" /smem:<sending DC> /rmem:<receiving DC>');
    act(env, 'backlog', rm); const R = env.dc.dcs[rm]; const nb = R.sysvol === 'Normal' ? Object.keys(R.gptMissing).length * 3 : 46 + Object.keys(R.gptMissing).length * 3;
    return nb ? 'Member <' + rm + '> Backlog File Count: ' + nb + '\nBacklog File Names (first 10 files)\n' + Object.keys(R.gptMissing).concat(['Policies']).slice(0, 4).map((g, i) => '     ' + (i + 1) + '.  File name: ' + (g === 'Policies' ? 'scripts' : S.gpoGuid(g))).join('\n') + '\nOperation Succeeded' : 'No Backlog - member <' + rm + '> is in sync with partner <' + sm + '>\nOperation Succeeded';
  }
  if (s === 'replicationstate') { act(env, 'dfsrstate', n || ''); return 'Summary\n  Active inbound connections: 0\n  Updates received: 0\n  Active outbound connections: 0\n  Updates sent out: 0\nOperation Succeeded'; }
  return E('Usage: dfsrdiag pollad [/member:<DC>] | dfsrdiag backlog /rgname:"Domain System Volume" /rfname:"SYSVOL Share" /smem:<DC> /rmem:<DC>');
});
const STATE = { Normal: 4, DirtyShutdown: 5, Stale: 5, Disabled: 0, Initial: 2 };
reg('wmic wmic.exe', c => {
  const env = c.env, raw = c.raw, m = c.m;
  if (!/microsoftdfs/i.test(raw)) return E('wmic is deprecated. This simulator supports the DFSR namespace only: wmic /namespace:\\\\root\\microsoftdfs path dfsrreplicatedfolderinfo get replicatedfoldername,state');
  if (!isDc(env, m)) return E('ERROR:\nDescription = Invalid namespace (DFS Replication is not installed on ' + m.name + '; run this on the domain controller).');
  const D = env.dc.dcs[m.name];
  if (/dfsrreplicatedfolderinfo/i.test(raw)) { act(env, 'dfsrstate', m.name); return 'ReplicatedFolderName  State\nSYSVOL Share          ' + STATE[D.sysvol]; }
  if (/dfsrvolumeconfig/i.test(raw) && /resumereplication/i.test(raw)) {
    const g = (/volumeguid\s*=\s*["']?([0-9A-F-]+)/i.exec(raw) || [])[1];
    if (!g || g.toUpperCase() !== D.vol) return E('No Instance(s) Available.');
    act(env, 'dfsrresume', m.name);
    if (D.sysvol === 'DirtyShutdown') { D.sysvol = 'Normal'; S.ev(m, 'DFS Replication', { time: '05/12/2026 10:3' + (env.tick % 10) + ':10', type: 'Information', source: 'DFSR', id: 2214, msg: 'The DFS Replication service successfully recovered from an unexpected shutdown on volume C:. This can occur if the service terminated abnormally (due to a power loss, for example) or an error occurred on the volume. No action is required.' }); }
    return 'Executing (\\\\' + m.name + '\\root\\microsoftdfs:DfsrVolumeConfig.VolumeGuid="' + D.vol + '")->ResumeReplication()\nMethod execution successful.\nOut Parameters:\ninstance of __PARAMETERS\n{\n        ReturnValue = 0;\n};';
  }
  if (/dfsrmachineconfig/i.test(raw) && /maxofflinetimeindays\s*=\s*(\d+)/i.test(raw)) { const v = +/maxofflinetimeindays\s*=\s*(\d+)/i.exec(raw)[1]; D.maxOff = v; act(env, 'maxoffline', m.name, { v }); return 'Updating property(s) of \'\\\\' + m.name + '\\root\\microsoftdfs:DfsrMachineConfig=@\'\nProperty(s) update successful.'; }
  if (/dfsrvolumeconfig/i.test(raw)) { act(env, 'dfsrstate', m.name); return 'VolumeGuid                            VolumePath  State\n' + D.vol + '  C:\\        ' + (D.sysvol === 'DirtyShutdown' ? '2 (In Error, dirty shutdown)' : '1'); }
  return E('Supported: path dfsrreplicatedfolderinfo get replicatedfoldername,state | path dfsrVolumeConfig where volumeGuid="<GUID>" call ResumeReplication | path dfsrVolumeConfig get volumeguid,volumepath');
});
/* stale SYSVOL (4012) comes back if MaxOfflineTimeInDays is raised and DFSR restarted: unsupported, brings stale content back */
const origRestart = C['restart-service'];
reg('Restart-Service', c => { const r = origRestart(c); const env = c.env, m = c.m; const D = isDc(env, m) && env.dc.dcs[m.name];
  if (D && /dfsr/i.test(c.raw) && D.sysvol === 'Stale' && D.maxOff && D.maxOff > (D.offDays || 60)) { D.sysvol = 'Normal'; D.staleBack = true; act(env, 'staleresume', m.name); S.ev(m, 'DFS Replication', { time: '05/12/2026 10:3' + (env.tick % 10) + ':10', type: 'Warning', source: 'DFSR', id: 4008, msg: 'The DFS Replication service resumed replication of C:\\Windows\\SYSVOL\\domain after MaxOfflineTimeInDays was raised. Content that was deleted on other members while this member was offline may be replicated back out.' }); }
  return r; });
const origNet = C.net;
reg('net', c => {
  if (lc(c.t[1]) !== 'share') return origNet(c);
  const env = c.env, m = c.m; const D = isDc(env, m) && env.dc.dcs[m.name]; act(env, 'netshare', m.name);
  const rows = [['ADMIN$', 'C:\\Windows', 'Remote Admin'], ['C$', 'C:\\', 'Default share'], ['IPC$', '', 'Remote IPC']];
  if (D && D.shared && m.services.Netlogon && m.services.Netlogon.status === 'Running') rows.push(['NETLOGON', 'C:\\Windows\\SYSVOL\\sysvol\\' + DOMAIN + '\\SCRIPTS', 'Logon server share'], ['SYSVOL', 'C:\\Windows\\SYSVOL\\sysvol', 'Logon server share']);
  return '\nShare name   Resource                                        Remark\n-------------------------------------------------------------------------------\n' + rows.map(r => r[0].padEnd(13) + (r[1] + ' ').padEnd(50) + r[2]).join('\n') + '\nThe command completed successfully.';
});
reg('Get-SmbShare', c => C.net(Object.assign({}, c, { t: ['net', 'share'] })));

/* ---------- DNS: SRV records and DNS server cmdlets ---------- */
function srvNames(env, n) {
  const D = env.dc.dcs[n]; const s = D.site, out = ['_ldap._tcp.' + DOMAIN, '_kerberos._tcp.' + DOMAIN, '_kpasswd._tcp.' + DOMAIN, '_ldap._tcp.' + s + '._sites.' + DOMAIN, '_kerberos._tcp.' + s + '._sites.' + DOMAIN, '_ldap._tcp.dc._msdcs.' + DOMAIN, '_kerberos._tcp.dc._msdcs.' + DOMAIN, '_ldap._tcp.' + s + '._sites.dc._msdcs.' + DOMAIN, '_kerberos._tcp.' + s + '._sites.dc._msdcs.' + DOMAIN];
  if (D.gc) out.push('_gc._tcp.' + DOMAIN, '_ldap._tcp.gc._msdcs.' + DOMAIN, '_gc._tcp.' + s + '._sites.' + DOMAIN);
  if (n === pdcName(env)) out.push('_ldap._tcp.pdc._msdcs.' + DOMAIN);
  return out;
}
S.dcSrvFor = function (env, name) {
  name = lc(name).replace(/\.$/, '');
  return Object.keys(env.dc.dcs).filter(n => { const D = env.dc.dcs[n]; return D.reg && !D.rollback && !D.orphan && srvNames(env, n).map(lc).includes(name); })
    .concat(/\._sites\./.test(name) ? Object.keys(env.dc.dcs).filter(n => { const D = env.dc.dcs[n]; const site = (/_tcp\.([^.]+)\._sites/.exec(name) || [])[1]; return D.reg && D.site === 'Lahore-HQ' && site && !Object.values(env.dc.dcs).some(x => lc(x.site) === site && x.reg) && SITES.map(lc).includes(site); }) : []);
};
const port = name => /_kerberos/.test(name) ? 88 : /_kpasswd/.test(name) ? 464 : /_gc/.test(name) ? 3268 : 389;
function dnsServerFor(env, m) { for (const d of (m.dns || [])) { const ip = d === '127.0.0.1' ? m.ip : d; const h = env.hosts[ip]; if (!h || !S.reach(env, m, ip).ok || h.up === false) continue; if (h.dnsPublic) return { pub: true, ip, name: h.name }; if (h.dnsInternal && h.services && h.services.DNS && h.services.DNS.status === 'Running') return { ip, name: lc(h.name) + '.' + DOMAIN }; } return null; }
const origNs = C.nslookup;
reg('nslookup', c => {
  const ty = (/-(?:type|q|querytype)=(\w+)/i.exec(c.raw) || [])[1];
  if (!ty || !/^(srv|ns)$/i.test(ty)) return origNs(c);
  const env = c.env, name = c.t.slice(1).find(x => !/^-/.test(x)); if (!name) return E('Usage: nslookup -type=srv _ldap._tcp.dc._msdcs.karakhouse.local');
  const s = dnsServerFor(env, c.m); if (!s) return E('DNS request timed out.\n    timeout was 2 seconds.\n*** Request to UnKnown timed-out');
  act(env, 'srvlookup', lc(name), { on: c.m.name });
  const head = 'Server:  ' + s.name + '\nAddress:  ' + s.ip + '\n\n';
  if (s.pub) return E(head + '*** ' + s.name + ' can\'t find ' + name + ': Non-existent domain');
  if (/^ns$/i.test(ty)) return head + env.dc.ns.map(x => DOMAIN + '\tnameserver = ' + x).join('\n') + '\n' + env.dc.ns.map(x => x + '\tinternet address = ' + (env.dns[x] || '(no A record)')).join('\n');
  const l = S.dcSrvFor(env, name);
  if (!l.length) return E(head + '*** ' + s.name + ' can\'t find ' + name + ': Non-existent domain');
  return head + l.map(n => lc(name) + '\tSRV service location:\n          priority       = 0\n          weight         = 100\n          port           = ' + port(name) + '\n          svr hostname   = ' + fq(n)).join('\n') + '\n' + l.map(n => fq(n) + '\tinternet address = ' + dcM(env, n).ip).join('\n');
});
const origRdn = C['resolve-dnsname'];
reg('Resolve-DnsName', c => {
  const ty = c.a.named.type; if (!ty || !/^srv$/i.test(ty)) return origRdn(c);
  const env = c.env, name = c.a.named.name || c.a.pos[0]; const s = dnsServerFor(env, c.m);
  if (!s) return E('Resolve-DnsName : ' + name + ' : This operation returned because the timeout period expired');
  act(env, 'srvlookup', lc(name), { on: c.m.name });
  const l = s.pub ? [] : S.dcSrvFor(env, name); if (!l.length) return E('Resolve-DnsName : ' + name + ' : DNS name does not exist');
  return tbl(['Name', 'Type', 'TTL', 'Section', 'NameTarget', 'Priority', 'Weight', 'Port'], l.map(n => [name, 'SRV', '600', 'Answer', fq(n), '0', '100', String(port(name))]));
});
function zoneSrv(c) {
  const env = c.env; const cn = c.a.named.computername; let h = null;
  if (cn) { const r = S.resolve(env, c.m, cn); h = r.ok && env.hosts[r.ip]; if (!h || !S.reach(env, c.m, r.ip).ok) return { e: E('Failed to get the zone information on server ' + cn + '. (WIN32 1722: The RPC server is unavailable.)') }; }
  else if (c.m.dnsInternal) h = c.m;
  else h = ['HQ-DC01', 'HQ-DC02'].map(n => env.machines[n]).find(x => x && x.up !== false && x.dnsInternal && S.reach(env, c.m, x.ip).ok);
  if (!h || !h.dnsInternal || !h.services.DNS || h.services.DNS.status !== 'Running') return { e: E('Failed to enumerate records: the DNS server ' + (h ? h.name : 'HQ-DC01') + ' is not responding (DNS Server service is not running).') };
  return { h };
}
const origGetRR = C['get-dnsserverresourcerecord'], origRmRR = C['remove-dnsserverresourcerecord'], origAddRR = C['add-dnsserverresourcerecorda'];
const withDc01 = (c, fn) => { const dc = c.env.machines['HQ-DC01'], saved = dc.services.DNS; const z = zoneSrv(c); if (z.e) return z.e; dc.services.DNS = { status: 'Running' }; try { return fn(c); } finally { dc.services.DNS = saved; } };
reg('Get-DnsServerResourceRecord', c => {
  const env = c.env, zone = lc(c.a.named.zonename || DOMAIN), ty = lc(c.a.named.rrtype || '');
  if (!env.dc.active && zone === DOMAIN && (!ty || ty === 'a')) return origGetRR(c);
  const z = zoneSrv(c); if (z.e) return z.e;
  act(env, 'dnsrecords', ty || zone, { zone });
  const rows = [];
  if (zone === '_msdcs.' + DOMAIN) {
    Object.keys(env.dc.dcs).forEach(n => { const D = env.dc.dcs[n]; if (!D.reg || D.rollback) return; if (!ty || ty === 'cname') rows.push([D.oguid, 'CNAME', fq(n) + '.']); if (!ty || ty === 'srv') srvNames(env, n).filter(x => /_msdcs/.test(x)).forEach(x => rows.push([x.replace('._msdcs.' + DOMAIN, ''), 'SRV', '[0][100][' + port(x) + '][' + fq(n) + '.]'])); });
    env.dc.ns.forEach(x => { if (!ty || ty === 'ns') rows.push(['@', 'NS', x + '.']); });
  } else if (zone === DOMAIN) {
    if (!ty || ty === 'ns') env.dc.ns.forEach(x => rows.push(['@', 'NS', x + '.']));
    if (!ty || ty === 'srv') Object.keys(env.dc.dcs).forEach(n => { const D = env.dc.dcs[n]; if (!D.reg || D.rollback) return; srvNames(env, n).filter(x => !/_msdcs/.test(x)).forEach(x => rows.push([x.replace('.' + DOMAIN, ''), 'SRV', '[0][100][' + port(x) + '][' + fq(n) + '.]'])); });
    if (!ty || ty === 'a') { const n = lc(c.a.named.name || ''); S.zoneRecords(env).filter(r => !n || r.name === n).forEach(r => rows.push([r.name, 'A', r.ip])); }
  } else return E('Get-DnsServerResourceRecord : Failed to get the zone information for ' + zone + ' on server ' + z.h.name + '. Zones: ' + DOMAIN + ', _msdcs.' + DOMAIN);
  const nm = lc(c.a.named.name || ''); const list = rows.filter(r => !nm || lc(r[0]) === nm || lc(r[0]).includes(nm));
  return list.length ? tbl(['HostName', 'RecordType', 'Timestamp', 'TimeToLive', 'RecordData'], list.map(r => [r[0], r[1], r[1] === 'NS' ? '0' : '05/12/2026 08:00:00', r[1] === 'SRV' ? '00:10:00' : '01:00:00', r[2]])) : '(no records match)';
});
/* rows of the AD-integrated zones (non-A records), for DNS Manager */
S.dcZoneRows = function (env, zone) {
  zone = lc(zone); const rows = [];
  const live = n => { const D = env.dc.dcs[n]; return D.reg && !D.rollback; };
  if (zone === '_msdcs.' + DOMAIN) {
    Object.keys(env.dc.dcs).filter(live).forEach(n => { rows.push([env.dc.dcs[n].oguid, 'CNAME', fq(n) + '.']); srvNames(env, n).filter(x => /_msdcs/.test(x)).forEach(x => rows.push([x.replace('._msdcs.' + DOMAIN, ''), 'SRV', '[0][100][' + port(x) + '][' + fq(n) + '.]'])); });
    env.dc.ns.forEach(x => rows.push(['(same as parent folder)', 'NS', x + '.']));
  } else if (zone === DOMAIN) {
    Object.keys(env.dc.dcs).filter(live).forEach(n => srvNames(env, n).filter(x => !/_msdcs/.test(x)).forEach(x => rows.push([x.replace('.' + DOMAIN, ''), 'SRV', '[0][100][' + port(x) + '][' + fq(n) + '.]'])));
  }
  return rows.sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
};
reg('Remove-DnsServerResourceRecord', c => {
  const env = c.env, ty = lc(c.a.named.rrtype || 'a'), zone = lc(c.a.named.zonename || DOMAIN);
  if (ty === 'ns') {
    const z = zoneSrv(c); if (z.e) return z.e; const d = lc(c.a.named.recorddata || '').replace(/\.$/, '');
    const k = env.dc.ns.find(x => x === d || x.startsWith(d + '.')); if (!k) return E('Remove-DnsServerResourceRecord : Failed to find NS record with data ' + (d || '(missing -RecordData)') + ' in zone ' + zone + '.');
    env.dc.ns = env.dc.ns.filter(x => x !== k); act(env, 'nsremove', k, { zone }); return '';
  }
  if (ty === 'srv' || ty === 'cname') { act(env, 'srvremove', c.a.named.name || '', { zone }); return E('Remove-DnsServerResourceRecord : Delete SRV/CNAME records only for a DC that no longer exists: metadata cleanup removes them for you, and a live DC re-registers its own (Netlogon).'); }
  if (!env.dc.active) return origRmRR(c);
  return withDc01(c, origRmRR);
});
reg('Add-DnsServerResourceRecordA', c => (c.env.dc.active ? withDc01(c, origAddRR) : origAddRR(c)));

/* ---------- time ---------- */
const origW32 = C.w32tm;
function peerList(p) { return String(p || '').split(/[\s]+/).filter(Boolean).map(x => x.split(',')[0]); }
function ntpOk(D) { return D.time.type === 'NTP' && peerList(D.time.peers).length && peerList(D.time.peers).every(x => GOODNTP.test(x)); }
S.dcTimeSource = function (env, n) {
  const D = env.dc.dcs[n];
  if (D.time.type === 'NTP') return ntpOk(D) ? D.time.peers.split(/\s+/)[0] : 'Local CMOS Clock';
  if (n === pdcName(env)) return D.vmic ? 'VM IC Time Synchronization Provider' : 'Local CMOS Clock';
  return fq(pdcName(env));
};
reg('w32tm w32tm.exe', c => {
  const env = c.env, raw = c.raw;
  const cm = (/\/computer:(\S+)/i.exec(raw) || [])[1];
  if (/\/stripchart/i.test(raw)) {
    if (!cm) return E('Usage: w32tm /stripchart /computer:<target> /samples:3 /dataonly');
    const samples = Math.min(+((/\/samples:(\d+)/i.exec(raw) || [])[1] || 3), 6);
    let off;
    if (GOODNTP.test(cm)) off = -(c.m.clockSkew || 0) * 60;
    else { const r = S.resolve(env, c.m, cm); const h = r.ok && env.hosts[r.ip]; if (!h || !S.reach(env, c.m, r.ip).ok) return E('Tracking ' + cm + ' [?:123].\nCollecting ' + samples + ' samples.\nThe current time is 05/12/2026 10:31:02.\n10:31:02, error: 0x800705B4'); off = ((h.clockSkew || 0) - (c.m.clockSkew || 0)) * 60; }
    act(env, 'stripchart', lc(cm), { on: c.m.name });
    const ip = GOODNTP.test(cm) ? '162.159.200.1' : (env.hosts[S.resolve(env, c.m, cm).ip] || {}).ip;
    let o = 'Tracking ' + cm + ' [' + ip + ':123].\nCollecting ' + samples + ' samples.\nThe current time is 05/12/2026 10:' + (31 + (c.m.clockSkew || 0)) + ':02.';
    for (let i = 0; i < samples; i++) o += '\n10:' + (31 + (c.m.clockSkew || 0)) + ':0' + (2 + i * 2) + ', ' + (off >= 0 ? '+' : '') + (off + (i * 0.0002)).toFixed(7) + 's';
    return o;
  }
  if (/\/monitor/i.test(raw)) {
    act(env, 'w32monitor', '');
    const pdc = pdcName(env), pm = dcM(env, pdc);
    return Object.keys(env.dc.dcs).map(n => { const m = dcM(env, n); if (!m || m.up === false) return fq(n) + ':\n    ICMP: error IP_REQ_TIMED_OUT - no response in 1000ms\n    NTP: error ERROR_TIMEOUT - no response from server in 1000ms'; return fq(n) + (n === pdc ? ' *** PDC ***' : '') + '[' + m.ip + ':123]:\n    ICMP: 1ms delay\n    NTP: ' + (n === pdc ? '+0.0000000s offset from ' + fq(pdc) : (((m.clockSkew || 0) - (pm ? pm.clockSkew || 0 : 0)) * 60 >= 0 ? '+' : '') + (((m.clockSkew || 0) - (pm ? pm.clockSkew || 0 : 0)) * 60).toFixed(7) + 's offset from ' + fq(pdc)) + '\n        RefID: ' + S.dcTimeSource(env, n); }).join('\n') + '\n\nWarning:\nReverse name resolution is best effort. It may not be correct since RefID field in time packets differs across NTP implementations and may not be using IP addresses.';
  }
  let m = c.m; if (cm) { const n = dcName(env, cm); if (n && reachDc(c, n)) m = dcM(env, n); else if (!n) { const r = S.resolve(env, c.m, cm); const h = r.ok && env.hosts[r.ip]; if (h && h.services) m = h; } }
  const D = isDc(env, m) && env.dc.dcs[m.name];
  const s = m.services.W32Time;
  if (!D) {
    if (/\/query/i.test(raw) && /\/(source|configuration|peers)/i.test(raw)) {
      if (!s || s.status !== 'Running') return E('The following error occurred: The service has not been started. (0x80070426)');
      const l = S.dcLocate(env, m); act(env, 'timequery', m.name);
      if (/\/source/i.test(raw)) return m.clockBad ? 'Local CMOS Clock' : l.dc ? fq(l.dc) : 'Free-running System Clock';
      if (/\/peers/i.test(raw)) return '#Peers: 1\n\nPeer: ' + (l.dc ? fq(l.dc) : '(none)') + '\nState: Active\nPeer Mode: 1 (Symmetric Active)';
      return '[TimeProviders]\n\nNtpClient (Local)\nType: NT5DS (Local)\nNtpServer: time.windows.com,0x8 (Local)\n\nNtpServer (Local)\nEnabled: 0 (Local)';
    }
    if (m === c.m) return origW32(c);
    return origW32(Object.assign({}, c, { m }));
  }
  if (!s || s.status !== 'Running') return E('The following error occurred: The service has not been started. (0x80070426)');
  const src = S.dcTimeSource(env, m.name); const free = /CMOS|Free/.test(src);
  if (/\/config/i.test(raw)) {
    const pm = /\/manualpeerlist:(?:"([^"]*)"|(\S+))/i.exec(raw); const sf = (/\/syncfromflags:(\w+)/i.exec(raw) || [])[1]; const rel = (/\/reliable:(\w+)/i.exec(raw) || [])[1];
    if (!pm && !sf && !rel) return E('Usage: w32tm /config /manualpeerlist:"0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8" /syncfromflags:manual /reliable:yes /update\n   or: w32tm /config /syncfromflags:domhier /reliable:no /update');
    if (pm) D.time.peers = (pm[1] || pm[2] || '').trim();
    if (sf) D.time.type = /manual/i.test(sf) ? 'NTP' : /domhier/i.test(sf) ? 'NT5DS' : D.time.type;
    if (rel) D.time.reliable = /^y/i.test(rel);
    D.time.pending = !/\/update/i.test(raw);
    act(env, 'timeconfig', m.name, { type: D.time.type, peers: D.time.peers, reliable: D.time.reliable, update: !D.time.pending });
    return /\/update/i.test(raw) ? 'The command completed successfully.' : 'The command completed successfully.\n(Without /update the service keeps using its old settings until it is restarted.)';
  }
  if (/\/resync/i.test(raw)) {
    act(env, 'timesync', m.name);
    if (D.time.pending && !(m.services.W32Time.startedTick > (D.time.cfgTick || 0))) return E('Sending resync command to ' + (cm ? m.name : 'local computer') + '...\nThe computer did not resync because no time data was available.');
    if (m.name === pdcName(env)) {
      if (!ntpOk(D)) { if (D.time.type === 'NTP') S.ev(m, 'System', { time: '05/12/2026 10:3' + (env.tick % 10) + ':40', type: 'Warning', source: 'Microsoft-Windows-Time-Service', id: 134, msg: 'NtpClient was unable to set a manual peer to use as a time source because of DNS resolution error on \'' + peerList(D.time.peers).find(x => !GOODNTP.test(x)) + '\'. NtpClient will try again in 15 minutes and double the reattempt interval thereafter. The error was: No such host is known. (0x80072AF9)' }); return E('Sending resync command to ' + (cm ? m.name : 'local computer') + '...\nThe computer did not resync because no time data was available.'); }
      m.clockSkew = 0; return 'Sending resync command to ' + (cm ? m.name : 'local computer') + '...\nThe command completed successfully.';
    }
    if (D.time.type === 'NTP') { if (!ntpOk(D)) return E('Sending resync command to local computer...\nThe computer did not resync because no time data was available.'); m.clockSkew = 0; return 'Sending resync command to local computer...\nThe command completed successfully.'; }
    const pm = dcM(env, pdcName(env)); if (!pm || pm.up === false) return E('Sending resync command to local computer...\nThe computer did not resync because no time data was available.');
    m.clockSkew = pm.clockSkew || 0; return 'Sending resync command to local computer...\nThe command completed successfully.';
  }
  if (/\/query/i.test(raw)) {
    act(env, 'timequery', m.name);
    if (/\/source/i.test(raw)) return src;
    if (/\/configuration/i.test(raw)) return '[Configuration]\n\nEventLogFlags: 2 (Local)\nAnnounceFlags: ' + (D.time.reliable ? '5' : '10') + ' (Local)\nMaxPosPhaseCorrection: 172800 (Local)\nMaxNegPhaseCorrection: 172800 (Local)\n\n[TimeProviders]\n\nNtpClient (Local)\nDllName: C:\\Windows\\system32\\w32time.dll (Local)\nEnabled: 1 (Local)\nType: ' + D.time.type + ' (Local)\nNtpServer: ' + (D.time.peers || 'time.windows.com,0x8') + ' (Local)\n\nVMICTimeProvider (Local)\nEnabled: ' + (D.vmic ? 1 : 0) + ' (Local)\n\nNtpServer (Local)\nEnabled: 1 (Local)';
    if (/\/peers/i.test(raw)) { if (D.time.type === 'NTP') return '#Peers: ' + peerList(D.time.peers).length + '\n\n' + D.time.peers.split(/\s+/).filter(Boolean).map(p => 'Peer: ' + p + '\nState: ' + (GOODNTP.test(p.split(',')[0]) ? 'Active\nTime Remaining: 912.4s\nMode: 3 (Client)\nStratum: 2 (secondary reference - syncd by (S)NTP)' : 'Pending\nTime Remaining: 0.0s\nMode: 0 (reserved)\nStratum: 0 (unspecified)\nLast Successful Sync Time: unspecified\nLastSyncError: 0x80072AF9 (No such host is known.)')).join('\n\n'); return m.name === pdcName(env) ? '#Peers: 0' : '#Peers: 1\n\nPeer: ' + fq(pdcName(env)) + '\nState: Active\nMode: 1 (Symmetric Active)'; }
    return kv([['Leap Indicator', free ? '3(not synchronized)' : '0(no warning)'], ['Stratum', free ? '1 (primary reference - syncd by radio clock)' : D.time.type === 'NTP' ? '3 (secondary reference - syncd by (S)NTP)' : '4 (secondary reference - syncd by (S)NTP)'], ['Precision', '-23 (119.209ns per tick)'], ['Last Successful Sync Time', free ? 'unspecified' : '05/12/2026 10:12:03'], ['Source', src], ['Poll Interval', '10 (1024s)']]);
  }
  return E('Usage: w32tm /query /status | /query /source | /query /configuration | /query /peers | /config ... /update | /resync [/rediscover] | /stripchart /computer:<target> /samples:3 /dataonly | /monitor');
});
const origSvcRestart = C['restart-service'];
/* W32Time restart applies a pending /config */
reg('Restart-Service', c => { const r = origSvcRestart(c); const env = c.env, m = c.m; if (isDc(env, m) && /w32time/i.test(c.raw)) { const D = env.dc.dcs[m.name]; D.time.pending = false; } return r; });

/* ---------- user / computer views per DC (-Server) ---------- */
const origGetU = C['get-aduser'];
reg('Get-ADUser', c => {
  const env = c.env; const srv = c.a.named.server; if (!srv || !env.dc.active) return origGetU(c);
  const n = dcName(env, srv); if (!n) return E('Get-ADUser : Unable to contact the server. This may be because this server does not exist, it is currently down, or it does not have the Active Directory Web Services running. (' + srv + ')');
  if (!reachDc(c, n) || !dcUp(env, n)) return E('Get-ADUser : Unable to contact the server ' + srv + '. (Active Directory Web Services)');
  const id = c.a.named.identity || c.a.pos[0]; const u = S.getU(env, id);
  act(env, 'aduserat', u ? u.sam : String(id), { srv: n });
  if (u) {
    const cr = S.dcLatest(env, 'create', u.sam); if (cr && !S.dcHas(env, n, cr)) return E("Get-ADUser : Cannot find an object with identity: '" + id + "' under: '" + BASEDN + "'. (server " + n + ')');
    const ch = env.dc.changes.filter(x => x.kind === 'user' && lc(x.key) === lc(u.sam));
    const unseen = ch.filter(x => !S.dcHas(env, n, x));
    if (unseen.length) { const saved = {}; const before = unseen[0].before || {}; Object.keys(before).forEach(k => { saved[k] = u[k]; u[k] = before[k]; }); try { return origGetU(c); } finally { Object.assign(u, saved); } }
  }
  return origGetU(c);
});
const origSetPw = C['set-adaccountpassword'];
reg('Set-ADAccountPassword', c => {
  const env = c.env; const id = c.a.named.identity || c.a.pos[0]; const u = S.getU(env, id);
  if (!env.dc.active || !u) return origSetPw(c);
  const srv = c.a.named.server ? dcName(env, c.a.named.server) : homeDc(c);
  if (c.a.named.server && (!srv || !reachDc(c, srv) || !dcUp(env, srv))) return E('Set-ADAccountPassword : Unable to contact the server ' + c.a.named.server + '.');
  const before = { pwd: u.pwd, pwdLast: u.pwdLast, pwdExpired: u.pwdExpired, mustChange: u.mustChange, locked: u.locked, bad: u.bad };
  const r = origSetPw(c); if (r && r.e) return r;
  if (u.pwd !== before.pwd) S.dcChange(env, srv || 'HQ-DC01', 'user', u.sam, { before, after: { pwd: u.pwd, pwdLast: u.pwdLast } });
  return r;
});
const origGetC = C['get-adcomputer'];
reg('Get-ADComputer', c => {
  const r = origGetC(c); if (!c.a.named.properties || c.a.named.filter) return r;
  const k = S.getC ? S.getC(c.env, c.a.named.identity || c.a.pos[0]) : null; if (!k || typeof r !== 'string') return r;
  return r + '\nPasswordLastSet   : ' + (k.pwdLastSet || '21/11/2026 08:14:02') + (c.env.dc.dcs[k.name] ? '\nPrimaryGroup      : CN=Domain Controllers,CN=Users,' + BASEDN : '');
});
/* Netlogon paused (USN rollback) shows in Get-Service */

/* trust broken: no Kerberos/NTLM logon to the PC from outside */
const origConn = S.connectable;
S.connectable = function (env, m, ip, kind) { const tm = origConn(env, m, ip, kind); if (tm && tm.trustBroken) return null; return tm; };
const origRdp = S.rdp;
S.rdp = function (env, t) { const from = env.machines[env.cur]; const r = S.resolve(env, from, t); const tm = r.ok && env.hosts[r.ip]; if (tm && tm.trustBroken) return E('Remote Desktop: An authentication error has occurred.\nThe trust relationship between this workstation and the primary domain failed.\n(Remote computer: ' + tm.name + ')'); return origRdp(env, t); };

/* ---------- scheduled tasks ---------- */
function taskOf(m, n) { return (m.schedTasks || []).find(t => !t.deleted && (lc(t.name) === lc(n) || lc(t.path + t.name) === lc(n) || lc(t.name).endsWith(lc(n)))); }
const tUser = t => (/\\/.test(t.user) ? t.user : NB + '\\' + t.user);
reg('Get-ScheduledTask', c => {
  const m = c.m, n = c.a.named.taskname || c.a.pos[0]; act(c.env, 'tasks', m.name);
  const base = [{ path: '\\Microsoft\\Windows\\Defrag\\', name: 'ScheduledDefrag', state: 'Ready', user: 'SYSTEM' }, { path: '\\', name: 'MicrosoftEdgeUpdateTaskMachineCore', state: 'Ready', user: 'SYSTEM' }];
  const all = base.concat((m.schedTasks || []).filter(t => !t.deleted));
  if (n) { const t = taskOf(m, n); if (!t) return E('Get-ScheduledTask : No MSFT_ScheduledTask objects found with property \'TaskName\' equal to \'' + n + '\'.'); act(c.env, 'task', t.name, { on: m.name }); return '\n' + kv([['TaskPath', t.path], ['TaskName', t.name], ['State', t.state], ['Author', t.author || tUser(t)], ['Description', t.desc || ''], ['Triggers', t.trigger], ['Actions', t.action], ['Principal.UserId', tUser(t)], ['Principal.LogonType', 'Password']]); }
  return tbl(['TaskPath', 'TaskName', 'State'], all.map(t => [t.path, t.name, t.state]));
});
reg('Get-ScheduledTaskInfo', c => { const m = c.m, n = c.a.named.taskname || c.a.pos[0]; const t = n && taskOf(m, n); if (!t) return E('Get-ScheduledTaskInfo : The system cannot find the file specified. (task ' + (n || '?') + ')'); act(c.env, 'taskinfo', t.name, { on: m.name }); return '\n' + kv([['LastRunTime', '05/12/2026 10:3' + (c.env.tick % 10) + ':00'], ['LastTaskResult', t.result === '0x8007052E' ? '2147943726' : '0'], ['NextRunTime', t.state === 'Disabled' ? '' : '05/12/2026 11:00:00'], ['NumberOfMissedRuns', '0'], ['TaskName', t.name], ['TaskPath', t.path]]) + (t.result === '0x8007052E' ? '\n\n(2147943726 = 0x8007052E: Logon failure: unknown user name or bad password.)' : ''); });
function setTask(c, t, user, pwd) {
  const env = c.env; const u = S.getU(env, user); if (!u) return E('The user name or password is incorrect. (0x8007052E) (' + user + ' not found)');
  if (pwd !== u.pwd) return E('Set-ScheduledTask : The user name or password is incorrect. (0x8007052E)');
  t.user = u.sam; t.pwd = pwd; act(env, 'taskuser', t.name, { user: u.sam, on: c.m.name }); return '';
}
reg('Set-ScheduledTask', c => { const t = taskOf(c.m, c.a.named.taskname || c.a.pos[0]); if (!t) return E('Set-ScheduledTask : The system cannot find the file specified.'); const u = c.a.named.user, p = c.a.named.password; if (!u || !p) return E('Usage: Set-ScheduledTask -TaskName "<name>" -User "KARAKHOUSE\\<account>" -Password "<password>"'); return setTask(c, t, u, p); });
reg('Disable-ScheduledTask Enable-ScheduledTask', c => { const t = taskOf(c.m, c.a.named.taskname || c.a.pos[0]); if (!t) return E(c.t[0] + ' : The system cannot find the file specified.'); const on = /^enable/i.test(c.t[0]); t.state = on ? 'Ready' : 'Disabled'; act(c.env, on ? 'taskenable' : 'taskdisable', t.name, { on: c.m.name }); return tbl(['TaskPath', 'TaskName', 'State'], [[t.path, t.name, t.state]]); });
reg('Unregister-ScheduledTask', c => { const t = taskOf(c.m, c.a.named.taskname || c.a.pos[0]); if (!t) return E('Unregister-ScheduledTask : The system cannot find the file specified.'); t.deleted = true; act(c.env, 'taskdelete', t.name, { on: c.m.name }); return ''; });
reg('schtasks schtasks.exe', c => {
  const m = c.m, raw = c.raw, tn = (/\/tn\s+(?:"([^"]+)"|(\S+))/i.exec(raw) || []); const name = tn[1] || tn[2];
  if (/\/query/i.test(raw)) {
    act(c.env, 'tasks', m.name); const list = (m.schedTasks || []).filter(t => !t.deleted && (!name || taskOf(m, name) === t));
    if (/\/v/i.test(raw) || /list/i.test(raw)) return list.map(t => kv([['HostName', m.name], ['TaskName', t.path + t.name], ['Next Run Time', t.state === 'Disabled' ? 'N/A' : '05/12/2026 11:00:00'], ['Status', t.state], ['Last Run Time', '05/12/2026 10:30:00'], ['Last Result', t.result === '0x8007052E' ? '-2147023570' : '0'], ['Author', t.author || tUser(t)], ['Task To Run', t.action], ['Run As User', tUser(t)], ['Schedule Type', t.trigger]])).join('\n\n') || 'INFO: There are no scheduled tasks presently available at your access level.';
    return '\nFolder: \\\nTaskName                                 Next Run Time          Status\n======================================== ====================== ===============\n' + list.map(t => (t.path + t.name).padEnd(41) + (t.state === 'Disabled' ? 'N/A' : '05/12/2026 11:00:00').padEnd(23) + t.state).join('\n');
  }
  const t = name && taskOf(m, name); if (!t) return E('ERROR: The system cannot find the file specified. (Use schtasks /query to list tasks.)');
  if (/\/delete/i.test(raw)) { t.deleted = true; act(c.env, 'taskdelete', t.name, { on: m.name }); return 'SUCCESS: The scheduled task "' + t.name + '" was successfully deleted.'; }
  if (/\/change/i.test(raw)) {
    if (/\/disable/i.test(raw)) { t.state = 'Disabled'; act(c.env, 'taskdisable', t.name, { on: m.name }); return 'SUCCESS: The parameters of scheduled task "' + t.name + '" have been changed.'; }
    if (/\/enable/i.test(raw)) { t.state = 'Ready'; act(c.env, 'taskenable', t.name, { on: m.name }); return 'SUCCESS: The parameters of scheduled task "' + t.name + '" have been changed.'; }
    const ru = (/\/ru\s+(?:"([^"]+)"|(\S+))/i.exec(raw) || []), rp = (/\/rp\s+(?:"([^"]+)"|(\S+))/i.exec(raw) || []);
    if (ru[0]) { const r = setTask(c, t, ru[1] || ru[2], rp[1] || rp[2] || ''); if (r && r.e) return E('ERROR: The user name or password is incorrect.'); return 'SUCCESS: The parameters of scheduled task "' + t.name + '" have been changed.'; }
  }
  return E('Usage: schtasks /query /fo LIST /v | /change /tn "<name>" /ru KARAKHOUSE\\<account> /rp <password> | /change /tn "<name>" /disable | /delete /tn "<name>" /f');
});

/* ---------- help and tab completion ---------- */
S.commandNames.push('repadmin', 'dcdiag', 'netdom', 'nltest', 'ntdsutil', 'dfsrmig', 'dfsrdiag', 'wmic', 'Get-ADDomainController', 'Get-ADDomain', 'Get-ADForest', 'Get-ADReplicationFailure', 'Get-ADReplicationPartnerMetadata',
  'Move-ADDirectoryServerOperationMasterRole', 'Install-ADDSDomainController', 'Uninstall-ADDSDomainController', 'Test-ComputerSecureChannel', 'Reset-ComputerMachinePassword', 'Add-Computer', 'Remove-Computer', 'Get-ADObject', 'Set-ADObject',
  'Get-ScheduledTask', 'Get-ScheduledTaskInfo', 'Set-ScheduledTask', 'Disable-ScheduledTask', 'Enable-ScheduledTask', 'Unregister-ScheduledTask', 'schtasks', 'Get-SmbShare', 'set');
const origHelp = C.help;
reg('help ? Get-Help man', c => origHelp(c) + `
DOMAIN CTRL   repadmin /replsummary | /showrepl [DC|*] | /syncall [DC] /AdeP | /options <DC> [-]DISABLE_INBOUND_REPL
              dcdiag [/s:<DC>] [/e] [/q] [/test:dns]    netdom query fsmo | query dc    nltest /dsgetdc:karakhouse.local | /sc_query:karakhouse.local | /dsregdns
              Get-ADDomainController -Filter * | -Discover    Get-ADDomain    Get-ADForest    Get-ADReplicationFailure *
              Move-ADDirectoryServerOperationMasterRole -Identity <DC> -OperationMasterRole PDCEmulator,RIDMaster,... [-Force]
              ntdsutil roles connections "connect to server <DC>" q "transfer pdc" q q    ntdsutil "metadata cleanup" ... "remove selected server <DC>" q q
              Install-ADDSDomainController -DomainName karakhouse.local -SiteName <site> -InstallDns    Uninstall-ADDSDomainController [-ForceRemoval]
              Test-ComputerSecureChannel [-Repair]    Reset-ComputerMachinePassword    echo %logonserver%
TIME          w32tm /query /status | /source | /configuration | /peers   w32tm /config /manualpeerlist:"<peers>" /syncfromflags:manual /reliable:yes /update
              w32tm /resync [/rediscover]    w32tm /stripchart /computer:<target> /samples:3 /dataonly    w32tm /monitor
SYSVOL/DFSR   net share    dfsrmig /getglobalstate    dfsrdiag pollad    dfsrdiag backlog ...    Get-WinEvent -LogName "DFS Replication"
              wmic /namespace:\\\\root\\microsoftdfs path dfsrreplicatedfolderinfo get replicatedfoldername,state
              Get-ADObject / Set-ADObject "CN=SYSVOL Subscription,..." (msDFSR-Enabled)
DNS (DC)      nslookup -type=srv _ldap._tcp.dc._msdcs.karakhouse.local    Get-DnsServerResourceRecord -ZoneName _msdcs.karakhouse.local -RRType SRV
TASKS         Get-ScheduledTask [-TaskName <n>]   Get-ScheduledTaskInfo <n>   schtasks /query /fo LIST /v   Set-ScheduledTask / Disable-ScheduledTask`);

/* ---------- IT docs: branch DCs and extra HQ DCs appear in the asset list ---------- */
const origSnap = S.snapDocs;
S.snapDocs = function (env, sc) {
  origSnap(env, sc);
  if (!env.dc || !env.docs) return;
  Object.keys(env.dc.dcs).forEach(n => { const m = dcM(env, n); if (!m || !m.ip) return; const a = env.docs.assets.find(x => x.name === n); const role = 'Domain controller, DNS and global catalog for the ' + env.dc.dcs[n].site + ' AD site' + (/^HQ-DC0[12]$/.test(n) ? ', DHCP for Head Office' : '') + (m.os && /2016/.test(m.os) ? ' (Windows Server 2016)' : '');
    if (a) a.role = role; else env.docs.assets.push({ name: n, ip: m.ip, role }); });
  const ipn = s => s.split('.').reduce((x, y) => x * 256 + (+y), 0); env.docs.assets.sort((a, b) => ipn(a.ip) - ipn(b.ip));
};
})();
