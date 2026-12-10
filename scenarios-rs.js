/* Branchline Help Desk: router and switch configuration tickets (Head Office campus and branch routers).
   Every ticket is judged on device STATE: works(env) is what the people see, lasting is what a proper fix also does
   (saved with write memory, protections left on). Any valid fix counts: CLI from any device, abbreviations, ranges. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, IOS = S.ios;
const HQ = 'Head Office, Lahore';
const sh = (...p) => new RegExp('^(do\\s+)?sh(o|ow)?\\s+' + p.map(x => x + '\\S*').join('\\s+'), 'i');
const cfg = re => new RegExp(re, 'i');
const ep = (env, name) => env.machines[name] || (env.cEnds || []).find(e => e.name === name);
const okIn = (env, name, v) => { const e = ep(env, name); return !!e && IOS.epOk(env, e) && IOS.epPath(env, e).vlan === v; };
const D = (env, n) => IOS.ensure(S.dev(env, n));
const BANNER = 'You are on HQ-IT-01 (IT desk). Network gear is managed with ssh from PowerShell.';
const person = (env, sam, name, title) => H.user(env, { sam, name, code: 'HQ', title, groups: ['GG-ERP-Users'] });
const pc = (env, name, sw, port, want, u) => IOS.campusPC(env, { name, sw, port, want, user: u ? u.sam : null });
const saved = names => ({ ok: env => names.every(n => S.dev(env, n).saved !== false), msg: 'The fix is only in the running config of ' + names.join(' / ') + '. Run write memory, or the next reboot or power cut undoes it.' });
const ipOf = (env, n) => (ep(env, n) || {}).ip || 'no address';

/* ================= L1 ================= */
/* new starter: desk port parked and shut */
T(1, 'Router & Switch', v => ({
  title: 'First day: ' + v.team.toLowerCase() + ' desk socket is dead', branch: HQ, priority: 'Medium', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  body: v.who + ' started today at desk ' + v.desk + '. Facilities patched the wall socket (label F1-' + v.port.split('/')[1] + ') to ' + v.port + ' on HQ-SW-F1. The PC shows a red cross on the network icon. ' + v.team + ' desks belong in VLAN ' + v.vlan + '.',
  setup(env) { IOS.campus(env); const u = person(env, v.sam, v.who, v.role); pc(env, v.pc, 'HQ-SW-F1', v.port, v.vlan, u); },
  evidence: [
    { re: /^ssh\s+(10\.0\.99\.11|hq-sw-f1)/i, note: 'Logged in to HQ-SW-F1.', clue: 'PowerShell on HQ-IT-01: ssh 10.0.99.11' },
    { re: sh('int', 'st'), note: v.port + ' is "disabled" (administratively down) and sits in VLAN 999 PARKING.', clue: 'On HQ-SW-F1: show interfaces status' },
    { re: new RegExp('^(do\\s+)?sh\\S*\\s+(run\\S*\\s+int\\S*|int\\S*)\\s+g\\S*' + v.port.split('/')[1] + '\\b|' + sh('vl').source, 'i'), note: 'The port config is "switchport access vlan 999" + "shutdown": the standard for unused ports.', clue: 'show running-config interface ' + v.port + ' (or show vlan brief)' }],
  chat: { open: 'Hi, it\'s my first day. The PC says "No internet" and there\'s a red cross on the network icon.', topics: [
    { q: 'Which label is on the wall socket?', a: 'It says F1-' + v.port.split('/')[1] + '.', k: /label|socket|wall|port/i },
    { q: 'Is the cable plugged in firmly at both ends?', a: 'Yes, it clicks in. There\'s no light next to the socket on the PC though.', k: /cable|plug|light/i }],
    verify: { ok: env => 'The red cross is gone. I have ' + ipOf(env, v.pc) + ' and the ' + v.team + ' share opens. Thank you!', no: env => { const p = D(env, 'HQ-SW-F1').ports[v.port]; return !p.admin ? 'Still the red cross. No light on the network card.' : 'There is a light now, but it says "No internet" and the address starts with ' + ipOf(env, v.pc).split('.').slice(0, 2).join('.') + '.'; } } },
  works: env => okIn(env, v.pc, v.vlan),
  lasting: [saved(['HQ-SW-F1'])],
  penalties: [{ test: env => Object.keys(D(env, 'HQ-SW-F1').ports).filter(k => k !== v.port && /^Gi0\/2[1-3]$/.test(k)).some(k => D(env, 'HQ-SW-F1').ports[k].admin), pts: 10, msg: 'Opened other unused ports too. Unused ports should stay shut and parked.' }],
  causes: ['The PC\'s network card is broken', 'The switch port is an unused port: parked in VLAN 999 and shut down', 'DHCP server is down', 'The cable is faulty'], cause: 1,
  keywords: ['vlan ' + v.vlan, v.port.toLowerCase(), 'no shutdown', 'parking', 'write memory'],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'From PowerShell on HQ-IT-01: ssh 10.0.99.11, then enable, show interfaces status. Find ' + v.port + '.',
    v.port + ' is disabled and in VLAN 999 (PARKING), like every unused port. ' + v.team + ' desks use VLAN ' + v.vlan + ': configure terminal, interface ' + v.port + ', switchport access vlan ' + v.vlan + ', description ' + v.team + ' desk ' + v.desk + ', no shutdown, end.',
    'Save it: write memory. Then show interfaces status again: ' + v.port + ' should be connected in VLAN ' + v.vlan + '. Ask ' + H.first(v.who) + ' to test.'],
  lesson: 'Good practice is to park unused switch ports in a dead VLAN and shut them, so nobody can plug in and get on the network. Bringing a desk into service means two changes: the right access VLAN and no shutdown, and then saving.',
  model: v.port + ' on HQ-SW-F1 was an unused port (VLAN 999, shutdown). Set access VLAN ' + v.vlan + ', description, no shutdown, write memory. ' + v.pc + ' got a VLAN ' + v.vlan + ' address and works.',
  solve: ['ssh 10.0.99.11', 'enable', 'show interfaces status', 'show running-config interface ' + v.port, 'configure terminal', 'interface ' + v.port, 'switchport access vlan ' + v.vlan, 'description ' + v.team + ' desk ' + v.desk, 'no shutdown', 'end', 'write memory', 'show interfaces status', 'exit', '?']
}), [{ who: 'Hira Naveed', sam: 'hnaveed', role: 'Finance Officer', team: 'Finance', vlan: 120, port: 'Gi0/21', desk: 9, pc: 'HQ-FIN-09' },
  { who: 'Omer Farooq', sam: 'ofarooq', role: 'Marketing Executive', team: 'Office', vlan: 110, port: 'Gi0/22', desk: 14, pc: 'HQ-OFF-14' }]);

/* duplex / speed hard-set on one port */
T(1, 'Router & Switch', v => ({
  title: v.title, branch: HQ, priority: 'Medium', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  docs: [{ kind: 'std', title: 'Patch records', text: v.pc + ' is patched to ' + v.sw + ' ' + v.port + '.' }], body: H.first(v.who) + '\'s PC (' + v.pc + ') takes minutes to open files from the share and video calls freeze. The PCs next to it are fine. Last week a contractor "tuned" some switch ports.',
  setup(env) { IOS.campus(env); const u = person(env, v.sam, v.who, v.role); pc(env, v.pc, v.sw, v.port, v.vlan, u); pc(env, v.pc2, v.sw, v.port2, v.vlan); const d = D(env, v.sw); Object.assign(d.ports[v.port], v.set); IOS.markStartup(d); IOS.logAdd(env, d, '%SYS-5-CONFIG_I: Configured from vty0 (10.0.0.115) by contractor', '*Dec  1 16:20:11'); IOS.sync(env); },
  evidence: [
    { re: sh('int', 'st'), note: v.port + ' shows Duplex "' + (v.set.duplex === 'auto' ? 'a-half' : v.set.duplex) + '" and Speed "' + (v.set.speed === 'auto' ? 'a-1000' : v.set.speed) + '", while the other desks show a-full / a-1000 (auto).', clue: 'On ' + v.sw + ': show interfaces status (Duplex and Speed columns)' },
    { re: new RegExp('^(do\\s+)?sh\\S*\\s+int\\S*\\s+(g\\S*' + v.port.split('/')[1] + '\\b|counters|co)', 'i'), note: v.set.duplex === 'full' ? v.port + ' counters: thousands of CRC errors, runts and late collisions. Classic duplex mismatch: the switch is forced to full, the PC fell back to half.' : v.port + ' counters: thousands of collisions. The port runs half duplex.', clue: 'show interfaces ' + v.port + ' (or show interfaces counters errors)' },
    { re: new RegExp('^(do\\s+)?sh\\S*\\s+run\\S*', 'i'), note: v.port + ' has "speed ' + v.set.speed + '"' + (v.set.duplex !== 'auto' ? ' and "duplex ' + v.set.duplex + '"' : ' with duplex left on auto') + ' set by hand.', clue: 'show running-config interface ' + v.port }],
  chat: { open: 'Opening a 20 MB spreadsheet from the share takes almost two minutes. My colleague opens the same file instantly.', topics: [
    { q: 'Does it happen with every program?', a: 'Anything on the network: files, Teams, the ERP. Things on the PC itself are fast.', k: /every|program|all|only/i },
    { q: 'Since when?', a: 'Since last week, I think. Before that it was fine.', k: /since|when|start/i }],
    verify: { ok: 'Wow, the spreadsheet opened in a second. Video is smooth too.', no: 'Still very slow.' } },
  works: env => !IOS.slowPort(env, D(env, v.sw), v.port) && okIn(env, v.pc, v.vlan),
  lasting: [saved([v.sw])],
  penalties: [{ test: env => IOS.slowPort(env, D(env, v.sw), v.port2), pts: 10, msg: 'Changed speed/duplex on a port that was fine.' }],
  causes: ['The file server is overloaded', 'Speed/duplex was hard-set on the switch port while the PC auto-negotiates, so the link runs half duplex with errors', 'The PC needs more RAM', 'Wi-Fi interference'], cause: 1,
  keywords: ['duplex', 'speed', 'auto', 'collisions', 'crc', v.port.toLowerCase(), 'write memory'],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh ' + (v.sw === 'HQ-SW-F1' ? '10.0.99.11' : '10.0.99.12') + ', then enable, show interfaces status. Compare the Duplex and Speed of ' + v.port + ' with the other desks.',
    'Look at the errors: show interfaces ' + v.port + '. Lots of CRC errors, late collisions or collisions mean a duplex problem.',
    'Put the port back to auto-negotiation: configure terminal, interface ' + v.port + ', speed auto, duplex auto, end. Then write memory and ask ' + H.first(v.who) + ' to test.'],
  lesson: 'Both ends of a link must agree on speed and duplex. If one side is forced and the other auto-negotiates, the auto side falls back to half duplex: the link works but drops and retransmits constantly. Leave access ports on auto unless both ends are set the same.',
  model: v.port + ' on ' + v.sw + ' was forced to speed ' + v.set.speed + (v.set.duplex !== 'auto' ? ' duplex ' + v.set.duplex : '') + ' by a contractor; PC negotiated half duplex: CRC/late collisions. Set speed auto, duplex auto, saved. Speed normal.',
  solve: ['ssh ' + (v.sw === 'HQ-SW-F1' ? '10.0.99.11' : '10.0.99.12'), 'en', 'sh int status', 'sh interfaces ' + v.port, 'show run int ' + v.port, 'conf t', 'int ' + v.port, 'speed auto', 'duplex auto', 'end', 'wr', 'exit', '?']
}), [{ title: 'Marketing PC is painfully slow on the network', who: 'Saad Hussain', sam: 'shussain2', role: 'Marketing Executive', sw: 'HQ-SW-F1', port: 'Gi0/5', port2: 'Gi0/6', vlan: 110, pc: 'HQ-OFF-05', pc2: 'HQ-OFF-06', set: { speed: '100', duplex: 'full' } },
  { title: 'Call centre agent\'s PC crawls since last week', who: 'Rida Zaheer', sam: 'rzaheer', role: 'Call Centre Agent', sw: 'HQ-SW-F2', port: 'Gi0/12', port2: 'Gi0/11', vlan: 130, pc: 'HQ-CC-12', pc2: 'HQ-CC-11', set: { speed: '100', duplex: 'auto' } }]);

