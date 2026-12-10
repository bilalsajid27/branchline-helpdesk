/* Branchline Help Desk: cloud services (simulated, generic styling, fictional data).
   - Microsoft 365 tenant: users, licences, MFA methods, sign-in logs, mailboxes, shared mailboxes, inbox rules, forwarding, Teams/groups and sites.
     PowerShell: Connect-MgGraph, Get-MgUser, Set-MgUserLicense, Connect-ExchangeOnline, Get-Mailbox, Add-MailboxPermission, ...
   - AWS EC2: instances, security groups, VPC, subnets, route tables, NAT/IGW, Elastic IPs, key pairs, volumes and snapshots.
     aws ec2 ... CLI on HQ-IT-01, and ssh -i key.pem ubuntu@<public ip> into the Ubuntu instances. */
(function () {
'use strict';
const S = window.SIM, lc = S.lc, E = S.E, reg = S.reg, act = S.act;
const tbl = S.tbl;
const K = 1024, M = K * K, G = M * K;

/* =================== Microsoft 365 =================== */
const SKU = { BS: { part: 'O365_BUSINESS_PREMIUM', id: 'f245ecc8-75af-4f8e-b61f-27d8114de5f3', n: 'Microsoft 365 Business Standard', mail: 50 }, F3: { part: 'SPE_F1', id: '66b55226-6b4f-492c-910c-a3b7a3c9d993', n: 'Microsoft 365 F3', mail: 2 }, EXO: { part: 'EXCHANGESTANDARD', id: '4b9405b0-7788-4568-add1-99614e613b69', n: 'Exchange Online (Plan 1)', mail: 50 } };
S.SKU = SKU;
const skuOf = x => { const t = lc(String(x || '').replace(/["'@{}]/g, '').replace(/^skuid\s*=\s*/i, '')); return Object.keys(SKU).find(k => lc(SKU[k].part) === t || SKU[k].id === t || lc(SKU[k].n) === t || lc(k) === t); };
S.skuOf = skuOf;
const DOM = 'karakhouse.example';
S.M365DOM = DOM;
S.m365Upn = u => (u.sam.includes('.') ? u.sam : u.name.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.')) + '@' + DOM;
const baseNew = S.newEnv;
S.newEnv = function () {
  const env = baseNew.apply(this, arguments);
  const t = env.m365 = { tenant: 'karakhouse.onmicrosoft.example', users: {}, skus: { BS: { total: 0 }, F3: { total: 0 }, EXO: { total: 5 } }, groups: {}, signins: [], audit: [], graph: false, exo: false, teams: false, policy: { extForward: 'Off (automatic forwarding to outside is blocked)' }, deleted: [] };
  Object.values(env.ad.users).filter(u => !/^(administrator|svc_|krbtgt)/.test(u.sam) && u.sam !== 'it.tech').forEach(u => {
    const hq = /OU=Head Office/.test(u.dn) || /Manager|Accountant/.test(u.title || '');
    S.m365Add(env, u, hq ? ['BS'] : ['F3']);
  });
  S.m365Add(env, { sam: 'it.tech', name: 'IT Tech (you)', title: 'IT Support Technician', dept: 'IT' }, ['BS'], { admin: 'Global Administrator' });
  t.skus.BS.total = Object.values(t.users).filter(x => x.lic.includes('BS')).length + 2;
  t.skus.F3.total = Object.values(t.users).filter(x => x.lic.includes('F3')).length + 4;
  const G = (name, desc, members, owners, team) => { t.groups[lc(name)] = { name, desc, type: 'Microsoft 365', members, owners, team: !!team, mail: lc(name.replace(/\s+/g, '')) + '@' + DOM, site: { url: 'https://karakhouse.sharepoint.example/sites/' + name.replace(/\s+/g, ''), visitors: [], extra: [] }, privacy: 'Private' }; };
  const by = re => Object.values(t.users).filter(u => re.test(u.dept || '') || re.test(u.title || '')).map(u => u.upn);
  G('Finance Team', 'Finance department files and chat', by(/Finance|Accountant/), by(/Finance Manager/), true);
  G('Menu Design', 'Menu artwork, photos and print-ready files', by(/Marketing/).slice(0, 4), by(/Marketing Manager/).slice(0, 1), true);
  G('Operations Leads', 'Branch managers and operations', by(/Branch Manager|Operations/), by(/Operations Manager|Area Manager/).slice(0, 1), true);
  G('IT Team', 'IT department', by(/^IT$|IT /), by(/IT Manager/), true);
  t.shared = {};
  const SH = (addr, name, full, sendas) => { t.shared[addr] = { addr: addr + '@' + DOM, name, full: full.slice(), sendAs: sendas.slice(), onBehalf: [], size: 3.1 * G, automap: {} }; };
  SH('accounts', 'Accounts Payable', by(/Finance Manager/), by(/Finance Manager/)); SH('orders', 'Online Orders', by(/Operations Manager/), []); SH('hr', 'HR Inbox', by(/HR Manager/), by(/HR Manager/));
  for (let i = 0; i < 6; i++) { const u = Object.values(t.users)[i * 7 % Object.keys(t.users).length]; t.signins.push({ user: u.upn, time: '05/12/2026 0' + (8 + (i % 2)) + ':1' + i, app: ['Outlook', 'Teams', 'Office web'][i % 3], ip: '203.0.113.10', loc: 'Lahore, PK', status: 'Success', mfa: 'Satisfied by claim in token' }); }
  return env;
};
S.m365Add = function (env, u, lic, extra) {
  const t = env.m365; const upn = S.m365Upn(u);
  const x = t.users[upn] = Object.assign({ upn, sam: u.sam, name: u.name, title: u.title || '', dept: u.dept || '', office: u.office || '', enabled: true, lic: (lic || []).slice(), usage: 'PK', mfa: { methods: [{ id: 'am-' + u.sam.length + '1', type: 'Microsoft Authenticator', detail: (u.name.split(' ')[0]) + "'s iPhone", def: true }], state: 'Enforced', mustRegister: false }, blocked: false, sessions: 'valid', pwChanged: '14/10/2026', mailbox: null, rules: [], fwd: '', fwdKeep: false, admin: '' }, extra || {});
  if (x.lic.length) x.mailbox = { type: 'User', size: (0.4 + (u.sam.length % 7) / 3) * G, quota: (x.lic.includes('F3') ? 2 : 50) * G };
  return x;
};
S.m365U = (env, id) => { const t = env.m365; const s = lc(String(id || '').replace(/["']/g, '')); return t.users[s] || Object.values(t.users).find(u => lc(u.sam) === s || lc(u.name) === s || lc(u.upn.split('@')[0]) === s); };
S.m365Free = (env, k) => env.m365.skus[k].total - Object.values(env.m365.users).filter(u => u.lic.includes(k)).length - (env.m365.shared ? 0 : 0);
S.m365HasMail = (env, u) => !!(u && u.mailbox && u.enabled);
/* every admin action, from the admin center or PowerShell, goes through here */
S.m365Op = function (env, op, a) {
  const t = env.m365; const u = a.upn ? S.m365U(env, a.upn) : null;
  const log = (what) => t.audit.push({ time: '05/12/2026 10:' + String(30 + env.tick % 29).padStart(2, '0'), by: 'it.tech@' + DOM, op: what, target: u ? u.upn : a.target || '' });
  if (a.upn && !u) return 'User not found: ' + a.upn;
  if (op === 'lic') {
    const add = (a.add || []).map(skuOf), rem = (a.remove || []).map(skuOf);
    if (add.some(x => !x) || rem.some(x => !x)) return 'Invalid SKU. Use Get-MgSubscribedSku to see the SKU part numbers.';
    if (add.length && !u.usage) return 'License assignment failed because service plans require a usage location. Set the user\'s usage location (Update-MgUser -UsageLocation PK) first.';
    for (const k of add) if (!u.lic.includes(k) && S.m365Free(env, k) <= 0) return 'License assignment failed: there are not enough ' + SKU[k].n + ' licences available (0 of ' + t.skus[k].total + ' available). Free one up or buy more.';
    u.lic = u.lic.filter(k => !rem.includes(k)); add.forEach(k => { if (!u.lic.includes(k)) u.lic.push(k); });
    if (u.lic.length && !u.mailbox) u.mailbox = { type: 'User', size: 0.01 * G, quota: (u.lic.includes('BS') || u.lic.includes('EXO') ? 50 : 2) * G, fresh: true };
    if (!u.lic.length && u.mailbox && u.mailbox.type === 'User') { u.mailbox.unlicensedSince = '05/12/2026'; }
    if (u.lic.length && u.mailbox) { delete u.mailbox.unlicensedSince; u.mailbox.quota = (u.lic.includes('BS') || u.lic.includes('EXO') ? 50 : 2) * G; }
    act(env, 'm365-lic', u.upn, { add, rem }); log('Update user licenses'); return '';
  }
  if (op === 'usage') { u.usage = a.v; act(env, 'm365-usage', u.upn); log('Update user'); return ''; }
  if (op === 'block') { u.blocked = a.v !== false && a.v !== 'false'; act(env, 'm365-block', u.upn, { on: u.blocked }); log(u.blocked ? 'Block sign-in' : 'Allow sign-in'); return ''; }
  if (op === 'revoke') { u.sessions = 'revoked@' + env.tick; act(env, 'm365-revoke', u.upn); log('Revoke sign-in sessions'); return ''; }
  if (op === 'pw') { if (!a.pw || a.pw.length < 12 || !/[A-Z]/.test(a.pw) || !/[0-9]/.test(a.pw)) return 'The password does not meet the requirements: at least 12 characters with upper case, lower case and a number.'; u.pwChanged = '05/12/2026'; u.pwTick = env.tick; u.mustChangePw = a.force !== false; act(env, 'm365-pw', u.upn); log('Reset user password'); return ''; }
  if (op === 'mfareset') { u.mfa.methods = []; u.mfa.mustRegister = true; u.mfaResetTick = env.tick; act(env, 'm365-mfareset', u.upn); log('Require re-register multifactor authentication'); return ''; }
  if (op === 'mfadel') { const n = u.mfa.methods.length; u.mfa.methods = u.mfa.methods.filter(m => m.id !== a.id); if (n === u.mfa.methods.length) return 'Authentication method not found: ' + a.id; if (!u.mfa.methods.length) u.mfa.mustRegister = true; act(env, 'm365-mfadel', u.upn, { id: a.id }); log('Delete authentication method'); return ''; }
  if (op === 'mfastate') { u.mfa.state = a.v; act(env, 'm365-mfastate', u.upn, { v: a.v }); log('Set per-user MFA ' + a.v); return ''; }
  if (op === 'fwd') { if (!u.mailbox) return 'This user has no mailbox.'; u.fwd = a.to || ''; u.fwdKeep = !!a.keep; act(env, 'm365-fwd', u.upn, { to: u.fwd }); log(u.fwd ? 'Set email forwarding' : 'Remove email forwarding'); return ''; }
  if (op === 'rmrule') { const n = u.rules.length; u.rules = u.rules.filter(r => lc(r.name) !== lc(a.name) && r.id !== a.name); if (n === u.rules.length) return 'The inbox rule "' + a.name + '" was not found.'; act(env, 'm365-rmrule', u.upn, { name: a.name }); log('Remove-InboxRule'); return ''; }
  if (op === 'disablerule') { const r = u.rules.find(r => lc(r.name) === lc(a.name)); if (!r) return 'Rule not found'; r.enabled = false; act(env, 'm365-disablerule', u.upn); return ''; }
  if (op === 'enable') { u.enabled = a.v !== false; return ''; }
  if (op === 'convert') { if (!u.mailbox) return 'This user has no mailbox to convert.'; if (u.mailbox.size > 50 * G) return 'Shared mailboxes over 50 GB need a licence.'; u.mailbox.type = 'Shared'; const key = u.upn.split('@')[0]; t.shared[key] = { addr: u.upn, name: u.name + ' (former employee)', full: [], sendAs: [], onBehalf: [], size: u.mailbox.size, automap: {}, fromUser: u.upn }; delete u.mailbox.unlicensedSince; u.converted = true; act(env, 'm365-convert', u.upn); log('Convert to shared mailbox'); return ''; }
  if (op === 'perm') { const sh = S.m365Shared(env, a.box); if (!sh) return 'Mailbox not found: ' + a.box; const who = S.m365U(env, a.user); if (!who) return 'User not found: ' + a.user; const list = a.right === 'SendAs' ? sh.sendAs : a.right === 'SendOnBehalf' ? sh.onBehalf : sh.full; if (a.remove) { const i = list.indexOf(who.upn); if (i < 0) return who.upn + ' does not have ' + a.right + ' on ' + sh.addr; list.splice(i, 1); } else { if (list.includes(who.upn)) return who.upn + ' already has ' + a.right + ' on ' + sh.addr; list.push(who.upn); if (a.right === 'FullAccess') sh.automap[who.upn] = a.automap !== false; } act(env, 'm365-perm', sh.addr, { user: who.upn, right: a.right, remove: !!a.remove }); log((a.remove ? 'Remove ' : 'Add ') + a.right + ' permission'); return ''; }
  if (op === 'grp') { const g = t.groups[lc(a.group)] || Object.values(t.groups).find(x => lc(x.mail) === lc(a.group)); if (!g) return 'Group not found: ' + a.group; const who = S.m365U(env, a.user); if (!who) return 'User not found: ' + a.user; const list = a.role === 'Owner' ? g.owners : g.members; if (a.remove) { g.members = g.members.filter(x => x !== who.upn); g.owners = g.owners.filter(x => x !== who.upn); } else { if (!g.members.includes(who.upn)) g.members.push(who.upn); if (a.role === 'Owner' && !g.owners.includes(who.upn)) g.owners.push(who.upn); } act(env, 'm365-grp', g.name, { user: who.upn, role: a.role || 'Member', remove: !!a.remove }); log((a.remove ? 'Remove member from' : 'Add member to') + ' group ' + g.name); return ''; }
  if (op === 'siteperm') { const g = t.groups[lc(a.group)]; const who = S.m365U(env, a.user); if (!g || !who) return 'Not found'; if (a.remove) g.site.visitors = g.site.visitors.filter(x => x !== who.upn); else g.site.visitors.push(who.upn); act(env, 'm365-siteperm', g.name, { user: who.upn }); return ''; }
  if (op === 'newuser') { if (t.users[lc(a.upn2)]) return 'A user with this username already exists.'; const x = S.m365Add(env, { sam: a.upn2.split('@')[0], name: a.name, title: a.title || '', dept: a.dept || '' }, []); x.usage = a.usage || ''; act(env, 'm365-newuser', x.upn); return ''; }
  return 'unknown op ' + op;
};
S.m365Shared = (env, id) => { const s = lc(String(id || '').replace(/["']/g, '')); const t = env.m365; return t.shared[s] || t.shared[s.split('@')[0]] || Object.values(t.shared).find(x => lc(x.addr) === s || lc(x.name) === s); };
S.guiOps.m365 = (env, tk, line) => { const op = tk[0]; const a = S.kvParse(line.replace(/^\s*m365\s+/, '')); ['add', 'remove'].forEach(k => { if (a[k] && a[k] !== 'true') a[k] = a[k].split(','); }); if (a.add && !Array.isArray(a.add)) a.add = [a.add]; if (a.remove === 'true') a.remove = true; else if (a.remove && !Array.isArray(a.remove)) a.remove = [a.remove]; return S.m365Op(env, op, a); };
/* can the user sign in right now (the way they would see it) */
S.m365Signin = function (env, upn) {
  const u = S.m365U(env, upn); if (!u) return { ok: false, msg: 'We couldn\'t find an account with that username.' };
  if (!u.enabled || u.blocked) return { ok: false, msg: 'Your account has been locked. Contact your support person to unlock it, then try again.' };
  if (u.mfa.mustRegister) return { ok: true, msg: 'More information required: your organisation needs more information to keep your account secure. (Set up Microsoft Authenticator.)', register: true };
  if (u.mfa.state !== 'Disabled' && !u.mfa.methods.length) return { ok: false, msg: 'No way to verify: there is no sign-in method on this account.' };
  return { ok: true, msg: 'Signed in.' };
};

/* ---- PowerShell: Microsoft Graph ---- */
const needG = c => c.env.m365.graph ? null : E(c.t[0] + ' : Authentication needed. Please call Connect-MgGraph.');
const needX = c => c.env.m365.exo ? null : E(c.t[0] + ' : The term is available after you connect: run Connect-ExchangeOnline -UserPrincipalName it.tech@' + DOM);
reg('Connect-MgGraph', c => { c.env.m365.graph = true; act(c.env, 'm365-connect', 'graph'); return 'Welcome to Microsoft Graph!\n\nConnected via delegated access using it.tech@' + DOM + '\nScopes: ' + (c.a.named.scopes || 'User.ReadWrite.All, Directory.ReadWrite.All, UserAuthenticationMethod.ReadWrite.All'); });
reg('Disconnect-MgGraph', c => { c.env.m365.graph = false; return ''; });
reg('Get-MgUser', c => {
  const e = needG(c); if (e) return e; const id = c.a.named.userid || c.a.pos[0]; act(c.env, 'm365-getuser', id || 'all');
  if (id) { const u = S.m365U(c.env, id); if (!u) return E("Get-MgUser : Resource '" + id + "' does not exist or one of its queried reference-property objects are not present."); return '\n' + ['DisplayName : ' + u.name, 'UserPrincipalName : ' + u.upn, 'JobTitle : ' + u.title, 'Department : ' + u.dept, 'AccountEnabled : ' + (u.blocked ? 'False' : 'True'), 'UsageLocation : ' + (u.usage || ''), 'AssignedLicenses : ' + (u.lic.map(k => SKU[k].part).join(', ') || '{}')].join('\n') + '\n'; }
  const f = c.a.named.search || c.a.named.filter || ''; const l = Object.values(c.env.m365.users).filter(u => !f || new RegExp(String(f).replace(/["']|displayName:|startswith\(displayName,|\)/gi, '').trim(), 'i').test(u.name + ' ' + u.upn));
  return tbl(['DisplayName', 'UserPrincipalName', 'AccountEnabled'], l.slice(0, 40).map(u => [u.name, u.upn, u.blocked ? 'False' : 'True'])) + (l.length > 40 ? '(' + (l.length - 40) + ' more: use -Search "name")\n' : '');
});
reg('Get-MgSubscribedSku', c => { const e = needG(c); if (e) return e; act(c.env, 'm365-skus', 'tenant'); return tbl(['SkuPartNumber', 'SkuId', 'ConsumedUnits', 'PrepaidUnits.Enabled', 'Available'], Object.keys(SKU).map(k => [SKU[k].part, SKU[k].id, c.env.m365.skus[k].total - S.m365Free(c.env, k), c.env.m365.skus[k].total, S.m365Free(c.env, k)])); });
reg('Get-MgUserLicenseDetail', c => { const e = needG(c); if (e) return e; const u = S.m365U(c.env, c.a.named.userid || c.a.pos[0]); if (!u) return E('Get-MgUserLicenseDetail : user not found'); act(c.env, 'm365-licdetail', u.upn); return u.lic.length ? tbl(['SkuPartNumber', 'SkuId'], u.lic.map(k => [SKU[k].part, SKU[k].id])) : '(no licences assigned)'; });
const skus = s => String(s || '').match(/[0-9a-f]{8}-[0-9a-f-]{27}|O365_BUSINESS_PREMIUM|SPE_F1|EXCHANGESTANDARD|DYN365_ENTERPRISE_SALES|DYN365_ENTERPRISE_CUSTOMER_SERVICE/gi) || [];
reg('Set-MgUserLicense', c => { const e = needG(c); if (e) return e; const id = c.a.named.userid || c.a.pos[0]; const add = skus(c.raw.split(/-RemoveLicenses/i)[0].split(/-AddLicenses/i)[1]); const rem = skus(c.raw.split(/-RemoveLicenses/i)[1]); if (!add.length && !rem.length) return E('Usage: Set-MgUserLicense -UserId user@' + DOM + ' -AddLicenses @{SkuId="O365_BUSINESS_PREMIUM"} -RemoveLicenses @()'); const r = S.m365Op(c.env, 'lic', { upn: id, add, remove: rem }); return r ? E('Set-MgUserLicense : ' + r) : '\nId : ' + (S.m365U(c.env, id) || {}).upn + '\nDisplayName : ' + (S.m365U(c.env, id) || {}).name + '\n'; });
reg('Update-MgUser', c => {
  const e = needG(c); if (e) return e; const id = c.a.named.userid || c.a.pos[0]; const u = S.m365U(c.env, id); if (!u) return E('Update-MgUser : user not found: ' + id); const n = c.a.named;
  if (n.usagelocation) { S.m365Op(c.env, 'usage', { upn: id, v: String(n.usagelocation).toUpperCase() }); }
  if (n.accountenabled !== undefined) S.m365Op(c.env, 'block', { upn: id, v: /false/i.test(String(n.accountenabled)) });
  const pw = /Password\s*=\s*["']([^"']+)["']/i.exec(c.raw); if (pw) { const r = S.m365Op(c.env, 'pw', { upn: id, pw: pw[1], force: !/ForceChangePasswordNextSignIn\s*=\s*\$false/i.test(c.raw) }); if (r) return E('Update-MgUser : ' + r); }
  if (!n.usagelocation && n.accountenabled === undefined && !pw) return E('Usage: Update-MgUser -UserId <upn> -UsageLocation PK | -AccountEnabled:$false | -PasswordProfile @{Password="..."; ForceChangePasswordNextSignIn=$true}');
  return '';
});
reg('Revoke-MgUserSignInSession', c => { const e = needG(c); if (e) return e; const id = c.a.named.userid || c.a.pos[0]; const r = S.m365Op(c.env, 'revoke', { upn: id }); return r ? E('Revoke-MgUserSignInSession : ' + r) : '\nValue\n-----\nTrue\n'; });
reg('Get-MgUserAuthenticationMethod', c => { const e = needG(c); if (e) return e; const u = S.m365U(c.env, c.a.named.userid || c.a.pos[0]); if (!u) return E('user not found'); act(c.env, 'm365-mfalist', u.upn); return tbl(['Id', 'Type', 'Detail'], [['28c10230-6103-485e-b985-444c60001490', 'password', '(password)']].concat(u.mfa.methods.map(m => [m.id, m.type, m.detail]))); });
reg('Remove-MgUserAuthenticationMicrosoftAuthenticatorMethod Remove-MgUserAuthenticationPhoneMethod Remove-MgUserAuthenticationMethod', c => { const e = needG(c); if (e) return e; const n = c.a.named; const id = n.microsoftauthenticatorauthenticationmethodid || n.phoneauthenticationmethodid || n.authenticationmethodid || c.a.pos[1]; const r = S.m365Op(c.env, 'mfadel', { upn: n.userid || c.a.pos[0], id }); return r ? E(c.t[0] + ' : ' + r) : ''; });
reg('Get-MgAuditLogSignIn', c => { const e = needG(c); if (e) return e; const f = /userPrincipalName\s+eq\s+'([^']+)'/i.exec(c.raw); const l = c.env.m365.signins.filter(s => !f || lc(s.user) === lc(f[1])); act(c.env, 'm365-signins', f ? f[1] : 'all'); return tbl(['CreatedDateTime', 'UserPrincipalName', 'AppDisplayName', 'IpAddress', 'Location', 'Status', 'MFA'], l.map(s => [s.time, s.user, s.app, s.ip, s.loc, s.status, s.mfa])); });
/* ---- PowerShell: Exchange Online ---- */
reg('Connect-ExchangeOnline', c => { c.env.m365.exo = true; act(c.env, 'm365-connect', 'exo'); return '----------------------------------------------------------------------------------------\nThis V3 EXO PowerShell module contains new REST API backed Exchange Online cmdlets.\n----------------------------------------------------------------------------------------'; });
reg('Get-Mailbox Get-EXOMailbox', c => {
  const e = needX(c); if (e) return e; const id = c.a.named.identity || c.a.pos[0]; const t = c.env.m365;
  if (id) { const sh = S.m365Shared(c.env, id); if (sh) { act(c.env, 'm365-getmbx', sh.addr); return '\nName : ' + sh.name + '\nRecipientTypeDetails : SharedMailbox\nPrimarySmtpAddress : ' + sh.addr + '\n'; } const u = S.m365U(c.env, id); if (!u || !u.mailbox) return E("Get-Mailbox : The operation couldn't be performed because object '" + id + "' couldn't be found on '" + t.tenant + "'."); act(c.env, 'm365-getmbx', u.upn); return '\n' + ['Name : ' + u.name, 'RecipientTypeDetails : ' + (u.mailbox.type === 'Shared' ? 'SharedMailbox' : 'UserMailbox'), 'PrimarySmtpAddress : ' + u.upn, 'ForwardingSmtpAddress : ' + (u.fwd ? 'smtp:' + u.fwd : ''), 'DeliverToMailboxAndForward : ' + (u.fwdKeep ? 'True' : 'False'), 'ProhibitSendQuota : ' + Math.round(u.mailbox.quota / G) + ' GB'].join('\n') + '\n'; }
  const f = /RecipientTypeDetails\s+(\S+)/i.exec(c.raw);
  const rows = (f && /shared/i.test(f[1]) ? [] : Object.values(t.users).filter(u => u.mailbox && u.mailbox.type === 'User').map(u => [u.name, u.upn, 'UserMailbox'])).concat(Object.values(t.shared).map(s => [s.name, s.addr, 'SharedMailbox']));
  return tbl(['Name', 'PrimarySmtpAddress', 'RecipientTypeDetails'], rows.slice(0, 50));
});
reg('Get-MailboxStatistics Get-EXOMailboxStatistics', c => { const e = needX(c); if (e) return e; const id = c.a.named.identity || c.a.pos[0]; const u = S.m365U(c.env, id); const sh = S.m365Shared(c.env, id); const sz = u && u.mailbox ? u.mailbox.size : sh ? sh.size : null; if (sz == null) return E('Get-MailboxStatistics : mailbox not found'); return '\nDisplayName : ' + (u ? u.name : sh.name) + '\nTotalItemSize : ' + (sz / G).toFixed(2) + ' GB\nItemCount : ' + Math.round(sz / 70000) + '\n'; });
reg('Set-Mailbox', c => {
  const e = needX(c); if (e) return e; const n = c.a.named; const id = n.identity || c.a.pos[0];
  if (n.type) { if (!/shared/i.test(n.type)) return E('Set-Mailbox : the simulator supports -Type Shared'); const r = S.m365Op(c.env, 'convert', { upn: id }); return r ? E('Set-Mailbox : ' + r) : ''; }
  if (n.forwardingsmtpaddress !== undefined || n.forwardingaddress !== undefined) { const v = String(n.forwardingsmtpaddress !== undefined ? n.forwardingsmtpaddress : n.forwardingaddress); const r = S.m365Op(c.env, 'fwd', { upn: id, to: /^\$null$|^$|^true$/i.test(v) ? '' : v.replace(/^smtp:/i, ''), keep: /\$true/i.test(String(n.delivertomailboxandforward || '')) }); return r ? E('Set-Mailbox : ' + r) : ''; }
  return E('Usage: Set-Mailbox -Identity <user> -ForwardingSmtpAddress $null   |   Set-Mailbox -Identity <user> -Type Shared');
});
reg('Get-MailboxPermission', c => { const e = needX(c); if (e) return e; const sh = S.m365Shared(c.env, c.a.named.identity || c.a.pos[0]); if (!sh) return E('Get-MailboxPermission : mailbox not found'); act(c.env, 'm365-getperm', sh.addr); return tbl(['Identity', 'User', 'AccessRights', 'IsInherited'], [[sh.name, 'NT AUTHORITY\\SELF', '{FullAccess, ReadPermission}', 'False']].concat(sh.full.map(x => [sh.name, x, '{FullAccess}', 'False']))); });
reg('Get-RecipientPermission', c => { const e = needX(c); if (e) return e; const sh = S.m365Shared(c.env, c.a.named.identity || c.a.pos[0]); if (!sh) return E('Get-RecipientPermission : mailbox not found'); return tbl(['Identity', 'Trustee', 'AccessControlType', 'AccessRights'], [[sh.name, 'NT AUTHORITY\\SELF', 'Allow', '{SendAs}']].concat(sh.sendAs.map(x => [sh.name, x, 'Allow', '{SendAs}']))); });
reg('Add-MailboxPermission Remove-MailboxPermission', c => { const e = needX(c); if (e) return e; const n = c.a.named; if (!n.identity || !n.user) return E('Usage: Add-MailboxPermission -Identity accounts@' + DOM + ' -User <upn> -AccessRights FullAccess -AutoMapping $true'); const r = S.m365Op(c.env, 'perm', { box: n.identity, user: n.user, right: 'FullAccess', remove: /^remove/i.test(c.t[0]), automap: !/\$false/i.test(String(n.automapping || '')) }); return r ? E(c.t[0] + ' : ' + r) : tbl(['Identity', 'User', 'AccessRights'], [[n.identity, n.user, '{FullAccess}']]); });
reg('Add-RecipientPermission Remove-RecipientPermission', c => { const e = needX(c); if (e) return e; const n = c.a.named; if (!n.identity || !n.trustee) return E('Usage: Add-RecipientPermission -Identity accounts@' + DOM + ' -Trustee <upn> -AccessRights SendAs -Confirm:$false'); const r = S.m365Op(c.env, 'perm', { box: n.identity, user: n.trustee, right: 'SendAs', remove: /^remove/i.test(c.t[0]) }); return r ? E(c.t[0] + ' : ' + r) : tbl(['Identity', 'Trustee', 'AccessControlType', 'AccessRights'], [[n.identity, n.trustee, 'Allow', '{SendAs}']]); });
/* inbox rules: Exchange Online version when connected and the mailbox is a cloud one, otherwise the KH Mail one */
['Get-InboxRule', 'Remove-InboxRule', 'Disable-InboxRule'].forEach(name => {
  const base = S.C[lc(name)];
  reg(name, c => {
    const id = c.a.named.mailbox || c.a.pos[0]; const u = c.env.m365.exo && id && /@/.test(id) ? S.m365U(c.env, id) : null;
    if (!u) return base ? base(c) : E(name + ' : mailbox not found');
    if (name === 'Get-InboxRule') { act(c.env, 'm365-rules', u.upn); return u.rules.length ? u.rules.map(r => '\nName : ' + r.name + '\nEnabled : ' + (r.enabled === false ? 'False' : 'True') + '\nRuleIdentity : ' + r.id + '\nDescription : ' + r.desc + (r.fwd ? '\nForwardTo : ' + r.fwd : '') + (r.del ? '\nDeleteMessage : True' : '') + (r.move ? '\nMoveToFolder : ' + r.move : '')).join('\n') + '\n' : '(no inbox rules)'; }
    const n = c.a.named.identity || c.a.named.name || c.a.pos[1]; const r = S.m365Op(c.env, name === 'Remove-InboxRule' ? 'rmrule' : 'disablerule', { upn: u.upn, name: n }); return r ? E(name + ' : ' + r) : '';
  });
});
reg('Get-HostedOutboundSpamFilterPolicy', c => { const e = needX(c); if (e) return e; return '\nName : Default\nAutoForwardingMode : ' + (/Off/.test(c.env.m365.policy.extForward) ? 'Off' : 'On') + '\n'; });
/* ---- Teams ---- */
reg('Connect-MicrosoftTeams', c => { c.env.m365.teams = true; return '\nAccount              Environment Tenant\n-------              ----------- ------\nit.tech@' + DOM + ' AzureCloud  ' + c.env.m365.tenant + '\n'; });
const team = (c, id) => c.env.m365.groups[lc(String(id || '').replace(/["']/g, ''))] || Object.values(c.env.m365.groups).find(g => lc(g.mail) === lc(id));
reg('Get-Team', c => { if (!c.env.m365.teams) return E('Get-Team : You must call the Connect-MicrosoftTeams cmdlet before calling any other cmdlets.'); return tbl(['DisplayName', 'Visibility', 'MailNickName'], Object.values(c.env.m365.groups).filter(g => g.team).map(g => [g.name, g.privacy, g.mail.split('@')[0]])); });
reg('Get-TeamUser', c => { if (!c.env.m365.teams) return E('Get-TeamUser : You must call the Connect-MicrosoftTeams cmdlet first.'); const g = team(c, c.a.named.groupid || c.a.named.displayname || c.a.pos[0]); if (!g) return E('Get-TeamUser : Team not found. Use the team display name, e.g. "Menu Design".'); act(c.env, 'm365-teamusers', g.name); return tbl(['User', 'Name', 'Role'], g.members.map(x => [x, (S.m365U(c.env, x) || {}).name, g.owners.includes(x) ? 'owner' : 'member'])); });
reg('Add-TeamUser Remove-TeamUser', c => { if (!c.env.m365.teams) return E(c.t[0] + ' : You must call the Connect-MicrosoftTeams cmdlet first.'); const n = c.a.named; const r = S.m365Op(c.env, 'grp', { group: n.groupid || n.displayname, user: n.user, role: /owner/i.test(n.role || '') ? 'Owner' : 'Member', remove: /^remove/i.test(c.t[0]) }); return r ? E(c.t[0] + ' : ' + r) : ''; });
S.commandNames.push('Connect-MgGraph', 'Get-MgUser', 'Get-MgSubscribedSku', 'Get-MgUserLicenseDetail', 'Set-MgUserLicense', 'Update-MgUser', 'Revoke-MgUserSignInSession', 'Get-MgUserAuthenticationMethod', 'Remove-MgUserAuthenticationMicrosoftAuthenticatorMethod', 'Remove-MgUserAuthenticationPhoneMethod', 'Get-MgAuditLogSignIn', 'Connect-ExchangeOnline', 'Get-Mailbox', 'Get-MailboxStatistics', 'Set-Mailbox', 'Get-MailboxPermission', 'Add-MailboxPermission', 'Remove-MailboxPermission', 'Get-RecipientPermission', 'Add-RecipientPermission', 'Remove-RecipientPermission', 'Disable-InboxRule', 'Connect-MicrosoftTeams', 'Get-Team', 'Get-TeamUser', 'Add-TeamUser', 'Remove-TeamUser');

/* =================== AWS EC2 =================== */
S.newEnv = (function (prev) { return function () {
  const env = prev.apply(this, arguments);
  env.officeIp = '203.0.113.10';
  const a = env.aws = { region: 'ap-south-1', account: '1111-2222-3333', cli: false,
    vpcs: { 'vpc-0kh01': { name: 'kh-prod-vpc', cidr: '172.31.0.0/16', state: 'available' } },
    subnets: { 'subnet-0pub1a': { name: 'kh-public-1a', vpc: 'vpc-0kh01', cidr: '172.31.1.0/24', az: 'ap-south-1a', rtb: 'rtb-0pub', autoPub: true }, 'subnet-0prv1a': { name: 'kh-private-1a', vpc: 'vpc-0kh01', cidr: '172.31.2.0/24', az: 'ap-south-1a', rtb: 'rtb-0prv', autoPub: false } },
    rtbs: { 'rtb-0pub': { name: 'kh-public-rt', routes: [{ dest: '172.31.0.0/16', target: 'local' }, { dest: '0.0.0.0/0', target: 'igw-0kh01' }] }, 'rtb-0prv': { name: 'kh-private-rt', routes: [{ dest: '172.31.0.0/16', target: 'local' }, { dest: '0.0.0.0/0', target: 'nat-0kh01' }] } },
    igws: { 'igw-0kh01': { name: 'kh-igw', vpc: 'vpc-0kh01' } }, nats: { 'nat-0kh01': { name: 'kh-nat-1a', subnet: 'subnet-0pub1a', ip: '13.232.40.12', state: 'available' } },
    sgs: { 'sg-0web': { name: 'kh-web-sg', desc: 'Online orders web server', in: [{ proto: 'tcp', port: '443', src: '0.0.0.0/0', desc: 'HTTPS from anywhere' }, { proto: 'tcp', port: '80', src: '0.0.0.0/0', desc: 'HTTP redirect' }, { proto: 'tcp', port: '22', src: '203.0.113.10/32', desc: 'SSH from HQ office' }] },
      'sg-0app': { name: 'kh-app-sg', desc: 'Private app and database tier', in: [{ proto: 'tcp', port: '5432', src: 'sg-0web', desc: 'Postgres from web tier' }, { proto: 'tcp', port: '22', src: 'sg-0web', desc: 'SSH from the bastion (web) host' }] } },
    keys: { 'kh-ops': { fp: '1f:51:ae:28:bf:89:e9:d8:1f:25:5d:37:2d:7d:b8:ca:9f:f5:f1:6f' }, 'kh-dev-old': { fp: '6b:03:02:9e:11:aa:cd:7e:20:33:41:0b:0c:9e:71:2f:00:ab:cd:ee' } },
    instances: {}, vols: {}, snaps: {}, eips: {}, events: [] };
  S.ec2Launch(env, { id: 'i-0a1b2c3d4e5f60001', name: 'kh-online-orders', type: 't3.small', subnet: 'subnet-0pub1a', priv: '172.31.1.20', pub: '13.233.71.45', sgs: ['sg-0web'], key: 'kh-ops', web: true });
  S.ec2Launch(env, { id: 'i-0a1b2c3d4e5f60002', name: 'kh-orders-db', type: 't3.medium', subnet: 'subnet-0prv1a', priv: '172.31.2.30', pub: '', sgs: ['sg-0app'], key: 'kh-ops', db: true });
  const it = env.machines['HQ-IT-01']; if (it) { it.files['C:\\Users\\it.tech\\.ssh\\kh-ops.pem'] = '-----BEGIN RSA PRIVATE KEY-----\n(kh-ops key pair, fingerprint 1f:51:ae:28...)\n-----END RSA PRIVATE KEY-----'; it.files['C:\\Users\\it.tech\\.aws\\config'] = '[default]\nregion = ap-south-1\noutput = table\n'; it.files['C:\\Users\\it.tech\\.aws\\credentials'] = '[default]\naws_access_key_id = AKIAEXAMPLEKH0001\naws_secret_access_key = ****************\n'; a.cli = true; }
  return env;
}; })(S.newEnv);
S.ec2Launch = function (env, o) {
  const a = env.aws; const vol = 'vol-0' + o.id.slice(-5) + 'r';
  const i = a.instances[o.id] = { id: o.id, name: o.name, type: o.type || 't3.small', state: o.state || 'running', subnet: o.subnet, az: a.subnets[o.subnet].az, priv: o.priv, pub: o.pub || '', eip: '', sgs: o.sgs, key: o.key, ami: 'ami-0f5ee92e2d63afc18 (Ubuntu 22.04 LTS)', vols: [vol], launched: '2026-09-14 09:12', sys: 'ok', inst: 'ok', tags: { Name: o.name, Env: 'prod' } };
  a.vols[vol] = { id: vol, size: o.disk || 30, type: 'gp3', inst: o.id, dev: '/dev/sda1', state: 'in-use', az: i.az };
  const L = S.linuxHost(env, { name: o.name, ip: o.priv, cloud: o.id, ports: [22, 80, 443] });
  delete L.users['it.tech']; L.groups.sudo.members = ['ubuntu']; L.groups['ssh-users'].members = []; L.users.ubuntu = { uid: 1000, gid: 1000, shell: '/bin/bash', home: '/home/ubuntu', locked: false, pwSet: false, gecos: 'Ubuntu' }; L.groups.ubuntu = { gid: 1000, members: [] }; L.fs['/home/ubuntu'] = { t: 'd', mode: '750', owner: 'ubuntu' }; delete L.fs['/home/it.tech']; delete L.fs['/home/it.tech/.bashrc'];
  L.fs['/etc/ssh/sshd_config'].c = 'Port 22\nPermitRootLogin no\nPasswordAuthentication no\nPubkeyAuthentication yes\n';
  L.disks[0].size = (o.disk || 30) * G; L.disks[0].base = 6.2 * G;
  if (o.web) { L.services.nginx = { desc: 'A high performance web server and a reverse proxy server', active: true, enabled: true, port: 443 }; L.services['kh-orders'] = { desc: 'KH online orders API', active: true, enabled: true, port: 8000 }; S.lxFile(L, '/var/log/nginx/access.log', '', { size: 40 * M, owner: 'www-data' }); }
  if (o.db) { L.services.postgresql = { desc: 'PostgreSQL RDBMS', active: true, enabled: true, port: 5432 }; S.lxFile(L, '/var/lib/postgresql/14/main/base/16384/2619', '', { size: 4.2 * G, owner: 'postgres' }); }
  L.pkgs.upgradable = 0; delete env.hosts[o.priv];
  S.ec2Sync(env); return i;
};
/* public address book: which public IP is which instance, kept in step with start/stop/EIP */
S.ec2Sync = function (env) {
  const a = env.aws; Object.keys(env.hosts).filter(ip => env.hosts[ip].ec2).forEach(ip => delete env.hosts[ip]);
  Object.values(a.instances).forEach(i => { const ip = i.eip || i.pub; if (i.state === 'running' && ip) env.hosts[ip] = { ip, name: i.name, up: true, ports: [22, 80, 443], linux: i.name, ec2: i.id }; });
  env.publicDns['orders.karakhouse.example'] = (a.instances['i-0a1b2c3d4e5f60001'] || {}).eip || (a.instances['i-0a1b2c3d4e5f60001'] || {}).pub || '';
};
S.ec2Inst = (env, id) => { const a = env.aws; return a.instances[id] || Object.values(a.instances).find(i => lc(i.name) === lc(id)); };
S.ec2SgAllows = function (env, i, port, srcIp, srcSg) {
  return i.sgs.some(g => (env.aws.sgs[g].in || []).some(r => (r.proto === '-1' || r.proto === 'tcp') && (r.port === 'all' || r.port === String(port) || (r.port.includes('-') && +port >= +r.port.split('-')[0] && +port <= +r.port.split('-')[1])) && (r.src.startsWith('sg-') ? r.src === srcSg : S.inCidr(srcIp, r.src))));
};
S.ec2Route = (env, i, dest) => { const s = env.aws.subnets[i.subnet]; const rt = env.aws.rtbs[s.rtb]; const r = rt.routes.filter(x => S.inCidr(dest, x.dest)).sort((x, y) => +y.dest.split('/')[1] - +x.dest.split('/')[1])[0]; return r ? r.target : ''; };
/* can the office (HQ public IP) open port N on this instance from the internet? */
S.ec2PublicReach = function (env, i, port) {
  if (i.state !== 'running') return { ok: false, why: 'stopped' };
  if (!(i.eip || i.pub)) return { ok: false, why: 'no public IP' };
  if (!/^igw-/.test(S.ec2Route(env, i, '8.8.8.8'))) return { ok: false, why: 'no internet gateway route' };
  if (i.sys !== 'ok' || i.inst !== 'ok') return { ok: false, why: 'status check failed' };
  if (!S.ec2SgAllows(env, i, port, env.officeIp)) return { ok: false, why: 'security group' };
  return { ok: true };
};
S.lxReach = function (env, m, L) {
  if (!L.cloud) return S.reach(env, m, L.ip);
  const i = env.aws.instances[L.cloud];
  if (env.lsh && env.lsh.host && env.linux[env.lsh.host].cloud) return { ok: true };
  const r = S.ec2PublicReach(env, i, 22); return r.ok ? { ok: true } : { ok: false, r: r.why };
};
S.lxSshCheck = function (env, m, L, user, raw) {
  if (!L.cloud) return '';
  const i = env.aws.instances[L.cloud];
  const key = (/-i\s+(\S+)/.exec(raw) || [])[1];
  if (!key) return user + '@' + (i.eip || i.pub) + ': Permission denied (publickey).\n(EC2 Ubuntu instances only accept the key pair they were launched with: ssh -i C:\\Users\\it.tech\\.ssh\\' + i.key + '.pem ubuntu@' + (i.eip || i.pub) + ')';
  const f = S.findFile(m, key) || S.findFile(m, 'C:\\Users\\it.tech\\.ssh\\' + key.replace(/^.*[\\/]/, ''));
  if (!f) return 'Warning: Identity file ' + key + ' not accessible: No such file or directory.\n' + user + '@' + (i.eip || i.pub) + ': Permission denied (publickey).';
  if (!f.toLowerCase().includes(i.key + '.pem')) return user + '@' + (i.eip || i.pub) + ': Permission denied (publickey).  (this instance was launched with key pair "' + i.key + '")';
  if (user !== 'ubuntu' && !L.users[user]) return user + '@' + (i.eip || i.pub) + ': Permission denied (publickey).  (Ubuntu AMIs log in as "ubuntu")';
  return '';
};
S.cloudNet = function (env, L, target) {
  const i = env.aws.instances[L.cloud]; if (!i || i.state !== 'running') return false;
  const t = String(target || '8.8.8.8').replace(/^https?:\/\//, '').split('/')[0];
  if (/^172\.31\./.test(t)) return true;
  const via = S.ec2Route(env, i, '8.8.8.8');
  if (/^igw-/.test(via)) return !!(i.eip || i.pub);
  if (/^nat-/.test(via)) { const n = env.aws.nats[via]; return !!n && n.state === 'available'; }
  return false;
};
/* hop from the bastion to a private instance: ssh ubuntu@172.31.2.30 inside the Linux shell */
S.lxHop = function (env, from, target, user, o) {
  o = o || {};
  const a = env.aws; const fi = a.instances[from.cloud]; const ti = Object.values(a.instances).find(i => i.priv === target || lc(i.name) === lc(target));
  if (!ti) return 'ssh: connect to host ' + target + ' port 22: No route to host';
  if (ti.state !== 'running' || ti.sys !== 'ok' || ti.inst !== 'ok') return 'ssh: connect to host ' + target + ' port 22: Connection timed out';
  if (!S.ec2SgAllows(env, ti, 22, fi.priv, fi.sgs[0])) return 'ssh: connect to host ' + target + ' port 22: Connection timed out';
  if (!o.agent && !o.key) return user + '@' + target + ': Permission denied (publickey).  (the bastion has no key for it: reconnect to the bastion with ssh -A to forward your key, or use ssh -i with a key file)';
  return { host: ti.name };
};
S.ec2Op = function (env, op, a) {
  const A = env.aws; const i = a.id ? S.ec2Inst(env, a.id) : null; if (a.id && !i) return 'InvalidInstanceID.NotFound: The instance ID \'' + a.id + '\' does not exist';
  act(env, 'ec2-' + op, a.id || a.sg || a.rtb || a.vol || '', a);
  if (op === 'start') { if (i.state === 'running') return ''; i.state = 'running'; if (!i.eip && A.subnets[i.subnet].autoPub) i.pub = '13.' + (200 + env.tick % 50) + '.' + (10 + env.tick % 200) + '.' + (20 + env.tick % 200); if (i.brokenBoot) { i.inst = 'impaired'; } S.ec2Sync(env); return ''; }
  if (op === 'stop') { if (i.state === 'stopped') return ''; i.state = 'stopped'; if (!i.eip) i.pub = ''; i.sys = 'ok'; i.inst = 'ok'; S.ec2Sync(env); return ''; }
  if (op === 'reboot') { if (i.state !== 'running') return 'IncorrectState: instance is not running'; if (i.brokenBoot) i.inst = 'impaired'; return ''; }
  if (op === 'sgadd' || op === 'sgdel') {
    const g = A.sgs[a.sg] || Object.values(A.sgs).find(x => x.name === a.sg); if (!g) return 'InvalidGroup.NotFound: The security group \'' + a.sg + '\' does not exist';
    const src = a.cidr; if (!/^sg-/.test(src) && !/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(src || '')) return 'InvalidParameterValue: CIDR block ' + src + ' is malformed (use e.g. 198.51.100.22/32)';
    const port = String(a.port); const same = r => r.proto === (a.proto || 'tcp') && r.port === port && r.src === src;
    if (op === 'sgadd') { if (g.in.some(same)) return 'InvalidPermission.Duplicate: the specified rule "peer: ' + src + ', TCP, from port: ' + port + ', to port: ' + port + ', ALLOW" already exists'; g.in.push({ proto: a.proto || 'tcp', port, src, desc: a.desc || '' }); }
    else { const n = g.in.length; g.in = g.in.filter(r => !same(r)); if (n === g.in.length) return 'InvalidPermission.NotFound: The specified rule does not exist in this security group.'; }
    return '';
  }
  if (op === 'eipalloc') { const id = 'eipalloc-0' + (Object.keys(A.eips).length + 7) + 'c4a9'; A.eips[id] = { id, ip: '3.110.' + (60 + Object.keys(A.eips).length) + '.' + (140 + env.tick % 100), inst: '' }; return id; }
  if (op === 'eipassoc') { const e = A.eips[a.alloc] || Object.values(A.eips).find(x => x.ip === a.alloc); if (!e) return 'InvalidAllocationID.NotFound'; Object.values(A.instances).forEach(x => { if (x.eip === e.ip) x.eip = ''; }); e.inst = i.id; i.eip = e.ip; i.pub = ''; S.ec2Sync(env); return ''; }
  if (op === 'eipdisassoc') { const e = Object.values(A.eips).find(x => x.inst === i.id); if (!e) return 'no association'; e.inst = ''; i.eip = ''; if (i.state === 'running' && A.subnets[i.subnet].autoPub) i.pub = '13.235.' + (10 + env.tick % 200) + '.9'; S.ec2Sync(env); return ''; }
  if (op === 'eiprelease') { const e = A.eips[a.alloc]; if (!e) return 'InvalidAllocationID.NotFound'; if (e.inst) return 'InvalidIPAddress.InUse: Address is in use; disassociate it first.'; delete A.eips[a.alloc]; return ''; }
  if (op === 'route') { const rt = A.rtbs[a.rtb] || Object.values(A.rtbs).find(x => x.name === a.rtb); if (!rt) return 'InvalidRouteTableID.NotFound'; const tgt = a.target; if (!A.igws[tgt] && !A.nats[tgt]) return 'InvalidGatewayID.NotFound / InvalidNatGatewayID.NotFound: ' + tgt; const ex = rt.routes.find(r => r.dest === a.dest); if (ex && !a.replace) return 'RouteAlreadyExists: The route identified by ' + a.dest + ' already exists. Use replace-route.'; if (ex) ex.target = tgt; else rt.routes.push({ dest: a.dest, target: tgt }); return ''; }
  if (op === 'routedel') { const rt = A.rtbs[a.rtb]; const n = rt.routes.length; rt.routes = rt.routes.filter(r => r.dest !== a.dest || r.target === 'local'); return n === rt.routes.length ? 'InvalidRoute.NotFound' : ''; }
  if (op === 'snap') { const v = A.vols[a.vol]; if (!v) return 'InvalidVolume.NotFound: The volume \'' + a.vol + '\' does not exist.'; const id = 'snap-0' + (Object.keys(A.snaps).length + 3) + 'f7e' + v.id.slice(-4); A.snaps[id] = { id, vol: v.id, size: v.size, desc: a.desc || '', state: 'completed', started: '2026-12-05 10:' + String(30 + env.tick % 29).padStart(2, '0'), tick: env.tick, inst: v.inst }; return id; }
  if (op === 'type') { if (i.state !== 'stopped') return 'IncorrectInstanceState: The instance must be stopped to change its type.'; i.type = a.type; return ''; }
  return 'unknown';
};
S.guiOps.ec2 = (env, tk, line) => { const op = tk[0]; const a = S.kvParse(line.replace(/^\s*ec2\s+/, '')); const r = S.ec2Op(env, op, a); return /^(eipalloc|snap-|snap)$/.test(op) ? '' : r; };
/* aws CLI */
const flag = (t, f) => { const i = t.indexOf('--' + f); return i >= 0 ? t[i + 1] : undefined; };
const J = o => JSON.stringify(o, null, 4);
reg('aws', c => {
  const t = c.t, A = c.env.aws; if (!A.cli || !c.m.files['C:\\Users\\it.tech\\.aws\\credentials']) return E('Unable to locate credentials. You can configure credentials by running "aws configure".');
  if (t[1] === 'configure') return t[2] === 'list' ? '      Name                    Value             Type    Location\n      ----                    -----             ----    --------\n   profile                <not set>             None    None\naccess_key     ****************0001 shared-credentials-file\nsecret_key     ****************XXXX shared-credentials-file\n    region               ap-south-1      config-file    ~/.aws/config' : 'AWS Access Key ID [****************0001]:\nAWS Secret Access Key [****************XXXX]:\nDefault region name [ap-south-1]:\nDefault output format [table]:';
  if (t[1] === 'sts' && t[2] === 'get-caller-identity') return J({ UserId: 'AIDAEXAMPLEKH0001', Account: '111122223333', Arn: 'arn:aws:iam::111122223333:user/it.tech' });
  if (t[1] !== 'ec2') return E('aws: the simulator supports "aws ec2 ..." and "aws sts get-caller-identity"');
  const v = t[2], ids = (flag(t, 'instance-ids') || flag(t, 'instance-id') || '').split(/[ ,]/).filter(Boolean);
  const inst = i => ({ InstanceId: i.id, InstanceType: i.type, State: { Name: i.state }, PrivateIpAddress: i.priv, PublicIpAddress: i.eip || i.pub || undefined, SubnetId: i.subnet, KeyName: i.key, SecurityGroups: i.sgs.map(g => ({ GroupId: g, GroupName: A.sgs[g].name })), Tags: [{ Key: 'Name', Value: i.name }] });
  const one = () => { const i = S.ec2Inst(c.env, ids[0]); if (!i) return null; return i; };
  const err = r => E('An error occurred (' + r.split(':')[0] + ') when calling the ' + v.split('-').map(x => x[0].toUpperCase() + x.slice(1)).join('') + ' operation: ' + (r.split(': ').slice(1).join(': ') || r));
  act(c.env, 'aws-' + v, ids[0] || '');
  switch (v) {
    case 'describe-instances': { const l = Object.values(A.instances).filter(i => !ids.length || ids.includes(i.id)); return J({ Reservations: l.map(i => ({ Instances: [inst(i)] })) }); }
    case 'describe-instance-status': { const l = Object.values(A.instances).filter(i => (!ids.length && (i.state === 'running' || flag(t, 'include-all-instances') !== undefined || t.includes('--include-all-instances'))) || ids.includes(i.id)); return J({ InstanceStatuses: l.map(i => ({ InstanceId: i.id, InstanceState: { Name: i.state }, SystemStatus: { Status: i.state === 'running' ? i.sys : 'not-applicable' }, InstanceStatus: { Status: i.state === 'running' ? i.inst : 'not-applicable', Details: i.inst === 'impaired' ? [{ Name: 'reachability', Status: 'failed' }] : [{ Name: 'reachability', Status: 'passed' }] } })) }); }
    case 'start-instances': case 'stop-instances': case 'reboot-instances': { const i = one(); if (!i) return E('An error occurred (InvalidInstanceID.Malformed) when calling the operation: Invalid id: "' + (ids[0] || '') + '"'); const prev = i.state; const r = S.ec2Op(c.env, v.split('-')[0], { id: i.id }); if (r) return err(r); return v === 'reboot-instances' ? '' : J({ [v === 'start-instances' ? 'StartingInstances' : 'StoppingInstances']: [{ InstanceId: i.id, CurrentState: { Name: v === 'start-instances' ? 'pending' : 'stopping' }, PreviousState: { Name: prev } }] }); }
    case 'describe-security-groups': { const g = (flag(t, 'group-ids') || '').split(/[ ,]/).filter(Boolean); return J({ SecurityGroups: Object.keys(A.sgs).filter(k => !g.length || g.includes(k)).map(k => ({ GroupId: k, GroupName: A.sgs[k].name, Description: A.sgs[k].desc, IpPermissions: A.sgs[k].in.map(r => ({ IpProtocol: r.proto, FromPort: +r.port || 0, ToPort: +r.port || 0, IpRanges: r.src.startsWith('sg-') ? [] : [{ CidrIp: r.src, Description: r.desc }], UserIdGroupPairs: r.src.startsWith('sg-') ? [{ GroupId: r.src }] : [] })) })) }); }
    case 'authorize-security-group-ingress': case 'revoke-security-group-ingress': { const r = S.ec2Op(c.env, v.startsWith('auth') ? 'sgadd' : 'sgdel', { sg: flag(t, 'group-id'), proto: flag(t, 'protocol') || 'tcp', port: flag(t, 'port'), cidr: flag(t, 'cidr') || flag(t, 'source-group'), desc: '' }); return r ? err(r) : J({ Return: true }); }
    case 'describe-addresses': return J({ Addresses: Object.values(A.eips).map(e => ({ PublicIp: e.ip, AllocationId: e.id, InstanceId: e.inst || undefined, Domain: 'vpc' })) });
    case 'allocate-address': { const id = S.ec2Op(c.env, 'eipalloc', {}); return J({ PublicIp: A.eips[id].ip, AllocationId: id, Domain: 'vpc' }); }
    case 'associate-address': { const i = one(); if (!i) return E('An error occurred (MissingParameter): --instance-id is required'); const r = S.ec2Op(c.env, 'eipassoc', { id: i.id, alloc: flag(t, 'allocation-id') || flag(t, 'public-ip') }); return r ? err(r) : J({ AssociationId: 'eipassoc-0' + c.env.tick + 'ab' }); }
    case 'disassociate-address': { const e = Object.values(A.eips).find(x => x.ip === flag(t, 'public-ip') || ('eipassoc' && x.inst)); if (!e) return err('InvalidAssociationID.NotFound: not found'); const r = S.ec2Op(c.env, 'eipdisassoc', { id: e.inst }); return r ? err(r) : ''; }
    case 'release-address': { const r = S.ec2Op(c.env, 'eiprelease', { alloc: flag(t, 'allocation-id') }); return r ? err(r) : ''; }
    case 'describe-route-tables': return J({ RouteTables: Object.keys(A.rtbs).map(k => ({ RouteTableId: k, Tags: [{ Key: 'Name', Value: A.rtbs[k].name }], Associations: Object.keys(A.subnets).filter(s => A.subnets[s].rtb === k).map(s => ({ SubnetId: s })), Routes: A.rtbs[k].routes.map(r => ({ DestinationCidrBlock: r.dest, [r.target === 'local' ? 'GatewayId' : r.target.startsWith('nat') ? 'NatGatewayId' : 'GatewayId']: r.target, State: 'active' })) })) });
    case 'create-route': case 'replace-route': { const r = S.ec2Op(c.env, 'route', { rtb: flag(t, 'route-table-id'), dest: flag(t, 'destination-cidr-block'), target: flag(t, 'nat-gateway-id') || flag(t, 'gateway-id'), replace: v === 'replace-route' }); return r ? err(r) : J({ Return: true }); }
    case 'delete-route': { const r = S.ec2Op(c.env, 'routedel', { rtb: flag(t, 'route-table-id'), dest: flag(t, 'destination-cidr-block') }); return r ? err(r) : ''; }
    case 'describe-nat-gateways': return J({ NatGateways: Object.keys(A.nats).map(k => ({ NatGatewayId: k, SubnetId: A.nats[k].subnet, State: A.nats[k].state, NatGatewayAddresses: [{ PublicIp: A.nats[k].ip }] })) });
    case 'describe-subnets': return J({ Subnets: Object.keys(A.subnets).map(k => ({ SubnetId: k, CidrBlock: A.subnets[k].cidr, AvailabilityZone: A.subnets[k].az, MapPublicIpOnLaunch: A.subnets[k].autoPub, Tags: [{ Key: 'Name', Value: A.subnets[k].name }] })) });
    case 'describe-volumes': return J({ Volumes: Object.values(A.vols).map(x => ({ VolumeId: x.id, Size: x.size, VolumeType: x.type, State: x.state, Attachments: x.inst ? [{ InstanceId: x.inst, Device: x.dev, State: 'attached' }] : [] })) });
    case 'create-snapshot': { const id = S.ec2Op(c.env, 'snap', { vol: flag(t, 'volume-id'), desc: flag(t, 'description') }); if (!/^snap-/.test(id)) return err(id); return J({ SnapshotId: id, VolumeId: flag(t, 'volume-id'), State: 'pending', Description: flag(t, 'description') || '' }); }
    case 'describe-snapshots': return J({ Snapshots: Object.values(A.snaps).map(x => ({ SnapshotId: x.id, VolumeId: x.vol, State: x.state, StartTime: x.started, Description: x.desc, VolumeSize: x.size })) });
    case 'describe-key-pairs': return J({ KeyPairs: Object.keys(A.keys).map(k => ({ KeyName: k, KeyFingerprint: A.keys[k].fp })) });
    case 'get-console-output': { const i = one(); if (!i) return err('InvalidInstanceID.NotFound: not found'); return J({ InstanceId: i.id, Output: (i.console || '[    0.000000] Linux version 5.15.0-1051-aws\n[  OK  ] Reached target Multi-User System.\nUbuntu 22.04.4 LTS ' + i.name + ' ttyS0') }); }
    case 'modify-instance-attribute': { const i = one(); const r = S.ec2Op(c.env, 'type', { id: i && i.id, type: flag(t, 'instance-type') }); return r ? err(r) : ''; }
    default: return E('aws: error: argument operation: Invalid choice. The simulator supports describe-instances, describe-instance-status, start-/stop-/reboot-instances, describe-security-groups, authorize-/revoke-security-group-ingress, allocate-address, associate-address, describe-addresses, describe-route-tables, create-route, replace-route, describe-nat-gateways, describe-subnets, describe-volumes, create-snapshot, describe-snapshots, describe-key-pairs, get-console-output');
  }
});
S.commandNames.push('aws');
})();
