/* Branchline Help Desk: network devices (routers, switches, access points), SSH CLI, ERP extras. */
(function () {
'use strict';
const S = window.SIM, reg = S.reg, C = S.C, E = S.E, lc = S.lc, kv = S.kv, tbl = S.tbl, act = S.act;
const CODE_OF = {}; Object.keys(S.NETS).forEach(k => { CODE_OF[S.NETS[k]] = k; });
const s24 = S.s24;
const inNet = (ip, net, mask) => { const a = ip.split('.').map(Number), b = net.split('.').map(Number), m = mask.split('.').map(Number); return a.every((x, i) => (x & m[i]) === (b[i] & m[i])); };

/* ---------- devices ---------- */
const devs = env => env.devices || (env.devices = {});
S.router = function (env, code, opt) {
  opt = opt || {}; const net = S.NETS[code], name = code + '-RTR01';
  if (devs(env)[name]) return devs(env)[name];
  const w1 = opt.w1 || '39.40.' + (10 + Object.keys(S.NETS).indexOf(code)) + '.2', w1gw = w1.replace(/\.2$/, '.1');
  const w2 = '192.0.2.' + (4 * (Object.keys(S.NETS).indexOf(code) + 1) + 2), w2gw = w2.replace(/\.(\d+)$/, (x, n) => '.' + (n - 1));
  const d = { type: 'router', name, model: 'KR-4300 branch router', code, ifs: {
    'Gi0/0': { desc: 'WAN1 - PTCL fibre (primary)', ip: w1, mask: '255.255.255.252', admin: true, link: true },
    'Gi0/1': { desc: 'WAN2 - Jazz 4G (backup)', ip: w2, mask: '255.255.255.252', admin: true, link: true },
    'Gi0/2': { desc: 'LAN - branch switch', ip: net + '.1', mask: '255.255.255.0', admin: true, link: true } },
    routes: [{ dst: '0.0.0.0', mask: '0.0.0.0', nh: w1gw, ad: 1 }], w1gw, w2gw, acls: {}, aclOut: {}, saved: true, log: [], dhcp: opt.dhcp || [] };
  devs(env)[name] = d;
  const h = env.hosts[net + '.1']; if (h) { h.name = name; h.dev = name; h.ports = [22, 80, 443]; env.dns[lc(name) + '.' + S.DOMAIN] = net + '.1'; }
  return d;
};
S.switch = function (env, code, ports) {
  const net = S.NETS[code], name = code + '-SW01';
  if (devs(env)[name]) return devs(env)[name];
  const P = {};
  for (let i = 1; i <= 12; i++) P['Gi0/' + i] = { desc: '', vlan: 1, mode: 'access', allowed: 'all', admin: true, err: false, sec: false, macs: [] };
  P['Gi0/12'].desc = 'Uplink to ' + code + '-RTR01'; P['Gi0/12'].mode = 'trunk';
  Object.assign(P['Gi0/1'], { desc: 'POS-01', vlan: 10, sec: true }); Object.assign(P['Gi0/2'], { desc: 'POS-02', vlan: 10, sec: true }); Object.assign(P['Gi0/3'], { desc: 'POS-03', vlan: 10, sec: true });
  Object.assign(P['Gi0/4'], { desc: 'BOH-01', vlan: 20 }); Object.assign(P['Gi0/5'], { desc: 'BOH-02', vlan: 20 }); Object.assign(P['Gi0/6'], { desc: 'Receipt printer', vlan: 10 });
  Object.assign(P['Gi0/7'], { desc: 'AP-01 dining', mode: 'trunk', allowed: '1,20,30' }); Object.assign(P['Gi0/10'], { desc: 'Server', vlan: 10 });
  if (ports) Object.keys(ports).forEach(k => Object.assign(P[k], ports[k]));
  const d = { type: 'switch', name, model: 'KS-2400 24-port switch', code, ports: P, vlans: { 1: 'default', 10: 'POS', 20: 'STAFF', 30: 'GUEST', 99: 'MGMT' }, saved: true, log: [] };
  devs(env)[name] = d;
  S.addHost(env, { ip: net + '.2', name, ports: [22, 80], dev: name });
  return d;
};
S.ap = function (env, code, n, o) {
  const name = code + '-AP0' + n; if (devs(env)[name]) return devs(env)[name];
  const d = Object.assign({ type: 'ap', name, model: 'KW-AC1200 ceiling AP', code, mgmt: { mode: 'static', ip: S.NETS[code] + '.' + (4 + n), gw: S.NETS[code] + '.1' }, admin: { user: 'admin', pw: 'K@rak-Net-2026!', def: false },
    ssids: [{ name: 'KH-Staff', sec: 'WPA2/WPA3-Personal', key: 'Staff#' + code + '-2026!', vlan: 20, iso: false, hidden: false, on: true }, { name: 'KH-Guest', sec: 'WPA2-Personal', key: 'chai-' + lc(code) + '-guest', vlan: 30, iso: true, hidden: false, on: true }],
    radio: { ch24: 6, ch5: 36, pw: 'High' }, saved: true, fw: '3.2.1', mac: S.macFor(name) }, o || {});
  devs(env)[name] = d;
  S.addHost(env, { ip: d.mgmt.ip, name, ports: [80, 443], dev: name });
  return d;
};
S.dev = (env, name) => devs(env)[name] || Object.values(devs(env)).find(d => lc(d.name) === lc(name));
S.devList = env => Object.values(devs(env));
S.macDot = m => { const x = lc(String(m)).replace(/[^0-9a-f]/g, ''); return x.slice(0, 4) + '.' + x.slice(4, 8) + '.' + x.slice(8, 12); };
/* a DHCP reservation for this MAC on the branch router (ip dhcp pool) or a branch DHCP server; returns the reserved IP */
S.reservedIp = function (env, code, mac) {
  const x = lc(mac).replace(/[^0-9a-f]/g, ''); const r = S.dev(env, code + '-RTR01');
  const p = r && Object.values(r.pools || {}).find(p => p.host && p.mac === x); if (p) return p.host;
  const srv = Object.values(env.machines).find(m => m.scope && m.name.startsWith(code + '-')); const sr = srv && (srv.scope.resv || []).find(v => lc(v.mac).replace(/[^0-9a-f]/g, '') === x);
  return sr ? sr.ip : '';
};
S.apMove = function (env, d, ip) {
  const old = env.hosts[d.mgmt.ip]; if (old && old.dev === d.name) delete env.hosts[d.mgmt.ip];
  d.mgmt.ip = ip; S.addHost(env, { ip, name: d.name, ports: [80, 443], dev: d.name });
};
S.wanOk = r => r.routes.some(rt => rt.dst === '0.0.0.0' && Object.values(r.ifs).some(i => i.admin && i.link && inNet(rt.nh, i.ip, i.mask)));
S.syncDevices = function (env) {
  Object.values(devs(env)).forEach(d => {
    if (d.type === 'router') { const h = env.hosts[S.NETS[d.code] + '.1']; if (h) h.up = d.ifs['Gi0/2'].admin; }
    if (d.type === 'switch') {
      Object.values(env.machines).forEach(m => {
        if (!m.sw || m.sw.dev !== d.name) return;
        const p = d.ports[m.sw.port]; const up = p.admin && !p.err && !m.unplugged;
        m.vlan = p.mode === 'access' ? p.vlan : 1;
        if (m.link !== up) { m.link = up; if (up && m.dhcp) S.dhcpRenew(env, m); else if (!up && m.dhcp) { S.setIp(env, m, ''); } }
      });
    }
  });
};
const rtrOf = (env, ip) => { const c = CODE_OF[s24(ip)]; return c ? devs(env)[c + '-RTR01'] : null; };
S.netHook = function (env, m, ip, same, h) {
  if (m.ip && m.ip.startsWith('192.168.') && !ip.startsWith('192.168.')) {
    if (ip.startsWith('10.')) return { ok: false, r: 'down' };
  }
  if (!same && m.ip && m.ip.startsWith('10.')) {
    const a = rtrOf(env, m.ip), b = ip.startsWith('10.') ? rtrOf(env, ip) : null;
    if (a && a !== b && !S.wanOk(a)) return { ok: false, r: 'down' };
    if (b && b !== a && !S.wanOk(b)) return { ok: false, r: 'down' };
  }
  return null;
};
S.portHook = function (env, m, ip, port) {
  const r = m.ip ? rtrOf(env, m.ip) : null; if (!r || s24(ip) === s24(m.ip)) return true;
  const id = r.aclOut['Gi0/0']; if (!id || !r.acls[id]) return true;
  for (const l of r.acls[id]) {
    const srcOk = l.src === 'any' || inNet(m.ip, l.src, l.wild.split('.').map(x => String(255 - x)).join('.'));
    const dstOk = l.dst === 'any' || l.dst === ip;
    const portOk = !l.port || +l.port === port;
    if (srcOk && dstOk && portOk) return l.action === 'permit';
  }
  return false;
};
S.vlanLease = function (env, m) {
  if (!m.sw || !m.vlan) return undefined;
  const want = m.wantVlan || (/POS/.test(m.name) ? 10 : 20);
  if (m.vlan === want) return undefined;
  const net = '192.168.' + m.vlan;
  if (!env.hosts[net + '.1']) S.addHost(env, { ip: net + '.1', name: 'GUEST-GW-' + m.vlan, router: true, noName: true, ports: [] });
  S.setIp(env, m, net + '.' + (40 + m.name.length)); m.gw = net + '.1'; m.dns = ['8.8.8.8']; m.dhcpFrom = net + '.1';
  act(env, 'guestlease', m.name); return true;
};

/* ---------- CLI ---------- */
function normIf(s) { const x = /^(?:gi(?:gabitethernet)?|g)\s*(\d+\/\d+)$/i.exec(String(s).trim()); return x ? 'Gi' + x[1] : null; }
function norm(line) {
  let l = line.trim().replace(/\s+/g, ' ');
  const rules = [[/^en(a(b(le?)?)?)?$/i, 'enable'], [/^conf(ig(ure)?)?( t(erm(inal)?)?)?$/i, 'configure terminal'], [/^sh(ow?)? /i, 'show '], [/ ip int(erface)? br(ief)?$/i, ' ip interface brief'],
    [/ run(ning(-config)?)?\b/i, ' running-config'], [/ int(erfaces?)? stat(us)?$/i, ' interfaces status'], [/ vlan br(ief)?$/i, ' vlan brief'], [/ mac add?(ress)?(-table)?$/i, ' mac address-table'],
    [/ access-l(ists?)?$/i, ' access-lists'], [/ log(ging)?$/i, ' logging'], [/ port-sec(urity)?/i, ' port-security'], [/ int(erfaces?)? trunk$/i, ' interfaces trunk'], [/ ip dhcp bind(ing)?$/i, ' ip dhcp binding'],
    [/^int(erface)? /i, 'interface '], [/^no shut(down)?$/i, 'no shutdown'], [/^shut(down)?$/i, 'shutdown'], [/^(wr(ite)?( mem(ory)?)?|copy run(ning-config)? start(up-config)?)$/i, 'write memory'],
    [/^sw(itchport)? /i, 'switchport '], [/^no sw(itchport)? /i, 'no switchport '], [/^desc(ription)? /i, 'description ']];
  rules.forEach(([re, to]) => { l = l.replace(re, to); });
  return l;
}
function prompt(env) {
  const c = env.cli, d = S.dev(env, c.dev);
  return d.name + ({ user: '>', enable: '#', config: '(config)#', if: '(config-if)#', acl: '(config-ext-nacl)#', pool: '(dhcp-config)#' }[c.mode]);
}
const changed = (env, d, what) => { d.saved = false; d.log.unshift('*Dec  5 10:3' + (env.tick % 10) + ': %SYS-5-CONFIG_I: Configured from console by it.tech (' + what + ')'); act(env, 'devcfg', d.name, { what }); S.syncDevices(env); };
function ifBrief(d) {
  return tbl(['Interface', 'IP-Address', 'OK?', 'Method', 'Status', 'Protocol'], Object.keys(d.ifs).map(k => { const i = d.ifs[k]; return [k, i.ip, 'YES', 'manual', !i.admin ? 'administratively down' : i.link ? 'up' : 'down', i.admin && i.link ? 'up' : 'down']; }));
}
function routeTable(d) {
  const L = ['Codes: C - connected, S - static, * - candidate default', '', 'Gateway of last resort is ' + (S.wanOk(d) ? d.routes.filter(r => r.dst === '0.0.0.0').find(r => Object.values(d.ifs).some(i => i.admin && i.link && inNet(r.nh, i.ip, i.mask))).nh + ' to network 0.0.0.0' : 'not set (no usable default route)'), ''];
  d.routes.forEach(r => { const usable = Object.values(d.ifs).some(i => i.admin && i.link && inNet(r.nh, i.ip, i.mask)); if (usable) L.push('S*    0.0.0.0/0 [' + r.ad + '/0] via ' + r.nh); });
  Object.keys(d.ifs).forEach(k => { const i = d.ifs[k]; if (i.admin && i.link) L.push('C     ' + i.ip.replace(/\.\d+$/, '.0') + (i.mask === '255.255.255.0' ? '/24' : '/30') + ' is directly connected, ' + k); });
  return L.join('\n');
}
function runCfg(d) {
  const L = ['Building configuration...', '', '!', 'hostname ' + d.name, '!'];
  if (d.type === 'router') {
    Object.keys(d.ifs).forEach(k => { const i = d.ifs[k]; L.push('interface ' + k, ' description ' + i.desc, ' ip address ' + i.ip + ' ' + i.mask); if (d.aclOut[k]) L.push(' ip access-group ' + d.aclOut[k] + ' out'); if (!i.admin) L.push(' shutdown'); L.push('!'); });
    d.routes.forEach(r => L.push('ip route 0.0.0.0 0.0.0.0 ' + r.nh + (r.ad > 1 ? ' ' + r.ad : '')));
    Object.values(d.pools || {}).forEach(pl => { L.push('!', 'ip dhcp pool ' + pl.name); if (pl.host) L.push(' host ' + pl.host + ' ' + (pl.mask || '255.255.255.0')); if (pl.mac) L.push(' hardware-address ' + S.macDot(pl.mac)); });
    Object.keys(d.acls).forEach(id => { L.push('!', 'ip access-list extended ' + id); d.acls[id].forEach(l => L.push(' ' + l.seq + ' ' + aclText(l))); });
  } else {
    Object.keys(d.ports).forEach(k => { const p = d.ports[k]; L.push('interface ' + k); if (p.desc) L.push(' description ' + p.desc); if (p.mode === 'trunk') { L.push(' switchport mode trunk'); if (p.allowed !== 'all') L.push(' switchport trunk allowed vlan ' + p.allowed); } else { L.push(' switchport mode access', ' switchport access vlan ' + p.vlan); if (p.sec) L.push(' switchport port-security', ' switchport port-security maximum 1', ' switchport port-security violation shutdown'); } if (!p.admin) L.push(' shutdown'); L.push('!'); });
  }
  L.push('end'); return L.join('\n');
}
function aclText(l) { return l.action + ' ' + (l.port ? 'tcp' : 'ip') + ' ' + (l.src === 'any' ? 'any' : l.src + ' ' + l.wild) + ' ' + (l.dst === 'any' ? 'any' : 'host ' + l.dst) + (l.port ? ' eq ' + l.port : ''); }
function parseVlans(s) { return String(s).split(',').flatMap(x => { const r = /^(\d+)-(\d+)$/.exec(x); if (r) { const o = []; for (let i = +r[1]; i <= +r[2]; i++) o.push(i); return o; } return [+x]; }).filter(x => x > 0); }
S.trunkHas = (p, v) => p.mode === 'trunk' && (p.allowed === 'all' || parseVlans(p.allowed).includes(v));

function cli(env, line) {
  const c = env.cli, d = S.dev(env, c.dev), raw = line.trim(); const l = norm(raw), L = lc(l);
  if (!raw) return '';
  if (L === '?' || L === 'help') return 'Commands here: enable, configure terminal, show ip interface brief, show ip route, show running-config, show logging, show access-lists, show ip dhcp binding, ip dhcp pool <name> (host, hardware-address),\nshow interfaces status, show vlan brief, show mac address-table, show port-security interface <if>, show interfaces trunk, ping <ip>,\ninterface <if>, shutdown / no shutdown, switchport access vlan <n>, switchport mode access|trunk, switchport trunk allowed vlan <list>, description <text>,\nip route 0.0.0.0 0.0.0.0 <next-hop> [distance], no ip route ..., ip access-list extended <n>, no <seq>, ip access-group <n> out, end, exit, write memory';
  if (L === 'exit' || L === 'logout' || L === 'quit') {
    if (c.mode === 'if' || c.mode === 'acl' || c.mode === 'pool') { c.mode = 'config'; return ''; }
    if (c.mode === 'config') { c.mode = 'enable'; return ''; }
    env.cli = null; return 'Connection to ' + d.name + ' closed.';
  }
  if (L === 'end') { if (c.mode === 'user') return E('% Invalid input'); c.mode = 'enable'; return ''; }
  if (L === 'enable') { c.mode = c.mode === 'user' ? 'enable' : c.mode; return ''; }
  if (L === 'disable') { c.mode = 'user'; return ''; }
  if (L.startsWith('do ')) return cli(env, l.slice(3));
  if (L.startsWith('show ')) return show(env, d, L.slice(5), l.slice(5));
  if (L.startsWith('ping ')) { const ip = l.split(' ')[1]; return devPing(env, d, ip); }
  if (c.mode === 'user') return E('% Invalid input detected. (Type enable first.)');
  if (L === 'write memory') { d.saved = true; act(env, 'devsave', d.name); return 'Building configuration...\n[OK]'; }
  if (L === 'configure terminal') { if (c.mode !== 'enable') return E('% Invalid input'); c.mode = 'config'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }
  if (c.mode === 'enable') return E('% Invalid input detected at \'^\' marker. (Use configure terminal for changes.)');
  /* config modes */
  if (L.startsWith('interface ')) { const i = normIf(l.slice(10)); const list = d.type === 'router' ? d.ifs : d.ports; if (!i || !list[i]) return E('% Invalid interface. Use show ip interface brief or show interfaces status to list them.'); c.mode = 'if'; c.iface = i; return ''; }
  if (L.startsWith('ip route ') || L.startsWith('no ip route ')) {
    if (d.type !== 'router') return E('% Invalid input');
    const no = L.startsWith('no '); const t = l.split(' ').slice(no ? 3 : 2); if (t[0] !== '0.0.0.0' || t[1] !== '0.0.0.0' || !S.isIp(t[2])) return E('% Only default routes are used here: ip route 0.0.0.0 0.0.0.0 <next-hop> [distance]');
    if (no) { const before = d.routes.length; d.routes = d.routes.filter(r => r.nh !== t[2]); if (before === d.routes.length) return E('%No matching route to delete'); }
    else { d.routes = d.routes.filter(r => r.nh !== t[2]); d.routes.push({ dst: '0.0.0.0', mask: '0.0.0.0', nh: t[2], ad: +(t[3] || 1) }); d.routes.sort((a, b) => a.ad - b.ad); }
    changed(env, d, (no ? 'no ' : '') + 'ip route via ' + t[2]); return '';
  }
  /* DHCP reservation (manual binding): ip dhcp pool NAME / host IP MASK / hardware-address xxxx.xxxx.xxxx */
  const dp = /^(no )?ip dhcp pool (\S+)$/.exec(l);
  if (dp) { if (d.type !== 'router') return E('% Invalid input'); d.pools = d.pools || {}; if (dp[1]) { if (!d.pools[dp[2]]) return E('% Pool ' + dp[2] + ' does not exist'); delete d.pools[dp[2]]; changed(env, d, 'deleted DHCP pool ' + dp[2]); return ''; } d.pools[dp[2]] = d.pools[dp[2]] || { name: dp[2] }; c.pool = dp[2]; c.mode = 'pool'; return ''; }
  if (c.mode === 'pool') {
    const pl = d.pools[c.pool];
    const h = /^host (\d+\.\d+\.\d+\.\d+)(?:\s+(\d+\.\d+\.\d+\.\d+)|\s*\/(\d+))?$/.exec(L);
    if (h) { if (!inNet(h[1], d.ifs['Gi0/2'] ? d.ifs['Gi0/2'].ip : h[1], '255.255.255.0') && !Object.values(d.ifs).some(i => inNet(h[1], i.ip, i.mask))) return E('% ' + h[1] + ' is not in a network on this router'); pl.host = h[1]; pl.mask = h[2] || '255.255.255.0'; changed(env, d, 'pool ' + pl.name + ' host ' + h[1]); act(env, 'dhcppool', d.name, { ip: h[1] }); return ''; }
    const hw = /^(hardware-address|client-identifier) ([0-9a-f.:-]+)$/.exec(L);
    if (hw) { let x = hw[2].replace(/[.:-]/g, ''); if (hw[1] === 'client-identifier' && x.length === 14 && x.startsWith('01')) x = x.slice(2); if (!/^[0-9a-f]{12}$/.test(x)) return E('% Invalid MAC address. Example: hardware-address 001b.824c.9a11'); pl.mac = x; changed(env, d, 'pool ' + pl.name + ' ' + hw[1]); act(env, 'dhcppool', d.name, { mac: x }); return ''; }
    if (/^(default-router|dns-server|domain-name|lease|client-name) /.test(L)) { changed(env, d, 'pool ' + pl.name + ' ' + L.split(' ')[0]); return ''; }
    return E('% Invalid input. DHCP pool commands: host <ip> <mask>, hardware-address <xxxx.xxxx.xxxx>, client-identifier 01xx.xxxx.xxxx.xx, default-router <ip>, dns-server <ip>');
  }
  if (L.startsWith('ip access-list extended ')) { c.acl = l.split(' ')[3]; d.acls[c.acl] = d.acls[c.acl] || []; c.mode = 'acl'; return ''; }
  if (L.startsWith('no ip access-list extended ') || /^no access-list \d+$/.test(L)) { const id = l.split(' ').pop(); if (!d.acls[id]) return E('% Access list not found'); delete d.acls[id]; changed(env, d, 'deleted ACL ' + id); act(env, 'acldelete', d.name, { id }); return ''; }
  if (c.mode === 'acl') {
    const nm = /^no (\d+)$/.exec(L); if (nm) { const a = d.acls[c.acl]; const before = a.length; d.acls[c.acl] = a.filter(x => x.seq !== +nm[1]); if (before === d.acls[c.acl].length) return E('% Sequence not found'); changed(env, d, 'ACL ' + c.acl + ' removed seq ' + nm[1]); act(env, 'aclremove', d.name, { seq: +nm[1] }); return ''; }
    return E('% In this simulator you can remove ACL lines with: no <sequence-number>. Use do show access-lists to see them.');
  }
  if (c.mode === 'if') {
    const i = c.iface;
    if (d.type === 'router') {
      const f = d.ifs[i];
      if (L === 'shutdown') { f.admin = false; changed(env, d, i + ' shutdown'); return '%LINK-5-CHANGED: Interface ' + i + ', changed state to administratively down'; }
      if (L === 'no shutdown') { f.admin = true; changed(env, d, i + ' no shutdown'); return '%LINK-3-UPDOWN: Interface ' + i + ', changed state to ' + (f.link ? 'up' : 'down'); }
      if (L.startsWith('description ')) { f.desc = l.slice(12); changed(env, d, i + ' description'); return ''; }
      const ag = /^(no )?ip access-group (\S+) out$/.exec(L); if (ag) { if (ag[1]) delete d.aclOut[i]; else d.aclOut[i] = ag[2]; changed(env, d, i + ' access-group'); act(env, ag[1] ? 'aclunapply' : 'aclapply', d.name, { i }); return ''; }
      return E('% Invalid input. Router interface commands: shutdown, no shutdown, description, ip access-group <n> out');
    }
    const p = d.ports[i];
    if (L === 'shutdown') { p.admin = false; changed(env, d, i + ' shutdown'); return '%LINK-5-CHANGED: Interface ' + i + ', changed state to administratively down'; }
    if (L === 'no shutdown') {
      p.admin = true; p.err = false; changed(env, d, i + ' no shutdown');
      if (p.hub) { p.err = true; S.syncDevices(env); d.log.unshift('*Dec  5 10:4' + env.tick % 10 + ': %PM-4-ERR_DISABLE: psecure-violation error detected on ' + i + ', putting ' + i + ' in err-disable state'); return '%LINK-3-UPDOWN: Interface ' + i + ', changed state to up\n%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ' + p.hub + ' on port ' + i + '.\n%PM-4-ERR_DISABLE: psecure-violation error detected on ' + i + ', putting ' + i + ' in err-disable state'; }
      return '%LINK-3-UPDOWN: Interface ' + i + ', changed state to up';
    }
    const av = /^switchport access vlan (\d+)$/.exec(L); if (av) { if (!d.vlans[av[1]]) return E('% VLAN ' + av[1] + ' does not exist. Existing: ' + Object.keys(d.vlans).join(', ')); p.vlan = +av[1]; changed(env, d, i + ' access vlan ' + av[1]); return ''; }
    const md = /^switchport mode (access|trunk)$/.exec(L); if (md) { p.mode = md[1]; if (md[1] === 'trunk' && !p.allowed) p.allowed = 'all'; changed(env, d, i + ' mode ' + md[1]); return ''; }
    const ta = /^switchport trunk allowed vlan (add )?([\d,\- ]+)$/.exec(L); if (ta) { const v = ta[2].replace(/\s/g, ''); p.allowed = ta[1] && p.allowed !== 'all' ? [...new Set(parseVlans(p.allowed).concat(parseVlans(v)))].join(',') : v; changed(env, d, i + ' trunk allowed ' + p.allowed); return ''; }
    if (L === 'no switchport port-security') { p.sec = false; p.err = false; changed(env, d, i + ' port-security disabled'); act(env, 'nosec', d.name, { i }); return ''; }
    if (L.startsWith('description ')) { p.desc = l.slice(12); changed(env, d, i + ' description'); return ''; }
    return E('% Invalid input. Switch port commands: shutdown, no shutdown, switchport access vlan <n>, switchport mode access|trunk, switchport trunk allowed vlan <list>, description <text>');
  }
  return E('% Invalid input detected at \'^\' marker.');
}
function devPing(env, d, ip) {
  if (!S.isIp(ip)) return E('% Unrecognized host or address');
  let ok;
  if (d.type === 'router') { const local = Object.values(d.ifs).some(i => i.admin && i.link && inNet(ip, i.ip, i.mask)); ok = local ? !!env.hosts[ip] && env.hosts[ip].up || Object.values(d.ifs).some(i => i.ip === ip) || ip === d.w1gw && d.ifs['Gi0/0'].link || ip === d.w2gw && d.ifs['Gi0/1'].link : S.wanOk(d) && !!env.hosts[ip] && env.hosts[ip].up; }
  else ok = s24(ip) === S.NETS[d.code] && !!env.hosts[ip] && env.hosts[ip].up;
  act(env, 'devping', ip, { ok });
  return 'Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ' + ip + ', timeout is 2 seconds:\n' + (ok ? '!!!!!\nSuccess rate is 100 percent (5/5), round-trip min/avg/max = 1/2/4 ms' : '.....\nSuccess rate is 0 percent (0/5)');
}
function show(env, d, L, l) {
  act(env, 'devshow', d.name, { what: L });
  if (L === 'ip interface brief') return d.type === 'router' ? ifBrief(d) : tbl(['Interface', 'IP-Address', 'OK?', 'Method', 'Status', 'Protocol'], [['Vlan1', S.NETS[d.code] + '.2', 'YES', 'manual', 'up', 'up']]);
  if (L === 'ip route') return d.type === 'router' ? routeTable(d) : E('% Switch: no routing table');
  if (L === 'running-config') return runCfg(d);
  if (L === 'startup-config') return d.saved ? runCfg(d) : runCfg(d) + '\n\n(!) Startup config differs from running config: changes not saved. Use write memory.';
  if (L === 'logging') return 'Syslog logging: enabled\n\nLog Buffer:\n' + (d.log.length ? d.log.join('\n') : '(empty)');
  if (L === 'access-lists') return Object.keys(d.acls).length ? Object.keys(d.acls).map(id => 'Extended IP access list ' + id + (Object.values(d.aclOut).includes(id) ? '  (applied out on ' + Object.keys(d.aclOut).filter(k => d.aclOut[k] === id).join(', ') + ')' : '') + '\n' + d.acls[id].map(x => '    ' + x.seq + ' ' + aclText(x) + (x.hits ? ' (' + x.hits + ' matches)' : '')).join('\n')).join('\n\n') : '(no access lists)';
  if (L === 'ip dhcp binding') return d.type === 'router' ? tbl(['IP address', 'Client-ID/Hardware address', 'Lease expiration', 'Type', 'Hostname'], Object.values(d.pools || {}).filter(p => p.host && p.mac).map(p => [p.host, S.macDot(p.mac), 'Infinite', 'Manual', p.name]).concat(d.dhcp.filter(b => !Object.values(d.pools || {}).some(p => p.host === b.ip)).map(b => [b.ip, '01' + lc(b.mac).replace(/-/g, '.'), 'Dec 06 2026 10:00 AM', 'Automatic', b.host]))) : E('% Invalid input');
  if (d.type !== 'switch') return E('% Invalid input detected at \'^\' marker.');
  const P = d.ports;
  const status = (k, p) => !p.admin ? 'disabled' : p.err ? 'err-disabled' : (p.linked || Object.values(env.machines).some(m => m.sw && m.sw.dev === d.name && m.sw.port === k && !m.unplugged) || p.mode === 'trunk' || p.peer) ? 'connected' : 'notconnect';
  if (L === 'interfaces status') return tbl(['Port', 'Name', 'Status', 'Vlan', 'Duplex', 'Speed', 'Type'], Object.keys(P).map(k => [k, P[k].desc || '', status(k, P[k]), P[k].mode === 'trunk' ? 'trunk' : P[k].vlan, 'a-full', 'a-1000', '10/100/1000BaseTX']));
  if (L === 'vlan brief') return tbl(['VLAN', 'Name', 'Status', 'Ports'], Object.keys(d.vlans).map(v => [v, d.vlans[v], 'active', Object.keys(P).filter(k => P[k].mode === 'access' && P[k].vlan === +v).join(', ')]));
  if (L === 'interfaces trunk') return tbl(['Port', 'Mode', 'Status', 'Vlans allowed on trunk'], Object.keys(P).filter(k => P[k].mode === 'trunk').map(k => [k, 'on', status(k, P[k]) === 'connected' ? 'trunking' : status(k, P[k]), P[k].allowed === 'all' ? '1-4094' : P[k].allowed]));
  if (L === 'mac address-table') {
    const rows = [];
    Object.values(env.machines).forEach(m => { if (m.sw && m.sw.dev === d.name && m.link) rows.push([m.vlan || P[m.sw.port].vlan, lc(m.mac).replace(/-/g, '.'), 'DYNAMIC', m.sw.port]); });
    Object.keys(P).forEach(k => (P[k].macs || []).forEach(x => rows.push([P[k].vlan, x, 'DYNAMIC', k])));
    return '          Mac Address Table\n-------------------------------------------\n' + tbl(['Vlan', 'Mac Address', 'Type', 'Ports'], rows);
  }
  const ps = /^port-security interface (\S+)$/.exec(L);
  if (ps) { const i = normIf(ps[1]); const p = P[i]; if (!p) return E('% Invalid interface'); return kv([['Port Security', p.sec ? 'Enabled' : 'Disabled'], ['Port Status', p.err ? 'Secure-shutdown' : p.sec ? 'Secure-up' : 'Secure-down'], ['Violation Mode', 'Shutdown'], ['Maximum MAC Addresses', 1], ['Total MAC Addresses', p.hub ? 2 : 1], ['Last Source Address:Vlan', (p.hub || '0011.2233.4455') + ':' + p.vlan], ['Security Violation Count', p.violations || 0]]); }
  if (L === 'port-security') return tbl(['Secure Port', 'MaxSecureAddr', 'CurrentAddr', 'SecurityViolation', 'Security Action'], Object.keys(P).filter(k => P[k].sec).map(k => [k, 1, P[k].hub ? 2 : 1, P[k].violations || 0, 'Shutdown']));
  return E('% Invalid input detected at \'^\' marker. Type ? for the list.');
}
reg('ssh', c => {
  const t = c.a.pos[0]; if (!t) return E('usage: ssh [user@]host');
  const host = t.replace(/^.*@/, ''); const r = S.resolve(c.env, c.m, host);
  if (!r.ok) return E('ssh: Could not resolve hostname ' + host + ': No such host is known.');
  const rc = S.reach(c.env, c.m, r.ip);
  if (!rc.ok || !rc.h || !rc.h.dev || !rc.h.ports.includes(22)) return E('ssh: connect to host ' + host + ' port 22: Connection timed out');
  c.env.cli = { dev: rc.h.dev, mode: 'user' }; act(c.env, 'ssh', rc.h.dev);
  return 'it.tech@' + r.ip + '\'s password: ********  (from the IT password vault)\n\n' + rc.h.dev + ' - Karak House network. Authorised access only.\nType ? for commands.';
});
const origRun = S.run;
S.run = function (env, raw, scn) {
  if (env.cli) {
    const r0 = String(raw || '').trim(); if (!r0) return { out: '' };
    env.tick++; let res;
    try { res = cli(env, r0); } catch (err) { res = E('Simulator error: ' + err.message); }
    if (typeof res === 'string') res = { out: res };
    S.tickWorld(env, scn); return res;
  }
  return origRun(env, raw, scn);
};
const origPrompt = S.prompt;
S.prompt = env => env.cli ? prompt(env) : origPrompt(env);

/* ---------- AP web admin actions (used by the GUI and the self-test) ---------- */
S.apSet = function (env, name, key, val) {
  const d = S.dev(env, name); if (!d || d.type !== 'ap') return 'No such access point';
  if (key === 'login') { if (val !== d.admin.pw) { act(env, 'aplogin', d.name, { ok: false }); return 'Wrong password'; } act(env, 'aplogin', d.name, { ok: true }); return ''; }
  if (key === 'adminpw') { if (String(val).length < 12) return 'Admin password must be at least 12 characters.'; d.admin.pw = val; d.admin.def = false; }
  else if (key === 'mgmt') { const [ip, gw] = String(val).split(' '); if (!S.isIp(ip)) return 'Enter a valid IP address.'; S.apMove(env, d, ip); d.mgmt.mode = 'static'; d.mgmt.gw = gw || d.mgmt.gw; }
  else if (key === 'ch24') { d.radio.ch24 = val === 'Auto' ? 'Auto' : +val; }
  else if (key === 'ch5') { d.radio.ch5 = val === 'Auto' ? 'Auto' : +val; }
  else if (key === 'addssid') { if (d.ssids.length >= 4) return 'Maximum 4 SSIDs.'; d.ssids.push({ name: val || 'New-SSID', sec: 'WPA2-Personal', key: '', vlan: 1, iso: false, hidden: false, on: true }); }
  else if (key === 'delssid') { d.ssids.splice(+val, 1); }
  else if (/^ssid\d+\./.test(key)) {
    const [s, f] = key.split('.'); const x = d.ssids[+s.slice(4)]; if (!x) return 'No such SSID';
    if (f === 'key' && x.sec !== 'Open' && String(val).length < 8) return 'Passphrase must be 8 to 63 characters.';
    x[f] = f === 'vlan' ? +val : f === 'iso' || f === 'hidden' || f === 'on' ? (val === true || val === 'true') : val;
  }
  else if (key === 'save') { d.saved = true; act(env, 'apsave', d.name); return ''; }
  else return 'Unknown setting';
  d.saved = false; act(env, 'apcfg', d.name, { key, val: key === 'adminpw' || /key$/.test(key) ? '***' : val });
  return '';
};
S.gui = function (env, line) { const t = S.tokenize(line); if (t[0] === 'apset') return S.apSet(env, t[1], t[2], t.slice(3).join(' ')); if (t[0] === 'unplug') { const m = env.machines[t[1]]; m.unplugged = true; S.syncDevices(env); return ''; } return 'unknown gui step'; };

/* ---------- ERP extras ---------- */
const origErp = C.erpadmin;
reg('erpadmin', c => {
  const sub = lc(c.t[1] || '');
  if (sub === 'licences' || sub === 'licenses') { const e = c.env.erp; act(c.env, 'erplic', ''); return '\n' + kv([['Licensed concurrent users', e.lic || 25], ['Sessions in use', e.sessions.length], ['Free', Math.max(0, (e.lic || 25) - e.sessions.length)]]); }
  if (sub === 'kill-idle') { const before = c.env.erp.sessions.length; c.env.erp.sessions = c.env.erp.sessions.filter(s => !/^idle/i.test(s.state)); act(c.env, 'erpkillidle', '', { n: before - c.env.erp.sessions.length }); return 'Ended ' + (before - c.env.erp.sessions.length) + ' idle sessions.'; }
  return origErp(c);
});
reg('Get-Package', c => { const m = c.m; act(c.env, 'packages', m.name); const l = [['Microsoft Edge', '131.0.2903.70'], ['KH POS Agent', '7.4.3']]; if (m.erpVersion) l.push(['KH ERP Client', m.erpVersion]); return tbl(['Name', 'Version', 'Source'], l.map(x => [x[0], x[1], 'msi'])); });
reg('msiexec', c => {
  const m = c.m; const i = c.t.findIndex(x => /^\/i$/i.test(x)); const p = i >= 0 ? c.t[i + 1] : null;
  if (!p) return E('Usage: msiexec /i "C:\\path\\file.msi" /qn');
  const k = S.findFile(m, p); if (!k) return E('This installation package could not be opened. Verify that the package exists and that you can access it.');
  const v = (/KHErp-([\d.]+)\.msi$/i.exec(k) || [])[1]; if (!v) return E('Installer finished (no ERP package).');
  if (m.procs.some(x => x.name === 'KHErp.exe')) return E('Error 1603: KHErp.exe is running and files are in use. Close the ERP client (Task Manager or taskkill) and run the installer again.');
  m.erpVersion = v; act(c.env, 'install', m.name, { v });
  S.ev(m, 'Application', { type: 'Information', source: 'MsiInstaller', id: 1033, msg: 'Windows Installer installed the product. Product Name: KH ERP Client. Product Version: ' + v + '. Installation success or error status: 0.' });
  return 'Installing ' + k + ' ...\nInstallation completed successfully. KH ERP Client ' + v + ' is installed.';
});
S.commandNames.push('ssh', 'Get-Package', 'msiexec');
const origHelp = C.help;
reg('help ? Get-Help man', c => origHelp(c) + `
NETWORK GEAR  ssh <router/switch IP>   (then: enable, show ..., configure terminal, interface ..., write memory, exit)
              Access points have a web admin page: open the Browser on the desktop and go to http://<AP IP>
SOFTWARE      Get-Package    msiexec /i "C:\\KH\\Installers\\<file>.msi" /qn    erpadmin licences | kill-idle`);
})();