/* config never saved, lost in a power cut */
T(1, 'Router & Switch', v => ({
  title: 'Yesterday\'s desk move undone after the power cut', branch: HQ, priority: 'High', reporter: { name: v.who, role: 'Finance Officer' }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  docs: [{ kind: 'change', title: 'Yesterday', text: 'Desk move: ' + H.first(v.who) + '\'s port ' + v.port + ' on HQ-SW-F1 moved to the Finance VLAN 120. Tested OK.' }], body: 'Yesterday IT moved ' + H.first(v.who) + '\'s desk to Finance and it worked. There was a power cut at 02:14 last night. This morning ' + H.first(v.who) + ' cannot open the Finance share or the payroll app again.',
  setup(env) { IOS.campus(env); const u = person(env, v.sam, v.who, 'Finance Officer'); const d = D(env, 'HQ-SW-F1'); d.ports[v.port].vlan = 110; d.ports[v.port].desc = 'Office desk ' + v.port.split('/')[1]; IOS.markStartup(d); d.powerCut = '02:14'; d.log = []; IOS.logAdd(env, d, '%SYS-5-RESTART: System restarted -- power-on after power failure', '*Dec  8 02:21:40'); IOS.logAdd(env, d, '%SYS-5-CONFIG_NV_ERR: Startup configuration last written 12 Nov 2026 by it.tech', '*Dec  8 02:21:41'); pc(env, v.pc, 'HQ-SW-F1', v.port, 120, u); },
  evidence: [
    { re: sh('ver'), note: 'HQ-SW-F1 uptime is about 7 hours: it restarted after the power failure at 02:14.', clue: 'On HQ-SW-F1: show version (uptime and why it restarted)' },
    { re: sh('int', 'st'), note: v.port + ' is back in VLAN 110 (OFFICE).', clue: 'show interfaces status' },
    { re: new RegExp(sh('start').source + '|' + sh('log').source, 'i'), note: 'The startup config (what the switch boots with) still has ' + v.port + ' in VLAN 110: yesterday\'s change was never saved with write memory.', clue: 'show startup-config (and show logging)' }],
  chat: { open: 'It worked all afternoon yesterday. Today it\'s like you never changed anything.', topics: [
    { q: 'What exactly fails?', a: 'The Finance share says access denied from this network, and payroll does not load at all.', k: /what|fail|error/i },
    { q: 'Did anything happen overnight?', a: 'Security said the power went off around 2 AM for a few minutes.', k: /night|power|overnight|happen/i }],
    verify: { ok: 'Finance share and payroll are back. Please make it stick this time!', no: 'Still the same: no Finance share.' } },
  works: env => okIn(env, v.pc, 120),
  lasting: [saved(['HQ-SW-F1'])],
  causes: ['The PC lost its domain trust', 'Yesterday\'s change was only in the running config; after the power cut the switch booted the old startup config', 'The Finance share was deleted', 'The power cut damaged the cable'], cause: 1,
  keywords: ['startup-config', 'running-config', 'write memory', 'power', 'vlan 120', v.port.toLowerCase()],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh 10.0.99.11, then enable, show version: how long has the switch been up?', 'show interfaces status shows ' + v.port + ' in VLAN 110 again. show startup-config: the change from yesterday is not there.',
    'Redo it: configure terminal, interface ' + v.port + ', switchport access vlan 120, end. This time save it: write memory (same as copy running-config startup-config).'],
  lesson: 'A router or switch runs from its running config in memory. Only write memory copies it to the startup config that survives a reboot. A change that is not saved is lost at the next power cut, reload or crash.',
  model: 'HQ-SW-F1 rebooted after the 02:14 power cut and loaded the old startup config: ' + v.port + ' back in VLAN 110 because yesterday\'s change was never saved. Re-applied access VLAN 120 and saved with write memory.',
  solve: ['ssh 10.0.99.11', 'enable', 'show version', 'show interfaces status', 'show startup-config', 'configure terminal', 'interface ' + v.port, 'switchport access vlan 120', 'end', 'copy running-config startup-config', '', 'exit', '?']
}), [{ who: 'Sana Iftikhar', sam: 'siftikhar', port: 'Gi0/16', pc: 'HQ-FIN-04' }]);

/* ================= L2 ================= */
/* voice VLAN missing after switch swap */
T(2, 'Router & Switch', v => {
  const phones = [1, 2, 3, 4, 5, 6];
  return {
    title: 'Call centre phones stuck on "Registering" after switch swap', branch: HQ, priority: 'Critical', reporter: { name: v.who, role: 'Call Centre Supervisor' }, start: 'HQ-IT-01', strict: true,
    banner: BANNER,
    body: 'HQ-SW-F2 was replaced on Saturday and the config was pasted from the old switch. Since Monday morning the desk phones at seats 1 to 6 show "Registering..." forever. The agents\' PCs (plugged into the phones) work. Seats 7 onwards were not touched.',
    setup(env) {
      IOS.campus(env); const u = person(env, v.sam, v.who, 'Call Centre Supervisor'); const d = D(env, 'HQ-SW-F2');
      phones.forEach(i => { d.ports['Gi0/' + i].voice = 0; IOS.endpoint(env, { name: 'SEP-CC' + String(i).padStart(2, '0'), kind: 'phone', sw: 'HQ-SW-F2', port: 'Gi0/' + i, want: 140 }); pc(env, 'HQ-CC-0' + i, 'HQ-SW-F2', 'Gi0/' + i, 130, i === 1 ? u : null); });
      IOS.endpoint(env, { name: 'SEP-CC07', kind: 'phone', sw: 'HQ-SW-F2', port: 'Gi0/7', want: 140 }); pc(env, 'HQ-CC-07', 'HQ-SW-F2', 'Gi0/7', 130);
      IOS.markStartup(d); IOS.sync(env);
    },
    evidence: [
      { re: sh('cdp', 'n'), note: 'CDP sees the phones on Gi0/1-7, but "show cdp neighbors detail" says no voice VLAN is advertised to the phones on Gi0/1-6.', clue: 'On HQ-SW-F2: show cdp neighbors detail' },
      { re: new RegExp(sh('vl').source + '|' + sh('int', 'g\\S*0/[1-6]', 'sw').source, 'i'), note: 'VLAN 140 (VOICE) lists Gi0/7 onwards, but not Gi0/1-6. Their "Voice VLAN" is none.', clue: 'show vlan brief, or show interfaces Gi0/1 switchport' },
      { re: sh('mac'), note: 'The phones\' MAC addresses are learned in VLAN 130 (the data VLAN) on Gi0/1-6, so they get a PC address and cannot reach the phone system.', clue: 'show mac address-table' }],
    chat: { open: 'All six phones in the first row say "Registering". We\'re taking customer calls on mobiles.', topics: [
      { q: 'What IP address does a broken phone show (Settings > Network)?', a: env => 'Phone 1 shows IP ' + ipOf(env, 'SEP-CC01') + '. A working phone at seat 7 shows ' + ipOf(env, 'SEP-CC07') + '.', k: /ip|address|settings|network/i },
      { q: 'Do the PCs behind the phones work?', a: 'Yes, the PCs are fine. Just the phones.', k: /pc|computer/i }],
      verify: { ok: 'All phones registered, we have dial tone again!', no: env => { const bad = phones.filter(i => !okIn(env, 'SEP-CC0' + i, 140)).length; const pcs = phones.filter(i => !okIn(env, 'HQ-CC-0' + i, 130)).length; return (bad ? bad + ' phones still say Registering.' : 'Phones OK now.') + (pcs ? ' And now ' + pcs + ' agent PCs have no network!' : ''); } } },
    works: env => phones.every(i => okIn(env, 'SEP-CC0' + i, 140) && okIn(env, 'HQ-CC-0' + i, 130)) && okIn(env, 'SEP-CC07', 140),
    lasting: [saved(['HQ-SW-F2'])],
    causes: ['The phone system server is down', 'The voice VLAN (140) was missing from the replaced switch\'s seat ports, so phones landed in the data VLAN', 'PoE budget exceeded', 'DHCP scope for phones is full'], cause: 1,
    keywords: ['voice vlan', '140', 'cdp', 'interface range', 'gi0/1', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh 10.0.99.12, then enable, show vlan brief. Which ports are in VLAN 140 (VOICE)? Compare Gi0/1 with Gi0/7: show interfaces Gi0/1 switchport.',
      'show cdp neighbors detail: the phones on Gi0/1-6 are told no voice VLAN, so they use the data VLAN 130.',
      'Add the voice VLAN to all six seats at once: configure terminal, interface range Gi0/1 - 6, switchport voice vlan 140, end. Keep access VLAN 130 for the PCs. Then write memory.'],
    lesson: 'An IP phone with a PC behind it shares one switch port: untagged frames (the PC) go in the access VLAN, the phone tags its traffic with the voice VLAN it learns from CDP/LLDP. Without switchport voice vlan the phone lands in the data VLAN.',
    model: 'After the HQ-SW-F2 swap, Gi0/1-6 lacked "switchport voice vlan 140"; phones got 10.0.30.x and could not register. Added voice VLAN 140 with interface range Gi0/1 - 6 (access VLAN 130 kept), saved. Phones registered, PCs unaffected.',
    solve: ['ssh 10.0.99.12', 'en', 'show vlan brief', 'show int gi0/1 switchport', 'show cdp neighbors detail', 'show mac address-table', 'conf t', 'interface range gi0/1 - 6', 'switchport voice vlan 140', 'end', 'write memory', 'exit', '?']
  };
}, [{ who: 'Nimra Aslam', sam: 'naslam' }]);

