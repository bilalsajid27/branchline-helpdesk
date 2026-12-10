/* Branchline Help Desk: perimeter firewall, OpenVPN, TCP/IP, DNS, DHCP and secure Remote Desktop tickets. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g;
const HQ = 'Head Office, Lahore';
const TS = 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server';
const pfwRule = (env, id) => env.pfw.rules.find(r => r.id === id);
const R = (o) => Object.assign({ enabled: true, log: false, hits: 0 }, o);
const lanTop = (env, ...rules) => { const i = env.pfw.rules.findIndex(r => r.iface === 'LAN'); env.pfw.rules.splice(i, 0, ...rules); };
const wanAboveDeny = (env, r) => { const i = env.pfw.rules.findIndex(x => x.iface === 'WAN' && x.locked); env.pfw.rules.splice(i, 0, r); };
const plog = (env, n, o) => { for (let i = 0; i < n; i++) env.pfw.logs.push(Object.assign({ t: '05/12/2026 0' + (1 + (i >> 2)) + ':' + String(12 + i * 7).slice(-2) + ':0' + (i % 10) }, o)); };
const saved = env => env.pfw.saved && !env.pfw.pending;
const user = (env, name) => Object.values(env.ad.users).find(u => u.name === name);
const sam = (env, name) => (user(env, name) || {}).sam;
H.dhcpServer = function (env, code) {
  const net = H.net(code); const srv = H.srv(env, code, 1, { services: { MSSQLSERVER: {}, LanmanServer: {}, DHCPServer: {} } });
  srv.services.DHCPServer = Object.assign({ name: 'DHCPServer', display: 'DHCP Server', status: 'Running', start: 'Automatic' }, srv.services.DHCPServer || {});
  if (!srv.scope) srv.scope = { id: net + '.0', name: H.BR[code].n + ' LAN', start: net + '.21', end: net + '.99', lease: '8.00:00:00', leases: [] };
  env.dhcpScopes[net] = [srv.name]; S.scopeOpts(srv.scope); return srv;
};
const rdpRuleScope = m => (S.winFw(m).find(r => r.name === 'Remote Desktop - User Mode (TCP-In)') || {}).remote || 'Any';

/* ================= Perimeter firewall ================= */
T(1, 'Firewall', v => ({
  title: 'Supplier portal unreachable after firewall maintenance', branch: HQ, priority: 'High', reporter: { name: v.who, role: 'Supply Chain Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. The perimeter firewall KH-FW01 has a web UI: https://kh-fw01 (bookmark "KH-FW01 firewall"). Admin password is in the IT vault (button on the sign-in page).',
  body: 'Since this morning our suppliers cannot open the ordering portal (https://portal.karakhouse.example, hosted on HQ-WEB01). It times out for them. A contractor did "firewall maintenance" last night.',
  setup(env) { pfwRule(env, 'r2').enabled = false; env.pfw.snapshots.push({ at: '04/12/2026 23:40', by: 'contractor', note: 'Maintenance: tidy WAN rules' }); plog(env, 6, { a: 'block', i: 'WAN', src: '203.0.113.80', dst: '10.0.0.63:443', p: 'TCP', r: 'Default deny (inbound)' }); },
  evidence: [
    { re: /view pfw logs/, note: 'Firewall log: since 01:12, HTTPS from the supplier (203.0.113.80) to 10.0.0.63:443 is blocked by "Default deny (inbound)".', clue: 'Sign in to KH-FW01 and open Status › System logs › Firewall' },
    { re: /view pfw rules WAN/, note: 'WAN rules: "Allow HTTPS to HQ-WEB01 (supplier portal)" is disabled (✖). The port forward for 443 is still there.', clue: 'KH-FW01 > Firewall › Rules > WAN tab' },
    { re: /view pfw sys/, note: 'Config history: "Maintenance: tidy WAN rules" saved by the contractor at 23:40.', clue: 'KH-FW01 > System › Config history' }
  ],
  chat: { open: 'Three suppliers called: the order portal just spins and times out. They need to confirm tomorrow\'s deliveries by noon.', topics: [
    { q: 'Does it work from inside the office?', a: 'Yes, from here it opens fine. Only the suppliers outside have the problem.', k: /inside|office|internal|here/i },
    { q: 'Did anything change last night?', a: 'IT had a contractor doing firewall maintenance last night.', k: /change|last night|anything|maintenance/i }],
    verify: { ok: 'Suppliers say the portal opens again. Thanks!', no: env => env.pfw.pending ? 'Still timing out. (Your change may not be live yet.)' : 'Still timing out for the suppliers.' } },
  works: env => S.pfwInbound(env, env.pfw.wan, 'TCP', '443', '203.0.113.80').ok,
  lasting: [{ ok: saved, msg: 'The change was applied but not saved to the configuration history, so the next person restoring the last saved config will break the portal again.' }],
  penalties: [{ test: env => S.pfwLive(env).some(r => r.iface === 'WAN' && r.enabled && r.action === 'pass' && /any/i.test(r.port) && !r.locked), pts: 20, msg: 'Added a WAN rule that allows every port. Only HTTPS (443) to HQ-WEB01 was needed.' }],
  causes: ['HQ-WEB01 crashed', 'The WAN rule that allows HTTPS to the portal was disabled during maintenance', 'The supplier\'s internet is down', 'The TLS certificate expired'], cause: 1,
  keywords: ['firewall', 'WAN rule', 'disabled', '443', 'apply changes', 'logs'],
  hints: ['Open the browser on HQ-IT-01, go to the "KH-FW01 firewall" bookmark and sign in (fill the password from the IT vault).',
    'Status › System logs › Firewall: what blocks the supplier\'s traffic to 10.0.0.63:443?',
    'Firewall › Rules › WAN: find "Allow HTTPS to HQ-WEB01 (supplier portal)". It is disabled: click Enable.',
    'Click Apply changes (the yellow banner), then System › Config history › Save configuration with a note. Ask the user to check with the suppliers.'],
  lesson: 'Firewalls match rules top to bottom and drop anything not allowed. The log tells you which rule handled a packet. On most firewalls an edit is only pending until you Apply it, and a saved configuration is what survives a restore or reboot.',
  model: 'Suppliers timed out on 443. KH-FW01 log: WAN 443 to 10.0.0.63 blocked by default deny since 01:12. Rule "Allow HTTPS to HQ-WEB01" had been disabled during contractor maintenance (config history 23:40). Re-enabled, applied, saved with note. Supplier access confirmed.',
  solve: ['=view pfw logs', '=view pfw rules WAN', '@pfw toggle id=r2', '@pfw apply', '@pfw save note=Re-enable supplier portal', '?']
}), [{ who: 'Rizwan Akhtar' }]);

T(2, 'Firewall', v => ({
  title: 'Branches cannot open the new inventory app: firewall rule order', branch: HQ, priority: 'High', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. KH-FW01 web UI: https://kh-fw01.', docs: [{ kind: 'svc', title: 'KH Inventory (new)', text: 'Web app on HQ-APP01, HTTPS port 8443. Used by every branch.' }],
  body: 'The network team added a rule yesterday so branches can reach KH Inventory on 10.0.0.30:8443, but branches still get a timeout. Management ports 8000-9000 must stay blocked for branches apart from 8443.',
  setup(env) {
    pfwRule(env, 'r4').port = '53,80,88,389,443,445,1433'; pfwRule(env, 'r4').proto = 'TCP/UDP';
    lanTop(env, R({ id: 'r10', iface: 'LAN', name: 'Block branches to server management ports', src: 'BRANCH_NETS', dst: 'HQ_LAN', port: '8000-9000', proto: 'TCP', action: 'block', log: true }), R({ id: 'r11', iface: 'LAN', name: 'Branches to KH Inventory (CHG-418)', src: 'BRANCH_NETS', dst: '10.0.0.30', port: '8443', proto: 'TCP', action: 'pass' }));
    plog(env, 5, { a: 'block', i: 'LAN', src: '10.20.1.31', dst: '10.0.0.30:8443', p: 'TCP', r: 'Block branches to server management ports' });
  },
  evidence: [
    { re: /view pfw logs/, note: 'Firewall log: branch PCs to 10.0.0.30:8443 are blocked by "Block branches to server management ports".', clue: 'KH-FW01 > Status › System logs › Firewall' },
    { re: /view pfw rules LAN/, note: 'LAN rules: the 8443 allow rule (CHG-418) sits BELOW the 8000-9000 block rule, so the block matches first.', clue: 'KH-FW01 > Firewall › Rules > LAN (read top to bottom)' },
    { re: /view pfw diag/, note: 'Diagnostics › Test rule shows which rule a packet hits: the block rule wins for 10.20.1.31 → 10.0.0.30:8443.', clue: 'KH-FW01 > Diagnostics › Test rule: LAN, 10.20.1.31 → 10.0.0.30 TCP 8443' }
  ],
  chat: { open: 'CHG-418 was supposed to open the inventory app to the branches. The rule is there but it does not work. Can you sort it out?', topics: [
    { q: 'Can we just remove the management-port block rule?', a: 'No! That rule protects the management ports on all HQ servers. Only 8443 should be open.', k: /remove|delete|block rule|disable/i }],
    verify: { ok: 'Gulberg and Clifton can open KH Inventory now. Thanks.', no: env => env.pfw.pending ? 'Still timing out. (Pending changes are not live yet.)' : 'Branches still time out on 8443.' } },
  works: env => S.pfwInternal(env, '10.20.1.31', '10.0.0.30', 'TCP', '8443').ok,
  lasting: [{ ok: saved, msg: 'The fix is live but not saved in the configuration history.' }],
  penalties: [{ test: env => S.pfwInternal(env, '10.20.1.31', '10.0.0.30', 'TCP', '8080').ok, pts: 25, msg: 'Branches can now reach other management ports (8080). The block rule must stay active; only the order needed fixing.' }],
  causes: ['HQ-APP01 is not listening on 8443', 'The allow rule is below a broader block rule, and the first match wins', 'The branches have no route to HQ', 'DNS is wrong'], cause: 1,
  keywords: ['rule order', 'first match', 'move up', '8443', 'apply'],
  hints: ['Sign in to KH-FW01 (bookmark) and open Status › System logs › Firewall: which rule blocks 10.0.0.30:8443?',
    'Firewall › Rules › LAN: read the rules top to bottom. Rules are checked in order and the first match wins.',
    'Move "Branches to KH Inventory (CHG-418)" above the block rule with the ↑ button (do not delete the block rule).',
    'Apply changes, test with Diagnostics › Test rule (LAN, 10.20.1.31 → 10.0.0.30 TCP 8443, and 8080 should still block), then Save configuration.'],
  lesson: 'First match wins: a specific allow must sit above the broader block it is an exception to. Test with the firewall\'s own packet tester, check that the exception did not open more than intended, then apply and save.',
  model: 'Branches blocked to 10.0.0.30:8443 by "Block branches to server management ports" (8000-9000) placed above the CHG-418 allow. Moved the allow above the block, applied. Test: 8443 pass, 8080 still blocked. Saved config. Branches confirmed.',
  solve: ['=view pfw logs', '=view pfw rules LAN', '=view pfw diag', '@pfw move id=r11 dir=up', '@pfw apply', '@pfw save note=CHG-418 rule order', '?']
}), [{}]);

T(3, 'Secure Remote Access', v => ({
  title: 'Brute-force attack on a server through an open RDP port', branch: HQ, priority: 'Critical', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. KH-FW01 web UI: https://kh-fw01.',
  body: 'The SOC alert says HQ-APP01 had 2,400 failed logons in the last hour from internet addresses. Last week a vendor asked for "temporary" remote access to HQ-APP01. Stop the attack and make RDP on that server safe. IT must still be able to RDP to it.',
  setup(env) {
    env.pfw.nat.push({ id: 'n3', name: 'Vendor remote support (temp)', proto: 'TCP', ext: '3389', int: '10.0.0.30', intPort: '3389', enabled: true });
    wanAboveDeny(env, R({ id: 'r12', iface: 'WAN', name: 'Vendor RDP to HQ-APP01 (temp, 28/11)', src: 'any', dst: '10.0.0.30', port: '3389', proto: 'TCP', action: 'pass' }));
    plog(env, 8, { a: 'pass', i: 'WAN', src: '192.0.2.' + 41, dst: '10.0.0.30:3389', p: 'TCP', r: 'Vendor RDP to HQ-APP01 (temp, 28/11)' });
    const m = env.machines['HQ-APP01']; S.rdpCfg(m).nla = false;
    ['192.0.2.41', '192.0.2.77', '198.51.100.9', '203.0.113.201'].forEach((ip, i) => S.ev(m, 'Security', { time: '05/12/2026 09:5' + i + ':1' + i, type: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4625, msg: 'An account failed to log on.\n  Account Name: ' + ['administrator', 'admin', 'scanner', 'user1'][i] + '\n  Failure Reason: Unknown user name or bad password.\n  Logon Type: 10 (RemoteInteractive)\n  Source Network Address: ' + ip }));
  },
  evidence: [
    { re: /get-(eventlog|winevent).*security/i, on: 'HQ-APP01', note: 'HQ-APP01 Security log: many 4625 failures, logon type 10 (RDP), from internet addresses (192.0.2.x, 198.51.100.x, 203.0.113.x).', clue: 'On HQ-APP01: Event Viewer > Windows Logs > Security (4625)' },
    { re: /view pfw nat/, note: 'KH-FW01 NAT: "Vendor remote support (temp)" forwards WAN TCP 3389 to 10.0.0.30. RDP is published to the whole internet.', clue: 'KH-FW01 > Firewall › NAT' },
    { re: /view pfw rules WAN/, note: 'WAN rule "Vendor RDP to HQ-APP01 (temp, 28/11)" allows any source to 10.0.0.30:3389.', clue: 'KH-FW01 > Firewall › Rules > WAN' },
    { re: /userauthentication|view sysprops remote HQ-APP01/i, note: 'HQ-APP01 Remote Desktop: Network Level Authentication is OFF (vendor request).', clue: 'On HQ-APP01: System Properties > Remote (NLA tick box)' }
  ],
  chat: { open: 'The SOC is on my back. Stop whatever is hammering HQ-APP01, and make sure it cannot happen again.', topics: [
    { q: 'Does the vendor still need access?', a: 'Their job ended Friday. If they need it again they get a VPN certificate like everyone else.', k: /vendor|need|access/i },
    { q: 'Who should be able to RDP to HQ-APP01?', a: 'Only IT, from the HQ LAN (10.0.0.0/24) or the VPN (10.8.0.0/24). And keep NLA on.', k: /who|rdp|allow|scope/i }],
    verify: { ok: 'SOC confirms the attack traffic stopped, and I can still RDP to HQ-APP01 from the VPN. Good work.', no: env => S.pfwInbound(env, env.pfw.wan, 'TCP', '3389').ok ? 'SOC still sees attempts coming in from the internet.' : 'The attack stopped, but I cannot RDP to HQ-APP01 any more!' } },
  works: env => !S.pfwInbound(env, env.pfw.wan, 'TCP', '3389').ok && S.rdpAllowedFrom(env, env.machines['HQ-APP01'], '10.8.0.12').ok && S.rdpAllowedFrom(env, env.machines['HQ-APP01'], '10.0.0.101').ok,
  lasting: [
    { ok: env => S.rdpCfg(env.machines['HQ-APP01']).nla, msg: 'NLA is still off on HQ-APP01: attackers can reach the logon screen without authenticating first.' },
    { ok: env => { const m = env.machines['HQ-APP01']; return !S.rdpAllowedFrom(env, m, '10.20.1.31').ok && !S.rdpAllowedFrom(env, m, '192.0.2.41').ok; }, msg: 'HQ-APP01 still accepts RDP from any network (e.g. branch PCs). Limit the Remote Desktop firewall rule scope to 10.0.0.0/24 and 10.8.0.0/24.' },
    { ok: saved, msg: 'KH-FW01 changes were not saved to the config history.' }],
  penalties: [{ test: env => !S.rdpCfg(env.machines['HQ-APP01']).enabled, pts: 15, msg: 'Turned Remote Desktop off on HQ-APP01. IT needs it: restrict it, do not remove it.' }],
  causes: ['A port forward published RDP on the internet', 'A virus on HQ-APP01', 'Weak passwords on IT accounts', 'The SOC alert is a false positive'], cause: 0,
  keywords: ['RDP', '3389', 'port forward', 'NAT', 'NLA', 'scope', '4625', 'VPN'],
  hints: ['Look at the attack: Remote Desktop to HQ-APP01, Event Viewer > Security (4625, logon type 10, Source Network Address). (PowerShell there: Get-EventLog -LogName Security -Newest 20)',
    'Sign in to KH-FW01: Firewall › NAT shows a port forward for 3389, and Firewall › Rules › WAN has the vendor rule. Disable or delete both, then Apply changes and Save configuration.',
    'On HQ-APP01 turn NLA back on: System Properties > Remote > tick "Allow connections only from computers running Remote Desktop with Network Level Authentication", OK. (PowerShell: Set-ItemProperty -Path "' + TS + '\\WinStations\\RDP-Tcp" -Name UserAuthentication -Value 1)',
    'Limit who can reach RDP: Windows Defender Firewall > Inbound Rules > Remote Desktop - User Mode (TCP-In) > Properties > Scope > Remote IP: 10.0.0.0/24 and 10.8.0.0/24 > OK. (PowerShell: Get-NetFirewallRule -DisplayGroup "Remote Desktop" | Set-NetFirewallRule -RemoteAddress 10.0.0.0/24,10.8.0.0/24)'],
  lesson: 'Never publish RDP (3389) to the internet: it is scanned and brute-forced within hours. Remote access goes through the VPN. Defence in depth: close the perimeter (NAT + WAN rule), require NLA, and scope the server\'s own firewall to the admin networks. Remove "temporary" exceptions when the job ends.',
  model: 'HQ-APP01 Security log: 4625 floods (type 10) from internet IPs. KH-FW01 had vendor NAT WAN:3389 -> 10.0.0.30 plus WAN allow rule (temp, 28/11). Disabled NAT and removed rule, applied and saved. HQ-APP01: NLA re-enabled; Remote Desktop firewall rules scoped to 10.0.0.0/24,10.8.0.0/24. Verified IT RDP via VPN works; inbound 3389 closed. Vendor to use VPN in future.',
  solve: ['=view pfw nat', '=view pfw rules WAN', '@pfw nattoggle id=n3', '@pfw del id=r12', '@pfw apply', '@pfw save note=Close vendor RDP exposure', 'mstsc /v:HQ-APP01', 'Get-EventLog -LogName Security -Newest 20', 'Set-ItemProperty -Path "' + TS + '\\WinStations\\RDP-Tcp" -Name UserAuthentication -Value 1', 'Get-NetFirewallRule -DisplayGroup "Remote Desktop" | Set-NetFirewallRule -RemoteAddress 10.0.0.0/24,10.8.0.0/24', 'exit', '?']
}), [{}]);

/* ================= OpenVPN ================= */
T(1, 'VPN', v => ({
  title: 'Cannot connect to the VPN from home', branch: HQ, priority: 'Medium', reporter: { name: v.name, role: v.role }, start: 'LT-' + v.sam.toUpperCase().replace(/[^A-Z]/g, ''),
  banner: 'Remote support session (screen sharing) to ' + v.name + '\'s laptop at home. The VPN client is "OpenVPN Client" on the desktop and Start menu. Head office moved to a new internet line last week; IT emailed that the VPN address is now vpn.karakhouse.example.',
  body: v.name + ' is working from home today and the VPN will not connect: it says the connection timed out. Other people can connect.',
  setup(env) { const u = user(env, v.name); S.pkiIssue(S.vpnServer(env), u.sam); const m = S.vpnLaptop(env, u.sam, { remote: '203.0.113.99 1194' }); m.vpn.log = ['OpenVPN core 3.x · Connecting to [203.0.113.99]:1194 (UDP)', 'Contacting 203.0.113.99:1194 via UDP', 'TLS Error: TLS key negotiation failed to occur within 60 seconds (check your network connectivity)', 'TLS Error: TLS handshake failed']; },
  evidence: [
    { re: /view vpn log/, note: 'VPN log: it tries 203.0.113.99 (the OLD head office internet address) and the TLS handshake times out.', clue: 'In the OpenVPN Client, open the Log tab' },
    { re: /view vpn home|nslookup.*vpn/i, note: 'The profile\'s server is 203.0.113.99. vpn.karakhouse.example now resolves to 203.0.113.10.', clue: 'Compare the profile server (Profiles tab) with nslookup vpn.karakhouse.example' }
  ],
  chat: { open: 'The VPN just spins and then says timed out. My internet is fine, I can open websites.', topics: [
    { q: 'Did you get the IT email about the new VPN address?', a: 'Maybe... I get a lot of emails. I did not change anything on my laptop.', k: /email|address|new|change/i }],
    verify: { ok: 'Connected! And the ERP opens. Thank you.', no: env => { const m = env.machines['LT-' + v.sam.toUpperCase().replace(/[^A-Z]/g, '')]; return m.vpn.conn ? 'It says connected but ERP does not open.' : 'Still not connected. Did you press Connect?'; } } },
  works: env => { const m = env.machines['LT-' + v.sam.toUpperCase().replace(/[^A-Z]/g, '')]; return !!m.vpn.conn && S.reach(env, m, '10.0.0.30').ok; },
  lasting: [{ ok: env => /^remote\s+vpn\.karakhouse\.example\b/m.test(env.machines['LT-' + v.sam.toUpperCase().replace(/[^A-Z]/g, '')].vpn.profiles[0].text), msg: 'The profile points at an IP address instead of vpn.karakhouse.example, so it breaks again the next time the internet line changes.' }],
  causes: ['The user\'s home internet is down', 'The VPN profile still points at the old head office IP address', 'The VPN server is down', 'The user\'s certificate expired'], cause: 1,
  keywords: ['vpn', 'profile', 'remote', 'old ip', 'vpn.karakhouse.example'],
  hints: ['Open the OpenVPN Client on the laptop and read the Log tab: which address does it try?',
    'Check the right address: nslookup vpn.karakhouse.example in PowerShell on the laptop.',
    'Profiles tab > Edit: set the server to vpn.karakhouse.example 1194 (the name, not an IP), Save.',
    'Click Connect, check "Routes pushed" shows 10.0.0.0/24, and ask the user to open the ERP.'],
  lesson: 'VPN client profiles should point at a DNS name, so when the office IP changes you only update DNS. "TLS key negotiation failed... check your network connectivity" means packets never got an answer: wrong address, port, or a firewall, not a password problem.',
  model: 'VPN timed out: profile remote was 203.0.113.99 (old ISP). vpn.karakhouse.example = 203.0.113.10. Changed profile remote to vpn.karakhouse.example 1194, connected, routes 10.0.0.0/24 pushed, ERP reachable. User confirmed.',
  solve: ['=view vpn log', 'nslookup vpn.karakhouse.example', '@vpnedit LT-' + v.sam.toUpperCase().replace(/[^A-Z]/g, '') + ' vpn.karakhouse.example 1194', '@vpnconnect LT-' + v.sam.toUpperCase().replace(/[^A-Z]/g, ''), '?']
}), [{ name: 'Tehreem Zaidi', sam: 'tzaidi', role: 'HR Manager' }]);

T(2, 'VPN', v => ({
  title: 'VPN connects but nothing at head office opens', branch: HQ, priority: 'High', reporter: { name: v.name, role: v.role }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ssh it.tech@hq-vpn01.',
  body: 'Since a config change on the VPN server yesterday, home users connect fine but cannot open the ERP or the S: drive, and names like "erp" do not resolve. HQ servers are on 10.0.0.0/24; DNS is 10.0.0.10.',
  setup(env) {
    const L = S.vpnServer(env); const u = user(env, v.name); S.pkiIssue(L, u.sam);
    const c = L.fs['/etc/openvpn/server/server.conf']; c.c = c.c.replace('push "route 10.0.0.0 255.255.255.0"', 'push "route 10.0.1.0 255.255.255.0"').replace(/push "dhcp-option DNS 10\.0\.0\.10"\n/, '').replace(/push "dhcp-option DOMAIN karakhouse\.local"\n/, ''); c.size = c.c.length; L.vpnLoaded = c.c;
    L.journal['openvpn-server@server'].push('Dec 04 17:41:09 hq-vpn01 openvpn[3311]: Initialization Sequence Completed (config edited by contractor: "tidy push options")');
    const m = S.vpnLaptop(env, u.sam); S.vpnConnect(env, m);
  },
  evidence: [
    { re: /cat.*server\.conf|grep.*push|less.*server\.conf/i, note: 'server.conf pushes "route 10.0.1.0 255.255.255.0" (wrong network; HQ is 10.0.0.0/24) and no DNS option.', clue: 'Read the server config: cat /etc/openvpn/server/server.conf (look at the push lines)' },
    { re: /journalctl.*openvpn|systemctl\s+status.*openvpn/i, note: 'openvpn restarted yesterday 17:41 after a contractor "tidied push options".', clue: 'Check when the service last changed: systemctl status openvpn-server@server' }
  ],
  chat: { open: 'VPN says Connected but the ERP will not open and the S: drive is red. This is the whole finance team at home.', topics: [
    { q: 'What does the VPN client show under Routes pushed and DNS pushed?', a: 'Routes pushed: 10.0.1.0/24. DNS pushed: (none).', k: /route|dns|pushed|show/i },
    { q: 'Can you open the ERP by IP, http://10.0.0.30?', a: 'No, that times out too.', k: /ip|10\.0\.0\.30/i }],
    verify: { ok: 'I reconnected and the ERP and S: drive both work. Telling the team now.', no: env => { const m = env.machines['LT-' + user(env, v.name).sam.toUpperCase().replace(/[^A-Z]/g, '')]; const r = S.vpnTry(env, m, m.vpn.profiles[0]); return !r.ok ? 'Now the VPN does not even connect!' : !r.routes.includes('10.0.0.0/24') ? 'I reconnected. Routes pushed still does not include 10.0.0.0/24.' : !r.dns ? 'ERP by IP works now, but "erp" still does not resolve.' : 'Hmm.'; } } },
  works: env => { const m = env.machines['LT-' + user(env, v.name).sam.toUpperCase().replace(/[^A-Z]/g, '')]; const r = S.vpnTry(env, m, m.vpn.profiles[0]); return r.ok && r.routes.includes('10.0.0.0/24') && r.dns === '10.0.0.10'; },
  causes: ['The users\' home Wi-Fi is slow', 'The VPN server pushes the wrong route and no DNS server', 'The ERP is down', 'The certificates expired'], cause: 1,
  keywords: ['push route', 'dhcp-option DNS', 'server.conf', 'restart', 'openvpn'],
  hints: ['ssh it.tech@hq-vpn01 and cat /etc/openvpn/server/server.conf. Look at the push lines.',
    'Fix the route: sudo nano /etc/openvpn/server/server.conf and change push "route 10.0.1.0 255.255.255.0" to push "route 10.0.0.0 255.255.255.0".',
    'Add the DNS lines: push "dhcp-option DNS 10.0.0.10" and push "dhcp-option DOMAIN karakhouse.local". Save.',
    'Restart so OpenVPN reloads its config: sudo systemctl restart openvpn-server@server, check systemctl status. Ask the user to disconnect and reconnect.'],
  lesson: 'A split-tunnel VPN only sends the networks it pushes as routes; DNS must be pushed too or internal names fail. OpenVPN reads server.conf at start, so edits need a restart, and clients must reconnect to receive the new pushes.',
  model: 'Clients connected but no HQ access: server.conf pushed route 10.0.1.0/24 (should be 10.0.0.0/24) and no DNS/DOMAIN options after a contractor edit. Corrected route, added dhcp-option DNS 10.0.0.10 and DOMAIN karakhouse.local, restarted openvpn-server@server (active). User reconnected: ERP and S: work.',
  solve: ['ssh hq-vpn01', 'cat /etc/openvpn/server/server.conf', 'sudo sed -i \'s/push "route 10.0.1.0 255.255.255.0"/push "route 10.0.0.0 255.255.255.0"/\' /etc/openvpn/server/server.conf', 'echo \'push "dhcp-option DNS 10.0.0.10"\' | sudo tee -a /etc/openvpn/server/server.conf', 'echo \'push "dhcp-option DOMAIN karakhouse.local"\' | sudo tee -a /etc/openvpn/server/server.conf', 'sudo systemctl restart openvpn-server@server', 'systemctl status openvpn-server@server', 'exit', '?']
}), [{ name: 'Nadia Iqbal', role: 'Finance Officer' }]);

T(2, 'VPN', v => {
  const pc = 'LT-' + v.sam.toUpperCase();
  return {
  title: 'New starter needs VPN access to work from home', branch: HQ, priority: 'Medium', reporter: { name: 'Sadia Rehman', role: 'Finance Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. HQ-VPN01 (Ubuntu) holds the VPN certificate authority in /etc/openvpn/easy-rsa (./easyrsa) and a helper /usr/local/bin/make-ovpn.sh <name> that builds ~/clients/<name>.ovpn. ' + v.name + '\'s laptop ' + pc + ' is in the office today.',
  body: v.name + ' (Finance Analyst, joined Monday) needs to work from home from tomorrow. Company policy: VPN users are members of GG-VPN-Users and each person has their own certificate.',
  setup(env) { H.user(env, { sam: v.sam, name: v.name, code: 'HQ', title: 'Finance Analyst', groups: ['GG-HQ-Finance', 'GG-ERP-Users'] }); const m = S.vpnLaptop(env, v.sam, { profile: false, pc }); m.offsite = false; m.ip = '10.0.0.' + (150 + v.sam.length); env.hosts[m.ip] = m; m.gw = '10.0.0.1'; m.dns = ['10.0.0.10', '10.0.0.11']; },
  evidence: [
    { re: new RegExp('get-adprincipalgroupmembership.*' + v.sam + '|get-aduser.*' + v.sam + '|get-adgroupmember.*vpn', 'i'), note: v.sam + ' is not in GG-VPN-Users.', clue: 'Check the user\'s groups in ADUC (Member Of) or Get-ADPrincipalGroupMembership ' + v.sam },
    { re: /easyrsa\s+show-cert|ls.*pki\/issued|cat.*index\.txt/i, note: 'There is no certificate for ' + v.sam + ' in the PKI yet.', clue: 'On HQ-VPN01: ls /etc/openvpn/easy-rsa/pki/issued' }
  ],
  chat: { open: H.first(v.name) + ' starts working from home tomorrow. Can you set up the VPN today while the laptop is here?', topics: [
    { q: 'Can ' + H.first(v.name) + ' just use a colleague\'s VPN profile for now?', a: 'No, audit requires one certificate per person so we can revoke it when they leave.', k: /colleague|share|someone|copy/i }],
    verify: { ok: H.first(v.name) + ' tested the VPN on the guest hotspot: connected, ERP opens. Thanks!', no: env => { const m = env.machines[pc]; if (!m.vpn.profiles.length) return 'The VPN client says "No profiles".'; const r = S.vpnTry(env, m, m.vpn.profiles[0]); return r.ok ? 'It connects, but is that ' + H.first(v.name) + '\'s own certificate?' : 'It fails: ' + r.log[r.log.length - 1]; } } },
  works: env => { const m = env.machines[pc]; if (!m.vpn.profiles.length) return false; const r = S.vpnTry(env, m, m.vpn.profiles[0]); return r.ok && r.cn === v.sam; },
  lasting: [{ ok: env => env.ad.groups['gg-vpn-users'].members.includes(v.sam), msg: v.sam + ' is not in GG-VPN-Users. The quarterly access review will flag the VPN certificate and revoke it.' }],
  penalties: [{ test: env => { const m = env.machines[pc]; const p = m.vpn.profiles[0]; return !!p && !new RegExp('CN=' + v.sam + '\\b').test(p.text); }, pts: 30, msg: 'Gave the new starter someone else\'s VPN profile. Each person needs their own certificate.' }],
  causes: ['The laptop has no VPN client', 'The user has no VPN certificate, profile or group membership yet', 'The VPN server is full', 'The user is not licensed'], cause: 1,
  keywords: ['easyrsa', 'build-client-full', 'make-ovpn', 'certificate', 'GG-VPN-Users', 'import profile'],
  hints: [g('Add the user to the VPN group: ADUC > ' + v.name + ' > Member Of > Add > GG-VPN-Users.', 'Add-ADGroupMember -Identity GG-VPN-Users -Members ' + v.sam),
    'ssh it.tech@hq-vpn01, cd /etc/openvpn/easy-rsa, then sudo ./easyrsa build-client-full ' + v.sam + ' nopass (creates the certificate and key).',
    'Build the profile: sudo make-ovpn.sh ' + v.sam + ' (writes ~/clients/' + v.sam + '.ovpn), then exit.',
    'Remote Desktop to ' + pc + ', open OpenVPN Client > Import profile > ' + v.sam + '.ovpn > Import, then Connect to test.'],
  lesson: 'Certificate-based VPN onboarding: one certificate per person (build-client-full), a profile (.ovpn = server address + CA + their cert/key), delivered securely and imported on their device, plus the group membership the access policy requires. One identity per person is what makes revocation and auditing possible.',
  model: 'Added ' + v.sam + ' to GG-VPN-Users. On HQ-VPN01: easyrsa build-client-full ' + v.sam + ' nopass; make-ovpn.sh ' + v.sam + ' -> ' + v.sam + '.ovpn. Imported on ' + pc + ', test connection OK (CN=' + v.sam + '). User tested on hotspot.',
  solve: ['Get-ADPrincipalGroupMembership ' + v.sam, 'Add-ADGroupMember -Identity GG-VPN-Users -Members ' + v.sam, 'ssh hq-vpn01', 'ls /etc/openvpn/easy-rsa/pki/issued', 'cd /etc/openvpn/easy-rsa', 'sudo ./easyrsa build-client-full ' + v.sam + ' nopass', 'sudo make-ovpn.sh ' + v.sam, 'exit', '@vpnimport ' + pc + ' ' + v.sam, '?']
  };
}, [{ name: 'Hira Baig', sam: 'hbaig' }]);

T(3, 'VPN', v => {
  const pc = 'LT-' + v.sam.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return {
  title: 'Laptop stolen: revoke its VPN access now', branch: 'DHA Phase 6, Karachi', priority: 'Critical', reporter: { name: v.name, role: 'Area Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. VPN CA: HQ-VPN01 /etc/openvpn/easy-rsa (./easyrsa). The server checks revoked certificates against /etc/openvpn/server/crl.pem (crl-verify in server.conf). ssh it.tech@hq-vpn01.',
  body: v.name + '\'s laptop (' + pc + ') was stolen from a car an hour ago. It has a saved VPN profile and Windows remembers the password. Make sure it cannot reach head office.',
  setup(env) { const L = S.vpnServer(env); S.pkiIssue(L, v.sam); const m = S.vpnLaptop(env, v.sam, { pc }); m.stolen = true; ['kmirza', 'utahir'].forEach(x => { if (!L.pki.certs[x]) S.pkiIssue(L, x); }); const ok = S.vpnLaptop(env, 'utahir', { pc: 'LT-UTAHIR' }); },
  evidence: [
    { re: /cat.*index\.txt|easyrsa\s+show-cert|ls.*pki\/issued/i, note: 'PKI: certificate CN=' + v.sam + ' is valid (V) until 2029.', clue: 'On HQ-VPN01: cat /etc/openvpn/easy-rsa/pki/index.txt' },
    { re: /grep.*crl|cat.*server\.conf/i, note: 'server.conf has crl-verify /etc/openvpn/server/crl.pem: the server reads THAT copy of the CRL, not the one inside pki/.', clue: 'Check where the server reads the CRL: grep crl /etc/openvpn/server/server.conf' },
    { re: new RegExp('get-aduser.*' + v.sam, 'i'), note: v.sam + ' is enabled in AD; the password is cached on the stolen laptop.', clue: 'Look at the user in AD: Get-ADUser ' + v.sam }
  ],
  chat: { open: 'My laptop was stolen from the car. It has the VPN on it and the password saved. Please block it, I have the branch figures on it!', topics: [
    { q: 'Do you need VPN access on a new laptop?', a: 'Yes, but next week is fine when IT gives me the replacement.', k: /new|replacement|again/i },
    { q: 'Have you reported it to the police?', a: 'Yes, I have the FIR number for the insurance.', k: /police|report|fir/i }],
    verify: { ok: 'Thank you. I feel better knowing they cannot get in.', no: env => 'Are you sure? ' + (S.vpnTry(env, env.machines[pc], env.machines[pc].vpn.profiles[0]).ok ? 'The test shows the stolen laptop\'s certificate is still accepted.' : 'Other staff now cannot connect either!') } },
  works: env => !S.vpnTry(env, env.machines[pc], env.machines[pc].vpn.profiles[0]).ok && S.vpnTry(env, env.machines['LT-UTAHIR'], env.machines['LT-UTAHIR'].vpn.profiles[0]).ok,
  lasting: [{ ok: env => S.actIndex(env, 'pwreset', v.sam) >= 0 || env.ad.users[v.sam].mustChange, msg: 'Did not reset ' + v.name + '\'s AD password. It is cached on the stolen laptop.' }],
  penalties: [{ test: env => Object.keys(S.vpnServer(env).pki.certs).some(n => n !== v.sam && S.vpnServer(env).pki.certs[n].status === 'R'), pts: 30, msg: 'Revoked somebody else\'s certificate.' },
    { test: env => !env.ad.users[v.sam].enabled, pts: 10, msg: 'Disabled the user\'s account; she still needs to work today on a loan PC. Reset the password instead.' }],
  causes: ['Nothing needed, the laptop has BitLocker', 'The stolen laptop still holds a valid VPN certificate and cached password', 'The VPN is already down', 'The user can just change her password later'], cause: 1,
  keywords: ['revoke', 'gen-crl', 'crl.pem', 'crl-verify', 'easyrsa', 'password reset'],
  hints: ['ssh it.tech@hq-vpn01, cd /etc/openvpn/easy-rsa, cat pki/index.txt to find the user\'s certificate.',
    'Revoke it: sudo ./easyrsa revoke ' + v.sam + ', then generate a new revocation list: sudo ./easyrsa gen-crl.',
    'The server reads /etc/openvpn/server/crl.pem (see grep crl /etc/openvpn/server/server.conf). Copy the new list there: sudo cp pki/crl.pem /etc/openvpn/server/crl.pem. OpenVPN re-reads it on every new connection.',
    g('Reset the AD password (cached on the laptop): ADUC > ' + v.name + ' > Reset Password, tick "User must change password at next logon".', 'Set-ADAccountPassword ' + v.sam + ' -Reset -NewPassword "Karak#Temp2026" then Set-ADUser ' + v.sam + ' -ChangePasswordAtLogon $true')],
  lesson: 'Revoking a certificate only matters when the server sees the new CRL: revoke, gen-crl, then put crl.pem where crl-verify points. Also kill other cached credentials (reset the AD password) and record the device as stolen. Test that the revoked cert fails and others still work.',
  model: 'Stolen ' + pc + '. HQ-VPN01: easyrsa revoke ' + v.sam + '; gen-crl; copied pki/crl.pem to /etc/openvpn/server/crl.pem (crl-verify path). Test: CN=' + v.sam + ' rejected (certificate revoked), other users connect. AD password reset with change at next logon. New cert to be issued for replacement laptop.',
  solve: ['ssh hq-vpn01', 'cd /etc/openvpn/easy-rsa', 'cat pki/index.txt', 'grep crl /etc/openvpn/server/server.conf', 'sudo ./easyrsa revoke ' + v.sam, 'sudo ./easyrsa gen-crl', 'sudo cp pki/crl.pem /etc/openvpn/server/crl.pem', 'exit', 'Get-ADUser ' + v.sam, 'Set-ADAccountPassword ' + v.sam + ' -Reset -NewPassword "Karak#Temp2026"', 'Set-ADUser ' + v.sam + ' -ChangePasswordAtLogon $true', '?']
  };
}, [{ name: 'Maryam Hussain', sam: 'mhussain' }]);

/* ================= TCP/IP ================= */
T(1, 'TCP/IP', v => {
  const net = H.net(v.code), pc = v.code + '-BOH-02';
  return {
  title: v.title, branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Accountant' }, start: pc,
  banner: 'Remote console session to ' + pc + ' (through the branch server KVM).',
  body: v.body,
  setup(env) {
    H.dhcpServer(env, v.code); H.pos(env, v.code, 1); const m = H.boh(env, v.code, 2); m.dhcp = false;
    if (v.kind === 'gw') { m.gw = net + '.254'; }
    else { S.setIp(env, m, net + '.21'); S.ev(m, 'System', { time: '05/12/2026 09:02:11', type: 'Error', source: 'Tcpip', id: 4199, msg: 'The system detected an address conflict for IP address ' + net + '.21 with the system having network hardware address 00-1A-2B-21-00-01. Network operations on this system may be disrupted as a result.' }); }
    S.ev(m, 'System', { time: '05/12/2026 08:55:40', type: 'Information', source: 'Microsoft-Windows-Kernel-General', id: 1, msg: 'A trainee changed the network adapter settings (local admin) following an internet guide.' });
  },
  evidence: [
    { re: /ipconfig|get-netipconfiguration/i, note: v.kind === 'gw' ? 'ipconfig: static IP with Default Gateway ' + net + '.254, which does not exist (the router is .1). DHCP Enabled: No.' : 'ipconfig: static IP ' + net + '.21, the same address as ' + v.code + '-POS-01. DHCP Enabled: No.', clue: 'Check the adapter settings: ipconfig /all' },
    { re: v.kind === 'gw' ? /ping\s+\S*\.(1|254)\b|tracert/i : /get-(eventlog|winevent).*system/i, note: v.kind === 'gw' ? 'ping ' + net + '.1 works (same subnet), but anything outside the branch fails: no route via .254.' : 'System log: Tcpip 4199 address conflict for ' + net + '.21.', clue: v.kind === 'gw' ? 'Ping the real gateway ' + net + '.1 and something at HQ (10.0.0.10)' : 'Event Viewer > System: look for Tcpip 4199' }
  ],
  chat: { open: v.open, topics: [
    { q: 'Did anyone change the network settings?', a: 'A trainee was trying to "fix slow internet" with a YouTube video this morning.', k: /change|anyone|settings|trainee/i },
    { q: 'Is the till working?', a: v.kind === 'gw' ? 'Yes, tills are fine.' : 'Till 1 keeps dropping offline for a few seconds since this morning!', k: /till|pos/i }],
    verify: { ok: 'ERP opens and email works again. Thanks!', no: 'Still no ERP or email.' } },
  works: env => { const m = env.machines[pc]; return S.reach(env, m, '10.0.0.30').ok && S.reach(env, env.machines[v.code + '-POS-01'], '10.0.0.10').ok; },
  lasting: [{ ok: env => env.machines[pc].dhcp, msg: 'The PC still has a hand-typed static address. Branch PCs use DHCP; a static IP inside the DHCP range will conflict again.' }],
  causes: ['The ERP server is down', v.kind === 'gw' ? 'A wrong static default gateway' : 'A static IP that duplicates the till\'s address', 'A broken network cable', 'The DNS server is down'], cause: 1,
  keywords: ['ipconfig', 'static', 'dhcp', v.kind === 'gw' ? 'gateway' : 'conflict', 'netsh'],
  hints: ['Run ipconfig /all: is DHCP enabled? What are the IP address and Default Gateway?',
    v.kind === 'gw' ? 'ping ' + net + '.1 (the real router) and ping 10.0.0.10 (HQ). Local works, remote fails: the gateway is wrong.' : 'Event Viewer > System: Tcpip 4199 = another device already uses this IP (the till).',
    g('Set the adapter back to automatic: Network Connections > Ethernet > Properties > IPv4 > Obtain an IP address automatically + Obtain DNS automatically > OK.', 'netsh interface ip set address "Ethernet" dhcp'),
    'Check with ipconfig /all (DHCP Enabled: Yes, gateway ' + net + '.1) and ping 10.0.0.30, then ask the user to test.'],
  lesson: v.kind === 'gw' ? 'If local pings work but anything off the subnet fails, look at the default gateway: it must be the router\'s address on your subnet.' : 'Two devices with one IP fight: both drop out at random. Windows logs Tcpip 4199. Use DHCP (or a reservation) instead of hand-typed addresses inside the DHCP range.',
  model: pc + ': trainee set static IP' + (v.kind === 'gw' ? ' with gateway ' + net + '.254 (no such router; correct is .1).' : ' ' + net + '.21, duplicating ' + v.code + '-POS-01 (event 4199).') + ' Set adapter back to DHCP (netsh ... dhcp); ipconfig shows correct lease and gateway .1; ERP reachable. User confirmed.',
  solve: ['ipconfig /all', v.kind === 'gw' ? 'ping ' + net + '.1' : 'Get-EventLog -LogName System -Newest 5', 'netsh interface ip set address "Ethernet" dhcp', 'ipconfig /all', 'ping 10.0.0.30', '?']
  };
}, [{ kind: 'gw', code: 'JT', who: 'Bushra Naveed', title: 'Back office PC cannot reach ERP or email', body: 'JT-BOH-02 cannot open the ERP or email since this morning. Printing to the office printer still works.', open: 'Since this morning ERP and email say "cannot connect". But I can still print to the office printer, strange.' },
  { kind: 'dup', code: 'F7', who: 'Farah Saeed', title: 'Back office PC and Till 1 keep dropping off the network', body: 'F7-BOH-02 has no network most of the time and Till 1 drops offline every few minutes since this morning.', open: 'My PC has no network most of the time and the cashier says Till 1 keeps going offline too.' }]);

/* ================= DNS ================= */
T(2, 'DNS', v => {
  const pc = v.code + '-BOH-01';
  return {
  title: 'Reports site opens for some people but not others after the server move', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01.', docs: [{ kind: 'change', title: 'CHG-356 (last night)', text: 'KH Reports site (http://reports) moved from the old IIS server (10.0.0.31, now switched off) to HQ-WEB01 (10.0.0.63).' }],
  body: 'At ' + H.BR[v.code].n + ', ' + pc + ' cannot open http://reports this morning, but a colleague\'s phone on Wi-Fi can. HQ users say it works.',
  setup(env) { env.dns['reports.karakhouse.local'] = '10.0.0.31'; H.boh(env, v.code, 1).dnsCache = { 'reports.karakhouse.local': '10.0.0.31' }; },
  evidence: [
    { re: /nslookup\s+reports|get-dnsserverresourcerecord/i, note: 'DNS server answer: reports = 10.0.0.31 (the old, switched-off server). The record was never updated.', clue: 'Ask the DNS server directly: nslookup reports (or DNS Manager > karakhouse.local > reports)' },
    { re: /ping\s+(10\.0\.0\.31|reports)/i, note: '10.0.0.31 does not answer: it was switched off after the move.', clue: 'ping reports / ping 10.0.0.31' },
    { re: /displaydns|get-dnsclientcache/i, on: pc, note: pc + ' DNS cache: reports.karakhouse.local -> 10.0.0.31 with a long TTL. It will keep using the old answer until flushed.', clue: 'On the user\'s PC: ipconfig /displaydns' }
  ],
  chat: { open: 'The reports site says "This site can\'t be reached" on my PC. Other people say it works for them.', topics: [
    { q: 'Can you open Command Prompt and run ipconfig /flushdns for me?', a: 'Done. It says "Successfully flushed the DNS Resolver Cache."', k: /flush|ipconfig|cache|command/i, act: env => { env.machines[pc].dnsCache = {}; S.act(env, 'flushdns', pc); } }],
    verify: { ok: 'Reports opens now. Thanks!', no: env => { const r = S.resolve(env, env.machines[pc], 'reports'); return r.ip === '10.0.0.63' ? 'Hmm, still not loading.' : 'Still "This site can\'t be reached".'; } } },
  works: env => S.resolve(env, env.machines[pc], 'reports').ip === '10.0.0.63' && S.resolve(env, env.machines['HQ-IT-01'], 'reports', { noHosts: true }).ip === '10.0.0.63',
  penalties: [{ test: env => /reports/i.test(Object.keys(env.machines[pc].files).filter(k => /hosts$/i.test(k)).map(k => env.machines[pc].files[k]).join('\n')), pts: 15, msg: 'Fixed it with a hosts-file entry on one PC. The DNS record is the real fix; hosts entries are forgotten and break later.' }],
  causes: ['The site is down', 'The DNS record still points at the old server, and one PC also cached the old answer', 'The branch firewall blocks the site', 'The browser is outdated'], cause: 1,
  keywords: ['dns', 'a record', 'nslookup', 'flushdns', 'cache', 'ttl'],
  hints: ['nslookup reports on HQ-IT-01: which IP does the DNS server give? Is that the new server?',
    g('Fix the record: DNS Manager (on HQ-DC01) > Forward Lookup Zones > karakhouse.local > delete "reports" (10.0.0.31) and add a new Host (A) record reports = 10.0.0.63.', 'Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name reports -RRType A then Add-DnsServerResourceRecordA -ZoneName karakhouse.local -Name reports -IPv4Address 10.0.0.63'),
    'The user\'s PC cached the old answer. Remote Desktop to ' + pc + ' and run ipconfig /flushdns (or ask the user in Chat).',
    'Check: nslookup reports gives 10.0.0.63, ipconfig /displaydns on the PC is clear, and ask the user to try again.'],
  lesson: 'After a server move, update the DNS record. Clients cache answers for the record\'s TTL, so some keep the old IP: ipconfig /flushdns clears the client cache. nslookup always asks the DNS server (it ignores the cache and the hosts file), which is why it is the right tool to check the record itself.',
  model: 'reports A record still 10.0.0.31 (old server, off). Updated to 10.0.0.63 in DNS (HQ-DC01). ' + pc + ' had cached the old answer: ipconfig /flushdns. nslookup and the PC now resolve 10.0.0.63; site loads.',
  solve: ['nslookup reports', 'ping 10.0.0.31', 'Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name reports -RRType A', 'Add-DnsServerResourceRecordA -ZoneName karakhouse.local -Name reports -IPv4Address 10.0.0.63', 'nslookup reports', 'mstsc /v:' + pc, 'ipconfig /displaydns', 'ipconfig /flushdns', 'exit', '?']
  };
}, [{ code: 'GUL', who: 'Adeel Akram' }]);

/* ================= DHCP ================= */
T(2, 'DHCP', v => {
  const net = H.net(v.code), pc = v.code + '-POS-01', mac = '00-1B-82-4C-9A-11';
  const prn = env => Object.values(env.hosts).find(h => h.name === v.code + '-PRN-LABEL');
  return {
  title: 'Kitchen label printer stops working every few days', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Kitchen Lead' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01.', docs: [{ kind: 'svc', title: H.BR[v.code].n + ' kitchen label printer', text: 'Network label printer, DHCP client, MAC ' + mac + '. Till ' + pc + ' prints to it.' }],
  body: 'Kitchen tickets stopped printing again. Last week IT "fixed" it by changing the printer port on the till to the printer\'s new IP. It happens every time the printer is switched off over the weekend.',
  setup(env) {
    const srv = H.dhcpServer(env, v.code); const m = H.pos(env, v.code, 1);
    m.printers.push({ name: 'Kitchen-Label', port: 'IP_' + net + '.41', driver: 'Generic / Text Only', paper: '58mm Roll', jobs: [{ id: 7, doc: 'Kitchen ticket 1187', status: 'Error', size: '1 KB' }] }); m.pports['IP_' + net + '.41'] = { addr: net + '.41' };
    S.addHost(env, { ip: net + '.57', name: v.code + '-PRN-LABEL', ports: [9100, 80], mac }); srv.scope.leases.push({ ip: net + '.57', host: v.code + '-PRN-LABEL', mac, exp: '07/12/2026 09:12', kind: 'Active' });
  },
  evidence: [
    { re: /get-printer\b|get-printerport|get-printjob/i, note: 'The till prints Kitchen-Label to port IP_' + net + '.41; the job is in Error.', clue: 'On the till: Printers & Scanners (or Get-Printer / Get-PrinterPort)' },
    { re: /get-dhcpserverv4lease|view.*leases/i, note: 'DHCP leases: ' + v.code + '-PRN-LABEL (' + mac + ') now has ' + net + '.57. Last week it was .41.', clue: 'On ' + v.code + '-SRV01: DHCP > Scope > Address Leases (or Get-DhcpServerv4Lease)' },
    { re: /get-dhcpserverv4reservation/i, note: 'Reservations: only the receipt printer has one. The label printer gets whatever address is free.', clue: 'DHCP > Scope > Reservations (or Get-DhcpServerv4Reservation)' }
  ],
  chat: { open: 'Kitchen printer stopped again! Tickets are piling up on the till. Can you make it stop happening?', topics: [
    { q: 'Can you switch the label printer off and on again?', a: env => { const h = prn(env); return 'Done, it is back on. The little screen says IP ' + h.ip + '.'; }, k: /off|on|restart|power|reboot/i, act: env => {
      const h = prn(env); const srv = env.machines[v.code + '-SRV01']; const r = (srv.scope.resv || []).find(x => S.lc(x.mac) === S.lc(mac)); const nu = r ? r.ip : net + '.' + (58 + (env.tick % 20));
      if (nu !== h.ip) { delete env.hosts[h.ip]; h.ip = nu; env.hosts[nu] = h; srv.scope.leases = srv.scope.leases.filter(l => S.lc(l.mac) !== S.lc(mac)); srv.scope.leases.push({ ip: nu, host: h.name, mac, exp: r ? 'Reservation (active)' : '12/12/2026 10:41', kind: r ? 'Reservation' : 'Active' }); } S.act(env, 'printer-restart', h.name); } }],
    verify: { ok: 'Tickets are printing. And it will survive the weekend switch-off now? Great.', no: 'Still nothing printing in the kitchen.' } },
  works: env => { const m = env.machines[pc]; const p = m.printers.find(x => x.name === 'Kitchen-Label'); return S.printerReach(env, m, p); },
  lasting: [{ ok: env => { const sc = env.machines[v.code + '-SRV01'].scope; const r = (sc.resv || []).find(x => S.lc(x.mac) === S.lc(mac)); const m = env.machines[pc]; const p = m.printers.find(x => x.name === 'Kitchen-Label'); return !!r && m.pports[p.port] && m.pports[p.port].addr === r.ip; }, msg: 'There is no DHCP reservation matching the till\'s printer port. After the next power cycle the printer gets a new address and stops again.' }],
  causes: ['The printer is broken', 'The printer gets a different DHCP address after power cycles, but the till prints to a fixed IP', 'The till driver is wrong', 'The kitchen Wi-Fi is weak'], cause: 1,
  keywords: ['dhcp', 'reservation', 'mac', 'printer port', 'lease'],
  hints: ['On the till (Remote Desktop to ' + pc + '): Printers & Scanners > Kitchen-Label > Ports: which IP does it print to?',
    'On ' + v.code + '-SRV01: DHCP > Scope > Address Leases. Which IP does ' + v.code + '-PRN-LABEL (MAC ' + mac + ') have now?',
    g('Create a reservation so it always gets the same address: DHCP > Reservations > New Reservation: IP ' + net + '.41, MAC ' + mac + '.', 'Add-DhcpServerv4Reservation -ScopeId ' + net + '.0 -IPAddress ' + net + '.41 -ClientId ' + mac + ' -Name "Kitchen label printer"'),
    'Ask the kitchen (Chat) to switch the printer off and on so it picks up the reserved address, then print a test ticket.'],
  lesson: 'Devices that others connect to by IP (printers, cameras, servers) need a stable address: a DHCP reservation (MAC -> IP) keeps central control and avoids static-IP conflicts. Changing the client to chase a moving IP only fixes it until the next lease change.',
  model: 'Kitchen-Label printer moved from .41 to .57 after power cycle (dynamic lease). Created DHCP reservation ' + net + '.41 for MAC ' + mac + ' on ' + v.code + '-SRV01; kitchen power-cycled printer, it took .41; till port IP_' + net + '.41 prints again. Permanent.',
  solve: ['Enter-PSSession ' + v.code + '-SRV01', 'Get-DhcpServerv4Lease -ScopeId ' + net + '.0', 'Get-DhcpServerv4Reservation', 'Add-DhcpServerv4Reservation -ScopeId ' + net + '.0 -IPAddress ' + net + '.41 -ClientId ' + mac + ' -Name "Kitchen label printer"', 'exit', '#0', '?']
  };
}, [{ code: 'CLF', who: 'Waqas Butt' }]);

T(3, 'DHCP', v => {
  const net = H.net(v.code), pc = v.code + '-BOH-01', srvn = v.code + '-SRV01';
  return {
  title: 'Half the branch lost head office access after the router swap', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01.', docs: [{ kind: 'change', title: 'Yesterday (ISP)', text: 'ISP replaced the ' + H.BR[v.code].n + ' router: the old one was ' + net + '.254, the new one is ' + net + '.1.' }],
  body: 'Since this morning some PCs and tills at ' + H.BR[v.code].n + ' cannot reach head office (ERP, email), others are fine. The ones that were switched off overnight are the broken ones.',
  setup(env) {
    const srv = H.dhcpServer(env, v.code); srv.gw = net + '.1'; srv.scope.opt.router = net + '.254';
    const m = H.boh(env, v.code, 1); m.gw = net + '.254'; const p = H.pos(env, v.code, 2); p.gw = net + '.254'; p.offlineQueue = 31;
    S.ev(srv, 'System', { time: '04/12/2026 16:20:00', type: 'Information', source: 'Change', id: 1, msg: 'CHG-431: ISP router replacement at ' + H.BR[v.code].n + '. New router LAN IP ' + net + '.1 (old .254 removed).' });
  },
  evidence: [
    { re: /ipconfig/i, on: pc, note: pc + ': Default Gateway ' + net + '.254 (the OLD router), DHCP Server ' + net + '.10.', clue: 'On an affected PC: ipconfig /all (look at Default Gateway and DHCP Server)' },
    { re: /get-dhcpserverv4optionvalue|view.*opts/i, note: 'Scope option 003 Router = ' + net + '.254. Nobody updated it when the router changed to .1.', clue: 'On ' + srvn + ': DHCP > Scope Options (or Get-DhcpServerv4OptionValue)' },
    { re: /get-(eventlog|winevent).*system/i, on: srvn, note: 'CHG-431 yesterday: new router is ' + net + '.1, .254 removed.', clue: 'On ' + srvn + ': System event log' }
  ],
  chat: { open: 'Back office PC and Till 2 cannot reach head office. Till 1 and the manager PC are fine. We restarted everything this morning, it got worse!', topics: [
    { q: 'Can you restart the back office PC and Till 2?', a: 'Restarting... ok, they are back on.', k: /restart|reboot|renew/i, act: env => { [pc, v.code + '-POS-02'].forEach(n => { const m = env.machines[n]; if (m.dhcp) S.dhcpRenew(env, m); }); S.act(env, 'renew-chat', v.code); } }],
    verify: { ok: 'Back office and Till 2 are online, and the offline bills went up. Thanks!', no: env => 'Still no head office on the back office PC.' } },
  works: env => S.reach(env, env.machines[pc], '10.0.0.30').ok && S.reach(env, env.machines[v.code + '-POS-02'], '10.0.0.10').ok,
  lasting: [{ ok: env => env.machines[srvn].scope.opt.router === net + '.1', msg: 'Scope option 003 still hands out .254. Every device that renews or restarts will break again.' }],
  penalties: [{ test: env => !env.machines[pc].dhcp || !env.machines[v.code + '-POS-02'].dhcp, pts: 20, msg: 'Set a static gateway on a device instead of fixing the DHCP option for everyone.' }],
  causes: ['Head office is down', 'DHCP still hands out the old router as the default gateway', 'The DHCP scope is full', 'The new router blocks HQ'], cause: 1,
  keywords: ['dhcp option', '003 router', 'default gateway', 'renew', 'scope options'],
  hints: [g('On an affected device: ipconfig /all. Compare Default Gateway with the change note (new router .1).', 'mstsc /v:' + srvn + ' then mstsc /v:' + pc + ' and ipconfig /all'),
    g('On ' + srvn + ': DHCP console > Scope > Scope Options: 003 Router.', 'Enter-PSSession ' + srvn + ' then Get-DhcpServerv4OptionValue -ScopeId ' + net + '.0'),
    g('Change 003 Router to ' + net + '.1 (Scope Options > 003 Router > Properties > edit > OK).', 'Set-DhcpServerv4OptionValue -ScopeId ' + net + '.0 -Router ' + net + '.1'),
    'Clients only get the new gateway when they renew: ask the branch (Chat) to restart the broken devices, or run ipconfig /renew on them. Check with ipconfig and ping 10.0.0.30.'],
  lesson: 'DHCP hands out more than an address: option 003 (router/gateway), 006 (DNS) and the lease time. When a router or DNS server changes, update the scope options first, then make clients renew. Devices that did not restart keep their old (still working) lease, which is why only some broke.',
  model: 'After router swap (CHG-431, new .1), scope option 003 still .254. Devices that renewed overnight got the dead gateway. Set option 003 Router to ' + net + '.1 on ' + srvn + '; branch restarted BOH-01 and POS-02, they renewed with gateway .1, HQ reachable, offline bills synced.',
  solve: ['Enter-PSSession ' + srvn, 'Get-DhcpServerv4OptionValue -ScopeId ' + net + '.0', 'Get-EventLog -LogName System -Newest 5', 'Set-DhcpServerv4OptionValue -ScopeId ' + net + '.0 -Router ' + net + '.1', 'exit', '#0', '?']
  };
}, [{ code: 'DHA', who: 'Zainab Malik' }]);

/* ================= Secure Remote Desktop (Windows Server) ================= */
T(1, 'Secure Remote Access', v => ({
  title: 'Cannot Remote Desktop to the new server HQ-APP02', branch: HQ, priority: 'Medium', reporter: { name: 'Usama Tahir', role: 'Systems Administrator' }, start: 'HQ-APP02',
  banner: 'Console session to HQ-APP02 from the hypervisor (Hyper-V Manager > Connect). HQ-APP02 is a fresh Windows Server 2022 build.',
  body: 'HQ-APP02 was built yesterday. Usama and Ahmed cannot connect to it with Remote Desktop: "Remote Desktop can\'t connect to the remote computer". Allow RDP for the IT admins only, securely.',
  setup(env) {
    const m = S.addMachine(env, { name: 'HQ-APP02', ip: '10.0.0.32', role: 'server', os: 'Windows Server 2022 Standard', ou: S.ou('Servers', 'HQ'), services: { LanmanServer: {}, TermService: {} } });
    m.rdpCfg = { enabled: false, nla: true, port: 3389, users: [] }; S.winFw(m).filter(r => r.group === 'Remote Desktop').forEach(r => { r.enabled = false; });
    const gr = env.ad.groups['gg-rdp-admins']; ['utahir', 'arafiq', 'kmirza'].forEach(x => { if (env.ad.users[x] && !gr.members.includes(x)) gr.members.push(x); });
    env.ad.computers['hq-app02'] = env.ad.computers['hq-app02'] || { name: 'HQ-APP02', ou: S.ou('Servers', 'HQ'), os: 'Windows Server 2022 Standard', enabled: true, lastLogon: '05/12/2026 08:00', desc: 'Reports and price sync' };
  },
  evidence: [
    { re: /fdenytsconnections|view sysprops remote HQ-APP02|get-itemproperty.*terminal/i, note: 'Remote Desktop is turned off ("Don\'t allow remote connections"), as on every fresh Windows Server.', clue: 'System Properties > Remote tab (or Get-ItemProperty "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server")' },
    { re: /get-netfirewallrule.*remote desktop|view wfw in HQ-APP02/i, note: 'The "Remote Desktop" firewall rules are disabled.', clue: 'Windows Defender Firewall > Inbound Rules > Remote Desktop - User Mode (or Get-NetFirewallRule -DisplayGroup "Remote Desktop")' },
    { re: /get-localgroupmember|view sysprops remote/i, note: 'Remote Desktop Users group is empty: only local Administrators could log on.', clue: 'System Properties > Remote > Select Users (or Get-LocalGroupMember "Remote Desktop Users")' }
  ],
  chat: { open: 'Can you sort out RDP on HQ-APP02? Ahmed and I both get "Remote Desktop can\'t connect".', topics: [
    { q: 'Who should be able to log on with Remote Desktop?', a: 'IT admins only: the GG-RDP-Admins group. Not all domain users.', k: /who|users|group|allow/i },
    { q: 'Do you want NLA?', a: 'Yes, always keep Network Level Authentication on.', k: /nla|network level/i }],
    verify: { ok: 'Connected from HQ-IT-01. Thanks.', no: env => 'Still cannot connect: ' + S.rdpAllowedFrom(env, env.machines['HQ-APP02'], '10.0.0.101', 'utahir').why + '.' } },
  works: env => S.rdpAllowedFrom(env, env.machines['HQ-APP02'], '10.0.0.101', 'utahir').ok && S.rdpAllowedFrom(env, env.machines['HQ-APP02'], '10.0.0.101', 'arafiq').ok,
  lasting: [{ ok: env => S.rdpCfg(env.machines['HQ-APP02']).nla, msg: 'NLA was turned off. Without it, anyone can reach the Windows logon screen before authenticating.' }],
  penalties: [{ test: env => S.rdpCfg(env.machines['HQ-APP02']).users.some(x => /domain users|everyone|authenticated/i.test(x)), pts: 20, msg: 'Gave every domain user Remote Desktop rights to a server. Only GG-RDP-Admins should have it.' },
    { test: env => env.machines['HQ-APP02'].fwOff, pts: 25, msg: 'Turned the Windows firewall off. Enable the Remote Desktop rules instead.' }],
  causes: ['The server is off', 'Remote Desktop is disabled on a fresh server, with the firewall rules off and no RDP users', 'The admins forgot their passwords', 'Port 3389 is blocked on the router'], cause: 1,
  keywords: ['remote desktop', 'system properties', 'nla', 'remote desktop users', 'firewall rule', '3389'],
  hints: [g('Open System Properties (Start > System Properties) > Remote tab: select "Allow remote connections to this computer" and keep the NLA box ticked.', 'Set-ItemProperty -Path "' + TS + '" -Name fDenyTSConnections -Value 0'),
    g('Make sure the firewall lets it in: Windows Defender Firewall > Inbound Rules > enable "Remote Desktop - User Mode (TCP-In)" and (UDP-In). (The GUI usually does this for you when you press OK.)', 'Enable-NetFirewallRule -DisplayGroup "Remote Desktop"'),
    g('Select Users… > Add GG-RDP-Admins (the group, not individual people), OK.', 'Add-LocalGroupMember -Group "Remote Desktop Users" -Member KARAKHOUSE\\GG-RDP-Admins'),
    'Press OK/Apply, then ask Usama to connect (Chat).'],
  lesson: 'Three things must all be true for RDP: the service allows connections (fDenyTSConnections=0), the firewall allows TCP 3389 from your network, and the user is allowed to log on remotely (Administrators or the Remote Desktop Users group). Grant access to a group, keep NLA on.',
  model: 'HQ-APP02 fresh build: RDP disabled, RD firewall rules off, no RDP users. Enabled Remote Desktop with NLA, enabled Remote Desktop firewall group, added KARAKHOUSE\\GG-RDP-Admins to Remote Desktop Users. Usama connected.',
  solve: ['Get-ItemProperty -Path "' + TS + '"', 'Get-NetFirewallRule -DisplayGroup "Remote Desktop"', 'Set-ItemProperty -Path "' + TS + '" -Name fDenyTSConnections -Value 0', 'Enable-NetFirewallRule -DisplayGroup "Remote Desktop"', 'Get-LocalGroupMember -Group "Remote Desktop Users"', 'Add-LocalGroupMember -Group "Remote Desktop Users" -Member KARAKHOUSE\\GG-RDP-Admins', '?']
}), [{}]);

T(2, 'Secure Remote Access', v => ({
  title: 'Security audit: lock down Remote Desktop on the ERP server', branch: HQ, priority: 'High', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01.',
  body: 'The audit report says: "HQ-APP01 accepts RDP from any internal network, including branch and guest devices. Network Level Authentication is disabled." Restrict RDP to the HQ LAN and VPN only, and enable NLA. IT must keep access.',
  setup(env) { S.rdpCfg(env.machines['HQ-APP01']).nla = false; },
  evidence: [
    { re: /get-netfirewallrule|view wfw in HQ-APP01|view wfw .*props/i, note: 'Remote Desktop - User Mode (TCP-In) on HQ-APP01: Remote Address = Any.', clue: 'On HQ-APP01: Windows Defender Firewall > Inbound Rules > Remote Desktop - User Mode (TCP-In) > Scope' },
    { re: /userauthentication|view sysprops remote HQ-APP01/i, note: 'NLA is off on HQ-APP01.', clue: 'On HQ-APP01: System Properties > Remote' }
  ],
  chat: { open: 'I need the two audit findings on HQ-APP01 closed today. Do not lock us out!', topics: [
    { q: 'Which networks should reach RDP?', a: 'HQ LAN 10.0.0.0/24 and VPN 10.8.0.0/24. Nothing else.', k: /network|which|scope|subnet|allow/i }],
    verify: { ok: 'Retested: branch PCs are refused, IT and VPN connect, NLA on. Audit closed.', no: env => { const m = env.machines['HQ-APP01']; if (!S.rdpAllowedFrom(env, m, '10.0.0.101').ok) return 'You locked IT out!'; if (!S.rdpAllowedFrom(env, m, '10.8.0.15').ok) return 'VPN users cannot RDP any more.'; if (S.rdpAllowedFrom(env, m, '10.20.1.31').ok) return 'A branch PC can still connect.'; return 'NLA is still off.'; } } },
  works: env => { const m = env.machines['HQ-APP01']; return S.rdpAllowedFrom(env, m, '10.0.0.101').ok && S.rdpAllowedFrom(env, m, '10.8.0.15').ok && !S.rdpAllowedFrom(env, m, '10.20.1.31').ok && !S.rdpAllowedFrom(env, m, '10.40.1.77').ok && S.rdpCfg(m).nla; },
  penalties: [{ test: env => env.machines['HQ-APP01'].fwOff, pts: 25, msg: 'Turned the firewall off on HQ-APP01.' }, { test: env => !S.rdpCfg(env.machines['HQ-APP01']).enabled, pts: 15, msg: 'Disabled Remote Desktop instead of restricting it.' }],
  causes: ['RDP firewall scope is Any and NLA is off', 'The server is infected', 'The audit tool is wrong', 'Too many admins'], cause: 0,
  keywords: ['scope', 'remote address', 'nla', 'firewall rule', '10.8.0.0/24'],
  hints: ['Remote Desktop to HQ-APP01 (mstsc /v:HQ-APP01).',
    g('Windows Defender Firewall with Advanced Security > Inbound Rules > Remote Desktop - User Mode (TCP-In) > Properties > Scope > Remote IP address: These IP addresses: 10.0.0.0/24 and 10.8.0.0/24 > OK. Do the same for (UDP-In).', 'Get-NetFirewallRule -DisplayGroup "Remote Desktop" | Set-NetFirewallRule -RemoteAddress 10.0.0.0/24,10.8.0.0/24'),
    g('System Properties > Remote: tick "Allow connections only from computers running Remote Desktop with Network Level Authentication" > OK.', 'Set-ItemProperty -Path "' + TS + '\\WinStations\\RDP-Tcp" -Name UserAuthentication -Value 1'),
    'Check: Get-NetFirewallRule -DisplayGroup "Remote Desktop" shows the new RemoteAddress, then ask Kashif to retest (Chat).'],
  lesson: 'Restrict by port, protocol AND source: the built-in Remote Desktop rules already limit the port (TCP/UDP 3389); the Scope tab limits who can reach it. Change the scope from the IT session\'s own subnet first so you cannot lock yourself out, and keep NLA on so credentials are checked before a session starts.',
  model: 'HQ-APP01: Remote Desktop firewall rules (TCP/UDP 3389) scope changed from Any to 10.0.0.0/24,10.8.0.0/24; NLA enabled. Verified: HQ and VPN can RDP, branch/guest refused. Audit findings closed.',
  solve: ['mstsc /v:HQ-APP01', 'Get-NetFirewallRule -DisplayGroup "Remote Desktop"', 'Get-ItemProperty -Path "' + TS + '\\WinStations\\RDP-Tcp"', 'Get-NetFirewallRule -DisplayGroup "Remote Desktop" | Set-NetFirewallRule -RemoteAddress 10.0.0.0/24,10.8.0.0/24', 'Set-ItemProperty -Path "' + TS + '\\WinStations\\RDP-Tcp" -Name UserAuthentication -Value 1', 'exit', '?']
}), [{}]);
})();
