/* Branchline Help Desk: Microsoft Dynamics 365 (simulated) support and admin tickets.
   Real-life style: the ticket says what the user sees. The tech finds the facts in the Power Platform admin center,
   the Dynamics 365 settings pages, the Microsoft 365 admin center, PowerShell and by asking people. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g;
const HQ = 'Head Office, Lahore', DOM = S.M365DOM;
const CAT = 'Dynamics 365';
const upnOf = name => name.toLowerCase().replace(/\s+/g, '.') + '@' + DOM;
const P = env => S.d365Env(env, 'prod'), UAT = env => S.d365Env(env, 'uat');
const acted = (env, type, target) => S.actIndex(env, type, target);
const TOOLS = 'Tools: browser bookmarks "Dynamics 365" (KH-Prod app, Settings in the left menu), "Power Platform admin" and "M365 admin". PowerShell on HQ-IT-01: Add-PowerAppsAccount (Power Platform admin module) and Connect-MgGraph.';
const BAN = 'You are on HQ-IT-01. Microsoft Dynamics 365 (simulated). ' + TOOLS;
/* a person who uses Dynamics, created for the ticket */
function person(env, o) {
  S.d365Ensure(env);
  H.user(env, { sam: o.sam, name: o.name, code: o.code || 'HQ', title: o.title, groups: ['GG-HQ-' + (o.dept || 'Sales').replace(/\s+/g, '')] });
  let m = S.m365U(env, o.sam); if (!m) { m = S.m365Add(env, { sam: o.sam, name: o.name, title: o.title, dept: o.dept || 'Sales' }, ['BS']); env.m365.skus.BS.total++; }
  if (o.lic) { m.lic.push(o.lic); env.m365.skus[o.lic].total++; }
  if (o.sg) env.m365.groups['sg-d365-prod'].members.push(m.upn);
  if (o.bu) { const e = P(env); e.users[m.upn] = { upn: m.upn, name: o.name, title: o.title, bu: o.bu, roles: (o.roles || []).slice(), status: o.status || 'Enabled', access: 'Read-Write', created: o.created || '02/06/2026' }; e.mailboxes[m.upn] = { addr: m.upn, owner: o.name, approved: o.approved !== false, tested: o.approved !== false, inc: o.approved === false ? 'Not Run' : 'Success', out: o.approved === false ? 'Not Run' : 'Success', act: o.approved === false ? 'Not Run' : 'Success', enabled: true, kind: 'User' }; }
  return m;
}
const OPEN = (env, upn) => S.d365Open(env, 'prod', upn);
/* what the IT docs (intranet) say about Dynamics, on every Dynamics ticket */
const DOCS = [{ kind: 'svc', title: 'Dynamics 365 (Sales and Customer Service)', text: 'Environments: KH-Prod (live) and KH-UAT (sandbox for testing releases). Access to each environment is limited to its Entra security group. Licences: Dynamics 365 Sales Enterprise (sales) or Customer Service Enterprise (complaints team). Business units: Corporate Catering (Catering - Lahore, Catering - Karachi), Customer Service, Finance. Automations (cloud flows, integrations) must run as the service account, never as a person. Releases are built in KH-UAT and imported into KH-Prod as managed solutions.' }];