/* VLAN missing from a trunk */
T(2, 'Router & Switch', v => ({
  title: v.title, branch: HQ, priority: 'High', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  body: v.body, docs: v.docs,
  setup(env) {
    IOS.campus(env); const u = person(env, v.sam, v.who, v.role);
    v.eps(env, u);
    const d = D(env, v.dev); d.ports[v.trunk].allowed = IOS.vfmt(IOS.vlist(d.ports[v.trunk].allowed === 'all' ? '110,120,130,140,150,199' : d.ports[v.trunk].allowed).filter(x => x !== v.vlan)); IOS.markStartup(d);
    IOS.logAdd(env, d, '%SYS-5-CONFIG_I: Configured from vty0 (10.0.0.115) by contractor (' + v.trunk + ' trunk allowed ' + d.ports[v.trunk].allowed + ')', '*Dec  5 18:02:44');
    IOS.sync(env);
  },
  evidence: [
    { re: sh('int', 'tr'), note: v.dev + ' ' + v.trunk + ' allows ' + v.allowedNote + ': VLAN ' + v.vlan + ' is missing from the trunk. The other end still allows it.', clue: 'show interfaces trunk on HQ-CORE01 and on the floor switch (compare both ends)' },
    { re: sh('mac'), note: 'The ' + v.what + ' MAC addresses are learned on the floor switch in VLAN ' + v.vlan + ' but never reach HQ-CORE01.', clue: 'show mac address-table on both switches' },
    { re: new RegExp(sh('ip', 'int', 'b').source + '|' + sh('vl').source, 'i'), note: 'VLAN ' + v.vlan + ' exists on both switches and the SVI Vlan' + v.vlan + ' on the core is up, so the VLAN itself is fine.', clue: 'show vlan brief, show ip interface brief on HQ-CORE01' }],
  chat: { open: v.open, topics: [{ q: 'Did anything change recently?', a: 'A contractor did a "trunk cleanup" on Friday evening, I was told.', k: /change|recent|contractor|friday/i }, { q: 'Is everything else on the floor working?', a: 'Yes, everything else works.', k: /else|other|everything/i }],
    verify: { ok: v.ok, no: env => v.others(env) ? 'Still the same.' : 'Now even MORE things are broken on the floor! Phones and PCs just dropped.' } },
  works: env => v.check(env) && v.others(env),
  lasting: [saved([v.dev])],
  penalties: [{ test: env => S.did(env, 'trunkallowed') && env.actions.some(a => a.type === 'trunkallowed' && a.op === '' && !/,/.test(a.v)), pts: 15, msg: 'Used "switchport trunk allowed vlan <n>" without "add": that REPLACES the list and cuts every other VLAN off the trunk.' }],
  causes: ['The DHCP scope for VLAN ' + v.vlan + ' is full', 'VLAN ' + v.vlan + ' was removed from the allowed list on one end of the uplink trunk', 'The VLAN was deleted', 'The SVI is shut down'], cause: 1,
  keywords: ['trunk', 'allowed vlan', 'add', String(v.vlan), v.trunk.toLowerCase(), 'write memory'],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh 10.0.0.1 (HQ-CORE01) and ssh ' + v.mgmt + ' (' + v.floor + '), then enable, show interfaces trunk on both. Compare "Vlans allowed on trunk" for the uplink.',
    'On ' + v.dev + ' the uplink ' + v.trunk + ' is missing VLAN ' + v.vlan + '. Careful: switchport trunk allowed vlan ' + v.vlan + ' (without add) would replace the whole list.',
    'On ' + v.dev + ': configure terminal, interface ' + v.trunk + ', switchport trunk allowed vlan add ' + v.vlan + ', end, write memory. Then show interfaces trunk again.'],
  lesson: 'A trunk only carries the VLANs in its allowed list, and both ends must allow the VLAN. "switchport trunk allowed vlan add X" adds one; "switchport trunk allowed vlan X" replaces the list and is a classic outage.',
  model: v.dev + ' ' + v.trunk + ' (uplink) had VLAN ' + v.vlan + ' removed from the allowed list during a cleanup, so ' + v.what + ' got no DHCP. Added it back with "switchport trunk allowed vlan add ' + v.vlan + '", saved. All devices got addresses.',
  solve: ['ssh 10.0.0.1', 'enable', 'show interfaces trunk', 'show ip interface brief', 'show mac address-table', 'exit', 'ssh ' + v.mgmt, 'enable', 'show interfaces trunk', 'show mac address-table', 'exit', 'ssh ' + (v.dev === 'HQ-CORE01' ? '10.0.0.1' : v.mgmt), 'enable', 'configure terminal', 'interface ' + v.trunk, 'switchport trunk allowed vlan add ' + v.vlan, 'end', 'write memory', 'show interfaces trunk', 'exit', '?']
}), [
  { title: 'New CCTV cameras on floor 2 get no IP address', who: 'Kamran Yousaf', sam: 'kyousaf', role: 'Security Supervisor', dev: 'HQ-CORE01', trunk: 'Gi0/3', vlan: 150, floor: 'HQ-SW-F2', mgmt: '10.0.99.12', what: 'cameras\'', allowedNote: '110,120,130,140,199',
    docs: [{ kind: 'std', title: 'Patch records', text: 'New CCTV cameras (floor 2): HQ-SW-F2 Gi0/17 to Gi0/20, VLAN 150 CCTV.' }], body: 'Four new CCTV cameras were installed on floor 2. They power up but never get an IP address, so the recorder cannot add them. The call centre on the same switch works.', open: 'The installer says the cameras power up fine but sit on "DHCP..." forever.', ok: 'The recorder found all four cameras. Thanks!',
    eps: env => { [17, 18, 19, 20].forEach(i => IOS.endpoint(env, { name: 'CAM-F2-0' + (i - 16), kind: 'camera', sw: 'HQ-SW-F2', port: 'Gi0/' + i, want: 150 })); [1, 2].forEach(i => { IOS.endpoint(env, { name: 'SEP-CC0' + i, kind: 'phone', sw: 'HQ-SW-F2', port: 'Gi0/' + i, want: 140 }); pc(env, 'HQ-CC-0' + i, 'HQ-SW-F2', 'Gi0/' + i, 130); }); },
    check: env => [1, 2, 3, 4].every(i => okIn(env, 'CAM-F2-0' + i, 150)), others: env => [1, 2].every(i => okIn(env, 'SEP-CC0' + i, 140) && okIn(env, 'HQ-CC-0' + i, 130)) },
  { title: 'Finance floor lost the network after a "trunk cleanup"', who: 'Tariq Mehmood', sam: 'tmehmood', role: 'Finance Manager', dev: 'HQ-SW-F1', trunk: 'Gi0/24', vlan: 120, floor: 'HQ-SW-F1', mgmt: '10.0.99.11', what: 'Finance PCs\'', allowedNote: '110,130,140,150,199',
    docs: [{ kind: 'std', title: 'Patch records', text: 'Finance desks (floor 1): HQ-SW-F1 Gi0/13 to Gi0/20, VLAN 120.' }], body: 'Since Monday every Finance PC on floor 1 shows "No internet" with a 169.254 address. The office PCs on the same switch are fine.', open: 'The whole Finance team is offline. Month-end closing is today!', ok: 'Finance is back online. Phew.',
    eps: (env, u) => { pc(env, 'HQ-FIN-01', 'HQ-SW-F1', 'Gi0/13', 120, u); pc(env, 'HQ-FIN-02', 'HQ-SW-F1', 'Gi0/14', 120); pc(env, 'HQ-OFF-03', 'HQ-SW-F1', 'Gi0/3', 110); },
    check: env => okIn(env, 'HQ-FIN-01', 120) && okIn(env, 'HQ-FIN-02', 120), others: env => okIn(env, 'HQ-OFF-03', 110) }]);

