/* Branchline Help Desk: show commands for routers and switches (generic IOS-style output). */
(function () {
'use strict';
const S = window.SIM, E = S.E, lc = S.lc, act = S.act, tbl = S.tbl, kv = S.kv, IOS = S.ios;
const { isIp, n, lenOf, netAddr, inNet, ensure, longIf, portSort, vfmt, vlist } = IOS;
const mac = x => lc(S.macDot(x.mac || x));
const up = (env, d, k) => IOS.ifUp(env, d, k);
const pad = (s, w) => String(s).padEnd(w);

IOS.show = function (env, d, t, c) {
  const L = t.join(' ');
  act(env, 'devshow', d.name, { what: L });
  const sw = d.type === 'switch';
  if (L === 'running-config') return IOS.runCfg(d);
  if (t[0] === 'running-config' && t[1] === 'interface') return IOS.runCfg(d, t[2]);
  if (L === 'startup-config') { const s = IOS.startupText(d); act(env, 'devshowstart', d.name); return s === null ? 'startup-config is not present' : s; }
  if (L === 'version') return version(env, d);
  if (L === 'clock') return '*10:' + String(30 + env.tick % 29).padStart(2, '0') + ':12.418 PKT Tue Dec 8 2026';
  if (L === 'history') return ((env.cli && env.cli.hist) || []).slice(-20).map(x => '  ' + x).join('\n');
  if (L === 'users' || L === 'line') return '    Line       User       Host(s)              Idle       Location\n*  2 vty 0     it.tech    idle                 00:00:00 ' + ((env.cli && env.cli.from) || '10.0.0.101') + '\n\n  Interface    User               Mode         Idle     Peer Address' + (L === 'line' ? '\n\nvty 0-4: transport input ' + (d.lines.vty.transport || 'all') + ', access-class ' + (d.lines.vty.acl || '(none)') + ', login ' + (d.lines.vty.login || 'none') : '');
  if (L === 'logging') return 'Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)\n    Console logging: level debugging\n    Buffer logging:  level debugging, ' + d.log.length + ' messages logged\n    Trap logging: level informational' + (d.logHosts.length ? '\n        Logging to ' + d.logHosts.join(', ') + ' (udp port 514)' : '') + '\n\nLog Buffer (16384 bytes):\n' + (d.log.length ? d.log.slice().reverse().join('\n') : '(empty)');
  if (L === 'ip interface brief') return ipBrief(env, d);
  if (t[0] === 'ip' && t[1] === 'interface' && t[2]) return ipIf(env, d, t[2]);
  if (L === 'interfaces') return (sw ? Object.keys(d.ports).sort(portSort) : Object.keys(d.ifs).sort(portSort)).map(k => ifDetail(env, d, k)).join('\n');
  if (t[0] === 'interfaces' && t[1] && IOS.getIf(d, t[1]) && t[2] === 'switchport') return swport(env, d, t[1]);
  if (t[0] === 'interfaces' && t[1] && IOS.getIf(d, t[1])) return ifDetail(env, d, t[1]);
  if (t[0] === 'interfaces' && t[1] && !['status', 'trunk', 'counters'].includes(t[1])) return E('% Invalid interface ' + t[1]);
  if (L === 'interfaces status') return tbl(['Port', 'Name', 'Status', 'Vlan', 'Duplex', 'Speed', 'Type'], Object.keys(d.ports).sort(portSort).map(k => { const p = d.ports[k], st = IOS.portStatus(env, d, k); const ds = dupSpd(env, d, k); return [k, (p.desc || '').slice(0, 18), st, p.routed ? 'routed' : p.mode === 'trunk' ? 'trunk' : p.vlan, ds[0], ds[1], '10/100/1000BaseTX']; }));
  if (L === 'interfaces trunk') return trunks(env, d);
  if (L === 'interfaces counters errors') return tbl(['Port', 'Align-Err', 'FCS-Err', 'Xmit-Err', 'Rcv-Err', 'UnderSize', 'OutDiscards', 'Late-Col'], Object.keys(d.ports).sort(portSort).map(k => { const c = cnt(env, d, k); return [k, c.align, c.crc, 0, c.crc + c.runts, c.runts, c.drops, c.late]; }));
  if (L === 'ip route') return routeTable(env, d);
  if (t[0] === 'ip' && t[1] === 'route' && isIp(t[2])) { const r = IOS.lookup(env, d, t[2]); if (!r) return '% Network not in table'; return 'Routing entry for ' + r.dst + '/' + lenOf(r.mask) + '\n  Known via "' + ({ C: 'connected', S: 'static', O: 'ospf ' + (d.ospf && d.ospf.pid), 'O E2': 'ospf ' + (d.ospf && d.ospf.pid), 'O*E2': 'ospf ' + (d.ospf && d.ospf.pid) }[r.type]) + '", distance ' + r.ad + ', metric ' + (r.metric || 0) + (r.type === 'C' ? ' (connected, via interface)' : '') + '\n  Routing Descriptor Blocks:\n  * ' + (r.nh ? r.nh + (r.iface || r.viaIf ? ', via ' + longIf(r.iface || r.viaIf) : '') : 'directly connected, via ' + longIf(r.iface)); }
  if (L === 'ip protocols') return protocols(env, d);
  if (L === 'ip ospf neighbor') { if (!d.ospf) return ''; act(env, 'ospfnbr', d.name); return tbl(['Neighbor ID', 'Pri', 'State', 'Dead Time', 'Address', 'Interface'], IOS.ospfNeighbors(env, d).filter(x => x.state === 'FULL').map(x => [IOS.rid(x.d), 1, 'FULL/' + (n(IOS.rid(x.d)) > n(IOS.rid(d)) ? 'DR' : 'BDR'), '00:00:3' + (env.tick % 9), x.ip, longIf(x.myIf)])); }
  if (t[0] === 'ip' && t[1] === 'ospf' && t[2] === 'interface') return ospfIf(env, d, t[3] === 'brief', t[3] && t[3] !== 'brief' ? t[3] : null);
  if (L === 'ip ospf database') return ospfDb(env, d);
  if (L === 'ip nat translations') return natTrans(env, d);
  if (L === 'ip nat statistics') return natStats(env, d);
  if (L === 'ip dhcp binding') return dhcpBind(env, d);
  if (L === 'ip dhcp pool') return dhcpPool(env, d);
  if (L === 'ip dhcp conflict') return tbl(['IP address', 'Detection method', 'Detection time'], (d.conflicts || []).map(x => [x, 'Ping', 'Dec 08 2026 09:12 AM']));
  if (L === 'access-lists' || L === 'ip access-lists') return acls(env, d);
  if (L === 'ip arp' || L === 'arp') return arp(env, d);
  if (L === 'vlan' || L === 'vlan brief') return vlans(env, d, L === 'vlan');
  if (t[0] === 'mac') return macTable(env, d, t.slice(2));
  if (t[0] === 'spanning-tree') return stp(env, d, t.slice(1));
  if (t[0] === 'port-security') return psec(env, d, t.slice(1));
  if (L === 'errdisable recovery') return errRec(env, d);
  if (t[0] === 'cdp') return cdp(env, d, t[2] === 'detail');
  if (t[0] === 'lldp') return d.lldp ? lldp(env, d) : '% LLDP is not enabled';
  if (L === 'ip ssh') return 'SSH ' + (d.rsa ? 'Enabled - version ' + d.sshv + '.0' : 'Disabled (no RSA keys)') + '\nAuthentication methods:publickey,keyboard-interactive,password\nAuthentication timeout: 120 secs; Authentication retries: 3\nMinimum expected Diffie Hellman key size : 2048 bits';
  return E('% Invalid input detected at \'^\' marker.');
};
function version(env, d) {
  const rl = d.reloads || 0;
  return 'Karak Networks Operating System Software, KNOS Version 15.9(3)M7, RELEASE SOFTWARE\n(Generic IOS-style simulator: not a real vendor image)\n\n' + (d.hostname || d.name) + ' uptime is ' + (rl ? '0 minutes' : d.powerCut ? '7 hours, 12 minutes' : '41 weeks, 2 days, 5 hours') + '\nSystem returned to ROM by ' + (rl ? 'reload' : d.powerCut ? 'power-on (power failure at ' + d.powerCut + ')' : 'power-on') + '\nSystem image file is "flash:knos-15.9.3.M7.bin"\n\n' + d.model + ' with 524288K/65536K bytes of memory.\n' + (d.type === 'switch' ? Object.keys(d.ports).length + ' Gigabit Ethernet interfaces' : Object.keys(d.ifs).filter(k => /^Gi/.test(k)).length + ' Gigabit Ethernet interfaces') + '\n256K bytes of non-volatile configuration memory.\n\nConfiguration register is 0x2102';
}
function ipBrief(env, d) {
  const rows = [];
  if (d.type === 'router') Object.keys(d.ifs).sort(portSort).forEach(k => { const i = d.ifs[k]; const st = !i.admin ? 'administratively down' : up(env, d, k) ? 'up' : 'down'; rows.push([k, i.ip || 'unassigned', 'YES', i.ip ? 'NVRAM' : 'unset', st, st === 'up' ? 'up' : 'down']); });
  else { Object.keys(d.ports).sort(portSort).forEach(k => { const p = d.ports[k]; const st = IOS.portStatus(env, d, k); rows.push([k, p.routed && p.ip ? p.ip : 'unassigned', 'YES', 'unset', st === 'disabled' ? 'administratively down' : st === 'connected' ? 'up' : 'down', st === 'connected' ? 'up' : 'down']); });
    Object.keys(d.svis).sort(portSort).forEach(k => { const s = d.svis[k]; const v = +k.replace('Vlan', ''); const ok = IOS.sviUp(env, d, k) && (d.l3 || IOS.l2ToCore(env, d, v).ok || !/^HQ-/.test(d.name)); rows.push([k, s.ip || 'unassigned', 'YES', s.ip ? 'NVRAM' : 'unset', s.admin === false ? 'administratively down' : ok ? 'up' : 'down', s.admin !== false && ok ? 'up' : 'down']); }); }
  return tbl(['Interface', 'IP-Address', 'OK?', 'Method', 'Status', 'Protocol'], rows);
}
function ipIf(env, d, k) {
  const x = IOS.getIf(d, k); if (!x) return E('% Invalid interface');
  const o = x.o; const st = o.admin === false ? 'administratively down' : up(env, d, k) || (x.k === 'port' && IOS.portUp(env, d, k)) ? 'up' : 'down';
  const L = [longIf(k) + ' is ' + st + ', line protocol is ' + (st === 'up' ? 'up' : 'down')];
  if (x.k === 'port' && !o.routed) { L.push('  Internet protocol processing disabled (layer 2 switch port)'); return L.join('\n'); }
  L.push(o.ip ? '  Internet address is ' + o.ip + '/' + lenOf(o.mask) : '  Internet protocol processing disabled');
  L.push('  Broadcast address is 255.255.255.255', '  MTU is 1500 bytes');
  L.push('  Helper address is ' + ((o.helper || []).length ? o.helper.join(', ') : 'not set'));
  L.push('  Outgoing Common access list is not set', '  Outgoing access list is ' + (d.aclOut[k] || 'not set'), '  Inbound Common access list is not set', '  Inbound  access list is ' + (d.aclIn[k] || 'not set'));
  L.push('  Proxy ARP is enabled', '  ICMP redirects are always sent', '  IP fast switching is enabled');
  if (d.type === 'router') L.push('  Network address translation is ' + (o.nat ? 'enabled, interface in domain ' + o.nat : 'disabled'));
  if (d.ospf) L.push('  OSPF: ' + (IOS.ospfArea(d, k, o) === null ? 'not enabled on this interface' : 'area ' + IOS.ospfArea(d, k, o)));
  return L.join('\n');
}
function dupSpd(env, d, k) {
  const p = d.ports[k]; const st = IOS.portStatus(env, d, k);
  if (st !== 'connected') return [p.duplex === 'auto' ? 'auto' : p.duplex, p.speed === 'auto' ? 'auto' : p.speed];
  const eps = IOS.onPort(env, d, k);
  if (p.speed === 'auto' && p.duplex === 'auto') return ['a-full', eps.some(e => e.kind === 'camera') ? 'a-100' : 'a-1000'];
  return [p.duplex === 'auto' ? (p.speed !== 'auto' ? 'a-half' : 'a-full') : p.duplex, p.speed === 'auto' ? 'a-1000' : p.speed];
}
IOS.slowPort = (env, d, k) => { const p = d.ports[k]; return IOS.portUp(env, d, k) && IOS.onPort(env, d, k).length > 0 && (p.speed !== 'auto' || p.duplex !== 'auto'); };
function cnt(env, d, k) {
  const p = d.ports[k] || {}; const base = { align: 0, crc: 0, runts: 0, late: 0, coll: 0, drops: 0, bcast: 1200 + (k.length * 37), in: 18233412, out: 23100421 };
  if (p.cnt && p.cnt.cleared !== undefined) {}
  if (d.ports[k] && IOS.slowPort(env, d, k)) { const half = (p.duplex === 'half') || (p.duplex === 'auto' && p.speed !== 'auto'); Object.assign(base, half ? { coll: 4211, late: 0, crc: 0, runts: 0 } : { crc: 3184, align: 977, runts: 1402, late: 2216, coll: 0 }); }
  if (d.storm && d.ports[k] && (d.ports[k].loop || d.ports[k].mode === 'trunk')) Object.assign(base, { bcast: 98123344, drops: 551203, in: 912233412 });
  if (p.cnt && p.cnt.zero) Object.keys(base).forEach(x => { base[x] = Math.floor(base[x] / 1000); });
  return base;
}
function ifDetail(env, d, k) {
  const x = IOS.getIf(d, k); if (!x) return E('% Invalid interface');
  const o = x.o; let st;
  if (x.k === 'port') { const s = IOS.portStatus(env, d, k); st = s === 'disabled' ? 'administratively down' : s === 'err-disabled' ? 'down' : s === 'connected' ? 'up' : 'down'; if (s === 'err-disabled') st = 'down, line protocol is down (err-disabled)'; else st += ', line protocol is ' + (s === 'connected' ? 'up (connected)' : 'down (' + (s === 'disabled' ? 'disabled' : 'notconnect') + ')'); }
  else { const u = up(env, d, k); st = (o.admin === false ? 'administratively down' : u ? 'up' : 'down') + ', line protocol is ' + (u ? 'up' : 'down'); }
  const c = cnt(env, d, k);
  const ds = x.k === 'port' ? dupSpd(env, d, k) : ['full', '1000'];
  const dtxt = (ds[0].replace('a-', '') === 'half' ? 'Half-duplex' : ds[0] === 'auto' ? 'Auto-duplex' : 'Full-duplex') + ', ' + (ds[1].replace('a-', '') === 'auto' ? 'Auto-speed' : ds[1].replace('a-', '') + 'Mb/s');
  const hw = S.macDot(S.macFor ? S.macFor(d.name + k) : '00-1a-2b-00-00-01');
  const L = [longIf(k) + ' is ' + st, '  Hardware is ' + (/^Vlan/.test(k) ? 'Ethernet SVI' : /^Tunnel/.test(k) ? 'Tunnel' : 'Gigabit Ethernet') + ', address is ' + hw + ' (bia ' + hw + ')'];
  if (o.desc) L.push('  Description: ' + o.desc);
  if (o.ip) L.push('  Internet address is ' + o.ip + '/' + lenOf(o.mask));
  L.push('  MTU 1500 bytes, BW ' + (ds[1].replace('a-', '') === '100' ? '100000' : '1000000') + ' Kbit/sec, DLY 10 usec,', '     reliability ' + (c.crc ? '231' : '255') + '/255, txload 1/255, rxload ' + (d.storm ? '254' : '1') + '/255');
  if (x.k === 'port' || x.k === 'rif') L.push('  ' + dtxt + ', media type is 10/100/1000BaseTX');
  if (o.encap) L.push('  Encapsulation 802.1Q Virtual LAN, Vlan ID  ' + o.encap + '.');
  L.push('  Last clearing of "show interface" counters ' + (o.cnt && o.cnt.zero ? '00:00:0' + (env.tick % 9) : 'never'));
  L.push('  5 minute input rate ' + (d.storm ? '981223000' : '41000') + ' bits/sec, ' + (d.storm ? '161233' : '38') + ' packets/sec');
  L.push('     ' + c.in + ' packets input, ' + c.in * 61 + ' bytes, 0 no buffer', '     Received ' + c.bcast + ' broadcasts (' + Math.floor(c.bcast / 3) + ' multicasts)', '     ' + c.runts + ' runts, 0 giants, 0 throttles', '     ' + (c.crc + c.align) + ' input errors, ' + c.crc + ' CRC, ' + c.align + ' frame, 0 overrun, ' + c.drops + ' ignored');
  L.push('     ' + c.out + ' packets output, ' + c.out * 72 + ' bytes, 0 underruns', '     0 output errors, ' + c.coll + ' collisions, 0 interface resets', '     0 babbles, ' + c.late + ' late collision, 0 deferred');
  return L.join('\n');
}
function swport(env, d, k) {
  const p = d.ports[k]; if (!p) return E('% Invalid interface');
  return kv([['Name', k], ['Switchport', p.routed ? 'Disabled' : 'Enabled'], ['Administrative Mode', p.mode === 'trunk' ? 'trunk' : 'static access'], ['Operational Mode', IOS.portUp(env, d, k) ? (p.mode === 'trunk' ? 'trunk' : 'static access') : 'down'],
    ['Administrative Trunking Encapsulation', 'dot1q'], ['Negotiation of Trunking', p.nonego ? 'Off' : 'On'], ['Access Mode VLAN', p.vlan + ' (' + (d.vlans[p.vlan] || 'Inactive') + ')'], ['Trunking Native Mode VLAN', p.native + ' (' + (d.vlans[p.native] || 'Inactive') + ')'],
    ['Voice VLAN', p.voice ? p.voice + ' (' + (d.vlans[p.voice] || 'Inactive') + ')' : 'none'], ['Trunking VLANs Enabled', p.allowed === 'all' ? 'ALL' : p.allowed === 'none' ? 'NONE' : p.allowed], ['Pruning VLANs Enabled', '2-1001'], ['Protected', 'false']]);
}
function trunks(env, d) {
  const ks = Object.keys(d.ports).sort(portSort).filter(k => d.ports[k].mode === 'trunk' && !d.ports[k].routed);
  const st = k => IOS.portStatus(env, d, k) === 'connected' ? 'trunking' : IOS.portStatus(env, d, k);
  const allowed = k => d.ports[k].allowed === 'all' ? '1-4094' : d.ports[k].allowed === 'none' ? 'none' : d.ports[k].allowed;
  const active = k => { const a = d.ports[k].allowed === 'all' ? Object.keys(d.vlans).map(Number) : d.ports[k].allowed === 'none' ? [] : vlist(d.ports[k].allowed).filter(v => d.vlans[v]); return a.length ? vfmt(a) : 'none'; };
  const L = [tbl(['Port', 'Mode', 'Encapsulation', 'Status', 'Native vlan'], ks.map(k => [k, d.ports[k].nonego ? 'on' : 'on', '802.1q', st(k), d.ports[k].native || 1])), '', tbl(['Port', 'Vlans allowed on trunk'], ks.map(k => [k, allowed(k)])), '', tbl(['Port', 'Vlans allowed and active in management domain'], ks.map(k => [k, active(k)])), '', tbl(['Port', 'Vlans in spanning tree forwarding state and not pruned'], ks.map(k => [k, st(k) === 'trunking' ? active(k) : 'none']))];
  return L.join('\n');
}
function routeTable(env, d) {
  if (d.type === 'switch' && !d.ipRouting) return 'Default gateway is ' + (d.defaultGw || 'not set') + '\n\nHost               Gateway           Last Use    Total Uses  Interface\nICMP redirect cache is empty';
  const rib = IOS.rib(env, d);
  const def = rib.filter(r => r.dst === '0.0.0.0').sort((a, b) => a.ad - b.ad)[0];
  const L = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area', '       E1 - OSPF external type 1, E2 - OSPF external type 2', '       * - candidate default', '', 'Gateway of last resort is ' + (def ? (def.nh || 'directly connected') + ' to network 0.0.0.0' : 'not set'), ''];
  const sorted = rib.slice().sort((a, b) => n(a.dst) - n(b.dst) || lenOf(b.mask) - lenOf(a.mask));
  sorted.forEach(r => {
    const pre = r.dst + '/' + lenOf(r.mask);
    if (r.type === 'C') { L.push('C        ' + pre + ' is directly connected, ' + longIf(r.iface)); const o = IOS.ifList(d).find(([k]) => k === r.iface); if (o) L.push('L        ' + o[1].ip + '/32 is directly connected, ' + longIf(r.iface)); }
    else if (r.type === 'S') L.push((r.dst === '0.0.0.0' && r === def ? 'S*' : 'S ') + '       ' + pre + ' [' + r.ad + '/0] via ' + (r.nh || '') + (r.iface ? (r.nh ? ', ' : 'is directly connected, ') + longIf(r.iface) : ''));
    else L.push(pad(r.type === 'O*E2' ? 'O*E2' : r.type === 'O E2' ? 'O E2' : 'O', 9) + pre + ' [110/' + r.metric + '] via ' + r.nh + ', 00:1' + (env.tick % 9) + ':22, ' + longIf(r.iface));
  });
  const shadow = d.routes.filter(r => !rib.some(x => x.type === 'S' && x.dst === r.dst && x.nh === r.nh));
  if (shadow.length && d.type === 'router') L.push('', '(Static routes not installed: ' + shadow.map(r => r.dst + '/' + lenOf(r.mask) + ' via ' + (r.nh || r.iface) + (rib.some(x => x.dst === r.dst && x.mask === r.mask) ? ' (a better route is in use)' : ' (next hop not reachable)')).join('; ') + ')');
  return L.join('\n');
}
function protocols(env, d) {
  if (!d.ospf) return '*** IP Routing is NSF aware ***\n\n(no routing protocol is configured)';
  const o = d.ospf; const nb = IOS.ospfNeighbors(env, d);
  const pas = IOS.ifList(d).map(([k]) => k).filter(k => IOS.ospfPassive(d, k));
  return ['*** IP Routing is NSF aware ***', '', 'Routing Protocol is "ospf ' + o.pid + '"', '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', '  Router ID ' + IOS.rid(d),
    '  Number of areas in this router is 1. 1 normal 0 stub 0 nssa', '  Maximum path: 4', '  Routing for Networks:', ...o.nets.map(x => '    ' + x.ip + ' ' + x.wild + ' area ' + x.area),
    '  Routing on Interfaces Configured Explicitly (Area ' + '0):', ...IOS.ifList(d).filter(([, i]) => i.ospf && i.ospf.area !== undefined).map(([k]) => '    ' + longIf(k)),
    '  Passive Interface(s):', ...(pas.length ? pas.map(k => '    ' + longIf(k)) : ['    (none)']),
    (o.redist.static || o.redist.connected ? '  Redistributing External Routes from,\n' + (o.redist.static ? '    static, includes subnets in redistribution\n' : '') + (o.redist.connected ? '    connected, includes subnets in redistribution' : '') : ''),
    '  Routing Information Sources:', '    Gateway         Distance      Last Update', ...nb.filter(x => x.state === 'FULL').map(x => '    ' + pad(IOS.rid(x.d), 16) + pad('110', 14) + '00:12:4' + (env.tick % 9)), '  Distance: (default is 110)'].filter(x => x !== '').join('\n');
}
function ospfIf(env, d, brief, only) {
  if (!d.ospf) return '%OSPF: OSPF not enabled';
  const ks = IOS.ifList(d).filter(([k, i]) => i.ip && IOS.ospfArea(d, k, i) !== null && (!only || k === only));
  if (only && !ks.length) return IOS.getIf(d, only) ? '%OSPF: OSPF not enabled on ' + longIf(only) + ' (no network statement in router ospf covers its address)' : E('% Invalid interface');
  if (brief) return tbl(['Interface', 'PID', 'Area', 'IP Address/Mask', 'Cost', 'State', 'Nbrs F/C'], ks.map(([k, i]) => { const nb = IOS.ospfNeighbors(env, d).filter(x => x.myIf === k); return [k, d.ospf.pid, IOS.ospfArea(d, k, i), i.ip + '/' + lenOf(i.mask), (i.ospf && i.ospf.cost) || 1, !up(env, d, k) ? 'DOWN' : IOS.ospfPassive(d, k) ? 'DR' : nb.some(x => x.state === 'FULL') ? 'DR' : 'WAIT', nb.filter(x => x.state === 'FULL').length + '/' + nb.length]; }));
  return ks.map(([k, i]) => { const t = IOS.ospfTimers(i); const nb = IOS.ospfNeighbors(env, d).filter(x => x.myIf === k); const pas = IOS.ospfPassive(d, k);
    return [longIf(k) + ' is ' + (up(env, d, k) ? 'up' : 'down') + ', line protocol is ' + (up(env, d, k) ? 'up' : 'down'), '  Internet Address ' + i.ip + '/' + lenOf(i.mask) + ', Area ' + IOS.ospfArea(d, k, i) + ', Attached via ' + (i.ospf && i.ospf.area !== undefined ? 'Interface Enable' : 'Network Statement'),
      '  Process ID ' + d.ospf.pid + ', Router ID ' + IOS.rid(d) + ', Network Type BROADCAST, Cost: ' + ((i.ospf && i.ospf.cost) || 1), '  Transmit Delay is 1 sec, State DR, Priority 1',
      '  Timer intervals configured, Hello ' + t.h + ', Dead ' + t.dd + ', Wait ' + t.dd + ', Retransmit 5', pas ? '    No Hellos (Passive interface)' : '    Hello due in 00:00:0' + (env.tick % 9 + 1),
      '  Neighbor Count is ' + nb.filter(x => x.state === 'FULL').length + ', Adjacent neighbor count is ' + nb.filter(x => x.state === 'FULL').length, ...nb.filter(x => x.state === 'FULL').map(x => '    Adjacent with neighbor ' + IOS.rid(x.d))].join('\n'); }).join('\n');
}
function ospfDb(env, d) {
  if (!d.ospf) return '';
  const rtrs = [d].concat(IOS.ospfNeighbors(env, d).filter(x => x.state === 'FULL').map(x => x.d));
  const L = ['            OSPF Router with ID (' + IOS.rid(d) + ') (Process ID ' + d.ospf.pid + ')', '', '                Router Link States (Area 0)', '', 'Link ID         ADV Router      Age         Seq#       Checksum Link count'];
  rtrs.forEach((r, i) => L.push(pad(IOS.rid(r), 16) + pad(IOS.rid(r), 16) + pad(String(312 + i * 41), 12) + '0x8000001' + (i + 3) + ' 0x00' + (4021 + i * 77).toString(16).toUpperCase() + ' ' + IOS.ifList(r).filter(([k, o]) => o.ip && IOS.ospfArea(r, k, o) !== null).length));
  const ext = []; rtrs.forEach(r => { if (r.ospf.redist.static) r.routes.filter(x => x.dst !== '0.0.0.0').forEach(x => ext.push([x.dst, IOS.rid(r)])); if (r.ospf.defOrig) ext.push(['0.0.0.0', IOS.rid(r)]); });
  if (ext.length) { L.push('', '                Type-5 AS External Link States', '', 'Link ID         ADV Router      Age         Seq#       Checksum Tag'); ext.forEach(([a, b]) => L.push(pad(a, 16) + pad(b, 16) + '1201        0x80000002 0x00A1C3 0')); }
  return L.join('\n');
}
function natTrans(env, d) {
  const rows = [];
  d.nat.rules.filter(r => r.type === 'static').forEach(r => rows.push(['---', r.global, r.local, '---', '---']));
  Object.values(env.machines).filter(m => m.ip && IOS.isIp(m.ip) && d.ifs['Gi0/2'] && inNet(m.ip, d.ifs['Gi0/2'].ip, d.ifs['Gi0/2'].mask) && m.link).slice(0, 6).forEach((m, i) => { const x = IOS.natOk(env, d, m.ip, '142.250.181.36'); if (x.ok && S.wanOk(d)) { const pub = d.ifs[x.out].ip; const p = 51000 + (i * 1373) % 9000; rows.push(['tcp', pub + ':' + p, m.ip + ':' + p, '142.250.181.36:443', '142.250.181.36:443']); } });
  d.nat.trans.slice(0, 6).forEach(t => rows.push(['tcp', t.out + ':' + t.port, t.src + ':' + t.port, t.dst + ':443', t.dst + ':443']));
  act(env, 'natshow', d.name);
  return rows.length ? tbl(['Pro', 'Inside global', 'Inside local', 'Outside local', 'Outside global'], rows) : '(no translations: nothing is being translated. Check ip nat inside/outside, the NAT access list and the ip nat inside source rule.)';
}
function natStats(env, d) {
  const ins = Object.keys(d.ifs).filter(k => d.ifs[k].nat === 'inside'), outs = Object.keys(d.ifs).filter(k => d.ifs[k].nat === 'outside');
  const hits = Object.values(env.machines).filter(m => m.ip && d.ifs['Gi0/2'] && inNet(m.ip, d.ifs['Gi0/2'].ip, '255.255.255.0') && IOS.natOk(env, d, m.ip, '8.8.8.8').ok).length * 412;
  return ['Total active translations: ' + Math.floor(hits / 103) + ' (0 static, ' + Math.floor(hits / 103) + ' dynamic; ' + Math.floor(hits / 103) + ' extended)', 'Peak translations: 214', 'Outside interfaces:', '  ' + (outs.map(longIf).join(', ') || '(none)'), 'Inside interfaces:', '  ' + (ins.map(longIf).join(', ') || '(none)'), 'Hits: ' + hits + '  Misses: ' + (hits ? 37 : 1844), 'Expired translations: ' + (hits ? 3120 : 0), 'Dynamic mappings:', ...d.nat.rules.filter(r => r.type === 'list').map((r, i) => '-- Inside Source\n[Id: ' + (i + 1) + '] access-list ' + r.list + ' interface ' + longIf(r.iface) + ' refcount ' + (r.iface === (Object.keys(d.ifs).find(k => S.wanOk(d)) && 'Gi0/0') ? Math.floor(hits / 103) : 0))].join('\n');
}
function dhcpBind(env, d) {
  const rows = Object.values(d.pools || {}).filter(p => p.host && p.mac).map(p => [p.host, '01' + S.macDot(p.mac).replace(/^(..)/, '$1').slice(0), 'Infinite', 'Manual', p.name]);
  d.dhcp.filter(b => !Object.values(d.pools || {}).some(p => p.host === b.ip)).forEach(b => rows.push([b.ip, '01' + lc(b.mac).replace(/-/g, '.'), 'Dec 09 2026 10:00 AM', 'Automatic', b.host || '']));
  return tbl(['IP address', 'Client-ID/Hardware address', 'Lease expiration', 'Type', 'Hostname'], rows);
}
function dhcpPool(env, d) {
  const ps = Object.values(d.pools || {}); if (!ps.length) return '(no DHCP pools)';
  return ps.map(pl => { if (!pl.network) return 'Pool ' + pl.name + ' :\n Manual binding: ' + (pl.host || '?') + ' -> ' + (pl.mac ? S.macDot(pl.mac) : '(no hardware-address)');
    const st = IOS.poolStats(env, d, pl); const ex = d.excluded.filter(x => inNet(x.lo, pl.network, pl.netmask));
    return 'Pool ' + pl.name + ' :\n Utilization mark (high/low)    : 100 / 0\n Subnet size (first/next)       : 0 / 0\n Total addresses                : ' + st.size + '\n Leased addresses               : ' + st.leased + '\n Excluded addresses             : ' + st.ex + (ex.length ? '  (' + ex.map(x => x.lo + ' - ' + x.hi).join(', ') + ')' : '') + '\n Free addresses                 : ' + Math.max(0, st.free) + '\n Pending event                  : none\n 1 subnet is currently in the pool :\n Current index        IP address range                    Leased/Excluded/Total\n ' + pad(IOS.ipS(n(pl.network) + 1), 21) + pad(IOS.ipS(n(pl.network) + 1) + '      - ' + IOS.ipS(n(pl.network) + st.size), 36) + st.leased + ' / ' + st.ex + ' / ' + st.size + '\n Default router: ' + (pl.gw || '(none)') + '   DNS servers: ' + ((pl.dns || []).join(' ') || '(none)'); }).join('\n\n');
}
function acls(env, d) {
  const ids = Object.keys(d.acls); if (!ids.length) return '(no access lists)';
  return ids.map(id => { const where = [].concat(Object.keys(d.aclOut).filter(k => d.aclOut[k] === id).map(k => k + ' out'), Object.keys(d.aclIn).filter(k => d.aclIn[k] === id).map(k => k + ' in'), d.lines.vty.acl === id ? ['line vty (access-class)'] : [], d.nat.rules.some(r => r.list === id) ? ['NAT'] : []);
    return (d.aclType[id] === 'standard' ? 'Standard' : 'Extended') + ' IP access list ' + id + (where.length ? '  (used by: ' + where.join(', ') + ')' : '') + '\n' + (d.acls[id].length ? d.acls[id].map(x => '    ' + x.seq + ' ' + IOS.aclText(x, d.aclType[id]) + (x.hits ? ' (' + x.hits + ' match' + (x.hits > 1 ? 'es' : '') + ')' : '')).join('\n') : '    (empty: an empty list permits nothing once applied)'); }).join('\n\n');
}
function arp(env, d) {
  const rows = [];
  IOS.ifList(d).forEach(([k, o]) => { if (!o.ip || !up(env, d, k)) return; rows.push(['Internet', o.ip, '-', S.macDot(S.macFor(d.name + k)), 'ARPA', longIf(k)]); Object.values(env.hosts).filter(h => h.ip !== o.ip && h.up !== false && inNet(h.ip, o.ip, o.mask)).slice(0, 10).forEach(h => rows.push(['Internet', h.ip, String(env.tick % 50 + 1), S.macDot(h.mac || S.macFor(h.name || h.ip)), 'ARPA', longIf(k)])); });
  return tbl(['Protocol', 'Address', 'Age (min)', 'Hardware Addr', 'Type', 'Interface'], rows);
}
function vlans(env, d, full) {
  const P = d.ports;
  const rows = Object.keys(d.vlans).map(Number).sort((a, b) => a - b).map(v => [v, d.vlans[v], 'active', Object.keys(P).sort(portSort).filter(k => !P[k].routed && P[k].mode === 'access' && (P[k].vlan === v || P[k].voice === v)).join(', ')]);
  const orphan = [...new Set(Object.values(P).filter(p => p.mode === 'access' && !d.vlans[p.vlan]).map(p => p.vlan))];
  let out = tbl(['VLAN', 'Name', 'Status', 'Ports'], rows);
  if (orphan.length) out += '\n\n(Ports assigned to VLANs that do not exist are inactive: VLAN ' + orphan.join(', ') + ')';
  if (full) out += '\n\n' + tbl(['VLAN', 'Type', 'SAID', 'MTU', 'Parent', 'RingNo', 'BridgeNo', 'Stp', 'BrdgMode', 'Trans1', 'Trans2'], Object.keys(d.vlans).map(v => [v, 'enet', 100000 + +v, 1500, '-', '-', '-', '-', '-', 0, 0]));
  return out;
}
function macTable(env, d, f) {
  if (d.type !== 'switch') return E('% Invalid input');
  const rows = [];
  IOS.endpoints(env).forEach(e => { if (e.unplugged) return; const p0 = IOS.epPath(env, e); if (!p0.link) return; if (e.campus.dev === d.name) rows.push([p0.vlan, mac(e), (d.ports[e.campus.port].secMacs || []).some(x => x.mac === mac(e)) ? 'STATIC' : 'DYNAMIC', e.campus.port]); else if (d.l3 && p0.ok) { const pr = IOS.peerOf(env, S.dev(env, e.campus.dev), Object.keys(S.dev(env, e.campus.dev).ports).find(k => { const x = IOS.peerOf(env, S.dev(env, e.campus.dev), k); return x && x.d === d; })); if (pr) rows.push([p0.vlan, mac(e), 'DYNAMIC', pr.k]); } });
  Object.values(env.machines).forEach(m => { if (m.sw && m.sw.dev === d.name && m.link) rows.push([m.vlan || d.ports[m.sw.port].vlan, lc(m.mac).replace(/-/g, '.').replace(/^(..)\.(..)\.(..)\.(..)\.(..)\.(..)$/, '$1$2.$3$4.$5$6'), 'DYNAMIC', m.sw.port]); });
  Object.keys(d.ports).forEach(k => (d.ports[k].macs || []).forEach(x => rows.push([d.ports[k].vlan, x, 'DYNAMIC', k])));
  if (d.storm) Object.keys(d.ports).filter(k => d.ports[k].loop).forEach(k => rows.push([d.ports[k].vlan, '0011.2a6b.' + (env.tick % 90 + 10) + 'c1', 'DYNAMIC', k + '  (flapping)']));
  let r = rows;
  if (f[0] === 'interface') r = rows.filter(x => x[3].split(' ')[0] === f[1]);
  if (f[0] === 'address') r = rows.filter(x => x[1] === lc(f[1]));
  if (f[0] === 'vlan') r = rows.filter(x => +x[0] === +f[1]);
  act(env, 'macshow', d.name, { f: f.join(' ') });
  return '          Mac Address Table\n-------------------------------------------\n\n' + tbl(['Vlan', 'Mac Address', 'Type', 'Ports'], r) + '\nTotal Mac Addresses for this criterion: ' + r.length;
}
function stp(env, d, f) {
  if (d.type !== 'switch') return E('% Invalid input');
  const vls = Object.keys(d.vlans).map(Number).filter(v => v !== 999).sort((a, b) => a - b);
  const core = S.dev(env, 'HQ-CORE01');
  if (f[0] === 'summary') return ['Switch is in ' + d.stp.mode + ' mode', 'Root bridge for: ' + (d.l3 || !core || !/^HQ-/.test(d.name) ? vls.filter(v => !d.stp.off.includes(v)).join(', ') || 'none' : 'none'), 'EtherChannel misconfig guard            is enabled', 'Portfast Default                        is ' + (d.stp.pfDefault ? 'enabled' : 'disabled'), 'PortFast BPDU Guard Default             is ' + (d.stp.bpduDefault ? 'enabled' : 'disabled'), 'Portfast BPDU Filter Default            is disabled', 'Loopguard Default                       is disabled', 'UplinkFast                              is disabled', 'BackboneFast                            is disabled', 'Spanning tree disabled for VLAN(s)      : ' + (d.stp.off.length ? d.stp.off.join(', ') : 'none'), '', tbl(['Name', 'Blocking', 'Listening', 'Learning', 'Forwarding', 'STP Active'], vls.filter(v => !d.stp.off.includes(v)).map(v => { const ps = stpPorts(env, d, v); return ['VLAN' + String(v).padStart(4, '0'), ps.filter(p => p[3] === 'BLK').length, 0, 0, ps.filter(p => p[3] === 'FWD').length, ps.length]; }))].join('\n');
  if (f[0] === 'interface') { const k = f[1]; const p = d.ports[k]; if (!p) return E('% Invalid interface'); return tbl(['Vlan', 'Role', 'Sts', 'Cost', 'Prio.Nbr', 'Type'], vls.filter(v => !d.stp.off.includes(v)).map(v => stpPorts(env, d, v).find(x => x[0] === k)).filter(Boolean).map(x => ['VLAN' + String(x[5]).padStart(4, '0')].concat(x.slice(2, 5), ['128.' + k.split('/')[1], x[6]]))) + (p.bpdufilter ? '\n(BPDU filter is enabled on this port: it neither sends nor receives BPDUs)' : '') + (p.bpduguard ? '\n(BPDU guard is enabled on this port)' : ''); }
  const list = f[0] === 'vlan' ? [+f[1]] : vls;
  act(env, 'stpshow', d.name);
  return list.map(v => {
    if (d.stp.off.includes(v)) return 'Spanning tree instance(s) for vlan ' + v + ' does not exist.';
    if (!d.vlans[v]) return 'Spanning tree instance(s) for vlan ' + v + ' does not exist.';
    const pr = d.stp.prio[v] || 32768; const rootIsMe = d.l3 || !core || !/^HQ-/.test(d.name);
    const rp = rootIsMe ? pr : (core.stp.prio[v] || 32768);
    const ps = stpPorts(env, d, v); if (!ps.length) return '';
    return ['VLAN' + String(v).padStart(4, '0'), '  Spanning tree enabled protocol ' + (d.stp.mode === 'rapid-pvst' ? 'rstp' : d.stp.mode === 'mst' ? 'mstp' : 'ieee'), '  Root ID    Priority    ' + (rp + v), '             Address     ' + S.macDot(S.macFor(rootIsMe ? d.name : 'HQ-CORE01')), rootIsMe ? '             This bridge is the root' : '             Cost        4\n             Port        24 (GigabitEthernet0/24)', '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '', '  Bridge ID  Priority    ' + (pr + v) + '  (priority ' + pr + ' sys-id-ext ' + v + ')', '             Address     ' + S.macDot(S.macFor(d.name)), '',
      tbl(['Interface', 'Role', 'Sts', 'Cost', 'Prio.Nbr', 'Type'], ps.map(x => [x[0], x[2], x[3], x[4], '128.' + x[0].split('/')[1], x[6]]))].join('\n');
  }).filter(Boolean).join('\n\n');
}
function stpPorts(env, d, v) {
  return Object.keys(d.ports).sort(portSort).filter(k => { const p = d.ports[k]; return !p.routed && IOS.portUp(env, d, k) && (p.mode === 'access' ? (p.vlan === v || p.voice === v) : IOS.trunkCarries(p, v)); }).map(k => {
    const p = d.ports[k]; const pr = IOS.peerOf(env, d, k); const isRoot = pr && pr.d && pr.d.l3 && !d.l3;
    const role = p.stpState === 'BLK' ? 'Altn' : isRoot ? 'Root' : 'Desg'; const st = p.stpState === 'BLK' ? 'BLK' : 'FWD';
    return [k, v, role, st, p.cost || 4, v, (p.portfast || (d.stp.pfDefault && p.mode === 'access')) && p.mode === 'access' ? 'P2p Edge' + (p.bpdufilter ? ' *BPDU-Filter' : '') : 'P2p' + (p.bpdufilter ? ' *BPDU-Filter' : '')];
  });
}
function psec(env, d, f) {
  if (d.type !== 'switch') return E('% Invalid input');
  if (f[0] === 'interface') { const k = f[1]; const p = d.ports[k]; if (!p) return E('% Invalid interface'); act(env, 'psecshow', d.name, { i: k });
    const total = (p.secMacs || []).length + (p.dyn || []).length;
    return kv([['Port Security', p.sec ? 'Enabled' : 'Disabled'], ['Port Status', !p.sec ? 'Secure-down' : p.err && p.errCause === 'psecure-violation' ? 'Secure-shutdown' : p.err ? 'Secure-down (err-disabled: ' + p.errCause + ')' : IOS.portUp(env, d, k) ? 'Secure-up' : 'Secure-down'], ['Violation Mode', p.secViol[0].toUpperCase() + p.secViol.slice(1)], ['Aging Time', '0 mins'], ['Aging Type', 'Absolute'], ['SecureStatic Address Aging', 'Disabled'], ['Maximum MAC Addresses', p.secMax], ['Total MAC Addresses', total], ['Configured MAC Addresses', (p.secMacs || []).filter(x => !x.sticky).length], ['Sticky MAC Addresses', (p.secMacs || []).filter(x => x.sticky).length], ['Last Source Address:Vlan', (p.lastViol || (p.secMacs[0] && p.secMacs[0].mac) || p.hub || '0000.0000.0000') + ':' + p.vlan], ['Security Violation Count', p.violations || 0]]); }
  if (f[0] === 'address') { const rows = []; Object.keys(d.ports).sort(portSort).forEach(k => { const p = d.ports[k]; (p.secMacs || []).forEach(x => rows.push([p.vlan, x.mac, x.sticky ? 'SecureSticky' : 'SecureConfigured', k, '-'])); (p.dyn || []).forEach(x => rows.push([p.vlan, x, 'SecureDynamic', k, '-'])); }); return '               Secure Mac Address Table\n-----------------------------------------------------------------------------\n' + tbl(['Vlan', 'Mac Address', 'Type', 'Ports', 'Remaining Age (mins)'], rows) + '\nTotal Addresses in System: ' + rows.length; }
  return tbl(['Secure Port', 'MaxSecureAddr', 'CurrentAddr', 'SecurityViolation', 'Security Action'], Object.keys(d.ports).sort(portSort).filter(k => d.ports[k].sec).map(k => { const p = d.ports[k]; return [k, p.secMax, (p.secMacs || []).length + (p.dyn || []).length + (p.hub ? 1 : 0), p.violations || 0, p.secViol[0].toUpperCase() + p.secViol.slice(1)]; }));
}
function errRec(env, d) {
  const causes = ['arp-inspection', 'bpduguard', 'channel-misconfig', 'dhcp-rate-limit', 'link-flap', 'psecure-violation', 'storm-control', 'udld'];
  const on = c => d.errRec.causes.includes('all') || d.errRec.causes.includes(c);
  const err = Object.keys(d.ports).filter(k => d.ports[k].err);
  return tbl(['ErrDisable Reason', 'Timer Status'], causes.map(c => [c, on(c) ? 'Enabled' : 'Disabled'])) + '\n\nTimer interval: ' + d.errRec.interval + ' seconds\n\nInterfaces that will be enabled at the next timeout:\n' + (err.filter(k => on(d.ports[k].errCause)).length ? tbl(['Interface', 'Errdisable reason', 'Time left(sec)'], err.filter(k => on(d.ports[k].errCause)).map(k => [k, d.ports[k].errCause, 12])) : '(none)') + (err.filter(k => !on(d.ports[k].errCause)).length ? '\n\nErr-disabled ports that will NOT recover by themselves: ' + err.filter(k => !on(d.ports[k].errCause)).map(k => k + ' (' + d.ports[k].errCause + ')').join(', ') : '');
}
function nbrs(env, d) {
  const out = [];
  (env.iosLinks || []).forEach(l => { if (l.virtual) return; if (l.a === d.name) out.push({ id: l.b, local: l.ai, port: l.bi, plat: (S.dev(env, l.b) || {}).model || '', cap: S.dev(env, l.b) && S.dev(env, l.b).type === 'router' ? 'R' : 'S I' }); if (l.b === d.name) out.push({ id: l.a, local: l.bi, port: l.ai, plat: (S.dev(env, l.a) || {}).model || '', cap: S.dev(env, l.a) && S.dev(env, l.a).type === 'router' ? 'R' : 'S I' }); });
  if (d.ports) IOS.endpoints(env).filter(e => e.campus.dev === d.name && e.kind === 'phone' && !e.unplugged && d.ports[e.campus.port].admin && !d.ports[e.campus.port].err).forEach(e => out.push({ id: 'SEP' + mac(e).replace(/\./g, '').toUpperCase(), local: e.campus.port, port: 'Port 1', plat: 'KH-IP-PHONE 7821', cap: 'H P M', voice: d.ports[e.campus.port].voice }));
  if (d.type === 'router' && d.code && S.dev(env, d.code + '-SW01')) out.push({ id: d.code + '-SW01', local: 'Gi0/2', port: 'Gi0/12', plat: 'KS-2400 24-port switch', cap: 'S I' });
  if (d.type === 'switch' && d.code && d.code !== 'HQ' && S.dev(env, d.code + '-RTR01')) out.push({ id: d.code + '-RTR01', local: 'Gi0/12', port: 'Gi0/2', plat: 'KR-4300 branch router', cap: 'R' });
  return out.filter(x => !d.ports || !d.ports[x.local] || IOS.portUp(env, d, x.local));
}
function cdp(env, d, detail) {
  if (!d.cdp) return '% CDP is not enabled';
  act(env, 'cdpshow', d.name);
  const list = nbrs(env, d);
  if (!detail) return 'Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge\n                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone\n\n' + tbl(['Device ID', 'Local Intrfce', 'Holdtme', 'Capability', 'Platform', 'Port ID'], list.map(x => [x.id, x.local, 150 + (env.tick % 20), x.cap, x.plat.slice(0, 16), x.port]));
  return list.map(x => { const o = S.dev(env, x.id); const ip = o ? (IOS.ifList(ensure(o)).find(([, i]) => i.ip) || [])[1] : null; const e = IOS.endpoints(env).find(z => 'SEP' + mac(z).replace(/\./g, '').toUpperCase() === x.id);
    return '-------------------------\nDevice ID: ' + x.id + '\nEntry address(es):\n  IP address: ' + (ip ? ip.ip : e && e.ip ? e.ip : '(none)') + '\nPlatform: ' + x.plat + ',  Capabilities: ' + x.cap + '\nInterface: ' + longIf(x.local) + ',  Port ID (outgoing port): ' + x.port + '\nHoldtime : 1' + (40 + env.tick % 20) + ' sec\n' + (x.voice !== undefined ? 'Voice VLAN advertised to the phone: ' + (x.voice || 'none') + '\n' : '') + 'Native VLAN: 1\nDuplex: full'; }).join('\n');
}
function lldp(env, d) { const list = nbrs(env, d); return 'Capability codes:\n    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device\n    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other\n\n' + tbl(['Device ID', 'Local Intf', 'Hold-time', 'Capability', 'Port ID'], list.map(x => [x.id.slice(0, 20), x.local, 120, x.cap.includes('P') ? 'B,T' : x.cap.includes('R') ? 'R' : 'B', x.port])) + '\n\nTotal entries displayed: ' + list.length; }
})();
