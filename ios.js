/* Branchline Help Desk: full router and switch CLI (generic IOS-style, original).
   Modes: user >, privileged #, config, interface (incl. range, sub-interface, SVI), line, router ospf, vlan, ACL, DHCP pool.
   Every keyword can be abbreviated to any unique prefix; "?" lists what can follow; Tab completes (see app.js).
   Running config vs startup config: changes live in the running config; write memory copies it to startup;
   reload (or a power cut) brings the device back with the startup config, so unsaved work is lost.
   The data model extends the one engine3.js uses (d.ifs, d.routes, d.ports, d.vlans, d.acls, d.aclOut, d.pools, d.saved). */
(function () {
'use strict';
const S = window.SIM, E = S.E, lc = S.lc, act = S.act, tbl = S.tbl;
const IOS = S.ios = {};

/* ---------- addresses ---------- */
const isIp = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(String(s)) && String(s).split('.').every(x => +x <= 255);
const n = ip => String(ip).split('.').reduce((a, x) => a * 256 + (+x), 0);
const ipS = v => [24, 16, 8, 0].map(s => Math.floor(v / Math.pow(2, s)) % 256).join('.');
const lenOf = mask => { let v = n(mask), c = 0; for (let i = 31; i >= 0; i--) if (Math.floor(v / Math.pow(2, i)) % 2) c++; return c; };
const maskOf = len => ipS(len ? (Math.pow(2, 32) - Math.pow(2, 32 - len)) : 0);
const isMask = s => isIp(s) && maskOf(lenOf(s)) === s;
const netAddr = (ip, mask) => ipS(n(ip) - (n(ip) % Math.pow(2, 32 - lenOf(mask))));
const inNet = (ip, net, mask) => isIp(ip) && isIp(net) && netAddr(ip, mask) === netAddr(net, mask);
const wildMask = w => ipS(Math.pow(2, 32) - 1 - n(w));
const inWild = (ip, net, wild) => inNet(ip, net, wildMask(wild));
const isPrivate = ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.)/.test(ip);
Object.assign(IOS, { isIp, n, ipS, lenOf, maskOf, isMask, netAddr, inNet, inWild, wildMask, isPrivate });
const macDot = S.macDot;

/* ---------- interface names ---------- */
const IFP = [[/^(gigabitethernet|gigabit|gig|gi|g)$/i, 'Gi'], [/^(fastethernet|fa|f)$/i, 'Fa'], [/^(tengigabitethernet|te)$/i, 'Te'], [/^(vlan|vla|vl|v)$/i, 'Vlan'], [/^(tunnel|tunne|tunn|tun|tu)$/i, 'Tunnel'], [/^(loopback|loop|lo)$/i, 'Loopback'], [/^(port-channel|po)$/i, 'Po']];
function ifCanon(t) {
  const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t || '').trim()); if (!m) return null;
  const p = IFP.find(([re]) => re.test(m[1])); if (!p) return null;
  if ((p[1] === 'Vlan' || p[1] === 'Tunnel' || p[1] === 'Loopback' || p[1] === 'Po') && !/^\d+$/.test(m[2])) return null;
  if ((p[1] === 'Gi' || p[1] === 'Fa' || p[1] === 'Te') && !/\//.test(m[2])) return null;
  return p[1] + m[2];
}
IOS.ifCanon = ifCanon;
const LONG = { Gi: 'GigabitEthernet', Fa: 'FastEthernet', Te: 'TenGigabitEthernet' };
const longIf = k => k.replace(/^(Gi|Fa|Te)(?=\d)/, x => LONG[x]);
const portSort = (a, b) => { const pa = a.match(/\d+/g).map(Number), pb = b.match(/\d+/g).map(Number); for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); return 0; };

/* ---------- vlan lists ---------- */
function vlist(s) { return [...new Set(String(s).split(',').flatMap(x => { const r = /^(\d+)-(\d+)$/.exec(x.trim()); if (r) { const o = []; for (let i = +r[1]; i <= +r[2] && o.length < 4094; i++) o.push(i); return o; } return x.trim() ? [+x] : []; }))].filter(x => x > 0 && x < 4095).sort((a, b) => a - b); }
function vfmt(list) { const a = [...list].sort((x, y) => x - y), out = []; for (let i = 0; i < a.length; i++) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j - i >= 2 ? a[i] + '-' + a[j] : j > i ? a[i] + ',' + a[j] : String(a[i])); i = j; } return out.join(','); }
IOS.vlist = vlist; IOS.vfmt = vfmt;
const allowedList = p => p.allowed === 'all' || p.allowed == null ? null : p.allowed === 'none' ? [] : vlist(p.allowed);
IOS.trunkCarries = (p, v) => { const l = allowedList(p); return l === null || l.includes(+v); };

/* ---------- model defaults ---------- */
const PORT_RT = ['link', 'err', 'errCause', 'hub', 'violations', 'macs', 'linked', 'peer', 'loop', 'dyn', 'lastViol', 'cnt', 'stpState'];
function ensure(d) {
  if (!d || d._x || (d.type !== 'router' && d.type !== 'switch')) return d; d._x = 1;
  const g = { hostname: d.name, secret: '', enablePw: '', users: {}, domain: 'karakhouse.local', sshv: 2, rsa: true, banner: 'Karak House network. Authorised access only.', svcEnc: false,
    nameServers: ['10.0.0.10'], ntp: ['10.0.0.10'], logHosts: [], snmp: [], cdp: true, lldp: false, domainLookup: false, logBuf: true,
    lines: { vty: { login: 'local', transport: 'ssh', acl: '', timeout: '10 0', pw: '' }, con: { login: '', transport: '', acl: '', timeout: '5 0', pw: '' } } };
  Object.keys(g).forEach(k => { if (d[k] === undefined) d[k] = g[k]; });
  if (!Object.keys(d.users).length) d.users['it.tech'] = { priv: 15, secret: true };
  d.acls = d.acls || {}; d.aclType = d.aclType || {}; d.aclOut = d.aclOut || {}; d.aclIn = d.aclIn || {};
  Object.keys(d.acls).forEach(id => { if (!d.aclType[id]) d.aclType[id] = 'extended'; });
  d.routes = d.routes || []; d.routes.forEach(r => { r.mask = r.mask || '0.0.0.0'; r.ad = r.ad || 1; });
  if (d.type === 'router') {
    d.pools = d.pools || {}; d.excluded = d.excluded || []; d.dhcp = d.dhcp || []; d.ipRouting = true;
    if (!d.nat) {
      const net = S.NETS[d.code];
      d.nat = { rules: [], trans: [] };
      if (net && d.ifs['Gi0/2']) {
        d.ifs['Gi0/2'].nat = 'inside'; if (d.ifs['Gi0/0']) d.ifs['Gi0/0'].nat = 'outside'; if (d.ifs['Gi0/1']) d.ifs['Gi0/1'].nat = 'outside';
        if (!d.acls['NAT-LAN']) { d.acls['NAT-LAN'] = [{ seq: 10, action: 'permit', src: net + '.0', wild: '0.0.0.255', std: true }]; d.aclType['NAT-LAN'] = 'standard'; }
        d.nat.rules.push({ type: 'list', list: 'NAT-LAN', iface: 'Gi0/0', overload: true }); if (d.ifs['Gi0/1']) d.nat.rules.push({ type: 'list', list: 'NAT-LAN', iface: 'Gi0/1', overload: true });
      }
    }
    Object.keys(d.ifs).forEach(k => { const i = d.ifs[k]; Object.assign(i, Object.assign({ speed: 'auto', duplex: 'auto', helper: [], ospf: {} }, i)); if (i.link === undefined) i.link = true; });
  } else {
    d.svis = d.svis || {}; d.stp = d.stp || { mode: 'rapid-pvst', prio: {}, off: [], pfDefault: false, bpduDefault: false };
    d.errRec = d.errRec || { causes: [], interval: 300 }; d.ipRouting = !!d.ipRouting;
    if (!d.svis.Vlan99 && d.code && S.NETS[d.code] && !d.l3) { d.svis.Vlan1 = { ip: S.NETS[d.code] + '.2', mask: '255.255.255.0', admin: true, helper: [], desc: 'Management' }; d.defaultGw = d.defaultGw || S.NETS[d.code] + '.1'; }
    Object.keys(d.ports).forEach(k => { const p = d.ports[k]; Object.assign(p, Object.assign({ speed: 'auto', duplex: 'auto', voice: 0, native: 1, portfast: false, bpduguard: false, bpdufilter: false, secMax: 1, secViol: 'shutdown', sticky: false, secMacs: [], dyn: [], cost: 0 }, p)); if (p.mode === 'trunk' && p.allowed === undefined) p.allowed = 'all'; });
  }
  if (!d.log) d.log = [];
  return d;
}
IOS.ensure = ensure;
/* the configuration (no runtime state), used for running vs startup comparison */
function cfgOf(d) {
  const o = {};
  Object.keys(d).forEach(k => { if (['log', 'startup', 'saved', '_x', 'dhcp', 'nat', 'cntr', 'uptime', 'reloads'].includes(k)) return; o[k] = d[k]; });
  const c = JSON.parse(JSON.stringify(o));
  if (d.nat) c.nat = { rules: JSON.parse(JSON.stringify(d.nat.rules)) };
  if (c.ports) Object.values(c.ports).forEach(p => PORT_RT.forEach(x => delete p[x]));
  if (c.ifs) Object.values(c.ifs).forEach(i => { delete i.link; });
  return c;
}
const cfgJson = d => JSON.stringify(cfgOf(d));
function startupOf(d) { if (d.startup === undefined) d.startup = d.saved === false ? null : cfgJson(d); return d.startup; }
IOS.startupOf = startupOf;
IOS.markStartup = d => { ensure(d); d.startup = cfgJson(d); d.saved = true; };
function changed(env, d, what) {
  startupOf(d);
  d.saved = d.startup !== null && d.startup === cfgJson(d);
  d.log.unshift(stamp(env) + ': %SYS-5-CONFIG_I: Configured from vty0 (10.0.0.101) by it.tech (' + what + ')');
  if (d.log.length > 200) d.log.length = 200;
  act(env, 'devcfg', d.name, { what }); IOS.sync(env);
}
IOS.changed = changed;
const stamp = env => '*Dec  8 10:' + String(30 + (env.tick % 29)).padStart(2, '0') + ':' + String((env.tick * 7) % 60).padStart(2, '0');
IOS.stamp = stamp;
IOS.logAdd = (env, d, msg, when) => { d.log.unshift((when || stamp(env)) + ': ' + msg); };
/* restore the running config from startup (reload / power cut) */
IOS.reload = function (env, d) {
  const st = startupOf(d); ensure(d);
  if (st) { const c = JSON.parse(st); Object.keys(c).forEach(k => { if (k === 'ports') Object.keys(c.ports).forEach(p => { const rt = {}; PORT_RT.forEach(x => { if (d.ports[p] && d.ports[p][x] !== undefined) rt[x] = d.ports[p][x]; }); d.ports[p] = Object.assign(c.ports[p], rt); }); else if (k === 'ifs') Object.keys(c.ifs).forEach(i => { const l = d.ifs[i] ? d.ifs[i].link : true; d.ifs[i] = Object.assign(c.ifs[i], { link: l }); }); else if (k === 'nat') d.nat.rules = c.nat.rules; else d[k] = c[k]; }); if (d.ports) Object.keys(d.ports).forEach(p => { if (!c.ports[p]) delete d.ports[p]; else d.ports[p].err = false; }); if (d.ifs) Object.keys(d.ifs).forEach(i => { if (!c.ifs[i]) delete d.ifs[i]; }); }
  d.saved = true; d.reloads = (d.reloads || 0) + 1; if (d.nat) d.nat.trans = [];
  d.log = []; d.log.unshift(stamp(env) + ': %SYS-5-RESTART: System restarted --', stamp(env) + ': %SYS-5-RELOAD: Reload requested by it.tech on vty0 (10.0.0.101).');
  act(env, 'devreload', d.name); IOS.sync(env);
};