/* SVI: DHCP relay missing / SVI shut */
T(2, 'Router & Switch', v => ({
  title: v.title, branch: HQ, priority: 'High', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  body: v.body, docs: v.docs,
  setup(env) { IOS.campus(env); const u = person(env, v.sam, v.who, v.role); v.eps(env, u); const c = D(env, 'HQ-CORE01'); v.brk(c); IOS.markStartup(c); IOS.logAdd(env, c, '%SYS-5-CONFIG_I: Configured from vty0 (10.0.0.115) by netops (' + v.logwhat + ')', '*Dec  7 21:40:12'); IOS.sync(env); },
  evidence: [
    { re: sh('ip', 'int', 'b'), note: v.briefNote, clue: 'On HQ-CORE01: show ip interface brief (look at the Vlan interfaces)' },
    { re: new RegExp(sh('ip', 'int', 'vl\\S*' + v.vlan).source + '|' + sh('run').source, 'i'), note: v.cfgNote, clue: 'show ip interface Vlan' + v.vlan + ' or show running-config interface Vlan' + v.vlan },
    { re: /^(ipconfig|ping\s+10\.0\.(20|30)\.)/i, note: 'The affected PCs have 169.254.x.x addresses: no DHCP answer reached them.', clue: 'Ask the user (Chat) what address the PC shows, or ping its gateway' }],
  chat: { open: v.open, topics: [{ q: 'What IP address does the PC show (ipconfig)?', a: env => 'It says ' + ipOf(env, v.pcs[0]) + '.', k: /ip|address|ipconfig/i }, { q: 'Does it affect the whole team?', a: 'Yes, everyone in the team. Other departments are fine.', k: /team|everyone|whole|other/i }],
    verify: { ok: 'Everyone has a proper address now and things work.', no: 'Still 169.254 and nothing works.' } },
  works: env => v.pcs.every(n => okIn(env, n, v.vlan)),
  lasting: [saved(['HQ-CORE01']), { ok: env => { const s = D(env, 'HQ-CORE01').svis['Vlan' + v.vlan]; return !!s && s.helper.includes('10.0.0.10') && s.helper.includes('10.0.0.11'); }, msg: 'Only one DHCP server is set as helper. If HQ-DC01 is down, the VLAN loses DHCP again: relay to both 10.0.0.10 and 10.0.0.11.' }],
  causes: v.causes, cause: 1,
  keywords: ['svi', 'vlan' + v.vlan, v.key, 'dhcp', 'write memory'],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh 10.0.0.1 (HQ-CORE01), then enable, show ip interface brief. Look at Vlan' + v.vlan + ' and compare it with Vlan110.', v.hint2, v.hint3 + ' Then write memory.'],
  lesson: 'In a routed core, each VLAN has an SVI (interface vlan X) as its gateway. DHCP requests are broadcasts that do not cross VLANs, so the SVI needs ip helper-address pointing at the DHCP servers, and the SVI must be up.',
  model: v.model,
  solve: ['ssh 10.0.0.1', 'enable', 'show ip interface brief', 'show ip interface Vlan' + v.vlan, 'show running-config interface Vlan' + v.vlan, 'configure terminal', 'interface vlan ' + v.vlan].concat(v.fix, ['end', 'write memory', 'exit', 'ping ' + v.vlanGw, '?'])
}), [
  { title: 'Whole Finance team gets 169.254 addresses after core work', who: 'Tariq Mehmood', sam: 'tmehmood', role: 'Finance Manager', vlan: 120, vlanGw: '10.0.20.1', pcs: ['HQ-FIN-01', 'HQ-FIN-02'], key: 'ip helper-address', logwhat: 'Vlan120 rebuilt',
    body: 'Network ops rebuilt some VLAN interfaces on HQ-CORE01 last night. This morning every Finance PC shows a 169.254 address. Office PCs on the same floor are fine.', open: 'Finance cannot work, all PCs say "No internet".',
    eps: (env, u) => { pc(env, 'HQ-FIN-01', 'HQ-SW-F1', 'Gi0/13', 120, u); pc(env, 'HQ-FIN-02', 'HQ-SW-F1', 'Gi0/14', 120); pc(env, 'HQ-OFF-03', 'HQ-SW-F1', 'Gi0/3', 110); },
    brk: c => { c.svis.Vlan120.helper = []; }, briefNote: 'Vlan120 is up/up with 10.0.20.1: the gateway exists.', cfgNote: 'Vlan120 has no "ip helper-address" (Helper address is not set), unlike Vlan110 which relays to 10.0.0.10 and 10.0.0.11.',
    causes: ['DHCP server out of addresses', 'The Finance SVI on the core lost its ip helper-address, so DHCP broadcasts never reach the servers', 'Finance VLAN deleted', 'Cables unplugged'],
    hint2: 'show ip interface Vlan120: "Helper address is not set". Vlan110 has two helpers.', hint3: 'configure terminal, interface vlan 120, ip helper-address 10.0.0.10, ip helper-address 10.0.0.11, end.', fix: ['ip helper-address 10.0.0.10', 'ip helper-address 10.0.0.11'],
    model: 'HQ-CORE01 Vlan120 SVI lost its DHCP relay (no ip helper-address) during last night\'s rebuild. Added helpers 10.0.0.10 and 10.0.0.11, saved. Finance PCs got 10.0.20.x addresses.' },
  { title: 'Call centre PCs have no network, phones work', who: 'Nimra Aslam', sam: 'naslam', role: 'Call Centre Supervisor', vlan: 130, vlanGw: '10.0.30.1', pcs: ['HQ-CC-01', 'HQ-CC-02'], key: 'no shutdown', logwhat: 'Vlan130 shutdown',
    body: 'Since 07:30 the call centre agents\' PCs on floor 2 have no network: 169.254 addresses. Their desk phones (plugged into the same sockets) work fine.', open: 'Agents can take calls but cannot open the CRM.',
    eps: (env, u) => { [1, 2].forEach(i => { IOS.endpoint(env, { name: 'SEP-CC0' + i, kind: 'phone', sw: 'HQ-SW-F2', port: 'Gi0/' + i, want: 140 }); pc(env, 'HQ-CC-0' + i, 'HQ-SW-F2', 'Gi0/' + i, 130, i === 1 ? u : null); }); },
    brk: c => { c.svis.Vlan130.admin = false; }, briefNote: 'Vlan130 is "administratively down": the call centre VLAN\'s gateway is switched off.', cfgNote: 'interface Vlan130 has "shutdown" in its config; Vlan140 (voice) is up, which is why phones work.',
    causes: ['The CRM server is down', 'The call centre VLAN\'s gateway (SVI Vlan130) on the core is shut down', 'Phones are faulty', 'DHCP scope full'],
    hint2: 'Vlan130 shows "administratively down". Confirm it in the config: show running-config interface Vlan130.', hint3: 'configure terminal, interface vlan 130, no shutdown, end.', fix: ['no shutdown'],
    model: 'HQ-CORE01 SVI Vlan130 (call centre gateway) was administratively down after last night\'s maintenance. no shutdown, saved. PCs renewed to 10.0.30.x, CRM works; voice VLAN 140 was unaffected.' }]);

/* port security */
T(2, 'Router & Switch', v => ({
  title: v.title, branch: HQ, priority: 'Medium', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  body: v.body, docs: v.docs,
  setup(env) { IOS.campus(env); const u = person(env, v.sam, v.who, v.role); const d = D(env, v.sw); Object.assign(d.ports[v.port], { sec: true, secMax: 1, sticky: true, secViol: 'shutdown', secMacs: v.old ? [{ mac: v.old, sticky: true }] : [] }); IOS.markStartup(d); v.eps(env, u); IOS.sync(env); IOS.markStartup(d); },
  evidence: [
    { re: sh('int', 'st'), note: v.port + ' is err-disabled.', clue: 'On ' + v.sw + ': show interfaces status' },
    { re: new RegExp(sh('port-s').source + '|' + sh('log').source, 'i'), note: v.secNote, clue: 'show port-security interface ' + v.port + ' and show logging' },
    { re: sh('run'), note: v.cfgNote, clue: 'show running-config interface ' + v.port }],
  chat: { open: v.open, topics: v.topics, verify: { ok: v.ok, no: 'Still no network on that desk.' } },
  works: env => v.check(env) && IOS.portUp(env, D(env, v.sw), v.port),
  lasting: [saved([v.sw]), { ok: env => D(env, v.sw).ports[v.port].sec, msg: 'Port security was turned off on ' + v.port + ': anyone can now plug any device into that desk.' }],
  penalties: [{ test: env => S.did(env, 'nosec'), pts: 20, msg: 'Disabled port security instead of fixing the allowed MAC addresses.' }],
  causes: v.causes, cause: 1,
  keywords: ['port-security', 'err-disabled', 'sticky', v.key, 'shutdown', 'no shutdown', 'write memory'],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh ' + (v.sw === 'HQ-SW-F1' ? '10.0.99.11' : '10.0.99.12') + ', then enable, show interfaces status (' + v.port + ' is err-disabled), show port-security interface ' + v.port + '.', v.hint2,
    'After that, bounce the port: interface ' + v.port + ', shutdown, no shutdown, end. Check show port-security interface ' + v.port + ' says Secure-up, then write memory (sticky MACs are part of the config).'],
  lesson: 'Port security limits which and how many MAC addresses may use a port. Sticky MACs are learned automatically and written into the running config, so they must be saved and cleaned up when hardware changes. An err-disabled port needs shutdown / no shutdown (or errdisable recovery) after the cause is fixed.',
  model: v.model,
  solve: ['ssh ' + (v.sw === 'HQ-SW-F1' ? '10.0.99.11' : '10.0.99.12'), 'enable', 'show interfaces status', 'show port-security interface ' + v.port, 'show logging', 'show running-config interface ' + v.port].concat(v.fix, ['shutdown', 'no shutdown', 'end', 'write memory', 'exit', '?'])
}), [
  { title: 'Hot desk port dead after laptop refresh', who: 'Faisal Qureshi', sam: 'fqureshi', role: 'Business Analyst', sw: 'HQ-SW-F1', port: 'Gi0/7', old: '001a.2b11.7c40', key: 'clear port-security sticky',
    docs: [{ kind: 'std', title: 'Patch records', text: 'Hot desk 7: HQ-SW-F1 Gi0/7.' }], body: H.first('Faisal Qureshi') + ' got a new laptop today (old one returned to IT). At hot desk 7 the new laptop has no network at all; on Wi-Fi it works.',
    open: 'My new laptop gets no network at desk 7. The old one worked there yesterday.', ok: 'Network at desk 7 works with the new laptop now.',
    topics: [{ q: 'Did you plug the old laptop in there before?', a: 'Yes, every day for two years. IT took it back this morning.', k: /old|before|previous/i }],
    eps: (env, u) => pc(env, 'HQ-LT-FQ02', 'HQ-SW-F1', 'Gi0/7', 110, u),
    check: env => okIn(env, 'HQ-LT-FQ02', 110), secNote: 'Port security: maximum 1 MAC, the sticky MAC is the OLD laptop (001a.2b11.7c40). The new laptop\'s MAC caused a violation and the port shut down.',
    cfgNote: 'The config has "switchport port-security mac-address sticky 001a.2b11.7c40": the old laptop was learned and saved.',
    causes: ['The new laptop\'s network card is faulty', 'Port security still holds the old laptop\'s sticky MAC (maximum 1), so the new laptop triggered a violation', 'Desk 7 cable broken', 'The laptop is not joined to the domain'],
    hint2: 'The only allowed (sticky) MAC is the old laptop. Remove it: configure terminal, interface Gi0/7, no switchport port-security mac-address sticky 001a.2b11.7c40 (or from enable: clear port-security sticky interface Gi0/7).',
    fix: ['configure terminal', 'interface Gi0/7', 'no switchport port-security mac-address sticky 001a.2b11.7c40'],
    model: 'Gi0/7 had port security max 1 with the old laptop\'s sticky MAC 001a.2b11.7c40; the new laptop triggered a violation (err-disabled). Removed the old sticky MAC, bounced the port, new MAC learned sticky, saved.' },
  { title: 'Desk goes dead when the new IP phone is plugged in', who: 'Ayesha Noor', sam: 'anoor', role: 'Call Centre Agent', sw: 'HQ-SW-F2', port: 'Gi0/14', old: null, key: 'maximum 2',
    docs: [{ kind: 'std', title: 'Patch records', text: 'Call centre seat 14: HQ-SW-F2 Gi0/14.' }], body: 'Seat 14 on the call centre floor got a desk phone today; the PC is plugged into the back of the phone as usual. As soon as the phone was connected, both the phone and the PC lost the network.',
    open: 'When I plug in the new phone, everything at my desk dies. Without the phone my PC worked.', ok: 'Phone and PC both work now!',
    topics: [{ q: 'Is the PC plugged into the back of the phone?', a: 'Yes, PC into the phone\'s "PC" port and the phone into the wall, like the other seats.', k: /back|phone|pc port|plug/i }],
    eps: (env, u) => { pc(env, 'HQ-CC-14', 'HQ-SW-F2', 'Gi0/14', 130, u); IOS.sync(env); IOS.endpoint(env, { name: 'SEP-CC14', kind: 'phone', sw: 'HQ-SW-F2', port: 'Gi0/14', want: 140 }); },
    check: env => okIn(env, 'HQ-CC-14', 130) && okIn(env, 'SEP-CC14', 140), secNote: 'Port security: maximum 1 MAC. The PC\'s MAC was learned (sticky); the phone\'s MAC was a second address, so the port went err-disabled.',
    cfgNote: 'Gi0/14 has switchport port-security with no maximum line (default 1), but a phone and a PC need 2 addresses on one port.',
    causes: ['The phone is faulty', 'Port security allows only 1 MAC address, but a phone with a PC behind it needs 2', 'PoE is off', 'Voice VLAN missing'],
    hint2: 'A phone plus a PC are two MAC addresses. Allow two: configure terminal, interface Gi0/14, switchport port-security maximum 2.',
    fix: ['configure terminal', 'interface Gi0/14', 'switchport port-security maximum 2'],
    model: 'Gi0/14 port security maximum was 1; adding a desk phone (second MAC) caused a violation and err-disable. Set maximum 2, bounced the port, both MACs learned sticky, saved.' }]);

