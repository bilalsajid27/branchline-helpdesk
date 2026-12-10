/* Branchline Help Desk: Microsoft 365 admin (simulated) and AWS EC2 (simulated) tickets. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g;
const HQ = 'Head Office, Lahore', DOM = S.M365DOM;
const U = (env, sam) => Object.values(env.m365.users).find(u => u.sam === sam);
const upnOf = name => name.toLowerCase().replace(/\s+/g, '.') + '@' + DOM;
const acted = (env, type, target) => S.actIndex(env, type, target);
const M365 = 'Microsoft 365 admin center (simulated): browser bookmark "M365 admin", https://admin.m365.example. PowerShell on HQ-IT-01 also works: Connect-MgGraph (users, licences, MFA) and Connect-ExchangeOnline (mailboxes).';
const AWS = 'AWS console (simulated): browser bookmark "AWS console", https://console.aws.example (region ap-south-1). The aws CLI is configured on HQ-IT-01, and the key pair file is C:\\Users\\it.tech\\.ssh\\kh-ops.pem.';
const ORD = 'i-0a1b2c3d4e5f60001', DB = 'i-0a1b2c3d4e5f60002';

/* ================= Microsoft 365 ================= */
T(1, 'Microsoft 365', v => {
  const upn = upnOf(v.name);
  return {
  title: 'New starter has no email or Teams', branch: HQ, priority: 'Medium', reporter: { name: 'Tehreem Zaidi', role: 'HR Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + M365,
  body: v.name + ' (' + v.title + ') started today. The account was created yesterday, but Outlook says "no mailbox" and Teams will not open. Head office staff get Microsoft 365 Business Standard.',
  setup(env) { const u = H.user(env, { sam: v.sam, name: v.name, code: 'HQ', title: v.title, groups: ['GG-HQ-' + v.dept, 'GG-ERP-Users'] }); const x = S.m365Add(env, { sam: v.sam, name: v.name, title: v.title, dept: v.dept }, []); x.usage = ''; x.mfa.methods = []; x.mfa.mustRegister = true; },
  evidence: [
    { re: new RegExp('view m365 users ' + upn.replace('.', '\\.') + '|get-mguser(licensedetail)?\\b.*' + upn.split('@')[0].replace('.', '\\.'), 'i'), note: v.name + ': no licences assigned and no usage location set.', clue: 'M365 admin > Users > Active users > ' + v.name + ' (Account and Licenses tabs)' },
    { re: /view m365 lic|get-mgsubscribedsku/i, note: 'Business Standard (O365_BUSINESS_PREMIUM): 2 licences available.', clue: 'M365 admin > Billing › Licenses (or Get-MgSubscribedSku)' }
  ],
  chat: { open: H.first(v.name) + ' is sitting at the desk with nothing to do. Outlook says there is no mailbox. Can you fix it?', topics: [
    { q: 'Which country does ' + H.first(v.name) + ' work in?', a: 'Pakistan, here at head office in Lahore.', k: /country|location|where/i }],
    verify: { ok: 'Outlook opened and Teams works. Thanks!', no: env => { const u = S.m365U(env, upn); return !u.lic.length ? 'Still "no mailbox".' : !u.lic.includes('BS') ? 'Email works but there is no Teams or Office apps. Is that the right licence?' : 'Hmm, still not working.'; } } },
  works: env => { const u = S.m365U(env, upn); return u.lic.includes('BS') && !!u.mailbox; },
  penalties: [{ test: env => S.m365U(env, upn).usage && S.m365U(env, upn).usage !== 'PK', pts: 10, msg: 'Set the wrong usage location. It must be the country where the user works (PK).' }],
  causes: ['Outlook is not installed', 'No Microsoft 365 licence (and usage location) was assigned to the new account', 'The password is wrong', 'Teams is down'], cause: 1,
  keywords: ['licence', 'license', 'usage location', 'business standard', 'mailbox'],
  hints: ['M365 admin > Users > Active users > ' + v.name + ': look at the Licenses and apps tab, and at Account > Usage location.',
    g('Account tab > Usage location: Pakistan (PK) > Save changes. A licence cannot be assigned without it.', 'Connect-MgGraph then Update-MgUser -UserId ' + upn + ' -UsageLocation PK'),
    g('Licenses and apps: tick Microsoft 365 Business Standard > Save changes.', 'Set-MgUserLicense -UserId ' + upn + ' -AddLicenses @{SkuId="O365_BUSINESS_PREMIUM"} -RemoveLicenses @()'),
    'The mailbox is created when the licence is assigned. Ask HR (Chat) to have ' + H.first(v.name) + ' reopen Outlook.'],
  lesson: 'In Microsoft 365, the licence creates the services (Exchange mailbox, Teams, Office apps). A user needs a usage location before a licence can be assigned, because some services differ by country. Check how many licences are free first (Billing > Licenses).',
  model: v.name + ' had no licence and no usage location. Set usage location PK, assigned Microsoft 365 Business Standard (1 left free). Mailbox provisioned; user confirmed Outlook and Teams work.',
  solve: ['Connect-MgGraph', 'Get-MgUser -UserId ' + upn, 'Get-MgSubscribedSku', 'Update-MgUser -UserId ' + upn + ' -UsageLocation PK', 'Set-MgUserLicense -UserId ' + upn + ' -AddLicenses @{SkuId="O365_BUSINESS_PREMIUM"} -RemoveLicenses @()', '?']
  };
}, [{ name: 'Ahsan Raza', sam: 'araza', title: 'Recruitment Officer', dept: 'HR' }]);

T(1, 'Microsoft 365', v => ({
  title: 'New phone: cannot approve the sign-in request', branch: H.where('GUL'), priority: 'Medium', reporter: { name: v.name, role: v.role }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + M365 + ' Policy: before resetting anyone\'s MFA, verify who you are talking to (call back on the number in the HR record, or confirm with their manager).',
  body: v.name + ' got a new phone over the weekend. Outlook on the PC asks to approve a sign-in in the Authenticator app, but the old phone was traded in. The new phone has no Authenticator account.',
  setup(env) { env.flags = env.flags || {}; env.flags.mfaVerified = false; },
  evidence: [
    { re: new RegExp('view m365 auth|get-mguserauthenticationmethod.*' + U0(v).split('@')[0].replace('.', '\\.'), 'i'), note: H.first(v.name) + '\'s only MFA method is Microsoft Authenticator on the old iPhone.', clue: 'M365 admin > Entra › Authentication methods (or Get-MgUserAuthenticationMethod)' },
    { re: /view m365 signins|get-mgauditlogsignin/i, note: 'Sign-in logs: interrupted, "MFA required, user did not approve" from the branch.', clue: 'M365 admin > Sign-in logs' }
  ],
  chat: { open: 'I traded my old phone in. Now Outlook keeps asking me to approve on the app, and I cannot! Please reset it.', topics: [
    { q: 'Before I reset it, I will call you back on the number in your HR record. OK?', a: 'Sure, call me. (You call the number in the HR file and ' + H.first(v.name) + ' answers.) Yes, it is me.', k: /call|verify|identity|confirm|back/i, act: env => { env.flags.mfaVerified = true; S.act(env, 'id-verify', v.sam); } },
    { q: 'Do you have the Authenticator app on the new phone?', a: 'I installed it, but it is empty.', k: /app|install|authenticator/i }],
    verify: { ok: 'It asked me to set up the Authenticator again, I scanned the QR code and I am in. Thanks!', no: env => { const u = U(env, v.sam); return u.mfa.state === 'Disabled' ? 'I got in without any approval... is that okay?' : 'It still asks me to approve on the old phone.'; } } },
  works: env => { const u = U(env, v.sam); return u.mfa.mustRegister && !u.mfa.methods.some(m => /iPhone/.test(m.detail)); },
  penalties: [{ test: env => { const r = Math.max(acted(env, 'm365-mfareset', U(env, v.sam).upn), acted(env, 'm365-mfadel', U(env, v.sam).upn)); return r >= 0 && (acted(env, 'id-verify', v.sam) < 0 || acted(env, 'id-verify', v.sam) > r); }, pts: 25, msg: 'Reset MFA without verifying the caller first. "I got a new phone" is the classic social-engineering line.' },
    { test: env => U(env, v.sam).mfa.state === 'Disabled', pts: 20, msg: 'Turned MFA off for the user instead of making them register again.' }],
  causes: ['The account is locked', 'The only MFA method is on a phone the user no longer has', 'The password expired', 'Outlook needs reinstalling'], cause: 1,
  keywords: ['mfa', 'authenticator', 'verify identity', 're-register', 'authentication methods'],
  hints: ['First verify the caller: Chat > "Before I reset it, I will call you back on the number in your HR record."',
    'M365 admin > Entra › Authentication methods > ' + v.name + ': the old iPhone is the only method.',
    g('Click "Require re-register MFA" (this removes the old methods and asks for setup at next sign-in).', 'Connect-MgGraph, Get-MgUserAuthenticationMethod -UserId ' + U0(v) + ', then Remove-MgUserAuthenticationMicrosoftAuthenticatorMethod -UserId ' + U0(v) + ' -MicrosoftAuthenticatorAuthenticationMethodId <Id>'),
    'Ask the user (Chat) to sign in again: it will show "More information required" and the QR code for the new phone.'],
  lesson: 'MFA resets are a favourite attacker trick, so verify identity through a separate trusted channel first. Then remove the lost method (or require re-registration) so the user sets up the new phone. Never just turn MFA off.',
  model: 'Verified caller by call-back to HR number. Removed lost Authenticator (old iPhone) and required MFA re-registration. User registered new phone and signed in.',
  solve: ['#0', 'Connect-MgGraph', 'Get-MgUserAuthenticationMethod -UserId ' + U0(v), '@m365 mfareset upn=' + U0(v), '?']
}), [{ name: 'Laiba Tirmizi', sam: 'ltirmizi', role: 'Area Manager - Lahore' }]);
function U0(v) { return upnOf(v.name); }

T(2, 'Microsoft 365', v => {
  const upn = upnOf(v.name), box = 'orders@' + DOM;
  return {
  title: 'Give a colleague access to the Online Orders mailbox', branch: HQ, priority: 'Medium', reporter: { name: 'Maryam Hussain', role: 'Area Manager - Karachi' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + M365,
  body: v.name + ' is taking over online order queries. She needs to read the Online Orders shared mailbox (' + box + ') in Outlook and reply AS orders@, so customers see the shared address, not her own.',
  setup(env) {},
  evidence: [
    { re: /view m365 exo|get-mailboxpermission.*orders|get-recipientpermission.*orders/i, note: 'Online Orders shared mailbox: nobody has Full Access or Send As at the moment.', clue: 'M365 admin > Exchange › Mailboxes > Online Orders > Delegation' }
  ],
  chat: { open: 'Can ' + H.first(v.name) + ' get the orders@ mailbox in her Outlook today? She must reply as orders@, not from her own email.', topics: [
    { q: 'Should replies show "on behalf of" ' + H.first(v.name) + '?', a: 'No, customers should only see orders@karakhouse.example.', k: /behalf|show|from/i }],
    verify: { ok: H.first(v.name) + ' says Online Orders appeared in Outlook and her test reply came from orders@. Great.', no: env => { const sh = S.m365Shared(env, 'orders'); return !sh.full.includes(upn) ? 'The mailbox does not appear in her Outlook.' : !sh.sendAs.includes(upn) ? 'She can read it, but replying gives "You don\'t have permission to send as this sender".' : 'Hmm.'; } } },
  works: env => { const sh = S.m365Shared(env, 'orders'); return sh.full.includes(upn) && sh.sendAs.includes(upn); },
  penalties: [{ test: env => ['accounts', 'hr'].some(b => S.m365Shared(env, b).full.includes(upn)), pts: 20, msg: 'Gave access to the wrong shared mailbox.' }],
  causes: ['She needs a new licence', 'She has no Full Access or Send As permission on the shared mailbox', 'Outlook cache is full', 'The mailbox is over quota'], cause: 1,
  keywords: ['shared mailbox', 'full access', 'send as', 'delegation', 'automapping'],
  hints: ['M365 admin > Exchange › Mailboxes > Online Orders > Delegation: who has Read and manage (Full Access) and Send as?',
    g('Read and manage (Full Access) > Add ' + v.name + ' > Save. Outlook adds the mailbox automatically (automapping).', 'Connect-ExchangeOnline then Add-MailboxPermission -Identity ' + box + ' -User ' + upn + ' -AccessRights FullAccess -AutoMapping $true'),
    g('Send as > Add ' + v.name + ' > Save. (Send on behalf would show "on behalf of", which is not wanted.)', 'Add-RecipientPermission -Identity ' + box + ' -Trustee ' + upn + ' -AccessRights SendAs -Confirm:$false'),
    'Ask (Chat) for a test reply. Outlook can take a few minutes to show the mailbox.'],
  lesson: 'Shared mailboxes have no password or licence of their own (up to 50 GB). Full Access lets someone open and read it; Send As lets them send as the mailbox address; Send on Behalf shows "X on behalf of Y". Give what the job needs.',
  model: 'Granted ' + v.name + ' Full Access (automapping) and Send As on orders@. Test reply came from orders@.',
  solve: ['Connect-ExchangeOnline', 'Get-MailboxPermission -Identity ' + box, 'Add-MailboxPermission -Identity ' + box + ' -User ' + upn + ' -AccessRights FullAccess -AutoMapping $true', 'Add-RecipientPermission -Identity ' + box + ' -Trustee ' + upn + ' -AccessRights SendAs -Confirm:$false', '?']
  };
}, [{ name: 'Nimra Gill' }]);

T(2, 'Microsoft 365', v => {
  const nu = upnOf(v.nu), old = upnOf(v.leaver), mgr = upnOf('Sadia Rehman');
  return {
  title: 'No licences left for the new finance officer', branch: HQ, priority: 'High', reporter: { name: 'Sadia Rehman', role: 'Finance Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + M365 + ' Finance policy: a leaver\'s mailbox is kept for 1 year and their manager gets access to it.',
  body: v.nu + ' starts in Finance today but "there are no licences available". ' + v.leaver + ' left Finance last Friday (AD account disabled). Do not buy more licences. Sadia needs access to ' + H.first(v.leaver) + '\'s old emails for supplier history.',
  setup(env) { H.user(env, { sam: v.sam, name: v.nu, code: 'HQ', title: 'Finance Officer', groups: ['GG-HQ-Finance'] }); const x = S.m365Add(env, { sam: v.sam, name: v.nu, title: 'Finance Officer', dept: 'Finance' }, []); env.m365.skus.BS.total -= S.m365Free(env, 'BS'); const l = env.ad.users[v.lsam]; if (l) l.enabled = false; U(env, v.lsam).mailbox.size = 7.4 * 1073741824; },
  evidence: [
    { re: /view m365 lic|get-mgsubscribedsku/i, note: 'Business Standard: 0 licences available (all assigned).', clue: 'M365 admin > Billing › Licenses' },
    { re: new RegExp('view m365 users ' + old.split('@')[0].replace('.', '\\.') + '|get-mguser.*' + v.lsam + '|get-mailbox.*' + old.split('@')[0], 'i'), note: v.leaver + ' (left Friday) still holds a Business Standard licence and a 7.4 GB mailbox.', clue: 'M365 admin > Users > ' + v.leaver }
  ],
  chat: { open: H.first(v.nu) + ' cannot get email: "no licences available". And remember I still need ' + H.first(v.leaver) + '\'s old supplier emails!', topics: [
    { q: 'Can we just delete ' + H.first(v.leaver) + '\'s account?', a: 'No! I need those emails for at least a year.', k: /delete|remove/i },
    { q: 'Do you want ' + H.first(v.leaver) + '\'s mailbox in your Outlook?', a: 'Yes please, read access is enough.', k: /outlook|access|mailbox/i }],
    verify: { ok: H.first(v.nu) + ' has email now, and ' + H.first(v.leaver) + '\'s mailbox is in my Outlook. Thank you!', no: env => { const n = S.m365U(env, nu); const sh = S.m365Shared(env, old); return !n.lic.includes('BS') ? H.first(v.nu) + ' still has no licence.' : !sh ? 'Where are ' + H.first(v.leaver) + '\'s emails? I cannot see them.' : !sh.full.includes(mgr) ? 'I do not see ' + H.first(v.leaver) + '\'s mailbox in my Outlook.' : 'Hmm.'; } } },
  works: env => { const n = S.m365U(env, nu); const sh = S.m365Shared(env, old); return n.lic.includes('BS') && !!sh && sh.full.includes(mgr); },
  penalties: [{ test: env => { const o = S.m365U(env, old); return !!o.mailbox && !!o.mailbox.unlicensedSince && !o.converted; }, pts: 30, msg: 'Removed the leaver\'s licence before converting the mailbox to shared: an unlicensed user mailbox is deleted after 30 days.' },
    { test: env => S.m365U(env, old).converted && S.actIndex(env, 'm365-lic', old) >= 0 && S.actIndex(env, 'm365-lic', old) < S.actIndex(env, 'm365-convert', old), pts: 15, msg: 'Took the licence off before converting the mailbox (risky order: convert first, then remove the licence).' }],
  causes: ['Microsoft is out of licences', 'All licences are in use, one of them by a leaver whose mailbox could be converted to shared', 'The new user is blocked', 'Finance has its own licence pool'], cause: 1,
  keywords: ['shared mailbox', 'convert', 'licence', 'leaver', 'full access'],
  hints: ['M365 admin > Billing › Licenses: how many Business Standard licences are free? Then look at ' + v.leaver + ' in Users.',
    g('Convert the leaver\'s mailbox first: Users > ' + v.leaver + ' > Mail > Convert to shared mailbox. Shared mailboxes under 50 GB need no licence.', 'Connect-ExchangeOnline then Set-Mailbox -Identity ' + old + ' -Type Shared'),
    g('Now free the licence: ' + v.leaver + ' > Licenses and apps > untick Business Standard > Save. Then give it to ' + v.nu + ' (set Usage location PK first).', 'Set-MgUserLicense -UserId ' + old + ' -AddLicenses @() -RemoveLicenses @("O365_BUSINESS_PREMIUM"), then Update-MgUser -UserId ' + nu + ' -UsageLocation PK and Set-MgUserLicense -UserId ' + nu + ' -AddLicenses @{SkuId="O365_BUSINESS_PREMIUM"} -RemoveLicenses @()'),
    g('Give Sadia Full Access to the converted mailbox: Exchange › Mailboxes > ' + v.leaver + ' > Delegation > Read and manage > Add.', 'Add-MailboxPermission -Identity ' + old + ' -User ' + mgr + ' -AccessRights FullAccess -AutoMapping $true')],
  lesson: 'Leaver process in Microsoft 365: convert the mailbox to shared (keeps the mail, needs no licence under 50 GB), delegate access to the manager, then remove the licence and reuse it. Removing the licence first starts a 30-day countdown to mailbox deletion.',
  model: 'No Business Standard licences free. Converted ' + v.leaver + '\'s mailbox to shared, gave Sadia Full Access, removed the licence, then set usage location and assigned Business Standard to ' + v.nu + '. Both confirmed.',
  solve: ['Connect-MgGraph', 'Get-MgSubscribedSku', 'Connect-ExchangeOnline', 'Get-Mailbox -Identity ' + old, 'Set-Mailbox -Identity ' + old + ' -Type Shared', 'Add-MailboxPermission -Identity ' + old + ' -User ' + mgr + ' -AccessRights FullAccess -AutoMapping $true', 'Set-MgUserLicense -UserId ' + old + ' -AddLicenses @() -RemoveLicenses @("O365_BUSINESS_PREMIUM")', 'Update-MgUser -UserId ' + nu + ' -UsageLocation PK', 'Set-MgUserLicense -UserId ' + nu + ' -AddLicenses @{SkuId="O365_BUSINESS_PREMIUM"} -RemoveLicenses @()', '?']
  };
}, [{ nu: 'Mahnoor Sheikh', sam: 'msheikh', leaver: 'Fariha Haider', lsam: 'fhaider' }]);

T(1, 'Microsoft 365', v => {
  const upn = upnOf(v.name);
  return {
  title: 'Designer cannot upload to the Menu Design team', branch: HQ, priority: 'Low', reporter: { name: v.name, role: 'Graphic Designer' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + M365,
  body: v.name + ' (new graphic designer, Marketing) can open the Menu Design SharePoint site through a link, but the team does not appear in Teams and uploading new menu artwork says "access denied". Rida Paracha (Marketing Manager) approved her joining the team.',
  setup(env) { H.user(env, { sam: v.sam, name: v.name, code: 'HQ', title: 'Graphic Designer', groups: ['GG-HQ-Marketing'] }); S.m365Add(env, { sam: v.sam, name: v.name, title: 'Graphic Designer', dept: 'Marketing' }, ['BS']); env.m365.skus.BS.total++; env.m365.groups['menu design'].site.visitors.push(upn); },
  evidence: [
    { re: /view m365 groups menu|get-teamuser/i, note: 'Menu Design members: Rida and Saba only. ' + H.first(v.name) + ' was added as a site Visitor (read only), not a team member.', clue: 'M365 admin > Teams & groups > Menu Design > Members and Site tabs' }
  ],
  chat: { open: 'I can see the Menu Design files, but upload says access denied and there is no team in Teams.', topics: [
    { q: 'Who gave you the link?', a: 'Saba shared the site with me "as a visitor" last week.', k: /link|who|share/i }],
    verify: { ok: 'Menu Design appeared in Teams and I uploaded the new paratha poster. Thanks!', no: 'Still access denied on upload.' } },
  works: env => env.m365.groups['menu design'].members.includes(upn),
  lasting: [{ ok: env => !env.m365.groups['menu design'].site.visitors.includes(upn), msg: 'Left the extra read-only Visitor permission on the site. Access should come from team membership only, or it gets messy at the next access review.' }],
  penalties: [{ test: env => env.m365.groups['menu design'].owners.includes(upn), pts: 10, msg: 'Made her an owner. She only needs to be a member.' }],
  causes: ['Her licence lacks SharePoint', 'She has read-only site access instead of team membership', 'The file is too big', 'Teams needs reinstalling'], cause: 1,
  keywords: ['team', 'member', 'microsoft 365 group', 'sharepoint', 'visitor'],
  hints: ['M365 admin > Teams & groups > Menu Design: Members tab (is she there?) and Site tab (what permission does she have?).',
    g('Members > Add member > ' + v.name + ' (Member, not Owner) > Save.', 'Connect-MicrosoftTeams then Add-TeamUser -GroupId "Menu Design" -User ' + upn),
    'Site tab: remove her separate Visitor (read) entry; membership already gives edit rights.',
    'Ask her (Chat) to restart Teams; new teams can take a few minutes to show.'],
  lesson: 'A Team, its SharePoint site and its mailbox all belong to one Microsoft 365 group. Add people to the group (members edit, owners manage) instead of sharing the site separately, so access stays in one place.',
  model: 'Added ' + v.name + ' to Menu Design as member (approved by Rida). Removed the separate read-only site Visitor grant. She can see the team and upload.',
  solve: ['=view m365 groups menu design members', 'Connect-MicrosoftTeams', 'Add-TeamUser -GroupId "Menu Design" -User ' + upn, '@m365 siteperm group=menu design user=' + upn + ' remove=true', '?']
  };
}, [{ name: 'Areeba Siddiqui', sam: 'asiddiqui' }]);

T(3, 'Microsoft 365', v => {
  const upn = upnOf(v.name);
  return {
  title: 'Payroll mailbox compromised: suppliers got fake bank details', branch: HQ, priority: 'Critical', reporter: { name: 'Anam Mirza', role: 'Chief Financial Officer' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + M365,
  body: 'Two suppliers called: an email from ' + v.name + ' (Payroll Officer) asked them to update our bank details. ' + H.first(v.name) + ' never sent it, and says she clicked a "shared document" link yesterday and typed her password. Contain this now, then get her working again.',
  setup(env) {
    const u = U(env, v.sam); const t = env.m365;
    u.mfa.methods.push({ id: 'ph-9f31', type: 'Phone (SMS)', detail: '+31 6 1234 9901', def: false, added: '04/12/2026 22:47' });
    u.rules.push({ id: 'r-77', name: '..', desc: 'If subject or body contains "invoice" or "bank" or "payment" then move to RSS Feeds and mark as read', move: 'RSS Feeds', enabled: true }, { id: 'r-78', name: 'Sync', desc: 'Forward all messages', fwd: 'pay.records@freemail.example', enabled: true });
    u.fwd = 'pay.records@freemail.example'; u.fwdKeep = true;
    t.signins.push({ user: upn, time: '04/12/2026 22:41', app: 'Office web', ip: '185.220.101.7', loc: 'Amsterdam, NL', status: 'Success', mfa: 'MFA completed (Authenticator push approved)' }, { user: upn, time: '05/12/2026 03:12', app: 'Exchange ActiveSync', ip: '185.220.101.7', loc: 'Amsterdam, NL', status: 'Success', mfa: 'SMS +31 6 1234 9901' });
    t.audit.push({ time: '04/12/2026 22:47', by: upn, op: 'User registered security info (Phone)', target: upn }, { time: '04/12/2026 22:52', by: upn, op: 'New-InboxRule', target: upn }, { time: '04/12/2026 22:53', by: upn, op: 'Set-Mailbox ForwardingSmtpAddress', target: upn });
  },
  evidence: [
    { re: /view m365 signins|get-mgauditlogsignin/i, note: 'Sign-ins from 185.220.101.7 (Amsterdam) since 22:41 yesterday: MFA push approved, then SMS to a +31 number.', clue: 'M365 admin > Sign-in logs (filter on the user)' },
    { re: new RegExp('view m365 auth|get-mguserauthenticationmethod', 'i'), note: 'An extra MFA method was added by the attacker: Phone +31 6 1234 9901.', clue: 'Entra › Authentication methods > ' + v.name },
    { re: /get-inboxrule|view m365 users \S*mail|view m365 exo/i, note: 'Inbox rules hide invoice/bank/payment mail in RSS Feeds and forward everything to pay.records@freemail.example; mailbox forwarding is set too.', clue: 'Users > ' + v.name + ' > Mail tab (forwarding), or Get-InboxRule -Mailbox ' + upn },
    { re: /view m365 audit/i, note: 'Audit log: security info registered, New-InboxRule and forwarding set from the attacker session.', clue: 'M365 admin > Audit log' }
  ],
  chat: { open: 'This is a disaster. Lock it down now and tell me when ' + H.first(v.name) + ' can work again.', topics: [
    { q: 'Does ' + H.first(v.name) + ' have a Dutch phone number?', a: 'No! She has one phone, a Pakistani number, with the Authenticator app.', k: /phone|number|\+31|dutch|netherlands/i },
    { q: 'Should I warn the suppliers?', a: 'Finance is calling them now. You handle the account.', k: /supplier|warn/i }],
    verify: { ok: 'Good: IT security confirms the attacker is out, the rules and forwarding are gone, and ' + H.first(v.name) + ' is signed in with her new password.', no: env => { const u = U(env, v.sam); if (u.blocked) return H.first(v.name) + ' still cannot sign in. Once it is clean she needs to work.'; if (u.fwd || u.rules.length) return 'Mail is still being copied out!'; if (u.mfa.methods.some(m => /\+31/.test(m.detail))) return 'The attacker\'s phone can still approve sign-ins.'; if (acted(env, 'm365-pw', upn) < 0) return 'The attacker still knows her password.'; return 'Did you kill the attacker\'s existing sessions?'; } } },
  works: env => { const u = U(env, v.sam); return !u.blocked && !u.fwd && !u.rules.length && !u.mfa.methods.some(m => /\+31/.test(m.detail)) && acted(env, 'm365-pw', upn) >= 0 && acted(env, 'm365-revoke', upn) >= 0; },
  lasting: [{ ok: env => acted(env, 'm365-block', upn) >= 0, msg: 'Did not block sign-in while cleaning up: the attacker could keep working in the mailbox during the investigation.' }],
  penalties: [{ test: env => !U(env, v.sam).mfa.methods.some(m => m.type === 'Microsoft Authenticator'), pts: 10, msg: 'Deleted her real Authenticator as well; only the attacker\'s phone method had to go.' }],
  causes: ['A mail server bug', 'Phished credentials and MFA approval: the attacker added an MFA phone, hidden inbox rules and forwarding', 'The suppliers were hacked', 'A virus on her PC'], cause: 1,
  keywords: ['block sign-in', 'revoke sessions', 'password reset', 'mfa method', 'inbox rule', 'forwarding', 'sign-in logs'],
  hints: ['Contain first: M365 admin > Users > ' + v.name + ' > Block sign-in, then "Sign out of all sessions" (Revoke-MgUserSignInSession). Investigate in Sign-in logs and Audit log.',
    g('Reset her password (Reset password, require change), and remove the attacker\'s MFA phone: Entra › Authentication methods > delete Phone +31...', 'Update-MgUser -UserId ' + upn + ' -PasswordProfile @{Password="Kh-Reset#2026x"; ForceChangePasswordNextSignIn=$true}; Get-MgUserAuthenticationMethod -UserId ' + upn + '; Remove-MgUserAuthenticationPhoneMethod -UserId ' + upn + ' -PhoneAuthenticationMethodId ph-9f31'),
    g('Mail tab > Email forwarding: turn off > Save. Then remove the inbox rules "..", "Sync".', 'Connect-ExchangeOnline; Set-Mailbox -Identity ' + upn + ' -ForwardingSmtpAddress $null; Get-InboxRule -Mailbox ' + upn + '; Remove-InboxRule -Mailbox ' + upn + ' -Identity ..'),
    'When everything is clean, unblock sign-in and ask the CFO (Chat) to confirm she can work.'],
  lesson: 'Business email compromise response: contain (block sign-in, revoke sessions), remove persistence (password, attacker MFA methods, inbox rules, forwarding), check the logs for what was done, then restore access. Attackers add their own MFA and hidden rules so a password reset alone is not enough.',
  model: v.name + ' phished: sign-ins from 185.220.101.7 (NL), attacker added SMS MFA +31..., inbox rules hiding payment mail and forwarding to freemail, mailbox forwarding. Blocked sign-in, revoked sessions, reset password, removed attacker phone method, removed both rules and forwarding, unblocked. Finance informed suppliers.',
  solve: ['=view m365 signins', '@m365 block upn=' + upn, 'Connect-MgGraph', 'Revoke-MgUserSignInSession -UserId ' + upn, 'Update-MgUser -UserId ' + upn + ' -PasswordProfile @{Password="Kh-Reset#2026x"; ForceChangePasswordNextSignIn=$true}', 'Get-MgUserAuthenticationMethod -UserId ' + upn, 'Remove-MgUserAuthenticationPhoneMethod -UserId ' + upn + ' -PhoneAuthenticationMethodId ph-9f31', 'Connect-ExchangeOnline', 'Set-Mailbox -Identity ' + upn + ' -ForwardingSmtpAddress $null', 'Get-InboxRule -Mailbox ' + upn, 'Remove-InboxRule -Mailbox ' + upn + ' -Identity ..', 'Remove-InboxRule -Mailbox ' + upn + ' -Identity Sync', '=view m365 audit', '@m365 block upn=' + upn + ' v=false', '?']
  };
}, [{ name: 'Iqra Kazmi', sam: 'ikazmi' }]);

/* ================= AWS EC2 ================= */
const ordL = env => env.linux['kh-online-orders'];
T(1, 'AWS EC2', v => ({
  title: 'Online ordering website is down this morning', branch: HQ, priority: 'Critical', reporter: { name: 'Bushra Awan', role: 'Cloud Engineer' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + AWS + ' The website orders.karakhouse.example runs on the EC2 instance kh-online-orders.',
  body: 'Customers get "site can\'t be reached" on orders.karakhouse.example since 06:00. Someone in finance ran a "cost saving" script last night. Breakfast orders are being lost.',
  setup(env) { const A = env.aws; const id = S.ec2Op(env, 'eipalloc', {}); S.ec2Op(env, 'eipassoc', { id: ORD, alloc: id }); env.actions = []; S.ec2Op(env, 'stop', { id: ORD }); env.actions = []; A.events.push({ time: '2026-12-05 01:00', who: 'finance-reports (IAM user)', ev: 'StopInstances ' + ORD + ' (script: stop-idle-instances.py)' }); },
  evidence: [
    { re: /view ec2 inst|describe-instances|describe-instance-status/i, note: 'kh-online-orders is "stopped" since 01:00. Its Elastic IP is still attached, so the address will not change.', clue: 'AWS console > EC2 › Instances (Instance state column)' },
    { re: /view ec2 dash|view ec2 .*events/i, note: 'Event: StopInstances by the finance-reports script at 01:00.', clue: 'AWS console > EC2 Dashboard (recent events)' }
  ],
  chat: { open: 'Orders site is dead. Can you bring it back? I am stuck in a meeting.', topics: [
    { q: 'Should that finance script be allowed to stop production?', a: 'No. I will take its stop permission away after this. Just get the site up.', k: /script|finance|permission/i }],
    verify: { ok: 'Site is up and orders are coming in. Thanks!', no: env => { const i = S.ec2Inst(env, ORD); return i.state !== 'running' ? 'Still down.' : 'It says running but the site still does not load.'; } } },
  works: env => S.ec2PublicReach(env, S.ec2Inst(env, ORD), 443).ok && S.resolve(env, env.machines['HQ-IT-01'], 'orders.karakhouse.example').ip === S.ec2Inst(env, ORD).eip,
  penalties: [{ test: env => !S.ec2Inst(env, ORD).eip, pts: 20, msg: 'Removed the Elastic IP: the public address and DNS would change.' }],
  causes: ['The website code crashed', 'The instance was stopped by a script', 'The domain expired', 'AWS is down'], cause: 1,
  keywords: ['ec2', 'instance state', 'start', 'elastic ip', 'status checks'],
  hints: ['AWS console > EC2 › Instances: what is the Instance state of kh-online-orders?',
    g('Select it > Instance state > Start instance. Wait for Running and "2/2 checks passed".', 'aws ec2 start-instances --instance-ids ' + ORD),
    'The Elastic IP keeps the same public address after a stop/start, so DNS does not need changing. Check with aws ec2 describe-instance-status --instance-ids ' + ORD,
    'Ask Bushra (Chat) to confirm orders are coming in.'],
  lesson: 'An EC2 instance that is stopped costs no compute but serves nothing. Status checks (system + instance) must both pass. Without an Elastic IP, a stop/start gives a new public IP; with one, the address stays.',
  model: 'kh-online-orders stopped at 01:00 by finance cost script. Started instance; 2/2 checks passed; EIP unchanged so DNS OK. Site up. Bushra to remove StopInstances from the script\'s IAM permissions.',
  solve: ['aws ec2 describe-instances --instance-ids ' + ORD, 'aws ec2 start-instances --instance-ids ' + ORD, 'aws ec2 describe-instance-status --instance-ids ' + ORD, '?']
}), [{}]);

T(2, 'AWS EC2', v => ({
  title: 'Cannot SSH to the orders server after the internet line failover', branch: HQ, priority: 'High', reporter: { name: 'Bushra Awan', role: 'Cloud Engineer' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + AWS + ' HQ has two internet lines: main 203.0.113.10 and backup 198.51.100.22 (KH-FW01 failed over to the backup line this morning).',
  body: 'The orders API on kh-online-orders hung (website shows "502 Bad Gateway"). The fix is to restart the kh-orders service, but SSH from head office times out. The website itself still loads its error page.',
  setup(env) { env.officeIp = '198.51.100.22'; const L = ordL(env); L.services['kh-orders'].active = false; L.services['kh-orders'].failed = true; (L.journal['kh-orders'] = L.journal['kh-orders'] || []).push('Dec 05 07:58:02 kh-online-orders kh-orders[1832]: worker timeout (pid:1832), database pool exhausted', 'Dec 05 07:58:03 kh-online-orders systemd[1]: kh-orders.service: Main process exited, code=killed, status=9/KILL', 'Dec 05 07:58:03 kh-online-orders systemd[1]: kh-orders.service: Failed with result \'signal\'.'); env.pfw.gwState = 'WAN2 (backup) active since 07:40'; },
  evidence: [
    { re: /view ec2 sg|describe-security-groups/i, note: 'kh-web-sg allows SSH (22) only from 203.0.113.10/32, the main line. Today HQ goes out through 198.51.100.22.', clue: 'AWS console > Security groups > kh-web-sg > Inbound rules' },
    { re: /ssh\b.*13\.|ssh .*kh-ops/i, note: 'SSH from HQ times out (packets dropped, not refused): typical of a security group block.', clue: 'Try ssh -i C:\\Users\\it.tech\\.ssh\\kh-ops.pem ubuntu@<public IP>' },
    { re: /systemctl status kh-orders|journalctl.*kh-orders/i, note: 'kh-orders failed at 07:58 (worker timeout, killed).', clue: 'On the instance: systemctl status kh-orders' }
  ],
  chat: { open: 'I need kh-orders restarted, but SSH just hangs from the office. Can you take it?', topics: [
    { q: 'Can I open SSH to everyone (0.0.0.0/0) to get in quickly?', a: 'Absolutely not. Bots scan port 22 all day. Only our office IPs.', k: /0\.0\.0\.0|everyone|anywhere|all/i },
    { q: 'Which IP are we using now?', a: 'The firewall dashboard says the backup line, 198.51.100.22.', k: /ip|which|line|address/i }],
    verify: { ok: 'Orders API is back, website works. And SSH from the backup line is allowed now, nice.', no: env => ordL(env).services['kh-orders'].active ? 'Hmm, still a problem.' : 'Still 502 Bad Gateway.' } },
  works: env => ordL(env).services['kh-orders'].active && S.ec2PublicReach(env, S.ec2Inst(env, ORD), 443).ok,
  lasting: [{ ok: env => env.aws.sgs['sg-0web'].in.some(r => r.port === '22' && r.src === '203.0.113.10/32'), msg: 'Removed the main-line SSH rule; when HQ fails back to the main line, SSH breaks again. Keep both /32 rules.' }],
  penalties: [{ test: env => env.aws.sgs['sg-0web'].in.some(r => r.port === '22' && /\/0$|\/8$|\/16$/.test(r.src)), pts: 30, msg: 'Opened SSH to a wide range (e.g. 0.0.0.0/0). Only the office /32 addresses should be allowed.' }],
  causes: ['The key file is wrong', 'The security group only allows SSH from the main office IP, and HQ now uses the backup line', 'The instance is stopped', 'SSH service is down'], cause: 1,
  keywords: ['security group', 'ssh', '/32', 'backup line', 'systemctl restart'],
  hints: ['AWS console > EC2 › Security groups > kh-web-sg > Inbound rules: where is SSH (22) allowed from? Compare with the office IP in use now (198.51.100.22).',
    g('Edit inbound rules > Add rule: SSH, TCP 22, Source 198.51.100.22/32, description "HQ backup line" > Save rules. Keep the main-line rule.', 'aws ec2 authorize-security-group-ingress --group-id sg-0web --protocol tcp --port 22 --cidr 198.51.100.22/32'),
    'ssh -i C:\\Users\\it.tech\\.ssh\\kh-ops.pem ubuntu@<public IP of kh-online-orders> (EC2 > Instances shows it).',
    'sudo systemctl restart kh-orders, check systemctl status kh-orders and journalctl -u kh-orders, exit, and ask Bushra (Chat) to test.'],
  lesson: 'Security groups are allow-lists: no matching rule means the packet is silently dropped, so SSH "times out" instead of being refused. Allow admin ports only from known /32 office addresses, and remember backup lines have different IPs.',
  model: 'SSH timed out: kh-web-sg allowed 22 only from 203.0.113.10/32, HQ on backup line 198.51.100.22. Added 22 from 198.51.100.22/32 (kept main rule). SSH in, kh-orders failed (worker timeout) -> restarted, active. Website OK.',
  solve: ['aws ec2 describe-security-groups --group-ids sg-0web', 'aws ec2 authorize-security-group-ingress --group-id sg-0web --protocol tcp --port 22 --cidr 198.51.100.22/32', 'ssh -i C:\\Users\\it.tech\\.ssh\\kh-ops.pem ubuntu@13.233.71.45', 'systemctl status kh-orders', 'sudo systemctl restart kh-orders', 'exit', '?']
}), [{}]);

T(2, 'AWS EC2', v => ({
  title: 'Payment callbacks fail after every server restart', branch: HQ, priority: 'High', reporter: { name: 'Bushra Awan', role: 'Cloud Engineer' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + AWS + ' The payment provider only accepts requests from IP addresses on its allow-list, and our DNS name orders.karakhouse.example follows the instance automatically.',
  body: 'After last night\'s maintenance (stop/start for a resize), card payments fail: the payment provider rejects our server because its public IP changed again. This happened last month too. Give the server an address that never changes, then tell me which IP to send to the provider.',
  setup(env) { const i = S.ec2Inst(env, ORD); i.pub = '13.234.18.201'; S.ec2Sync(env); },
  evidence: [
    { re: /view ec2 inst|describe-instances/i, note: 'kh-online-orders has an auto-assigned public IP 13.234.18.201 (it was 13.233.71.45 before the stop/start). No Elastic IP.', clue: 'EC2 › Instances > kh-online-orders > Details (Public IPv4, Elastic IP)' },
    { re: /view ec2 eip|describe-addresses/i, note: 'Elastic IPs: none allocated.', clue: 'EC2 › Network & Security › Elastic IPs' }
  ],
  chat: { open: 'Payments are failing again because the IP changed. Please make it permanent. Which IP do I give the payment provider?', topics: [
    { q: 'The new permanent IP is ready. Please send it to the payment provider.', a: env => { const i = S.ec2Inst(env, ORD); return i.eip ? 'Got it, ' + i.eip + '. Sent to the provider; they added it.' : 'Which IP? I only see the normal one, which will change again.'; }, k: /permanent|ready|send|provider|elastic/i, act: env => { const i = S.ec2Inst(env, ORD); if (i.eip) { env.flags = env.flags || {}; env.flags.payAllow = i.eip; S.act(env, 'pay-allowlist', i.eip); } } }],
    verify: { ok: 'Test payment went through. And next stop/start it will keep the same IP. Perfect.', no: env => { const i = S.ec2Inst(env, ORD); return !i.eip ? 'It is still the auto-assigned IP.' : !(env.flags || {}).payAllow ? 'The provider still has the old IP. Did you tell me the new one?' : 'Still failing.'; } } },
  works: env => { const i = S.ec2Inst(env, ORD); return !!i.eip && i.state === 'running' && (env.flags || {}).payAllow === i.eip; },
  causes: ['The payment provider is down', 'The instance has no Elastic IP, so its public IP changes at every stop/start', 'The SSL certificate expired', 'The security group blocks the provider'], cause: 1,
  keywords: ['elastic ip', 'allocate', 'associate', 'public ip', 'stop start'],
  hints: ['EC2 › Instances > kh-online-orders > Details: Public IPv4 address vs Elastic IP address.',
    g('EC2 › Elastic IPs > Allocate Elastic IP address > Allocate.', 'aws ec2 allocate-address --domain vpc'),
    g('Select the new address > Actions > Associate Elastic IP address > Instance: kh-online-orders > Associate.', 'aws ec2 associate-address --instance-id ' + ORD + ' --allocation-id <eipalloc-...>'),
    'Tell Bushra the new IP (Chat) so the payment provider adds it to their allow-list.'],
  lesson: 'Auto-assigned public IPs are released when an instance stops. An Elastic IP is a static public address you own and attach to an instance; it survives stop/start. (Unattached Elastic IPs cost money, so release ones you do not use.)',
  model: 'Public IP changed after stop/start (no EIP). Allocated Elastic IP and associated with kh-online-orders; DNS follows; sent new IP to payment provider via Bushra. Test payment OK.',
  solve: ['aws ec2 describe-addresses', '@ec2 eipalloc', 'aws ec2 describe-addresses', '@ec2 eipassoc id=' + ORD + ' alloc=eipalloc-07c4a9', '#0', '?']
}), [{}]);

T(3, 'AWS EC2', v => ({
  title: 'Patch the private database server safely', branch: HQ, priority: 'High', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ' + AWS + ' kh-orders-db (172.31.2.30) is in a PRIVATE subnet: no public IP. Reach it through kh-online-orders (the bastion): ssh -A forwards your key so you can hop on. Private subnets reach the internet through the NAT gateway nat-0kh01.',
  body: 'Security wants the OpenSSL/OpenSSH updates on kh-orders-db this week. Last attempt: "apt update" failed with "Temporary failure resolving archive.ubuntu.com". Change policy: take an EBS snapshot BEFORE patching a database server, and make sure PostgreSQL is running afterwards.',
  setup(env) { const L = env.linux['kh-orders-db']; L.pkgs.upgradable = 23; env.aws.rtbs['rtb-0prv'].routes = env.aws.rtbs['rtb-0prv'].routes.filter(r => r.dest !== '0.0.0.0/0'); env.aws.events.push({ time: '2026-11-28 18:20', who: 'contractor', ev: 'DeleteRoute rtb-0prv 0.0.0.0/0 ("cleanup unused routes")' }); },
  evidence: [
    { re: /apt (update|upgrade)|ping|curl/i, on: 'kh-orders-db', note: 'On kh-orders-db, apt cannot reach the internet: "Temporary failure resolving".', clue: 'On kh-orders-db: sudo apt update' },
    { re: /view ec2 rt|describe-route-tables/i, note: 'kh-private-rt has only the local route: the 0.0.0.0/0 -> nat-0kh01 route was deleted by a contractor on 28/11.', clue: 'VPC › Route tables > kh-private-rt > Routes' },
    { re: /view ec2 vol|describe-volumes/i, note: 'kh-orders-db disk: vol-0' + DB.slice(-5) + 'r (no recent snapshot).', clue: 'EC2 › Elastic Block Store › Volumes' }
  ],
  chat: { open: 'Please get the DB patched today, out of hours is fine. Snapshot first, that is the rule.', topics: [
    { q: 'Is a short PostgreSQL restart OK now?', a: 'Yes, now is fine, the site is quiet. Just make sure it comes back.', k: /restart|reboot|downtime|ok/i }],
    verify: { ok: 'Security scan shows kh-orders-db fully patched, PostgreSQL is up and the snapshot is there. Thank you.', no: env => { const L = env.linux['kh-orders-db']; return L.pkgs.upgradable ? 'The scan still shows ' + L.pkgs.upgradable + ' missing updates.' : !L.services.postgresql.active ? 'PostgreSQL is down!' : 'Still waiting on a reboot (the kernel was updated).'; } } },
  works: env => { const L = env.linux['kh-orders-db']; return !L.pkgs.upgradable && L.services.postgresql.active && !L.rebootNeeded; },
  lasting: [{ ok: env => S.ec2Route(env, S.ec2Inst(env, DB), '8.8.8.8') === 'nat-0kh01', msg: 'The private route table still has no default route through the NAT gateway, so the next patch run fails too.' }],
  penalties: [{ test: env => { const s = Object.values(env.aws.snaps).filter(x => x.inst === DB); const up = S.actIndex(env, 'lx-upgrade', 'kh-orders-db'); const sn = S.actIndex(env, 'ec2-snap', 'vol-0' + DB.slice(-5) + 'r'); return up >= 0 && (!s.length || sn < 0 || sn > up); }, pts: 30, msg: 'Patched the database server without taking a snapshot first (change policy).' },
    { test: env => S.ec2Route(env, S.ec2Inst(env, DB), '8.8.8.8').startsWith('igw-'), pts: 25, msg: 'Pointed the private subnet at the internet gateway: private instances must use the NAT gateway.' }],
  causes: ['Ubuntu mirrors are down', 'The private route table lost its default route to the NAT gateway', 'The DB has no DNS', 'apt is broken'], cause: 1,
  keywords: ['private subnet', 'nat gateway', 'route table', 'bastion', 'ssh -A', 'snapshot', 'apt upgrade'],
  hints: [g('Snapshot first: EC2 › Volumes > the kh-orders-db volume > Actions > Create snapshot (description "pre-patch").', 'aws ec2 create-snapshot --volume-id vol-0' + DB.slice(-5) + 'r --description "pre-patch kh-orders-db"'),
    g('VPC › Route tables > kh-private-rt > Routes: no 0.0.0.0/0. Edit routes > Add route 0.0.0.0/0, target NAT gateway nat-0kh01 > Save changes.', 'aws ec2 create-route --route-table-id rtb-0prv --destination-cidr-block 0.0.0.0/0 --nat-gateway-id nat-0kh01'),
    'Hop through the bastion: ssh -A -i C:\\Users\\it.tech\\.ssh\\kh-ops.pem ubuntu@<kh-online-orders public IP>, then ssh ubuntu@172.31.2.30.',
    'On the DB: sudo apt update, sudo apt upgrade -y, then sudo reboot (kernel update). Reconnect and check systemctl status postgresql.'],
  lesson: 'Private subnets have no public IPs; outbound internet goes via a NAT gateway route (0.0.0.0/0 -> nat-...). Admins reach them through a bastion with agent forwarding (ssh -A) so the private key never leaves your PC. Always snapshot before patching data servers, and reboot when the kernel changes.',
  model: 'Snapshot of kh-orders-db volume taken (pre-patch). Private route table missing 0.0.0.0/0 (deleted 28/11): re-added via nat-0kh01. Bastion hop (ssh -A), apt update/upgrade (23 pkgs), reboot, postgresql active. Scan clean.',
  solve: ['aws ec2 describe-volumes', 'aws ec2 create-snapshot --volume-id vol-0' + DB.slice(-5) + 'r --description "pre-patch kh-orders-db"', 'aws ec2 describe-route-tables', 'aws ec2 create-route --route-table-id rtb-0prv --destination-cidr-block 0.0.0.0/0 --nat-gateway-id nat-0kh01', 'ssh -A -i C:\\Users\\it.tech\\.ssh\\kh-ops.pem ubuntu@13.233.71.45', 'ssh ubuntu@172.31.2.30', 'sudo apt update', 'sudo apt upgrade -y', 'sudo reboot', 'ssh -A -i C:\\Users\\it.tech\\.ssh\\kh-ops.pem ubuntu@13.233.71.45', 'ssh ubuntu@172.31.2.30', 'systemctl status postgresql', 'exit', 'exit', '?']
}), [{}]);
})();