/* ---------- grammar ---------- */
const GRAMMAR = `
U * enable
U * disable
U * exit
U * logout
U * ping <ip>
U * traceroute <ip>
U * show version
U * show clock
U * show ip interface brief
U * show interfaces status
U * show history
U * terminal length <num>
X * enable
X * disable
X * exit
X * logout
X * end
X * configure terminal
X * write memory
X * write
X * copy running-config startup-config
X * copy startup-config running-config
X * reload
X * ping <ip>
X * traceroute <ip>
X * terminal length <num>
X * clear counters [<if>]
X * clear logging
X s clear mac address-table dynamic [interface <if>]
X s clear port-security sticky [interface <if>]
X s clear errdisable interface <if>
X r clear ip nat translation *
X r clear ip dhcp binding *
X r clear ip ospf process
X * show running-config
X * show running-config interface <if>
X * show startup-config
X * show version
X * show clock
X * show history
X * show users
X * show logging
X * show ip interface brief
X * show ip interface <if>
X * show interfaces
X * show interfaces <if>
X * show interfaces <if> switchport
X s show interfaces status
X s show interfaces trunk
X s show interfaces counters errors
X * show ip route
X * show ip route <ip>
X * show ip protocols
X * show ip ospf neighbor
X * show ip ospf interface
X * show ip ospf interface brief
X * show ip ospf interface <if>
X * show ip ospf database
X r show ip nat translations
X r show ip nat statistics
X r show ip dhcp binding
X r show ip dhcp pool
X r show ip dhcp conflict
X * show access-lists
X * show ip access-lists
X * show ip arp
X * show arp
X s show vlan
X s show vlan brief
X s show mac address-table
X s show mac address-table interface <if>
X s show mac address-table address <mac>
X s show mac address-table vlan <num>
X s show spanning-tree
X s show spanning-tree vlan <num>
X s show spanning-tree summary
X s show spanning-tree interface <if>
X s show port-security
X s show port-security interface <if>
X s show port-security address
X s show errdisable recovery
X * show cdp neighbors
X * show cdp neighbors detail
X * show lldp neighbors
X * show ip ssh
X * show line
C * hostname <word>
C * enable secret <word>
C * enable password <word>
C * service password-encryption
C * username <word> secret <word>
C * username <word> privilege <num> secret <word>
C * username <word> password <word>
C * ip domain-name <word>
C * ip domain-lookup
C * ip name-server <ip>
C * crypto key generate rsa
C * crypto key generate rsa modulus <num>
C * ip ssh version <num>
C * banner motd <line>
C * ip route <ip> <mask> <nh>
C * ip route <ip> <mask> <nh> <num>
C s ip routing
C s ip default-gateway <ip>
C * ntp server <ip>
C * logging host <ip>
C * logging buffered
C * snmp-server community <word> (ro|rw)
C * cdp run
C * lldp run
C s spanning-tree mode (pvst|rapid-pvst|mst)
C s spanning-tree vlan <vlist>
C s spanning-tree vlan <vlist> priority <num>
C s spanning-tree vlan <vlist> root primary
C s spanning-tree portfast default
C s spanning-tree portfast bpduguard default
C s errdisable recovery cause (psecure-violation|bpduguard|all)
C s errdisable recovery interval <num>
C s vlan <vlist>
C * interface <if>
C * interface range <range>
C * router ospf <num>
C r ip dhcp pool <word>
C r ip dhcp excluded-address <ip>
C r ip dhcp excluded-address <ip> <ip>
C * ip access-list standard <word>
C * ip access-list extended <word>
C * access-list <num> <line>
C r ip nat inside source list <word> interface <if> overload
C r ip nat inside source static <ip> <ip>
C * line vty <num> <num>
C * line console <num>
I * description <line>
I * shutdown
I * ip address <ip> <mask>
I * ip address <ip> <mask> secondary
I * ip helper-address <ip>
I r ip nat (inside|outside)
I * ip access-group <word> (in|out)
I * ip ospf cost <num>
I * ip ospf hello-interval <num>
I * ip ospf dead-interval <num>
I * ip ospf <num> area <num>
I * speed (10|100|1000|auto)
I * duplex (half|full|auto)
I r encapsulation dot1q <num>
I r encapsulation dot1q <num> native
I * cdp enable
I s switchport
I s switchport mode (access|trunk)
I s switchport access vlan <num>
I s switchport voice vlan <num>
I s switchport trunk encapsulation dot1q
I s switchport trunk native vlan <num>
I s switchport trunk allowed vlan <vlist>
I s switchport trunk allowed vlan (add|remove|except) <vlist>
I s switchport trunk allowed vlan (all|none)
I s switchport nonegotiate
I s switchport port-security
I s switchport port-security maximum <num>
I s switchport port-security violation (shutdown|restrict|protect)
I s switchport port-security mac-address sticky
I s switchport port-security mac-address sticky <mac>
I s switchport port-security mac-address <mac>
I s spanning-tree portfast
I s spanning-tree bpduguard (enable|disable)
I s spanning-tree bpdufilter (enable|disable)
I s spanning-tree cost <num>
L * login
L * login local
L * password <word>
L * transport input (ssh|telnet|all|none)
L * transport input ssh telnet
L * access-class <word> in
L * exec-timeout <num> <num>
L * logging synchronous
R * router-id <ip>
R * network <ip> <wild> area <num>
R * passive-interface <if>
R * passive-interface default
R * default-information originate
R * redistribute static subnets
R * redistribute connected subnets
V s name <word>
A * <num> <line>
A * permit <line>
A * deny <line>
A * remark <line>
P r network <ip> <mask>
P r default-router <ip>
P r dns-server <ip>
P r dns-server <ip> <ip>
P r domain-name <word>
P r lease <num>
P r lease <num> <num>
P r lease infinite
P r host <ip> <mask>
P r hardware-address <mac>
P r client-identifier <word>
`;
const KW = {
  enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', logout: 'Exit from the EXEC', end: 'Exit to privileged mode', ping: 'Send echo messages',
  traceroute: 'Trace route to destination', show: 'Show running system information', terminal: 'Set terminal line parameters', length: 'Set number of lines on a screen (0 = no paging)',
  configure: 'Enter configuration mode', write: 'Write running configuration to memory', memory: 'Write to NV memory (startup-config)', copy: 'Copy from one file to another', reload: 'Halt and perform a cold restart',
  clear: 'Reset functions', counters: 'Clear counters on one or all interfaces', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration (NVRAM)',
  version: 'System hardware and software status', clock: 'Display the system clock', history: 'Display the session command history', users: 'Display information about terminal lines', logging: 'Show the contents of the logging buffer',
  ip: 'IP information / settings', interface: 'Select an interface to configure / interface status', interfaces: 'Interface status and configuration', brief: 'Brief summary', status: 'Show interface line status',
  trunk: 'Show interface trunk information', switchport: 'Layer 2 switch port settings', counters: 'Show interface counters', errors: 'Show interface error counters', route: 'IP routing table / static route',
  protocols: 'IP routing protocol process parameters', ospf: 'Open Shortest Path First (OSPF)', neighbor: 'Neighbor list', database: 'Database summary', nat: 'NAT configuration / translations', translations: 'Translation entries',
  translation: 'Clear dynamic translation entries', statistics: 'Translation statistics', dhcp: 'DHCP server', binding: 'DHCP address bindings', pool: 'DHCP pool', conflict: 'DHCP address conflicts', 'access-lists': 'List access lists',
  arp: 'ARP table', vlan: 'VLAN commands / VLAN to configure', 'mac': 'MAC configuration', 'address-table': 'MAC forwarding table', 'address': 'Address', dynamic: 'Dynamic entries', 'spanning-tree': 'Spanning tree subsystem',
  summary: 'Summary of port states', 'port-security': 'Port security settings', sticky: 'Sticky (learned and saved) MAC addresses', errdisable: 'Error-disable', recovery: 'Error-disable recovery',
  cdp: 'Discovery protocol: directly connected neighbor devices', lldp: 'Link Layer Discovery Protocol (neighbors)', neighbors: 'Neighbor entries', detail: 'Detailed information', ssh: 'Secure Shell information', line: 'Configure a terminal line / show lines',
  hostname: 'Set system\'s network name', secret: 'Assign the privileged level secret (hashed)', password: 'Assign a password (clear text unless encrypted)', service: 'Modify use of network based services',
  'password-encryption': 'Encrypt system passwords', username: 'Establish User Name Authentication', privilege: 'Set user privilege level', 'domain-name': 'Define the default domain name', 'domain-lookup': 'Enable IP Domain Name System hostname translation',
  'name-server': 'Specify address of name server to use', crypto: 'Encryption module', key: 'Long term key operations', generate: 'Generate new keys', rsa: 'Generate RSA keys', modulus: 'Key size in bits',
  banner: 'Define a login banner', motd: 'Set Message of the Day banner', routing: 'Enable IP routing (Layer 3 switching between VLANs)', 'default-gateway': 'Gateway used when IP routing is off (switch management)',
  ntp: 'Configure NTP', server: 'Configure NTP server', host: 'Logging host / DHCP fixed host address', buffered: 'Set buffered logging parameters', 'snmp-server': 'Modify SNMP parameters', community: 'Enable SNMP; set community string',
  ro: 'Read-only access', rw: 'Read-write access', run: 'Enable the protocol globally', mode: 'Set the mode', pvst: 'Per-VLAN spanning tree', 'rapid-pvst': 'Per-VLAN rapid spanning tree (802.1w)', mst: 'Multiple spanning tree',
  priority: 'Set the bridge priority for the spanning tree (lower = more likely root)', root: 'Configure switch as root', primary: 'Configure this switch as primary root for this spanning tree', portfast: 'Spanning tree portfast (edge port)',
  bpduguard: 'Err-disable the port if a BPDU (another switch) is received', bpdufilter: 'Do not send or receive BPDUs (disables STP protection on the port)', default: 'Apply to all access ports / passive by default',
  cause: 'Enable error disable recovery for an application', 'psecure-violation': 'Recover from port security violation', all: 'All causes / all VLANs', interval: 'Error recovery timer value (seconds)',
  range: 'Configure a range of interfaces', router: 'Enable a routing process', 'excluded-address': 'Prevent DHCP from assigning certain addresses', 'access-list': 'Add an access list entry', standard: 'Standard access list (source only)',
  extended: 'Extended access list (source, destination, protocol, port)', inside: 'Inside interface / inside address translation', outside: 'Outside interface', source: 'Source address translation', list: 'Specify access list describing local addresses',
  overload: 'Overload an address translation (PAT: many inside hosts share one outside address)', static: 'Static translation / static routes', vty: 'Virtual terminal (SSH/telnet sessions)', console: 'Primary terminal line',
  description: 'Interface specific description', shutdown: 'Shutdown the selected interface', 'helper-address': 'Relay DHCP broadcasts to this server (DHCP relay)', 'access-group': 'Apply an access list to the interface',
  in: 'Inbound packets', out: 'Outbound packets', cost: 'Interface cost', 'hello-interval': 'Time between HELLO packets (must match the neighbor)', 'dead-interval': 'Interval after which a neighbor is declared dead (must match)',
  area: 'OSPF area ID', speed: 'Configure speed operation', duplex: 'Configure duplex operation', half: 'Force half-duplex operation', full: 'Force full-duplex operation', auto: 'Enable AUTO negotiation', '10': '10 Mbps', '100': '100 Mbps', '1000': '1000 Mbps',
  encapsulation: 'Set encapsulation type for a sub-interface', dot1q: 'IEEE 802.1Q VLAN tagging', native: 'Native (untagged) VLAN', access: 'Set access mode characteristics / access mode', voice: 'Voice VLAN for an IP phone on this port',
  allowed: 'Set allowed VLAN characteristics when the port is in trunking mode', add: 'Add VLANs to the current list', remove: 'Remove VLANs from the current list', except: 'All VLANs except the following', none: 'No VLANs',
  nonegotiate: 'Do not send DTP negotiation frames', maximum: 'Max secure addresses', violation: 'Security violation mode', shutdown_v: '', restrict: 'Drop and log violating frames', protect: 'Drop violating frames silently',
  'mac-address': 'Secure MAC address', login: 'Enable password checking (login local = use local usernames)', local: 'Local user database', transport: 'Define transport protocols for the line', input: 'Define which protocols to use when connecting to the terminal server',
  telnet: 'TCP/IP Telnet protocol (clear text)', 'access-class': 'Filter connections to this line with an access list', 'exec-timeout': 'Set the EXEC timeout (minutes seconds)', synchronous: 'Synchronized message output',
  'router-id': 'Router-id for this OSPF process', network: 'Enable routing on an IP network / DHCP pool network', 'passive-interface': 'Suppress routing updates (and neighbors) on an interface', 'default-information': 'Distribution of default information',
  originate: 'Distribute a default route', redistribute: 'Redistribute information from another routing protocol', subnets: 'Consider subnets for redistribution', connected: 'Connected networks', name: 'ASCII name of the VLAN',
  permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', 'default-router': 'Default routers handed to clients (option 3)', 'dns-server': 'DNS servers handed to clients (option 6)',
  lease: 'Address lease time', infinite: 'Infinite lease', 'hardware-address': 'Client hardware address (MAC)', 'client-identifier': 'Client identifier', secondary: 'Make this IP address a secondary address', no: 'Negate a command or set its defaults', do: 'To run exec commands in config mode',
  process: 'Reset OSPF process', '*': 'Delete all entries', mac_: '', errdisable_: '', process_: ''
};
const KW2 = { 'input ssh': 'TCP/IP SSH protocol (encrypted)', 'input telnet': 'TCP/IP Telnet protocol (clear text)', 'input all': 'All protocols', 'input none': 'No protocols', 'vlan all': 'All VLANs', 'vlan none': 'No VLANs',
  'cause all': 'Enable timer to recover from all error causes', 'mode access': 'Set trunking mode to ACCESS unconditionally', 'mode trunk': 'Set trunking mode to TRUNK unconditionally', 'violation shutdown': 'Security violation shutdown mode',
  'show ip': 'IP information', 'ip ssh': 'Secure Shell information', 'nat inside': 'Inside interface for address translation', 'nat outside': 'Outside interface for address translation', 'access-group in': 'Inbound packets', 'access-class in': 'Filter incoming connections',
  'bpduguard enable': 'Enable BPDU guard for this interface', 'bpduguard disable': 'Disable BPDU guard for this interface', 'bpdufilter enable': 'Enable BPDU filtering for this interface', 'bpdufilter disable': 'Disable BPDU filtering for this interface',
  'interface vlan': 'VLAN interface (SVI)', 'sticky interface': 'Clear sticky MACs on one interface', 'show interfaces': 'Interface status and configuration', 'show vlan': 'VTP VLAN status', 'show running-config': 'Current operating configuration', 'show spanning-tree': 'Spanning tree topology',
  'shutdown': 'Shutdown the selected interface' };