/* branch router DHCP pool */
T(2, 'Router & Switch', v => {
  const net = H.net(v.code), rtr = v.code + '-RTR01';
  const boh = [1, 2].map(i => v.code + '-BOH-0' + i);
  return {
    title: v.title, branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01', strict: true,
    banner: 'Remote session to ' + v.code + '-BOH-01.', docs: [{ kind: 'std', title: H.BR[v.code].n + ' addressing', text: 'In this branch the router ' + rtr + ' is the DHCP server for back-office PCs (pool LAN). Tills use static addresses.' }],
    body: v.body, docs: v.docs,
    setup(env) {
      const r = S.router(env, v.code); IOS.ensure(r); r.pools.LAN = { name: 'LAN', network: net + '.0', netmask: '255.255.255.0', gw: net + '.1', dns: ['10.0.0.10', '10.0.0.11'], lease: '1' }; r.excluded = [{ lo: net + '.1', hi: net + '.99' }];
      H.srv(env, v.code); const ms = boh.map((n, i) => H.boh(env, v.code, i + 1, { ip: '', leaseIp: net + '.1' + (i + 1) + '0' }));
      H.pos(env, v.code, 1, { m: { dhcp: false } });
      if (!v.newPc) v.brk(r, net);
      ms.forEach(m => { m.ip = ''; S.dhcpRenew(env, m); });
      if (v.newPc) v.brk(r, net); IOS.markStartup(r);
      if (v.newPc) { const m = H.boh(env, v.code, 3, { ip: '', leaseIp: '' }); m.leaseIp = net + '.150'; m.ip = ''; S.dhcpRenew(env, m); }
      IOS.logAdd(env, r, '%SYS-5-CONFIG_I: Configured from console by vendor (' + v.logwhat + ')', '*Dec  6 09:10:31');
    },
    evidence: [
      { re: /^ipconfig/i, note: v.ipNote, clue: 'ipconfig /all on ' + v.code + '-BOH-01 (or ask about the new PC)' },
      { re: new RegExp(sh('ip', 'dhcp', 'p').source + '|' + sh('run').source, 'i'), note: v.poolNote, clue: 'On ' + rtr + ': show ip dhcp pool and show running-config | section dhcp' },
      { re: sh('ip', 'dhcp', 'b'), note: 'show ip dhcp binding lists the leases handed out by the router.', clue: 'show ip dhcp binding on ' + rtr }],
    chat: { open: v.open, topics: [{ q: 'Please restart the back-office PCs now.', a: env => { Object.values(env.machines).filter(m => m.name.startsWith(v.code + '-BOH')).forEach(m => S.dhcpRenew(env, m)); return 'Restarted them all. ' + boh.concat(v.newPc ? [v.code + '-BOH-03'] : []).map(n => n.slice(-6) + ': ' + ipOf(env, n)).join(', ') + '.'; }, k: /restart|reboot|renew/i },
      { q: 'Did anyone work on the network recently?', a: 'The vendor replaced the router on Saturday and loaded "the standard config".', k: /work|change|recent|vendor|router/i }],
      verify: { ok: 'Back office is working again: ERP and email both open.', no: env => 'Still not working. ' + boh.concat(v.newPc ? [v.code + '-BOH-03'] : []).map(n => n.slice(-6) + ' has ' + ipOf(env, n)).join(', ') + '.' } },
    works: env => boh.concat(v.newPc ? [v.code + '-BOH-03'] : []).every(n => { const m = env.machines[n]; return m.ip && !/^169/.test(m.ip) && m.gw === net + '.1' && S.reach(env, m, '10.0.0.10').ok; }),
    lasting: [saved([rtr]), { ok: env => { const r = D(env, rtr); return r.excluded.some(x => x.lo === net + '.1' && IOS.n(x.hi) >= IOS.n(net + '.60')) ; }, msg: 'The static range (.1-.99: router, server, tills, printers) is no longer excluded from DHCP, so the router may hand a till\'s or printer\'s address to a PC.' }],
    causes: v.causes, cause: 1,
    keywords: ['dhcp pool', v.key, 'show ip dhcp pool', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ipconfig /all on ' + v.code + '-BOH-01 first. Then ssh ' + net + '.1, enable, show ip dhcp pool, show running-config | section dhcp.', v.hint2, 'write memory, then ask the manager (Chat) to restart the back-office PCs so they renew their leases, and test ping 10.0.0.10.'],
    lesson: 'A router can be the DHCP server: ip dhcp pool sets the network, default-router (option 3) and dns-server (option 6); ip dhcp excluded-address keeps static addresses out of the pool. Clients only pick up a corrected option when they renew.',
    model: v.model,
    solve: ['ipconfig /all', 'ssh ' + net + '.1', 'enable', 'show ip dhcp pool', 'show running-config | section dhcp', 'show ip dhcp binding', 'configure terminal'].concat(v.fix(net), ['end', 'write memory', 'exit', '#0', 'ping 10.0.0.10', '?'])
  };
}, [
  { code: 'JT', who: 'Haris Mahmood', title: 'Back-office PCs lost HQ and internet after router swap', key: 'default-router', logwhat: 'ip dhcp pool LAN',
    body: 'The branch router was replaced on Saturday. Since then both back-office PCs have an IP address but cannot open ERP, email or any website. The tills are fine.', open: 'The PCs show an address, but nothing outside the branch works.',
    brk: (r, net) => { r.pools.LAN.gw = net + '.254'; }, ipNote: 'The PC has a DHCP address but its Default Gateway is .254, which does not exist. The router is .1.',
    poolNote: 'Pool LAN hands out default-router .254 instead of .1.', causes: ['ERP server down', 'The router\'s DHCP pool gives clients the wrong default gateway (.254)', 'DNS failure', 'Cables'],
    hint2: 'Fix the gateway handed to clients: configure terminal, ip dhcp pool LAN, default-router ' + H.net('JT') + '.1, end.', fix: net => ['ip dhcp pool LAN', 'default-router ' + net + '.1'],
    model: 'New JT-RTR01 DHCP pool LAN handed out default-router .254 (wrong). Set default-router .1, saved, PCs renewed and reach HQ.' },
  { code: 'CLF', who: 'Asma Siddiqui', title: 'New back-office PC gets a 169.254 address', key: 'excluded-address', newPc: true, logwhat: 'ip dhcp excluded-address',
    body: 'A third back-office PC (CLF-BOH-03) was delivered today. It only gets a 169.254 address. The two existing PCs work. The vendor reconfigured the router on Saturday.', open: 'The new PC says "No internet" and the address starts with 169.254.',
    brk: (r, net) => { r.excluded = [{ lo: net + '.1', hi: net + '.254' }]; }, ipNote: 'The existing PCs kept their old leases, but the new PC (CLF-BOH-03) never gets an offer.',
    poolNote: 'Pool LAN: Total 254, Excluded 254, Free 0. The excluded range is .1-.254 instead of .1-.99, so there is nothing left to lease.', causes: ['The new PC\'s network card is faulty', 'The DHCP excluded range covers the whole subnet (.1-.254), so the pool has no free addresses', 'Too many devices in the branch', 'The new PC is not in AD'],
    hint2: 'The excluded range must be .1-.99 only: configure terminal, no ip dhcp excluded-address ' + H.net('CLF') + '.1 ' + H.net('CLF') + '.254, ip dhcp excluded-address ' + H.net('CLF') + '.1 ' + H.net('CLF') + '.99, end.', fix: net => ['no ip dhcp excluded-address ' + net + '.1 ' + net + '.254', 'ip dhcp excluded-address ' + net + '.1 ' + net + '.99'],
    model: 'CLF-RTR01 excluded .1-.254 (typo for .99), so pool LAN had 0 free addresses and CLF-BOH-03 got APIPA. Replaced with ip dhcp excluded-address .1 .99, saved; new PC leased an address.' }]);

/* static route on the VPN hub */
T(2, 'Router & Switch', v => {
  const net = H.net(v.code);
  return {
    title: v.title, branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-IT-01', strict: true,
    banner: BANNER,
    body: v.body, docs: v.docs,
    setup(env) { IOS.campus(env); const r = S.router(env, v.code); H.srv(env, v.code); H.boh(env, v.code, 1); H.pos(env, v.code, 1); const w = D(env, 'HQ-WAN01'); v.brk(w, net); IOS.markStartup(w); IOS.logAdd(env, w, '%SYS-5-CONFIG_I: Configured from vty0 (10.0.0.115) by netops (' + v.logwhat + ')', '*Dec  7 22:15:09'); IOS.sync(env); },
    evidence: [
      { re: /^(ping|tracert|test-netconnection)\s+10\.\d+\.1\./i, note: 'From HQ, ' + v.code + '\'s server (' + net + '.10) does not answer; other branches do.', clue: 'From HQ-IT-01: ping ' + net + '.10 (and another branch, e.g. 10.20.1.10)' },
      { re: sh('ip', 'ro'), note: v.routeNote, clue: 'On HQ-WAN01 (ssh 10.255.0.2): show ip route' },
      { re: sh('ip', 'int', 'b'), note: v.code + '\'s tunnel is ' + IOS.tunName(v.code) + ' (' + IOS.tunIp(v.code) + '/30), so the far end (' + v.code + '-RTR01) is ' + IOS.tunPeer(v.code) + '.', clue: 'show ip interface brief and show interfaces ' + IOS.tunName(v.code) + ' (description)' }],
    chat: { open: 'Since this morning ERP, email and card settlement fail at ' + H.BR[v.code].n + '. The tills still sell offline.', topics: [{ q: 'Is the internet working at the branch?', a: 'Yes, websites open on my phone hotspot and on the PC.', k: /internet|website/i }, { q: 'Did anything change last night?', a: 'HQ IT said they added routes for the new Bahria Town branch last night.', k: /change|night|yesterday/i }],
      verify: { ok: 'ERP and card settlement work again!', no: 'Still cannot reach HQ.' } },
    works: env => IOS.hqPath(env, v.code).ok && S.reach(env, env.machines[v.code + '-BOH-01'], '10.0.0.10').ok,
    lasting: [saved(['HQ-WAN01']), { ok: env => !D(env, 'HQ-WAN01').routes.some(r => r.dst === net + '.0' && r.nh && r.nh !== IOS.tunPeer(v.code)), msg: 'The wrong route is still in the config; if the correct one is ever removed, traffic goes into the wrong tunnel again.' }],
    penalties: [{ test: env => D(env, 'HQ-WAN01').routes.filter(r => r.dst !== '0.0.0.0').length < 6, pts: 20, msg: 'Removed routes for other branches.' }],
    causes: ['The branch internet is down', 'HQ-WAN01\'s static route for the branch LAN ' + v.causeTxt, 'ERP server down', 'Branch router crashed'], cause: 1,
    keywords: ['static route', 'ip route', net + '.0', IOS.tunPeer(v.code), IOS.tunName(v.code).toLowerCase(), 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'From PowerShell: ping ' + net + '.10 (fails) and ping 10.20.1.10 or another branch (works). Then ssh 10.255.0.2 (HQ-WAN01), enable, show ip route.', 'show ip interface brief: which tunnel goes to ' + v.code + '-RTR01? Its far end is the next hop the route must use. ' + v.hint2,
      'configure terminal' + (v.remove ? ', no ip route ' + net + '.0 255.255.255.0 ' + v.wrong : '') + ', ip route ' + net + '.0 255.255.255.0 ' + IOS.tunPeer(v.code) + ', end, write memory. Then ping ' + net + '.10 again.'],
    lesson: 'A static route says "to reach this network, send to that next hop". A wrong next hop silently sends traffic into the wrong tunnel. Static routes on the hub are also redistributed into OSPF, so the core learns them automatically.',
    model: v.model,
    solve: ['ping ' + net + '.10', 'ping 10.0.0.45', 'ssh 10.255.0.2', 'enable', 'show ip route', 'show ip interface brief', 'configure terminal'].concat(v.remove ? ['no ip route ' + net + '.0 255.255.255.0 ' + v.wrong] : [], ['ip route ' + net + '.0 255.255.255.0 ' + IOS.tunPeer(v.code), 'end', 'write memory', 'exit', 'ping ' + net + '.10', '?'])
  };
}, [
  { code: 'JT', who: 'Haris Mahmood', title: 'Johar Town cut off from HQ after route changes', remove: true, wrong: IOS.tunPeer('SDR'), logwhat: 'ip route', causeTxt: 'points to another branch\'s tunnel (wrong next hop)',
    body: 'Since this morning Johar Town cannot reach anything at Head Office (ERP, email, card settlement). Other branches are fine. Network ops changed routes on HQ-WAN01 last night.', brk: (w, net) => { w.routes = w.routes.filter(r => r.dst !== net + '.0'); w.routes.push({ dst: net + '.0', mask: '255.255.255.0', nh: IOS.tunPeer('SDR'), ad: 1 }); },
    routeNote: '10.30.1.0/24 (Johar Town) points via ' + IOS.tunPeer('SDR') + ', which is the Saddar tunnel (Tunnel5), not Johar Town\'s (Tunnel3, peer ' + IOS.tunPeer('JT') + ').', hint2: 'The JT route points into the Saddar tunnel. Remove the wrong route and add the right one.',
    model: 'HQ-WAN01 route 10.30.1.0/24 pointed at ' + IOS.tunPeer('SDR') + ' (Saddar tunnel) after last night\'s change. Replaced with next hop ' + IOS.tunPeer('JT') + ' (Tunnel3), saved. OSPF carried it to the core; JT reaches HQ.' },
  { code: 'F7', who: 'Usama Rauf', title: 'F-7 Markaz lost HQ after old routes were cleaned up', remove: false, logwhat: 'no ip route', causeTxt: 'was deleted',
    body: 'F-7 Markaz cannot reach HQ since 08:00. Network ops removed "old routes" from HQ-WAN01 last night while decommissioning a closed branch.', brk: (w, net) => { w.routes = w.routes.filter(r => r.dst !== net + '.0'); },
    routeNote: 'There is no route for 10.40.1.0/24 (F-7 Markaz) at all; traffic falls to the default route towards the internet.', hint2: 'The route for ' + H.net('F7') + '.0/24 is missing: add it back.',
    model: 'HQ-WAN01 route 10.40.1.0/24 via ' + IOS.tunPeer('F7') + ' was deleted with the old routes. Re-added it, saved. F7 reaches HQ again.' }]);

/* management plane hardening (audit) */
T(2, 'Router & Switch', v => ({
  title: 'Audit: floor switch can be managed with telnet from anywhere', branch: HQ, priority: 'High', reporter: { name: v.who, role: 'Internal Auditor' }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  body: 'Audit finding IA-2026-14 on HQ-SW-F2 (10.0.99.12): 1) telnet (clear-text) is accepted on the VTY lines, 2) any network, including the call centre PCs, can open a management session, 3) the privileged password is stored as a weak "enable password" instead of an "enable secret", 4) an SNMP community "public" with WRITE access exists. Fix all four without locking IT out.',
  setup(env) { IOS.campus(env); person(env, v.sam, v.who, 'Internal Auditor'); const d = D(env, 'HQ-SW-F2'); d.lines.vty.transport = 'all'; d.lines.vty.acl = ''; d.enablePw = 'switch123'; d.secret = ''; d.snmp = [{ c: 'public', rw: true }, { c: 'kh-monitor', rw: false }]; IOS.markStartup(d); pc(env, 'HQ-CC-03', 'HQ-SW-F2', 'Gi0/3', 130); IOS.sync(env); },
  evidence: [
    { re: /^telnet\s+(10\.0\.99\.12|hq-sw-f2)/i, note: 'telnet to HQ-SW-F2 connects: passwords would cross the network in clear text.', clue: 'From PowerShell: telnet 10.0.99.12' },
    { re: new RegExp(sh('run').source + '|' + sh('line').source, 'i'), note: 'line vty 0 4 has "transport input all" and no access-class; "enable password" is set; "snmp-server community public RW".', clue: 'On HQ-SW-F2: show running-config (look at line vty, enable and snmp-server)' },
    { re: sh('ip', 'ssh'), note: 'SSH version 2 is enabled, so you can safely allow ssh only.', clue: 'show ip ssh' }],
  chat: { open: 'Hi, I need IA-2026-14 closed this week. I will rescan the switch when you tell me it\'s done.', topics: [{ q: 'Which networks may manage the switch?', a: 'Only the IT network 10.0.0.0/24 and the management VLAN 10.0.99.0/24. Nobody else.', k: /network|who|allow|which/i }],
    verify: { ok: 'Rescan clean: telnet refused, call centre cannot reach SSH, enable secret in place, no write community. Closing IA-2026-14.', no: env => 'Rescan still fails: ' + v.issues(env).join('; ') + '.' } },
  works: env => v.issues(env).length === 0,
  lasting: [saved(['HQ-SW-F2']), { ok: env => { const d = D(env, 'HQ-SW-F2'); const a = d.lines.vty.acl; return !a || !d.acls[a] || IOS.aclPermit(d, a, { src: '10.0.0.101', dst: '10.0.99.12', proto: 'tcp', port: 22 }); }, msg: 'The VTY access list does not permit HQ-IT-01 (10.0.0.101): IT is locked out of the switch.' }],
  causes: ['The switch firmware is old', 'Management plane not hardened: telnet allowed, no VTY access-class, weak enable password, read-write SNMP community', 'The firewall is off', 'Spanning tree is disabled'], cause: 1,
  keywords: ['transport input ssh', 'access-class', 'enable secret', 'snmp-server community', 'vty', 'write memory'],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'Confirm the finding: telnet 10.0.99.12 from PowerShell. Then ssh 10.0.99.12, enable, show running-config | section line, show running-config | include enable|snmp.',
    'Create a standard ACL for the management networks: configure terminal, ip access-list standard MGMT-ONLY, permit 10.0.0.0 0.0.0.255, permit 10.0.99.0 0.0.0.255, exit.',
    'Lock the VTY lines: line vty 0 4, transport input ssh, access-class MGMT-ONLY in, exit. Then enable secret <strong password>, no enable password, no snmp-server community public, end.',
    'Before leaving, test from HQ-IT-01 that ssh 10.0.99.12 still works, then write memory and tell the auditor.'],
  lesson: 'Harden the management plane: SSH only (telnet is clear text), an access-class on the VTY lines so only admin networks can connect, enable secret (hashed) instead of enable password, no write SNMP communities. Always test that you can still get in before you save.',
  model: 'HQ-SW-F2: transport input ssh, ACL MGMT-ONLY (10.0.0.0/24, 10.0.99.0/24) as access-class on vty 0 4, enable secret set and enable password removed, RW community public removed. Tested ssh from HQ-IT-01, saved.',
  solve: ['telnet 10.0.99.12', 'ssh 10.0.99.12', 'enable', 'show running-config | section line', 'show running-config | include enable|snmp', 'show ip ssh', 'configure terminal', 'ip access-list standard MGMT-ONLY', 'permit 10.0.0.0 0.0.0.255', 'permit 10.0.99.0 0.0.0.255', 'exit', 'line vty 0 4', 'transport input ssh', 'access-class MGMT-ONLY in', 'exit', 'enable secret Kh!Net-Sw2-2026', 'no enable password', 'no snmp-server community public', 'end', 'exit', 'ssh 10.0.99.12', 'enable', 'write memory', 'exit', '?']
}), [{ who: 'Hamza Qadir', sam: 'hqadir',
  issues: env => { const d = D(env, 'HQ-SW-F2'); const out = []; const t = d.lines.vty.transport || 'all'; if (/telnet|all/.test(t)) out.push('telnet is still accepted'); const a = d.lines.vty.acl; if (!a || !d.acls[a] || IOS.aclPermit(d, a, { src: '10.0.30.150', dst: '10.0.99.12', proto: 'tcp', port: 22 })) out.push('the call centre network can still reach the VTY lines'); if (!d.secret || d.enablePw) out.push(!d.secret ? 'no enable secret' : 'the old enable password is still configured'); if (d.snmp.some(s => s.rw)) out.push('a read-write SNMP community still exists'); return out; } }]);

