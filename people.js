/* Branchline Help Desk: everyone you can talk to on a ticket. The reporter has ticket-specific answers; everyone
   (reporter included) also answers ordinary on-site requests from the real state of the machines: look at the screen,
   check the cable, restart the till or PC, try a print, read the printer's display, check the other tills. */
(function () {
'use strict';
const S = window.SIM, lc = s => String(s || '').toLowerCase();
const BR = { GUL: 'Gulberg', JT: 'Johar Town', DHA: 'DHA Phase 6', CLF: 'Clifton', F7: 'F-7 Markaz', SDR: 'Saddar', HQ: 'Head Office' };
const STAFF = {
  GUL: [['Adeel Akram', 'Branch Manager'], ['Sana Javed', 'Cashier (Till 1)'], ['Imran Ali', 'Shift Supervisor']],
  JT: [['Haris Mahmood', 'Branch Manager'], ['Rabia Saeed', 'Cashier (Till 1)'], ['Zain Abbas', 'Shift Supervisor']],
  DHA: [['Kamran Shaikh', 'Branch Manager'], ['Hina Qureshi', 'Cashier (Till 1)'], ['Faraz Memon', 'Shift Supervisor']],
  CLF: [['Asma Siddiqui', 'Branch Manager'], ['Danish Khan', 'Cashier (Till 1)'], ['Maria Baig', 'Shift Supervisor']],
  F7: [['Usama Rauf', 'Branch Manager'], ['Areeba Malik', 'Cashier (Till 1)'], ['Noman Aziz', 'Shift Supervisor']],
  SDR: [['Waqas Butt', 'Branch Manager'], ['Iqra Shah', 'Cashier (Till 1)'], ['Shoaib Raja', 'Shift Supervisor']],
  HQ: [['Sadia Rehman', 'Office Manager'], ['Junaid Aslam', 'Finance Officer (next desk)']]
};
const NETTEAM = ['Ahmed Rafiq', 'Network Engineer, HQ IT'];
const codeOf = sc => Object.keys(BR).find(c => c !== 'HQ' && (sc.branch || '').startsWith(BR[c])) || 'HQ';

/* The machine the people on site are sitting at for this ticket. */
function focus(sc, env) {
  const code = codeOf(sc), ms = env.machines, txt = [sc.title, sc.body, sc.banner].join(' ');
  const till = /\bTill (\d)\b/i.exec(txt); if (till && ms[code + '-POS-0' + till[1]]) return ms[code + '-POS-0' + till[1]];
  const named = Object.keys(ms).filter(n => n !== 'HQ-IT-01' && txt.includes(n) && !/SRV|DC0|APP0|-FS0/.test(n));
  if (named.length) return ms[named[0]];
  if (ms[sc.start] && sc.start !== 'HQ-IT-01' && !/SRV|DC0|APP0/.test(sc.start)) return ms[sc.start];
  const u = Object.values(env.ad.users).find(x => x.name === sc.reporter.name);
  const pc = u && Object.values(ms).find(m => m.user === u.sam); if (pc) return pc;
  return Object.values(ms).find(m => m.name.startsWith(code + '-POS')) || ms[sc.start];
}
function roster(sc, env) {
  const code = codeOf(sc), list = [{ id: 'u', name: sc.reporter.name, role: sc.reporter.role, reporter: true }];
  const users = env ? Object.values(env.ad.users) : [];
  const pick = re => users.find(u => u.name !== sc.reporter.name && u.branchCode === code && re.test(u.title) && !list.some(x => x.name === u.name));
  const wants = code === 'HQ' ? [/Manager/, /Officer|Analyst|Executive/] : [/^Branch Manager/, /^Cashier/, /^Shift Supervisor/];
  wants.forEach((re, i) => { const u = pick(re); if (u) list.push({ id: 'p' + i, name: u.name, role: u.title.replace(' - ', ', '), onsite: true, manager: /Manager/.test(u.title) }); });
  if (list.length === 1) (STAFF[code] || STAFF.HQ).forEach(([n, r], i) => list.push({ id: 'p' + i, name: n, role: r, onsite: true, manager: /Manager/.test(r) }));
  const txt = [sc.title, sc.body, sc.banner].join(' ');
  users.filter(u => u.name && u.name.includes(' ') && txt.includes(u.name) && !list.some(x => x.name === u.name)).slice(0, 4).forEach((u, i) => list.push({ id: 'm' + i, name: u.name, role: (u.title || '').replace(' - ', ', '), onsite: u.branchCode === code, remote: u.branchCode !== code, manager: /Manager/.test(u.title || '') }));
  const ne = users.find(u => u.title === 'Network Engineer'); list.push({ id: 'net', name: ne ? ne.name : NETTEAM[0], role: 'Network Engineer, HQ IT', remote: true });
  return list;
}
function describe(env, m) {
  if (!m) return 'Everything looks normal on my side.';
  if (!m.link) return 'The network icon at the bottom has a red X and says "Network cable unplugged".';
  if (!m.ip || m.ip.startsWith('169.254')) return 'The network icon has a yellow warning: "No internet". The IP on the about screen is ' + (m.ip || 'empty') + '.';
  if (m.services.KHPosAgent) {
    const on = S.posOnline(env, m);
    if (m.services.KHPosAgent.status !== 'Running') return 'The till screen says "POS agent not running - OFFLINE". Sales are being saved locally.';
    return on ? 'The till shows ONLINE in green at the top. Bills are going through.' : 'The till shows a red "OFFLINE MODE - sales saved locally" banner.';
  }
  const hung = m.procs.find(p => p.status === 'Not Responding'); if (hung) return hung.name.replace('.exe', '') + ' is frozen: the window is white and says "Not Responding".';
  if (m.clockBad || m.clockSkew) return 'Nothing strange, except the clock in the corner looks wrong.';
  return 'No error on the screen. It looks normal.';
}
function printers(env, m) {
  if (!m) return null; const net = (m.ip || m.leaseIp || '').split('.').slice(0, 3).join('.');
  return Object.values(env.hosts).filter(h => /-PRN-/.test(h.name) && h.ip.startsWith(net + '.'));
}
/* Reply from person p to free text t. Returns { t, did } */
function reply(sc, env, p, t, works) {
  const m = focus(sc, env), x = lc(t), who = p.reporter ? 'I' : 'I';
  if (/^\s*(hi|hello|salam|assalam|aoa|hey)\b/.test(x)) return p.remote ? 'Hi, network team here. What do you need?' : 'Hi! Yes, I\'m at the ' + (m && m.services.KHPosAgent ? 'counter' : 'desk') + '. What should I check?';
  if (/thank|shukriya|jazak/.test(x)) return 'No problem!';
  if (p.remote) {
    if (/router|wan|link|isp|switch|vlan|acl|firewall|core|internet|down/.test(x)) return 'Core and the HQ side look fine from here. Branch routers and switches are yours to check over SSH (ssh <ip> from PowerShell). If the ISP link itself is down I can raise it with the provider, but check the router interfaces first.';
    if (/ip plan|address|subnet|which ip/.test(x)) return 'Branch plan: .1 router, .2 switch, .5 AP, .10/.11 servers, .2x tills, .3x back office, .60 receipt printer, .61 office printer, DHCP .100-.200. It\'s also on the intranet (Browser > Intranet > Branch IP plan).';
    return 'I can help with routers, switches, Wi-Fi and the IP plan. For anything at the counter, ask someone on site.';
  }
  if (/restart|reboot|turn (it )?off|switch (it )?off|power (it )?(off|cycle)|off and on/.test(x)) {
    if (!m) return 'Which machine? I don\'t see anything here to restart.';
    if (/SRV|DC0/.test(m.name) && !p.manager) return 'That\'s the server in the back cabinet. I\'m not allowed to touch it. Ask the branch manager.';
    S.reboot(env, m, S.NB + '\\' + lc(p.name.split(' ')[0]));
    return 'OK, restarting ' + m.name + '... it\'s back now. ' + describe(env, m);
  }
  if (/cable|plug|wire|lan|light|led|socket/.test(x)) {
    if (m && !m.link) { m.link = true; S.dhcpRenew(env, m); S.act(env, 'cable', m.name, { by: p.name }); return 'Found it! The blue cable at the back was hanging loose. I pushed it in until it clicked and the light is blinking green now.'; }
    return 'The blue cable at the back is clicked in and the little light next to it is blinking green.';
  }
  if (/printer.*(screen|display|panel|ip|address|label)|(screen|display|panel).*printer|printer.*(say|show)/.test(x)) {
    const ps = printers(env, m) || [];
    if (!ps.length) return 'I don\'t see a network printer near me.';
    return ps.map(h => (/RCPT/.test(h.name) ? 'The receipt printer' : 'The office printer') + '\'s little screen shows "Ready, IP ' + h.ip + '"').join('. ') + '.';
  }
  if (/print|bill|receipt|slip/.test(x)) {
    if (m && m.services.KHPosAgent) { const r = S.receipt(env, m, 'user'); S.tickWorld(env, sc); return r.error ? 'Nothing came out of the printer. The till says: ' + r.error : (r.generic ? 'It printed, but the bill stops after the totals. No FBR part.' : r.fiscal === false ? 'It printed, but it says FBR invoice NOT ISSUED at the bottom.' : 'It printed fine.') + ' (You can see it in Printer output.)'; }
    const pr = m && m.printers.find(q => q.name === 'Office-Printer') || (m && m.printers[0]);
    if (!pr) return 'There is no printer set up on this computer.';
    const ok = S.printerOk(env, m, pr.name); return ok ? 'I sent a page to ' + pr.name + ' and it came out.' : 'I sent it to ' + pr.name + ' but nothing came out. Windows says the printer is ' + S.printerStatus(env, m, pr).toLowerCase() + '.';
  }
  if (/other till|other pc|other computer|others|colleague|till 1|till one|everyone|anyone else/.test(x)) {
    const code = codeOf(sc); const tills = Object.values(env.machines).filter(q => q.name.startsWith(code + '-POS') && q !== m);
    if (!tills.length) return 'The others here seem fine. It\'s only this one.';
    return tills.map(q => q.name.replace(code + '-POS-0', 'Till ') + (S.posOnline(env, q) ? ' is online and working' : ' is also offline')).join('; ') + '.';
  }
  if (/ip|address/.test(x)) return m ? (m.ip ? 'The about screen shows IP ' + m.ip + '.' : 'The IP address is empty.') : 'I can\'t see an IP.';
  if (/screen|error|message|say|show|see|status|what.*(happen|wrong)/.test(x)) return describe(env, m);
  if (/test|try|work|now|again|fixed/.test(x)) return works ? 'Yes, it works now!' : 'No, still the same here. ' + describe(env, m);
  if (/password|login|sign.?in/.test(x)) return p.reporter ? 'I\'d rather not type my password in chat. Tell me what to try.' : 'I can only sign in with my own account.';
  return 'I\'m not sure what you mean. I can look at the screen, check the cable and lights, restart the ' + (m && m.services.KHPosAgent ? 'till' : 'PC') + ', try a print, read the printer\'s display, or check the other tills.';
}
const SUGGEST = { onsite: ['What does the screen show?', 'Is the other till working?', 'Can you check the network cable and the light?', 'Please restart it.', 'Please print a bill now.', 'What does the printer\'s display show?', 'Can you try it now?'], remote: ['Is the WAN link up on your side?', 'Can you send me the branch IP plan?'] };
window.PEOPLE = { roster, reply, focus, SUGGEST };
})();