const PH = { '<ip>': 'A.B.C.D', '<mask>': 'A.B.C.D  Network mask', '<wild>': 'A.B.C.D  Wildcard bits', '<num>': '<number>', '<vlist>': 'WORD  VLAN IDs, e.g. 10,20-30', '<if>': 'Interface, e.g. Gi0/1, Vlan10', '<word>': 'WORD', '<mac>': 'H.H.H  48 bit MAC address',
  '<line>': 'LINE  (rest of the line)', '<range>': 'Interfaces, e.g. Gi0/1 - 8, Gi0/12', '<nh>': 'A.B.C.D  Forwarding router\'s address (or exit interface)' };
const PHOK = { '<ip>': isIp, '<mask>': isMask, '<wild>': isIp, '<num>': t => /^\d+$/.test(t), '<vlist>': t => /^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(t), '<if>': t => !!ifCanon(t), '<word>': t => !!t, '<mac>': t => /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(t),
  '<line>': () => true, '<range>': () => true, '<nh>': t => isIp(t) || !!ifCanon(t) };
function splitPat(p) { const out = []; let cur = '', d = 0; for (const ch of p) { if (ch === '[') d++; if (ch === ']') d--; if (ch === ' ' && !d) { if (cur) out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; }
function expand(p) {
  let res = [[]];
  splitPat(p).forEach(it => {
    let alts;
    if (it[0] === '[') { alts = [[]].concat(expand(it.slice(1, -1))); }
    else if (it[0] === '(') alts = it.slice(1, -1).split('|').map(x => [x]);
    else alts = [[it]];
    const next = []; res.forEach(r => alts.forEach(a => next.push(r.concat(a)))); res = next;
  });
  return res;
}
const G = {};
GRAMMAR.split('\n').forEach(l => {
  const m = /^(\S+) (\S+) (.+)$/.exec(l.trim()); if (!m) return;
  m[1].split('').forEach(mode => expand(m[3]).forEach(toks => {
    (G[mode] = G[mode] || []).push({ toks, ty: m[2] });
    if ('CILRVPA'.includes(mode) && !/^(exit|end)$/.test(toks[0])) for (let k = 1; k <= toks.length; k++) { const t = ['no'].concat(toks.slice(0, k)); if (t[t.length - 1] === '<line>' && k < toks.length) continue; (G[mode]).push({ toks: t, ty: m[2], neg: true }); }
  }));
});
['C', 'I', 'L', 'R', 'V', 'P', 'A'].forEach(md => { G[md] = G[md] || []; ['exit', 'end'].forEach(x => G[md].push({ toks: [x], ty: '*' })); G[md].push({ toks: ['do', '<line>'], ty: '*' }); });
/* de-duplicate */
Object.keys(G).forEach(k => { const seen = new Set(); G[k] = G[k].filter(p => { const s = p.toks.join(' ') + p.ty; if (seen.has(s)) return false; seen.add(s); return true; }); });
const MODE_G = { user: 'U', enable: 'X', config: 'C', if: 'I', range: 'I', subif: 'I', line: 'L', router: 'R', vlan: 'V', acls: 'A', aclx: 'A', pool: 'P' };
const tyOk = (p, d) => p.ty === '*' || (p.ty === 'r' ? d.type === 'router' : d.type === 'switch');

/* turn the typed words into full keywords; returns {toks, err, at, incomplete, ambiguous} */
function preTok(line) {
  let l = line.trim().replace(/\s+/g, ' ');
  l = l.replace(/\b(gigabitethernet|gigabit|gig|gi|g|fastethernet|fa|tengigabitethernet|te|tunnel|tu|loopback|lo|port-channel|po)\s+(\d+(?:\/\d+)*(?:\.\d+)?)\b/gi, '$1$2');
  l = l.replace(/^((?:no |do )?(?:sh\w* (?:run\w* )?)?int\w*(?: \w+)?? )(vlan|vla|vl) (\d+)\b/i, '$1$2$3');
  l = l.replace(/^((?:no )?in?t?e?r?f?a?c?e? )(vlan|vla|vl) (\d+)$/i, '$1$2$3');
  return l ? l.split(' ') : [];
}
function parse(mode, d, words) {
  let cands = (G[mode] || []).filter(p => tyOk(p, d));
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], wl = lc(w);
    const rest = cands.filter(p => p.toks.slice(0, i).includes('<line>') || p.toks.slice(0, i).includes('<range>'));
    if (rest.length && rest.length === cands.length) { out.push(...words.slice(i)); return { toks: out, cands }; }
    cands = cands.filter(p => p.toks.length > i);
    const lits = [...new Set(cands.map(p => p.toks[i]).filter(t => t[0] !== '<' && lc(t).startsWith(wl)))];
    let pick = lits.find(t => lc(t) === wl) || (lits.length === 1 ? lits[0] : null);
    if (!pick && lits.length > 1) {
      const phc = cands.filter(p => p.toks[i][0] === '<' && PHOK[p.toks[i]](w));
      if (!phc.length) return { err: 'ambiguous', at: i, word: w, toks: out };
    }
    if (pick) { cands = cands.filter(p => p.toks[i] === pick); out.push(pick); continue; }
    const phc = cands.filter(p => p.toks[i][0] === '<' && PHOK[p.toks[i]](w));
    if (!phc.length) return { err: 'invalid', at: i, word: w, toks: out };
    cands = phc; out.push(/^<(if|nh)>$/.test(phc[0].toks[i]) && ifCanon(w) ? ifCanon(w) : w);
    if (phc.every(p => /^<(line|range)>$/.test(p.toks[i]))) { out.push(...words.slice(i + 1)); return { toks: out, cands }; }
  }
  const done = cands.filter(p => p.toks.length === words.length || (p.toks.length === words.length + 1 && /^<(line)>$/.test(p.toks[words.length]) && p.toks[0] === 'banner'));
  if (!done.length) return { err: 'incomplete', toks: out, cands, all: cands };
  return { toks: out, cands: done, all: cands };
}
IOS.parse = (mode, d, line) => parse(mode, d, preTok(line));

/* "?" help: what can follow the typed words */
function help(mode, d, line) {
  const partial = !/\s$/.test(line) && line.trim() !== '';
  const words = preTok(line); const last = partial ? words.pop() : null;
  let cands = (G[mode] || []).filter(p => tyOk(p, d));
  if (words.length) { const r = parse(mode, d, words); if (r.err && r.err !== 'incomplete') return '% Unrecognized command'; cands = (r.all || r.cands).filter(p => p.toks.length >= words.length); }
  const i = words.length; const opts = new Map(); let cr = false;
  cands.forEach(p => { if (p.toks.length === i) { cr = true; return; } const t = p.toks[i]; if (!t) return; if (p.toks.slice(0, i).some(x => /^<(line|range)>$/.test(x))) { cr = true; return; } if (partial && (t[0] === '<' || !lc(t).startsWith(lc(last)))) return; opts.set(t, t[0] === '<' ? PH[t] : (KW2[(p.toks[i - 1] || '') + ' ' + t] || KW[t] || '')); });
  if (partial) { return [...opts.keys()].length ? [...opts.keys()].join('  ') : '% Unrecognized command'; }
  const rows = [...opts.entries()].sort((a, b) => (a[0][0] === '<') - (b[0][0] === '<') || a[0].localeCompare(b[0])).map(([k, v]) => '  ' + (k[0] === '<' ? v.split('  ')[0] : k).padEnd(22) + (k[0] === '<' ? (v.split('  ')[1] || '') : v));
  if (cr) rows.push('  <cr>');
  return rows.length ? rows.join('\n') : '% Unrecognized command';
}
/* Tab completion of the last word */
IOS.complete = function (env, text) {
  const c = env.cli; const d = S.dev(env, c.dev); const mode = MODE_G[c.mode];
  if (/\s$/.test(text) || !text.trim()) return null;
  const words = preTok(text); const last = words.pop();
  let cands = (G[mode] || []).filter(p => tyOk(p, d)); if (words.length) { const r = parse(mode, d, words); if (r.err && r.err !== 'incomplete') return null; cands = r.all || r.cands; }
  const lits = [...new Set(cands.map(p => p.toks[words.length]).filter(t => t && t[0] !== '<' && lc(t).startsWith(lc(last))))];
  if (lits.length === 1) return { line: words.concat(lits[0]).join(' ') + ' ' };
  if (lits.length > 1) return { list: lits };
  return null;
};