/* ================= L3 ================= */
/* OSPF neighbor down between core and VPN hub */
T(3, 'Router & Switch', v => ({
  title: v.title, branch: HQ, priority: 'Critical', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01', strict: true,
  banner: BANNER,
  body: 'After last night\'s maintenance window (' + v.what + '), no branch can reach Head Office: ERP, email, card settlement and FBR uploads fail everywhere. The branch tunnels are up and branch internet works.',
  setup(env) { IOS.campus(env); ['GUL', 'DHA'].forEach(c => { S.router(env, c); H.srv(env, c); H.boh(env, c, 1); }); const c = D(env, 'HQ-CORE01'), w = D(env, 'HQ-WAN01'); v.brk(c, w); IOS.markStartup(c); IOS.markStartup(w); IOS.sync(env); },
  evidence: [
    { re: sh('ip', 'ospf', 'n'), note: 'show ip ospf neighbor is empty on both HQ-CORE01 and HQ-WAN01: the OSPF adjacency is down.', clue: 'On HQ-CORE01 and HQ-WAN01: show ip ospf neighbor' },
    { re: sh('ip', 'ro'), note: 'HQ-CORE01\'s routing table has no "O E2" routes for the branch networks; branch traffic follows the default route to the firewall.', clue: 'On HQ-CORE01: show ip route' },
    { re: new RegExp(sh('ip', 'ospf', 'int').source + '|' + sh('ip', 'prot').source, 'i'), note: v.ifNote, clue: 'show ip ospf interface Gi0/1 on both routers, and show ip protocols' },
    { re: sh('log'), note: 'Log: %OSPF-5-ADJCHG ... from FULL to DOWN at the end of the maintenance window.', clue: 'show logging on either router' }],
  chat: { open: 'All six branches are calling. Tunnels are up according to the dashboard, but nothing at HQ answers them.', topics: [{ q: 'What exactly was changed last night?', a: v.change, k: /change|what|maintenance|night/i }],
    verify: { ok: 'Branches confirm ERP and card settlement are working again.', no: 'Branches still cannot reach HQ.' } },
  works: env => ['GUL', 'DHA', 'JT', 'F7', 'SDR', 'CLF'].every(c => IOS.hqPath(env, c).ok) && S.reach(env, env.machines['GUL-BOH-01'], '10.0.0.45').ok,
  lasting: [saved(['HQ-CORE01', 'HQ-WAN01']), { ok: env => IOS.ospfNeighbors(env, D(env, 'HQ-CORE01')).some(x => x.state === 'FULL'), msg: 'Branches work through static routes you added, but the OSPF neighbor is still down: new or changed branch routes will not reach the core.' }],
  penalties: [{ test: env => D(env, 'HQ-CORE01').routes.some(r => r.dst !== '0.0.0.0'), pts: 10, msg: 'Added static routes on the core as a workaround instead of (or as well as) fixing OSPF.' }],
  causes: ['All branch tunnels are down', v.cause, 'The firewall blocks branches', 'The ERP server is down'], cause: 1,
  keywords: ['ospf', 'neighbor', 'adjacency', v.key, 'gi0/1', 'write memory'],
  hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh 10.0.0.1 (HQ-CORE01), enable, show ip ospf neighbor, show ip route. Are there any O routes?',
    'Compare both ends of the link: show ip ospf interface Gi0/1 and show ip protocols on HQ-CORE01 and on HQ-WAN01 (ssh 10.255.0.2). Hello/Dead timers and area must match, and the link must not be passive.',
    v.hint3 + ' Then end, write memory, and check show ip ospf neighbor shows FULL and show ip route shows the branch networks as O E2.'],
  lesson: 'OSPF neighbors only form if both ends agree: same subnet, same area, same hello/dead timers, and the interface not passive. When the adjacency drops, every route learned through it disappears, which can cut off whole sites.',
  model: v.model,
  solve: ['ping 10.20.1.10', 'ssh 10.0.0.1', 'enable', 'show ip ospf neighbor', 'show ip route', 'show ip protocols', 'show ip ospf interface Gi0/1', 'show logging', 'exit', 'ssh 10.255.0.2', 'enable', 'show ip ospf neighbor', 'show ip ospf interface Gi0/1', 'exit'].concat(v.fix, ['ping 10.20.1.10', '?'])
}), [
  { title: 'Every branch lost Head Office after core maintenance', what: 'OSPF "hardening" on the core', key: 'passive-interface', ifNote: 'HQ-CORE01 Gi0/1 shows "No Hellos (Passive interface)": passive-interface default is set and the WAN link was not excluded.', change: 'The contractor added "passive-interface default" on the core so OSPF does not talk on user VLANs.',
    brk: c => { c.ospf.noPassive = []; }, cause: 'The core\'s link to HQ-WAN01 became an OSPF passive interface, so the neighbor dropped and branch routes vanished',
    hint3: 'On HQ-CORE01: configure terminal, router ospf 1, no passive-interface Gi0/1.', fix: ['ssh 10.0.0.1', 'enable', 'configure terminal', 'router ospf 1', 'no passive-interface Gi0/1', 'end', 'write memory', 'show ip ospf neighbor', 'exit'],
    model: 'passive-interface default on HQ-CORE01 included Gi0/1 (link to HQ-WAN01): no hellos, adjacency down, branch E2 routes gone. Added no passive-interface Gi0/1, adjacency FULL, branch routes back, saved.' },
  { title: 'Branches cut off from HQ after WAN router tuning', what: 'timer "tuning" on HQ-WAN01', key: 'hello-interval', ifNote: 'Timers differ: HQ-WAN01 Gi0/1 has Hello 5, Dead 20; HQ-CORE01 Gi0/1 has Hello 10, Dead 40.', change: 'Someone set faster OSPF timers on HQ-WAN01 "to fail over quicker".',
    brk: (c, w) => { w.ifs['Gi0/1'].ospf = { hello: 5, dead: 20 }; }, cause: 'OSPF hello/dead timers were changed on one end only, so the routers stopped forming a neighbor',
    hint3: 'Make the timers match. On HQ-WAN01: configure terminal, interface Gi0/1, no ip ospf hello-interval, no ip ospf dead-interval (or set the same values on both ends).', fix: ['ssh 10.255.0.2', 'enable', 'configure terminal', 'interface Gi0/1', 'no ip ospf hello-interval', 'no ip ospf dead-interval', 'end', 'write memory', 'show ip ospf neighbor', 'exit'],
    model: 'HQ-WAN01 Gi0/1 had ip ospf hello 5 / dead 20 vs 10/40 on HQ-CORE01: hello mismatch, no adjacency. Removed the custom timers, adjacency FULL, branch routes in the core, saved.' },
  { title: 'Branches lost HQ on the first night of a routing redesign', what: 'area redesign on HQ-WAN01', key: 'area', ifNote: 'HQ-WAN01 puts 10.255.0.0/30 in area 1; HQ-CORE01 has it in area 0. Neighbors in different areas on one link never form.', change: 'Network ops started moving the WAN side into "area 1" as part of a redesign.',
    brk: (c, w) => { w.ospf.nets = [{ ip: '10.255.0.0', wild: '0.0.0.3', area: 1 }]; w.log.unshift('*Dec  8 01:12:44: %OSPF-4-ERRRCV: Received invalid packet: mismatched area ID from backbone area must be virtual-link but not found from 10.255.0.1, Gi0/1'); }, cause: 'The link between the core and HQ-WAN01 was put in different OSPF areas at each end',
    hint3: 'On HQ-WAN01: configure terminal, router ospf 1, no network 10.255.0.0 0.0.0.3 area 1, network 10.255.0.0 0.0.0.3 area 0.', fix: ['ssh 10.255.0.2', 'enable', 'configure terminal', 'router ospf 1', 'no network 10.255.0.0 0.0.0.3 area 1', 'network 10.255.0.0 0.0.0.3 area 0', 'end', 'write memory', 'show ip ospf neighbor', 'exit'],
    model: 'HQ-WAN01 had the core link in OSPF area 1 vs area 0 on HQ-CORE01 (mismatched area ID): no adjacency. Moved it back to area 0, adjacency FULL, branch routes restored, saved.' }]);

