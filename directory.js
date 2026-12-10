/* Branchline Help Desk: the whole company directory. Every employee, PC, server and group exists in Active Directory
   from the start, in the OU of their branch or head-office department, with full attributes (office, phone, manager...).
   Tickets add or change a few objects on top of this. */
(function () {
'use strict';
const S = window.SIM, lc = S.lc;
const FIRST = ['Ahmed', 'Asad', 'Danish', 'Fahad', 'Farhan', 'Haris', 'Imran', 'Irfan', 'Kashif', 'Mohsin', 'Nabeel', 'Rizwan', 'Salman', 'Shahzad', 'Taimoor', 'Umair', 'Waleed', 'Yasir', 'Zubair', 'Adnan',
  'Aleena', 'Amna', 'Anam', 'Areeba', 'Bushra', 'Fariha', 'Hafsa', 'Iqra', 'Javeria', 'Kiran', 'Laiba', 'Madiha', 'Nimra', 'Rida', 'Saba', 'Sadia', 'Sumbul', 'Tehreem', 'Uzma', 'Zara'];
const LAST = ['Abbasi', 'Bhatti', 'Chaudhry', 'Durrani', 'Gill', 'Haider', 'Jamil', 'Khalid', 'Lodhi', 'Mirza', 'Nawaz', 'Paracha', 'Qazi', 'Rehman', 'Sheikh', 'Tirmizi', 'Warraich', 'Yousaf', 'Zaidi', 'Kazmi', 'Hashmi', 'Rana', 'Cheema', 'Awan', 'Malik'];
const PHONE = { Lahore: '42', Karachi: '21', Islamabad: '51', Rawalpindi: '51' };
const STREET = { GUL: '24-B MM Alam Road, Gulberg III', JT: '112 Block G, Johar Town', DHA: '14-C Khayaban-e-Bukhari, DHA Phase 6', CLF: 'Plot 9, Block 5, Clifton', F7: '21 Jinnah Super, F-7 Markaz', SDR: '6 Bank Road, Saddar', HQ: '3rd Floor, 45 Main Boulevard, Gulberg II' };
const BRANCH_ROLES = [['Branch Manager', 1], ['Assistant Branch Manager', 1], ['Shift Supervisor', 2], ['Cashier', 5], ['Kitchen Lead', 1], ['Cook', 2], ['Branch Accountant', 1], ['Delivery Coordinator', 1]];
const HQ_ROLES = { Executive: [['Chief Executive Officer', 1], ['Chief Operating Officer', 1], ['Chief Financial Officer', 1]], IT: [['IT Manager', 1], ['Systems Administrator', 1], ['Network Engineer', 1], ['IT Support Technician', 2], ['Cloud Engineer', 1]],
  Finance: [['Finance Manager', 1], ['Finance Officer', 3], ['Payroll Officer', 1]], HR: [['HR Manager', 1], ['HR Officer', 2]], Operations: [['Area Manager - Lahore', 1], ['Area Manager - North', 1], ['Operations Analyst', 1]],
  Marketing: [['Marketing Manager', 1], ['Social Media Executive', 1]], 'Supply Chain': [['Supply Chain Manager', 1], ['Procurement Officer', 2], ['Warehouse Supervisor', 1]] };
/* names the tickets use: the generator never invents these, so ticket people stay unique */
const RESERVED = new Set('Ali Qureshi,Ali Raza,Ayesha Khan,Bilal Naveed,Faisal Qureshi,Fatima Noor,Hamza Siddiqui,Hina Baig,Hira Aslam,Junaid Akhtar,Kamran Javed,Komal Shahid,Mahnoor Ijaz,Maryam Hussain,Mehwish Akram,Nadia Iqbal,Naveed Anjum,Omar Farooq,Rabia Anwar,Saad Ahmed,Saima Rafiq,Sana Raza,Sara Ahmed,Tariq Mehmood,Usman Tariq,Waqas Butt,Zainab Malik,Zeeshan Ali'.split(','));
/* fixed staff that the chat (people.js) uses */
const FIXED = { GUL: { 'Branch Manager': 'Adeel Akram', Cashier: 'Sana Javed', 'Shift Supervisor': 'Imran Ali' }, JT: { Cashier: 'Rabia Saeed', 'Shift Supervisor': 'Zain Abbas' }, DHA: { Cashier: 'Hina Qureshi', 'Shift Supervisor': 'Faraz Memon' },
  CLF: { Cashier: 'Danish Khan', 'Shift Supervisor': 'Maria Baig' }, F7: { Cashier: 'Areeba Malik', 'Shift Supervisor': 'Noman Aziz' }, SDR: { Cashier: 'Iqra Shah', 'Shift Supervisor': 'Shoaib Raja' } };
const FIXEDHQ = { 'Network Engineer': 'Ahmed Rafiq', 'Systems Administrator': 'Usama Tahir', 'IT Manager': 'Kashif Mirza', 'Finance Manager': 'Sadia Rehman', 'HR Manager': 'Tehreem Zaidi' };

function samFor(env, name) { const p = lc(name).split(' '); let base = (p[0][0] + p[p.length - 1]).replace(/[^a-z]/g, ''), s = base, i = 1; while (env.ad.users[s]) s = base + (++i); return s; }
function where(code) { return code === 'HQ' ? 'HQ' : code; }
function enrich(env, u) {
  const dn = u.dn || ''; const code = Object.keys(S.BRANCH).find(k => k !== 'HQ' && dn.includes('OU=' + S.BRANCH[k][0] + ',')) || 'HQ';
  const city = S.BRANCH[code][1];
  let h = 0; for (const ch of u.sam) h = (h * 31 + ch.charCodeAt(0)) % 9000;
  Object.assign(u, Object.assign({
    office: code === 'HQ' ? 'Head Office' : S.BRANCH[code][0] + ' branch', street: STREET[code], city, country: 'Pakistan', company: 'Karak House (Pvt) Ltd',
    phone: '+92 ' + PHONE[city] + ' 3' + (570 + (h % 30)) + ' ' + String(1000 + h).slice(-4), mobile: '+92 3' + (h % 5) + String(h * 7 + 1000000).slice(-8, -1),
    employeeID: 'KH-' + (code === 'HQ' ? 'HQ' : code) + '-' + String(100 + h % 900), desc: u.title, branchCode: code, upn: u.sam + '@karakhouse.example'
  }, Object.fromEntries(Object.entries(u).filter(([k, v]) => v !== undefined && v !== ''))));
  return u;
}
S.enrichUser = enrich;

const baseNew = S.newEnv;
S.newEnv = function () {
  const env = baseNew.apply(this, arguments);
  const G = (name, desc, scope) => env.ad.groups[lc(name)] || (env.ad.groups[lc(name)] = { name, desc, members: [], dn: 'CN=' + name + ',OU=Groups,OU=Head Office,' + S.ROOT, scope: scope || 'Global', type: 'Security' });
  ['GG-HQ-IT', 'GG-HQ-HR', 'GG-HQ-Marketing', 'GG-HQ-SupplyChain', 'GG-HQ-Operations', 'GG-HQ-Executive'].forEach(g => G(g, 'Head office ' + g.slice(6) + ' department'));
  G('GG-VPN-Users', 'Allowed to connect to the OpenVPN remote access server'); G('GG-RDP-Admins', 'May log on to servers with Remote Desktop (IT only)');
  G('GG-M365-BusinessStandard', 'Licence group: Microsoft 365 Business Standard'); G('GG-M365-F3', 'Licence group: Microsoft 365 F3 (frontline staff)');
  G('GG-Grafana-Viewers', 'Read-only access to the Grafana monitoring dashboards');
  G('DL-Finance-Share-RW', 'Modify access to \\\\HQ-FS01\\Finance', 'Domain Local'); G('DL-Menu-Design-RW', 'Modify access to \\\\HQ-FS01\\Menu', 'Domain Local');
  const used = new Set(Object.values(env.ad.users).map(u => u.name).concat([...RESERVED]));
  let fi = 0, li = 0;
  const nextName = () => { for (;;) { const n = FIRST[fi++ % FIRST.length] + ' ' + LAST[(li++ * 7) % LAST.length]; if (!used.has(n)) { used.add(n); return n; } } };
  const add = (name, code, title, groups) => {
    if (Object.values(env.ad.users).some(u => u.name === name)) return;
    const sam = samFor(env, name); const u = S.addUser(env, sam, name, where(code), title, groups); u.roster = true; return u;
  };
  Object.keys(S.BRANCH).filter(k => k !== 'HQ').forEach(code => {
    const bn = S.BRANCH[code][0]; const staffG = G('GG-' + bn.replace(/[^A-Za-z0-9]/g, '') + '-Staff', 'All staff at the ' + bn + ' branch');
    BRANCH_ROLES.forEach(([role, n]) => {
      const exists = Object.values(env.ad.users).filter(u => u.title === role + ' - ' + bn || (role === 'Branch Manager' && new RegExp('Branch Manager - ' + bn.split(' ')[0]).test(u.title))).length;
      for (let i = exists; i < n; i++) {
        const fixed = FIXED[code] && FIXED[code][role] && i === exists ? FIXED[code][role] : null;
        const groups = /Cashier|Supervisor/.test(role) ? ['GG-Branch-Cashiers', 'GG-M365-F3'] : /Manager/.test(role) ? ['GG-Branch-Managers', 'GG-ERP-Users', 'GG-ERP-CashUp', 'GG-M365-BusinessStandard'] : /Accountant/.test(role) ? ['GG-ERP-Users', 'GG-M365-BusinessStandard'] : ['GG-M365-F3'];
        add(fixed || nextName(), code, role + ' - ' + bn, groups);
      }
    });
    Object.values(env.ad.users).filter(u => u.dn.includes('OU=' + bn + ',')).forEach(u => { if (!staffG.members.includes(u.sam)) staffG.members.push(u.sam); });
    const comp = (name, kind, os, desc) => { if (!env.ad.computers[lc(name)]) env.ad.computers[lc(name)] = { name, ou: S.ou(kind, code), os, enabled: true, lastLogon: '05/12/2026 0' + (7 + name.length % 3) + ':5' + (name.length % 10), desc }; };
    [1, 2, 3].forEach(n => comp(code + '-POS-0' + n, 'POS', 'Windows 10 IoT Enterprise LTSC', 'Till ' + n));
    [1, 2].forEach(n => comp(code + '-BOH-0' + n, 'Workstations', 'Windows 11 Pro 23H2', 'Back office PC ' + n));
    comp(code + '-SRV01', 'Servers', 'Windows Server 2022 Standard', 'Branch server (POS database, primary)'); comp(code + '-SRV02', 'Servers', 'Windows Server 2022 Standard', 'Branch server (secondary, DHCP failover)');
  });
  Object.keys(HQ_ROLES).forEach(dept => HQ_ROLES[dept].forEach(([role, n]) => {
    const exists = Object.values(env.ad.users).filter(u => u.title === role && u.dn.includes('OU=Head Office')).length;
    for (let i = exists; i < n; i++) {
      const g = dept === 'IT' ? ['GG-HQ-IT', 'GG-ERP-Users', 'GG-M365-BusinessStandard', 'GG-VPN-Users'] : dept === 'Finance' ? ['GG-HQ-Finance', 'GG-ERP-Users', 'GG-M365-BusinessStandard'] : ['GG-HQ-' + dept.replace(' ', ''), 'GG-M365-BusinessStandard', 'GG-ERP-Users'];
      add(i === exists && FIXEDHQ[role] ? FIXEDHQ[role] : nextName(), 'HQ', role, g.filter(x => env.ad.groups[lc(x)]));
    }
  }));
  ['HQ-DC02:Domain Controllers:Windows Server 2022 Standard:Domain controller (secondary)', 'HQ-APP02:Servers:Windows Server 2022 Standard:Reports and price sync', 'HQ-MON01:Servers:Ubuntu 22.04 LTS:Grafana and Prometheus monitoring', 'HQ-VPN01:Servers:Ubuntu 22.04 LTS:OpenVPN remote access server', 'HQ-BKP01:Servers:Windows Server 2022 Standard:Backup server (Veeam-style jobs)']
    .forEach(x => { const [name, kind, os, desc] = x.split(':'); if (!env.ad.computers[lc(name)]) env.ad.computers[lc(name)] = { name, ou: kind === 'Domain Controllers' ? 'OU=Domain Controllers,' + S.BASEDN : S.ou(kind, 'HQ'), os, enabled: true, lastLogon: '05/12/2026 06:00', desc }; });
  Object.values(env.ad.users).filter(u => u.dn.includes('OU=Head Office') && !/^(it\.tech|administrator|svc_)/.test(u.sam)).forEach((u, i) => {
    const name = 'HQ-' + (u.dept || 'OPS').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() + '-' + String(i + 10).padStart(2, '0');
    if (!env.ad.computers[lc(name)]) env.ad.computers[lc(name)] = { name, ou: S.ou('Computers', 'HQ'), os: 'Windows 11 Pro 23H2', enabled: true, lastLogon: '05/12/2026 08:4' + (i % 10), desc: u.name + "'s laptop" };
  });
  /* managers */
  const mgrOf = u => {
    const code = (u.dn.match(/OU=([^,]+),OU=(Lahore|Karachi|Islamabad|Rawalpindi),OU=Branches/) || [])[1];
    if (code) { const bm = Object.values(env.ad.users).find(x => x.dn.includes('OU=' + code + ',') && /^Branch Manager/.test(x.title)); if (bm && bm !== u) return bm.sam; const am = Object.values(env.ad.users).find(x => /^Area Manager/.test(x.title)); return am && am.sam; }
    const head = Object.values(env.ad.users).find(x => x.dept === u.dept && /Manager|Chief/.test(x.title) && x.dn.includes('OU=Head Office')); return head && head !== u ? head.sam : (Object.values(env.ad.users).find(x => /Chief Executive/.test(x.title)) || {}).sam;
  };
  Object.values(env.ad.users).forEach(u => { enrich(env, u); if (!u.manager) u.manager = mgrOf(u) || ''; });
  env.ad.users['it.tech'].dn = 'CN=IT Tech (you),' + S.ou('Users', 'HQ', 'IT Support Technician'); enrich(env, env.ad.users['it.tech']);
  return env;
};
/* A ticket that needs a specific person wins: a generated colleague with the same account name moves aside. */
const baseEnsure = S.ensureUser;
S.ensureUser = function (env, sam, name, city, title, groups, extra) {
  const ex = env.ad.users[lc(sam)];
  if (ex && ex.roster && ex.name !== name) {
    const ns = samFor(env, ex.name + 'x'); delete env.ad.users[lc(sam)]; ex.sam = ns; env.ad.users[ns] = ex;
    Object.values(env.ad.groups).forEach(g => { g.members = g.members.map(m => m === sam ? ns : m); });
  }
  const u = baseEnsure(env, sam, name, city, title, groups, extra); enrich(env, u);
  if (!u.manager) { const code = u.branchCode; const bm = Object.values(env.ad.users).find(x => x !== u && x.branchCode === code && /^Branch Manager|Manager/.test(x.title)); u.manager = bm ? bm.sam : ''; }
  return u;
};
})();
