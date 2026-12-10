/* Branchline Help Desk: IT documentation on the intranet (http://intranet.karakhouse.local).
   Real techs are not handed IP addresses, passwords or design details in the ticket: they look them up.
   This file adds the pages they look them up in: asset list (IPAM), network standards, server and service notes,
   change calendar and the IT password vault. Tickets add their own records with the `docs` field:
     docs: [{ kind: 'change' | 'std' | 'svc', title, text }]   (H.T copies them into env.docs at setup). */
(function () {
'use strict';
const S = window.SIM;
const NAV = [['/', 'Home'], ['/ipplan', 'Branch IP plan'], ['/assets', 'Servers & devices'], ['/network', 'Network standards'], ['/services', 'Servers & services'], ['/changes', 'Change calendar'], ['/vault', 'Password vault'], ['/printers', 'Printers'], ['/runbooks', 'IT runbooks'], ['/contacts', 'IT contacts']];
const INFRA = /^(KH-FW01|HQ-(DC|FS|APP|ERPDB|MON|VPN|WEB|CORE|SW|WAN)[\w-]*|[A-Z0-9]+-(SRV0\d|RTR\d*|SW\d+|AP\d+|PRN-[A-Z]+))$/;
const ROLE = [
  [/^HQ-DC0\d$/, 'Domain controller, DNS for karakhouse.local, DHCP for Head Office'],
  [/^HQ-FS01$/, 'File server (S: drives, branch shares)'],
  [/^HQ-APP01$/, 'Application server: ERP web app, KH Inventory (8443), integration services'],
  [/^HQ-APP02$/, 'Application server: reporting services'],
  [/^HQ-ERPDB01$/, 'ERP database server (DNS alias erpdb)'],
  [/^HQ-MON01$/, 'Ubuntu: Prometheus (9090) and Grafana (3000)'],
  [/^HQ-VPN01$/, 'Ubuntu: OpenVPN server for home workers'],
  [/^HQ-WEB01$/, 'Ubuntu: KH Reports web site'],
  [/^KH-FW01$/, 'Perimeter firewall (web UI https://kh-fw01)'],
  [/^HQ-CORE01$/, 'Layer 3 core switch (ssh)'],
  [/^HQ-SW-F1$/, 'Floor 1 access switch: office and finance (ssh)'],
  [/^HQ-SW-F2$/, 'Floor 2 access switch: call centre and CCTV (ssh)'],
  [/^HQ-WAN01$/, 'WAN router: IPsec hub for the branch tunnels (ssh)'],
  [/-SRV01$/, 'Branch server (primary): POS database, DHCP, local shares'],
  [/-SRV02$/, 'Branch server (standby): POS database replica, DHCP failover partner (off unless failed over)'],
  [/-RTR\d*$/, 'Branch router: PTCL fibre + 4G backup, IPsec tunnel to HQ (ssh)'],
  [/-SW\d+$/, 'Branch switch (ssh)'],
  [/-AP\d+$/, 'Wi-Fi access point (web UI)'],
  [/-PRN-RCPT$/, 'Receipt printer'],
  [/-PRN-OFFICE$/, 'Office printer']];
const role = n => (ROLE.find(r => r[0].test(n)) || [0, ''])[1];
const norm = n => /^[A-Z0-9]+-RTR$/.test(n) ? n + '01' : n;

/* snapshot of documented infrastructure, taken right after the ticket is set up (docs describe how it is meant to be) */
S.snapDocs = function (env, sc) {
  const seen = {}; const list = [];
  const devs = S.devList ? S.devList(env) : [];
  Object.values(env.hosts || {}).forEach(h => {
    if (!h || !h.name || !h.ip) return; const n = norm(h.name);
    if (!INFRA.test(n) || /^HQ-RTR/.test(n) || seen[n]) return;
    const d = devs.find(x => x.name === n);
    if (d && d.type === 'ap' && (d.admin && d.admin.def || d.mgmt && d.mgmt.mode === 'dhcp')) return; /* not commissioned yet: not in the docs */
    seen[n] = 1; list.push({ name: n, ip: h.ip, role: role(n) });
  });
  devs.forEach(d => { if (seen[d.name]) return; const ip = d.mgmt && d.mgmt.mode === 'static' ? d.mgmt.ip : ({ 'HQ-CORE01': '10.0.0.1', 'HQ-SW-F1': '10.0.99.11', 'HQ-SW-F2': '10.0.99.12', 'HQ-WAN01': '10.255.0.2' })[d.name] || (d.code && S.NETS[d.code] ? S.NETS[d.code] + (d.type === 'router' ? '.1' : d.type === 'switch' ? '.2' : '') : '');
    if (!ip || /\.$/.test(ip) || (d.type === 'ap' && (d.admin && d.admin.def))) return; seen[d.name] = 1; list.push({ name: d.name, ip, role: role(d.name) }); });
  const ipn = s => s.split('.').reduce((a, b) => a * 256 + (+b), 0);
  list.sort((a, b) => ipn(a.ip) - ipn(b.ip));
  env.docs = env.docs || { change: [], std: [], svc: [] };
  env.docs.assets = list;
  (sc && sc.docs || []).forEach(d => (env.docs[d.kind] || (env.docs[d.kind] = [])).push(d));
};

const HQNET = '<h4>Head Office network</h4>' +
  '<table class="wt"><thead><tr><th>Device</th><th>Management IP</th><th>Role</th></tr></thead><tbody>' +
  [['HQ-CORE01', '10.0.0.1', 'Layer 3 core: gateways (SVIs) for every HQ VLAN, OSPF to HQ-WAN01'], ['HQ-SW-F1', '10.0.99.11', 'Floor 1 access: office and finance'], ['HQ-SW-F2', '10.0.99.12', 'Floor 2 access: call centre and CCTV'], ['HQ-WAN01', '10.255.0.2', 'WAN hub: IPsec tunnel to every branch']].map(r => '<tr><td>' + r.join('</td><td>') + '</td></tr>').join('') + '</tbody></table>' +
  '<p>Connect with <code>ssh &lt;ip&gt;</code> from PowerShell on an IT PC. Credentials come from the password vault automatically for it.tech.</p>' +
  '<h4>Head Office VLANs</h4><table class="wt"><thead><tr><th>VLAN</th><th>Name</th><th>Subnet</th><th>Notes</th></tr></thead><tbody>' +
  [['110', 'OFFICE', '10.0.10.0/24', ''], ['120', 'FINANCE', '10.0.20.0/24', ''], ['130', 'CALLCENTRE', '10.0.30.0/24', 'Agent PCs plug into the back of the IP phone'], ['140', 'VOICE', '10.0.40.0/24', 'IP phones (voice VLAN on the access port)'], ['150', 'CCTV', '10.0.50.0/24', ''], ['199', 'MGMT', '10.0.99.0/24', 'Switch management'], ['999', 'PARKING', '', 'Unused ports, shut down']].map(r => '<tr><td>' + r.join('</td><td>') + '</td></tr>').join('') + '</tbody></table>' +
  '<h4>Head Office design rules</h4><ul>' +
  '<li>DHCP for HQ user VLANs is on HQ-DC01 (10.0.0.10) and HQ-DC02 (10.0.0.11). Every user VLAN gateway (SVI) on HQ-CORE01 relays DHCP to both (ip helper-address).</li>' +
  '<li>Access ports: switchport mode access, spanning-tree portfast and bpduguard enable (a port that hears another switch shuts itself down).</li>' +
  '<li>Desk ports use port security (violation: shutdown). A new device on a desk port may need the port cleared and re-enabled.</li>' +
  '<li>Routing: HQ-CORE01 and HQ-WAN01 run OSPF process 1, area 0, over the link 10.255.0.0/30 (core Gi0/1, WAN01 Gi0/1). HQ-WAN01 has one static route per branch LAN, pointing at the far end of that branch\'s tunnel, and redistributes them into OSPF. <code>show ip interface brief</code> on HQ-WAN01 shows the tunnels and their descriptions.</li>' +
  '<li>Management access (SSH only, no telnet) is allowed from the IT LAN 10.0.0.0/24 and the management network 10.0.99.0/24.</li>' +
  '<li>Other networks: VPN clients 10.8.0.0/24, branches 10.10.1.0/24 to 10.60.1.0/24.</li></ul>';
const BRNET = () => '<h4>Branch network standard</h4><ul>' +
  '<li>Router &lt;BR&gt;-RTR01 at .1: Gi0/0 = PTCL fibre (primary), Gi0/1 = 4G backup. HQ traffic goes through the IPsec tunnel without NAT; internet traffic breaks out locally with NAT overload (PAT) on the WAN interface.</li>' +
  '<li>Switch &lt;BR&gt;-SW01 at .2. VLANs: 10 POS, 20 STAFF, 30 GUEST, 99 MGMT. Till ports: access VLAN 10, port security 1 MAC, violation shutdown.</li>' +
  '<li>Wi-Fi: AP01 at .5, AP02 at .6 (static management IP, gateway .1). SSID KH-Staff (WPA2/WPA3, VLAN 20), KH-Guest (WPA2, VLAN 30, client isolation on). No open SSIDs. 2.4 GHz channels 1, 6 or 11, neighbouring APs on different channels. AP switch ports are trunks allowing VLANs 1, 20, 30.</li>' +
  '<li>Addressing: static .1-.99, DHCP from .100. Where the router is the DHCP server for back-office PCs (pool LAN), clients get gateway .1 and DNS 10.0.0.10 and 10.0.0.11. Tills use static addresses.</li></ul>' +
  '<h4>4G backup next hops</h4><table class="wt"><thead><tr><th>Branch</th><th>4G interface</th><th>Next hop</th></tr></thead><tbody>' +
  Object.keys(S.NETS).filter(k => k !== 'HQ').map(k => { const i = Object.keys(S.NETS).indexOf(k); return '<tr><td>' + k + '</td><td>Gi0/1</td><td>192.0.2.' + (4 * (i + 1) + 1) + '</td></tr>'; }).join('') + '</tbody></table>';

window.ITDOCS = {
  nav: NAV,
  page(path, env, x) {
    const { table, esc } = x; const D = env.docs || { change: [], std: [], svc: [], assets: [] };
    const recs = (k, empty) => (D[k] || []).length ? D[k].map(d => `<div class="kbrec"><b>${esc(d.title || '')}</b><p>${esc(d.text)}</p></div>`).join('') : `<p class="small">${empty}</p>`;
    if (path.startsWith('/assets')) return `<h3>Servers &amp; devices (IP address management)</h3><p class="small">Kept up to date by the infrastructure team. New devices that are not commissioned yet are not listed: find them on the network (DHCP bindings, ARP/MAC tables).</p>${table(['Name', 'IP address', 'Role'], (D.assets || []).map(a => `<tr><td>${esc(a.name)}</td><td>${esc(a.ip)}</td><td>${esc(a.role)}</td></tr>`), { empty: 'No assets.' })}<p class="small">Tip: you can also look a name up in DNS (<code>nslookup &lt;name&gt;</code>) or in Active Directory (<code>Get-ADComputer -Filter 'Name -like "SDR-*"'</code>).</p>`;
    if (path.startsWith('/network')) return `<h3>Network standards</h3>${BRNET()}${HQNET}${(D.std || []).length ? '<h4>Other standards and notes</h4>' + recs('std', '') : ''}`;
    if (path.startsWith('/services')) return `<h3>Servers &amp; services</h3><ul><li>Linux servers (HQ-WEB01, HQ-VPN01, HQ-MON01): <code>ssh it.tech@&lt;server&gt;</code> from an IT PC (key already set up), sudo for admin commands.</li><li>Windows servers: Remote Desktop or <code>Enter-PSSession &lt;server&gt;</code>.</li><li>IT admins who may Remote Desktop to servers are in the AD group GG-RDP-Admins.</li></ul>${recs('svc', 'No extra service notes.')}`;
    if (path.startsWith('/changes')) return `<h3>Change calendar</h3><p class="small">Every planned change gets a CHG record. When something breaks right after a change, start here.</p>${recs('change', 'No changes in the last 7 days.')}<div class="kbrec"><b>CHG-298 (last month)</b><p>Branch POS agents updated to 5.2. No issues reported.</p></div>`;
    if (path.startsWith('/vault')) return `<h3>IT password vault</h3><p class="small">IT staff only. Copy a password when you need it; never send it by chat or email.</p>${table(['Entry', 'User name', 'Password'], [['Branch routers, switches and access points (admin web UI / ssh)', 'admin / it.tech', 'K@rak-Net-2026!'], ['KH-FW01 perimeter firewall web UI', 'admin', env.pfw && env.pfw.admin ? env.pfw.admin.pw : 'Fw!Admin#2026']].map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td><code>${esc(r[2])}</code></td></tr>`))}`;
    return null;
  }
};
})();
