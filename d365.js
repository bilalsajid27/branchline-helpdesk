/* Branchline Help Desk: Microsoft Dynamics 365 (simulated, generic styling, fictional data).
   Karak House runs Dynamics 365 Sales (corporate catering B2B) and Customer Service (complaints) in two environments:
   KH-Prod (https://khprod.crm.dynamics.example) and KH-UAT (sandbox, https://khuat.crm.dynamics.example).
   Model: environments with security group, admin mode, users (business unit, security roles), security roles with privileges,
   field security profiles, server-side sync mailboxes, data imports, cloud flows with connections, plug-in steps and trace log,
   environment variables, solution history, audit, records (accounts, opportunities, cases, orders).
   Every admin action (Power Platform admin center, the Dynamics 365 settings pages, PowerShell) goes through S.d365Op. */
(function () {
'use strict';
const S = window.SIM, lc = S.lc, E = S.E, reg = S.reg, act = S.act, tbl = S.tbl;
const DOM = S.M365DOM;

/* Dynamics licences live in the Microsoft 365 tenant like every other licence */
S.SKU.D365S = { part: 'DYN365_ENTERPRISE_SALES', id: '1e1a282c-9c54-43a2-9310-98ef728faace', n: 'Dynamics 365 Sales Enterprise', mail: 0 };
S.SKU.D365CS = { part: 'DYN365_ENTERPRISE_CUSTOMER_SERVICE', id: '749742bf-0d37-4158-a120-33567104deeb', n: 'Dynamics 365 Customer Service Enterprise', mail: 0 };
const baseNew = S.newEnv;
S.newEnv = function () { const env = baseNew.apply(this, arguments); env.m365.skus.D365S = { total: 0 }; env.m365.skus.D365CS = { total: 0 }; return env; };

const ENT = ['Account', 'Contact', 'Lead', 'Opportunity', 'Order', 'Case', 'Queue item', 'Email'];
const DEPTHS = ['None', 'User', 'Business Unit', 'Parent: Child Business Units', 'Organization'];
const PRIVS = ['Create', 'Read', 'Write', 'Delete', 'Append', 'Append To', 'Assign', 'Share'];
const fullRole = d => { const p = {}; ENT.forEach(e => { p[e] = {}; PRIVS.forEach(x => { p[e][x] = d; }); }); return p; };
const role = (spec) => { const p = {}; ENT.forEach(e => { p[e] = {}; PRIVS.forEach(x => { p[e][x] = (spec[e] && spec[e][x]) || (spec[e] && spec[e]['*']) || spec['*'] || 'None'; }); }); return p; };
const BUROOT = 'Karak House';

function cast() {
  /* the people who use Dynamics (created on demand, so other tickets' worlds stay as they were) */
  return [
    ['hiqbal', 'Hamza Iqbal', 'HQ', 'Head of Corporate Sales', 'Sales', 'Corporate Catering', ['Sales Manager'], 'D365S'],
    ['hjaved', 'Hina Javed', 'HQ', 'Corporate Sales Executive', 'Sales', 'Corporate Catering', ['Salesperson'], 'D365S'],
    ['hjamil', 'Hina Jamil', 'HQ', 'Sales Coordinator', 'Sales', 'Catering - Lahore', ['Salesperson'], 'D365S'],
    ['obaig', 'Omer Baig', 'HQ', 'Corporate Sales Executive', 'Sales', 'Corporate Catering', ['Salesperson'], 'D365S'],
    ['kshahid', 'Kiran Shahid', 'HQ', 'Sales Operations Analyst', 'Sales', 'Corporate Catering', ['Salesperson', 'KH Data Import'], 'D365S'],
    ['amemon', 'Ali Memon', 'DHA', 'Catering Sales Executive', 'Sales', 'Catering - Karachi', ['Salesperson'], 'D365S'],
    ['shussain', 'Sobia Hussain', 'HQ', 'Catering Sales Executive', 'Sales', 'Catering - Lahore', ['Salesperson'], 'D365S'],
    ['rnadeem', 'Rukhsana Nadeem', 'HQ', 'Customer Service Manager', 'Customer Service', 'Customer Service', ['Customer Service Manager'], 'D365CS'],
    ['tshah', 'Tahir Shah', 'HQ', 'Customer Service Agent', 'Customer Service', 'Customer Service', ['KH Customer Service Agent'], 'D365CS'],
    ['nqureshi', 'Nida Qureshi', 'HQ', 'Customer Service Agent', 'Customer Service', 'Customer Service', ['KH Customer Service Agent'], 'D365CS'],
    ['ywarsi', 'Yasir Warsi', 'HQ', 'Customer Service Agent', 'Customer Service', 'Customer Service', ['KH Customer Service Agent'], 'D365CS'],
    ['ahaq', 'Anum Haq', 'HQ', 'Credit Controller', 'Finance', 'Finance', ['Salesperson'], 'D365S'],
    ['fkhalid', 'Farhan Khalid', 'HQ', 'CRM Developer', 'IT', BUROOT, ['System Customizer'], 'D365S']
  ];
}
S.d365Ensure = function (env) {
  if (env.d365) return env.d365;
  const t = env.m365;
  const mk = () => ({
    users: {}, bus: [{ name: BUROOT, parent: '' }, { name: 'Corporate Catering', parent: BUROOT }, { name: 'Catering - Lahore', parent: 'Corporate Catering' }, { name: 'Catering - Karachi', parent: 'Corporate Catering' }, { name: 'Customer Service', parent: BUROOT }, { name: 'Finance', parent: BUROOT }],
    roles: {
      'System Administrator': { sys: true, p: fullRole('Organization') },
      'System Customizer': { sys: true, p: role({ '*': 'User' }) },
      'Sales Manager': { p: role({ Account: { '*': 'Parent: Child Business Units' }, Contact: { '*': 'Parent: Child Business Units' }, Lead: { '*': 'Parent: Child Business Units' }, Opportunity: { '*': 'Parent: Child Business Units' }, Order: { '*': 'Parent: Child Business Units' }, Email: { '*': 'User' } }) },
      Salesperson: { p: role({ Account: { '*': 'Business Unit', Delete: 'User' }, Contact: { '*': 'Business Unit', Delete: 'User' }, Lead: { '*': 'User', Read: 'Business Unit' }, Opportunity: { '*': 'User', Read: 'Business Unit' }, Order: { '*': 'User', Read: 'Business Unit' }, Email: { '*': 'User' } }) },
      'Customer Service Manager': { p: role({ Case: { '*': 'Parent: Child Business Units' }, 'Queue item': { '*': 'Parent: Child Business Units' }, Account: { Read: 'Organization', '*': 'Business Unit' }, Contact: { Read: 'Organization', '*': 'Business Unit' }, Email: { '*': 'Business Unit' } }) },
      'KH Customer Service Agent': { custom: true, p: role({ Case: { Create: 'Business Unit', Read: 'Business Unit', Write: 'Business Unit', 'Append': 'Business Unit', 'Append To': 'Business Unit', Assign: 'User', Share: 'User' }, 'Queue item': { '*': 'Business Unit' }, Account: { Read: 'Organization', Append: 'Business Unit', 'Append To': 'Business Unit' }, Contact: { Read: 'Organization', Create: 'Business Unit', Write: 'Business Unit', Append: 'Business Unit', 'Append To': 'Business Unit' }, Email: { '*': 'User', Read: 'Business Unit' } }) },
      'KH Data Import': { custom: true, p: role({ Account: { Create: 'Business Unit', Read: 'Business Unit', Write: 'Business Unit' }, Contact: { Create: 'Business Unit', Read: 'Business Unit' } }) },
      'Basic User': { sys: true, p: role({ Account: { Read: 'User' }, Contact: { Read: 'User' } }) }
    },
    fsp: { 'Credit Control': { desc: 'Credit Limit and Payment Terms on accounts: read and update', read: true, update: true, members: [] }, 'Finance Viewers': { desc: 'Credit Limit and Payment Terms: read only', read: true, update: false, members: [] } },
    secured: { 'Account.Credit Limit': true, 'Account.Payment Terms': true },
    mailboxes: {}, imports: [], flows: {}, steps: {}, trace: [], traceSetting: 'Off', envvars: {}, solutions: [], audit: [], records: [], sent: [], admin: false, bgOps: true, copies: []
  });
  const d = env.d365 = { conn: false, envs: { prod: Object.assign(mk(), { key: 'prod', name: 'KH-Prod', type: 'Production', url: 'https://khprod.crm.dynamics.example', sg: 'SG-D365-Prod', region: 'Asia', version: '9.2.26101.140' }), uat: Object.assign(mk(), { key: 'uat', name: 'KH-UAT', type: 'Sandbox', url: 'https://khuat.crm.dynamics.example', sg: 'SG-D365-UAT', region: 'Asia', version: '9.2.26101.140' }) } };
  /* security groups that control who may be added to each environment */
  const sgs = { 'SG-D365-Prod': [], 'SG-D365-UAT': [] };
  t.skus.D365S.total = t.skus.D365S.total || 0; t.skus.D365CS.total = t.skus.D365CS.total || 0;
  cast().forEach(([sam, name, code, title, dept, bu, roles, lic]) => {
    H().user(env, { sam, name, code, title, groups: ['GG-' + (code === 'HQ' ? 'HQ-' : code + '-') + dept.replace(/\s+/g, '')] });
    let x = S.m365U(env, sam); if (!x) { x = S.m365Add(env, { sam, name, title, dept }, ['BS']); t.skus.BS.total++; }
    if (!x.lic.includes(lic)) x.lic.push(lic); t.skus[lic].total++;
    sgs['SG-D365-Prod'].push(x.upn); if (/IT|Sales Operations|Customer Service Manager/.test(title)) sgs['SG-D365-UAT'].push(x.upn);
    ['prod', 'uat'].forEach(k => { if (k === 'uat' && !sgs['SG-D365-UAT'].includes(x.upn)) return; d.envs[k].users[x.upn] = { upn: x.upn, name, title, bu, roles: roles.slice(), status: 'Enabled', access: 'Read-Write', created: '12/03/2025' }; });
  });
  if (!S.m365U(env, 'svc.d365flows')) { const sv = S.m365Add(env, { sam: 'svc.d365flows', name: 'D365 Flows (service account)', title: 'Service account', dept: 'IT' }, ['D365S']); sv.mfa.methods = []; sv.mfa.state = 'Disabled'; t.skus.D365S.total++; }
  const itu = S.m365U(env, 'it.tech'); sgs['SG-D365-Prod'].push(itu.upn); sgs['SG-D365-UAT'].push(itu.upn);
  ['prod', 'uat'].forEach(k => { d.envs[k].users[itu.upn] = { upn: itu.upn, name: itu.name, title: itu.title, bu: BUROOT, roles: ['System Administrator'], status: 'Enabled', access: 'Read-Write', created: '01/02/2025' }; });
  t.skus.D365S.total += 2; t.skus.D365CS.total += 1;
  Object.keys(sgs).forEach(n => { t.groups[lc(n)] = { name: n, desc: 'Members can be added as users to the ' + n.replace('SG-D365-', 'KH-') + ' Dynamics 365 environment', type: 'Security', members: sgs[n], owners: [itu.upn], team: false, mail: '', site: { url: '', visitors: [], extra: [] }, privacy: 'Private' }; });
  /* server-side sync mailboxes and the shared support mailbox / queue */
  ['prod', 'uat'].forEach(k => {
    const e = d.envs[k];
    Object.values(e.users).forEach(u => { e.mailboxes[u.upn] = { addr: u.upn, owner: u.name, approved: true, tested: true, inc: 'Success', out: 'Success', act: 'Success', enabled: true, kind: 'User' }; });
    e.mailboxes['support@' + DOM] = { addr: 'support@' + DOM, owner: 'Customer Complaints (queue)', approved: true, tested: true, inc: 'Success', out: 'Success', act: 'Success', enabled: true, kind: 'Queue' };
    e.envvars.kh_PricingApiUrl = { display: 'Pricing API URL', def: 'https://pricing.karakhouse.example/api/price', cur: '' };
    e.envvars.kh_SupportPortalUrl = { display: 'Complaints portal URL', def: 'https://care.karakhouse.example', cur: k === 'uat' ? 'https://care-uat.karakhouse.example' : '' };
    e.steps['KH.Pricing.CalculateOrderPrice: Create of salesorder'] = { plugin: 'KH.Pricing', msg: 'Create', ent: 'Order', stage: 'Pre-operation', on: true };
    e.steps['KH.Pricing.CalculateOrderPrice: Update of salesorder'] = { plugin: 'KH.Pricing', msg: 'Update', ent: 'Order', stage: 'Pre-operation', on: true };
    e.steps['KH.Service.SetSlaDates: Create of incident'] = { plugin: 'KH.Service', msg: 'Create', ent: 'Case', stage: 'Post-operation', on: true };
    e.flows['Case created - send acknowledgement'] = { desc: 'Emails the customer "We received your complaint" with the case number', on: true, conn: 'svc.d365flows@' + DOM, connOk: true, runs: [], notify: true };
    e.flows['Case resolved - notify customer'] = { desc: 'Emails the customer when their case is resolved', on: true, conn: 'svc.d365flows@' + DOM, connOk: true, runs: [], notify: true };
    e.flows['Opportunity won - create order'] = { desc: 'Creates the draft catering order when an opportunity is closed as won', on: true, conn: 'svc.d365flows@' + DOM, connOk: true, runs: [], notify: false };
    e.solutions.push({ name: 'KH Corporate Orders', ver: '1.3.2', when: '18/11/2026 22:05', by: 'deploy@' + DOM, op: 'Upgrade', ok: true }, { name: 'KH Service Customizations', ver: '2.2.0', when: '25/11/2026 21:40', by: 'deploy@' + DOM, op: 'Upgrade', ok: true });
  });
  /* some records so ownership and visibility can be seen */
  const rec = (k, type, name, owner, extra) => d.envs[k].records.push(Object.assign({ id: type.slice(0, 3).toUpperCase() + '-' + (1000 + d.envs[k].records.length), type, name, owner: S.m365U(env, owner).upn, state: 'Active' }, extra || {}));
  const lahore = ['Packages Mall Food Court', 'Lahore Grammar School (Gulberg)', 'Shaukat Khanum Staff Canteen', 'Descon Engineering', 'Nishat Mills Head Office'], karachi = ['Engro Corp Tower', 'Aga Khan Hospital Staff Cafe', 'Dolmen Mall Clifton', 'K-Electric Training Centre', 'Habib Bank Plaza'];
  ['prod', 'uat'].forEach(k => {
    lahore.forEach((n, i) => rec(k, 'Account', n, i % 2 ? 'shussain' : 'hjamil', { bu: 'Catering - Lahore', city: 'Lahore', credit: 250000 + i * 50000 }));
    karachi.forEach(n => rec(k, 'Account', n, 'amemon', { bu: 'Catering - Karachi', city: 'Karachi', credit: 300000 }));
    ['Corporate lunch contract 2027', 'Annual dinner 400 pax', 'Ramadan iftar boxes'].forEach((n, i) => rec(k, 'Opportunity', n, i ? 'hjaved' : 'obaig', { bu: 'Corporate Catering', value: 1200000 + i * 300000 }));
    for (let i = 0; i < 6; i++) rec(k, 'Case', 'Complaint CAS-0' + (4410 + i) + ': ' + ['cold food delivered', 'wrong order', 'late rider', 'overcharged', 'rude staff', 'missing item'][i], ['tshah', 'nqureshi', 'ywarsi'][i % 3], { bu: 'Customer Service', customer: 'customer' + (i + 1) + '@mail.example' });
  });
  return d;
};
const H = () => window.H;
S.d365Env = (env, k) => { const d = S.d365Ensure(env); k = lc(k || 'prod'); return d.envs[/uat|sandbox/.test(k) ? 'uat' : 'prod']; };
S.d365User = (e, id) => { const s = lc(String(id || '').replace(/["']/g, '')); return e.users[s] || Object.values(e.users).find(u => lc(u.name) === s || lc(u.upn.split('@')[0]) === s); };
S.d365Owned = (e, upn, type) => e.records.filter(r => r.owner === upn && r.state === 'Active' && (!type || r.type === type));
S.d365Depth = (e, u, ent, priv) => { const order = DEPTHS; let best = 0; u.roles.forEach(rn => { const r = e.roles[rn]; if (!r) return; const d = order.indexOf(r.p[ent][priv]); if (d > best) best = d; }); return order[best]; };
S.d365Fsp = (e, upn) => Object.keys(e.fsp).filter(k => e.fsp[k].members.includes(upn));
/* what the user sees when they open the app */
S.d365Open = function (env, k, upn) {
  const e = S.d365Env(env, k); const m = S.m365U(env, upn);
  if (!m) return { ok: false, msg: 'Sign-in failed: account not found.' };
  if (m.blocked) return { ok: false, msg: 'Your account is blocked. Contact your administrator.' };
  const u = e.users[m.upn];
  if (!m.lic.some(x => /^D365/.test(x)) && !u) return { ok: false, msg: 'You do not have a valid license to access Dynamics 365. Error code: 0x80072560' };
  if (!u) return { ok: false, msg: 'You do not have permission to access this environment (' + e.name + '). The user is not a member of the organization.' };
  if (u.status !== 'Enabled') return { ok: false, msg: 'The user is disabled.' };
  if (!u.roles.length) return { ok: false, msg: 'You do not have any security role assigned. Contact your system administrator to get a security role.' };
  if (e.admin && !u.roles.includes('System Administrator') && !u.roles.includes('System Customizer')) return { ok: false, msg: 'This environment is in administration mode. Only administrators can sign in.' };
  return { ok: true, msg: 'Dynamics 365 opens.' };
};
const now = env => '09/12/2026 ' + String(10 + Math.floor((env.tick % 300) / 60)).padStart(2, '0') + ':' + String(env.tick % 60).padStart(2, '0');

S.d365Op = function (env, op, a) {
  const d = S.d365Ensure(env); const e = S.d365Env(env, a.env); const t = env.m365;
  const log = (what, target) => e.audit.push({ time: now(env), by: 'it.tech@' + DOM, op: what, target: target || '' });
  const bool = v => !(v === false || v === 'false' || v === '$false' || v === 'off' || v === 'Off' || v === '0' || v === 'no');
  if (op === 'sync') {
    const m = S.m365U(env, a.upn); if (!m) return 'User not found in Microsoft Entra ID: ' + a.upn;
    if (e.users[m.upn]) { e.users[m.upn].status = m.blocked ? 'Disabled' : 'Enabled'; act(env, 'd365-sync', m.upn, { env: e.key }); return ''; }
    if (!m.lic.some(x => /^D365/.test(x))) return 'The user ' + m.upn + ' could not be added: the user does not have a Dynamics 365 license assigned.';
    const g = t.groups[lc(e.sg)]; if (g && !g.members.includes(m.upn)) return 'The user ' + m.upn + ' could not be added: the user is not a member of the security group ' + e.sg + ' that is assigned to this environment.';
    e.users[m.upn] = { upn: m.upn, name: m.name, title: m.title, bu: BUROOT, roles: [], status: m.blocked ? 'Disabled' : 'Enabled', access: 'Read-Write', created: '09/12/2026' };
    e.mailboxes[m.upn] = { addr: m.upn, owner: m.name, approved: false, tested: false, inc: 'Not Run', out: 'Not Run', act: 'Not Run', enabled: true, kind: 'User' };
    act(env, 'd365-sync', m.upn, { env: e.key }); log('User added to environment', m.upn); return '';
  }
  const U = () => S.d365User(e, a.upn || a.user);
  if (op === 'role') {
    const u = U(); if (!u) return 'The user is not in ' + e.name + '. Add the user to the environment first (Power Platform admin center > Users > Add user).';
    const rn = Object.keys(e.roles).find(r => lc(r) === lc(a.role)); if (!rn) return 'Security role not found: ' + a.role;
    if (a.remove === true || a.remove === 'true') { u.roles = u.roles.filter(r => r !== rn); } else if (!u.roles.includes(rn)) u.roles.push(rn);
    act(env, 'd365-role', u.upn, { env: e.key, role: rn, remove: !!a.remove }); log((a.remove ? 'Removed' : 'Assigned') + ' security role ' + rn, u.upn); return '';
  }
  if (op === 'bu') {
    const u = U(); if (!u) return 'User not found in ' + e.name; const b = e.bus.find(x => lc(x.name) === lc(a.bu)); if (!b) return 'Business unit not found: ' + a.bu;
    if (u.bu === b.name) return ''; u.bu = b.name; const had = u.roles.slice(); u.roles = []; act(env, 'd365-bu', u.upn, { env: e.key, bu: b.name, lost: had }); log('Changed business unit to ' + b.name + ' (security roles removed: ' + (had.join(', ') || 'none') + ')', u.upn); return '';
  }
  if (op === 'reassign') {
    const f = S.d365User(e, a.from), to = S.d365User(e, a.to); if (!f || !to) return 'User not found.'; if (f === to) return 'Pick a different user.';
    if (to.status !== 'Enabled') return 'You cannot assign records to a disabled user.';
    let n = 0; e.records.forEach(r => { if (r.owner === f.upn) { r.owner = to.upn; n++; } }); act(env, 'd365-reassign', f.upn, { env: e.key, to: to.upn, n }); log('Reassigned ' + n + ' records from ' + f.name + ' to ' + to.name, f.upn); return '';
  }
  if (op === 'fsp') {
    const p = e.fsp[Object.keys(e.fsp).find(k => lc(k) === lc(a.profile))]; if (!p) return 'Field security profile not found: ' + a.profile; const u = U(); if (!u) return 'User not found in ' + e.name;
    if (a.remove === true || a.remove === 'true') p.members = p.members.filter(x => x !== u.upn); else if (!p.members.includes(u.upn)) p.members.push(u.upn);
    act(env, 'd365-fsp', u.upn, { env: e.key, profile: a.profile }); log('Field security profile ' + a.profile + (a.remove ? ': removed ' : ': added ') + u.name, u.upn); return '';
  }
  if (op === 'secure') { const k = Object.keys(e.secured).find(x => lc(x) === lc(a.field)); if (!k) return 'Column not found'; e.secured[k] = bool(a.on); act(env, 'd365-secure', k, { env: e.key, on: e.secured[k] }); log('Column security ' + (e.secured[k] ? 'enabled' : 'DISABLED') + ' on ' + k); return ''; }
  if (op === 'mbx') {
    const mb = e.mailboxes[lc(a.addr)] || Object.values(e.mailboxes).find(x => lc(x.owner) === lc(a.addr)); if (!mb) return 'Mailbox not found: ' + a.addr;
    if (a.do === 'approve') { mb.approved = true; act(env, 'd365-mbxapprove', mb.addr, { env: e.key }); log('Approved email address', mb.addr); return ''; }
    if (a.do === 'test') {
      act(env, 'd365-mbxtest', mb.addr, { env: e.key });
      if (!mb.enabled) { mb.inc = mb.out = mb.act = 'Not Run'; return 'The mailbox is disabled for server-side synchronization.'; }
      if (!mb.approved) { mb.tested = false; mb.inc = mb.out = mb.act = 'Failure'; mb.err = 'Email cannot be received/sent for the mailbox ' + mb.owner + ' because the email address of the mailbox ' + mb.addr + ' requires an approval by a Microsoft 365 administrator.'; return mb.err; }
      mb.tested = true; mb.inc = mb.out = mb.act = 'Success'; mb.err = ''; log('Test and enable mailbox: success', mb.addr); return '';
    }
    if (a.do === 'disable') { mb.enabled = false; mb.inc = mb.out = mb.act = 'Not Run'; act(env, 'd365-mbxoff', mb.addr, { env: e.key }); log('Mailbox server-side sync disabled (incoming/outgoing: None)', mb.addr); return ''; }
    if (a.do === 'enable') { mb.enabled = true; act(env, 'd365-mbxon', mb.addr, { env: e.key }); log('Mailbox server-side sync enabled', mb.addr); return ''; }
    return 'Unknown mailbox action';
  }
  if (op === 'flow') {
    const fk = Object.keys(e.flows).find(k => lc(k) === lc(a.flow) || lc(k).startsWith(lc(a.flow))); const fl = e.flows[fk]; if (!fl) return 'Flow not found: ' + a.flow;
    if (a.conn) { const c = S.m365U(env, a.conn); if (!c) return 'Connection account not found: ' + a.conn; fl.conn = c.upn; fl.connOk = !c.blocked; act(env, 'd365-flowconn', fk, { env: e.key, conn: c.upn }); log('Flow connection changed to ' + c.upn, fk); }
    if (a.on !== undefined) { if (bool(a.on) && !fl.connOk) return 'The flow cannot be turned on: the connection ' + fl.conn + ' is not valid (Unauthorized). Fix the connection first.'; fl.on = bool(a.on); act(env, 'd365-flowon', fk, { env: e.key, on: fl.on }); log('Flow turned ' + (fl.on ? 'on' : 'off'), fk); }
    if (a.resubmit) { if (!fl.connOk || !fl.on) return 'Resubmit failed: the flow is off or its connection is broken.'; let n = 0; fl.runs.forEach(r => { if (r.status === 'Failed') { r.status = 'Succeeded (resubmitted)'; n++; } }); act(env, 'd365-resubmit', fk, { env: e.key, n }); log('Resubmitted ' + n + ' failed runs', fk); if (!n) return 'There are no failed runs to resubmit.'; }
    return '';
  }
  if (op === 'trace') { if (!['Off', 'Exception', 'All'].includes(a.v)) return 'Use Off, Exception or All'; e.traceSetting = a.v; act(env, 'd365-trace', e.key, { v: a.v }); log('Plug-in trace log setting: ' + a.v); return ''; }
  if (op === 'envvar') { const k = Object.keys(e.envvars).find(x => lc(x) === lc(a.name) || lc(e.envvars[x].display) === lc(a.name)); if (!k) return 'Environment variable not found: ' + a.name; e.envvars[k].cur = a.v === '(none)' || a.v === '$null' ? '' : (a.v || ''); act(env, 'd365-envvar', k, { env: e.key, v: e.envvars[k].cur }); log('Environment variable ' + k + ' current value set to ' + (e.envvars[k].cur || '(removed)')); return ''; }
  if (op === 'step') { const k = Object.keys(e.steps).find(x => lc(x) === lc(a.step) || lc(x).includes(lc(a.step))); if (!k) return 'Plug-in step not found'; e.steps[k].on = bool(a.on); act(env, 'd365-step', k, { env: e.key, on: e.steps[k].on }); log('Plug-in step ' + (e.steps[k].on ? 'enabled' : 'DISABLED') + ': ' + k); return ''; }
  if (op === 'admin') { e.admin = bool(a.on); if (a.bg !== undefined) e.bgOps = bool(a.bg); else if (!e.admin) e.bgOps = true; act(env, 'd365-admin', e.key, { on: e.admin, bg: e.bgOps }); log('Administration mode ' + (e.admin ? 'on' : 'off') + ', background operations ' + (e.bgOps ? 'on' : 'off')); return ''; }
  if (op === 'priv') {
    const rn = Object.keys(e.roles).find(r => lc(r) === lc(a.role)); if (!rn) return 'Security role not found: ' + a.role; const r = e.roles[rn]; if (r.sys && rn === 'System Administrator') return 'The System Administrator role cannot be edited.';
    const en = ENT.find(x => lc(x) === lc(a.entity)); const pv = PRIVS.find(x => lc(x) === lc(a.priv)); const dp = DEPTHS.find(x => lc(x) === lc(a.depth)); if (!en || !pv || !dp) return 'Pick a table, privilege and access level.';
    r.p[en][pv] = dp; act(env, 'd365-priv', rn, { env: e.key, ent: en, priv: pv, depth: dp }); log('Security role ' + rn + ': ' + en + ' ' + pv + ' = ' + dp); return '';
  }
  if (op === 'errfile') { const j = e.imports.find(x => lc(x.name) === lc(a.job)) || e.imports[e.imports.length - 1]; if (!j || !j.failed.length) return 'This import has no failed rows.'; const m = env.machines['HQ-IT-01']; const p = 'C:\\Users\\it.tech\\Downloads\\' + j.name.replace(/\.csv$/i, '') + '-errors.csv'; m.files[p] = j.header + '\n' + j.failed.map(x => x.line).join('\n'); act(env, 'd365-errfile', j.name, { env: e.key }); d.lastDownload = p; return ''; }
  if (op === 'import') {
    const m = env.machines['HQ-IT-01']; const k = S.findFile(m, a.file); if (!k) return 'File not found: ' + a.file; const txt = m.files[k];
    const lines = txt.split(/\r?\n/).filter(x => x.trim()); const head = lines.shift(); const cols = head.split(',');
    const iName = cols.indexOf('Account Name'), iPl = cols.indexOf('Price List'); if (iName < 0) return 'The file has no "Account Name" column to map.';
    const lists = e.priceLists || ['Corporate 2026', 'Retail 2026'];
    const job = { name: k.split('\\').pop(), when: now(env), by: 'it.tech@' + DOM, total: lines.length, ok: 0, failed: [], header: head, dup: 0 };
    lines.forEach((line, i) => { const c = line.split(','); const pl = c[iPl]; if (iPl >= 0 && pl && !lists.includes(pl)) { job.failed.push({ row: i + 2, line, err: 'Price List: A record with the value "' + pl + '" was not found (lookup could not be resolved).' }); return; } if (e.records.some(r => r.type === 'Account' && lc(r.name) === lc(c[iName]))) job.dup++; e.records.push({ id: 'ACC-' + (5000 + e.records.length), type: 'Account', name: c[iName], owner: 'it.tech@' + DOM, state: 'Active', bu: BUROOT, city: c[1], imported: true }); job.ok++; });
    e.imports.push(job); act(env, 'd365-import', job.name, { env: e.key, ok: job.ok, fail: job.failed.length }); log('Data import ' + job.name + ': ' + job.ok + ' created, ' + job.failed.length + ' errors'); return '';
  }
  return 'Unknown Dynamics 365 action: ' + op;
};
S.guiOps.d365 = (env, tk, line) => { const a = S.kvParse(line.replace(/^\s*d365\s+/, '')); return S.d365Op(env, tk[0], a); };

/* ---------- PowerShell: Power Platform admin module ---------- */
const needP = c => c.env.d365 && c.env.d365.conn ? null : E(c.t[0] + ' : Not signed in. Run Add-PowerAppsAccount first.');
const envArg = c => { const v = c.a.named.environmentname || c.a.named.environment || ''; return /uat|8f2c/i.test(v) ? 'uat' : /prod|3b7a/i.test(v) ? 'prod' : null; };
const EID = { prod: '3b7a1d20-55c1-4e0c-9a4d-1f0b8e6c2a10', uat: '8f2c4e61-0d9b-4a77-b3f1-6e2a9c5d7b33' };
reg('Add-PowerAppsAccount', c => { S.d365Ensure(c.env).conn = true; act(c.env, 'd365-connect', 'pp'); return 'Signed in to Power Platform as it.tech@' + DOM + ' (Power Platform administrator).'; });
reg('Get-AdminPowerAppEnvironment', c => { const e0 = needP(c); if (e0) return e0; const d = S.d365Ensure(c.env); act(c.env, 'd365-envlist', 'all'); return Object.values(d.envs).map(e => '\nEnvironmentName : ' + EID[e.key] + '\nDisplayName : ' + e.name + '\nEnvironmentType : ' + e.type + '\nInstanceUrl : ' + e.url + '\nSecurityGroupId : ' + e.sg + '\nRuntimeState : ' + (e.admin ? 'AdminMode' : 'Enabled') + '\nBackgroundOperationsState : ' + (e.bgOps ? 'Enabled' : 'Disabled') + (e.copies.length ? '\nLastCopiedFrom : ' + e.copies[e.copies.length - 1].from + ' at ' + e.copies[e.copies.length - 1].when : '')).join('\n') + '\n'; });
reg('Add-AdminPowerAppsSyncUser', c => { const e0 = needP(c); if (e0) return e0; const k = envArg(c); if (!k) return E('Add-AdminPowerAppsSyncUser : -EnvironmentName is required (see Get-AdminPowerAppEnvironment).'); const r = S.d365Op(c.env, 'sync', { env: k, upn: c.a.named.principalobjectid || c.a.named.userprincipalname || c.a.pos[0] }); return r ? E('Add-AdminPowerAppsSyncUser : ' + r) : '\nCode : 200\nDescription : User synced to ' + S.d365Env(c.env, k).name + '\n'; });
reg('Set-AdminPowerAppEnvironmentRuntimeState', c => { const e0 = needP(c); if (e0) return e0; const k = envArg(c); if (!k) return E('Set-AdminPowerAppEnvironmentRuntimeState : -EnvironmentName is required.'); const n = c.a.named; const on = /admin/i.test(String(n.runtimestate || '')); const r = S.d365Op(c.env, 'admin', { env: k, on, bg: n.backgroundoperationsstate !== undefined ? !/disabled/i.test(String(n.backgroundoperationsstate)) : undefined }); return r ? E(r) : '\nCode : 200\nDescription : Runtime state of ' + S.d365Env(c.env, k).name + ' set to ' + (on ? 'AdminMode' : 'Enabled') + '\n'; });
/* Entra security group membership (Graph) */
const grpOf = (c, id) => { const s = lc(String(id || '').replace(/["']/g, '')); return c.env.m365.groups[s] || Object.values(c.env.m365.groups).find(g => lc(g.mail) === s); };
reg('Get-MgGroup', c => { if (!c.env.m365.graph) return E('Get-MgGroup : Authentication needed. Please call Connect-MgGraph.'); const f = /displayName\s+eq\s+'([^']+)'/i.exec(c.raw); const l = Object.values(c.env.m365.groups).filter(g => !f || lc(g.name) === lc(f[1])); act(c.env, 'm365-groups', f ? f[1] : 'all'); return tbl(['DisplayName', 'Id', 'GroupTypes', 'SecurityEnabled'], l.map(g => [g.name, g.name, g.type === 'Security' ? '{}' : '{Unified}', g.type === 'Security' ? 'True' : 'False'])); });
reg('Get-MgGroupMember', c => { if (!c.env.m365.graph) return E('Get-MgGroupMember : Authentication needed. Please call Connect-MgGraph.'); const g = grpOf(c, c.a.named.groupid || c.a.pos[0]); if (!g) return E('Get-MgGroupMember : group not found'); act(c.env, 'm365-groupmembers', g.name); return tbl(['Id', 'DisplayName', 'UserPrincipalName'], g.members.map(x => [x.split('@')[0], (S.m365U(c.env, x) || {}).name, x])); });
reg('New-MgGroupMember Remove-MgGroupMemberByRef', c => { if (!c.env.m365.graph) return E(c.t[0] + ' : Authentication needed. Please call Connect-MgGraph.'); const n = c.a.named; const r = S.m365Op(c.env, 'grp', { group: n.groupid, user: n.directoryobjectid, remove: /^remove/i.test(c.t[0]) }); return r ? E(c.t[0] + ' : ' + r) : ''; });
S.commandNames.push('Add-PowerAppsAccount', 'Get-AdminPowerAppEnvironment', 'Add-AdminPowerAppsSyncUser', 'Set-AdminPowerAppEnvironmentRuntimeState', 'Get-MgGroup', 'Get-MgGroupMember', 'New-MgGroupMember');
S.D365 = { ENT, DEPTHS, PRIVS, EID, BUROOT };
})();