/* ---------- prompt ---------- */
const SUF = { user: '>', enable: '#', config: '(config)#', if: '(config-if)#', range: '(config-if-range)#', subif: '(config-subif)#', line: '(config-line)#', router: '(config-router)#', vlan: '(config-vlan)#', acls: '(config-std-nacl)#', aclx: '(config-ext-nacl)#', pool: '(dhcp-config)#' };
IOS.prompt = env => { const c = env.cli, d = S.dev(env, c.dev); return (d.hostname || d.name) + SUF[c.mode]; };

/* ---------- the command line ---------- */
function caret(env, line, at) { const w = preTok(line); let pos = 0; for (let i = 0; i < at; i++) pos += w[i].length + 1; return ' '.repeat(IOS.prompt(env).length + pos) + '^\n% Invalid input detected at \'^\' marker.'; }
function cli(env, raw) {
  const c = env.cli, d = ensure(S.dev(env, c.dev)); startupOf(d);
  const line = raw.replace(/\t/g, ' ');
  c.hist = c.hist || []; if (line.trim()) c.hist.push(line.trim());
  if (c.pending) return pending(env, d, c, line.trim());
  const pm = /^(.*?)\s+\|\s*(i|in|inc|incl|include|e|ex|exc|exclude|b|be|beg|begin|s|se|sec|section)\s+(.+)$/i.exec(line);
  if (pm && /^\s*(sh|sho|show|do)\b/i.test(pm[1])) {
    const r0 = cli(env, pm[1]); const txt = typeof r0 === 'string' ? r0 : (r0.e !== undefined ? r0.e : r0.out); if (typeof r0 !== 'string' && r0.e !== undefined) return r0;
    let re; try { re = new RegExp(pm[3].trim(), 'i'); } catch (e) { re = new RegExp(pm[3].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); }
    const lines = String(txt).split('\n'); const k = pm[2][0].toLowerCase();
    if (k === 'i') return lines.filter(x => re.test(x)).join('\n');
    if (k === 'e') return lines.filter(x => !re.test(x)).join('\n');
    if (k === 'b') { const i = lines.findIndex(x => re.test(x)); return i < 0 ? '' : lines.slice(i).join('\n'); }
    const out = []; let on = false; lines.forEach(x => { if (!/^\s/.test(x)) on = re.test(x); if (on) out.push(x); }); return out.join('\n');
  }
  if (/\?$/.test(line.trim())) { const base = line.replace(/\?\s*$/, ''); return help(MODE_G[c.mode], d, base) + (/^do\s/i.test(base) ? '' : ''); }
  if (!line.trim()) return '';
  if (/^\s*!/.test(line)) return '';
  let mode = MODE_G[c.mode];
  let r = parse(mode, d, preTok(line));
  let gl = false;
  if (r.err && 'ILRVPA'.includes(mode)) { const r2 = parse('C', d, preTok(line)); if (!r2.err) { r = r2; gl = true; } }
  if (r.err) {
    if (c.mode === 'user' && !parse('X', d, preTok(line)).err) return caret(env, line, 0).replace('Invalid input detected at \'^\' marker.', 'Invalid input detected at \'^\' marker. (This needs privileged mode: type enable first.)');
    if (r.err === 'ambiguous') return E('% Ambiguous command:  "' + line.trim() + '"');
    if (r.err === 'incomplete') return E('% Incomplete command.');
    return E(caret(env, line, r.at));
  }
  const t = r.toks;
  if (gl) { leaveSub(c); }
  try { return run(env, d, c, t, line); } catch (e) { return E('% Simulator error: ' + e.message); }
}
function leaveSub(c) { c.mode = 'config'; c.ifs = null; c.iface = null; c.pool = null; c.acl = null; c.line = null; c.vlans = null; }
function pending(env, d, c, ans) {
  const p = c.pending; c.pending = null;
  if (p.k === 'reload-save') { if (/^y/i.test(ans)) { IOS.save(env, d); c.pending = { k: 'reload-go' }; return 'Building configuration...\n[OK]\nProceed with reload? [confirm]'; } if (/^n/i.test(ans)) { c.pending = { k: 'reload-go' }; return 'Proceed with reload? [confirm]'; } return '% Please answer \'yes\' or \'no\'.\nSystem configuration has been modified. Save? [yes/no]:'; }
  if (p.k === 'reload-go') { if (ans === '' || /^y/i.test(ans)) { IOS.reload(env, d); env.cli = null; return 'Connection to ' + d.name + ' closed by remote host.\n(' + d.name + ' is restarting. It boots with its startup configuration in about a minute: ssh to it again.)'; } return 'Reload cancelled.'; }
  if (p.k === 'copy-start') { if (ans === '' || /startup-config/i.test(ans)) { IOS.save(env, d); return 'Building configuration...\n[OK]'; } return '%Error opening ' + ans + ' (No such file or directory)'; }
  return '';
}
IOS.save = (env, d) => { d.startup = cfgJson(d); d.saved = true; act(env, 'devsave', d.name); IOS.logAdd(env, d, '%SYS-5-CONFIG_NV: Non-volatile configuration memory has been updated (write memory by it.tech).'); };

function run(env, d, c, t, line) {
  const T = t.join(' '), L = lc(T);
  const mode = c.mode;
  if (t[0] === 'do' && mode !== 'user' && mode !== 'enable') { const sub = t.slice(1).join(' '); const r = parse('X', d, preTok(sub)); if (r.err) return E(r.err === 'incomplete' ? '% Incomplete command.' : '% Invalid input detected at \'^\' marker.'); return run(env, d, Object.assign({}, c, { mode: 'enable', _do: c }), r.toks, sub); }
  if (t[0] === 'exit' || t[0] === 'logout') {
    if (t[0] === 'exit' && !['user', 'enable', 'config'].includes(mode)) { leaveSub(c); return ''; }
    if (t[0] === 'exit' && mode === 'config') { c.mode = 'enable'; return ''; }
    env.cli = null; act(env, 'sshexit', d.name); return 'Connection to ' + d.name + ' closed.';
  }
  if (t[0] === 'end') { leaveSub(c); c.mode = 'enable'; return ''; }
  if (mode === 'user' || mode === 'enable') return execCmd(env, d, c, t, L);
  if (t[0] === 'no' && mode === 'aclx' || t[0] === 'no' && mode === 'acls') { if (/^\d+$/.test(t[1]) && t.length === 2) return aclMode(env, d, c, t.slice(1), true); }
  const no = t[0] === 'no'; const tt = no ? t.slice(1) : t;
  if (mode === 'config' || ['interface', 'router', 'line', 'vlan', 'hostname'].includes(tt[0]) && !MODEONLY(mode, tt)) return global(env, d, c, tt, no, line);
  if (mode === 'if' || mode === 'range' || mode === 'subif') return ifMode(env, d, c, tt, no);
  if (mode === 'line') return lineMode(env, d, c, tt, no);
  if (mode === 'router') return routerMode(env, d, c, tt, no);
  if (mode === 'vlan') return vlanMode(env, d, c, tt, no);
  if (mode === 'acls' || mode === 'aclx') return aclMode(env, d, c, tt, no);
  if (mode === 'pool') return poolMode(env, d, c, tt, no);
  return E('% Invalid input detected at \'^\' marker.');
}
const MODEONLY = (mode, tt) => (mode === 'router' && tt[0] === 'network') || (mode === 'pool' && tt[0] === 'network');

/* ---------- EXEC ---------- */
function execCmd(env, d, c, t, L) {
  if (t[0] === 'enable') { if (c.mode === 'user') { c.mode = 'enable'; act(env, 'devenable', d.name); } return ''; }
  if (t[0] === 'disable') { c.mode = 'user'; return ''; }
  if (t[0] === 'terminal') return '';
  if (t[0] === 'ping') return IOS.devPing(env, d, t[1]);
  if (t[0] === 'traceroute') return IOS.devTrace(env, d, t[1]);
  if (t[0] === 'show') return IOS.show(env, d, t.slice(1), c);
  if (c.mode === 'user') return E('% Invalid input detected at \'^\' marker. (Type enable first.)');
  if (L === 'configure terminal') { c.mode = 'config'; act(env, 'devconf', d.name); return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }
  if (L === 'write memory' || L === 'write' || L === 'copy running-config startup-config') { if (L.startsWith('copy')) { c.pending = { k: 'copy-start' }; return 'Destination filename [startup-config]? (press Enter)'; } IOS.save(env, d); return 'Building configuration...\n[OK]'; }
  if (L === 'copy startup-config running-config') { const st = startupOf(d); if (!st) return E('%% Non-volatile configuration memory invalid or not present'); const keep = d.log.slice(); IOS.reload(env, d); d.log = keep; d.reloads--; act(env, 'devcopystart', d.name); return 'Destination filename [running-config]?\n' + (st.length % 900 + 1200) + ' bytes copied in 0.084 secs\n(Startup settings merged into the running config.)'; }
  if (L === 'reload') { const sv = d.startup !== null && d.startup === cfgJson(d); if (!sv) { c.pending = { k: 'reload-save' }; return 'System configuration has been modified. Save? [yes/no]:'; } c.pending = { k: 'reload-go' }; return 'Proceed with reload? [confirm]'; }
  if (t[0] === 'clear') return clearCmd(env, d, t.slice(1));
  return E('% Invalid input detected at \'^\' marker.');
}
function clearCmd(env, d, t) {
  const L = t.join(' ');
  if (L.startsWith('counters')) { (d.ports ? Object.values(d.ports) : Object.values(d.ifs)).forEach(p => { p.cnt = {}; }); act(env, 'devclear', d.name, { what: 'counters' }); return 'Clear "show interface" counters on all interfaces [confirm]\n[OK]'; }
  if (L === 'logging') { d.log = []; return 'Clear logging buffer [confirm]\n[OK]'; }
  if (L.startsWith('mac address-table dynamic')) { const i = t[4]; Object.keys(d.ports).forEach(k => { if (!i || k === i) d.ports[k].dyn = []; }); act(env, 'macclear', d.name); IOS.sync(env); return ''; }
  if (L.startsWith('port-security sticky')) { const i = t[3]; Object.keys(d.ports).forEach(k => { if (!i || k === i) { const p = d.ports[k]; p.secMacs = p.secMacs.filter(x => !x.sticky); } }); act(env, 'stickyclear', d.name, { i }); changed(env, d, 'cleared sticky MACs' + (i ? ' on ' + i : '')); return ''; }
  if (L.startsWith('errdisable interface')) { const p = d.ports[t[2]]; if (!p) return E('% Invalid interface'); p.err = false; p.errCause = ''; act(env, 'errclear', d.name, { i: t[2] }); IOS.sync(env); return ''; }
  if (L.startsWith('ip nat translation')) { d.nat.trans = []; act(env, 'natclear', d.name); return ''; }
  if (L.startsWith('ip dhcp binding')) { d.dhcp = d.dhcp.filter(b => b.manual); act(env, 'dhcpclear', d.name); return ''; }
  if (L.startsWith('ip ospf process')) { return 'Reset ALL OSPF processes? [no]: yes'; }
  return E('% Invalid input');
}