/* branch NAT */
T(3, 'Router & Switch', v => {
  const net = H.net(v.code), rtr = v.code + '-RTR01';
  return {
    title: 'Branch has no internet, but HQ systems work', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01', strict: true,
    banner: 'Remote session to ' + v.code + '-BOH-01.',
    body: v.body, docs: v.docs,
    setup(env) { const r = S.router(env, v.code); IOS.ensure(r); H.srv(env, v.code); H.boh(env, v.code, 1); H.boh(env, v.code, 2); v.brk(r, net); IOS.markStartup(r); IOS.logAdd(env, r, '%SYS-5-CONFIG_I: Configured from console by vendor (' + v.logwhat + ')', '*Dec  7 23:48:02'); },
    evidence: [
      { re: /^(ping|test-netconnection|tnc|nslookup|tracert)\s+(8\.8|1\.1|www|google)/i, note: 'From the branch PC the internet (8.8.8.8) does not answer, but ping 10.0.0.10 (HQ) works.', clue: 'From ' + v.code + '-BOH-01: ping 8.8.8.8 and ping 10.0.0.10' },
      { re: sh('ip', 'nat', 't'), note: 'show ip nat translations is empty: nothing from the LAN is being translated.', clue: 'On ' + rtr + ': show ip nat translations' },
      { re: new RegExp(sh('ip', 'nat', 'st').source + '|' + sh('run').source + '|' + sh('access-l').source + '|' + sh('ip', 'access-l').source, 'i'), note: v.note, clue: 'show ip nat statistics, show access-lists and show running-config' }],
    chat: { open: 'The delivery tablets are offline and no website opens on the PCs. Funny thing: ERP and email (from HQ) work.', topics: [{ q: 'Did anyone work on the router?', a: 'The vendor upgraded the router software last night.', k: /router|vendor|work|change|upgrade/i }],
      verify: { ok: 'Websites open and the delivery tablets came online!', no: 'Still no internet here.' } },
    works: env => ['-BOH-01', '-BOH-02'].every(s => S.reach(env, env.machines[v.code + s], '8.8.8.8').ok) && S.reach(env, env.machines[v.code + '-BOH-01'], '10.0.0.10').ok,
    lasting: [saved([rtr]), { ok: env => { const r = D(env, rtr); return !r.nat.rules.some(x => x.type === 'list' && r.acls[x.list] && r.acls[x.list].some(l => l.src === 'any' && l.action === 'permit')); }, msg: 'The NAT access list permits "any": anything, including traffic that should go through the tunnel, gets translated. Permit only the branch LAN.' }],
    causes: ['The ISP is down', v.cause, 'DNS server failure', 'The firewall at HQ blocks the branch'], cause: 1,
    keywords: ['nat', v.key, 'overload', 'translations', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'On ' + v.code + '-BOH-01: ping 8.8.8.8 (fails) and ping 10.0.0.10 (works). Then ssh ' + net + '.1, enable, show ip nat translations, show ip nat statistics.',
      'Check the three NAT ingredients in show running-config: ip nat inside on the LAN (Gi0/2), ip nat outside on the WAN (Gi0/0), and an access list that permits the LAN used by "ip nat inside source list ... overload". ' + v.hint2,
      v.hint3 + ' Then end, write memory, and ping 8.8.8.8 again from the PC.'],
    lesson: 'PAT (NAT overload) needs: the inside interface marked ip nat inside, the outside interface ip nat outside, an access list matching the inside addresses, and the ip nat inside source list ... interface ... overload rule. Miss one and nothing is translated, while internal (tunnel) traffic still works.',
    model: v.model,
    solve: ['ping 8.8.8.8', 'ping 10.0.0.10', 'ssh ' + net + '.1', 'enable', 'show ip nat translations', 'show ip nat statistics', 'show access-lists', 'show running-config', 'configure terminal'].concat(v.fix(net), ['end', 'write memory', 'show ip nat translations', 'exit', 'ping 8.8.8.8', '?'])
  };
}, [
  { code: 'GUL', who: 'Adeel Akram', key: 'ip nat inside', logwhat: 'interface config restored', body: 'Since the router upgrade last night, nothing on the internet works at the branch: delivery tablets, websites, the music stream. ERP and email (which come from HQ through the tunnel) work fine.',
    brk: r => { r.ifs['Gi0/2'].nat = ''; }, note: 'Inside interfaces: (none). Gi0/2 (LAN) lost "ip nat inside" during the upgrade; Gi0/0 is still ip nat outside.', cause: 'The LAN interface is no longer marked "ip nat inside", so no traffic is translated',
    hint2: 'Here Gi0/2 has no ip nat inside.', hint3: 'configure terminal, interface Gi0/2, ip nat inside.', fix: () => ['interface Gi0/2', 'ip nat inside'],
    model: 'After the upgrade GUL-RTR01 Gi0/2 lost "ip nat inside" (statistics: no inside interfaces), so PAT translated nothing; tunnel traffic to HQ unaffected. Re-added ip nat inside on Gi0/2, translations appear, internet works, saved.' },
  { code: 'DHA', who: 'Kamran Shaikh', key: 'access-list', logwhat: 'ip access-list standard NAT-LAN', body: 'The router config was "cleaned up" by the vendor last night. Since then no website opens at the branch and the delivery tablets are offline. ERP and email from HQ work.',
    brk: (r, net) => { r.acls['NAT-LAN'] = [{ seq: 10, action: 'permit', src: '10.1.1.0', wild: '0.0.0.255', std: true }]; }, note: 'Access list NAT-LAN (used by the NAT rule) permits 10.1.1.0 0.0.0.255, but the branch LAN is ' + H.net('DHA') + '.0/24: 0 matches.', cause: 'The NAT access list permits the wrong subnet, so the branch LAN never matches and is not translated',
    hint2: 'Here the access list NAT-LAN permits the wrong subnet.', hint3: 'configure terminal, ip access-list standard NAT-LAN, no 10, permit ' + H.net('DHA') + '.0 0.0.0.255.', fix: net => ['ip access-list standard NAT-LAN', 'no 10', 'permit ' + net + '.0 0.0.0.255', 'exit'],
    model: 'DHA-RTR01 NAT-LAN ACL permitted 10.1.1.0/24 (typo) instead of 10.10.1.0/24, so no LAN traffic matched the PAT rule. Replaced the entry, translations appear, internet works, saved.' }]);

