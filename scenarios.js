/* Branchline Help Desk: shared helpers for ticket templates.
   Tickets live in scenarios-l1.js, scenarios-l2.js and scenarios-l3.js. Each file calls T(tier, category, make, variants):
   make(v) returns one ticket for the variant v. Ticket fields:
     title, branch, priority, reporter {name, role}, start (machine your session opens on), banner, body,
     setup(env) builds the broken world, evidence [{re, on?, note}], chat {open, topics [{q, a, act?, k?}], verify {ok, no}},
     solved(env), penalties [{test, pts, msg}], causes [...], cause (index), keywords [...], hints [...], lesson, model,
     solve [...] a working solution used by the self-test: 'command', '#n' (ask chat topic n), '!path|old|new' (edit a file), '?' (ask user to test),
     tick(env) optional, runs after every action. */
(function () {
'use strict';
const S = window.SIM;
window.SCENARIOS = [];
const seq = { 1: 100, 2: 200, 3: 300 };
const H = window.H = {};
H.T = function (tier, cat, make, variants) {
  const made = [];
  variants.forEach(v => {
    const sc = make(v); sc.tier = tier;
    const setup0 = sc.setup; sc.setup = env => { setup0(env); H.reporterPC(env, sc); if (S.snapDocs) S.snapDocs(env, sc); }; sc.cat = sc.cat || cat; sc.id = 'INC-24' + (++seq[tier]);
    sc.penalties = sc.penalties || []; sc.evidence = sc.evidence || [];
    /* works(env): what the user actually sees (drives their replies). lasting: things a good fix also does so it does not come back. */
    sc.lasting = sc.lasting || [];
    /* every tool saves like the real one: network gear needs write memory / Save, the perimeter firewall needs Apply + Save configuration */
    if (!sc.lasting.some(x => /saved/.test(x.ok.toString()))) {
      sc.lasting.push({ ok: env => !S.devList || S.devList(env).every(d => d.saved !== false), msg: 'You changed a router, switch or access point but did not save it (write memory / Save configuration). The change is lost at the next reboot or power cut.' });
      sc.lasting.push({ ok: env => !env.pfw || (!env.pfw.pending && (env.pfw.saved !== false)), msg: 'Firewall changes on KH-FW01 were not applied and saved (Apply changes, then System › Config history › Save configuration).' });
    }
    if (!sc.works) sc.works = sc.solved;
    { const w = sc.works, L = sc.lasting; sc.solved = env => !!w(env) && L.every(x => x.ok(env)); }
    window.SCENARIOS.push(sc); made.push(sc);
  });
  const dup = made.map(sc => made.filter(x => x.title === sc.title).length > 1);
  made.forEach((sc, i) => { if (dup[i]) sc.title += ' (' + sc.branch.split(',')[0] + ')'; });
};
H.BR = { GUL: { n: 'Gulberg', city: 'Lahore' }, JT: { n: 'Johar Town', city: 'Lahore' }, DHA: { n: 'DHA Phase 6', city: 'Karachi' }, CLF: { n: 'Clifton', city: 'Karachi' },
  F7: { n: 'F-7 Markaz', city: 'Islamabad' }, SDR: { n: 'Saddar', city: 'Rawalpindi' }, HQ: { n: 'Head Office', city: 'Lahore' } };
H.where = code => H.BR[code].n + ', ' + H.BR[code].city;
H.city = code => H.BR[code].city;
H.net = code => S.NETS[code];
H.DC = env => env.machines['HQ-DC01'];
H.pos = (env, code, n, opt) => { const m = S.addMachine(env, Object.assign({ name: code + '-POS-0' + n, ip: S.NETS[code] + '.2' + n, ou: S.ou('POS', code) }, (opt && opt.m) || {})); S.pos(env, m, code, opt); return m; };
H.boh = (env, code, n, extra) => S.addMachine(env, Object.assign({ name: code + '-BOH-0' + n, ip: S.NETS[code] + '.3' + n, ou: S.ou('Workstations', code) }, extra || {}));
H.srv = (env, code, n, extra) => env.machines[code + '-SRV0' + (n || 1)] || S.branchServer(env, code, n, extra);
H.user = (env, u) => S.ensureUser(env, u.sam, u.name, u.code || u.city, u.title, u.groups || [], u.extra);
H.noise = m => {
  S.ev(m, 'System', { time: '05/12/2026 07:58:02', type: 'Information', source: 'EventLog', id: 6005, msg: 'The Event log service was started.' });
  S.ev(m, 'Application', { time: '05/12/2026 08:01:15', type: 'Information', source: 'Windows Defender', id: 1150, msg: 'Endpoint Protection client is up and running in a healthy state.' });
};
H.lockEvents = (env, sam, pc, n, when) => {
  for (let i = 0; i < n; i++) S.ev(H.DC(env), 'Security', { time: when + ':' + String(40 - (n - 1 - i) * 6).padStart(2, '0'), type: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4625,
    msg: 'An account failed to log on.\n  Account Name: ' + sam + '\n  Failure Reason: Unknown user name or bad password.\n  Workstation Name: ' + pc });
  S.ev(H.DC(env), 'Security', { time: when + ':44', type: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4740,
    msg: 'A user account was locked out.\n  Account That Was Locked Out: ' + S.NB + '\\' + sam + '\n  Caller Computer Name: ' + pc });
};
/* "GUI way (PowerShell: ...)" */
H.g = (gui, ps) => gui + (ps ? ' (PowerShell: ' + ps + ')' : '');
H.ADUC = 'Active Directory Users and Computers';
H.pick = (v, f) => typeof f === 'function' ? f(v) : f;
H.first = s => s.split(' ')[0];
})();
(function () {
const S = window.SIM, H = window.H;
const idx = code => Object.keys(S.NETS).indexOf(code);
H.w1gw = code => '39.40.' + (10 + idx(code)) + '.1';
H.w2gw = code => '192.0.2.' + (4 * (idx(code) + 1) + 1);
/* attach a machine to a switch port */
H.plug = (env, m, sw, port) => { m.sw = { dev: sw.name, port }; sw.ports[port].linked = true; m.vlan = sw.ports[port].mode === 'access' ? sw.ports[port].vlan : 1; };
})();
(function () {
const S = window.SIM, H = window.H;
/* every ticket's reporter has their own PC or laptop you can Remote Desktop into */
H.codeOf = branch => { const k = Object.keys(H.BR).find(c => c !== 'HQ' && branch.startsWith(H.BR[c].n)); return k || 'HQ'; };
H.reporterPC = (env, sc) => {
  if (!sc.reporter || !sc.reporter.name) return;
  const code = H.codeOf(sc.branch || '');
  let u = Object.values(env.ad.users).find(x => x.name === sc.reporter.name);
  if (!u) { const p = sc.reporter.name.toLowerCase().split(' '); const sam = (p[0][0] + p[p.length - 1]).replace(/[^a-z]/g, ''); u = env.ad.users[sam] || S.ensureUser(env, sam, sc.reporter.name, code === 'HQ' ? 'HQ' : H.city(code), sc.reporter.role, ['GG-ERP-Users']); if (u.name !== sc.reporter.name) return; }
  S.userPC(env, u.sam, code);
};
})();
