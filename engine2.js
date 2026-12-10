/* Branchline Help Desk: engine extensions (static IP, Defender, firewall, DHCP server, DNS server, account expiry, users). */
(function () {
'use strict';
const S = window.SIM, reg = S.reg, C = S.C, E = S.E, lc = S.lc, kv = S.kv, tbl = S.tbl, act = S.act;

/* ---------- extra users ---------- */
S.addUser = function (env, sam, name, city, title, groups, extra) {
  const dn = S.userDn(name, city, title);
  const u = Object.assign({ sam, name, title, dept: S.deptFor(city, title), dn, enabled: true, locked: false, bad: 0,
    pwdExpired: false, pwdLast: '14/10/2026 09:02', lastLogon: '05/12/2026 08:55', lastBad: '', mustChange: false, neverExpires: false, pwd: 'Welcome#2026', mail: sam + '@karakhouse.example', expires: '' }, extra || {});
  env.ad.users[lc(sam)] = u;
  ['Domain Users', ...(groups || [])].forEach(g => { const G = env.ad.groups[lc(g)]; if (G && !G.members.includes(sam)) G.members.push(sam); });
  env.erp.users[lc(sam)] = { status: 'Active', fails: 0, last: '05/12/2026 08:50' };
  return u;
};
S.ensureUser = (env, sam, name, city, title, groups, extra) => env.ad.users[lc(sam)] || S.addUser(env, sam, name, city, title, groups, extra);

/* ---------- static IP ---------- */
const origNetsh = C.netsh;
reg('netsh', c => {
  const raw = lc(c.raw), m = c.m;
  if (/set address/.test(raw)) {
    if (/\bdhcp\b/.test(raw)) { m.dhcp = true; act(c.env, 'ipdhcp', m.name); const ok = S.dhcpRenew(c.env, m); return ok ? 'Ok.' : E('Ok. (DHCP enabled, but no DHCP server answered yet.)'); }
    const ips = c.t.filter(S.isIp).concat((raw.match(/(?:address|mask|gateway)=(\d+\.\d+\.\d+\.\d+)/g) || []).map(x => x.split('=')[1]));
    if (ips.length < 2) return E('Usage: netsh interface ip set address "Ethernet" static <ip> <mask> <gateway>   |   netsh interface ip set address "Ethernet" dhcp');
    S.setStatic(c.env, m, ips[0], ips[1], ips[2] || '');
    return 'Ok.';
  }
  return origNetsh(c);
});
S.setStatic = function (env, m, ip, mask, gw) {
  if (Object.values(env.hosts).some(h => h !== m && h.ip === ip)) { S.ev(m, 'System', { type: 'Error', source: 'Tcpip', id: 4199, msg: 'The system detected an address conflict for IP address ' + ip + ' with the system having network hardware address ' + S.macFor(ip) + '. Network operations on this system may be disrupted as a result.' }); act(env, 'ipconflict', m.name, { ip }); }
  m.dhcp = false; S.setIp(env, m, ip); m.mask = mask || '255.255.255.0'; m.gw = gw || ''; act(env, 'ipstatic', m.name, { ip, gw });
};

/* ---------- Defender ---------- */
const av = m => m.av || (m.av = { rt: true, threats: [], scanned: false, sig: '05/12/2026 06:00' });
reg('Get-MpComputerStatus', c => { const a = av(c.m); act(c.env, 'avstatus', c.m.name); return '\n' + kv([['AMServiceEnabled', 'True'], ['AntivirusEnabled', 'True'], ['RealTimeProtectionEnabled', a.rt ? 'True' : 'False'], ['AntivirusSignatureLastUpdated', a.sig], ['QuickScanAge', a.scanned ? '0' : '3'], ['Threats detected (active)', a.threats.filter(t => t.status === 'Active' && (t.found || a.rt)).length]]); });
reg('Set-MpPreference', c => {
  const v = c.a.named.disablerealtimemonitoring; if (v === undefined) return E('Usage: Set-MpPreference -DisableRealtimeMonitoring $false');
  av(c.m).rt = !/^\$?true$/i.test(String(v)); act(c.env, 'avrt', c.m.name, { on: av(c.m).rt }); return '';
});
reg('Start-MpScan', c => {
  const a = av(c.m), full = /full/i.test(c.a.named.scantype || '');
  a.scanned = true; let n = 0;
  a.threats.forEach(t => { if (t.status === 'Active' && (full || !t.deep)) { t.found = true; n++; } });
  act(c.env, 'avscan', c.m.name, { full });
  const deep = a.threats.some(t => t.status === 'Active' && t.deep && !t.found);
  return (full ? 'Full' : 'Quick') + ' scan complete. ' + (n ? n + ' threat(s) found. Run Get-MpThreatDetection for details, then Remove-MpThreat.' : 'No threats found.' + (deep ? ' (A quick scan only checks common locations. Try -ScanType FullScan.)' : ''));
});
reg('Get-MpThreatDetection Get-MpThreat', c => {
  const a = av(c.m); const l = a.threats.filter(t => t.found || (a.rt && t.status !== 'Active'));
  act(c.env, 'avthreats', c.m.name);
  return l.length ? l.map(t => kv([['ThreatName', t.name], ['Resources', t.path], ['Process', t.proc || '-'], ['Severity', t.sev || 'Severe'], ['Status', t.status === 'Active' ? 'Active (not remediated)' : 'Removed']])).join('\n\n') : '(no threats detected)';
});
reg('Remove-MpThreat', c => {
  const a = av(c.m); const l = a.threats.filter(t => t.found && t.status === 'Active');
  if (!l.length) return E('Remove-MpThreat : No active detected threats. Run Start-MpScan first.');
  const busy = l.find(t => t.proc && c.m.procs.some(p => lc(p.name) === lc(t.proc)));
  if (busy) return E('Remove-MpThreat : Remediation failed for ' + busy.name + ': the file is in use by running process ' + busy.proc + '. End that process first.');
  l.forEach(t => { t.status = 'Removed'; }); act(c.env, 'avremove', c.m.name, { n: l.length });
  return 'Removed ' + l.length + ' threat(s) and quarantined the files.';
});

/* ---------- firewall ---------- */
const fw = m => m.fw || (m.fw = []);
reg('New-NetFirewallRule', c => {
  const n = c.a.named; const ra = n.remoteaddress, name = n.displayname || n.name;
  if (!name || !ra || !S.isIp(ra)) return E('Usage: New-NetFirewallRule -DisplayName "Block 10.60.1.34" -Direction Inbound -RemoteAddress 10.60.1.34 -Action Block');
  const r = { name, dir: n.direction || 'Inbound', remote: ra, action: n.action || 'Allow' }; fw(c.m).push(r);
  act(c.env, 'fwrule', c.m.name, { remote: ra, action: lc(r.action) });
  return '\n' + kv([['Name', '{' + S.macFor(name).replace(/-/g, '') + '}'], ['DisplayName', name], ['Enabled', 'True'], ['Direction', r.dir], ['Action', r.action], ['RemoteAddress', ra]]);
});
reg('Get-NetFirewallRule', c => { act(c.env, 'fwlist', c.m.name); const l = [{ name: 'Remote Desktop - User Mode (TCP-In)', dir: 'Inbound', remote: 'Any', action: 'Allow' }, { name: 'Windows Remote Management (HTTP-In)', dir: 'Inbound', remote: 'Any', action: 'Allow' }].concat(fw(c.m)); return tbl(['DisplayName', 'Direction', 'RemoteAddress', 'Action'], l.map(r => [r.name, r.dir, r.remote, r.action])); });
reg('Remove-NetFirewallRule', c => { const n = c.a.named.displayname || c.a.pos[0]; const before = fw(c.m).length; c.m.fw = fw(c.m).filter(r => lc(r.name) !== lc(n)); if (c.m.fw.length === before) return E('Remove-NetFirewallRule : No rule named "' + n + '".'); act(c.env, 'fwremove', c.m.name); return ''; });
S.blocked = (m, ip) => fw(m).some(r => r.remote === ip && lc(r.action) === 'block' && lc(r.dir) === 'inbound');

/* ---------- DHCP server ---------- */
const oct = ip => +String(ip).split('.')[3];
S.scopeFree = sc => (oct(sc.end) - oct(sc.start) + 1) - sc.leases.length;
function dhcpSrv(c) {
  const s = c.m.services.DHCPServer;
  if (!s || !c.m.scope) return E('The DHCP Server role is not installed on ' + c.m.name + '. Connect to the branch server that runs DHCP.');
  if (s.status !== 'Running') return E('Failed to get the DHCP scope information. The RPC server is unavailable. (The DHCP Server service is not running.)');
  return null;
}
reg('Get-DhcpServerv4Scope', c => { const e = dhcpSrv(c); if (e) return e; const sc = c.m.scope; act(c.env, 'dhcpscope', c.m.name); return tbl(['ScopeId', 'SubnetMask', 'Name', 'State', 'StartRange', 'EndRange', 'LeaseDuration'], [[sc.id, '255.255.255.0', sc.name, 'Active', sc.start, sc.end, sc.lease]]); });
reg('Get-DhcpServerv4ScopeStatistics', c => { const e = dhcpSrv(c); if (e) return e; const sc = c.m.scope, size = oct(sc.end) - oct(sc.start) + 1; act(c.env, 'dhcpstats', c.m.name); return tbl(['ScopeId', 'Free', 'InUse', 'PercentageInUse', 'Reserved'], [[sc.id, Math.max(0, S.scopeFree(sc)), sc.leases.length, Math.round(sc.leases.length / size * 100), 0]]); });
reg('Get-DhcpServerv4Lease', c => {
  const e = dhcpSrv(c); if (e) return e; const sc = c.m.scope; act(c.env, 'dhcpleases', c.m.name);
  return tbl(['IPAddress', 'ScopeId', 'ClientId', 'HostName', 'AddressState', 'LeaseExpiryTime'], sc.leases.map(l => [l.ip, sc.id, l.mac, l.host, l.kind || 'Active', l.exp]));
});
reg('Remove-DhcpServerv4Lease', c => {
  const e = dhcpSrv(c); if (e) return e; const sc = c.m.scope, n = c.a.named;
  let rm;
  if (n.ipaddress) rm = sc.leases.filter(l => String(n.ipaddress).split(',').includes(l.ip));
  else if (n.hostname) { const re = S.wild(n.hostname); rm = sc.leases.filter(l => re.test(l.host)); }
  else rm = sc.leases.slice();
  if (!rm.length) return E('Remove-DhcpServerv4Lease : No matching lease found.');
  sc.leases = sc.leases.filter(l => !rm.includes(l)); act(c.env, 'dhcpremove', c.m.name, { n: rm.length, legit: rm.filter(l => !l.rogue).length });
  return 'Removed ' + rm.length + ' lease(s). ' + S.scopeFree(sc) + ' addresses are now free.';
});
reg('Set-DhcpServerv4Scope', c => {
  const e = dhcpSrv(c); if (e) return e; const sc = c.m.scope, n = c.a.named;
  if (n.leaseduration) { sc.lease = String(n.leaseduration); act(c.env, 'dhcplease', c.m.name, { v: sc.lease }); }
  if (n.endrange && S.isIp(n.endrange)) { sc.end = n.endrange; act(c.env, 'dhcpend', c.m.name, { v: sc.end }); }
  if (!n.leaseduration && !n.endrange) return E('Usage: Set-DhcpServerv4Scope -ScopeId <id> -LeaseDuration 1.00:00:00  |  -EndRange <ip>');
  return '';
});

/* ---------- DNS server ---------- */
const ZONE = 'karakhouse.local';
function dnsSrv(c) {
  const dc = c.env.machines['HQ-DC01'];
  if (!dc.services.DNS || dc.services.DNS.status !== 'Running') return E('Failed to enumerate records: the DNS server HQ-DC01 is not responding (DNS Server service is not running).');
  return null;
}
S.zoneRecords = env => Object.keys(env.dns).filter(k => k.endsWith('.' + ZONE)).sort().map(k => ({ name: k.slice(0, -(ZONE.length + 1)), ip: env.dns[k] }));
reg('Get-DnsServerResourceRecord', c => {
  const e = dnsSrv(c); if (e) return e; const n = lc(c.a.named.name || '');
  const l = S.zoneRecords(c.env).filter(r => !n || r.name === n); act(c.env, 'dnsrecords', n);
  return l.length ? tbl(['HostName', 'RecordType', 'Timestamp', 'RecordData'], l.map(r => [r.name, 'A', '0', r.ip])) : '(no records match)';
});
reg('Add-DnsServerResourceRecordA', c => {
  const e = dnsSrv(c); if (e) return e; const n = lc(c.a.named.name || ''), ip = c.a.named.ipv4address;
  if (!n || !S.isIp(ip)) return E('Usage: Add-DnsServerResourceRecordA -ZoneName karakhouse.local -Name erpdb -IPv4Address 10.0.0.45');
  if (c.env.dns[n + '.' + ZONE]) return E('Add-DnsServerResourceRecordA : Failed to create resource record ' + n + ' in zone ' + ZONE + ': the record already exists. Remove the old one first.');
  c.env.dns[n + '.' + ZONE] = ip; act(c.env, 'dnsadd', n, { ip }); return '';
});
reg('Remove-DnsServerResourceRecord', c => {
  const e = dnsSrv(c); if (e) return e; const n = lc(c.a.named.name || '');
  if (!c.env.dns[n + '.' + ZONE]) return E('Remove-DnsServerResourceRecord : Failed to find record ' + n + ' in zone ' + ZONE + '.');
  delete c.env.dns[n + '.' + ZONE]; act(c.env, 'dnsremove', n); return '';
});

/* ---------- account expiry ---------- */
const toNum = d => { const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(d || ''); return m ? +m[3] * 10000 + +m[2] * 100 + +m[1] : 0; };
reg('Set-ADAccountExpiration', c => {
  const id = c.a.named.identity || c.a.pos[0]; const u = S.getU(c.env, id); if (!u) return E("Set-ADAccountExpiration : Cannot find an object with identity: '" + id + "'.");
  const d = c.a.named.datetime || c.a.pos[1]; if (!toNum(d)) return E('Usage: Set-ADAccountExpiration <user> -DateTime "31/03/2027"   (or Clear-ADAccountExpiration <user>)');
  u.expires = d; u.expired = toNum(d) <= 20261205; act(c.env, 'expiry', u.sam, { v: d }); return '';
});
reg('Clear-ADAccountExpiration', c => { const id = c.a.named.identity || c.a.pos[0]; const u = S.getU(c.env, id); if (!u) return E("Clear-ADAccountExpiration : Cannot find '" + id + "'."); u.expires = ''; u.expired = false; act(c.env, 'expiry', u.sam, { v: 'never' }); return ''; });
const origGetU = C['get-aduser'];
reg('Get-ADUser', c => {
  const r = origGetU(c);
  if (typeof r === 'string' && c.a.named.properties) { const u = S.getU(c.env, c.a.named.identity || c.a.pos[0]); if (u) return r + '\nAccountExpirationDate   : ' + (u.expires ? u.expires + (u.expired ? '  (EXPIRED)' : '') : '(never)'); }
  return r;
});

/* ---------- help ---------- */
const origHelp = C.help;
reg('help ? Get-Help man', c => origHelp(c) + `

MORE          netsh interface ip set address "Ethernet" static <ip> <mask> <gateway>  |  ... set address "Ethernet" dhcp
              Set-ADAccountExpiration <user> -DateTime "31/03/2027"    Clear-ADAccountExpiration <user>
DEFENDER      Get-MpComputerStatus   Start-MpScan -ScanType QuickScan|FullScan   Get-MpThreatDetection   Remove-MpThreat
              Set-MpPreference -DisableRealtimeMonitoring $false
FIREWALL      Get-NetFirewallRule   New-NetFirewallRule -DisplayName "<name>" -Direction Inbound -RemoteAddress <ip> -Action Block
DHCP SERVER   Get-DhcpServerv4Scope   Get-DhcpServerv4ScopeStatistics   Get-DhcpServerv4Lease -ScopeId <id>
              Remove-DhcpServerv4Lease -ScopeId <id> -IPAddress <ip>   (or -HostName "Android*")   Set-DhcpServerv4Scope -ScopeId <id> -LeaseDuration 1.00:00:00
DNS SERVER    Get-DnsServerResourceRecord -ZoneName karakhouse.local [-Name <host>]
              Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name <host> -RRType A -Force
              Add-DnsServerResourceRecordA -ZoneName karakhouse.local -Name <host> -IPv4Address <ip>

Most of this can also be done with the GUI tools on the desktop.`);
S.commandNames.push('Set-ADAccountExpiration', 'Clear-ADAccountExpiration', 'Get-MpComputerStatus', 'Set-MpPreference', 'Start-MpScan', 'Get-MpThreatDetection', 'Remove-MpThreat', 'New-NetFirewallRule', 'Get-NetFirewallRule', 'Remove-NetFirewallRule',
  'Get-DhcpServerv4Scope', 'Get-DhcpServerv4ScopeStatistics', 'Get-DhcpServerv4Lease', 'Remove-DhcpServerv4Lease', 'Set-DhcpServerv4Scope', 'Get-DnsServerResourceRecord', 'Add-DnsServerResourceRecordA', 'Remove-DnsServerResourceRecord');
})();
