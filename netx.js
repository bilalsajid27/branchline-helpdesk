/* Branchline Help Desk: TCP/IP, DNS and DHCP details used by the networking tickets.
   - DHCP reservations and scope options (003 Router, 006 DNS) that clients really receive when they renew
   - IP address conflicts (two devices with one address: the newcomer loses)
   - the Windows DNS client cache: a PC keeps using an old answer until the TTL runs out or you flush it (nslookup asks the server directly) */
(function () {
'use strict';
const S = window.SIM, lc = S.lc, E = S.E, reg = S.reg, act = S.act, tbl = S.tbl;
const net3 = ip => String(ip || '').split('.').slice(0, 3).join('.');
S.scopeOpts = sc => { if (!sc.opt) sc.opt = { router: net3(sc.start) + '.1', dns: ['10.0.0.10', '10.0.0.11'], domain: S.DOMAIN }; if (!sc.resv) sc.resv = [{ ip: net3(sc.start) + '.60', mac: '00-1B-82-11-60-0A', name: 'Receipt printer' }]; return sc; };
const srvScope = c => { const sv = c.m.services.DHCPServer; if (!sv || !c.m.scope) return E('The DHCP Server role is not installed on ' + c.m.name + '. Connect to the branch server that runs DHCP.'); if (sv.status !== 'Running') return E('Failed to get the DHCP scope information. The RPC server is unavailable.'); return S.scopeOpts(c.m.scope); };
reg('Get-DhcpServerv4Reservation', c => { const sc = srvScope(c); if (sc.e !== undefined) return sc; act(c.env, 'dhcpresv', c.m.name); return tbl(['IPAddress', 'ScopeId', 'ClientId', 'Name', 'Type'], sc.resv.map(r => [r.ip, sc.id, r.mac, r.name, 'Dhcp'])); });
reg('Add-DhcpServerv4Reservation', c => {
  const sc = srvScope(c); if (sc.e !== undefined) return sc; const n = c.a.named; const ip = n.ipaddress, mac = String(n.clientid || '').toUpperCase().replace(/[:.]/g, '-');
  if (!S.isIp(ip || '') || !/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/.test(mac)) return E('Usage: Add-DhcpServerv4Reservation -ScopeId ' + sc.id + ' -IPAddress <ip> -ClientId <MAC e.g. 00-1B-82-4C-9A-11> -Name "Label printer"');
  if (net3(ip) !== net3(sc.start)) return E('Add-DhcpServerv4Reservation : ' + ip + ' is not in scope ' + sc.id + '.');
  if (sc.resv.some(r => r.ip === ip)) return E('Add-DhcpServerv4Reservation : Failed to add reservation ' + ip + ': the address is already reserved.');
  if (sc.resv.some(r => r.mac === mac)) return E('Add-DhcpServerv4Reservation : A reservation already exists for client ' + mac + '.');
  const lease = sc.leases.find(l => l.ip === ip && lc(l.mac) !== lc(mac)); if (lease) return E('Add-DhcpServerv4Reservation : ' + ip + ' is leased to another client (' + lease.host + '). Choose a free address or remove that lease first.');
  sc.resv.push({ ip, mac, name: n.name || 'Reservation' }); act(c.env, 'dhcpaddresv', c.m.name, { ip, mac }); return '';
});
reg('Remove-DhcpServerv4Reservation', c => { const sc = srvScope(c); if (sc.e !== undefined) return sc; const ip = c.a.named.ipaddress; const b = sc.resv.length; sc.resv = sc.resv.filter(r => r.ip !== ip); if (b === sc.resv.length) return E('Remove-DhcpServerv4Reservation : no reservation for ' + ip); act(c.env, 'dhcprmresv', c.m.name, { ip }); return ''; });
reg('Get-DhcpServerv4OptionValue', c => { const sc = srvScope(c); if (sc.e !== undefined) return sc; act(c.env, 'dhcpopts', c.m.name); return tbl(['OptionId', 'Name', 'Type', 'Value'], [[3, 'Router', 'IPv4Address', '{' + sc.opt.router + '}'], [6, 'DNS Servers', 'IPv4Address', '{' + sc.opt.dns.join(', ') + '}'], [15, 'DNS Domain Name', 'String', '{' + sc.opt.domain + '}'], [51, 'Lease', 'DWord', '{' + sc.lease + '}']]); });
reg('Set-DhcpServerv4OptionValue', c => {
  const sc = srvScope(c); if (sc.e !== undefined) return sc; const n = c.a.named;
  if (!n.router && !n.dnsserver) return E('Usage: Set-DhcpServerv4OptionValue -ScopeId ' + sc.id + ' -Router <gateway ip>   |   -DnsServer 10.0.0.10,10.0.0.11');
  if (n.router) { if (!S.isIp(n.router)) return E('Set-DhcpServerv4OptionValue : invalid router address'); sc.opt.router = n.router; }
  if (n.dnsserver) { const l = String(n.dnsserver).split(','); if (!l.every(S.isIp)) return E('Set-DhcpServerv4OptionValue : invalid DNS server'); sc.opt.dns = l; }
  act(c.env, 'dhcpsetopt', c.m.name, { router: n.router, dns: n.dnsserver }); return '';
});
/* clients get the scope's options and their reservation when they renew */
const baseRenew = S.dhcpRenew;
S.dhcpRenew = function (env, m) {
  const net = net3(m.leaseIp || m.ip); const names = env.dhcpScopes[net] || [];
  const srv = names.map(n => env.machines[n]).find(x => x && x.up && x.services.DHCPServer && x.services.DHCPServer.status === 'Running' && x.scope);
  if (srv) { const sc = S.scopeOpts(srv.scope); const r = sc.resv.find(x => lc(x.mac) === lc(m.mac)); if (r) { sc.leases = sc.leases.filter(l => l.host !== m.name); sc.leases.push({ ip: r.ip, host: m.name, mac: m.mac, exp: 'Reservation (active)', kind: 'Reservation' }); m.leaseIp = r.ip; } }
  const ok = baseRenew(env, m);
  if (ok && srv) { const sc = srv.scope; m.gw = sc.opt.router; if (!m.dnsManual) m.dns = sc.opt.dns.slice(); m.ipConflict = false; }
  return ok;
};
/* IP conflicts */
const baseSetIp = S.setIp;
S.setIp = function (env, m, ip) {
  const other = ip && env.hosts[ip] && env.hosts[ip] !== m ? env.hosts[ip] : null;
  if (other && other.up !== false) { m.ip = ip; m.ipConflict = other.name || ip; act(env, 'ipconflict', m.name, { ip }); return; }
  m.ipConflict = false; return baseSetIp(env, m, ip);
};
const baseReach = S.reach;
S.reach = function (env, m, ip) { if (m && m.ipConflict && ip !== '127.0.0.1') return { ok: false, r: 'noip' }; return baseReach(env, m, ip); };
/* DNS client cache */
const baseResolve = S.resolve;
S.resolve = function (env, m, name, opts) {
  if (m && m.dnsCache && !S.isIp(name) && !(opts && opts.server)) { const n = lc(name).replace(/\.$/, ''); const k = n.includes('.') ? n : n + '.' + S.DOMAIN; if (m.dnsCache[k]) return { ok: true, ip: m.dnsCache[k], src: 'cache' }; }
  return baseResolve(env, m, name, opts);
};
const baseIpconfig = S.C.ipconfig;
reg('ipconfig', c => {
  const sw = lc(c.a.pos[0] || '');
  if (sw === '/flushdns') { c.m.dnsCache = {}; }
  if (sw === '/displaydns') { const k = Object.keys(c.m.dnsCache || {}); if (k.length) return 'Windows IP Configuration\n\n' + k.map(x => '    ' + x + '\n    ----------------------------------------\n    Record Name . . . . . : ' + x + '\n    Record Type . . . . . : 1\n    Time To Live  . . . . : ' + (c.m.dnsTtl || 84211) + '\n    Data Length . . . . . : 4\n    Section . . . . . . . : Answer\n    A (Host) Record . . . : ' + c.m.dnsCache[x] + '\n').join('\n'); }
  return baseIpconfig(c);
});
reg('Clear-DnsClientCache', c => { c.m.dnsCache = {}; act(c.env, 'flushdns', c.m.name); return ''; });
reg('Get-DnsClientCache', c => { const k = Object.keys(c.m.dnsCache || {}); act(c.env, 'displaydns', c.m.name); return k.length ? tbl(['Entry', 'RecordName', 'Type', 'Status', 'TimeToLive', 'Data'], k.map(x => [x, x, 'A', 'Success', c.m.dnsTtl || 84211, c.m.dnsCache[x]])) : ''; });
S.commandNames.push('Get-DhcpServerv4Reservation', 'Add-DhcpServerv4Reservation', 'Remove-DhcpServerv4Reservation', 'Get-DhcpServerv4OptionValue', 'Set-DhcpServerv4OptionValue', 'Clear-DnsClientCache', 'Get-DnsClientCache');
})();