/* ======================= L1 ======================= */
T(1, CAT, v => {
  const upn = upnOf(v.name);
  return {
  title: 'New sales executive cannot get into Dynamics 365', branch: HQ, priority: 'High', reporter: { name: 'Hamza Iqbal', role: 'Head of Corporate Sales' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: v.name + ' started in Corporate Sales this week. When she opens Dynamics 365 she gets an error page and cannot get in. She needs to work on leads and opportunities like the rest of my team. Can you sort it out today?',
  setup(env) { person(env, { sam: v.sam, name: v.name, title: 'Corporate Sales Executive', dept: 'Sales' }); },
  evidence: [
    { re: new RegExp('view m365 users ' + v.sam.replace('k', '\\.?k') + '|view m365 users ' + upn.replace('.', '\\.') + '|get-mguser(licensedetail)?\\b.*' + upn.split('@')[0].replace('.', '\\.'), 'i'), note: H.first(v.name) + ' has Microsoft 365 Business Standard but no Dynamics 365 licence.', clue: 'M365 admin > Users > Active users > ' + v.name + ' > Licenses and apps' },
    { re: /view ppac prod details|get-adminpowerappenvironment|view m365 groups sg-d365-prod|get-mggroupmember.*sg-d365-prod/i, note: 'KH-Prod only admits members of the security group SG-D365-Prod, and ' + H.first(v.name) + ' is not a member.', clue: 'Power Platform admin > Environments > KH-Prod (Security group), or Get-AdminPowerAppEnvironment' },
    { re: /view d365 prod users (hina\.javed|omer\.baig)/i, note: 'Her colleagues in Corporate Sales sit in business unit Corporate Catering with the Salesperson security role.', clue: 'Dynamics 365 > Settings › Users > open a colleague (Hina Javed or Omer Baig)' }
  ],
  chat: { open: H.first(v.name) + ' still cannot open Dynamics. She has been reading the price list all morning.', topics: [
    { q: 'What exactly does the error on her screen say?', a: env => 'She read it out: "' + OPEN(env, upn).msg + '"', k: /error|say|message|screen/i },
    { q: 'What does she need to do in Dynamics, and whose work is it like?', a: 'Exactly what Hina Javed and Omer Baig do: leads, opportunities and quotes for our corporate catering customers. Same team.', k: /need|do|role|like|team/i }],
    verify: { ok: H.first(v.name) + ' is in. She can see the Corporate Catering accounts and has created her first lead. Thanks!', no: env => { const r = OPEN(env, upn); if (!r.ok) return 'She now gets: "' + r.msg + '"'; const u = P(env).users[upn]; return !u.roles.includes('Salesperson') ? 'She can sign in, but there is no "New" button on Leads and she cannot see our accounts.' : 'Hmm, it still does not look right to her.'; } } },
  works: env => { const r = OPEN(env, upn); const u = P(env).users[upn]; return r.ok && !!u && u.roles.includes('Salesperson'); },
  lasting: [{ ok: env => { const u = P(env).users[upn]; return !!u && u.bu === 'Corporate Catering'; }, msg: 'She was left in the root business unit (Karak House). With a Business Unit level role she does not see her own team\'s accounts, and her records do not belong to Corporate Catering.' }],
  penalties: [
    { test: env => { const u = P(env).users[upn]; return !!u && u.roles.some(r => /System Administrator|System Customizer|Sales Manager/.test(r)); }, pts: 25, msg: 'Gave her a higher role than her job needs (least privilege: Salesperson).' },
    { test: env => S.m365U(env, upn).lic.includes('D365CS'), pts: 10, msg: 'Assigned a Customer Service licence: she works in Sales.' }],
  causes: ['Dynamics 365 is down', 'She had no Dynamics 365 licence, was not in the environment\'s security group, and so had no user record or security role in KH-Prod', 'Her password expired', 'Her browser blocks pop-ups'], cause: 1,
  keywords: ['licence', 'license', 'security group', 'security role', 'salesperson', 'business unit', 'environment'],
  hints: ['Ask (Chat) for the exact error. Then check her licences in M365 admin, and in Power Platform admin > Environments > KH-Prod see which security group controls access.',
    g('M365 admin > Users > ' + v.name + ' > Licenses and apps > tick Dynamics 365 Sales Enterprise > Save changes. Then Teams & groups > SG-D365-Prod > Add ' + v.name + '.', 'Set-MgUserLicense -UserId ' + upn + ' -AddLicenses @{SkuId="DYN365_ENTERPRISE_SALES"} -RemoveLicenses @() and New-MgGroupMember -GroupId SG-D365-Prod -DirectoryObjectId ' + upn),
    g('Power Platform admin > Environments > KH-Prod > Users > Add user > ' + upn + ' (this creates her user record now instead of waiting for the background sync).', 'Add-PowerAppsAccount, then Add-AdminPowerAppsSyncUser -EnvironmentName KH-Prod -PrincipalObjectId ' + upn),
    'Dynamics 365 > Settings › Users > ' + v.name + ': Change Business Unit to Corporate Catering FIRST (changing it removes roles), then Manage security roles > Salesperson. Look at a colleague to copy the right setup.'],
  lesson: 'Getting into Dynamics 365 needs four things: a Dynamics licence, membership of the environment\'s security group, a user record in the environment, and a security role. The business unit decides WHICH records a Business Unit level role can see. Copy a colleague doing the same job, never give System Administrator to make an error go away.',
  model: v.name + ' had no Dynamics 365 licence and was not in SG-D365-Prod. Assigned Dynamics 365 Sales Enterprise, added her to SG-D365-Prod, added her user to KH-Prod, moved her to business unit Corporate Catering and assigned Salesperson (same as Hina Javed). She signed in and created a lead.',
  solve: ['#0', 'Connect-MgGraph', 'Get-MgUserLicenseDetail -UserId ' + upn, 'Get-MgSubscribedSku', 'Add-PowerAppsAccount', 'Get-AdminPowerAppEnvironment', 'Set-MgUserLicense -UserId ' + upn + ' -AddLicenses @{SkuId="DYN365_ENTERPRISE_SALES"} -RemoveLicenses @()', 'New-MgGroupMember -GroupId SG-D365-Prod -DirectoryObjectId ' + upn, 'Add-AdminPowerAppsSyncUser -EnvironmentName KH-Prod -PrincipalObjectId ' + upn, '=view d365 prod users hina.javed@' + DOM, '@d365 bu env=prod upn=' + upn + ' bu=Corporate Catering', '@d365 role env=prod upn=' + upn + ' role=Salesperson', '?']
  };
}, [{ name: 'Zara Khan', sam: 'zkhan' }]);

T(1, CAT, v => {
  const upn = upnOf(v.name);
  return {
  title: 'Complaint emails never reach the case in Dynamics', branch: HQ, priority: 'Medium', reporter: { name: v.name, role: 'Customer Service Agent' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'I joined the complaints team last week. When I send an email to a customer from a case in Dynamics it just sits there as "Pending send", and when customers reply, nothing appears on the case. Normal Outlook email works fine. My colleagues do not have this problem.',
  setup(env) { person(env, { sam: v.sam, name: v.name, title: 'Customer Service Agent', dept: 'Customer Service', lic: 'D365CS', sg: true, bu: 'Customer Service', roles: ['KH Customer Service Agent'], approved: false, created: '01/12/2026' });
    const e = P(env); e.records.push({ id: 'CAS-04431', type: 'Case', name: 'Complaint CAS-04431: biryani delivered cold', owner: upn, state: 'Active', bu: 'Customer Service', customer: 'farah.k@mail.example' }); },
  evidence: [
    { re: new RegExp('view d365 prod mailboxes ' + upn.split('@')[0].replace('.', '\\.'), 'i'), note: H.first(v.name) + '\'s mailbox record in Dynamics: email address approval is Pending, incoming and outgoing status Not Run.', clue: 'Dynamics 365 > Settings › Email configuration › Mailboxes > ' + v.name },
    { re: /view d365 prod mailboxes (tahir|nida|yasir)/i, note: 'Her colleagues\' mailboxes are Approved and tested, with incoming and outgoing status Success.', clue: 'Compare with a colleague\'s mailbox (Tahir Shah, Nida Qureshi)' }
  ],
  chat: { open: 'Another customer reply went missing. Can you have a look?', topics: [
    { q: 'Does normal Outlook (outside Dynamics) send and receive?', a: 'Yes, Outlook itself is completely fine.', k: /outlook|normal/i },
    { q: 'When did you start using Dynamics?', a: 'Last Tuesday. IT gave me access that day.', k: /when|start/i }],
    verify: { ok: 'My test email went out and the customer\'s reply is on the case now. Thank you!', no: env => { const mb = P(env).mailboxes[upn]; return !mb.approved ? 'Still "Pending send".' : !mb.tested ? 'Still "Pending send". Does something have to be switched on after approving?' : 'Still nothing.'; } } },
  works: env => { const mb = P(env).mailboxes[upn]; return mb.approved && mb.tested && mb.enabled && mb.inc === 'Success' && mb.out === 'Success'; },
  penalties: [{ test: env => Object.values(P(env).mailboxes).some(m => !m.enabled), pts: 20, msg: 'Disabled a mailbox that was working.' }],
  causes: ['Her Outlook profile is corrupt', 'Her Dynamics mailbox record was never approved and tested, so server-side sync does not process her email', 'The customer\'s email is blocking us', 'Her licence has no Exchange'], cause: 1,
  keywords: ['mailbox', 'server-side sync', 'approve email', 'test and enable', 'pending send'],
  hints: ['Dynamics 365 > Settings › Email configuration › Mailboxes > ' + v.name + ': look at Email address approval and the Incoming/Outgoing status. Compare with a colleague.',
    'Approve Email (needs a Microsoft 365 / Exchange admin: you are one). The record then says Approved.',
    'Test & Enable Mailbox. Wait for incoming, outgoing and appointments status to say Success.',
    'Ask (Chat) her to send a test email from a case.'],
  lesson: 'Dynamics 365 sends and receives email through server-side synchronization: each user has a mailbox record that an admin must approve and then "Test & Enable". New users often get stuck at "Pending send" until that is done. Compare with a working colleague to spot the difference fast.',
  model: v.name + '\'s Dynamics mailbox record was not approved and never tested. Approved the email address, ran Test & Enable Mailbox (incoming/outgoing Success). Test email went out and replies now track to the case.',
  solve: ['=view d365 prod mailboxes ' + upn, '=view d365 prod mailboxes tahir.shah@' + DOM, '@d365 mbx env=prod addr=' + upn + ' do=approve', '@d365 mbx env=prod addr=' + upn + ' do=test', '?']
  };
}, [{ name: 'Mehwish Anjum', sam: 'manjum' }]);

T(1, CAT, v => {
  const lv = upnOf(v.leaver), to = upnOf('Hina Javed');
  return {
  title: 'Leaver\'s customers and deals have no owner in Dynamics', branch: HQ, priority: 'Medium', reporter: { name: 'Hamza Iqbal', role: 'Head of Corporate Sales' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: v.leaver + ' left on Friday. His customers are calling and nobody can work on their deals because everything is still under his name. Hina is taking over all of his customers. Please move his stuff to her.',
  setup(env) { const m = person(env, { sam: v.lsam, name: v.leaver, title: 'Corporate Sales Executive', dept: 'Sales', lic: 'D365S', sg: true, bu: 'Corporate Catering', roles: ['Salesperson'], status: 'Disabled' }); m.blocked = true; const ad = env.ad.users[v.lsam]; if (ad) ad.enabled = false;
    const e = P(env); const add = (type, name, extra) => e.records.push(Object.assign({ id: type.slice(0, 3).toUpperCase() + '-' + (2000 + e.records.length), type, name, owner: lv, state: 'Active', bu: 'Corporate Catering', mine: true }, extra || {}));
    ['Fatima Jinnah Medical University', 'Systems Ltd Lahore', 'Pearl Continental Events', 'Punjab Group of Colleges'].forEach(n => add('Account', n));
    ['Systems Ltd: daily staff lunch', 'PC Events: wedding season 2027', 'PGC: annual convocation dinner'].forEach(n => add('Opportunity', n, { value: 850000 }));
    ['Rizwan Ahmad (Systems Ltd admin)', 'Sara Malik (PC Events)'].forEach(n => add('Contact', n)); },
  evidence: [
    { re: new RegExp('view d365 prod users ' + lv.split('@')[0].replace('.', '\\.'), 'i'), note: v.leaver + '\'s Dynamics user is Disabled and still owns 4 accounts, 3 open opportunities and 2 contacts.', clue: 'Dynamics 365 > Settings › Users > change the view to Disabled Users > ' + v.leaver },
    { re: /view d365 prod users hina/i, note: 'There are two Hinas: Hina Javed (Corporate Sales Executive, Corporate Catering) and Hina Jamil (Sales Coordinator, Catering - Lahore).', clue: 'Dynamics 365 > Settings › Users: search "Hina"' }
  ],
  chat: { open: 'Systems Ltd just called again about their lunch contract. Is Hina able to see Usman\'s deals yet?', topics: [
    { q: 'Which Hina: Hina Javed or Hina Jamil?', a: 'Hina Javed, the corporate sales executive. Hina Jamil is the Lahore coordinator, not her.', k: /which|hina|javed|jamil/i },
    { q: 'Should his account be switched back on so she can use it?', a: 'No, he has left. Just give his customers to Hina.', k: /enable|switch|account|login/i }],
    verify: { ok: 'Hina sees all of Usman\'s customers and deals under her name now. Thank you.', no: env => { const e = P(env); const mine = e.records.filter(r => r.mine); return mine.some(r => r.owner === upnOf('Hina Jamil')) ? 'Hina Javed cannot see them, but Hina Jamil just asked me why she got a pile of corporate accounts!' : 'Hina still cannot see his deals.'; } } },
  works: env => P(env).records.filter(r => r.mine).every(r => r.owner === to),
  penalties: [{ test: env => P(env).records.some(r => r.mine && r.owner === upnOf('Hina Jamil')), pts: 20, msg: 'Gave the records to the wrong Hina (Hina Jamil).' },
    { test: env => !S.m365U(env, lv).blocked || P(env).users[lv].status === 'Enabled', pts: 30, msg: 'Re-enabled a leaver\'s account. Never do that to move data.' }],
  causes: ['Hina has the wrong security role', 'The leaver\'s records were never reassigned, so they still belong to his disabled user', 'The accounts were deleted', 'Dynamics is slow'], cause: 1,
  keywords: ['reassign records', 'owner', 'disabled user', 'leaver'],
  hints: ['Dynamics 365 > Settings › Users: switch the view to Disabled Users and open ' + v.leaver + '. Check which Hina takes over (Chat).',
    'On his user record: Reassign records > Assign to another user > Hina Javed > OK. This moves every record he owns in one go.',
    'Ask (Chat) the manager to have Hina check her accounts and opportunities.'],
  lesson: 'When someone leaves, their Dynamics user is disabled automatically (the Entra account is blocked), but their records keep them as owner. Reassign records from the user record moves everything to one person. Confirm exactly who, because names repeat.',
  model: v.leaver + ' (disabled) still owned 4 accounts, 3 opportunities and 2 contacts. Confirmed with Hamza it is Hina Javed (not Hina Jamil). Used Reassign records to Hina Javed. Leaver account stays disabled.',
  solve: ['=view d365 prod users ' + lv, '=view d365 prod users hina', '#0', '@d365 reassign env=prod from=' + lv + ' to=' + to, '?']
  };
}, [{ leaver: 'Usman Tariq', lsam: 'utariq' }]);

/* ======================= L2 ======================= */
T(2, CAT, v => {
  const upn = upnOf(v.name);
  return {
  title: 'Sales rep sees the wrong city\'s customers after a transfer', branch: H.where('DHA'), priority: 'Medium', reporter: { name: 'Hamza Iqbal', role: 'Head of Corporate Sales' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: v.name + ' moved from our Lahore catering desk to Karachi last week. In Dynamics she still sees the Lahore customers, and none of the Karachi ones she is supposed to look after now.',
  setup(env) { person(env, { sam: v.sam, name: v.name, code: 'DHA', title: 'Catering Sales Executive', dept: 'Sales', lic: 'D365S', sg: true, bu: 'Catering - Lahore', roles: ['Salesperson'] }); },
  evidence: [
    { re: new RegExp('view d365 prod users ' + upn.split('@')[0].replace('.', '\\.'), 'i'), note: H.first(v.name) + '\'s Dynamics user is still in business unit Catering - Lahore (role: Salesperson).', clue: 'Dynamics 365 > Settings › Users > ' + v.name },
    { re: /view d365 prod roles salesperson/i, note: 'Salesperson role: Account Read = Business Unit. People see the accounts of their own business unit only.', clue: 'Dynamics 365 > Settings › Security roles > Salesperson' },
    { re: /view d365 prod users ali\.memon/i, note: 'Ali Memon (Karachi) is in business unit Catering - Karachi with Salesperson.', clue: 'Compare with a Karachi colleague: Ali Memon' }
  ],
  chat: { open: H.first(v.name) + ' still cannot see Engro or Dolmen Mall in Dynamics. She has meetings with them this week.', topics: [
    { q: 'Should she take over Ali\'s Karachi customers?', a: 'No, Ali keeps his customers. She just needs to SEE all Karachi customers like Ali does, and work on the new ones.', k: /take over|ali|owner|reassign/i },
    { q: 'Does she still need to see Lahore customers?', a: 'No, Lahore is not hers any more.', k: /lahore/i }],
    verify: { ok: H.first(v.name) + ' can see the Karachi customers now, and the Lahore ones are gone. Thanks.', no: env => { const u = P(env).users[upn]; if (u.bu !== 'Catering - Karachi') return 'She still sees Lahore customers.'; const r = OPEN(env, upn); return !r.ok ? 'Now she cannot open Dynamics at all: "' + r.msg + '"' : !u.roles.includes('Salesperson') ? 'She opens Dynamics but sees nothing and cannot create anything.' : 'Hmm.'; } } },
  works: env => { const u = P(env).users[upn]; return u.bu === 'Catering - Karachi' && u.roles.includes('Salesperson') && OPEN(env, upn).ok; },
  penalties: [{ test: env => P(env).users[upn].roles.some(r => /Manager|Administrator|Customizer/.test(r)), pts: 25, msg: 'Gave her a bigger role (manager/admin) to "make her see more". The business unit was the problem.' },
    { test: env => acted(env, 'd365-reassign', upnOf('Ali Memon')) >= 0, pts: 20, msg: 'Took Ali Memon\'s customers away from him. She only needed to see them.' }],
  causes: ['Her security role is missing read access', 'Her user is still in the Lahore business unit, and a Business Unit level role only shows that unit\'s records', 'The Karachi accounts are deactivated', 'Her browser cache'], cause: 1,
  keywords: ['business unit', 'change business unit', 'security role', 'salesperson', 'access level'],
  hints: ['Dynamics 365 > Settings › Users > ' + v.name + ': which business unit is she in? Compare with Ali Memon (Karachi).',
    'Settings › Security roles > Salesperson: Account Read is "Business Unit", so the business unit decides what she sees.',
    'On her user record: Change Business Unit > Catering - Karachi > OK.',
    'Changing the business unit REMOVES her security roles. Manage security roles > tick Salesperson again, then ask her to check.'],
  lesson: 'In Dynamics 365, a security role says WHAT you can do and at which level (User, Business Unit, Parent: Child, Organization); the business unit says WHERE that level applies. Moving someone between teams means changing their business unit, which removes their roles, so they must be re-assigned.',
  model: v.name + ' was still in business unit Catering - Lahore. Changed it to Catering - Karachi; that removed her roles, so re-assigned Salesperson. She sees the Karachi accounts and no longer the Lahore ones. Ali keeps ownership of his accounts.',
  solve: ['=view d365 prod users ' + upn, '=view d365 prod roles salesperson', '=view d365 prod users ali.memon@' + DOM, '@d365 bu env=prod upn=' + upn + ' bu=Catering - Karachi', '@d365 role env=prod upn=' + upn + ' role=Salesperson', '?']
  };
}, [{ name: 'Fatima Zaheer', sam: 'fzaheer' }]);

T(2, CAT, v => {
  const upn = upnOf(v.name);
  return {
  title: 'Credit controller cannot edit credit limits in Dynamics', branch: HQ, priority: 'Medium', reporter: { name: 'Sadia Rehman', role: 'Finance Manager' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: v.name + ' moved into credit control this month. She has to set credit limits for our corporate customers, but on the account form the Credit Limit box only shows stars and a little lock. Everything else on the form works.',
  setup(env) { S.d365Ensure(env); },
  evidence: [
    { re: /view d365 prod fsp/i, note: 'Credit Limit and Payment Terms are secured columns. Profiles: Credit Control (read and update) and Finance Viewers (read only). ' + H.first(v.name) + ' is in neither.', clue: 'Dynamics 365 > Settings › Field security profiles' },
    { re: new RegExp('view d365 prod users ' + upn.split('@')[0].replace('.', '\\.'), 'i'), note: H.first(v.name) + ' has the Salesperson role. Security roles do not open secured columns; field security profiles do.', clue: 'Dynamics 365 > Settings › Users > ' + v.name }
  ],
  chat: { open: H.first(v.name) + ' still sees stars on Credit Limit. We have three new corporate customers waiting for limits.', topics: [
    { q: 'Does she only need to see the credit limit, or also change it?', a: 'Change it. Setting limits is her job now.', k: /see|change|edit|update|read/i },
    { q: 'Who else has this access?', a: 'Only credit control. Sales must not be able to change limits.', k: /who|else|sales/i }],
    verify: { ok: H.first(v.name) + ' set the first credit limit. Perfect.', no: env => { const e = P(env); const pr = S.d365Fsp(e, upn); return pr.includes('Finance Viewers') && !pr.includes('Credit Control') ? 'She can see the number now, but the box is greyed out. She cannot change it.' : 'Still stars and a lock.'; } } },
  works: env => S.d365Fsp(P(env), upn).includes('Credit Control'),
  penalties: [{ test: env => !P(env).secured['Account.Credit Limit'], pts: 35, msg: 'Turned off column security on Credit Limit: now every salesperson can change credit limits.' },
    { test: env => P(env).users[upn].roles.includes('System Administrator'), pts: 30, msg: 'Gave her System Administrator (it bypasses field security). Far too much access.' }],
  causes: ['Her Salesperson role lacks Write on Account', 'Credit Limit is a secured column and she is not in the field security profile that may update it', 'The form is customised wrongly', 'Her licence is Team Member'], cause: 1,
  keywords: ['field security', 'field security profile', 'secured column', 'credit control'],
  hints: ['Stars and a lock on one field = column (field) security. Dynamics 365 > Settings › Field security profiles: which profiles exist and who is in them?',
    'Ask (Chat) whether she must only see, or also change, the limit.',
    'Open the Credit Control profile > Users > Add > ' + v.name + '. (Finance Viewers would only let her read it.)',
    'Ask her (Chat) to refresh the account form and try.'],
  lesson: 'Field (column) security protects single sensitive columns. Security roles give access to whole tables; for a secured column the user also needs a field security profile with Read / Update / Create. Do not switch column security off to fix one user: everyone would get the column.',
  model: 'Credit Limit is a secured column. ' + v.name + ' was in no field security profile. Added her to Credit Control (read + update), not Finance Viewers (read only). She set a credit limit.',
  solve: ['=view d365 prod fsp', '=view d365 prod users ' + upn, '#0', '@d365 fsp env=prod profile=Credit Control upn=' + upn, '?']
  };
}, [{ name: 'Anum Haq', sam: 'ahaq' }]);

T(2, CAT, v => {
  const file = 'C:\\Users\\it.tech\\Downloads\\corporate-customers.csv';
  return {
  title: 'Customer import into Dynamics only half worked', branch: HQ, priority: 'Medium', reporter: { name: 'Kiran Shahid', role: 'Sales Operations Analyst' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'I imported our corporate customer list from the old spreadsheet into Dynamics yesterday. It said the import completed, but sales say lots of companies are missing. I emailed you the file (it is in your Downloads).',
  setup(env) {
    const e = P(env); S.d365Ensure(env);
    const cities = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi'];
    const rows = []; for (let i = 1; i <= 300; i++) rows.push(['Corporate Customer ' + String(i).padStart(3, '0') + (i % 7 ? ' Pvt Ltd' : ' (Group)'), cities[i % 4], '042-35' + String(700000 + i * 13), (i % 6 === 0 || i % 31 === 0) && i < 290 ? 'Corporate 2025' : 'Corporate 2026', 100000 + (i % 10) * 25000].join(','));
    env.machines['HQ-IT-01'].files[file] = 'Account Name,City,Main Phone,Price List,Credit Limit\n' + rows.join('\n');
    S.d365Op(env, 'import', { env: 'prod', file });
    const j = e.imports[e.imports.length - 1]; j.by = 'kiran.shahid@' + DOM; j.when = '08/12/2026 16:42';
    e.records.forEach(r => { if (r.imported) r.owner = 'kiran.shahid@' + DOM; });
    env.actions = []; e.audit = [];
    v.n = rows.length; v.names = rows.map(r => r.split(',')[0]);
  },
  evidence: [
    { re: /view d365 prod imports/i, note: 'Import of corporate-customers.csv: 300 rows, 253 created, 47 errors: Price List "Corporate 2025" not found (lookup could not be resolved).', clue: 'Dynamics 365 > Settings › Data management › Imports > corporate-customers.csv > Failures' },
    { re: /view d365 prod pricelists/i, note: 'Price lists in Dynamics: Corporate 2026 and Retail 2026. There is no "Corporate 2025".', clue: 'Dynamics 365 > Settings › Price lists' }
  ],
  chat: { open: 'Sales cannot find a lot of companies in Dynamics. Did my import fail?', topics: [
    { q: 'Which price list should those customers be on?', a: 'Corporate 2026. Last year\'s list was renamed when the new prices started on 1 December. My spreadsheet is older than that.', k: /price|list|2025|2026/i },
    { q: 'Should I import the whole file again?', a: 'Whatever is right, but sales must not end up with every company twice.', k: /again|whole|re-?import/i }],
    verify: { ok: 'All 300 companies are in Dynamics now, and no duplicates. Thanks!', no: env => { const e = P(env); const names = e.records.filter(r => r.type === 'Account').map(r => r.name); const miss = v.names.filter(n => !names.includes(n)).length; const dup = names.length - new Set(names).size; return dup ? 'Now sales see many companies TWICE.' : miss ? miss + ' companies are still missing.' : 'Hmm.'; } } },
  works: env => { const names = P(env).records.filter(r => r.type === 'Account').map(r => r.name); return v.names.every(n => names.includes(n)); },
  penalties: [{ test: env => { const names = P(env).records.filter(r => r.type === 'Account').map(r => r.name); return names.length - new Set(names).size > 0; }, pts: 30, msg: 'Re-imported rows that already existed: duplicate accounts. Import only the failed rows.' }],
  causes: ['The file is too big', 'Rows used a price list name that no longer exists, so the lookup failed for those rows', 'Kiran has no permission to create accounts', 'Dynamics stopped halfway'], cause: 1,
  keywords: ['data import', 'lookup', 'price list', 'error file', 'failed rows', 'duplicate'],
  hints: ['Dynamics 365 > Settings › Data management › Imports > the job: how many rows failed, and why (Failures tab)?',
    'Settings › Price lists: does "Corporate 2025" exist? Ask Kiran (Chat) which price list is right.',
    'In the import job: Download Error Rows. That file holds ONLY the failed rows. Open it (notepad C:\\Users\\it.tech\\Downloads\\corporate-customers-errors.csv) and replace Corporate 2025 with Corporate 2026, then save.',
    'Imports > Import data > pick the fixed errors file. Do not re-import the whole original file: the 253 good rows would be created twice.'],
  lesson: 'Dynamics data imports report "completed" even when rows fail. Always check the Failures of the import job. Lookup columns (like Price List) must match an existing record exactly. Fix and re-import only the failed rows (Download Error Rows) to avoid duplicates.',
  model: 'Import job: 253 created, 47 failed because Price List "Corporate 2025" no longer exists (renamed to Corporate 2026). Downloaded the error rows, replaced the price list name, imported only those 47 rows. 300 accounts, no duplicates.',
  solve: ['=view d365 prod imports', '=view d365 prod pricelists', '#0', '@d365 errfile env=prod job=corporate-customers.csv', '!C:\\Users\\it.tech\\Downloads\\corporate-customers-errors.csv|Corporate 2025|Corporate 2026', '@d365 import env=prod file=C:\\Users\\it.tech\\Downloads\\corporate-customers-errors.csv', '?']
  };
}, [{}]);

T(2, CAT, v => {
  const lv = upnOf(v.leaver), F = 'Case created - send acknowledgement', svc = 'svc.d365flows@' + DOM;
  return {
  title: 'Customers no longer get the "we received your complaint" email', branch: HQ, priority: 'High', reporter: { name: 'Rukhsana Nadeem', role: 'Customer Service Manager' }, start: 'HQ-IT-01',
  banner: BAN + ' Power Automate cloud flows that belong to Dynamics are under Dynamics 365 > Power Automate.', docs: DOCS,
  body: 'When a customer logs a complaint they should get an email with their case number straight away. Since Monday nobody gets it. Two customers called today to ask if we even received their complaint.',
  setup(env) { const m = person(env, { sam: v.lsam, name: v.leaver, title: 'CRM Administrator', dept: 'IT', lic: 'D365S', sg: true, bu: 'Karak House', roles: ['System Administrator'], status: 'Disabled' }); m.blocked = true; const ad = env.ad.users[v.lsam]; if (ad) ad.enabled = false;
    const f = P(env).flows[F]; f.conn = lv; f.connOk = false; for (let i = 0; i < 14; i++) f.runs.push({ when: (7 + Math.floor(i / 5)) + '/12/2026 ' + (9 + i % 8) + ':1' + (i % 6), status: 'Failed', err: 'Unauthorized (401): The connection "Microsoft Dataverse" (' + lv + ') is not valid. The user account is disabled.' });
    for (let i = 0; i < 6; i++) P(env).flows['Case resolved - notify customer'].runs.push({ when: '0' + (3 + i % 4) + '/12/2026 1' + i + ':05', status: 'Succeeded' }); },
  evidence: [
    { re: /view d365 prod flows case created/i, note: 'Flow "' + F + '": 14 failed runs since Monday, 401 Unauthorized: its connection uses ' + lv + ', a disabled account.', clue: 'Dynamics 365 > Power Automate > Cloud flows > ' + F + ' > Run history' },
    { re: new RegExp('view m365 users ' + lv.split('@')[0].replace('.', '\\.') + '|get-mguser.*' + lv.split('@')[0].replace('.', '\\.') + '|view d365 prod users ' + lv.split('@')[0].replace('.', '\\.'), 'i'), note: v.leaver + ' (former CRM administrator) left on Friday; his account was blocked.', clue: 'M365 admin > Users > ' + v.leaver }
  ],
  chat: { open: 'Another customer just asked if we got their complaint. What is going on with the emails?', topics: [
    { q: 'Who set up these automatic emails?', a: 'Noman, our old CRM admin. He left on Friday.', k: /who|set ?up|built|made/i },
    { q: 'Do the customers from since Monday still need their email?', a: 'Yes! They should all get their case number.', k: /since|monday|missed|still|resend/i }],
    verify: { ok: 'New complaints get the email again, and the customers from this week got theirs. Thanks!', no: env => { const f = P(env).flows[F]; return !f.connOk ? 'Still no emails.' : !f.on ? 'Still no emails. Is the flow switched on?' : f.conn === lv ? 'Emails go out again, but IT security just flagged that the flow signs in as Noman, who left last week!' : 'Hmm.'; } } },
  works: env => { const f = P(env).flows[F]; return f.on && f.connOk && f.conn !== lv; },
  lasting: [{ ok: env => !P(env).flows[F].runs.some(r => r.status === 'Failed'), msg: 'The 14 customers who complained since Monday never got their case number. Resubmit the failed runs.' }],
  penalties: [{ test: env => !S.m365U(env, lv).blocked, pts: 40, msg: 'Unblocked a leaver\'s account (a former admin!) to make a flow work.' },
    { test: env => P(env).flows[F].conn === 'it.tech@' + DOM, pts: 10, msg: 'Moved the flow onto your own account. It will break again when you leave. Use the service account.' }],
  causes: ['Exchange is blocking the emails', 'The flow\'s connection ran as a leaver whose account is now disabled, so every run fails Unauthorized', 'Customers type wrong addresses', 'The case form changed'], cause: 1,
  keywords: ['power automate', 'flow', 'connection', 'service account', 'run history', 'resubmit', 'unauthorized'],
  hints: ['Dynamics 365 > Power Automate > Cloud flows > ' + F + ': look at the run history and the error.',
    'The connection is owned by ' + v.leaver + '. Check his account in M365 admin. Ask (Chat) who built it.',
    'Edit the flow\'s connection: choose the service account ' + svc + ' (built for this, never a person) > Save. Then Turn on.',
    'Run history > select the failed runs > Resubmit, so the customers from this week get their email.'],
  lesson: 'Automations that run as a person break when that person leaves. Run flows, connections and integrations under a service account. After fixing, resubmit the failed runs so nobody is missed. Never re-enable a leaver.',
  model: 'Flow "' + F + '" failed 14 times since Monday: its Dataverse connection used ' + v.leaver + ' (left, blocked). Switched the connection to ' + svc + ', turned the flow on, resubmitted the 14 failed runs. Leaver stays blocked.',
  solve: ['=view d365 prod flows case created - send acknowledgement', '=view m365 users ' + lv, '@d365 flow env=prod flow=' + F + ' conn=' + svc, '@d365 flow env=prod flow=' + F + ' on=true', '@d365 flow env=prod flow=' + F + ' resubmit=true', '?']
  };
}, [{ leaver: 'Noman Shafiq', lsam: 'nshafiq' }]);

/* ======================= L3 ======================= */
T(3, CAT, v => {
  const prodUrl = 'https://pricing.karakhouse.example/api/price', uatUrl = 'https://pricing-uat.karakhouse.example/api/price';
  const eff = env => { const x = P(env).envvars.kh_PricingApiUrl; return x.cur || x.def; };
  return {
  title: 'Corporate orders fail to save after last night\'s release', branch: HQ, priority: 'Critical', reporter: { name: 'Hamza Iqbal', role: 'Head of Corporate Sales' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS.concat([{ kind: 'change', title: '08/12/2026 22:00 Release KH Corporate Orders 1.4.0 to KH-Prod (Farhan Khalid)', text: 'New corporate order form and pricing changes. Tested in KH-UAT. Rollback: re-import 1.3.2.' }]),
  body: 'Since this morning nobody can save a corporate catering order in Dynamics. It says "Business Process Error" and an error code, nothing useful. Farhan released the new order form last night. We have 11 orders for tomorrow waiting.',
  setup(env) { const e = P(env); e.envvars.kh_PricingApiUrl.cur = uatUrl; e.solutions.push({ name: 'KH Corporate Orders', ver: '1.4.0', when: '08/12/2026 22:10', by: 'deploy@' + DOM, op: 'Upgrade (managed)', ok: true, note: 'Exported from KH-UAT' }); e.traceSetting = 'Off'; },
  evidence: [
    { re: /view d365 prod solutions/i, note: 'Solution history: KH Corporate Orders 1.4.0 was imported into Prod last night at 22:10 (built in KH-UAT).', clue: 'Dynamics 365 > Settings › Solution history' },
    { re: /view d365 prod trace/i, on: null, note: 'Plug-in trace: KH.Pricing.CalculateOrderPrice failed calling ' + uatUrl + ' (403 Forbidden: the UAT pricing service does not accept Production calls).', clue: 'Settings › Administration › System settings > Customization: set Plug-in trace log to Exception, have the user retry, then Settings › Plug-in trace log' },
    { re: /view d365 prod envvars/i, note: 'Environment variable kh_PricingApiUrl in Prod has a current value pointing at pricing-uat. Its default value is the production URL.', clue: 'Dynamics 365 > Settings › Environment variables' }
  ],
  chat: { open: 'Still "Business Process Error". The kitchen needs these orders by 4 pm!', topics: [
    { q: 'Can you try saving one order again and tell me the exact message?', a: env => { const e = P(env); if (e.traceSetting !== 'Off' && e.steps['KH.Pricing.CalculateOrderPrice: Create of salesorder'].on) { if (eff(env) !== prodUrl) e.trace.push({ when: '09/12/2026 10:' + String(10 + e.trace.length).padStart(2, '0'), type: 'KH.Pricing.CalculateOrderPrice', msg: 'Create of salesorder', depth: 1, err: 'System.Net.Http.HttpRequestException: Response status code does not indicate success: 403 (Forbidden). Request: POST ' + eff(env) + ' . Pricing API rejected the caller: environment KH-Prod is not allowed on the UAT pricing service.' }); } return eff(env) === prodUrl ? 'It saved! With the price filled in.' : 'Same thing: "Business Process Error. An unexpected error occurred from ISV code. (ErrorType = ClientError) Unexpected exception from plug-in (Execute): KH.Pricing.CalculateOrderPrice". Download Log File only has the same text.'; }, k: /again|retry|exact|message|try/i, act: env => S.act(env, 'd365-retry', 'order') },
    { q: 'What was in last night\'s release?', a: 'Farhan said a new order form and "pricing changes". It worked perfectly when we tested it in UAT last week.', k: /release|change|what was/i }],
    verify: { ok: 'Orders save again, and the prices are right. Thank you!', no: env => !P(env).steps['KH.Pricing.CalculateOrderPrice: Create of salesorder'].on ? 'Orders save, but the price is EMPTY on every order! Finance will kill us.' : 'Still "Business Process Error".' } },
  works: env => eff(env) === prodUrl && Object.values(P(env).steps).every(s => s.on),
  lasting: [{ ok: env => P(env).traceSetting !== 'All', msg: 'Left the plug-in trace log on "All": it logs every plug-in run, fills storage and slows the system. Set it back to Exception or Off.' }],
  penalties: [{ test: env => acted(env, 'd365-step') >= 0 && env.actions.some(x => x.type === 'd365-step' && x.on === false), pts: 25, msg: 'Disabled the pricing plug-in to get orders saving: they would save with no price.' },
    { test: env => P(env).users[upnOf('Hamza Iqbal')].roles.includes('System Administrator'), pts: 20, msg: 'Gave the business user System Administrator.' }],
  causes: ['The new order form is broken', 'The release carried a UAT value for the pricing API environment variable, so the pricing plug-in in Prod calls the UAT service and fails', 'The users have the wrong role', 'The pricing plug-in has a code bug'], cause: 1,
  keywords: ['plug-in trace log', 'environment variable', 'solution', 'current value', 'business process error'],
  hints: ['A plug-in error with no detail: turn on tracing. Settings › Administration › System settings > Customization > Enable logging to plug-in trace log: Exception. Then ask (Chat) for a retry.',
    'Settings › Plug-in trace log: read the exception. Which URL does the pricing plug-in call? Compare with Settings › Solution history.',
    'Settings › Environment variables > kh_PricingApiUrl: the current value points at UAT. Remove the current value (so the production default is used) or set it to ' + prodUrl + '.',
    'Ask (Chat) for a retry. Then set the trace log back to Off (or Exception), and tell the developer to keep environment variable values out of the solution.'],
  lesson: 'Plug-in errors show users only "Business Process Error". The plug-in trace log (off by default) shows the real exception. Environment variables hold per-environment settings like URLs; if a solution carries a current value from UAT, it overrides Prod\'s default. Fix the value, never disable the plug-in, which silently breaks the business rule.',
  model: 'After KH Corporate Orders 1.4.0, orders failed with Business Process Error. Enabled plug-in trace (Exception): KH.Pricing called the UAT pricing URL (403). Environment variable kh_PricingApiUrl had a UAT current value from the solution. Removed it so the production default applies. Orders save with prices. Trace log set back; asked Farhan to exclude current values from the solution.',
  solve: ['=view d365 prod solutions', '@d365 trace env=prod v=Exception', '#0', '=view d365 prod trace', '=view d365 prod envvars', '@d365 envvar env=prod name=kh_PricingApiUrl v=(none)', '@d365 trace env=prod v=Off', '?']
  };
}, [{}]);

T(3, CAT, v => {
  const sup = 'support@' + DOM;
  const uatSending = env => { const u = UAT(env); return !(u.admin && !u.bgOps) && u.mailboxes[sup].enabled; };
  return {
  title: 'Customers getting strange "complaint resolved" emails', branch: HQ, priority: 'Critical', reporter: { name: 'Rukhsana Nadeem', role: 'Customer Service Manager' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS.concat([{ kind: 'change', title: '08/12/2026 18:00 Refresh KH-UAT from KH-Prod (Farhan Khalid)', text: 'Full copy for this week\'s regression testing of the complaints process.' }]),
  body: 'Customers are phoning us: this morning they got "your complaint has been resolved" emails for complaints from months ago, and some for complaints that are still open. A few are angry. Please make it stop, now.',
  setup(env) { const u = UAT(env), p = P(env); S.d365Ensure(env);
    u.copies.push({ from: 'KH-Prod', when: '08/12/2026 18:00', by: 'farhan.khalid@' + DOM, kind: 'Full copy (everything, including customer data)' });
    u.records = p.records.map(r => Object.assign({}, r)); u.users = Object.assign({}, p.users); u.mailboxes = JSON.parse(JSON.stringify(p.mailboxes));
    u.flows['Case resolved - notify customer'].runs = Array.from({ length: 38 }, (_, i) => ({ when: '09/12/2026 0' + (8 + Math.floor(i / 20)) + ':' + String(i % 60).padStart(2, '0'), status: 'Succeeded', note: 'Email sent to customer' + (i + 1) + '@mail.example' }));
    u.audit.push({ time: '09/12/2026 08:02', by: 'farhan.khalid@' + DOM, op: 'Bulk resolve: 212 cases (regression test script)', target: 'Case' }); },
  evidence: [
    { re: /view ppac uat|get-adminpowerappenvironment/i, note: 'KH-UAT was copied from KH-Prod yesterday at 18:00 (full copy): its mailboxes and flows came with it.', clue: 'Power Platform admin > Environments > KH-UAT > History' },
    { re: /view d365 uat mailboxes/i, note: 'In KH-UAT the ' + sup + ' mailbox is enabled for server-side sync and sending (status Success).', clue: 'KH-UAT Dynamics (https://khuat.crm.dynamics.example) > Settings › Email configuration › Mailboxes' },
    { re: /view d365 uat flows/i, note: 'KH-UAT flow "Case resolved - notify customer" has sent 38 customer emails since 08:00 (testers bulk-resolved 212 old cases).', clue: 'KH-UAT Dynamics > Power Automate > Cloud flows' }
  ],
  chat: { open: 'My phone will not stop ringing. Have you found it?', topics: [
    { q: 'Can you forward me one of the emails a customer received?', a: '"Your complaint CAS-04412 has been resolved. View it at https://care-uat.karakhouse.example/case/04412". From ' + sup + ', 09:41 today.', k: /forward|email|example|copy|link/i },
    { q: 'Is anyone testing in UAT today?', a: 'Farhan\'s team is running tests in UAT this week, yes. They copied live data yesterday so the tests are realistic.', k: /uat|test/i }],
    verify: { ok: 'No new complaints from customers for 20 minutes, and real support emails from Prod still go out. Thank you. I will send an apology to the customers.', no: env => uatSending(env) ? 'Two more customers just called. It is still happening!' : 'Hmm, the real support emails have stopped too. Customers with live complaints are not getting replies!' } },
  works: env => !uatSending(env) && !P(env).admin && P(env).mailboxes[sup].enabled && P(env).flows['Case resolved - notify customer'].on,
  lasting: [{ ok: env => !UAT(env).mailboxes[sup].enabled, msg: 'The support@ mailbox is still enabled in KH-UAT. The moment admin mode is switched off for the testers, it starts emailing customers again. A sandbox copy must have its mailboxes disabled.' }],
  penalties: [{ test: env => env.actions.some(x => /^d365-(admin|mbxoff|flowon)$/.test(x.type) && x.env === 'prod') || env.actions.some(x => x.type === 'd365-admin' && x.target === 'prod'), pts: 40, msg: 'Changed PRODUCTION (admin mode, mailbox or flows). The emails came from UAT; live customer service needs Prod.' }],
  causes: ['Production flows have a bug', 'KH-UAT was copied from Prod with its support@ mailbox and flows still active, and testing there emails real customers', 'A hacker is sending the emails', 'Exchange is replaying old mail'], cause: 1,
  keywords: ['sandbox', 'copy', 'administration mode', 'background operations', 'server-side sync', 'mailbox', 'uat'],
  hints: ['Ask (Chat) for one of the emails: look at the link. Which environment is it from? Then Power Platform admin > Environments > KH-UAT > History.',
    'Contain it in UAT only: Power Platform admin > Environments > KH-UAT > Edit > Administration mode ON with Background operations OFF (stops flows and email sync).',
    'Make it permanent: KH-UAT Dynamics > Settings › Email configuration › Mailboxes > ' + sup + ' > Disable (no server-side sync in a sandbox).',
    'Do NOT touch KH-Prod. Ask (Chat) to confirm customers stopped getting them and real replies still go out.'],
  lesson: 'Copying Production into a sandbox copies its mailboxes, flows and customer data. Unless the sandbox\'s email is disabled, testing there emails real customers. Contain with administration mode (background operations off) on the SANDBOX, then disable its mailboxes. Post-copy checklist: disable mailboxes, turn off customer-facing flows, change integrations to test endpoints.',
  model: 'Emails linked to care-uat: KH-UAT was fully copied from Prod yesterday 18:00 and testers bulk-resolved 212 cases; UAT\'s support@ mailbox and "Case resolved" flow emailed customers. Put KH-UAT in admin mode with background operations off, disabled support@ in KH-UAT. Prod untouched. Asked Farhan to add a post-copy checklist.',
  solve: ['#0', 'Add-PowerAppsAccount', 'Get-AdminPowerAppEnvironment', '=view d365 uat mailboxes', '=view d365 uat flows', 'Set-AdminPowerAppEnvironmentRuntimeState -EnvironmentName KH-UAT -RuntimeState AdminMode -BackgroundOperationsState Disabled', '@d365 mbx env=uat addr=' + sup + ' do=disable', '?']
  };
}, [{}]);

T(3, CAT, v => {
  const R = 'KH Customer Service Agent', DEP = S.D365 ? S.D365.DEPTHS : [];
  const ok = (e) => ['Read', 'Write'].every(p => DEP.indexOf(e.roles[R].p.Case[p]) >= 2);
  return {
  title: 'Complaints team cannot open most cases since this morning', branch: HQ, priority: 'Critical', reporter: { name: 'Rukhsana Nadeem', role: 'Customer Service Manager' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS.concat([{ kind: 'change', title: '09/12/2026 07:30 Release KH Service Customizations 2.3.0 to KH-Prod (Farhan Khalid)', text: 'Case form and view updates for the complaints team.' }]),
  body: 'Since this morning my agents cannot open most complaints. They get "Record is unavailable", and the complaints queue looks empty to them. I can see everything as the manager. Nobody changed anything on our side.',
  setup(env) { [P(env), UAT(env)].forEach(e => { e.roles[R].p.Case.Read = 'User'; e.roles[R].p.Case.Write = 'User'; e.roles[R].p['Queue item'].Read = 'User'; });
    P(env).solutions.push({ name: 'KH Service Customizations', ver: '2.3.0', when: '09/12/2026 07:30', by: 'deploy@' + DOM, op: 'Upgrade (managed)', ok: true, note: 'Exported from KH-UAT. Components: forms, views, security role KH Customer Service Agent' });
    UAT(env).audit.push({ time: '04/12/2026 15:12', by: 'farhan.khalid@' + DOM, op: 'Security role KH Customer Service Agent: Case Read, Case Write, Queue item Read set to User (testing "agents see only own cases")', target: R }); },
  evidence: [
    { re: /view d365 prod roles kh customer service agent/i, note: 'Role KH Customer Service Agent in Prod: Case Read and Write, and Queue item Read, are User level (only records the agent owns).', clue: 'Dynamics 365 > Settings › Security roles > KH Customer Service Agent > Case row' },
    { re: /view d365 prod solutions/i, note: 'Solution history: KH Service Customizations 2.3.0 imported at 07:30 today; it includes the security role KH Customer Service Agent.', clue: 'Dynamics 365 > Settings › Solution history' },
    { re: /view d365 uat (roles kh customer service agent|audit)/i, note: 'In KH-UAT (where the solution is built) the role was changed on 4 Dec to User level "for testing" and never put back.', clue: 'KH-UAT Dynamics > Settings › Audit log, or Security roles' }
  ],
  chat: { open: 'My agents are sitting idle. Customers are waiting.', topics: [
    { q: 'Can your agents see the cases assigned to them personally?', a: 'Yes, those open. Colleagues\' cases and anything in the Complaints queue are invisible or "Record is unavailable".', k: /own|assigned|personally|their/i },
    { q: 'Should the agents work on each other\'s cases?', a: 'Of course. They pick from the queue and cover for each other all day.', k: /each other|colleague|queue|share/i }],
    verify: { ok: 'The agents see the queue and all complaints again. Thank you!', no: env => ok(P(env)) ? 'They can open cases now, but the queue still looks empty.' : 'Still "Record is unavailable".' } },
  works: env => ok(P(env)) && DEP.indexOf(P(env).roles[R].p['Queue item'].Read) >= 2,
  lasting: [{ ok: env => ok(UAT(env)) && DEP.indexOf(UAT(env).roles[R].p['Queue item'].Read) >= 2, msg: 'The role is still wrong in KH-UAT, where the solution is built. The next release will break Prod again. Fix it at the source too (and tell the developer).' }],
  penalties: [{ test: env => Object.values(P(env).users).some(u => /tahir|nida|yasir/.test(u.upn) && u.roles.some(r => /Manager|Administrator/.test(r))), pts: 30, msg: 'Gave agents the manager or admin role instead of fixing their role.' }],
  causes: ['Agents\' licences expired', 'A solution import from UAT carried a test version of the agent role with Case and Queue item access cut to User level', 'The cases were deleted', 'The queue is broken'], cause: 1,
  keywords: ['security role', 'access level', 'business unit', 'solution import', 'privilege'],
  hints: ['Ask (Chat) what agents CAN see. "Only my own records" = a User level privilege. Settings › Security roles > KH Customer Service Agent: Case and Queue item rows.',
    'Settings › Solution history: what was imported this morning, and from where?',
    'In the role: set Case Read and Write, and Queue item Read, back to Business Unit > Save. (Users get the change at once.)',
    'Fix the same role in KH-UAT so the next release does not undo it, and check the KH-UAT audit log to tell the developer what happened.'],
  lesson: 'Security roles are part of solutions: importing a solution overwrites the role in the target environment. "Only my own records" points to a User level privilege. Fix the privilege level, fix the source environment too, and never hand out manager/admin roles as a shortcut.',
  model: 'KH Service Customizations 2.3.0 (07:30, from UAT) carried a test version of KH Customer Service Agent with Case Read/Write and Queue item Read at User level. Set them back to Business Unit in Prod and in KH-UAT. Agents see the queue again. Informed Farhan (UAT audit 04/12).',
  solve: ['#0', '=view d365 prod roles kh customer service agent', '=view d365 prod solutions', '=view d365 uat audit', '@d365 priv env=prod role=' + R + ' entity=Case priv=Read depth=Business Unit', '@d365 priv env=prod role=' + R + ' entity=Case priv=Write depth=Business Unit', '@d365 priv env=prod role=' + R + ' entity=Queue item priv=Read depth=Business Unit', '@d365 priv env=uat role=' + R + ' entity=Case priv=Read depth=Business Unit', '@d365 priv env=uat role=' + R + ' entity=Case priv=Write depth=Business Unit', '@d365 priv env=uat role=' + R + ' entity=Queue item priv=Read depth=Business Unit', '?']
  };
}, [{}]);
})();
