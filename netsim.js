/* Branchline Help Desk: what the router and switch configs DO. Routing tables (connected, static, OSPF), OSPF neighbors,
   NAT, router DHCP pools, VLANs and trunks, SVIs and DHCP relay, port security, spanning tree and loops, speed/duplex,
   CDP/LLDP, VTY access (ssh/telnet, access-class), and all the show commands. Tickets judge the resulting state.
   Head Office campus: HQ-CORE01 (layer 3 core switch, 10.0.0.1), HQ-SW-F1 / HQ-SW-F2 (floor access switches),
   HQ-WAN01 (branch VPN hub router, OSPF with the core). Built only by the tickets that use it (IOS.campus). */
(function () {
'use strict';
const S = window.SIM, E = S.E, lc = S.lc, act = S.act, tbl = S.tbl, kv = S.kv, IOS = S.ios;
const { isIp, n, ipS, lenOf, maskOf, netAddr, inNet, inWild, isPrivate, ensure, longIf, portSort, vlist, vfmt } = IOS;
const s24 = ip => String(ip).split('.').slice(0, 3).join('.');
const CODE_OF = {}; Object.keys(S.NETS).forEach(k => { CODE_OF[S.NETS[k]] = k; });
const dev = (env, nm) => { const d = S.dev(env, nm); return d ? ensure(d) : null; };
const hsh = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const macOf = x => lc(S.macDot(x.mac || x));

/* =============== Head Office campus =============== */
const CV = { 100: ['SERVERS', '10.0.0'], 110: ['OFFICE', '10.0.10'], 120: ['FINANCE', '10.0.20'], 130: ['CALLCENTRE', '10.0.30'], 140: ['VOICE', '10.0.40'], 150: ['CCTV', '10.0.50'], 199: ['MGMT', '10.0.99'], 999: ['PARKING', ''] };
IOS.CV = CV;
IOS.vlanNet = v => CV[v] && CV[v][1];
const BR_ORDER = ['DHA', 'GUL', 'JT', 'F7', 'SDR', 'CLF'];
IOS.tunPeer = code => '172.16.0.' + (4 * (BR_ORDER.indexOf(code) + 1) + 2);
IOS.tunIp = code => '172.16.0.' + (4 * (BR_ORDER.indexOf(code) + 1) + 1);
IOS.tunName = code => 'Tunnel' + (BR_ORDER.indexOf(code) + 1);
const sw24 = (name, model, l3) => { const P = {}; for (let i = 1; i <= 24; i++) P['Gi0/' + i] = { desc: '', vlan: 1, mode: 'access', allowed: 'all', admin: true, err: false, sec: false, macs: [] }; return { type: 'switch', name, model, code: 'HQ', ports: P, vlans: { 1: 'default' }, saved: true, log: [], l3: !!l3 }; };
IOS.campus = function (env, opt) {
  opt = opt || {};
  if (dev(env, 'HQ-CORE01')) return dev(env, 'HQ-CORE01');
  env.devices = env.devices || {}; env.campus = true; env.iosLinks = env.iosLinks || [];
  const all = '110,120,130,140,150,199';
  /* core */
  const c = sw24('HQ-CORE01', 'KS-3850 48-port layer 3 core switch', true); env.devices[c.name] = c;
  Object.keys(CV).forEach(v => { c.vlans[v] = CV[v][0]; });
  Object.assign(c.ports['Gi0/1'], { desc: 'Link to HQ-WAN01 Gi0/1', routed: true, ip: '10.255.0.1', mask: '255.255.255.252' });
  Object.assign(c.ports['Gi0/2'], { desc: 'Uplink to HQ-SW-F1 Gi0/24', mode: 'trunk', allowed: all, nonego: true });
  Object.assign(c.ports['Gi0/3'], { desc: 'Uplink to HQ-SW-F2 Gi0/24', mode: 'trunk', allowed: all, nonego: true });
  Object.assign(c.ports['Gi0/4'], { desc: 'KH-FW01 LAN', vlan: 100, portfast: true, linked: true });
  ['HQ-DC01', 'HQ-DC02', 'HQ-FS01', 'HQ-APP01', 'HQ-ERPDB01', 'HQ-MON01', 'HQ-VPN01', 'HQ-WEB01', 'HQ-IT-01'].forEach((s, i) => Object.assign(c.ports['Gi0/' + (5 + i)], { desc: s, vlan: 100, portfast: true, linked: true }));
  for (let i = 14; i <= 24; i++) Object.assign(c.ports['Gi0/' + i], { vlan: 999, admin: false, desc: 'Unused' });
  ensure(c);
  c.svis = { Vlan100: { ip: '10.0.0.1', mask: '255.255.255.0', admin: true, helper: [], desc: 'Servers and IT' } };
  [110, 120, 130, 140, 150].forEach(v => { c.svis['Vlan' + v] = { ip: CV[v][1] + '.1', mask: '255.255.255.0', admin: true, helper: ['10.0.0.10', '10.0.0.11'], desc: CV[v][0] }; });
  c.svis.Vlan199 = { ip: '10.0.99.1', mask: '255.255.255.0', admin: true, helper: [], desc: 'Network management' };
  c.ipRouting = true; c.routes = [{ dst: '0.0.0.0', mask: '0.0.0.0', nh: '10.0.0.2', ad: 1 }];
  c.stp.prio = { '1-4094': 24576 }; c.stp.prio = {}; [1, 100, 110, 120, 130, 140, 150, 199].forEach(v => { c.stp.prio[v] = 24576; });
  c.ospf = { pid: 1, rid: '10.255.255.1', nets: [{ ip: '10.0.0.0', wild: '0.0.255.255', area: 0 }, { ip: '10.255.0.0', wild: '0.0.0.3', area: 0 }], passive: [], passiveDefault: true, noPassive: ['Gi0/1'], defOrig: true, redist: {} };
  c.hostname = 'HQ-CORE01';
  const h = env.hosts['10.0.0.1']; if (h) { h.name = 'HQ-CORE01'; h.dev = 'HQ-CORE01'; h.ports = [22]; h.router = true; } else S.addHost(env, { ip: '10.0.0.1', name: 'HQ-CORE01', dev: 'HQ-CORE01', router: true, ports: [22] });
  env.dns['hq-core01.' + S.DOMAIN] = '10.0.0.1';
  /* floor switches */
  [['HQ-SW-F1', 'Gi0/2', '10.0.99.11'], ['HQ-SW-F2', 'Gi0/3', '10.0.99.12']].forEach(([nm, cp, mg], fi) => {
    const s = sw24(nm, 'KS-2400 24-port access switch'); env.devices[nm] = s;
    [110, 120, 130, 140, 150, 199, 999].forEach(v => { s.vlans[v] = CV[v][0]; });
    Object.assign(s.ports['Gi0/24'], { desc: 'Uplink to HQ-CORE01 ' + cp, mode: 'trunk', allowed: all, nonego: true });
    for (let i = 1; i <= 23; i++) {
      const p = s.ports['Gi0/' + i];
      if (fi === 0) Object.assign(p, i <= 12 ? { vlan: 110, desc: 'Office desk ' + i } : i <= 20 ? { vlan: 120, desc: 'Finance desk ' + (i - 12) } : { vlan: 999, admin: false, desc: 'Unused' });
      else Object.assign(p, i <= 16 ? { vlan: 130, voice: 140, desc: 'Call centre seat ' + i } : i <= 20 ? { vlan: 150, desc: 'CCTV camera ' + (i - 16) } : { vlan: 999, admin: false, desc: 'Unused' });
      if (p.admin !== false) { p.portfast = true; p.bpduguard = true; }
    }
    ensure(s);
    s.svis = { Vlan199: { ip: mg, mask: '255.255.255.0', admin: true, helper: [], desc: 'Management' } }; s.defaultGw = '10.0.99.1';
    s.stp.bpduDefault = false; s.hostname = nm;
    S.addHost(env, { ip: mg, name: nm, dev: nm, ports: [22] });
    env.iosLinks.push({ a: nm, ai: 'Gi0/24', b: 'HQ-CORE01', bi: cp });
  });
  if (opt.wan !== false) IOS.wan01(env);
  Object.values(env.devices).forEach(d => { if (/^HQ-/.test(d.name)) IOS.markStartup(d); });
  IOS.sync(env);
  return c;
};
IOS.wan01 = function (env) {
  if (dev(env, 'HQ-WAN01')) return dev(env, 'HQ-WAN01');
  const w = { type: 'router', name: 'HQ-WAN01', model: 'KR-4400 VPN hub router', code: 'HQW', ifs: {
    'Gi0/0': { desc: 'Internet underlay (IPsec)', ip: '203.0.113.10', mask: '255.255.255.248', admin: true, link: true },
    'Gi0/1': { desc: 'Link to HQ-CORE01 Gi0/1', ip: '10.255.0.2', mask: '255.255.255.252', admin: true, link: true } },
    routes: [{ dst: '0.0.0.0', mask: '0.0.0.0', nh: '203.0.113.9', ad: 1 }], acls: {}, aclOut: {}, saved: true, log: [], nat: { rules: [], trans: [] } };
  BR_ORDER.forEach(code => { w.ifs[IOS.tunName(code)] = { desc: 'IPsec to ' + code + '-RTR01 (' + S.BRANCH[code][0] + ')', ip: IOS.tunIp(code), mask: '255.255.255.252', admin: true, link: true }; w.routes.push({ dst: S.NETS[code] + '.0', mask: '255.255.255.0', nh: IOS.tunPeer(code), ad: 1 }); });
  env.devices[w.name] = w; ensure(w); w.hostname = 'HQ-WAN01';
  w.ospf = { pid: 1, rid: '10.255.255.2', nets: [{ ip: '10.255.0.0', wild: '0.0.0.3', area: 0 }], passive: [], passiveDefault: false, noPassive: [], defOrig: false, redist: { static: true } };
  S.addHost(env, { ip: '10.255.0.2', name: 'HQ-WAN01', dev: 'HQ-WAN01', router: true, ports: [22] });
  env.iosLinks = env.iosLinks || []; env.iosLinks.push({ a: 'HQ-CORE01', ai: 'Gi0/1', b: 'HQ-WAN01', bi: 'Gi0/1' });
  BR_ORDER.forEach(code => env.iosLinks.push({ a: 'HQ-WAN01', ai: IOS.tunName(code), b: code + '-RTR01', bi: 'Tunnel0', virtual: true }));
  IOS.markStartup(w); return w;
};
/* a Windows PC on a campus switch port (gets its address from the VLAN's DHCP relay) */
IOS.campusPC = function (env, o) {
  const m = S.addMachine(env, Object.assign({ ip: '', ou: S.ou('Computers', 'HQ') }, o.m || {}, { name: o.name, user: o.user || null, campus: { dev: o.sw, port: o.port }, wantVlan: o.want }));
  m.ip = ''; m.leaseIp = ''; m.gw = ''; m.dhcp = true; S.officePrinter(env, m, 'HQ', '10.0.0.61');
  IOS.sync(env); return m;
};
/* phones, cameras: simple network endpoints */
IOS.endpoint = function (env, o) {
  env.cEnds = env.cEnds || [];
  const e = Object.assign({ up: true, ports: o.kind === 'phone' ? [80, 5060] : o.kind === 'camera' ? [80, 554] : [80], ip: '', mac: S.macFor ? S.macFor(o.name) : '00-1A-2B-00-00-01', noName: false }, o, { campus: { dev: o.sw, port: o.port } });
  env.cEnds.push(e); IOS.sync(env); return e;
};
IOS.endpoints = env => Object.values(env.machines).filter(m => m.campus).concat(env.cEnds || []);
IOS.onPort = (env, d, k) => IOS.endpoints(env).filter(e => e.campus.dev === d.name && e.campus.port === k && !e.unplugged);

/* =============== layer 2 =============== */
const linkOf = (env, d, k) => (env.iosLinks || []).find(l => (l.a === d.name && l.ai === k) || (l.b === d.name && l.bi === k));
const peerOf = (env, d, k) => { const l = linkOf(env, d, k); if (!l) return null; return l.a === d.name ? { d: dev(env, l.b), k: l.bi, l } : { d: dev(env, l.a), k: l.ai, l }; };
IOS.peerOf = peerOf;
function connected(env, d, k) {
  const p = d.ports[k];
  if (p.linked || p.peer || p.loop) return true;
  if (linkOf(env, d, k)) return true;
  if (IOS.onPort(env, d, k).length) return true;
  if (Object.values(env.machines).some(m => m.sw && m.sw.dev === d.name && m.sw.port === k && !m.unplugged)) return true;
  if (!d.l3 && !/^HQ-/.test(d.name) && p.mode === 'trunk') return true;
  return false;
}
IOS.portStatus = (env, d, k) => { const p = d.ports[k]; if (!p.admin) return 'disabled'; if (p.err) return 'err-disabled'; if (!connected(env, d, k)) return 'notconnect'; if (!p.routed && p.mode === 'access' && !d.vlans[p.vlan]) return 'inactive'; return 'connected'; };
IOS.portUp = (env, d, k) => { const p = d.ports[k]; return p.admin && !p.err && connected(env, d, k); };
IOS.sviUp = (env, d, k) => { const s = d.svis[k]; const v = +k.replace('Vlan', ''); return !!s && s.admin !== false && !!d.vlans[v] && (d.l3 || v === 199 || v === 1 || true); };
const ifUp = (env, d, k) => { if (d.type === 'router') { const i = d.ifs[k]; if (!i || !i.admin || i.link === false) return false; if (i.sub) return ifUp(env, d, k.split('.')[0]); return true; } if (d.ports[k]) return d.ports[k].routed && IOS.portUp(env, d, k); return IOS.sviUp(env, d, k); };
IOS.ifUp = ifUp;
/* can a frame in VLAN v get from switch d to the core? */
function l2ToCore(env, d, v, mgmt) {
  if (!d.vlans[v]) return { ok: false, why: 'VLAN ' + v + ' does not exist on ' + d.name };
  if (d.storm && !mgmt) return { ok: false, why: 'broadcast storm on ' + d.name };
  if (d.l3) return { ok: true };
  const up = Object.keys(d.ports).find(k => { const pr = peerOf(env, d, k); return pr && pr.d && pr.d.l3; }); if (!up) return { ok: false, why: 'no uplink' };
  const pu = d.ports[up], pr = peerOf(env, d, up), pc = pr.d.ports[pr.k];
  if (!IOS.portUp(env, d, up)) return { ok: false, why: d.name + ' ' + up + ' (uplink) is down' };
  if (!pc.admin || pc.err) return { ok: false, why: pr.d.name + ' ' + pr.k + ' is down' };
  const carries = (p) => p.mode === 'trunk' ? IOS.trunkCarries(p, v) : p.vlan === v;
  if (pu.mode !== pc.mode && (pu.mode === 'trunk') !== (pc.mode === 'trunk')) return { ok: false, why: 'trunk/access mismatch on the uplink' };
  if (!carries(pu)) return { ok: false, why: 'VLAN ' + v + ' not allowed on ' + d.name + ' ' + up };
  if (!carries(pc)) return { ok: false, why: 'VLAN ' + v + ' not allowed on ' + pr.d.name + ' ' + pr.k };
  if (!pr.d.vlans[v]) return { ok: false, why: 'VLAN ' + v + ' does not exist on ' + pr.d.name };
  if (pr.d.storm && !mgmt) return { ok: false, why: 'broadcast storm' };
  return { ok: true };
}
IOS.l2ToCore = l2ToCore;
/* where an endpoint is: {link, vlan, ok, why} */
function epPath(env, e) {
  const d = dev(env, e.campus.dev); if (!d) return { link: false, ok: false, why: 'no switch' };
  const p = d.ports[e.campus.port];
  const link = !!p && p.admin && !p.err && !e.unplugged;
  if (!link) return { link: false, ok: false, why: !p ? 'no port' : !p.admin ? 'port shut down' : p.err ? 'port err-disabled' : 'unplugged' };
  if (e.blocked) return { link: true, ok: false, why: 'port security dropped its frames' };
  const v = p.routed ? 0 : p.mode === 'trunk' ? (p.native || 1) : e.kind === 'phone' ? (p.voice || p.vlan) : p.vlan;
  const l2 = l2ToCore(env, d, v);
  return { link: true, vlan: v, ok: l2.ok, why: l2.why, d, p };
}
IOS.epPath = epPath;
const core = env => dev(env, 'HQ-CORE01');
function sviFor(env, v) { const c = core(env); if (!c) return null; const s = c.svis['Vlan' + v]; return s && IOS.sviUp(env, c, 'Vlan' + v) && s.ip ? s : null; }
IOS.sviFor = sviFor;
const DHCP_SRV = ['10.0.0.10', '10.0.0.11'];
function dhcpOk(env, v) { const s = sviFor(env, v); if (!s) return false; return s.helper.some(h => DHCP_SRV.includes(h) && env.hosts[h] && env.hosts[h].up) && !!CV[v] && !!CV[v][1] && netAddr(s.ip, s.mask) === CV[v][1] + '.0'; }
IOS.dhcpOk = dhcpOk;
/* is an endpoint working end to end (has an address in its VLAN and reaches its gateway)? */
IOS.epOk = (env, e) => { const p = epPath(env, e); return p.ok && !!e.ip && !/^169\.254/.test(e.ip) && !!sviFor(env, p.vlan) && inNet(e.ip, sviFor(env, p.vlan).ip, '255.255.255.0'); };

/* port security, BPDU guard, loops, err-disable recovery */
function secCheck(env, d, k, p) {
  const eps = IOS.onPort(env, d, k); eps.forEach(e => { e.blocked = false; });
  if (!p.sec || p.routed || !p.admin || p.err) return;
  const macs = eps.map(e => macOf(e)); if (p.hub) macs.push(lc(p.hub));
  p.dyn = (p.dyn || []).filter(x => macs.includes(x));
  for (const mac of macs) {
    const known = p.secMacs.some(x => x.mac === mac) || p.dyn.includes(mac); if (known) continue;
    if (p.secMacs.length + p.dyn.length < p.secMax) { if (p.sticky) { p.secMacs.push({ mac, sticky: true }); d.saved = d.startup !== null && d.startup === IOS.cfgJson(d); } else p.dyn.push(mac); continue; }
    p.violations = (p.violations || 0) + 1; p.lastViol = mac;
    if (p.secViol === 'shutdown') {
      p.err = true; p.errCause = 'psecure-violation';
      IOS.logAdd(env, d, '%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ' + mac + ' on port ' + longIf(k) + '.');
      IOS.logAdd(env, d, '%PM-4-ERR_DISABLE: psecure-violation error detected on ' + k + ', putting ' + k + ' in err-disable state');
      act(env, 'psecviol', d.name, { i: k, mac }); return;
    }
    const e = eps.find(x => macOf(x) === mac); if (e) e.blocked = true;
    if (p.secViol === 'restrict') IOS.logAdd(env, d, '%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ' + mac + ' on port ' + longIf(k) + '.');
  }
}
function stpCheck(env, d) {
  d.storm = false; if (d.l3 || !d.ports) return;
  Object.keys(d.ports).forEach(k => { d.ports[k].stpState = ''; });
  const done = new Set();
  Object.keys(d.ports).sort(portSort).forEach(a => {
    const pa = d.ports[a]; if (!pa.loop || done.has(a)) return; const b = pa.loop, pb = d.ports[b]; done.add(a); done.add(b);
    if (!pb || !IOS.portUp(env, d, a) || !IOS.portUp(env, d, b)) return;
    const va = pa.mode === 'access' ? pa.vlan : 1, vb = pb.mode === 'access' ? pb.vlan : 1;
    const guard = p => (p.bpduguard || (d.stp.bpduDefault && (p.portfast || d.stp.pfDefault))) && !p.bpdufilter;
    for (const [k, p] of [[a, pa], [b, pb]]) if (guard(p) && !d.stp.off.includes(p.mode === 'access' ? p.vlan : 1)) {
      p.err = true; p.errCause = 'bpduguard';
      IOS.logAdd(env, d, '%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ' + longIf(k) + ' with BPDU Guard enabled. Disabling port.');
      IOS.logAdd(env, d, '%PM-4-ERR_DISABLE: bpduguard error detected on ' + k + ', putting ' + k + ' in err-disable state'); act(env, 'bpduerr', d.name, { i: k }); return;
    }
    if (va !== vb) { pb.stpState = 'BLK'; return; }
    const protectedByStp = !d.stp.off.includes(va) && !pa.bpdufilter && !pb.bpdufilter;
    if (protectedByStp) { pb.stpState = 'BLK'; return; }
    d.storm = true;
    if (!d.log.some(l => /MACFLAP/.test(l)) || env.tick % 3 === 0) IOS.logAdd(env, d, '%SW_MATM-4-MACFLAP_NOTIF: Host 0011.2a6b.' + (env.tick % 90 + 10) + 'c1 in vlan ' + va + ' is flapping between port ' + a + ' and port ' + b);
  });
}
function errRecover(env, d) {
  if (!d.ports || !d.errRec || !d.errRec.causes.length) return;
  Object.keys(d.ports).forEach(k => { const p = d.ports[k]; if (!p.err) return; const ok = d.errRec.causes.includes('all') || d.errRec.causes.includes(p.errCause); if (!ok) return; p.recoverAt = p.recoverAt || env.tick + 2; if (env.tick >= p.recoverAt) { p.err = false; p.recoverAt = 0; IOS.logAdd(env, d, '%PM-4-ERR_RECOVER: Attempting to recover from ' + p.errCause + ' err-disable state on ' + k); p.errCause = ''; } });
}

/* =============== routing =============== */
const l3ifs = d => d.type === 'router' ? Object.entries(d.ifs) : (d.ipRouting || d.l3 ? Object.entries(d.ports).filter(([, p]) => p.routed) : []).concat(Object.entries(d.svis || {}));
function ospfArea(d, k, o) { if (!d.ospf || !o.ip) return null; if (o.ospf && o.ospf.area !== undefined) return o.ospf.area; const nt = d.ospf.nets.find(x => inWild(o.ip, x.ip, x.wild)); return nt ? nt.area : null; }
const passive = (d, k) => d.ospf && ((d.ospf.passiveDefault && !d.ospf.noPassive.includes(k)) || d.ospf.passive.includes(k));
const timers = o => { const h = (o.ospf && o.ospf.hello) || 10; return { h, dd: (o.ospf && o.ospf.dead) || h * 4 }; };
const ifObj = (d, k) => d.type === 'router' ? d.ifs[k] : (d.ports[k] || d.svis[k]);
IOS.ospfArea = ospfArea; IOS.ospfPassive = passive; IOS.ospfTimers = timers;
/* OSPF adjacency over a link */
function adj(env, l) {
  const a = dev(env, l.a), b = dev(env, l.b); if (!a || !b || !a.ospf || !b.ospf || l.virtual) return null;
  const ia = ifObj(a, l.ai), ib = ifObj(b, l.bi);
  const r = { a, b, ai: l.ai, bi: l.bi, state: 'DOWN', why: '' };
  if (!ifUp(env, a, l.ai) || !ifUp(env, b, l.bi)) { r.why = 'interface down'; return r; }
  if (!ia.ip || !ib.ip || !inNet(ia.ip, ib.ip, ib.mask)) { r.why = 'not in the same subnet'; return r; }
  const xa = ospfArea(a, l.ai, ia), xb = ospfArea(b, l.bi, ib);
  if (xa === null || xb === null) { r.why = (xa === null ? a.name + ' ' + l.ai : b.name + ' ' + l.bi) + ' is not in OSPF (no network statement covers it)'; r.notIn = xa === null ? a : b; return r; }
  if (passive(a, l.ai) || passive(b, l.bi)) { r.why = 'passive interface on ' + (passive(a, l.ai) ? a.name + ' ' + l.ai : b.name + ' ' + l.bi); r.passive = true; return r; }
  if (xa !== xb) { r.why = 'area mismatch (' + a.name + ' area ' + xa + ', ' + b.name + ' area ' + xb + ')'; r.area = true; return r; }
  const ta = timers(ia), tb = timers(ib);
  if (ta.h !== tb.h || ta.dd !== tb.dd) { r.why = 'hello/dead timers mismatch (' + a.name + ' ' + ta.h + '/' + ta.dd + ', ' + b.name + ' ' + tb.h + '/' + tb.dd + ')'; r.timers = true; return r; }
  if ((a.ospf.rid || '') && a.ospf.rid === b.ospf.rid) { r.why = 'duplicate router-id'; return r; }
  r.state = 'FULL'; return r;
}
IOS.adj = adj;
const rid = (d) => d.ospf && (d.ospf.rid || l3ifs(d).map(([, o]) => o.ip).filter(Boolean).sort((x, y) => n(y) - n(x))[0] || '0.0.0.0');
IOS.rid = rid;
IOS.ospfNeighbors = (env, d) => (env.iosLinks || []).filter(l => (l.a === d.name || l.b === d.name)).map(l => adj(env, l)).filter(Boolean).map(r => { const me = r.a === d ? 'a' : 'b'; const other = me === 'a' ? r.b : r.a; const myIf = me === 'a' ? r.ai : r.bi; const oIf = me === 'a' ? r.bi : r.ai; return { d: other, myIf, ip: ifObj(other, oIf).ip, state: r.state, why: r.why, r }; });
function connRoutes(env, d) { const out = []; l3ifs(d).forEach(([k, o]) => { if (o.ip && ifUp(env, d, k)) out.push({ type: 'C', dst: netAddr(o.ip, o.mask), mask: o.mask, iface: k, ad: 0 }); }); return out; }
function staticRoutes(env, d, conn) {
  return d.routes.map(r => { if (r.iface) return ifUp(env, d, r.iface) ? Object.assign({ type: 'S' }, r) : null; const c = conn.find(x => inNet(r.nh, x.dst, x.mask)); return c ? Object.assign({ type: 'S', viaIf: c.iface }, r) : null; }).filter(Boolean);
}
IOS.rib = function (env, d) {
  d = ensure(d);
  if (d.type === 'switch' && !d.ipRouting) { const conn = connRoutes(env, d); return conn; }
  const conn = connRoutes(env, d); let rib = conn.concat(staticRoutes(env, d, conn));
  if (d.ospf) IOS.ospfNeighbors(env, d).filter(x => x.state === 'FULL').forEach(nb => {
    const o = nb.d; const oc = connRoutes(env, o); const learn = [];
    l3ifs(o).forEach(([k, i]) => { if (!i.ip || !ifUp(env, o, k) || ospfArea(o, k, i) === null) return; learn.push({ type: 'O', dst: netAddr(i.ip, i.mask), mask: i.mask, nh: nb.ip, iface: nb.myIf, ad: 110, metric: 2 }); });
    if (o.ospf.redist.static) staticRoutes(env, o, oc).filter(r => r.dst !== '0.0.0.0').forEach(r => learn.push({ type: 'O E2', dst: r.dst, mask: r.mask, nh: nb.ip, iface: nb.myIf, ad: 110, metric: 20 }));
    if (o.ospf.redist.connected) oc.forEach(r => { if (!learn.some(x => x.dst === r.dst)) learn.push({ type: 'O E2', dst: r.dst, mask: r.mask, nh: nb.ip, iface: nb.myIf, ad: 110, metric: 20 }); });
    if (o.ospf.defOrig && staticRoutes(env, o, oc).some(r => r.dst === '0.0.0.0')) learn.push({ type: 'O*E2', dst: '0.0.0.0', mask: '0.0.0.0', nh: nb.ip, iface: nb.myIf, ad: 110, metric: 1 });
    learn.forEach(r => { if (!rib.some(x => x.dst === r.dst && x.mask === r.mask && x.ad <= r.ad)) { rib = rib.filter(x => !(x.dst === r.dst && x.mask === r.mask)); rib.push(r); } });
  });
  return rib;
};
IOS.lookup = function (env, d, ip) { const rib = IOS.rib(env, d).filter(r => inNet(ip, r.dst, r.mask)); rib.sort((x, y) => lenOf(y.mask) - lenOf(x.mask) || x.ad - y.ad); return rib[0] || null; };

/* HQ <-> branch through HQ-WAN01 and the core (only when the campus exists) */
IOS.hqPath = function (env, code, hqIp) {
  const w = dev(env, 'HQ-WAN01'), c = core(env); if (!w || !c) return { ok: true };
  const bIp = S.NETS[code] + '.10';
  const rc = IOS.lookup(env, c, bIp);
  if (!rc || rc.dst === '0.0.0.0') return { ok: false, why: 'HQ-CORE01 has no route to ' + S.NETS[code] + '.0/24' + (rc ? ' (only the default route to the firewall)' : '') };
  if (rc.nh !== w.ifs['Gi0/1'].ip) return { ok: false, why: 'HQ-CORE01 sends ' + S.NETS[code] + '.0/24 to ' + (rc.nh || rc.iface) + ', not HQ-WAN01' };
  const rw = IOS.lookup(env, w, bIp);
  if (!rw || rw.dst === '0.0.0.0') return { ok: false, why: 'HQ-WAN01 has no route to ' + S.NETS[code] + '.0/24' };
  if (!(rw.nh === IOS.tunPeer(code) || (!rw.nh && rw.iface === IOS.tunName(code))) || !ifUp(env, w, IOS.tunName(code))) return { ok: false, why: 'HQ-WAN01 sends ' + S.NETS[code] + '.0/24 to ' + rw.nh + ', which is not ' + code + '-RTR01 (' + IOS.tunPeer(code) + ' on ' + IOS.tunName(code) + ')' };
  const back = IOS.lookup(env, w, hqIp || '10.0.0.10');
  if (!back || back.dst === '0.0.0.0' || back.nh !== c.ports['Gi0/1'].ip) return { ok: false, why: 'HQ-WAN01 has no route back to ' + (hqIp || '10.0.0.10') + ' (Head Office networks are learned from HQ-CORE01 by OSPF)' };
  return { ok: true };
};

/* =============== NAT (branch routers) =============== */
function aclPermit(d, id, pk) {
  const a = d.acls[id]; if (!a) return null; const typ = d.aclType[id];
  for (const l of a) {
    if (l.remark !== undefined) continue;
    const sOk = l.src === 'any' || inWild(pk.src, l.src, l.wild || '0.0.0.0');
    if (typ === 'standard' || l.std) { if (sOk) { l.hits = (l.hits || 0) + 1; return l.action === 'permit'; } continue; }
    const proto = l.proto || (l.port ? 'tcp' : 'ip');
    const dOk = !l.dst || l.dst === 'any' || inWild(pk.dst, l.dst, l.dwild || '0.0.0.0');
    const pOk = proto === 'ip' || (proto === (pk.proto || 'tcp') && (!l.port || +l.port === +pk.port)) || (proto === 'icmp' && pk.proto === 'icmp');
    if (sOk && dOk && pOk) { l.hits = (l.hits || 0) + 1; return l.action === 'permit'; }
  }
  return false;
}
IOS.aclPermit = aclPermit;
function egress(env, r, ip) { const rt = IOS.lookup(env, r, ip); if (!rt) return null; return rt.iface || rt.viaIf || (Object.entries(r.ifs).find(([k, i]) => i.ip && inNet(rt.nh, i.ip, i.mask)) || [])[0]; }
IOS.natOk = function (env, r, src, dst) {
  r = ensure(r); const out = egress(env, r, dst); if (!out) return { ok: false, why: 'no route' };
  const inside = Object.entries(r.ifs).find(([, i]) => i.ip && inNet(src, i.ip, i.mask));
  if (!inside) return { ok: false, why: 'source not on this router' };
  if (inside[1].nat !== 'inside') return { ok: false, why: inside[0] + ' is not "ip nat inside"' };
  if (r.ifs[out].nat !== 'outside') return { ok: false, why: out + ' is not "ip nat outside"' };
  if (r.nat.rules.some(x => x.type === 'static' && x.local === src)) return { ok: true, out };
  const rule = r.nat.rules.filter(x => x.type === 'list' && x.iface === out).find(x => aclPermit(r, x.list, { src, dst }));
  if (!rule) return { ok: false, why: r.nat.rules.some(x => x.type === 'list' && x.iface === out) ? 'the NAT access list does not permit ' + src : 'no "ip nat inside source list ... interface ' + out + ' overload" rule' };
  return { ok: true, out, rule };
};

/* =============== router DHCP pools =============== */
const macKey = m => lc(m).replace(/[^0-9a-f]/g, '');
function lanPool(r) { const lan = r.ifs['Gi0/2']; return Object.values(r.pools || {}).find(p => p.network && lan && inNet(lan.ip, p.network, p.netmask)); }
IOS.lanPool = lanPool;
const excluded = (r, ip) => r.excluded.some(x => n(ip) >= n(x.lo) && n(ip) <= n(x.hi));
IOS.poolStats = function (env, r, pl) {
  const size = Math.pow(2, 32 - lenOf(pl.netmask)) - 2; let ex = 0; for (let i = 1; i <= size; i++) { const ip = ipS(n(pl.network) + i); if (excluded(r, ip)) ex++; }
  const leased = r.dhcp.filter(b => inNet(b.ip, pl.network, pl.netmask) && !b.manual).length; return { size, ex, leased, free: size - ex - leased - (r.conflicts || []).length };
};
function routerLease(env, r, m) {
  const pl = lanPool(r); const lan = r.ifs['Gi0/2'];
  const apipa = () => { S.setIp(env, m, '169.254.' + (hsh(m.name) % 200 + 20) + '.' + (17 + m.name.length)); m.gw = ''; return false; };
  if (!pl || !ifUp(env, r, 'Gi0/2')) return apipa();
  const k = macKey(m.mac);
  const resv = Object.values(r.pools).find(p => p.host && p.mac === k);
  let b = r.dhcp.find(x => macKey(x.mac) === k);
  if (b && !inNet(b.ip, pl.network, pl.netmask)) { r.dhcp = r.dhcp.filter(x => x !== b); b = null; }
  if (resv) { r.dhcp = r.dhcp.filter(x => macKey(x.mac) !== k); b = { ip: resv.host, mac: m.mac, host: m.name, manual: true }; r.dhcp.push(b); }
  if (!b) {
    const taken = ip => ip === lan.ip || r.dhcp.some(x => x.ip === ip) || Object.values(r.pools).some(p => p.host === ip) || (env.hosts[ip] && env.hosts[ip] !== m && env.hosts[ip].up !== false);
    const size = Math.pow(2, 32 - lenOf(pl.netmask)) - 2; let ip = null;
    const want = m.leaseIp && inNet(m.leaseIp, pl.network, pl.netmask) && !excluded(r, m.leaseIp) && !taken(m.leaseIp) ? m.leaseIp : null;
    if (want) ip = want; else for (let i = 1; i <= size; i++) { const c = ipS(n(pl.network) + i); if (!excluded(r, c) && !taken(c)) { ip = c; break; } }
    if (!ip) { r.poolFull = true; if (!r.log.some(l => /DHCPD-4-POOL_EXHAUSTED/.test(l) && l.includes(pl.name))) IOS.logAdd(env, r, '%DHCPD-4-POOL_EXHAUSTED: Pool ' + pl.name + ' has no free addresses (client ' + S.macDot(m.mac) + ')'); return apipa(); }
    b = { ip, mac: m.mac, host: m.name }; r.dhcp.push(b);
  }
  m.leaseIp = b.ip; S.setIp(env, m, b.ip); m.mask = pl.netmask; m.gw = pl.gw || ''; if (!m.dnsManual) m.dns = (pl.dns && pl.dns.length ? pl.dns : []).slice(); m.dhcpFrom = lan.ip; act(env, 'dhcplease', m.name, { ip: b.ip, via: r.name });
  return true;
}
const baseRenew = S.dhcpRenew;
S.dhcpRenew = function (env, m) {
  if (m.campus) { IOS.campusLease(env, m); return !!m.ip && !/^169\.254/.test(m.ip); }
  const code = CODE_OF[s24(m.leaseIp || m.ip)]; const r = code && S.dev(env, code + '-RTR01');
  if (r && !m.sw && !(env.dhcpScopes || {})[S.NETS[code]] && m.link && ensure(r) && lanPool(r)) return routerLease(env, r, m);
  return baseRenew(env, m);
};
IOS.campusLease = function (env, e) {
  const p = epPath(env, e); const isM = !!env.machines[e.name] && env.machines[e.name] === e;
  const setIp = ip => { if (isM) S.setIp(env, e, ip); else { if (e.ip && env.hosts[e.ip] === e) delete env.hosts[e.ip]; e.ip = ip; if (ip && !/^169\.254/.test(ip)) env.hosts[ip] = e; } };
  if (isM) e.link = p.link;
  if (!p.link) { if (e.ip) setIp(''); e.gw = ''; return; }
  if (p.ok && dhcpOk(env, p.vlan)) {
    const net = CV[p.vlan][1]; const ip = net + '.' + (100 + hsh(e.name) % 120);
    if (e.ip !== ip) { setIp(ip); act(env, 'dhcplease', e.name, { ip }); }
    e.leaseIp = ip; e.gw = sviFor(env, p.vlan).ip; e.mask = '255.255.255.0'; if (isM && !e.dnsManual) e.dns = ['10.0.0.10', '10.0.0.11']; e.dhcpFrom = '10.0.0.10';
  } else if (!e.ip || !p.ok || !/^169\.254/.test(e.ip)) { setIp('169.254.' + (hsh(e.name) % 200 + 20) + '.' + (17 + e.name.length % 200)); e.gw = ''; }
};
IOS.dhcpRetry = function (env) {
  Object.values(env.machines).forEach(m => { if (m.campus) return; if (m.link && m.dhcp && (!m.ip || /^169\.254/.test(m.ip))) { const code = CODE_OF[s24(m.leaseIp || '')]; const r = code && S.dev(env, code + '-RTR01'); if (r && r.pools && lanPool(ensure(r))) routerLease(env, r, m); } });
};

/* =============== sync after every action =============== */
const baseSyncDev = S.syncDevices;
IOS.sync = function (env) {
  if (baseSyncDev) baseSyncDev(env);
  const ds = S.devList(env).filter(d => d.type === 'router' || d.type === 'switch').map(ensure);
  ds.filter(d => d.type === 'switch').forEach(d => { errRecover(env, d); Object.keys(d.ports).forEach(k => secCheck(env, d, k, d.ports[k])); stpCheck(env, d); });
  if (env.campus) {
    IOS.endpoints(env).forEach(e => IOS.campusLease(env, e));
    /* SVI addresses answer pings and ssh */
    ds.filter(d => d.type === 'switch' && /^HQ-/.test(d.name)).forEach(d => Object.entries(d.svis || {}).forEach(([k, s]) => { if (!s.ip) return; const v = +k.replace('Vlan', ''); const h = env.hosts[s.ip]; const up = IOS.sviUp(env, d, k) && (d.l3 || l2ToCore(env, d, v, true).ok); if (h && h.dev === d.name) h.up = up; else if (!h) S.addHost(env, { ip: s.ip, name: d.name, dev: d.name, router: d.l3, ports: [22], noName: d.l3 && k !== 'Vlan100' }).up = up; }));
    const w = dev(env, 'HQ-WAN01'); if (w && env.hosts['10.255.0.2']) env.hosts['10.255.0.2'].up = ifUp(env, w, 'Gi0/1') && core(env) && IOS.portUp(env, core(env), 'Gi0/1');
  }
  /* management access follows the VTY settings */
  ds.forEach(d => { const h = Object.values(env.hosts).find(x => x.dev === d.name && (x.ip === (S.NETS[d.code] || '') + '.1' || x.ip === (S.NETS[d.code] || '') + '.2' || /^HQ-/.test(d.name))); if (!h) return; const t = d.lines.vty.transport || 'all'; h.ports = [].concat(/ssh|all/.test(t) && d.rsa ? [22] : [], /telnet|all/.test(t) ? [23] : [], d.type === 'switch' && !d.l3 ? [] : []); });
  /* OSPF adjacency changes are logged on both routers */
  env.ospfSt = env.ospfSt || {};
  (env.iosLinks || []).forEach(l => { const r = adj(env, l); if (!r) return; const key = l.a + l.ai + l.b; const was = env.ospfSt[key]; if (was !== undefined && was !== r.state) { [[r.a, l.ai, r.b], [r.b, l.bi, r.a]].forEach(([x, i, y]) => IOS.logAdd(env, x, '%OSPF-5-ADJCHG: Process ' + x.ospf.pid + ', Nbr ' + rid(y) + ' on ' + i + ' from ' + (r.state === 'FULL' ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: ' + (r.passive ? 'Interface down or detached' : 'Dead timer expired')))); act(env, 'ospfadj', l.a, { state: r.state }); } env.ospfSt[key] = r.state; });
};
const baseTick = S.tickWorld;
S.tickWorld = function (env, scn) { baseTick(env, scn); IOS.sync(env); };

/* =============== reachability hooks =============== */
const findEp = (env, ip) => IOS.endpoints(env).find(e => e.ip === ip);
const hqNet = ip => /^10\.0\./.test(ip) || /^10\.255\./.test(ip);
const branchOf = ip => CODE_OF[s24(ip)] && CODE_OF[s24(ip)] !== 'HQ' ? CODE_OF[s24(ip)] : null;
const baseHook = S.netHook;
S.netHook = function (env, m, ip, same, h) {
  if (env.campus) {
    if (m.campus) { const p = epPath(env, m); if (!p.ok) return { ok: false, r: 'down' }; }
    const e2 = findEp(env, ip); if (e2 && e2 !== m && !IOS.epOk(env, e2)) return { ok: false, r: 'down' };
    const c = core(env);
    if (!same && hqNet(m.ip || '')) {
      if (hqNet(ip) && (m.campus || e2 || !/^10\.0\.0\./.test(ip) || !/^10\.0\.0\./.test(m.ip))) { if (!c.ipRouting) return { ok: false, r: 'down' }; const r = IOS.lookup(env, c, ip); if (!r || r.dst === '0.0.0.0') return { ok: false, r: 'down' }; }
      const b = branchOf(ip); if (b) { const x = IOS.hqPath(env, b, m.ip); if (!x.ok) return { ok: false, r: 'down' }; }
      if (!isPrivate(ip) && m.campus && !c.ipRouting) return { ok: false, r: 'down' };
    }
    const b0 = branchOf(m.ip || ''); if (b0 && hqNet(ip)) { const x = IOS.hqPath(env, b0, ip); if (!x.ok) return { ok: false, r: 'down' }; }
  }
  /* branch internet breakout through the router's NAT */
  const code = branchOf(m.ip || ''); const r = code && S.dev(env, code + '-RTR01');
  if (r && !same && !isPrivate(ip) && S.wanOk(r)) { const x = IOS.natOk(env, r, m.ip, ip); if (!x.ok) return { ok: false, r: 'down' }; recordNat(env, r, m.ip, ip, x.out); }
  return baseHook ? baseHook(env, m, ip, same, h) : null;
};
function recordNat(env, r, src, dst, out) { const t = r.nat.trans; const port = 49152 + (hsh(src + dst) % 9000); if (!t.some(x => x.src === src && x.dst === dst)) { t.unshift({ src, dst, port, out: r.ifs[out].ip }); if (t.length > 12) t.length = 12; } }
S.portHook = function (env, m, ip, port) {
  const h = env.hosts[ip];
  if (h && h.dev && (port === 22 || port === 23)) { const d = dev(env, h.dev); const acl = d.lines.vty.acl; if (acl && d.acls[acl] && !aclPermit(d, acl, { src: m.ip, dst: ip, proto: 'tcp', port })) return false; if (acl && !d.acls[acl]) return true; }
  const code = branchOf(m.ip || ''); const r = code ? S.dev(env, code + '-RTR01') : null; if (!r || s24(ip) === s24(m.ip)) return true;
  ensure(r); const id = r.aclOut['Gi0/0']; if (id && r.acls[id]) { const ok = aclPermit(r, id, { src: m.ip, dst: ip, proto: 'tcp', port }); if (!ok) return false; }
  const id2 = r.aclIn['Gi0/2']; if (id2 && r.acls[id2]) { if (!aclPermit(r, id2, { src: m.ip, dst: ip, proto: 'tcp', port })) return false; }
  return true;
};

/* =============== ssh / telnet to network gear =============== */
function vtyCheck(env, m, d, ip, proto) {
  const v = d.lines.vty; const t = v.transport || 'all';
  if (proto === 'ssh' && !(/ssh|all/.test(t))) return 'ssh: connect to host ' + ip + ' port 22: Connection refused';
  if (proto === 'ssh' && !d.rsa) return 'ssh: connect to host ' + ip + ' port 22: Connection refused (no RSA keys: crypto key generate rsa)';
  if (proto === 'telnet' && !(/telnet|all/.test(t))) return 'Connecting To ' + ip + '...Could not open connection to the host, on port 23: Connect failed';
  if (v.acl && d.acls[v.acl] && !aclPermit(d, v.acl, { src: m.ip, dst: ip, proto: 'tcp', port: proto === 'ssh' ? 22 : 23 })) { IOS.logAdd(env, d, '%SEC_LOGIN-4-LOGIN_FAILED: Login failed [user: ] [Source: ' + m.ip + '] [Reason: access-class ' + v.acl + ' denied]'); return proto === 'ssh' ? 'ssh: connect to host ' + ip + ' port 22: Connection refused' : 'Connecting To ' + ip + '...Could not open connection to the host, on port 23: Connect failed'; }
  if (v.login === 'local' && !Object.keys(d.users).length) return '% Login invalid (login local is set but there are no local usernames).';
  return null;
}
const prevSsh = S.C.ssh;
S.reg('ssh', c => {
  const t = c.a.pos[0]; if (!t) return prevSsh(c);
  const host = t.replace(/^.*@/, ''); const r = S.resolve(c.env, c.m, host);
  if (!r.ok) return prevSsh(c);
  const h0 = c.env.hosts[r.ip]; if (!h0 || !h0.dev) return prevSsh(c);
  const d0 = S.dev(c.env, h0.dev); if (!d0 || (d0.type !== 'router' && d0.type !== 'switch')) return prevSsh(c);
  const rc = S.reach(c.env, c.m, r.ip);
  if (!rc.ok || !rc.h || !rc.h.dev) return E('ssh: connect to host ' + host + ' port 22: Connection timed out');
  const d = dev(c.env, rc.h.dev); IOS.startupOf(d);
  const bad = vtyCheck(c.env, c.m, d, r.ip, 'ssh'); if (bad) { act(c.env, 'sshfail', d.name); return E(bad); }
  c.env.cli = { dev: d.name, mode: 'user', from: c.m.ip }; act(c.env, 'ssh', d.name);
  return 'it.tech@' + r.ip + '\'s password: ********  (from the IT password vault)\n\n' + (d.storm ? '(The session is very slow to respond: the switch CPU is at 99%.)\n' : '') + (d.banner ? d.banner + '\n' : '') + '\nType ? for help. Keywords can be shortened (sh ip int br) and Tab completes them.';
});
S.reg('telnet', c => {
  const host = c.a.pos[0]; if (!host) return E('usage: telnet <host> [port]');
  const r = S.resolve(c.env, c.m, host); if (!r.ok) return E('Connecting To ' + host + '...Could not open connection to the host');
  const rc = S.reach(c.env, c.m, r.ip); if (!rc.ok || !rc.h) return E('Connecting To ' + host + '...Could not open connection to the host, on port 23: Connect failed');
  if (!rc.h.dev) return E('Connecting To ' + host + '...Could not open connection to the host, on port 23: Connect failed');
  const d = dev(c.env, rc.h.dev); const bad = vtyCheck(c.env, c.m, d, r.ip, 'telnet'); act(c.env, 'telnet', d.name, { ok: !bad });
  if (bad) return E(bad);
  return 'Connected to ' + r.ip + ' (TELNET, port 23: everything, including the password, crosses the network in clear text).\n\nUser Access Verification\n\nUsername:  (closed: use ssh to manage network devices)';
});
S.commandNames.push('telnet');

/* =============== ping / traceroute from the device =============== */
function alive(env, ip) { const h = env.hosts[ip]; if (!h || h.up === false) return false; const e = findEp(env, ip); if (e && !IOS.epOk(env, e)) return false; return true; }
IOS.devReach = function (env, d, ip) {
  d = ensure(d);
  if (IOS.ifList(d).some(([k, o]) => o.ip === ip && ifUp(env, d, k))) return true;
  if (d.type === 'switch' && !d.ipRouting) {
    const mg = Object.entries(d.svis).find(([k, s]) => s.ip && IOS.sviUp(env, d, k) && (d.l3 || l2ToCore(env, d, +k.replace('Vlan', '')).ok)); if (!mg) return false;
    if (inNet(ip, mg[1].ip, mg[1].mask)) return alive(env, ip);
    if (!d.defaultGw || !alive(env, d.defaultGw)) return false;
    const c = core(env); if (c && /^HQ-/.test(d.name)) return IOS.devReach(env, c, ip);
    const r = S.dev(env, d.code + '-RTR01'); return r ? IOS.devReach(env, r, ip) : alive(env, ip);
  }
  const rt = IOS.lookup(env, d, ip); if (!rt) return false;
  if (rt.type === 'C') { if (/^Tunnel/.test(rt.iface)) { const code = Object.keys(S.NETS).find(k => IOS.tunPeer(k) === ip); return !!code && S.dev(env, code + '-RTR01') ? S.wanOk(S.dev(env, code + '-RTR01')) : false; } if (ip === d.w1gw) return d.ifs['Gi0/0'].link; if (ip === d.w2gw) return d.ifs['Gi0/1'].link; if (ip === '203.0.113.9') return true; const pr = S.devList(env).find(x => x !== d && (x.type === 'router' || x.type === 'switch') && IOS.ifList(ensure(x)).some(([k, o]) => o.ip === ip && ifUp(env, x, k))); return !!pr || alive(env, ip); }
  const b = branchOf(ip);
  if (d.name === 'HQ-CORE01' || d.name === 'HQ-WAN01') { if (b) { const br = S.dev(env, b + '-RTR01'); return IOS.hqPath(env, b).ok && (!br || S.wanOk(br)) && alive(env, ip); } if (!isPrivate(ip)) return alive(env, ip); const nx = S.devList(env).find(x => x !== d && (x.type === 'router' || x.type === 'switch') && IOS.ifList(ensure(x)).some(([, o]) => o.ip === rt.nh)); return nx ? IOS.devReach(env, nx, ip) : alive(env, ip); }
  if (d.type === 'router' && d.code && d.code !== 'HQ') { if (!S.wanOk(d)) return false; if (hqNet(ip) && env.campus) return IOS.hqPath(env, d.code, ip).ok && alive(env, ip); return alive(env, ip); }
  return alive(env, ip);
};
IOS.devPing = function (env, d, ip) {
  if (!isIp(ip)) { const r = S.resolve(env, null, ip); if (!r || !r.ok) return E('% Unrecognized host or address, or protocol not running.'); ip = r.ip; }
  const ok = IOS.devReach(env, d, ip); act(env, 'devping', ip, { ok, from: d.name });
  return 'Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ' + ip + ', timeout is 2 seconds:\n' + (ok ? '!!!!!\nSuccess rate is 100 percent (5/5), round-trip min/avg/max = 1/2/4 ms' : (IOS.lookup(env, d, ip) || d.type === 'switch' ? '.....' : 'U.U.U') + '\nSuccess rate is 0 percent (0/5)');
};
IOS.devTrace = function (env, d, ip) {
  if (!isIp(ip)) return E('% Unrecognized host or address');
  act(env, 'devtrace', ip, { from: d.name }); const L = ['Type escape sequence to abort.', 'Tracing the route to ' + ip, 'VRF info: (vrf in name/id, vrf out name/id)'];
  const hops = []; let cur = d, guard = 0;
  while (cur && guard++ < 5) { const rt = cur.type === 'switch' && !cur.ipRouting ? (cur.defaultGw ? { nh: cur.defaultGw } : null) : IOS.lookup(env, cur, ip); if (!rt) { hops.push(null); break; } if (rt.type === 'C') { hops.push(ip); break; } hops.push(rt.nh); const nx = S.devList(env).find(x => x !== cur && (x.type === 'router' || x.type === 'switch') && IOS.ifList(ensure(x)).some(([, o]) => o.ip === rt.nh)); if (!nx) { hops.push(IOS.devReach(env, d, ip) ? ip : null); break; } cur = nx; }
  hops.forEach((h, i) => L.push('  ' + (i + 1) + ' ' + (h ? h + ' ' + (i + 1) + ' msec ' + (i + 2) + ' msec 1 msec' : '*  *  *')));
  if (!IOS.devReach(env, d, ip) && hops[hops.length - 1]) L.push('  ' + (hops.length + 1) + ' *  *  *');
  return L.join('\n');
};
})();
