/* Branchline Help Desk: infrastructure behind the newer tickets.
   - Ubuntu servers at head office: HQ-MON01 (Prometheus + Grafana), HQ-VPN01 (OpenVPN), HQ-WEB01 (nginx + reports app)
   - Monitoring: what Prometheus can scrape is worked out from the real state (exporter running, ufw, prometheus.yml)
   - OpenVPN: easy-rsa PKI, server.conf, CRL, client profiles, and a VPN client on laptops that works from home
   - KH-FW01 perimeter firewall: ordered rules, port forwards (NAT), aliases, logs, and "Apply changes" like a real firewall
   - Windows secure remote access: Remote Desktop on/off, NLA, Remote Desktop Users, firewall rule scope by IP/port/protocol
   Every check reads state, so any correct fix works, whichever tool you use. */
(function () {
'use strict';
const S = window.SIM, lc = S.lc, E = S.E;
const K = 1024, M = K * K, G = M * K;
const ipNum = ip => String(ip).split('.').reduce((a, b) => a * 256 + (+b || 0), 0);
S.inCidr = function (ip, spec, local) {
  if (!ip) return false; const list = String(spec == null ? 'Any' : spec).split(/\s*,\s*/).filter(Boolean);
  return list.some(x => {
    const t = lc(x); if (t === 'any' || t === '*' || t === '0.0.0.0/0') return true;
    if (t === 'localsubnet') return local && ip.split('.').slice(0, 3).join('.') === local.split('.').slice(0, 3).join('.');
    if (t.includes('-')) { const [a, b] = t.split('-'); return ipNum(ip) >= ipNum(a) && ipNum(ip) <= ipNum(b); }
    const [net, bits] = t.split('/'); if (!S.isIp(net)) return false; const n = bits === undefined ? 32 : +bits;
    const mask = n === 0 ? 0 : (~0 << (32 - n)) >>> 0; return ((ipNum(ip) & mask) >>> 0) === ((ipNum(net) & mask) >>> 0);
  });
};
const tbl = (h, rows) => { const w = h.map((x, i) => Math.max(String(x).length, ...rows.map(r => String(r[i] == null ? '' : r[i]).length))); const f = r => r.map((x, i) => String(x == null ? '' : x).padEnd(w[i])).join(' ').trimEnd(); return '\n' + f(h) + '\n' + f(w.map(n => '-'.repeat(n))) + '\n' + rows.map(f).join('\n') + '\n'; };
S.tbl = S.tbl || tbl;

/* ---------- GUI-only steps used by the self-test: '@op args' ---------- */
S.guiOps = S.guiOps || {};
const origGui = S.gui;
S.kvParse = line => { const a = {}; String(line).trim().split(/\s+(?=[\w.]+=)/).slice(1).forEach(x => { const i = x.indexOf('='); if (i > 0) a[x.slice(0, i)] = x.slice(i + 1).replace(/^"|"$/g, ''); }); return a; };
S.gui = function (env, line) { const t = S.tokenize(line); if (S.guiOps[t[0]]) return S.guiOps[t[0]](env, t.slice(1), line); return origGui(env, line); };

/* ---------- Linux service start checks ---------- */
S.lxChecks = S.lxChecks || {};
S.lxCheck = (env, L, name) => { const f = S.lxChecks[name]; return f ? f(env, L) : ''; };
S.lxNet = (env, L, target) => { if (L.noNet) return false; if (S.cloudNet && L.cloud) return S.cloudNet(env, L, target); return true; };

/* ---------- the head office Ubuntu servers ---------- */
const PROM = ips => 'global:\n  scrape_interval: 15s\n  evaluation_interval: 15s\n\nscrape_configs:\n  - job_name: "prometheus"\n    static_configs:\n      - targets: ["localhost:9090"]\n\n  - job_name: "node"\n    static_configs:\n      - targets: [' + ips.map(x => '"' + x + ':9100"').join(', ') + ']\n\n  - job_name: "windows"\n    static_configs:\n      - targets: ["10.0.0.10:9182", "10.0.0.11:9182", "10.0.0.30:9182"]\n';
S.PROM = PROM;
const SERVERCONF = 'port 1194\nproto udp\ndev tun\nca /etc/openvpn/server/ca.crt\ncert /etc/openvpn/server/server.crt\nkey /etc/openvpn/server/server.key\ndh none\ntls-crypt /etc/openvpn/server/tc.key\nserver 10.8.0.0 255.255.255.0\ntopology subnet\nifconfig-pool-persist /var/log/openvpn/ipp.txt\npush "route 10.0.0.0 255.255.255.0"\npush "dhcp-option DNS 10.0.0.10"\npush "dhcp-option DOMAIN karakhouse.local"\nkeepalive 10 120\ncipher AES-256-GCM\nauth SHA256\nuser nobody\ngroup nogroup\npersist-key\npersist-tun\nstatus /var/log/openvpn/openvpn-status.log\nverb 3\ncrl-verify /etc/openvpn/server/crl.pem\n';
S.SERVERCONF = SERVERCONF;
function exporter(L) { L.services['prometheus-node-exporter'] = { desc: 'Prometheus exporter for machine metrics', active: true, enabled: true, port: 9100 }; L.procs.push(['prometheus', 880, '/usr/bin/prometheus-node-exporter']); L.users.prometheus = { uid: 112, gid: 118, shell: '/usr/sbin/nologin', home: '/var/lib/prometheus', locked: false, pwSet: false, gecos: '' }; L.groups.prometheus = { gid: 118, members: [] }; }
const baseNew = S.newEnv;
S.newEnv = function () {
  const env = baseNew.apply(this, arguments);
  /* HQ-MON01: Prometheus + Grafana */
  const mon = S.linuxHost(env, { name: 'HQ-MON01', ip: '10.0.0.61', ports: [3000, 9090, 9100], cpu: 4, mem: { total: 8 * G, used: 3.1 * G } }); exporter(mon);
  mon.services.prometheus = { desc: 'Monitoring system and time series database', active: true, enabled: true, port: 9090 };
  mon.services['grafana-server'] = { desc: 'Grafana instance', active: true, enabled: true, port: 3000 };
  mon.users.grafana = { uid: 113, gid: 119, shell: '/bin/false', home: '/usr/share/grafana', locked: false, pwSet: false, gecos: '' }; mon.groups.grafana = { gid: 119, members: [] };
  S.lxFile(mon, '/etc/prometheus/prometheus.yml', PROM(['localhost', '10.0.0.62', '10.0.0.63']));
  S.lxFile(mon, '/etc/grafana/grafana.ini', '[server]\nhttp_port = 3000\ndomain = hq-mon01.karakhouse.local\n\n[security]\nadmin_user = admin\n\n[smtp]\nenabled = true\nhost = mail.karakhouse.local:25\nfrom_address = grafana@karakhouse.example\n', { owner: 'root', mode: '640' });
  S.lxFile(mon, '/var/lib/grafana/grafana.db', '', { size: 38 * M, owner: 'grafana', mode: '640' }); mon.fs['/var/lib/grafana'].owner = 'grafana';
  S.lxFile(mon, '/var/log/grafana/grafana.log', 'logger=server t=2026-12-05T08:00:11 level=info msg="HTTP Server Listen" address=[::]:3000 protocol=http\n', { size: 12 * M, owner: 'grafana' });
  mon.procs.push(['grafana', 931, '/usr/share/grafana/bin/grafana server --config=/etc/grafana/grafana.ini'], ['prometheus', 905, '/usr/bin/prometheus --config.file=/etc/prometheus/prometheus.yml']);
  mon.journal['grafana-server'] = ['Dec 05 08:00:11 hq-mon01 grafana[931]: logger=server level=info msg="HTTP Server Listen" address=[::]:3000'];
  /* HQ-VPN01: OpenVPN */
  const vpn = S.linuxHost(env, { name: 'HQ-VPN01', ip: '10.0.0.62', ports: [1194, 9100] }); exporter(vpn);
  vpn.services['openvpn-server@server'] = { desc: 'OpenVPN service for server', active: true, enabled: true, port: 1194 };
  ['ca.crt', 'server.crt', 'server.key', 'tc.key'].forEach(f => S.lxFile(vpn, '/etc/openvpn/server/' + f, '-----BEGIN ' + (/key/.test(f) ? 'PRIVATE KEY' : 'CERTIFICATE') + '-----\n(…)\n', { mode: /key/.test(f) ? '600' : '644' }));
  S.lxFile(vpn, '/etc/openvpn/server/server.conf', SERVERCONF);
  S.lxFile(vpn, '/var/log/openvpn/openvpn-status.log', '', { size: 2 * K }); S.lxFile(vpn, '/var/log/openvpn/ipp.txt', '');
  vpn.pki = { certs: {}, serial: 0x1A, crl: [] };
  ['server', 'kmirza', 'utahir', 'arafiq', 'srehman', 'nqureshi', 'it.tech'].forEach(n => S.pkiIssue(vpn, n, n === 'server' ? '2028-03-01' : '2027-06-30'));
  S.pkiGenCrl(vpn); vpn.fs['/etc/openvpn/server/crl.pem'] = Object.assign({}, vpn.fs['/etc/openvpn/easy-rsa/pki/crl.pem']);
  S.lxFile(vpn, '/etc/openvpn/easy-rsa/easyrsa', '#!/bin/sh\n# Easy-RSA 3.1\n', { mode: '755', builtin: 'easyrsa' });
  S.lxFile(vpn, '/etc/openvpn/easy-rsa/vars', 'set_var EASYRSA_REQ_ORG "Karak House"\nset_var EASYRSA_CERT_EXPIRE 825\nset_var EASYRSA_CRL_DAYS 180\n');
  S.lxFile(vpn, '/usr/local/bin/make-ovpn.sh', '#!/bin/bash\n# make-ovpn.sh <name>: builds ~/clients/<name>.ovpn from the client template, the CA,\n# the client certificate and key from easy-rsa, and the tls-crypt key.\nset -e\nNAME=$1\n', { mode: '755', builtin: 'makeovpn' });
  S.lxFile(vpn, '/etc/openvpn/client-template.txt', 'client\ndev tun\nproto udp\nremote vpn.karakhouse.example 1194\nresolv-retry infinite\nnobind\npersist-key\npersist-tun\nremote-cert-tls server\ncipher AES-256-GCM\nauth SHA256\nverb 3\n');
  vpn.fs['/home/it.tech/clients'] = { t: 'd', mode: '755', owner: 'it.tech' };
  vpn.journal['openvpn-server@server'] = ['Dec 05 08:00:12 hq-vpn01 openvpn[702]: Initialization Sequence Completed'];
  /* HQ-WEB01: intranet reports */
  const web = S.linuxHost(env, { name: 'HQ-WEB01', ip: '10.0.0.63', ports: [80, 443, 9100] }); exporter(web);
  web.services.nginx = { desc: 'A high performance web server and a reverse proxy server', active: true, enabled: true, port: 80 };
  web.services.khreports = { desc: 'KH Reports web app (gunicorn)', active: true, enabled: true, port: 8080 };
  web.groups['www-data'].members.push('deploy'); web.users.deploy = { uid: 1001, gid: 1001, shell: '/bin/bash', home: '/home/deploy', locked: false, pwSet: true, gecos: 'CI deploy' }; web.groups.deploy = { gid: 1001, members: [] }; web.fs['/home/deploy'] = { t: 'd', mode: '750', owner: 'deploy' };
  S.lxFile(web, '/var/www/reports/index.html', '<h1>KH Reports</h1>', { size: 220 * K }); S.lxFile(web, '/opt/khreports/app.py', 'from flask import Flask\n', { size: 48 * K });
  S.lxFile(web, '/var/log/nginx/access.log', '10.20.1.31 - - [05/Dec/2026:10:12:40 +0500] "GET /reports/daily HTTP/1.1" 200 5120\n', { size: 64 * M, owner: 'www-data' });
  S.lxFile(web, '/var/log/nginx/error.log', '', { size: 3 * M, owner: 'www-data' });
  S.lxFile(web, '/etc/logrotate.d/nginx', '/var/log/nginx/*.log {\n\tdaily\n\tmissingok\n\trotate 14\n\tcompress\n\tdelaycompress\n\tnotifempty\n\tcreate 0640 www-data adm\n\tsharedscripts\n\tpostrotate\n\t\tinvoke-rc.d nginx rotate >/dev/null 2>&1\n\tendscript\n}\n');
  env.ad.computers['hq-web01'] = env.ad.computers['hq-web01'] || { name: 'HQ-WEB01', ou: S.ou('Servers', 'HQ'), os: 'Ubuntu 22.04 LTS', enabled: true, lastLogon: '05/12/2026 06:00', desc: 'Intranet reports web server (nginx)' };
  /* Grafana content */
  env.graf = { datasources: [{ name: 'Prometheus', type: 'prometheus', url: 'http://localhost:9090', def: true }], folders: ['General', 'Infrastructure'],
    dashboards: [{ uid: 'node-ovw', title: 'Linux servers overview', folder: 'Infrastructure', panels: [{ title: 'CPU busy', metric: 'cpu', type: 'timeseries', unit: 'percent', warn: 70, crit: 90, hosts: 'linux' }, { title: 'Root disk used', metric: 'disk', type: 'gauge', unit: 'percent', warn: 80, crit: 90, hosts: 'linux' }] }],
    rules: [{ name: 'Target down', metric: 'up', op: '<', value: 1, for: '2m', hosts: 'all', contact: 'IT Support email', severity: 'critical', paused: false }],
    contacts: [{ name: 'IT Support email', type: 'Email', to: 'itsupport@karakhouse.example' }], policy: 'IT Support email', silences: [], users: [{ login: 'admin', role: 'Admin' }, { login: 'it.tech', role: 'Editor' }] };
  /* Perimeter firewall */
  S.addHost(env, { ip: '10.0.0.2', name: 'KH-FW01', ports: [443, 22], fw: true });
  env.pfw = { name: 'KH-FW01', model: 'KH-Edge 4100 (simulated)', wan: '203.0.113.10', wan2: '198.51.100.22', pending: false, saved: true, admin: { user: 'admin', pw: 'Fw!Admin#2026' },
    aliases: { HQ_LAN: '10.0.0.0/24', BRANCH_NETS: '10.10.0.0/16,10.20.0.0/16,10.30.0.0/16,10.40.0.0/16,10.50.0.0/16,10.60.0.0/16', VPN_CLIENTS: '10.8.0.0/24', SUPPLIER_PORTAL: '203.0.113.80', FBR_GATEWAY: '198.51.100.40' },
    rules: [], nat: [], logs: [], snapshots: [] };
  const R = (iface, name, src, dst, port, proto, action, extra) => env.pfw.rules.push(Object.assign({ id: 'r' + (env.pfw.rules.length + 1), iface, name, src, dst, port, proto, action, enabled: true, log: false, hits: 0 }, extra || {}));
  R('WAN', 'Allow OpenVPN to HQ-VPN01', 'any', '10.0.0.62', '1194', 'UDP', 'pass', { log: true });
  R('WAN', 'Allow HTTPS to HQ-WEB01 (supplier portal)', 'any', '10.0.0.63', '443', 'TCP', 'pass');
  R('WAN', 'Default deny (inbound)', 'any', 'any', 'any', 'any', 'block', { log: true, locked: true });
  R('LAN', 'Branches to HQ servers', 'BRANCH_NETS', 'HQ_LAN', 'any', 'any', 'pass');
  R('LAN', 'VPN clients to HQ servers', 'VPN_CLIENTS', 'HQ_LAN', 'any', 'any', 'pass');
  R('LAN', 'HQ LAN to internet', 'HQ_LAN', 'any', 'any', 'any', 'pass');
  R('LAN', 'Branch tills to FBR gateway', 'BRANCH_NETS', 'FBR_GATEWAY', '443', 'TCP', 'pass');
  R('LAN', 'Branches to internet', 'BRANCH_NETS', 'any', '80,443', 'TCP', 'pass');
  R('LAN', 'Default deny (internal)', 'any', 'any', 'any', 'any', 'block', { log: true, locked: true });
  env.pfw.nat.push({ id: 'n1', name: 'OpenVPN', proto: 'UDP', ext: '1194', int: '10.0.0.62', intPort: '1194', enabled: true }, { id: 'n2', name: 'Supplier portal', proto: 'TCP', ext: '443', int: '10.0.0.63', intPort: '443', enabled: true });
  env.publicDns['vpn.karakhouse.example'] = '203.0.113.10'; env.publicDns['portal.karakhouse.example'] = '203.0.113.10';
  return env;
};

/* ---------- monitoring: what Prometheus can scrape, and the values Grafana shows ---------- */
S.monTargets = function (env) {
  const mon = env.linux['HQ-MON01']; const y = (mon.fs['/etc/prometheus/prometheus.yml'] || {}).c || '';
  const out = []; const re = /"([\w.-]+):(\d+)"/g; let m; while ((m = re.exec(y))) out.push({ addr: m[1], port: +m[2] });
  return out;
};
S.promOk = env => { const mon = env.linux['HQ-MON01']; return mon.services.prometheus.active; };
S.scrape = function (env, addr, port) {
  const mon = env.linux['HQ-MON01']; const ip = addr === 'localhost' ? mon.ip : addr; const h = env.hosts[ip];
  if (!h || !h.up) return { up: 0, err: 'Get "http://' + addr + ':' + port + '/metrics": dial tcp ' + ip + ':' + port + ': connect: no route to host' };
  if (h.linux) {
    const L = env.linux[h.linux]; const svc = port === 9100 ? L.services['prometheus-node-exporter'] : port === 9090 ? L.services.prometheus : null;
    if (!svc || !svc.active) return { up: 0, err: 'Get "http://' + addr + ':' + port + '/metrics": dial tcp ' + ip + ':' + port + ': connect: connection refused' };
    if (L.ufw.on && ip !== mon.ip && !L.ufw.rules.some(r => r.action === 'allow' && String(r.to).split('/')[0] === String(port) && (r.from === 'Anywhere' || S.inCidr(mon.ip, r.from)))) return { up: 0, err: 'Get "http://' + addr + ':' + port + '/metrics": context deadline exceeded (timeout: the server firewall is dropping the scrape)' };
    return { up: 1 };
  }
  const m = Object.values(env.machines).find(x => x.ip === ip);
  if (m && port === 9182 && m.services.windows_exporter && m.services.windows_exporter.status !== 'Running') return { up: 0, err: 'connection refused' };
  return { up: 1 };
};
S.hostMetrics = function (env, ip) {
  const h = env.hosts[ip]; if (!h) return null;
  if (h.linux) { const L = env.linux[h.linux]; const d = S.linuxDisk(L); return { name: L.name, cpu: L.cpuPct || 6 + L.name.length % 9, mem: Math.round(L.mem.used / L.mem.total * 100), disk: d.pct, load: L.load }; }
  const m = Object.values(env.machines).find(x => x.ip === ip); const mx = (m && m.metrics) || {};
  return { name: m ? m.name : h.name, cpu: mx.cpu != null ? mx.cpu : 8 + (ip.length * 7) % 30, mem: mx.mem != null ? mx.mem : 41 + (ip.length * 5) % 30, disk: mx.disk != null ? mx.disk : 38 + (ip.length * 11) % 30 };
};
S.monSeries = function (env) {
  return S.monTargets(env).filter(t => t.port !== 9090).map(t => { const ip = t.addr === 'localhost' ? '10.0.0.61' : t.addr; const sc = S.scrape(env, t.addr, t.port); const mx = S.hostMetrics(env, ip) || { name: ip }; return Object.assign({ ip, port: t.port, job: t.port === 9182 ? 'windows' : 'node', linux: !!(env.hosts[ip] || {}).linux }, mx, sc); });
};
const opOk = (v, op, x) => op === '>' ? v > x : op === '<' ? v < x : op === '>=' ? v >= x : v <= x;
S.alertStates = function (env) {
  const g = env.graf, series = S.promOk(env) ? S.monSeries(env) : [];
  return g.rules.map(r => {
    const hits = series.filter(s => r.hosts === 'all' || (r.hosts === 'linux' && s.linux) || r.hosts === s.name || r.hosts === s.ip).filter(s => r.metric === 'up' ? opOk(s.up, r.op, r.value) : s.up && opOk(s[r.metric], r.op, r.value));
    const sil = g.silences.some(x => x.rule === r.name);
    return { rule: r, state: r.paused ? 'Paused' : hits.length ? (sil ? 'Silenced' : 'Firing') : 'Normal', hosts: hits.map(s => s.name + (r.metric === 'up' ? '' : ' (' + s[r.metric] + '%)')) };
  });
};
S.grafUp = function (env) { const L = env.linux['HQ-MON01']; return L.services['grafana-server'].active && env.hosts['10.0.0.61'].up; };
S.lxChecks['grafana-server'] = (env, L) => {
  const db = L.fs['/var/lib/grafana/grafana.db'], dir = L.fs['/var/lib/grafana'];
  if (!dir || dir.owner !== 'grafana' || (db && db.owner !== 'grafana')) return 'logger=sqlstore level=error msg="failed to open database" error="unable to open database file: permission denied" path=/var/lib/grafana/grafana.db\nlogger=server level=error msg="Server shutdown" error="*sqlstore.SQLStore run error: unable to open database file: permission denied"\ngrafana-server.service: Main process exited, code=exited, status=1/FAILURE';
  const ini = (L.fs['/etc/grafana/grafana.ini'] || {}).c || ''; const p = +((/http_port\s*=\s*(\d+)/.exec(ini) || [])[1] || 3000);
  const clash = Object.keys(L.services).find(n => n !== 'grafana-server' && L.services[n].active && L.services[n].port === p);
  if (clash) return 'logger=server level=error msg="Stopped background service" error="listen tcp :' + p + ': bind: address already in use"';
  L.services['grafana-server'].port = p; return '';
};
S.lxChecks.prometheus = (env, L) => { const y = (L.fs['/etc/prometheus/prometheus.yml'] || {}).c || ''; if (!/scrape_configs:/.test(y) || (y.match(/\[/g) || []).length !== (y.match(/\]/g) || []).length || /\t/.test(y)) return 'level=error msg="Error loading config (--config.file=/etc/prometheus/prometheus.yml)" err="parsing YAML file /etc/prometheus/prometheus.yml: yaml: line ' + (y.split('\n').findIndex(l => /\t|\[[^\]]*$/.test(l)) + 1 || 9) + ': did not find expected node content"'; return ''; };
S.lxChecks.nginx = (env, L) => { const c = (L.fs['/etc/nginx/sites-enabled/reports'] || {}).c; if (c && (c.match(/\{/g) || []).length !== (c.match(/\}/g) || []).length) return 'nginx: [emerg] unexpected end of file, expecting "}" in /etc/nginx/sites-enabled/reports'; return ''; };
S.lxChecks.khreports = (env, L) => { const d = S.linuxDisk(L); if (d.pct >= 100) return 'OSError: [Errno 28] No space left on device: \'/var/log/khreports/app.log\''; return ''; };
S.grafOp = function (env, op, a) {
  const g = env.graf; S.act(env, 'graf-' + op, 'HQ-MON01', a);
  if (op === 'dash') { if (g.dashboards.some(d => lc(d.title) === lc(a.title))) return 'A dashboard with the same name in the folder already exists'; g.dashboards.push({ uid: 'd' + (g.dashboards.length + 1), title: a.title, folder: a.folder || 'General', panels: [] }); return ''; }
  if (op === 'panel') { const d = g.dashboards.find(x => x.uid === a.uid || lc(x.title) === lc(a.dash)); if (!d) return 'Dashboard not found'; d.panels.push({ title: a.title, metric: a.metric, type: a.type || 'timeseries', unit: 'percent', warn: +a.warn || 80, crit: +a.crit || 90, hosts: a.hosts || 'all' }); return ''; }
  if (op === 'delpanel') { const d = g.dashboards.find(x => x.uid === a.uid); d.panels.splice(+a.i, 1); return ''; }
  if (op === 'rule') { if (!a.name) return 'Name is required'; if (!g.contacts.some(c => c.name === a.contact)) return 'Choose a contact point'; const r = { name: a.name, metric: a.metric, op: a.op || '>', value: +a.value, for: a.for || '5m', hosts: a.hosts || 'all', contact: a.contact, severity: a.severity || 'warning', paused: false }; const i = g.rules.findIndex(x => lc(x.name) === lc(a.name)); if (i >= 0) g.rules[i] = r; else g.rules.push(r); return ''; }
  if (op === 'delrule') { g.rules = g.rules.filter(r => r.name !== a.name); return ''; }
  if (op === 'pause') { const r = g.rules.find(x => x.name === a.name); r.paused = !r.paused; return ''; }
  if (op === 'contact') { if (!/^[^@\s]+@[^@\s]+\.[a-z]+$/i.test(a.to || '')) return 'Invalid email address'; const c = g.contacts.find(x => x.name === a.name); if (c) c.to = a.to; else g.contacts.push({ name: a.name, type: 'Email', to: a.to }); return ''; }
  if (op === 'silence') { g.silences.push({ rule: a.rule, until: a.until || '2h', by: 'it.tech', comment: a.comment || '' }); return ''; }
  if (op === 'unsilence') { g.silences = g.silences.filter(x => x.rule !== a.rule); return ''; }
  return 'unknown';
};
S.guiOps.graf = (env, t, line) => S.grafOp(env, t[0], S.kvParse(line.replace(/^\s*graf\s+/, '')));

/* ---------- OpenVPN: easy-rsa PKI, profiles, connecting from home ---------- */
const pkiDir = '/etc/openvpn/easy-rsa/pki';
S.pkiIssue = function (L, cn, exp) { L.pki.serial++; const serial = L.pki.serial.toString(16).toUpperCase().padStart(4, '0'); L.pki.certs[cn] = { serial, status: 'V', exp: exp || '2029-03-06', issued: '2026-12-05' }; S.lxFile(L, pkiDir + '/issued/' + cn + '.crt', 'Certificate:\n    Serial Number: ' + serial + '\n    Subject: CN=' + cn + '\n    Not After : ' + (exp || '2029-03-06') + '\n'); if (cn !== 'server') S.lxFile(L, pkiDir + '/private/' + cn + '.key', '-----BEGIN PRIVATE KEY-----\n(…)\n', { mode: '600' }); pkiIndex(L); return L.pki.certs[cn]; };
function pkiIndex(L) { S.lxFile(L, pkiDir + '/index.txt', Object.keys(L.pki.certs).map(n => { const c = L.pki.certs[n]; return c.status + '\t' + c.exp.replace(/-/g, '').slice(2) + '000000Z\t' + (c.status === 'R' ? c.revoked.replace(/-/g, '').slice(2) + '000000Z' : '') + '\t' + c.serial + '\tunknown\t/CN=' + n; }).join('\n') + '\n'); }
S.pkiGenCrl = function (L) { const rev = Object.keys(L.pki.certs).filter(n => L.pki.certs[n].status === 'R'); L.pki.crl = rev.map(n => L.pki.certs[n].serial); S.lxFile(L, pkiDir + '/crl.pem', '-----BEGIN X509 CRL-----\n# Revoked serials: ' + (L.pki.crl.join(' ') || '(none)') + '\n# Next update: 2027-06-03\n-----END X509 CRL-----\n'); };
const crlSerials = txt => ((/Revoked serials: ([^\n]*)/.exec(txt || '') || [])[1] || '').split(/\s+/).filter(x => /^[0-9A-F]{4}$/.test(x));
S.reg = S.reg || S.reg;
const sh = n => S.lxShell && S.lxShell[n];
S.lxBuiltins = S.lxBuiltins || {};
S.lxBuiltins.easyrsa = (c) => {
  const L = c.L; if (!L.pki) return E('easyrsa: no PKI here');
  if (!c.st.root) return E('Easy-RSA error:\n\nThe PKI directory is owned by root. Run easyrsa with sudo.');
  const [verb, name] = c.args;
  if (!verb || verb === 'help') return 'Easy-RSA 3.1 usage: easyrsa build-client-full <name> nopass | revoke <name> | gen-crl | show-cert <name> | renew <name> | show-crl';
  if (verb === 'build-client-full') { if (!name) return E('Easy-RSA error: Missing name'); if (L.pki.certs[name] && L.pki.certs[name].status === 'V') return E('Easy-RSA error:\n\nRequest file already exists. Aborting build to avoid overwriting this file.\n  * ' + pkiDir + '/reqs/' + name + '.req'); S.pkiIssue(L, name); S.act(c.env, 'vpn-issue', L.name, { cn: name }); return 'Using SSL: openssl OpenSSL 3.0.2\n-----\nCertificate created at:\n* ' + pkiDir + '/issued/' + name + '.crt\n\nInline file created:\n* ' + pkiDir + '/inline/' + name + '.inline'; }
  if (verb === 'revoke') { const x = L.pki.certs[name]; if (!x) return E('Easy-RSA error:\n\nUnable to revoke as no certificate was found. Certificate was expected at:\n* ' + pkiDir + '/issued/' + name + '.crt'); if (x.status === 'R') return E('Easy-RSA error: certificate already revoked'); x.status = 'R'; x.revoked = '2026-12-05'; pkiIndex(L); S.act(c.env, 'vpn-revoke', L.name, { cn: name }); return 'Please confirm you wish to revoke the certificate with the following subject:\n    subject=\n        commonName = ' + name + '\nType the word \'yes\' to continue: yes\n\nRevoking Certificate ' + x.serial + '.\nData Base Updated\n\nIMPORTANT!!!\nRevocation was successful. You must run gen-crl and upload a CRL to your\ninfrastructure in order to prevent the revoked cert from being accepted.'; }
  if (verb === 'gen-crl') { S.pkiGenCrl(L); S.act(c.env, 'vpn-crl', L.name); return 'An updated CRL has been created.\nCRL file: ' + pkiDir + '/crl.pem'; }
  if (verb === 'show-cert') { const x = L.pki.certs[name]; if (!x) return E('Easy-RSA error: No such certificate: ' + name); return 'Showing cert details for: \'' + name + '\'\n  Serial Number: ' + x.serial + '\n  Status: ' + (x.status === 'V' ? 'Valid' : 'Revoked ' + x.revoked) + '\n  Not After: ' + x.exp; }
  if (verb === 'show-crl') return 'Revoked serials in pki/crl.pem: ' + (L.pki.crl.join(' ') || '(none)');
  if (verb === 'renew') { const x = L.pki.certs[name]; if (!x) return E('Easy-RSA error: No such certificate: ' + name); x.exp = '2029-03-06'; x.serial = (++L.pki.serial).toString(16).toUpperCase().padStart(4, '0'); pkiIndex(L); S.act(c.env, 'vpn-renew', L.name, { cn: name }); return 'Renew was successful.\n* ' + pkiDir + '/issued/' + name + '.crt'; }
  return E('Easy-RSA error: Unknown command \'' + verb + '\'');
};
S.lxBuiltins.makeovpn = (c) => {
  const L = c.L, name = c.args[0]; if (!name) return E('usage: make-ovpn.sh <name>');
  if (!c.st.root) return E('cat: ' + pkiDir + '/private/' + name + '.key: Permission denied (run with sudo)');
  const x = L.pki.certs[name]; if (!x || !L.fs[pkiDir + '/issued/' + name + '.crt']) return E('cat: ' + pkiDir + '/issued/' + name + '.crt: No such file or directory');
  const tpl = (L.fs['/etc/openvpn/client-template.txt'] || {}).c || '';
  S.lxFile(L, '/home/it.tech/clients/' + name + '.ovpn', tpl + '<ca>\n(…)\n</ca>\n<cert>\n# CN=' + name + ' serial ' + x.serial + '\n</cert>\n<key>\n(…)\n</key>\n<tls-crypt>\n(…)\n</tls-crypt>\n', { owner: 'it.tech', mode: '600' });
  S.act(c.env, 'vpn-profile', L.name, { cn: name }); return 'Created /home/it.tech/clients/' + name + '.ovpn';
};
S.lxChecks['openvpn-server@server'] = (env, L) => {
  const c = (L.fs['/etc/openvpn/server/server.conf'] || {}).c || '';
  for (const k of ['ca', 'cert', 'key', 'tls-crypt', 'crl-verify']) { const p = (new RegExp('^' + k + '\\s+(\\S+)', 'm').exec(c) || [])[1]; if (p && !L.fs[p]) return 'Options error: --' + k + ' fails with \'' + p + '\': No such file or directory (errno=2)\nExiting due to fatal error'; }
  const bad = c.split('\n').find(l => l.trim() && !/^(#|;)/.test(l.trim()) && !/^(port|proto|dev|ca|cert|key|dh|tls-crypt|tls-auth|server|topology|ifconfig-pool-persist|push|keepalive|cipher|data-ciphers|auth|user|group|persist-key|persist-tun|status|verb|crl-verify|client-to-client|duplicate-cn|explicit-exit-notify|log-append|max-clients|client-config-dir|route|mute|compress|management)\b/.test(l.trim()));
  if (bad) return 'Options error: Unrecognized option or missing or extra parameter(s) in /etc/openvpn/server/server.conf:' + (c.split('\n').indexOf(bad) + 1) + ': ' + bad.trim().split(/\s+/)[0] + ' (2.5.9)';
  const pushes = c.match(/^push\s+.*$/gm) || []; if (pushes.some(p => (p.match(/"/g) || []).length !== 2)) return 'Options error: No closing quotation (") in /etc/openvpn/server/server.conf';
  L.vpnLoaded = c; return '';
};
S.vpnServer = env => env.linux['HQ-VPN01'];
S.vpnConf = env => { const L0 = S.vpnServer(env); const c = L0.vpnLoaded != null ? L0.vpnLoaded : (L0.fs['/etc/openvpn/server/server.conf'] || {}).c || ''; return { routes: (c.match(/^push\s+"route\s+([\d.]+)\s+([\d.]+)"/gm) || []).map(l => { const m = /route\s+([\d.]+)\s+([\d.]+)/.exec(l); return m[1] + '/' + (m[2].split('.').map(Number).reduce((a, b) => a + (b >>> 0).toString(2).split('1').length - 1, 0)); }), dns: ((/^push\s+"dhcp-option DNS\s+([\d.]+)"/m.exec(c)) || [])[1] || '', domain: ((/^push\s+"dhcp-option DOMAIN\s+(\S+)"/m.exec(c)) || [])[1] || '', crl: (/^crl-verify\s+(\S+)/m.exec(c) || [])[1] || '' }; };
/* Can this profile connect right now? Returns { ok, log[] } */
S.vpnTry = function (env, m, prof) {
  const log = []; const say = t => log.push(t);
  const remote = (/^remote\s+(\S+)\s+(\d+)/m.exec(prof.text) || []); const host = remote[1] || '', port = remote[2] || '1194';
  say('OpenVPN core 3.x · Connecting to [' + host + ']:' + port + ' (UDP)');
  if (m.offline) { say('Transport Error: DNS resolution failed for ' + host + ': no internet connection'); return { ok: false, log, why: 'no internet' }; }
  const pip = S.isIp(host) ? host : env.publicDns[lc(host)];
  if (!pip) { say('Transport Error: DNS resolution failed for ' + host + ': Host not found'); return { ok: false, log, why: 'dns' }; }
  say('Contacting ' + pip + ':' + port + ' via UDP');
  const inb = S.pfwInbound(env, pip, 'UDP', port);
  const L = S.vpnServer(env); const svc = L.services['openvpn-server@server'];
  if (!inb.ok || inb.ip !== L.ip || !svc.active || !env.hosts[L.ip].up) { say('TLS Error: TLS key negotiation failed to occur within 60 seconds (check your network connectivity)'); say('TLS Error: TLS handshake failed'); return { ok: false, log, why: inb.ok ? 'server' : inb.why }; }
  if (m.clockBad) { say('VERIFY ERROR: depth=0, error=certificate is not yet valid: CN=server'); return { ok: false, log, why: 'clock' }; }
  const cn = (/# CN=(\S+) serial (\w+)/.exec(prof.text) || []); const cert = L.pki.certs[cn[1]];
  if (!cert || cert.serial !== cn[2]) { say('TLS Error: client certificate not issued by this server\'s CA (unknown serial)'); say('AUTH_FAILED'); return { ok: false, log, why: 'cert' }; }
  if (cert.exp < '2026-12-05') { say('VERIFY ERROR: depth=0, error=certificate has expired: CN=' + cn[1]); say('TLS Error: TLS handshake failed'); return { ok: false, log, why: 'expired' }; }
  const conf = S.vpnConf(env);
  if (conf.crl) { const crl = (L.fs[conf.crl] || {}).c || ''; if (crlSerials(crl).includes(cert.serial)) { say('VERIFY ERROR: depth=0, error=certificate revoked: CN=' + cn[1]); say('TLS Error: TLS handshake failed'); return { ok: false, log, why: 'revoked' }; } }
  say('Peer Connection Initiated with [AF_INET]' + pip + ':' + port);
  say('PUSH: Received control message: \'PUSH_REPLY,' + conf.routes.map(r => 'route ' + r).join(',') + (conf.dns ? ',dhcp-option DNS ' + conf.dns : '') + (conf.domain ? ',dhcp-option DOMAIN ' + conf.domain : '') + ',ifconfig 10.8.0.' + (6 + Object.keys(L.pki.certs).indexOf(cn[1])) + ' 255.255.255.0\'');
  say('Connected. Tunnel IP 10.8.0.' + (6 + Object.keys(L.pki.certs).indexOf(cn[1])));
  return { ok: true, log, cn: cn[1], routes: conf.routes, dns: conf.dns, domain: conf.domain, tip: '10.8.0.' + (6 + Object.keys(L.pki.certs).indexOf(cn[1])) };
};
S.vpnConnect = function (env, m, name) {
  const v = m.vpn; const prof = v.profiles.find(p => p.name === name) || v.profiles[0]; if (!prof) return 'No profile imported';
  const r = S.vpnTry(env, m, prof); v.log = r.log; v.conn = r.ok ? { profile: prof.name, cn: r.cn, routes: r.routes, dns: r.dns, domain: r.domain, tip: r.tip } : null; v.lastWhy = r.why || '';
  S.act(env, 'vpn-connect', m.name, { ok: r.ok, why: r.why }); return r.ok ? '' : r.log[r.log.length - 1];
};
S.vpnDisconnect = (env, m) => { m.vpn.conn = null; m.vpn.log.push('Disconnected.'); };
/* a laptop at home: reaches head office only through the tunnel, and only the pushed routes */
const baseReach = S.reach;
S.reach = function (env, m, ip) {
  if (m && m.offsite) {
    if (ip === '127.0.0.1' || ip === m.ip) return { ok: true, local: true };
    if (/^(10|172\.(1[6-9]|2\d|3[01])|192\.168)\./.test(ip)) { const c = m.vpn && m.vpn.conn; if (!c) return { ok: false, r: 'gw' }; if (!c.routes.some(r => S.inCidr(ip, r))) return { ok: false, r: 'gw' }; const h = env.hosts[ip]; if (!h || !h.up) return { ok: false, r: 'down' }; return { ok: true, same: false, h }; }
    return { ok: true, same: false, h: env.hosts[ip] || { up: true, ports: [80, 443] } };
  }
  return baseReach(env, m, ip);
};
const baseResolve = S.resolve;
S.resolve = function (env, m, name, opts) {
  if (m && m.offsite && !S.isIp(name)) {
    const n = lc(name).replace(/\.$/, ''); const c = m.vpn && m.vpn.conn;
    const internal = n.endsWith('.local') || !n.includes('.');
    if (internal) { if (!c || !c.dns) return { ok: false, r: 'nx' }; const f = n.includes('.') ? n : n + '.' + (c.domain || 'nodomain'); const ip = env.dns[f]; return ip ? { ok: true, ip } : { ok: false, r: 'nx' }; }
    const ip = env.publicDns[n]; return ip ? { ok: true, ip } : { ok: false, r: 'nx' };
  }
  return baseResolve(env, m, name, opts);
};
S.vpnLaptop = function (env, sam, opt) {
  const u = env.ad.users[sam]; const name = (opt && opt.pc) || ('LT-' + sam.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8));
  const m = S.addMachine(env, { name, ip: '192.168.1.' + (20 + Object.keys(env.machines).length % 200), gw: '192.168.1.1', dns: ['192.168.1.1'], dhcp: true, user: sam, ou: S.ou('Computers', 'HQ'), offsite: true });
  m.vpn = { profiles: [], conn: null, log: [] };
  if (!opt || opt.profile !== false) m.vpn.profiles.push({ name: 'Karak House VPN', text: S.ovpnFor(env, sam, opt && opt.remote) });
  m.files['C:\\Users\\' + sam + '\\Documents\\readme-vpn.txt'] = 'To work from home: open the VPN client and click Connect. Help: ext. 1100.';
  env.ad.computers[lc(name)] = { name, ou: S.ou('Computers', 'HQ'), os: m.os, enabled: true, lastLogon: '04/12/2026 21:10', desc: (u ? u.name : sam) + "'s laptop (works from home)" };
  return m;
};
S.ovpnFor = function (env, cn, remote) { const L = S.vpnServer(env); const x = L.pki.certs[cn]; const tpl = (L.fs['/etc/openvpn/client-template.txt'] || {}).c || ''; return (remote ? tpl.replace(/^remote .*$/m, 'remote ' + remote) : tpl) + '<ca>\n(…)\n</ca>\n<cert>\n# CN=' + cn + ' serial ' + (x ? x.serial : '0000') + '\n</cert>\n<key>\n(…)\n</key>\n<tls-crypt>\n(…)\n</tls-crypt>\n'; };
/* a profile the user receives: IT builds it on HQ-VPN01 then it is sent to the user's laptop */
S.vpnImport = function (env, m, cn) { const L = S.vpnServer(env); const f = L.fs['/home/it.tech/clients/' + cn + '.ovpn']; if (!f) return 'There is no ' + cn + '.ovpn in the IT share (HQ-VPN01:~/clients). Build it first with make-ovpn.sh.'; m.vpn.profiles = m.vpn.profiles.filter(p => p.name !== 'Karak House VPN'); m.vpn.profiles.push({ name: 'Karak House VPN', text: f.c }); S.act(env, 'vpn-import', m.name, { cn }); return ''; };
S.guiOps.vpnimport = (env, t) => S.vpnImport(env, env.machines[t[0]], t[1]);
S.guiOps.vpnconnect = (env, t) => S.vpnConnect(env, env.machines[t[0]]);
S.guiOps.vpnedit = (env, t, line) => { const m = env.machines[t[0]]; const p = m.vpn.profiles[0]; p.text = p.text.replace(/^remote .*$/m, 'remote ' + t[1] + ' ' + (t[2] || '1194')); S.act(env, 'vpn-edit', m.name); return ''; };

/* ---------- KH-FW01 perimeter firewall ---------- */
const expandAlias = (env, x) => { const a = env.pfw.aliases[x]; return a || x; };
const portIn = (p, spec) => { if (!spec || lc(spec) === 'any') return true; return String(spec).split(',').some(s => { s = s.trim(); if (s.includes('-')) { const [a, b] = s.split('-').map(Number); return +p >= a && +p <= b; } return +s === +p; }); };
const protoIn = (p, spec) => !spec || lc(spec) === 'any' || lc(spec) === lc(p) || (lc(spec) === 'tcp/udp' && /tcp|udp/i.test(p));
S.pfwMatch = function (env, iface, src, dst, proto, port) {
  const live = env.pfw.live || env.pfw.rules;
  for (const r of live) {
    if (!r.enabled || r.iface !== iface) continue;
    if (!S.inCidr(src, lc(r.src) === 'any' ? 'any' : expandAlias(env, r.src))) continue;
    if (!S.inCidr(dst, lc(r.dst) === 'any' ? 'any' : expandAlias(env, r.dst))) continue;
    if (!protoIn(proto, r.proto) || !portIn(port, r.port)) continue;
    return r;
  }
  return null;
};
/* traffic from the internet to our public IP: NAT then WAN rules (on the translated address, as real firewalls do) */
S.pfwInbound = function (env, pubIp, proto, port, src) {
  const f = env.pfw; src = src || '198.51.100.77';
  if (pubIp !== f.wan) return { ok: false, why: 'not our address' };
  const nat = (f.liveNat || f.nat).find(n => n.enabled && protoIn(proto, n.proto) && portIn(port, n.ext));
  if (!nat) return { ok: false, why: 'no port forward' };
  const r = S.pfwMatch(env, 'WAN', src, nat.int, proto, nat.intPort);
  if (!r || r.action !== 'pass') return { ok: false, why: 'blocked by ' + (r ? r.name : 'default'), rule: r };
  r.hits++; return { ok: true, ip: nat.int, port: nat.intPort, rule: r };
};
S.pfwInternal = function (env, src, dst, proto, port) { const r = S.pfwMatch(env, 'LAN', src, dst, proto, port); return { ok: !!r && r.action === 'pass', rule: r }; };
/* changes go to a pending copy; nothing takes effect until Apply changes, like a real firewall */
S.pfwOp = function (env, op, a) {
  const f = env.pfw; if (!f.live) { f.live = JSON.parse(JSON.stringify(f.rules)); f.liveNat = JSON.parse(JSON.stringify(f.nat)); }
  const find = id => f.rules.find(r => r.id === id || r.name === id);
  S.act(env, 'pfw-' + op, f.name, a);
  if (op === 'apply') { f.live = JSON.parse(JSON.stringify(f.rules)); f.liveNat = JSON.parse(JSON.stringify(f.nat)); f.pending = false; return ''; }
  if (op === 'save') { if (f.pending) return 'Apply the pending changes first.'; f.saved = true; f.snapshots.push({ at: '05/12/2026 ' + (10 + (env.tick % 8)) + ':' + String(env.tick % 60).padStart(2, '0'), by: 'it.tech', note: a.note || 'Saved from web UI' }); return ''; }
  const touch = () => { f.pending = true; f.saved = false; };
  if (op === 'toggle') { const r = find(a.id); if (!r) return 'No such rule'; if (r.locked) return 'The default rule cannot be disabled.'; r.enabled = !r.enabled; touch(); return ''; }
  if (op === 'del') { const r = find(a.id); if (!r) return 'No such rule'; if (r.locked) return 'The default rule cannot be deleted.'; f.rules = f.rules.filter(x => x !== r); touch(); return ''; }
  if (op === 'move') { const r = find(a.id); const l = f.rules.filter(x => x.iface === r.iface); const i = l.indexOf(r), j = i + (a.dir === 'up' ? -1 : 1); if (j < 0 || j >= l.length) return ''; if (l[j].locked) return 'Rules cannot go below the default deny rule.'; const gi = f.rules.indexOf(r), gj = f.rules.indexOf(l[j]); f.rules[gi] = l[j]; f.rules[gj] = r; touch(); return ''; }
  if (op === 'edit' || op === 'add') {
    const r = op === 'add' ? { id: 'r' + (Date.now() % 100000 + f.rules.length), hits: 0, enabled: true } : find(a.id); if (!r) return 'No such rule';
    for (const k of ['src', 'dst']) { const v = a[k]; if (v !== undefined && lc(v) !== 'any' && !f.aliases[v] && !String(v).split(',').every(x => S.isIp(x.split('/')[0].trim()))) return 'Invalid ' + (k === 'src' ? 'source' : 'destination') + ': use any, an alias, an IP or a CIDR (e.g. 10.8.0.0/24).'; }
    if (a.port !== undefined && lc(a.port) !== 'any' && !/^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(a.port)) return 'Invalid port: use any, 443, 80,443 or 1000-2000.';
    Object.assign(r, { iface: a.iface || r.iface || 'WAN', name: a.name || r.name || 'New rule', src: a.src || r.src || 'any', dst: a.dst || r.dst || 'any', port: a.port || r.port || 'any', proto: a.proto || r.proto || 'TCP', action: a.action || r.action || 'pass', log: a.log !== undefined ? a.log === 'true' || a.log === true : !!r.log });
    if (op === 'add') { const l = f.rules.filter(x => x.iface === r.iface); const deny = l.find(x => x.locked); const at = a.top === 'true' || a.top === true ? f.rules.indexOf(l[0]) : deny ? f.rules.indexOf(deny) : f.rules.length; f.rules.splice(at < 0 ? f.rules.length : at, 0, r); }
    touch(); return '';
  }
  if (op === 'natadd') { if (!S.isIp(a.int)) return 'Enter the internal IP'; f.nat.push({ id: 'n' + (f.nat.length + 1), name: a.name || 'Port forward', proto: a.proto || 'TCP', ext: a.ext, int: a.int, intPort: a.intPort || a.ext, enabled: true }); touch(); return ''; }
  if (op === 'natedit') { const n = f.nat.find(x => x.id === a.id); if (!n) return 'No such port forward'; if (a.int && !S.isIp(a.int)) return 'Enter the internal IP'; Object.assign(n, { int: a.int || n.int, intPort: a.intPort || n.intPort, ext: a.ext || n.ext, proto: a.proto || n.proto }); touch(); return ''; }
  if (op === 'nattoggle') { const n = f.nat.find(x => x.id === a.id); n.enabled = !n.enabled; touch(); return ''; }
  if (op === 'natdel') { f.nat = f.nat.filter(x => x.id !== a.id); touch(); return ''; }
  if (op === 'alias') { if (!a.name) return 'Name required'; f.aliases[a.name] = a.value; touch(); return ''; }
  if (op === 'discard') { f.rules = JSON.parse(JSON.stringify(f.live)); f.nat = JSON.parse(JSON.stringify(f.liveNat)); f.pending = false; return ''; }
  return 'unknown';
};
S.guiOps.pfw = (env, t, line) => S.pfwOp(env, t[0], S.kvParse(line.replace(/^\s*pfw\s+/, '')));
S.pfwLive = env => env.pfw.live || env.pfw.rules;
S.pfwLiveNat = env => env.pfw.liveNat || env.pfw.nat;

/* ---------- Windows: Remote Desktop settings and firewall rules with scope ---------- */
const BUILTIN = [
  ['Core Networking Diagnostics - ICMP Echo Request (ICMPv4-In)', 'Core Networking Diagnostics', 'ICMPv4', 'Any'], ['File and Printer Sharing (Echo Request - ICMPv4-In)', 'File and Printer Sharing', 'ICMPv4', 'Any'],
  ['File and Printer Sharing (SMB-In)', 'File and Printer Sharing', 'TCP', '445'], ['File and Printer Sharing (Spooler Service - RPC)', 'File and Printer Sharing', 'TCP', 'RPC'],
  ['Remote Desktop - User Mode (TCP-In)', 'Remote Desktop', 'TCP', '3389'], ['Remote Desktop - User Mode (UDP-In)', 'Remote Desktop', 'UDP', '3389'], ['Remote Desktop - Shadow (TCP-In)', 'Remote Desktop', 'TCP', 'Any'],
  ['Remote Event Log Management (RPC)', 'Remote Event Log Management', 'TCP', 'RPC'], ['Remote Service Management (RPC)', 'Remote Service Management', 'TCP', 'RPC'],
  ['Windows Management Instrumentation (WMI-In)', 'Windows Management Instrumentation (WMI)', 'TCP', 'RPC'], ['Windows Remote Management (HTTP-In)', 'Windows Remote Management', 'TCP', '5985'],
  ['Core Networking - Dynamic Host Configuration Protocol (DHCP-In)', 'Core Networking', 'UDP', '68'], ['Core Networking - Internet Group Management Protocol (IGMP-In)', 'Core Networking', 'IGMP', 'Any']
];
S.winFw = function (m) {
  if (!m.fwb) m.fwb = BUILTIN.map(([name, group, proto, port]) => ({ name, group, proto, port, dir: 'Inbound', action: 'Allow', enabled: !/Shadow|IGMP/.test(name), remote: 'Any', profile: m.role === 'server' ? 'Domain, Private' : 'Domain', builtin: true }));
  (m.fw || []).forEach(r => { r.enabled = r.enabled !== false; r.proto = r.proto || 'Any'; r.port = r.port || 'Any'; r.profile = r.profile || 'All'; });
  return m.fwb.concat(m.fw || []);
};
S.rdpCfg = m => m.rdpCfg || (m.rdpCfg = { enabled: !m.rdpOff, nla: true, port: 3389, users: m.role === 'server' ? ['KARAKHOUSE\\GG-RDP-Admins'] : ['KARAKHOUSE\\Domain Users'] });
S.fwProfileOn = m => !(m.fwOff);
/* is RDP from srcIp to m allowed by settings and firewall? */
S.rdpAllowedFrom = function (env, m, srcIp, sam) {
  const c = S.rdpCfg(m); if (!c.enabled) return { ok: false, why: 'Remote Desktop is turned off on ' + m.name };
  if (S.fwProfileOn(m)) {
    const rules = S.winFw(m).filter(r => r.enabled && lc(r.dir) === 'inbound');
    const block = rules.find(r => lc(r.action) === 'block' && (lc(r.proto) === 'tcp' || lc(r.proto) === 'any') && portIn(c.port, r.port === 'Any' ? 'any' : r.port) && S.inCidr(srcIp, r.remote, m.ip));
    if (block) return { ok: false, why: 'blocked by firewall rule "' + block.name + '"' };
    const allow = rules.find(r => lc(r.action) === 'allow' && (lc(r.proto) === 'tcp') && r.port !== 'RPC' && portIn(c.port, r.port === 'Any' ? 'any' : r.port) && S.inCidr(srcIp, r.remote, m.ip));
    if (!allow) return { ok: false, why: 'no inbound firewall rule allows TCP ' + c.port + ' from ' + srcIp };
  }
  if (sam) {
    const u = env.ad.users[lc(sam)]; if (!u) return { ok: false, why: 'unknown user' };
    const admin = (env.ad.groups['domain admins'] || { members: [] }).members.includes(u.sam) || u.sam === 'it.tech';
    const inGroup = c.users.some(x => { const n = lc(x.replace(/^karakhouse\\/i, '')); if (n === lc(u.sam) || n === 'domain users') return true; const g = env.ad.groups[n]; return g && g.members.includes(u.sam); });
    if (!admin && !inGroup) return { ok: false, why: 'The connection was denied because the user account is not authorized for remote login' };
  }
  return { ok: true };
};
const baseRdp = S.rdp;
S.rdp = function (env, target) {
  const from = env.machines[env.cur]; const r = S.resolve(env, from, target);
  if (r.ok) { const tm = Object.values(env.machines).find(x => x.ip === r.ip); if (tm && tm.rdpCfg) { const a = S.rdpAllowedFrom(env, tm, from.ip); if (!a.ok) return E('Remote Desktop can\'t connect to the remote computer "' + target + '" for one of these reasons:\n  1) Remote access to the server is not enabled\n  2) The remote computer is turned off\n  3) The remote computer is not available on the network\n(' + a.why + ')'); } }
  return baseRdp(env, target);
};
const reg = S.reg;
const TS = 'hklm:\\system\\currentcontrolset\\control\\terminal server';
reg('Get-ItemProperty gp', c => {
  const p = lc((c.a.named.path || c.a.pos[0] || '').replace(/^registry::/i, '').replace(/hkey_local_machine/i, 'hklm:'));
  const cfg = S.rdpCfg(c.m);
  if (p.replace(/\\$/, '') === TS) return '\nfDenyTSConnections : ' + (cfg.enabled ? 0 : 1) + '\nfSingleSessionPerUser : 1\nPSPath : Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\System\\CurrentControlSet\\Control\\Terminal Server\n';
  if (p.startsWith(TS + '\\winstations\\rdp-tcp')) return '\nUserAuthentication : ' + (cfg.nla ? 1 : 0) + '\nSecurityLayer : 2\nPortNumber : ' + cfg.port + '\nMinEncryptionLevel : 3\n';
  return E('Get-ItemProperty : Cannot find path \'' + (c.a.named.path || c.a.pos[0]) + '\' because it does not exist. (The simulator models the Terminal Server keys.)');
});
reg('Set-ItemProperty sp', c => {
  const p = lc((c.a.named.path || c.a.pos[0] || '').replace(/hkey_local_machine/i, 'hklm:')); const n = lc(c.a.named.name || c.a.pos[1] || ''); const v = String(c.a.named.value != null ? c.a.named.value : c.a.pos[2]);
  const cfg = S.rdpCfg(c.m);
  if (p.replace(/\\$/, '') === TS && n === 'fdenytsconnections') { cfg.enabled = v === '0'; S.act(c.env, 'rdp-enable', c.m.name, { on: cfg.enabled }); return ''; }
  if (p.startsWith(TS + '\\winstations\\rdp-tcp') && n === 'userauthentication') { cfg.nla = v === '1'; S.act(c.env, 'rdp-nla', c.m.name, { on: cfg.nla }); return ''; }
  if (p.startsWith(TS + '\\winstations\\rdp-tcp') && n === 'portnumber') { cfg.port = +v; S.act(c.env, 'rdp-port', c.m.name, { port: +v }); return 'Restart the server (or the Remote Desktop Services service) for the new port to take effect, and add a firewall rule for it.'; }
  return E('Set-ItemProperty : The simulator models these values: fDenyTSConnections (Terminal Server) and UserAuthentication / PortNumber (WinStations\\RDP-Tcp).');
});
reg('Get-LocalGroupMember', c => { const g = lc(c.a.named.group || c.a.named.name || c.a.pos[0] || ''); if (g !== 'remote desktop users' && g !== 'administrators') return E('Get-LocalGroupMember : Group ' + g + ' was not found.'); const l = g === 'administrators' ? ['KARAKHOUSE\\Domain Admins', c.m.name + '\\Administrator'] : S.rdpCfg(c.m).users; S.act(c.env, 'lgm', c.m.name); return l.length ? tbl(['ObjectClass', 'Name', 'PrincipalSource'], l.map(x => [/^GG-|Users$|Admins$/i.test(x.split('\\').pop()) ? 'Group' : 'User', x, 'ActiveDirectory'])) : ''; });
reg('Add-LocalGroupMember', c => { const g = lc(c.a.named.group || c.a.pos[0] || ''); const mem = c.a.named.member || c.a.pos[1]; if (g !== 'remote desktop users') return E('Add-LocalGroupMember : The simulator models the Remote Desktop Users group.'); if (!mem) return E('Usage: Add-LocalGroupMember -Group "Remote Desktop Users" -Member KARAKHOUSE\\GG-RDP-Admins'); const n = mem.replace(/^karakhouse\\/i, ''); if (!c.env.ad.groups[lc(n)] && !c.env.ad.users[lc(n)]) return E('Add-LocalGroupMember : Principal ' + mem + ' was not found.'); const full = 'KARAKHOUSE\\' + (c.env.ad.groups[lc(n)] || c.env.ad.users[lc(n)]).name.replace(/ /g, '') ; const cfg = S.rdpCfg(c.m); const nm = 'KARAKHOUSE\\' + ((c.env.ad.groups[lc(n)] || {}).name || (c.env.ad.users[lc(n)] || {}).sam); if (cfg.users.some(x => lc(x) === lc(nm))) return E('Add-LocalGroupMember : ' + nm + ' is already a member of group Remote Desktop Users.'); cfg.users.push(nm); S.act(c.env, 'rdp-users', c.m.name, { add: nm }); return ''; });
reg('Remove-LocalGroupMember', c => { const mem = (c.a.named.member || c.a.pos[1] || '').replace(/^karakhouse\\/i, ''); const cfg = S.rdpCfg(c.m); const b = cfg.users.length; cfg.users = cfg.users.filter(x => lc(x.replace(/^karakhouse\\/i, '')) !== lc(mem)); if (b === cfg.users.length) return E('Remove-LocalGroupMember : ' + mem + ' is not a member.'); S.act(c.env, 'rdp-users', c.m.name, { remove: mem }); return ''; });
/* firewall cmdlets with groups, ports, protocols and scope */
const fwFind = (c) => { const n = c.a.named; const all = S.winFw(c.m); if (n.displaygroup) return all.filter(r => lc(r.group) === lc(n.displaygroup)); const dn = n.displayname || n.name || c.a.pos[0]; if (!dn) return all; const re = S.wild(dn); return all.filter(r => re.test(r.name)); };
reg('Get-NetFirewallRule', c => { const l = fwFind(c); S.act(c.env, 'fwlist', c.m.name); if (!l.length) return E('Get-NetFirewallRule : No MSFT_NetFirewallRule objects found with property \'DisplayName\' equal to \'' + (c.a.named.displayname || c.a.pos[0]) + '\'.'); return tbl(['DisplayName', 'Enabled', 'Direction', 'Action', 'Protocol', 'LocalPort', 'RemoteAddress', 'Profile'], l.map(r => [r.name, r.enabled ? 'True' : 'False', r.dir, r.action, r.proto, r.port, r.remote, r.profile])); });
reg('Get-NetFirewallAddressFilter', c => { const l = fwFind(c); return l.map(r => 'LocalAddress  : Any\nRemoteAddress : ' + r.remote).join('\n\n'); });
reg('Enable-NetFirewallRule Disable-NetFirewallRule', c => { const l = fwFind(c); if (!l.length) return E(c.t[0] + ' : No matching rules.'); const on = /^enable/i.test(c.t[0]); l.forEach(r => { r.enabled = on; }); S.act(c.env, 'fwenable', c.m.name, { on, names: l.map(r => r.name) }); return ''; });
reg('Set-NetFirewallRule', c => {
  const l = fwFind(c); if (!l.length) return E('Set-NetFirewallRule : No MSFT_NetFirewallRule objects found.'); const n = c.a.named;
  if (n.remoteaddress) { const v = String(n.remoteaddress).replace(/["']/g, ''); if (!v.split(',').every(x => /^(any|localsubnet)$/i.test(x.trim()) || S.isIp(x.trim().split('/')[0].split('-')[0]))) return E('Set-NetFirewallRule : The address ' + v + ' is invalid. Use Any, LocalSubnet, an IP, a range a-b or a subnet like 10.8.0.0/24.'); l.forEach(r => { r.remote = v.split(',').map(x => x.trim()).join(','); }); }
  if (n.enabled) l.forEach(r => { r.enabled = /^true|1$/i.test(n.enabled); });
  if (n.action) l.forEach(r => { r.action = /^block/i.test(n.action) ? 'Block' : 'Allow'; });
  if (n.localport) l.forEach(r => { r.port = String(n.localport); });
  if (n.profile) l.forEach(r => { r.profile = n.profile; });
  S.act(c.env, 'fwset', c.m.name, { names: l.map(r => r.name), remote: n.remoteaddress }); return '';
});
reg('New-NetFirewallRule', c => {
  const n = c.a.named; const name = n.displayname || n.name; if (!name) return E('Usage: New-NetFirewallRule -DisplayName "RDP from VPN" -Direction Inbound -Protocol TCP -LocalPort 3389 -RemoteAddress 10.8.0.0/24 -Action Allow');
  const ra = String(n.remoteaddress || 'Any').replace(/["']/g, '');
  if (!ra.split(',').every(x => /^(any|localsubnet)$/i.test(x.trim()) || S.isIp(x.trim().split('/')[0].split('-')[0]))) return E('New-NetFirewallRule : The address ' + ra + ' is invalid.');
  const r = { name, dir: n.direction || 'Inbound', remote: ra, action: /^block/i.test(n.action || '') ? 'Block' : 'Allow', proto: n.protocol ? String(n.protocol).toUpperCase() : 'Any', port: n.localport ? String(n.localport) : 'Any', enabled: true, profile: n.profile || 'Any' };
  (c.m.fw || (c.m.fw = [])).push(r); S.act(c.env, 'fwrule', c.m.name, { remote: ra, action: lc(r.action), port: r.port, proto: r.proto });
  return '\nName                  : {' + S.macFor(name).replace(/-/g, '') + '}\nDisplayName           : ' + name + '\nEnabled               : True\nDirection             : ' + r.dir + '\nAction                : ' + r.action + '\nProtocol              : ' + r.proto + '\nLocalPort             : ' + r.port + '\nRemoteAddress         : ' + ra + '\n';
});
reg('Remove-NetFirewallRule', c => { const n = c.a.named.displayname || c.a.pos[0]; const b = (c.m.fw || []).length; c.m.fw = (c.m.fw || []).filter(r => !S.wild(n).test(r.name)); if (c.m.fw.length === b) return E('Remove-NetFirewallRule : No custom rule named "' + n + '". (Built-in rules can be disabled, not removed.)'); S.act(c.env, 'fwremove', c.m.name); return ''; });
reg('Get-NetFirewallProfile', c => tbl(['Name', 'Enabled', 'DefaultInboundAction', 'DefaultOutboundAction'], ['Domain', 'Private', 'Public'].map(p => [p, c.m.fwOff ? 'False' : 'True', 'Block', 'Allow'])));
reg('Set-NetFirewallProfile', c => { const en = c.a.named.enabled; if (en === undefined) return E('Usage: Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True'); c.m.fwOff = !/^true|1$/i.test(en); S.act(c.env, 'fwprofile', c.m.name, { on: !c.m.fwOff }); return ''; });
S.blocked = (m, ip) => S.winFw(m).some(r => r.enabled && lc(r.action) === 'block' && lc(r.dir) === 'inbound' && S.inCidr(ip, r.remote, m.ip));
/* Get-NetFirewallRule ... | Set-/Enable-/Disable-NetFirewallRule ...  (the common pipeline) */
const runFw = S.run;
S.run = function (env, raw, scn) {
  const m = /^\s*Get-NetFirewallRule\s+(.*?)\s*\|\s*((?:Set|Enable|Disable)-NetFirewallRule)\b(.*)$/i.exec(String(raw || ''));
  if (m && !env.lsh && !env.cli) return runFw(env, m[2] + ' ' + m[1] + ' ' + m[3], scn);
  return runFw(env, raw, scn);
};
S.commandNames.push('Get-ItemProperty', 'Set-ItemProperty', 'Get-LocalGroupMember', 'Add-LocalGroupMember', 'Remove-LocalGroupMember', 'Get-NetFirewallAddressFilter', 'Enable-NetFirewallRule', 'Disable-NetFirewallRule', 'Set-NetFirewallRule', 'Get-NetFirewallProfile', 'Set-NetFirewallProfile');
})();