/* ---------- global config ---------- */
function getIf(d, name) {
  if (d.type === 'router') return d.ifs[name] ? { k: 'rif', o: d.ifs[name] } : null;
  if (d.ports[name]) return { k: 'port', o: d.ports[name] };
  if (d.svis[name]) return { k: 'svi', o: d.svis[name] };
  return null;
}
IOS.getIf = getIf;
function parseRange(d, s) {
  const out = []; const parts = s.replace(/\s*-\s*/g, '-').split(/\s*,\s*/);
  let pre = null;
  for (const p0 of parts) {
    const p = p0.replace(/\s+/g, '');
    let m = /^([a-z]+)(\d+\/)(\d+)(?:-(\d+))?$/i.exec(p); let base, a, b;
    if (m) { const ic = ifCanon(m[1] + m[2] + m[3]); if (!ic) return null; base = ic.replace(/\d+$/, ''); a = +m[3]; b = m[4] ? +m[4] : a; pre = base; }
    else if ((m = /^(\d+)(?:-(\d+))?$/.exec(p)) && pre) { base = pre; a = +m[1]; b = m[2] ? +m[2] : a; }
    else return null;
    for (let i = a; i <= b; i++) { const k = base + i; if (!getIf(d, k)) return null; out.push(k); }
  }
  return out.length ? out : null;
}
function global(env, d, c, t, no, line) {
  const L = t.join(' ');
  const k0 = t[0];
  if (k0 === 'interface') {
    if (t[1] === 'range') { const l = parseRange(d, t.slice(2).join(' ')); if (!l) return E('% Invalid interface range. Example: interface range Gi0/1 - 8'); if (no) return E('% Incomplete command.'); c.mode = 'range'; c.ifs = l; c.iface = l[0]; return ''; }
    const nm = t[1];
    if (no) { if (d.type === 'router' && /\./.test(nm) && d.ifs[nm]) { delete d.ifs[nm]; changed(env, d, 'removed ' + nm); return ''; } if (d.svis && d.svis[nm]) { delete d.svis[nm]; changed(env, d, 'removed ' + nm); return ''; } if (d.type === 'router' && /^(Loopback|Tunnel)/.test(nm) && d.ifs[nm]) { delete d.ifs[nm]; changed(env, d, 'removed ' + nm); return ''; } return E('% Physical interfaces cannot be removed.'); }
    if (!getIf(d, nm)) {
      if (d.type === 'router' && /^(Gi|Fa)\d+\/\d+\.\d+$/.test(nm) && d.ifs[nm.split('.')[0]]) { d.ifs[nm] = { desc: '', ip: '', mask: '', admin: true, link: true, sub: true, encap: 0, speed: 'auto', duplex: 'auto', helper: [], ospf: {} }; changed(env, d, 'created ' + nm); }
      else if (d.type === 'router' && /^Loopback\d+$/.test(nm)) { d.ifs[nm] = { desc: '', ip: '', mask: '', admin: true, link: true, speed: 'auto', duplex: 'auto', helper: [], ospf: {} }; changed(env, d, 'created ' + nm); }
      else if (d.type === 'switch' && /^Vlan\d+$/.test(nm)) { d.svis[nm] = { ip: '', mask: '', admin: true, helper: [], desc: '' }; changed(env, d, 'created ' + nm); }
      else return E('% Invalid interface ' + nm + '. Use show ip interface brief' + (d.type === 'switch' ? ' or show interfaces status' : '') + ' to list them.');
    }
    c.mode = /\./.test(nm) ? 'subif' : 'if'; c.ifs = [nm]; c.iface = nm; return '';
  }
  if (k0 === 'router') { if (no) { if (!d.ospf) return E('% OSPF not running'); d.ospf = null; changed(env, d, 'removed OSPF'); return ''; } if (!d.ospf) { d.ospf = { pid: +t[2], rid: '', nets: [], passive: [], passiveDefault: false, noPassive: [], defOrig: false, redist: {} }; changed(env, d, 'router ospf ' + t[2]); } else if (d.ospf.pid !== +t[2]) return E('% This device already runs OSPF process ' + d.ospf.pid + '. Use router ospf ' + d.ospf.pid + '.'); c.mode = 'router'; return ''; }
  if (k0 === 'line') { if (no) return E('% Invalid input'); c.line = t[1] === 'vty' ? 'vty' : 'con'; c.mode = 'line'; return ''; }
  if (k0 === 'vlan') { const l = vlist(t[1]); if (!l.length) return E('% Bad VLAN list'); if (no) { l.forEach(v => { if (v === 1) return; delete d.vlans[v]; }); changed(env, d, 'deleted VLAN ' + vfmt(l)); act(env, 'vlandel', d.name, { v: l }); return ''; } l.forEach(v => { if (!d.vlans[v]) d.vlans[v] = 'VLAN' + String(v).padStart(4, '0'); }); changed(env, d, 'vlan ' + vfmt(l)); act(env, 'vlanadd', d.name, { v: l }); c.mode = 'vlan'; c.vlans = l; return ''; }
  if (k0 === 'hostname') { if (no) d.hostname = 'Switch'; else d.hostname = t[1]; changed(env, d, 'hostname'); return ''; }
  if (k0 === 'enable') { if (t[1] === 'secret') d.secret = no ? '' : t[2]; else d.enablePw = no ? '' : t[2]; changed(env, d, 'enable ' + t[1]); act(env, 'enable' + t[1], d.name, { no }); return ''; }
  if (L === 'service password-encryption') { d.svcEnc = !no; changed(env, d, 'service password-encryption'); act(env, 'pwenc', d.name, { no }); return ''; }
  if (k0 === 'username') { if (no) { if (!d.users[t[1]]) return E('% User not found'); delete d.users[t[1]]; } else d.users[t[1]] = { priv: t[2] === 'privilege' ? +t[3] : 1, secret: t.includes('secret') }; changed(env, d, 'username ' + t[1]); act(env, 'username', d.name, { u: t[1], no }); return ''; }
  if (L.startsWith('ip domain-name')) { d.domain = no ? '' : t[2]; changed(env, d, 'domain'); return ''; }
  if (L === 'ip domain-lookup') { d.domainLookup = !no; changed(env, d, 'domain-lookup'); return ''; }
  if (L.startsWith('ip name-server')) { if (no) d.nameServers = t[2] ? d.nameServers.filter(x => x !== t[2]) : []; else if (!d.nameServers.includes(t[2])) d.nameServers.push(t[2]); changed(env, d, 'name-server'); return ''; }
  if (k0 === 'crypto') { if (no) { d.rsa = false; changed(env, d, 'rsa removed'); return ''; } d.rsa = true; act(env, 'rsa', d.name); IOS.logAdd(env, d, '%SSH-5-ENABLED: SSH 2.0 has been enabled'); return 'The name for the keys will be: ' + (d.hostname || d.name) + '.' + (d.domain || 'karakhouse.local') + '\n% The key modulus size is ' + (t[5] || 2048) + ' bits\n% Generating ' + (t[5] || 2048) + ' bit RSA keys, keys will be non-exportable...\n[OK] (elapsed time was 2 seconds)'; }
  if (L.startsWith('ip ssh version')) { d.sshv = no ? 2 : +t[3]; changed(env, d, 'ssh version'); return ''; }
  if (k0 === 'banner') { d.banner = no ? '' : t.slice(2).join(' ').replace(/^\^C|\^C$/g, '').replace(/^#|#$/g, ''); changed(env, d, 'banner'); return ''; }
  if (L.startsWith('ip route')) return ipRoute(env, d, t.slice(2), no);
  if (L === 'ip routing') { d.ipRouting = !no; changed(env, d, (no ? 'no ' : '') + 'ip routing'); act(env, 'iprouting', d.name, { on: !no }); return ''; }
  if (L.startsWith('ip default-gateway')) { d.defaultGw = no ? '' : t[2]; changed(env, d, 'default-gateway'); return ''; }
  if (k0 === 'ntp') { if (no) d.ntp = d.ntp.filter(x => x !== t[2]); else if (!d.ntp.includes(t[2])) d.ntp.push(t[2]); changed(env, d, 'ntp'); return ''; }
  if (L.startsWith('logging host')) { if (no) d.logHosts = d.logHosts.filter(x => x !== t[2]); else if (!d.logHosts.includes(t[2])) d.logHosts.push(t[2]); changed(env, d, 'logging host'); return ''; }
  if (L === 'logging buffered') { d.logBuf = !no; changed(env, d, 'logging buffered'); return ''; }
  if (k0 === 'snmp-server') { d.snmp = d.snmp.filter(x => x.c !== t[2]); if (!no) d.snmp.push({ c: t[2], rw: t[3] === 'rw' }); changed(env, d, 'snmp community'); act(env, 'snmp', d.name, { c: t[2], no }); return ''; }
  if (L === 'cdp run') { d.cdp = !no; changed(env, d, 'cdp'); return ''; }
  if (L === 'lldp run') { d.lldp = !no; changed(env, d, 'lldp'); return ''; }
  if (k0 === 'spanning-tree') {
    if (t[1] === 'mode') { d.stp.mode = no ? 'rapid-pvst' : t[2]; changed(env, d, 'stp mode'); return ''; }
    if (t[1] === 'vlan') { const l = vlist(t[2]); if (t[3] === 'priority') { const p = +t[4]; if (!no && (p % 4096 || p > 61440)) return E('% Bridge Priority must be in increments of 4096. Allowed values are: 0 4096 8192 ... 61440'); l.forEach(v => { if (no) delete d.stp.prio[v]; else d.stp.prio[v] = p; }); } else if (t[3] === 'root') l.forEach(v => { d.stp.prio[v] = 24576; }); else l.forEach(v => { d.stp.off = d.stp.off.filter(x => x !== v); if (no) d.stp.off.push(v); }); changed(env, d, 'spanning-tree vlan ' + t[2]); act(env, 'stpvlan', d.name, { v: l, no }); return ''; }
    if (t[1] === 'portfast' && t[2] === 'default') { d.stp.pfDefault = !no; changed(env, d, 'portfast default'); return ''; }
    if (t[1] === 'portfast' && t[2] === 'bpduguard') { d.stp.bpduDefault = !no; changed(env, d, 'bpduguard default'); act(env, 'bpduguard', d.name, { all: true, no }); return ''; }
  }
  if (k0 === 'errdisable') { if (t[2] === 'cause') { d.errRec.causes = d.errRec.causes.filter(x => x !== t[3]); if (!no) d.errRec.causes.push(t[3]); } else d.errRec.interval = no ? 300 : +t[3]; changed(env, d, 'errdisable recovery'); act(env, 'errrec', d.name, { cause: t[3], no }); return ''; }
  if (L.startsWith('ip dhcp pool')) { if (no) { if (!d.pools[t[3]]) return E('% Pool ' + t[3] + ' does not exist'); delete d.pools[t[3]]; changed(env, d, 'deleted DHCP pool ' + t[3]); return ''; } d.pools[t[3]] = d.pools[t[3]] || { name: t[3] }; c.pool = t[3]; c.mode = 'pool'; return ''; }
  if (L.startsWith('ip dhcp excluded-address')) { const lo = t[3], hi = t[4] || t[3]; if (no) { const b = d.excluded.length; d.excluded = d.excluded.filter(x => !(x.lo === lo && (!t[4] || x.hi === hi))); if (b === d.excluded.length) return E('% Range [' + lo + ', ' + hi + '] is not in the database.'); } else { if (n(hi) < n(lo)) return E('% Invalid range'); d.excluded.push({ lo, hi }); } changed(env, d, 'excluded-address'); act(env, 'dhcpexcl', d.name, { lo, hi, no }); IOS.dhcpRetry(env); return ''; }
  if (L.startsWith('ip access-list')) { const id = t[3]; if (no) { if (!d.acls[id]) return E('% Access list not found'); delete d.acls[id]; delete d.aclType[id]; changed(env, d, 'deleted ACL ' + id); act(env, 'acldelete', d.name, { id }); return ''; } if (d.acls[id] && d.aclType[id] !== t[2]) return E('% A ' + d.aclType[id] + ' access list named ' + id + ' already exists'); d.acls[id] = d.acls[id] || []; d.aclType[id] = t[2]; c.acl = id; c.mode = t[2] === 'standard' ? 'acls' : 'aclx'; return ''; }
  if (k0 === 'access-list') { const id = t[1]; if (no) { if (!d.acls[id]) return E('% Access list not found'); delete d.acls[id]; delete d.aclType[id]; changed(env, d, 'deleted ACL ' + id); act(env, 'acldelete', d.name, { id }); return ''; } const typ = +id < 100 || (+id >= 1300 && +id <= 1999) ? 'standard' : 'extended'; d.acls[id] = d.acls[id] || []; d.aclType[id] = typ; const r = aclLine(t.slice(2), typ); if (r.e) return E(r.e); r.seq = (d.acls[id].reduce((a, x) => Math.max(a, x.seq), 0) || 0) + 10; d.acls[id].push(r); changed(env, d, 'access-list ' + id); act(env, 'acladd', d.name, { id }); return ''; }
  if (L.startsWith('ip nat inside source')) {
    if (t[4] === 'list') { const rule = { type: 'list', list: t[5], iface: t[7], overload: true }; if (!d.ifs[t[7]]) return E('% Invalid interface ' + t[7]); if (no) { const b = d.nat.rules.length; d.nat.rules = d.nat.rules.filter(x => !(x.type === 'list' && x.list === t[5] && x.iface === t[7])); if (b === d.nat.rules.length) return E('%Translation not found'); } else { d.nat.rules = d.nat.rules.filter(x => !(x.type === 'list' && x.iface === t[7])); d.nat.rules.push(rule); } changed(env, d, 'nat rule'); act(env, 'natrule', d.name, { no }); return ''; }
    if (t[4] === 'static') { if (no) d.nat.rules = d.nat.rules.filter(x => !(x.type === 'static' && x.local === t[5])); else d.nat.rules.push({ type: 'static', local: t[5], global: t[6] }); changed(env, d, 'nat static'); return ''; }
  }
  return E('% Invalid input detected at \'^\' marker.');
}
function ipRoute(env, d, a, no) {
  const [dst, mask, nh, ad] = a;
  if (dst && mask && !isMask(mask)) return E('% Inconsistent address and mask');
  if (dst && mask && netAddr(dst, mask) !== dst) return E('%Inconsistent address and mask (did you mean ' + netAddr(dst, mask) + '?)');
  if (no) {
    const b = d.routes.length; d.routes = d.routes.filter(r => !(r.dst === dst && (!mask || r.mask === mask) && (!nh || r.nh === nh || r.iface === nh)));
    if (b === d.routes.length) return E('%No matching route to delete'); changed(env, d, 'no ip route ' + dst); act(env, 'routedel', d.name, { dst, nh }); return '';
  }
  const isIf = !isIp(nh); if (isIf && !getIf(d, nh)) return E('% Invalid interface ' + nh);
  d.routes = d.routes.filter(r => !(r.dst === dst && r.mask === mask && (r.nh === nh || r.iface === nh)));
  d.routes.push(Object.assign({ dst, mask, ad: +(ad || 1) }, isIf ? { iface: nh, nh: '' } : { nh }));
  d.routes.sort((x, y) => n(x.dst) - n(y.dst) || x.ad - y.ad);
  changed(env, d, 'ip route ' + dst + ' ' + mask + ' ' + nh); act(env, 'routeadd', d.name, { dst, mask, nh, ad: +(ad || 1) }); return '';
}
/* ACL line parser: standard "permit 10.0.0.0 0.0.0.255 | host X | any"; extended "permit tcp any host 10.0.0.45 eq 1433" */
const PORTN = { www: 80, http: 80, https: 443, ssh: 22, telnet: 23, domain: 53, smtp: 25, ftp: 21, snmp: 161, ntp: 123, bootps: 67 };
function addrSpec(w, i) { if (w[i] === 'any') return { a: 'any', w: '', n: 1 }; if (w[i] === 'host' && isIp(w[i + 1])) return { a: w[i + 1], w: '0.0.0.0', n: 2 }; if (isIp(w[i]) && isIp(w[i + 1])) return { a: w[i], w: w[i + 1], n: 2 }; if (isIp(w[i])) return { a: w[i], w: '0.0.0.0', n: 1 }; return null; }
function aclLine(w, typ) {
  w = w.map(lc); const action = w[0]; if (!/^(permit|deny)$/.test(action)) return { e: '% Use permit or deny (or remark)' };
  if (typ === 'standard') { const s = addrSpec(w, 1); if (!s) return { e: '% Standard ACL: permit|deny <source> [wildcard] | host <ip> | any' }; return { action, src: s.a, wild: s.w, std: true, log: w.includes('log') }; }
  const proto = w[1]; if (!/^(ip|tcp|udp|icmp)$/.test(proto)) return { e: '% Extended ACL: permit|deny ip|tcp|udp|icmp <source> <destination> [eq <port>]' };
  const s = addrSpec(w, 2); if (!s) return { e: '% Bad source. Use any, host A.B.C.D, or A.B.C.D wildcard' }; const dd = addrSpec(w, 2 + s.n); if (!dd) return { e: '% Bad destination. Use any, host A.B.C.D, or A.B.C.D wildcard' };
  const k = 2 + s.n + dd.n; let port = ''; if (w[k] === 'eq') { port = PORTN[w[k + 1]] || +w[k + 1]; if (!port) return { e: '% Bad port' }; }
  return { action, proto, src: s.a, wild: s.w, dst: dd.a, dwild: dd.w, port: port ? String(port) : '', log: w.includes('log') };
}
IOS.aclLine = aclLine;

/* ---------- interface config ---------- */
function ifMode(env, d, c, t, no) {
  const L = t.join(' '); const list = c.ifs || [c.iface]; let out = '';
  for (const nm of list) { const r = ifOne(env, d, nm, t, no, L); if (r && r.e) return r; if (r) out += (out ? '\n' : '') + r; }
  return out;
}
function ifOne(env, d, nm, t, no, L) {
  const x = getIf(d, nm); if (!x) return E('% Invalid interface'); const o = x.o; const isPort = x.k === 'port';
  const ch = what => changed(env, d, nm + ' ' + what);
  if (t[0] === 'description') { o.desc = no ? '' : t.slice(1).join(' '); ch('description'); return ''; }
  if (t[0] === 'shutdown') {
    if (!no) { o.admin = false; ch('shutdown'); act(env, 'ifshut', d.name, { i: nm }); return '%LINK-5-CHANGED: Interface ' + longIf(nm) + ', changed state to administratively down\n%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + longIf(nm) + ', changed state to down'; }
    o.admin = true; if (isPort) { o.err = false; o.errCause = ''; } ch('no shutdown'); act(env, 'ifnoshut', d.name, { i: nm });
    const st = isPort ? IOS.portUp(env, d, nm) : x.k === 'svi' ? IOS.sviUp(env, d, nm) : (o.link !== false && (!o.sub || d.ifs[nm.split('.')[0]].admin));
    let msg = '%LINK-3-UPDOWN: Interface ' + longIf(nm) + ', changed state to ' + (st ? 'up' : 'down') + (st ? '\n%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + longIf(nm) + ', changed state to up' : '');
    if (isPort && o.err) msg += '\n' + d.log.slice(0, 2).reverse().map(x => x.replace(/^\S+\s+\S+\s+\S+:\s*/, '')).join('\n');
    return msg;
  }
  if (t[0] === 'speed') { o.speed = no ? 'auto' : t[1]; ch('speed ' + o.speed); act(env, 'ifspeed', d.name, { i: nm, v: o.speed }); return ''; }
  if (t[0] === 'duplex') { o.duplex = no ? 'auto' : t[1]; ch('duplex ' + o.duplex); act(env, 'ifduplex', d.name, { i: nm, v: o.duplex }); return ''; }
  if (t[0] === 'cdp') { o.nocdp = no; ch('cdp'); return ''; }
  if (t[0] === 'ip' && t[1] === 'address') {
    if (isPort && !o.routed) return E('% IP addresses may not be configured on L2 links. (Use no switchport first, or configure an SVI: interface vlan <n>.)');
    if (no) { o.ip = ''; o.mask = ''; ch('no ip address'); return ''; }
    if (!isMask(t[3])) return E('% Bad mask ' + t[3]); if (netAddr(t[2], t[3]) === t[2] && lenOf(t[3]) < 31) return E('Bad mask /' + lenOf(t[3]) + ' for address ' + t[2]);
    const clash = IOS.ifList(d).find(([k, i]) => k !== nm && i.ip && inNet(t[2], i.ip, i.mask) && inNet(i.ip, t[2], t[3])); if (clash) return E('% ' + netAddr(t[2], t[3]) + ' overlaps with ' + clash[0]);
    o.ip = t[2]; o.mask = t[3]; ch('ip address ' + t[2]); act(env, 'ifip', d.name, { i: nm, ip: t[2] }); return '';
  }
  if (t[0] === 'ip' && t[1] === 'helper-address') { if (isPort && !o.routed) return E('% Invalid input: helper-address goes on the SVI (interface vlan <n>) or a routed interface.'); if (no) o.helper = t[2] ? o.helper.filter(h => h !== t[2]) : []; else if (!o.helper.includes(t[2])) o.helper.push(t[2]); ch('helper-address'); act(env, 'helper', d.name, { i: nm, ip: t[2], no }); IOS.dhcpRetry(env); return ''; }
  if (t[0] === 'ip' && t[1] === 'nat') { o.nat = no ? '' : t[2]; ch('ip nat ' + (no ? 'removed' : t[2])); act(env, 'ifnat', d.name, { i: nm, v: o.nat }); return ''; }
  if (t[0] === 'ip' && t[1] === 'access-group') { const dir = t[3] || 'in'; const tab = dir === 'out' ? d.aclOut : d.aclIn; if (no) delete tab[nm]; else tab[nm] = t[2]; ch('access-group ' + dir); act(env, no ? 'aclunapply' : 'aclapply', d.name, { i: nm, dir }); return ''; }
  if (t[0] === 'ip' && t[1] === 'ospf') {
    o.ospf = o.ospf || {};
    if (t[2] === 'cost') { if (no) delete o.ospf.cost; else o.ospf.cost = +t[3]; }
    else if (t[2] === 'hello-interval') { if (no) delete o.ospf.hello; else o.ospf.hello = +t[3]; }
    else if (t[2] === 'dead-interval') { if (no) delete o.ospf.dead; else o.ospf.dead = +t[3]; }
    else { if (no) { delete o.ospf.area; delete o.ospf.pid; } else { o.ospf.pid = +t[2]; o.ospf.area = +t[4]; } }
    ch('ip ospf ' + t[2]); act(env, 'ifospf', d.name, { i: nm }); return '';
  }
  if (t[0] === 'encapsulation') { if (!o.sub) return E('% Configuring IEEE 802.1Q encapsulation on the main interface is not allowed (use a sub-interface, e.g. interface Gi0/2.10).'); o.encap = no ? 0 : +t[2]; o.nativeTag = t[3] === 'native'; ch('encapsulation dot1q ' + t[2]); return ''; }
  if (!isPort) return E('% Invalid input detected at \'^\' marker. (This is a switch port command.)');
  /* layer 2 port */
  if (L === 'switchport') { o.routed = !!no; if (no) { o.ip = ''; o.mask = ''; } ch(no ? 'no switchport (routed port)' : 'switchport'); return ''; }
  if (o.routed && t[0] === 'switchport') return E('% Interface is a routed port (no switchport). Type switchport first.');
  if (t[0] === 'switchport' && t[1] === 'mode') { o.mode = no ? 'access' : t[2]; if (o.mode === 'trunk' && o.allowed === undefined) o.allowed = 'all'; ch('mode ' + o.mode); act(env, 'swmode', d.name, { i: nm, v: o.mode }); return ''; }
  if (t[0] === 'switchport' && t[1] === 'access') { const v = no ? 1 : +t[3]; if (!d.vlans[v]) { d.vlans[v] = 'VLAN' + String(v).padStart(4, '0'); ch('access vlan ' + v); act(env, 'accessvlan', d.name, { i: nm, v }); return '% Access VLAN does not exist. Creating vlan ' + v; } o.vlan = v; ch('access vlan ' + v); act(env, 'accessvlan', d.name, { i: nm, v }); return ''; }
  if (t[0] === 'switchport' && t[1] === 'voice') { o.voice = no ? 0 : +t[3]; if (o.voice && !d.vlans[o.voice]) d.vlans[o.voice] = 'VLAN' + String(o.voice).padStart(4, '0'); ch('voice vlan ' + o.voice); act(env, 'voicevlan', d.name, { i: nm, v: o.voice }); return ''; }
  if (t[0] === 'switchport' && t[1] === 'trunk') {
    if (t[2] === 'encapsulation') { ch('trunk encapsulation'); return ''; }
    if (t[2] === 'native') { o.native = no ? 1 : +t[4]; ch('native vlan ' + o.native); act(env, 'nativevlan', d.name, { i: nm, v: o.native }); return ''; }
    if (t[2] === 'allowed') {
      const op = t[4], cur = allowedList(o);
      if (no) o.allowed = 'all';
      else if (op === 'all' || op === 'none') o.allowed = op;
      else if (op === 'add') o.allowed = cur === null ? 'all' : vfmt([...new Set(cur.concat(vlist(t[5])))]);
      else if (op === 'remove') { const base = cur === null ? vlist('1-4094') : cur; o.allowed = vfmt(base.filter(v => !vlist(t[5]).includes(v))); }
      else if (op === 'except') o.allowed = vfmt(vlist('1-4094').filter(v => !vlist(t[5]).includes(v)));
      else o.allowed = vfmt(vlist(op));
      if (o.allowed === '1-4094') o.allowed = 'all';
      ch('trunk allowed ' + o.allowed); act(env, 'trunkallowed', d.name, { i: nm, v: o.allowed, op: op || '' }); return '';
    }
  }
  if (L === 'switchport nonegotiate') { o.nonego = !no; ch('nonegotiate'); return ''; }
  if (t[0] === 'switchport' && t[1] === 'port-security') {
    if (t.length === 2) { if (!no && o.mode !== 'access') return E('Command rejected: ' + longIf(nm) + ' is a dynamic port. (Set switchport mode access first.)'); o.sec = !no; if (no) { o.err = o.errCause === 'psecure-violation' ? false : o.err; } ch('port-security ' + (no ? 'disabled' : 'enabled')); act(env, no ? 'nosec' : 'sec', d.name, { i: nm }); return ''; }
    if (t[2] === 'maximum') { o.secMax = no ? 1 : +t[3]; ch('port-security maximum ' + o.secMax); act(env, 'secmax', d.name, { i: nm, v: o.secMax }); return ''; }
    if (t[2] === 'violation') { o.secViol = no ? 'shutdown' : t[3]; ch('violation ' + o.secViol); act(env, 'secviol', d.name, { i: nm, v: o.secViol }); return ''; }
    if (t[2] === 'mac-address') {
      if (t[3] === 'sticky' && t.length === 4) { o.sticky = !no; if (no) o.secMacs = o.secMacs.filter(m => !m.sticky); else { o.secMacs = o.secMacs.concat((o.dyn || []).map(m => ({ mac: m, sticky: true }))); o.dyn = []; } ch('sticky ' + (no ? 'off' : 'on')); act(env, 'sticky', d.name, { i: nm, no }); return ''; }
      const mac = lc(t[3] === 'sticky' ? t[4] : t[3]);
      if (no) { const b = o.secMacs.length; o.secMacs = o.secMacs.filter(m => m.mac !== mac); if (b === o.secMacs.length) return E('% Secure MAC address ' + mac + ' not found on ' + nm); ch('removed secure MAC ' + mac); act(env, 'secmacdel', d.name, { i: nm, mac }); return ''; }
      if (o.secMacs.length >= o.secMax) return E('% Total secure MAC addresses on interface ' + longIf(nm) + ' has reached maximum limit.');
      o.secMacs.push({ mac, sticky: t[3] === 'sticky' }); ch('secure MAC ' + mac); act(env, 'secmacadd', d.name, { i: nm, mac }); return '';
    }
  }
  if (t[0] === 'spanning-tree') {
    if (t[1] === 'portfast') { o.portfast = !no; ch('portfast'); act(env, 'portfast', d.name, { i: nm, no }); return no ? '' : '%Warning: portfast should only be enabled on ports connected to a single host. Connecting hubs, concentrators, switches, bridges, etc... to this interface when portfast is enabled, can cause temporary bridging loops.\n%Portfast has been configured on ' + longIf(nm) + ' but will only have effect when the interface is in a non-trunking mode.'; }
    if (t[1] === 'bpduguard') { o.bpduguard = !no && t[2] === 'enable'; ch('bpduguard'); act(env, 'bpduguard', d.name, { i: nm, v: o.bpduguard }); return ''; }
    if (t[1] === 'bpdufilter') { o.bpdufilter = !no && t[2] === 'enable'; ch('bpdufilter'); act(env, 'bpdufilter', d.name, { i: nm, v: o.bpdufilter }); return ''; }
    if (t[1] === 'cost') { o.cost = no ? 0 : +t[2]; ch('stp cost'); return ''; }
  }
  return E('% Invalid input detected at \'^\' marker.');
}
function lineMode(env, d, c, t, no) {
  const ln = d.lines[c.line]; const L = t.join(' ');
  if (t[0] === 'login') { ln.login = no ? '' : t[1] === 'local' ? 'local' : 'password'; }
  else if (t[0] === 'password') ln.pw = no ? '' : t[1];
  else if (t[0] === 'transport') { ln.transport = no ? 'all' : t.slice(2).join(' '); act(env, 'transport', d.name, { v: ln.transport }); }
  else if (t[0] === 'access-class') { ln.acl = no ? '' : t[1]; act(env, 'accessclass', d.name, { v: ln.acl }); }
  else if (t[0] === 'exec-timeout') ln.timeout = no ? '10 0' : t[1] + ' ' + t[2];
  else if (L === 'logging synchronous') ln.sync = !no;
  else return E('% Invalid input');
  changed(env, d, 'line ' + c.line + ' ' + t[0]); return '';
}
function routerMode(env, d, c, t, no) {
  const o = d.ospf;
  if (t[0] === 'router-id') { o.rid = no ? '' : t[1]; changed(env, d, 'router-id'); return 'Reload or use "clear ip ospf process" command, for this to take effect'; }
  if (t[0] === 'network') { if (no) { const b = o.nets.length; o.nets = o.nets.filter(x => !(x.ip === t[1] && x.wild === t[2])); if (b === o.nets.length) return E('% Network statement not found'); } else { o.nets = o.nets.filter(x => !(x.ip === t[1] && x.wild === t[2])); o.nets.push({ ip: t[1], wild: t[2], area: +t[4] }); } changed(env, d, 'ospf network ' + t[1]); act(env, 'ospfnet', d.name, { ip: t[1], area: +t[4], no }); return ''; }
  if (t[0] === 'passive-interface') {
    if (t[1] === 'default') { o.passiveDefault = !no; o.noPassive = []; o.passive = []; }
    else if (no) { o.passive = o.passive.filter(x => x !== t[1]); if (o.passiveDefault && !o.noPassive.includes(t[1])) o.noPassive.push(t[1]); }
    else { o.noPassive = o.noPassive.filter(x => x !== t[1]); if (!o.passive.includes(t[1])) o.passive.push(t[1]); }
    changed(env, d, 'passive-interface ' + t[1]); act(env, 'ospfpassive', d.name, { i: t[1], no }); return '';
  }
  if (t[0] === 'default-information') { o.defOrig = !no; changed(env, d, 'default-information'); return ''; }
  if (t[0] === 'redistribute') { o.redist[t[1]] = !no; changed(env, d, 'redistribute ' + t[1]); act(env, 'redist', d.name, { what: t[1], no }); return no ? '' : ''; }
  return E('% Invalid input');
}
function vlanMode(env, d, c, t, no) { if (t[0] === 'name') { c.vlans.forEach(v => { d.vlans[v] = no ? 'VLAN' + String(v).padStart(4, '0') : t[1]; }); changed(env, d, 'vlan name'); return ''; } return E('% Invalid input'); }
function aclMode(env, d, c, t, no) {
  const a = d.acls[c.acl]; const typ = d.aclType[c.acl];
  if (no && /^\d+$/.test(t[0]) && t.length === 1) { const b = a.length; d.acls[c.acl] = a.filter(x => x.seq !== +t[0]); if (b === d.acls[c.acl].length) return E('% Sequence not found'); changed(env, d, 'ACL ' + c.acl + ' removed seq ' + t[0]); act(env, 'aclremove', d.name, { id: c.acl, seq: +t[0] }); return ''; }
  if (t[0] === 'remark') { a.push({ seq: next(a), remark: t.slice(1).join(' ') }); changed(env, d, 'ACL remark'); return ''; }
  let seq = null, w = t; if (/^\d+$/.test(t[0])) { seq = +t[0]; w = t.slice(1); }
  if (no) { const r = aclLine(w, typ); const b = a.length; d.acls[c.acl] = a.filter(x => !(x.action === r.action && x.src === r.src && (x.dst || '') === (r.dst || '') && (x.port || '') === (r.port || ''))); if (b === d.acls[c.acl].length) return E('% Entry not found'); changed(env, d, 'ACL line removed'); return ''; }
  const r = aclLine(w, typ); if (r.e) return E(r.e);
  if (seq && a.some(x => x.seq === seq)) return E('% Duplicate sequence number');
  r.seq = seq || next(a); a.push(r); a.sort((x, y) => x.seq - y.seq); changed(env, d, 'ACL ' + c.acl + ' seq ' + r.seq); act(env, 'acladd', d.name, { id: c.acl, seq: r.seq }); return '';
}
const next = a => (a.reduce((m, x) => Math.max(m, x.seq), 0) || 0) + 10;
function poolMode(env, d, c, t, no) {
  const pl = d.pools[c.pool]; const k = t[0];
  if (k === 'network') { if (no) { delete pl.network; delete pl.netmask; } else { if (!isMask(t[2])) return E('% Bad mask'); pl.network = netAddr(t[1], t[2]); pl.netmask = t[2]; if (pl.network !== t[1]) return '% ' + t[1] + ' is not a network address; using ' + pl.network; } }
  else if (k === 'default-router') pl.gw = no ? '' : t[1];
  else if (k === 'dns-server') pl.dns = no ? [] : t.slice(1);
  else if (k === 'domain-name') pl.domain = no ? '' : t[1];
  else if (k === 'lease') pl.lease = no ? '' : t.slice(1).join(' ');
  else if (k === 'host') { if (no) { delete pl.host; } else { if (!IOS.ifList(d).some(([, i]) => i.ip && inNet(t[1], i.ip, i.mask))) return E('% ' + t[1] + ' is not in a network on this router'); pl.host = t[1]; pl.mask = t[2]; act(env, 'dhcppool', d.name, { ip: t[1] }); } }
  else if (k === 'hardware-address' || k === 'client-identifier') { if (no) delete pl.mac; else { let x = lc(t[1]).replace(/[.:-]/g, ''); if (k === 'client-identifier' && x.length === 14 && x.startsWith('01')) x = x.slice(2); if (!/^[0-9a-f]{12}$/.test(x)) return E('% Invalid MAC address. Example: hardware-address 001b.824c.9a11'); pl.mac = x; act(env, 'dhcppool', d.name, { mac: x }); } }
  else return E('% Invalid input');
  changed(env, d, 'pool ' + pl.name + ' ' + k); act(env, 'poolcfg', d.name, { pool: pl.name, k, no }); IOS.dhcpRetry(env); return '';
}
IOS.ifList = d => d.type === 'router' ? Object.entries(d.ifs) : Object.entries(d.ports).filter(([, p]) => p.routed).concat(Object.entries(d.svis || {}));

/* ---------- running config text ---------- */
function aclText(l, typ) {
  if (l.remark !== undefined) return 'remark ' + l.remark;
  const sp = (a, w) => a === 'any' ? 'any' : w === '0.0.0.0' || !w ? 'host ' + a : a + ' ' + w;
  if (typ === 'standard' || l.std) return l.action + ' ' + (l.src === 'any' ? 'any' : l.wild && l.wild !== '0.0.0.0' ? l.src + ' ' + l.wild : 'host ' + l.src) + (l.log ? ' log' : '');
  const proto = l.proto || (l.port ? 'tcp' : 'ip');
  return l.action + ' ' + proto + ' ' + (l.src === 'any' ? 'any' : sp(l.src, l.wild)) + ' ' + (l.dst === 'any' || !l.dst ? 'any' : sp(l.dst, l.dwild || '0.0.0.0')) + (l.port ? ' eq ' + l.port : '') + (l.log ? ' log' : '');
}
IOS.aclText = aclText;
const enc = (d, s) => d.svcEnc ? '7 ' + Array.from(String(s)).map(ch => ch.charCodeAt(0).toString(16).toUpperCase()).join('').slice(0, 22) : s;
function runCfg(d, iface) {
  d = ensure(d);
  const L = [];
  const ifBlock = (k, o, kind) => {
    L.push('interface ' + longIf(k)); if (o.desc) L.push(' description ' + o.desc);
    if (kind === 'port' && !o.routed) {
      if (o.mode === 'trunk') { if (o.native && o.native !== 1) L.push(' switchport trunk native vlan ' + o.native); if (o.allowed && o.allowed !== 'all') L.push(' switchport trunk allowed vlan ' + (o.allowed === 'none' ? 'none' : o.allowed)); L.push(' switchport mode trunk'); if (o.nonego) L.push(' switchport nonegotiate'); }
      else { if (o.vlan && o.vlan !== 1) L.push(' switchport access vlan ' + o.vlan); L.push(' switchport mode access'); if (o.voice) L.push(' switchport voice vlan ' + o.voice);
        if (o.sec) { L.push(' switchport port-security'); if (o.secMax !== 1) L.push(' switchport port-security maximum ' + o.secMax); if (o.secViol !== 'shutdown') L.push(' switchport port-security violation ' + o.secViol); if (o.sticky) L.push(' switchport port-security mac-address sticky'); o.secMacs.forEach(m => L.push(' switchport port-security mac-address ' + (m.sticky ? 'sticky ' : '') + m.mac)); }
        else if (o.secMacs && o.secMacs.length) o.secMacs.forEach(m => L.push(' switchport port-security mac-address ' + (m.sticky ? 'sticky ' : '') + m.mac)); }
    }
    if (kind === 'port' && o.routed) L.push(' no switchport');
    if (o.encap) L.push(' encapsulation dot1Q ' + o.encap + (o.nativeTag ? ' native' : ''));
    if (kind !== 'port' || o.routed) { if (o.ip) L.push(' ip address ' + o.ip + ' ' + o.mask); else if (kind !== 'svi' || true) L.push(' no ip address'); (o.helper || []).forEach(h => L.push(' ip helper-address ' + h)); }
    if (d.aclIn[k]) L.push(' ip access-group ' + d.aclIn[k] + ' in'); if (d.aclOut[k]) L.push(' ip access-group ' + d.aclOut[k] + ' out');
    if (o.nat) L.push(' ip nat ' + o.nat);
    const of = o.ospf || {}; if (of.hello) L.push(' ip ospf hello-interval ' + of.hello); if (of.dead) L.push(' ip ospf dead-interval ' + of.dead); if (of.cost) L.push(' ip ospf cost ' + of.cost); if (of.area !== undefined) L.push(' ip ospf ' + of.pid + ' area ' + of.area);
    if (o.speed && o.speed !== 'auto') L.push(' speed ' + o.speed); if (o.duplex && o.duplex !== 'auto') L.push(' duplex ' + o.duplex);
    if (kind === 'port') { if (o.portfast) L.push(' spanning-tree portfast'); if (o.bpduguard) L.push(' spanning-tree bpduguard enable'); if (o.bpdufilter) L.push(' spanning-tree bpdufilter enable'); if (o.cost) L.push(' spanning-tree cost ' + o.cost); }
    if (o.nocdp) L.push(' no cdp enable');
    if (o.admin === false) L.push(' shutdown'); L.push('!');
  };
  if (iface) { const x = getIf(d, iface); if (!x) return E('% Invalid interface'); L.push('Building configuration...', '', 'Current configuration : ' + (200 + iface.length * 7) + ' bytes', '!'); ifBlock(iface, x.o, x.k); L.push('end'); return L.join('\n'); }
  L.push('Building configuration...', '', 'Current configuration : ' + (4200 + JSON.stringify(cfgOf(d)).length % 3000) + ' bytes', '!', '! Last configuration change at 10:3' + ((d.log.length) % 10) + ' PKT Tue Dec 8 2026 by it.tech', '!', 'version 15.9', 'service timestamps log datetime msec', (d.svcEnc ? '' : 'no ') + 'service password-encryption', '!', 'hostname ' + (d.hostname || d.name), '!', 'logging buffered 16384');
  if (d.secret) L.push('enable secret 9 $9$' + Array.from(d.secret).map(c => c.charCodeAt(0).toString(36)).join('').slice(0, 14) + '$XkQ…');
  if (d.enablePw) L.push('enable password ' + enc(d, d.enablePw));
  L.push('!'); Object.keys(d.users).forEach(u => L.push('username ' + u + ' privilege ' + d.users[u].priv + (d.users[u].secret ? ' secret 9 $9$Hk2…' : ' password ' + enc(d, 'Karak@' + u.length))));
  L.push('!', (d.domainLookup ? '' : 'no ') + 'ip domain lookup', 'ip domain name ' + (d.domain || ''), ...d.nameServers.map(x => 'ip name-server ' + x));
  if (d.type === 'switch') { L.push(d.ipRouting ? 'ip routing' : 'no ip routing'); }
  L.push('ip ssh version ' + d.sshv, '!');
  if (d.type === 'switch') {
    L.push('spanning-tree mode ' + d.stp.mode); if (d.stp.pfDefault) L.push('spanning-tree portfast default'); if (d.stp.bpduDefault) L.push('spanning-tree portfast bpduguard default'); d.stp.off.forEach(v => L.push('no spanning-tree vlan ' + v)); Object.keys(d.stp.prio).forEach(v => L.push('spanning-tree vlan ' + v + ' priority ' + d.stp.prio[v]));
    d.errRec.causes.forEach(cz => L.push('errdisable recovery cause ' + cz)); if (d.errRec.causes.length) L.push('errdisable recovery interval ' + d.errRec.interval);
    L.push('!'); Object.keys(d.vlans).map(Number).filter(v => v !== 1).sort((a, b) => a - b).forEach(v => L.push('vlan ' + v, ' name ' + d.vlans[v], '!'));
    Object.keys(d.ports).sort(portSort).forEach(k => ifBlock(k, d.ports[k], 'port'));
    Object.keys(d.svis).sort(portSort).forEach(k => ifBlock(k, d.svis[k], 'svi'));
    if (d.defaultGw) L.push('ip default-gateway ' + d.defaultGw);
  } else {
    if (d.excluded.length || Object.keys(d.pools).length) { d.excluded.forEach(x => L.push('ip dhcp excluded-address ' + x.lo + (x.hi !== x.lo ? ' ' + x.hi : ''))); L.push('!');
      Object.values(d.pools).forEach(pl => { L.push('ip dhcp pool ' + pl.name); if (pl.network) L.push(' network ' + pl.network + ' ' + pl.netmask); if (pl.host) L.push(' host ' + pl.host + ' ' + (pl.mask || '255.255.255.0')); if (pl.mac) L.push(' hardware-address ' + macDot(pl.mac)); if (pl.gw) L.push(' default-router ' + pl.gw); if (pl.dns && pl.dns.length) L.push(' dns-server ' + pl.dns.join(' ')); if (pl.domain) L.push(' domain-name ' + pl.domain); if (pl.lease) L.push(' lease ' + pl.lease); L.push('!'); }); }
    Object.keys(d.ifs).sort(portSort).forEach(k => ifBlock(k, d.ifs[k], 'rif'));
  }
  if (d.ospf) { const o = d.ospf; L.push('router ospf ' + o.pid); if (o.rid) L.push(' router-id ' + o.rid); if (o.redist.static) L.push(' redistribute static subnets'); if (o.redist.connected) L.push(' redistribute connected subnets'); if (o.passiveDefault) L.push(' passive-interface default'); o.noPassive.forEach(i => L.push(' no passive-interface ' + longIf(i))); o.passive.forEach(i => L.push(' passive-interface ' + longIf(i))); o.nets.forEach(x => L.push(' network ' + x.ip + ' ' + x.wild + ' area ' + x.area)); if (o.defOrig) L.push(' default-information originate'); L.push('!'); }
  if (d.nat) d.nat.rules.forEach(r => L.push(r.type === 'list' ? 'ip nat inside source list ' + r.list + ' interface ' + longIf(r.iface) + ' overload' : 'ip nat inside source static ' + r.local + ' ' + r.global));
  d.routes.forEach(r => L.push('ip route ' + r.dst + ' ' + r.mask + ' ' + (r.iface ? longIf(r.iface) : r.nh) + (r.ad > 1 ? ' ' + r.ad : '')));
  L.push('!');
  Object.keys(d.acls).forEach(id => { if (/^\d+$/.test(id)) d.acls[id].forEach(l => L.push('access-list ' + id + ' ' + aclText(l, d.aclType[id]))); else { L.push('ip access-list ' + (d.aclType[id] || 'extended') + ' ' + id); d.acls[id].forEach(l => L.push(' ' + l.seq + ' ' + aclText(l, d.aclType[id]))); } L.push('!'); });
  d.logHosts.forEach(h => L.push('logging host ' + h)); d.snmp.forEach(s => L.push('snmp-server community ' + s.c + ' ' + (s.rw ? 'RW' : 'RO'))); if (d.lldp) L.push('lldp run'); if (!d.cdp) L.push('no cdp run');
  if (d.banner) L.push('!', 'banner motd ^C' + d.banner + '^C');
  L.push('!');
  ['con', 'vty'].forEach(k => { const l = d.lines[k]; L.push(k === 'con' ? 'line con 0' : 'line vty 0 4'); if (l.acl) L.push(' access-class ' + l.acl + ' in'); L.push(' exec-timeout ' + l.timeout); if (l.pw) L.push(' password ' + enc(d, l.pw)); if (l.sync) L.push(' logging synchronous'); if (l.login) L.push(l.login === 'local' ? ' login local' : ' login'); if (k === 'vty') L.push(' transport input ' + (l.transport || 'all')); });
  d.ntp.forEach(x => L.push('ntp server ' + x));
  L.push('!', 'end');
  return L.join('\n');
}
IOS.runCfg = runCfg;
IOS.startupText = d => { const st = startupOf(d); if (!st) return null; const o = JSON.parse(st); o._x = 1; o.log = d.log; o.type = d.type; o.nat = { rules: (o.nat || {}).rules || [] }; return runCfg(o).replace(/^Building configuration\.\.\.\n\nCurrent configuration : (\d+) bytes/, 'Using $1 out of 524288 bytes'); };
IOS.cfgOf = cfgOf; IOS.cfgJson = cfgJson; IOS.portSort = portSort; IOS.longIf = longIf;

/* ---------- hooks into the simulator ---------- */
const baseRun = S.run;
S.run = function (env, raw, scn) {
  if (env.cli) {
    const r0 = String(raw || ''); env.tick++;
    let res; try { res = cli(env, r0); } catch (err) { res = E('Simulator error: ' + err.message); }
    if (typeof res === 'string') res = { out: res };
    S.tickWorld(env, scn); return res;
  }
  return baseRun(env, raw, scn);
};
const basePrompt = S.prompt;
S.prompt = env => env.cli ? IOS.prompt(env) : basePrompt(env);
S.cliComplete = (env, text) => env.cli ? IOS.complete(env, text) : null;
IOS.sync = IOS.sync || (env => { if (S.syncDevices) S.syncDevices(env); });
IOS.dhcpRetry = IOS.dhcpRetry || (() => {});
})();