/* layer 2 loop */
T(3, 'Router & Switch', v => {
  const seats = [1, 2, 3, 4];
  return {
    title: 'Whole call centre floor down: network lights flashing', branch: HQ, priority: 'Critical', reporter: { name: v.who, role: 'Call Centre Supervisor' }, start: 'HQ-IT-01', strict: true,
    banner: BANNER,
    body: 'At 10:05 every phone and PC on floor 2 lost the network at once. The lights on the switch in the comms room are flashing like crazy. Last week a contractor "silenced log spam" on HQ-SW-F2. An agent at seats 9 and 10 said she added "a small switch to get more ports".',
    setup(env) {
      IOS.campus(env); const u = person(env, v.sam, v.who, 'Call Centre Supervisor'); const d = D(env, 'HQ-SW-F2');
      seats.forEach(i => { IOS.endpoint(env, { name: 'SEP-CC0' + i, kind: 'phone', sw: 'HQ-SW-F2', port: 'Gi0/' + i, want: 140 }); pc(env, 'HQ-CC-0' + i, 'HQ-SW-F2', 'Gi0/' + i, 130, i === 1 ? u : null); });
      for (let i = 1; i <= 16; i++) Object.assign(d.ports['Gi0/' + i], { bpduguard: false, bpdufilter: true });
      IOS.markStartup(d); IOS.logAdd(env, d, '%SYS-5-CONFIG_I: Configured from vty0 (10.0.0.115) by contractor (Gi0/1-16 bpdufilter)', '*Dec  1 17:42:10');
      d.ports['Gi0/9'].loop = 'Gi0/10'; d.ports['Gi0/10'].loop = 'Gi0/9'; IOS.sync(env);
    },
    evidence: [
      { re: sh('log'), note: 'Log floods with %SW_MATM-4-MACFLAP_NOTIF: the same MAC flaps between Gi0/9 and Gi0/10. That is a loop.', clue: 'On HQ-SW-F2: show logging' },
      { re: new RegExp(sh('int', 'g\\S*0/(9|10)\\b').source + '|' + sh('int', 'co').source, 'i'), note: 'Gi0/9 and Gi0/10: input rate near line rate, tens of millions of broadcasts: a broadcast storm.', clue: 'show interfaces Gi0/9 (broadcasts, input rate)' },
      { re: new RegExp(sh('span').source + '|' + sh('run').source, 'i'), note: 'Gi0/1-16 have "spanning-tree bpdufilter enable" and no bpduguard: the ports ignore BPDUs, so spanning tree cannot see or block the loop.', clue: 'show spanning-tree interface Gi0/9, show running-config interface Gi0/9' }],
    chat: { open: 'Nothing works on the floor: phones dead, PCs say no network. It started all at once.', topics: [
      { q: 'What is plugged in at seats 9 and 10?', a: 'Sara plugged a small 5-port switch into the wall socket at seat 9, and another cable from that switch goes into the socket at seat 10 "for the spare PC".', k: /9|10|small switch|plugged|seat/i },
      { q: 'Please unplug the cable between the small switch and wall socket 10.', a: env => { const d = D(env, 'HQ-SW-F2'); d.ports['Gi0/9'].loop = ''; d.ports['Gi0/10'].loop = ''; IOS.sync(env); return 'Done, unplugged. The small switch is only in socket 9 now.'; }, k: /unplug|remove|disconnect/i }],
      verify: { ok: 'Phones and PCs are back on the whole floor!', no: 'Still everything down on the floor.' } },
    works: env => !D(env, 'HQ-SW-F2').storm && seats.every(i => okIn(env, 'HQ-CC-0' + i, 130) && okIn(env, 'SEP-CC0' + i, 140)),
    lasting: [saved(['HQ-SW-F2']), { ok: env => { const d = D(env, 'HQ-SW-F2'); return [...Array(16).keys()].every(i => { const p = d.ports['Gi0/' + (i + 1)]; return !p.bpdufilter && (p.bpduguard || (d.stp.bpduDefault && p.portfast)); }); }, msg: 'The access ports still have bpdufilter (or no bpduguard). The next desk switch or cable loop takes the floor down again.' }],
    causes: ['The core switch failed', 'A cable loop through a desk switch, with spanning tree blinded by bpdufilter on the access ports, caused a broadcast storm', 'DHCP exhausted', 'The phone system crashed'], cause: 1,
    keywords: ['loop', 'broadcast storm', 'spanning-tree', 'bpdufilter', 'bpduguard', 'gi0/9', 'gi0/10', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh 10.0.99.12 (it may be slow), enable, show logging: look for MACFLAP messages and which two ports they name.',
      'show interfaces Gi0/9 and show spanning-tree interface Gi0/9: huge broadcast counts and BPDU-Filter. Stop the storm now: configure terminal, interface Gi0/10, shutdown (or ask the agent in Chat to unplug the extra cable).',
      'Restore protection on all access ports: interface range Gi0/1 - 16, no spanning-tree bpdufilter enable, spanning-tree bpduguard enable, end. Bring Gi0/10 back with no shutdown once the cable is gone, then write memory.'],
    lesson: 'Two switch ports cabled together (here through a desk switch) form a loop; broadcasts circle forever and take the whole VLAN down. Spanning tree prevents it only if BPDUs are processed: bpdufilter blinds it. BPDU guard on access ports shuts a port the moment another switch appears.',
    model: 'Desk switch at seat 9 cabled into sockets 9 and 10 (Gi0/9, Gi0/10) made a loop; bpdufilter on Gi0/1-16 (contractor) hid it from STP: broadcast storm, MACFLAP. Removed the loop, removed bpdufilter and re-enabled bpduguard on Gi0/1-16, saved.',
    solve: ['ssh 10.0.99.12', 'enable', 'show logging', 'show interfaces Gi0/9', 'show spanning-tree interface Gi0/9', 'show running-config interface Gi0/9', '#0', '#1', 'configure terminal', 'interface range Gi0/1 - 16', 'no spanning-tree bpdufilter enable', 'spanning-tree bpduguard enable', 'end', 'write memory', 'exit', '?']
  };
}, [{ who: 'Nimra Aslam', sam: 'naslam' }]);
})();
