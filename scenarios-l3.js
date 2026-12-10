/* Branchline Help Desk: L3 (advanced) tickets. Multi-step incidents across systems. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g, ADUC = H.ADUC;
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ---- 1. FBR invoices not issued: clock reset after repair ---- */
T(3, 'POS & FBR', v => {
  const pc = v.code + '-POS-0' + v.n;
  return {
    title: 'FBR invoice numbers not issued on bills', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: v.role }, start: pc,
    banner: 'Remote session to ' + pc + '.',
    body: 'Bills from till ' + v.n + ' print "FBR Invoice No: NOT ISSUED" and no QR code. The other tills are fine. Every bill without an FBR number is a tax compliance problem. ' + v.pending + ' bills affected so far.',
    setup(env) {
      const m = H.pos(env, v.code, v.n, { bridge: { status: 'Stopped' }, fiscal: { pending: v.pending } }); H.srv(env, v.code);
      m.clockBad = true; m.services.W32Time.status = 'Stopped'; m.services.W32Time.start = 'Manual';
      S.ev(m, 'Application', { time: '01/01/2019 08:02:14', type: 'Error', source: 'FbrFiscalBridge', id: 3021, msg: 'TLS handshake with fiscal gateway failed: the remote certificate is not yet valid (NotBefore 2026-03-01, local time 2019-01-01). Bridge stopping. Invoices will queue locally.' });
      S.ev(m, 'System', { time: '01/01/2019 08:00:31', type: 'Warning', source: 'Microsoft-Windows-Kernel-General', id: 1, msg: 'The system time changed. Old: 2019-01-01 08:00:00. CMOS battery may be low.' });
      S.ev(m, 'System', { time: '01/01/2019 08:00:40', type: 'Information', source: 'Service Control Manager', id: 7040, msg: 'The start type of the Windows Time service was changed from automatic start to demand start.' });
    },
    evidence: [
      { re: /posctl\s+fiscal/i, note: 'Fiscal bridge Stopped, ' + v.pending + ' invoices pending, local clock 01/01/2019.' },
      { re: /get-date|^date|^time|w32tm/i, note: 'The till thinks it is 1 January 2019. Its clock reset during the repair.' },
      { re: /get-(eventlog|winevent).*application/i, note: 'FbrFiscalBridge 3021: TLS failed because the gateway certificate is "not yet valid" from 2019\'s point of view.' },
      { re: /get-service.*(w32|time)/i, note: 'Windows Time service is Stopped and set to Manual, so the clock never resynced.' }],
    chat: { open: 'Till ' + v.n + ' is printing "FBR Invoice No: NOT ISSUED" on every bill. Customers are asking if the bill is fake.', topics: [
      { q: 'Was anything done to this till recently?', a: 'It came back from ' + v.repair + ' this morning.', k: /recent|repair|done|changed/i },
      { q: 'What date does the clock on the till show?', a: 'Haha, it says 1/1/2019! I didn\'t notice.', k: /clock|time|date/i },
      { q: 'Please use this till for cash only for now and keep the bill copies.', a: 'OK, we will keep copies of all bills from this till.', k: /keep|cash|copies/i }],
      verify: { ok: 'New bill has an FBR invoice number and QR code, and the screen says all earlier bills are uploaded too.', no: env => { const m = env.machines[pc]; return S.fiscalOk(env, m) && m.fiscal.pending ? 'New bills get FBR numbers now, but ' + m.fiscal.pending + ' old invoices are still pending upload.' : 'Still NOT ISSUED on the bill.'; } } },
    works: env => S.fiscalOk(env, env.machines[pc]),
    lasting: [{ ok: env => env.machines[pc].fiscal.pending === 0, msg: 'The invoices queued during the outage were never uploaded to FBR.' }, { ok: env => env.machines[pc].services.W32Time.start === 'Automatic', msg: 'Windows Time is still not Automatic, so the clock will drift again and FBR will fail again.' }],
    causes: ['FBR gateway outage', 'Clock reset to 2019 after the repair (Windows Time stopped), so TLS to the FBR gateway fails and the bridge stops', 'Wrong FBR POS ID in pos.ini', 'Receipt printer driver'], cause: 1,
    keywords: ['clock', 'time', 'w32tm', 'tls', 'certificate', 'pending', 'cmos', 'sync'],
    hints: [g('Open the KH POS Console > FBR tab. Note the local clock.', 'posctl fiscal'), g('Check the clock (Date & Time) and Event Viewer > Application for FbrFiscalBridge errors.', 'Get-Date, w32tm /query /status'),
      g('Services > Windows Time: Startup type Automatic, Start. Then Date & Time > Sync now.', 'Set-Service W32Time -StartupType Automatic; Start-Service W32Time; w32tm /resync'),
      g('Start the FBR Fiscal Bridge service, then POS Console > FBR > Upload pending.', 'Start-Service FbrFiscalBridge; posctl fiscal sync'), 'Print a test bill, ask the user to check, and note that the CMOS battery should be replaced.'],
    lesson: 'TLS certificates have validity dates, so a PC with a badly wrong clock cannot make secure connections. After hardware repairs, check the clock and the time service. Uploading the fiscal backlog is part of the fix: every bill needs its FBR number.',
    model: pc + ' clock reset to 01/01/2019 after ' + v.repair + '; W32Time stopped/manual. FBR bridge failed TLS (3021), ' + v.pending + ' invoices queued. Set W32Time automatic, started, resynced, started FbrFiscalBridge, uploaded backlog. Test bill OK. Replace CMOS battery.',
    solve: ['posctl fiscal', 'Get-Date', 'Set-Service W32Time -StartupType Automatic', 'Start-Service W32Time', 'w32tm /resync', 'Start-Service FbrFiscalBridge', 'posctl fiscal sync', '?']
  };
}, [{ code: 'GUL', n: 3, who: 'Hamza Siddiqui', role: 'Acting shift lead', repair: 'a motherboard repair', pending: 37 }, { code: 'DHA', n: 2, who: 'Omar Farooq', role: 'Branch Manager', repair: 'a power supply replacement', pending: 22 },
  { code: 'SDR', n: 3, who: 'Tariq Mehmood', role: 'Branch Manager', repair: 'storage after the flood clean-up', pending: 51 }]);

/* ---- 2. Service account password expired ---- */
T(3, 'ERP', v => ({
  cat: v.cat, title: v.title, branch: 'Head Office, Lahore', priority: 'Critical', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.', docs: [{ kind: 'svc', title: v.display + ' (' + v.svc + ')', text: 'Runs on ' + v.host + ' as the domain service account ' + v.acct + '.' }],
  body: v.body,
  setup(env) {
    if (!env.machines[v.host]) S.addMachine(env, { name: v.host, ip: v.ip, role: 'server', os: 'Windows Server 2022 Standard', dhcp: false, ou: S.ou('Servers', 'HQ'), ports: [135, 443, 445, 5985] });
    const a = env.machines[v.host];
    a.services[v.svc] = { name: v.svc, display: v.display, status: 'Stopped', start: 'Automatic', account: v.acct, pwd: 'Old#Svc2026' };
    const u = H.user(env, { sam: v.acct, name: v.acct, city: 'SVC', title: 'Service account - ' + v.display, groups: ['GG-ERP-Users'], extra: { dept: 'IT' } });
    u.pwd = 'Old#Svc2026'; u.pwdExpired = true; u.pwdLast = '06/09/2026 23:00'; u.lastLogon = '04/12/2026 23:00';
    if (v.sync) env.erp.sync = { pending: v.sync, last: '04/12/2026 23:00', error: 'Agent not running' };
    S.ev(a, 'System', { time: '05/12/2026 00:00:12', type: 'Error', source: 'Service Control Manager', id: 7038, msg: 'The ' + v.svc + ' service was unable to log on as ' + S.NB + '\\' + v.acct + ' with the currently configured password due to the following error:\nThe password for this account has expired.' });
    S.ev(a, 'System', { time: '05/12/2026 00:00:12', type: 'Error', source: 'Service Control Manager', id: 7000, msg: 'The ' + v.display + ' service failed to start due to the following error:\nThe service did not start due to a logon failure.' });
    S.ev(a, 'Application', { time: '04/12/2026 23:59:58', type: 'Information', source: v.svc, id: 100, msg: 'Scheduled restart for nightly maintenance.' });
  },
  evidence: [
    ...(v.sync ? [{ re: /erpadmin\s+sync/i, note: 'Sync agent is Stopped; ' + v.sync + ' branch transactions queued since 23:00 last night.' }] : []),
    { re: /get-(eventlog|winevent).*system/i, on: v.host, note: v.host + ' events 7000/7038: ' + v.svc + ' cannot log on as ' + v.acct + ' because the password has expired.' },
    { re: new RegExp('get-aduser\\s+.*' + v.acct, 'i'), note: v.acct + ': PasswordExpired True (last set 06/09/2026, 90 days ago).' },
    { re: /get-service|sc\s+query/i, on: v.host, note: v.svc + ' is Stopped and runs as ' + S.NB + '\\' + v.acct + '.' }],
  chat: { open: v.open, topics: [
    { q: 'When did it last work?', a: 'Up to about 11 PM last night. Nothing after.', k: /last|when|work/i },
    { q: 'I will need to restart a background service. Is that OK now?', a: 'Yes, please go ahead.', k: /restart|ok|service/i }],
    verify: { ok: v.ok, no: env => env.machines[v.host].services[v.svc].status === 'Running' ? v.half : 'Still nothing.' } },
  solved: env => env.machines[v.host].services[v.svc].status === 'Running' && (!v.sync || env.erp.sync.pending === 0),
  penalties: [{ test: env => env.actions.some(a => a.type === 'groupadd' && a.target === v.acct && /admin/i.test(a.group)), pts: 40, msg: 'Added the service account to an admin group. It never needed more rights.' },
    { test: env => S.did(env, 'svcacct'), pts: 20, msg: 'Changed the service to run as a personal or admin account. Service accounts exist so that services do not depend on people.' }],
  causes: ['Database disk full', 'The service account password expired, so ' + v.svc + ' cannot log on after its nightly restart', 'Network outage', 'Licence expired'], cause: 1,
  keywords: ['service account', v.acct, 'expired', 'logon failure', '7038', 'sc config', 'gmsa'],
  hints: [v.sync ? g('Open KH ERP Admin > Sync to see the queue.', 'erpadmin sync status') : 'Find which server runs ' + v.svc + ': it is ' + v.host + '.',
    g('Remote Desktop to ' + v.host + '. Services: ' + v.svc + ' is Stopped. Event Viewer > System explains why.', 'Enter-PSSession ' + v.host + '; Get-Service ' + v.svc + '; Get-EventLog -LogName System -Newest 5'),
    g('In ' + ADUC + ' (on HQ-DC01) open ' + v.acct + ' > Reset Password (untick "must change").', 'Set-ADAccountPassword ' + v.acct + ' -Reset -NewPassword "<strong password>"'),
    g('Back on ' + v.host + ': Services > ' + v.svc + ' > Log On tab, type the same new password, then Start.', 'sc config ' + v.svc + ' password= <same password>; Start-Service ' + v.svc),
    (v.sync ? g('Replay the backlog: KH ERP Admin > Sync > Retry.', 'erpadmin sync retry') + ' ' : '') + 'Recommend a group Managed Service Account (gMSA) so this cannot happen again.'],
  lesson: 'Service accounts are users too: their passwords expire unless managed. Logon failure 7000/7038 points straight at credentials. After resetting in AD, update the password in the service, start it, and replay queued work. Long-term fix: gMSA.',
  model: v.svc + ' on ' + v.host + ' failed after the nightly restart (7000/7038): ' + v.acct + ' password expired. Reset it in AD, updated the service Log On password, started the service' + (v.sync ? ', replayed ' + v.sync + ' queued transactions' : '') + '. Recommend gMSA.',
  solve: [...(v.sync ? ['erpadmin sync status'] : []), 'Enter-PSSession ' + v.host, 'Get-Service ' + v.svc, 'Get-EventLog -LogName System -Newest 5', 'exit', 'Get-ADUser ' + v.acct + ' -Properties *',
    'Set-ADAccountPassword ' + v.acct + ' -Reset -NewPassword "Kh!Svc-Dec2026-91x"', 'Enter-PSSession ' + v.host, 'sc config ' + v.svc + ' password= Kh!Svc-Dec2026-91x', 'Start-Service ' + v.svc, 'exit', ...(v.sync ? ['erpadmin sync retry'] : []), '?']
}), [
  { cat: 'ERP', svc: 'ErpSyncAgent', display: 'KH ERP Branch Sync Agent', acct: 'svc_erpsync', host: 'HQ-APP01', ip: '10.0.0.30', sync: 1284, who: 'Nadia Iqbal', role: 'Finance Officer, HQ', title: 'Branch sales not reaching head office ERP',
    body: 'Yesterday\'s sales from all branches are missing in the head office ERP. Finance cannot close the day. Branches say their tills work normally.', open: 'None of yesterday\'s branch sales are in ERP. I can\'t close the day. Is the system down?',
    ok: 'All of yesterday\'s sales are there now. I can close the day. Thank you!', half: 'New sales are coming in, but last night\'s are still missing.' },
  { cat: 'ERP', svc: 'KHReportSvc', display: 'KH Daily Reports', acct: 'svc_reports', host: 'HQ-APP02', ip: '10.0.0.31', who: 'Maryam Hussain', role: 'Area Manager', title: 'Morning sales report emails stopped',
    body: 'Area managers did not get the 7 AM "daily sales by branch" emails today. The report server sends them automatically every morning.', open: 'No daily sales report this morning. I need it for the 9 AM call!',
    ok: 'The report just arrived in my inbox. Thank you!', half: 'Still no report.' },
  { cat: 'POS & FBR', svc: 'KHPriceSync', display: 'KH Menu Price Sync', acct: 'svc_pricesync', host: 'HQ-APP01', ip: '10.0.0.30', who: 'Faisal Qureshi', role: 'Pricing Analyst, HQ', title: 'New menu prices not reaching the tills',
    body: 'The December price list was published in ERP last night, but every till still shows the old prices. The price sync service normally pushes changes overnight.', open: 'Tills still show old prices! The new menu starts today.',
    ok: 'Tills now show the December prices. Thank you!', half: 'Still old prices.' }
]);

/* ---- 3. Business email compromise ---- */
T(3, 'Cybersecurity', v => {
  const mgrs = ['zmalik', 'ofarooq', 'sraza', 'tmehmood', 'kjaved', 'niqbal', 'mhussain'].filter(x => x !== v.sam);
  return {
    title: v.title, branch: 'Head Office', priority: 'Critical', reporter: { name: v.rep, role: v.repRole }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01. KH Mail Admin and ' + ADUC + ' (on HQ-DC01) are available. Treat this as a security incident.',
    body: 'Several people received an email from ' + v.name + ' asking for ' + v.ask + '. ' + H.first(v.name) + ' says they never sent it. Two days ago they opened a "' + v.lure + '" link.',
    setup(env) {
      const u = env.ad.users[v.sam];
      env.mail.messages = [
        { id: 31, time: '03/12/2026 16:22', from: '"' + v.lureFrom + '" <share@' + v.domain + '>', subject: v.lureSubject, to: [v.sam], spf: 'fail', dkim: 'none', dmarc: 'fail', origin: '91.243.44.8', body: 'Sign in with your company account to view...', links: ['https://' + v.domain + '/login'], clicks: [v.sam + ' (03/12 16:25)'] },
        { id: 33, time: '05/12/2026 07:58', from: v.sam + '@karakhouse.example', fromUser: v.sam, subject: v.fraud, to: mgrs, spf: 'pass', dkim: 'pass', dmarc: 'pass', origin: '185.220.101.44 via mail.karakhouse.example (authenticated as ' + v.sam + ')', body: v.fraudBody, links: [] },
        { id: 34, time: '05/12/2026 09:15', from: 'hr@karakhouse.example', subject: 'Area managers meeting Monday', to: [v.sam, 'zmalik'], spf: 'pass', dkim: 'pass', dmarc: 'pass', origin: 'mail.karakhouse.example', body: 'Reminder...', links: [] }];
      env.mail.signins[v.sam] = [
        { t: '05/12/2026 08:51', ip: '10.0.0.118', loc: 'Lahore, PK (office)', app: 'Windows sign-in', res: 'Success' },
        { t: '05/12/2026 07:55', ip: '185.220.101.44', loc: 'Frankfurt, DE', app: 'Webmail', res: 'Success' },
        { t: '04/12/2026 02:47', ip: '185.220.101.44', loc: 'Frankfurt, DE', app: 'Webmail', res: 'Success' },
        { t: '03/12/2026 16:31', ip: '91.243.44.8', loc: 'Amsterdam, NL', app: 'Webmail', res: 'Success' },
        { t: '03/12/2026 16:26', ip: '91.243.44.8', loc: 'Amsterdam, NL', app: 'Webmail', res: 'Failure (bad password)' },
        { t: '03/12/2026 09:02', ip: '10.0.0.118', loc: 'Lahore, PK (office)', app: 'Windows sign-in', res: 'Success' }];
      env.mail.rules[v.sam] = [{ name: v.rule, cond: 'Subject or body contains "invoice", "payment", "bank"', action: 'Forward to ' + v.fwd + '; mark as read; move to RSS Feeds', created: '04/12/2026 02:49 from 185.220.101.44' }];
      env.mail.sessions[v.sam] = 3; void u;
    },
    evidence: [
      { re: new RegExp('get-signinlog\\s+.*' + v.sam, 'i'), note: 'Sign-ins from Amsterdam (03/12, right after the phishing click) and Frankfurt (04/12 02:47 and today 07:55). Account compromised.' },
      { re: new RegExp('get-inboxrule\\s+.*' + v.sam, 'i'), note: 'Hidden inbox rule "' + v.rule + '" forwards payment/bank emails to ' + v.fwd + '. Created by the attacker.' },
      { re: new RegExp('get-mailmessage\\s+.*' + v.sam, 'i'), note: 'Mailbox shows the phishing lure (31) and the fraud email (33) sent from this account.' },
      { re: /get-messagetrace\s+.*33/i, note: 'Fraud email 33 reached ' + mgrs.length + ' people including Finance.' },
      { re: /get-mailheader\s+.*31/i, note: 'Message 31 came from ' + v.domain + ', a lookalike domain (SPF/DMARC fail).' }],
    chat: { open: 'IT, urgent! An email from ' + H.first(v.name) + '\'s account asks for ' + v.ask + '. ' + H.first(v.name) + ' says they didn\'t send it. Finance was about to pay!', topics: [
      { q: 'Tell Finance and everyone: do NOT pay. Verify with the supplier on a known phone number.', a: 'Done, I called Finance. Payment is on hold. I\'ll message the branch group.', act: env => { env.flags.paymentHold = true; }, k: /pay|finance|hold|don.?t/i },
      { q: 'Did ' + H.first(v.name) + ' enter a password on a website recently?', a: 'On Thursday they opened a "' + v.lure + '" link and it asked them to sign in. They thought it was ours.', k: /password|website|link|click/i },
      { q: 'Ask ' + H.first(v.name) + ' to wait by the phone; we will reset the password and give the new one by phone.', a: 'OK, they are at HQ today and will wait for your call.', k: /reset|phone|wait/i }],
      verify: { ok: H.first(v.name) + ' signed in with the new password, the sent folder shows nothing new, and the payment is on hold. Thank you!', no: env => !env.ad.users[v.sam].enabled ? H.first(v.name) + ' cannot sign in at all, the account is disabled.' : 'Something is still not done: strange emails may still go out.' } },
    solved: env => { const pr = S.actIndex(env, 'pwreset', v.sam), rv = S.actIndex(env, 'revoke', v.sam);
      return pr >= 0 && rv > pr && !(env.mail.rules[v.sam] || []).length && !env.mail.messages.some(m => m.id === 33) && env.ad.users[v.sam].enabled && !!env.flags.paymentHold; },
    penalties: [{ test: env => S.did(env, 'purge', '34'), pts: 10, msg: 'Purged a legitimate HR email.' }, { test: env => { const r = S.actIndex(env, 'revoke', v.sam), p = env.actions.findIndex(a => a.type === 'pwreset' && a.target === v.sam); return r >= 0 && (p < 0 || r < p); }, pts: 10, msg: 'Revoked sessions before resetting the password: the attacker could sign straight back in with the old one.' }],
    causes: ['Supplier mailbox hacked', H.first(v.name) + ' entered a password on a lookalike phishing page; the attacker signed in, added a hidden forwarding rule and sent a payment fraud email', 'Malware on Finance PCs', 'Mail server misconfigured'], cause: 1,
    keywords: ['compromised', 'reset', 'revoke', 'inbox rule', 'forward', 'purge', 'sign-in', 'mfa', 'payment'],
    hints: ['Business impact first: in the Chat tab, make sure nobody pays. Then confirm the compromise: ' + g('KH Mail Admin > Sign-ins > ' + v.sam, 'Get-SignInLog -User ' + v.sam),
      g('Look for persistence: KH Mail Admin > Inbox rules for ' + v.sam + '. Attackers hide rules with names like "' + v.rule + '".', 'Get-InboxRule -Mailbox ' + v.sam),
      'Contain in the right order: reset the password FIRST (' + ADUC + ' > Reset Password, or Set-ADAccountPassword ' + v.sam + ' -Reset), THEN sign out all sessions (Revoke-UserSession -User ' + v.sam + ').',
      g('Delete the rule and purge message 33 from all mailboxes. Block ' + v.domain + ' too.', 'Remove-InboxRule -Mailbox ' + v.sam + ' -Name "' + v.rule + '"; Remove-MailMessage -Id 33 -AllMailboxes; New-BlockedSender -Domain ' + v.domain),
      'Ask the reporter to confirm and write the timeline. Recommend MFA for webmail.'],
    lesson: 'Business email compromise: stop the money first, then contain. Reset the password before revoking sessions, remove attacker persistence (forwarding rules), clean up what was sent, and build a timeline from the sign-in log. MFA would have stopped this.',
    model: 'BEC: ' + v.sam + ' entered credentials on ' + v.domain + ' (03/12 16:25). Attacker sign-ins from 91.243.44.8 and 185.220.101.44, rule "' + v.rule + '" forwarding to ' + v.fwd + ', fraud mail 33 sent. Payment held. Reset password, revoked sessions, removed rule, purged 33, blocked ' + v.domain + '. Recommend MFA.',
    solve: ['#0', 'Get-SignInLog -User ' + v.sam, 'Get-InboxRule -Mailbox ' + v.sam, 'Get-MessageTrace -Id 33', 'Set-ADAccountPassword ' + v.sam + ' -Reset -NewPassword "Kh-Reset!Dec26-7q"', 'Revoke-UserSession -User ' + v.sam,
      'Remove-InboxRule -Mailbox ' + v.sam + ' -Name "' + v.rule + '"', 'Remove-MailMessage -Id 33 -AllMailboxes', 'New-BlockedSender -Domain ' + v.domain, '?']
  };
}, [
  { sam: 'mhussain', name: 'Maryam Hussain', rep: 'Zainab Malik', repRole: 'Branch Manager, Clifton', title: 'Area manager account sending fake supplier bank details', ask: 'the meat supplier to be paid into a new bank account', rule: '..', fwd: 'kh.accounts.dept@mailbox-secure.net', domain: 'karakhouse-docs.com', lure: 'shared document', lureFrom: 'Docs Share', lureSubject: 'A document was shared with you: Q4 supplier rates.xlsx',
    fraud: 'URGENT: new bank account for Lahore Meat Suppliers from today', fraudBody: 'Please make today\'s supplier payment to the new account below. Do not call the supplier, they are changing banks...' },
  { sam: 'niqbal', name: 'Nadia Iqbal', rep: 'Maryam Hussain', repRole: 'Area Manager', title: 'Finance mailbox asking branches to send cash-up money elsewhere', ask: 'branches to deposit today\'s cash into a "temporary" account', rule: 'RSS', fwd: 'fin.backup.kh@protonmail-box.net', domain: 'kh-payroll-portal.com', lure: 'payroll portal', lureFrom: 'KH Payroll', lureSubject: 'Action needed: confirm your December salary slip',
    fraud: 'Change in deposit account for daily cash from today', fraudBody: 'Due to a bank audit, please deposit today\'s cash into the account below until further notice...' },
  { sam: 'tmehmood', name: 'Tariq Mehmood', rep: 'Nadia Iqbal', repRole: 'Finance Officer', title: 'Branch manager account sending a fake vendor invoice', ask: 'urgent payment of a "kitchen equipment" invoice', rule: '.', fwd: 'tariq.m.kh@gmail-inbox.net', domain: 'karakhouse-onedrive.com', lure: 'OneDrive invoice', lureFrom: 'OneDrive', lureSubject: 'Tariq, you have a new invoice in OneDrive',
    fraud: 'Please pay today: invoice INV-7781 for fryer repair', fraudBody: 'Hi Finance, the vendor needs payment today or they will not deliver. Bank details attached...' }
]);

/* ---- 4. Total branch outage: primary server dead, DHCP + DB failover ---- */
T(3, 'Networking', v => {
  const net = H.net(v.code), s1 = v.code + '-SRV01', s2 = v.code + '-SRV02', pc = v.code + '-POS-01';
  return {
    title: H.BR[v.code].n + ' is down: no network on any till or PC', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.',
    body: 'Every till and back office PC at ' + H.BR[v.code].n + ' shows "No network" this morning. Card payments, ERP and email are all down. We open at 12.',
    setup(env) {
      const a = H.srv(env, v.code, 1, { services: { MSSQLSERVER: {}, LanmanServer: {}, DHCPServer: {} } }); a.up = false;
      const b = H.srv(env, v.code, 2, { services: { MSSQLSERVER: {}, LanmanServer: {}, DHCPServer: { status: 'Stopped', start: 'Disabled' } } });
      env.dhcpScopes[net] = [s1, s2];
      const p = H.pos(env, v.code, 1); p.offlineQueue = v.queue; S.setIp(env, p, '169.254.71.' + (20 + v.queue % 50)); p.gw = '';
      S.ev(b, 'System', { time: '05/12/2026 06:10:02', type: 'Warning', source: 'Microsoft-Windows-DHCP-Server', id: 20291, msg: 'DHCP failover: partner server ' + s1 + ' (' + net + '.10) is not reachable. This server is in standby mode and the DHCP Server service is disabled by configuration.' });
      S.ev(b, 'Application', { time: '05/12/2026 05:58:40', type: 'Warning', source: 'MSSQLSERVER', id: 1480, msg: 'Database KH_POS_' + v.code + ' replica: primary ' + net + '.10 is unreachable. Local replica is up to date as of 05/12/2026 02:14 and can accept connections.' });
    },
    evidence: [
      { re: new RegExp('ping\\s+(' + esc(net) + '\\.10|' + s1 + ')', 'i'), note: s1 + ' (' + net + '.10) is down.' },
      { re: new RegExp('enter-pssession\\s+' + s2, 'i'), note: s2 + ' is up and reachable from HQ.' },
      { re: /get-service.*dhcp|sc\s+query\s+dhcp/i, on: s2, note: 'On ' + s2 + ' the DHCP Server service is Stopped and Disabled (standby).' },
      { re: /get-(eventlog|winevent)/i, on: s2, note: s2 + ' logs: DHCP partner unreachable; SQL replica is current and accepting connections.' },
      { re: /(type|cat|get-content|notepad)\s+.*pos\.ini/i, on: pc, note: pc + ' pos.ini still points at ServerIP=' + net + '.10.' }],
    chat: { open: 'Everything is down at ' + H.BR[v.code].n + '! Tills say no network, back office too. We open at 12. What do we do?', topics: [
      { q: 'Can you read me the IP address on the till? (ipconfig)', a: env => { const m = env.machines[pc]; return 'It says ' + (m.ip ? (m.ip.startsWith('169.254') ? 'Autoconfiguration IPv4 Address 169.254...' : 'IPv4 Address ' + m.ip) : 'nothing') + '.'; }, k: /ip|ipconfig|address/i },
      { q: 'Please restart the tills and back office PCs now.', a: env => { const m = env.machines[pc]; const ok = S.dhcpRenew(env, m); if (ok) m.services.KHPosAgent.loadedIp = S.ini(m.files[S.findFile(m, S.POSINI)], 'ServerIP'); return ok ? 'Restarted. The network icon is normal now! But the till says POS OFFLINE.' : 'Restarted all of them. Still "No network".'; }, k: /restart|reboot/i },
      { q: 'Is the server cupboard showing any lights?', a: 'The big server has no lights. The smaller one next to it has green lights.', k: /light|cupboard|server/i }],
      verify: { ok: 'Tills are ONLINE, card payments work and the back office has network. We can open on time!', no: env => { const m = env.machines[pc]; return !m.ip || m.ip.startsWith('169.254') ? 'Still no network on the tills.' : 'Network is back but the till says POS OFFLINE.'; } } },
    works: env => { const b = env.machines[s2], p = env.machines[pc]; return b.services.DHCPServer.status === 'Running' && p.ip && !p.ip.startsWith('169.254') && S.posOnline(env, p); },
    lasting: [{ ok: env => env.machines[s2].services.DHCPServer.start === 'Automatic', msg: 'DHCP Server on the standby is not set to Automatic, so the branch loses DHCP again after a restart.' }],
    causes: ['ISP outage', 'Primary server (DHCP + POS DB) failed; standby DHCP was disabled and tills still point to the dead server', 'Network switch failure', 'Domain controller down'], cause: 1,
    keywords: ['dhcp', s2.toLowerCase(), 'failover', 'pos.ini', net + '.11', 'apipa', '169.254'],
    hints: ['Find the branch servers (Active Directory Users and Computers > Branches > the branch > Servers, or Get-ADComputer -Filter \'Name -like "' + v.code + '-SRV*"\', or Browser > Intranet > Servers & devices) and ping each one by name. Remote Desktop to the one that answers and read its event logs.',
      'Tills have 169.254 addresses (APIPA) because no DHCP server answers. ' + g('On ' + s2 + ' open Services > DHCP Server: Startup type Automatic, Start.', 'Set-Service DHCPServer -StartupType Automatic; Start-Service DHCPServer'),
      'Disconnect, then ask the manager (Chat) to restart the tills so they get a lease.',
      g('Remote Desktop to ' + pc + ', KH POS Console > Settings: database server = the standby\'s IP (nslookup ' + s2 + '), save and restart the agent.', 'notepad C:\\KH\\POS\\pos.ini (ServerIP=<standby IP>); Restart-Service KHPosAgent'),
      'Ask the manager to test a card payment. Document the failover and the fail-back steps.'],
    lesson: 'In a full outage, restore layers in order: IP addressing (DHCP), then name resolution, then the application. Devices on 169.254.x.x have no DHCP server. A standby only helps if you know how to activate it: write the runbook down after the incident.',
    model: s1 + ' failed (' + v.fault + '). Devices on APIPA. On ' + s2 + ' set DHCPServer Automatic and started it; tills restarted and got leases. Changed pos.ini ServerIP to ' + net + '.11 (replica current), restarted KHPosAgent; POS online, ' + v.queue + ' offline bills synced. Fail back after repair.',
    solve: ['Get-ADComputer -Filter "Name -like \'' + v.code + '-SRV*\'"', 'ping ' + s1, 'ping ' + s2, 'nslookup ' + s2, 'Enter-PSSession ' + s2, 'Get-Service DHCPServer', 'Get-EventLog -LogName System -Newest 5', 'Set-Service DHCPServer -StartupType Automatic', 'Start-Service DHCPServer', 'exit', '#1',
      'Enter-PSSession ' + pc, 'type C:\\KH\\POS\\pos.ini', '!' + S.POSINI + '|ServerIP=' + net + '.10|ServerIP=' + net + '.11', 'Restart-Service KHPosAgent', 'posctl status', 'exit', '?']
  };
}, [{ code: 'JT', who: 'Kamran Javed', fault: 'motherboard failure', queue: 61 }, { code: 'GUL', who: 'Usman Tariq', fault: 'both power supplies burnt in a voltage spike', queue: 38 }, { code: 'CLF', who: 'Zainab Malik', fault: 'boot disk failure', queue: 44 }]);

/* ---- 5. Phishing with a click: compromised credentials ---- */
T(3, 'Cybersecurity', v => ({
  title: 'Staff member clicked a fake ' + v.lure + ' link and typed a password', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.name, role: v.role }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01. KH Mail Admin is on the desktop. ' + ADUC + ' is on HQ-DC01.',
  body: H.first(v.name) + ' called: "I clicked a link in an email about ' + v.lure + ' and typed my password, then the page went blank." The same email may have reached others.',
  setup(env) {
    H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: v.role + ' - ' + H.BR[v.code].n, groups: ['GG-ERP-Users'] });
    const all = ['zmalik', 'ofarooq', 'sraza', 'tmehmood', 'kjaved', 'mhussain', 'niqbal', v.sam].filter((x, i, a) => a.indexOf(x) === i);
    env.mail.messages = [
      { id: 40, time: '05/12/2026 08:10', from: 'hr@karakhouse.example', subject: 'Holiday rota', to: all, spf: 'pass', dkim: 'pass', dmarc: 'pass', origin: 'mail.karakhouse.example', body: 'Please confirm...', links: [] },
      { id: 41, time: '05/12/2026 09:02', from: v.from, replyTo: 'no-reply@' + v.domain, subject: v.subject, to: all, spf: 'fail', dkim: 'none', dmarc: 'fail', origin: v.origin, body: v.text, links: ['https://' + v.domain + '/login'], clicks: [v.sam + ' (05/12 09:14)'] }];
    env.mail.signins[v.sam] = [
      { t: '05/12/2026 09:21', ip: v.attIp, loc: v.attLoc, app: 'Webmail', res: 'Success' },
      { t: '05/12/2026 09:15', ip: v.attIp, loc: v.attLoc, app: 'Webmail', res: 'Failure (bad password)' },
      { t: '05/12/2026 08:02', ip: H.net(v.code) + '.31', loc: H.city(v.code) + ', PK (branch)', app: 'Windows sign-in', res: 'Success' }];
    env.mail.sessions[v.sam] = 2;
  },
  evidence: [{ re: /get-messagetrace\s+.*41/i, note: 'Message 41 reached ' + 8 + ' mailboxes; one click recorded (' + v.sam + ').' }, { re: /get-mailheader\s+.*41/i, note: 'SPF/DMARC fail: ' + v.domain + ' is not ' + v.real + '.' },
    { re: new RegExp('get-signinlog\\s+.*' + v.sam, 'i'), note: 'Successful webmail sign-in from ' + v.attLoc + ' at 09:21, 7 minutes after the click. The attacker has the password.' }],
  chat: { open: 'I\'m so sorry. I typed my password into that page. What should I do?', topics: [{ q: 'Thank you for telling us quickly. Did you enter anything else, like a code from your phone?', a: 'No, only my email and password.', k: /else|code|phone/i },
    { q: 'Do you use this password anywhere else?', a: 'Hmm, also for the ERP. I will change that too.', k: /anywhere|else|reuse|same/i }],
    verify: { ok: 'I signed in with the new password. Thank you for being quick!', no: 'Are we done? I can still see the email in my inbox, or something is left.' } },
  solved: env => { const pr = S.actIndex(env, 'pwreset', v.sam), rv = S.actIndex(env, 'revoke', v.sam); return pr >= 0 && rv > pr && !env.mail.messages.some(m => m.id === 41) && env.mail.blocked.includes(v.domain); },
  penalties: [{ test: env => S.did(env, 'purge', '40'), pts: 15, msg: 'Purged a legitimate HR email.' }, { test: env => !env.ad.users[v.sam].enabled, pts: 10, msg: 'Left the manager\'s account disabled: contain the attacker, not the user.' }],
  causes: ['User forgot the password', 'Credential phishing: the user typed the password into a fake page and the attacker signed in', 'Mail server outage', 'Browser malware'], cause: 1,
  keywords: ['phishing', 'reset', 'revoke', 'sign-in', 'purge', 'block', v.domain, 'mfa'],
  hints: [g('KH Mail Admin > Messages: message 41. Check its headers and trace who got it and who clicked.', 'Get-MailHeader -Id 41; Get-MessageTrace -Id 41'), g('Check sign-ins for ' + v.sam + '.', 'Get-SignInLog -User ' + v.sam),
    'Reset the password first, then revoke sessions: Set-ADAccountPassword ' + v.sam + ' -Reset ... then Revoke-UserSession -User ' + v.sam + '.', g('Purge message 41 from all mailboxes and block ' + v.domain + '.', 'Remove-MailMessage -Id 41 -AllMailboxes; New-BlockedSender -Domain ' + v.domain)],
  lesson: 'When a user gives away a password: reset it, then kill existing sessions (the attacker may already be signed in), check the sign-in log, remove the lure from everyone, block the sender, and thank the user for reporting quickly.',
  model: v.sam + ' entered credentials on ' + v.domain + ' (09:14). Attacker webmail sign-in from ' + v.attLoc + ' 09:21. Reset password, revoked sessions, purged message 41 from 8 mailboxes, blocked ' + v.domain + '. Advised changing reused ERP password. Recommend MFA.',
  solve: ['Get-MailHeader -Id 41', 'Get-MessageTrace -Id 41', 'Get-SignInLog -User ' + v.sam, 'Set-ADAccountPassword ' + v.sam + ' -Reset -NewPassword "Kh-New!Pass-2026x"', 'Revoke-UserSession -User ' + v.sam, 'Remove-MailMessage -Id 41 -AllMailboxes', 'New-BlockedSender -Domain ' + v.domain, '?']
}), [
  { sam: 'kjaved', name: 'Kamran Javed', role: 'Branch Manager', code: 'JT', lure: 'parcel delivery', from: '"DHL Express" <notify@dhl-pk-parcel.com>', domain: 'dhl-pk-parcel.com', real: 'dhl.com', subject: 'Your parcel is on hold: pay Rs 350 customs fee', origin: '45.95.169.12', text: 'Your parcel could not be delivered. Sign in to confirm...', attIp: '45.95.169.12', attLoc: 'Bucharest, RO' },
  { sam: 'ofarooq', name: 'Omar Farooq', role: 'Branch Manager', code: 'DHA', lure: 'password expiry', from: '"Microsoft 365" <security@m365-password-reset.com>', domain: 'm365-password-reset.com', real: 'microsoft.com', subject: 'Your password expires today - keep current password', origin: '103.151.20.7', text: 'Click below to keep your current password...', attIp: '103.151.20.7', attLoc: 'Lagos, NG' },
  { sam: 'haslam', name: 'Hira Aslam', role: 'Finance Officer', code: 'HQ', lure: 'FBR notice', from: '"FBR IRIS" <iris@fbr-iris-notice.com>', domain: 'fbr-iris-notice.com', real: 'fbr.gov.pk', subject: 'FBR IRIS: Notice under section 114 - respond within 48 hours', origin: '91.92.240.33', text: 'Log in with your company email to view the notice...', attIp: '91.92.240.33', attLoc: 'Sofia, BG' }
]);

/* ---- 6. Brute force / password spray from an infected branch PC ---- */
T(3, 'Cybersecurity', v => {
  const pc = v.code + '-BOH-02', net = H.net(v.code), ip = net + '.32', victims = v.victims;
  const spray = env => { const dc = H.DC(env); victims.forEach(s => { env.ad.users[s].locked = true; S.ev(dc, 'Security', { type: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4625, msg: 'An account failed to log on.\n  Account Name: ' + s + '\n  Failure Reason: Unknown user name or bad password.\n  Workstation Name: ' + pc + '\n  Source Network Address: ' + ip }); }); };
  return {
    title: 'Accounts locking out all over ' + H.BR[v.code].n, branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-DC01',
    banner: 'Remote Desktop session to HQ-DC01. The Security log here records every failed domain logon.',
    body: 'Since ' + v.at + ' staff at ' + H.BR[v.code].n + ' keep getting locked out: ' + victims.join(', ') + '. Unlocking them only works for a few minutes. Nobody is typing wrong passwords.',
    setup(env) {
      victims.forEach(s => H.user(env, { sam: s, name: s, city: H.city(v.code), title: 'Staff - ' + H.BR[v.code].n, groups: ['GG-ERP-Users'] }));
      const m = H.boh(env, v.code, 2); H.boh(env, v.code, 1); H.srv(env, v.code);
      m.procs.push({ name: v.proc, pid: 7712, mem: '18,220 K', status: 'Running' });
      m.av = { rt: false, threats: [{ name: v.threat, path: 'C:\\Users\\Public\\' + v.proc, proc: v.proc, status: 'Active', deep: true }], scanned: false, sig: '05/12/2026 06:00' };
      S.ev(m, 'Application', { time: '05/12/2026 ' + v.at + ':02', type: 'Warning', source: 'Windows Defender', id: 5001, msg: 'Real-time protection is disabled.' });
      for (let i = 0; i < 3; i++) spray(env);
      victims.forEach(s => S.ev(H.DC(env), 'Security', { type: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4740, msg: 'A user account was locked out.\n  Account That Was Locked Out: ' + S.NB + '\\' + s + '\n  Caller Computer Name: ' + pc }));
    },
    tick(env) { const m = env.machines[pc]; if (m.procs.some(p => p.name === v.proc) && m.link && !S.blocked(H.DC(env), ip) && env.tick % 3 === 0) spray(env); },
    evidence: [
      { re: /get-(eventlog|winevent).*security/i, on: 'HQ-DC01', note: 'Hundreds of 4625 failures for different accounts, all from ' + pc + ' (' + ip + '): a password spray, not users typing badly.' },
      { re: /search-adaccount.*locked/i, note: victims.length + ' ' + H.BR[v.code].n + ' accounts are locked.' },
      { re: /tasklist|get-process/i, on: pc, note: 'An unknown process ' + v.proc + ' runs from C:\\Users\\Public on ' + pc + '.' },
      { re: /get-mpcomputerstatus/i, on: pc, note: 'Defender real-time protection is OFF on ' + pc + '.' },
      { re: /get-mpthreat/i, on: pc, note: 'Defender found ' + v.threat + ' (' + v.proc + ').' }],
    chat: { open: 'People keep getting locked out here. I unlock them and 5 minutes later it happens again!', topics: [
      { q: 'Has anyone installed anything on the back office PC 2?', a: v.story, k: /install|download|pc|usb/i },
      { q: 'Please do not unlock anyone yourself for now; we are stopping the source.', a: 'OK, we will wait.', k: /wait|don.?t|unlock/i }],
      verify: { ok: 'Everyone can sign in and nobody has been locked out again. Thank you!', no: env => victims.some(s => env.ad.users[s].locked) ? 'People are still locked out.' : 'They got locked again!' } },
    solved: env => { const m = env.machines[pc]; return S.blocked(H.DC(env), ip) && !m.procs.some(p => p.name === v.proc) && m.av.rt && m.av.threats.every(t => t.status !== 'Active') && victims.every(s => !env.ad.users[s].locked); },
    penalties: [{ test: env => S.did(env, 'groupadd'), pts: 20, msg: 'Changed group membership. This was an attack, not a permissions problem.' }],
    causes: ['Users forgot their passwords', 'Malware on ' + pc + ' is password-spraying the domain controller', 'Domain password policy too strict', 'Clock skew'], cause: 1,
    keywords: ['4625', 'spray', 'brute force', ip, 'firewall', 'defender', 'full scan', pc.toLowerCase()],
    hints: [g('Event Viewer > Windows Logs > Security on HQ-DC01. Look at the Workstation Name and Source Network Address on the 4625 events.', 'Get-EventLog -LogName Security -Newest 10'),
      g('Contain first: Windows Defender Firewall > Inbound Rules > New Rule: block ' + ip + ' on the DC.', 'New-NetFirewallRule -DisplayName "Block ' + pc + '" -Direction Inbound -RemoteAddress ' + ip + ' -Action Block'),
      g('Remote Desktop to ' + pc + '. Task Manager: end ' + v.proc + '.', 'Enter-PSSession ' + pc + '; taskkill /im ' + v.proc + ' /f'),
      g('Windows Security: turn Real-time protection on, run a FULL scan, remove the threat.', 'Set-MpPreference -DisableRealtimeMonitoring $false; Start-MpScan -ScanType FullScan; Remove-MpThreat'),
      g('Back on the DC unlock the accounts (' + ADUC + ' > Find > locked).', 'Search-ADAccount -LockedOut, then Unlock-ADAccount <user>') + ' Leave the block until the PC is rebuilt or confirmed clean.'],
    lesson: 'Many accounts locking from one workstation is an attack pattern, not user error. Read 4625 for the source, contain it (block at the DC firewall), clean the endpoint (kill, full scan, remove, re-enable protection), and only then unlock accounts.',
    model: 'Password spray from ' + pc + ' (' + ip + '): ' + v.threat + ' (' + v.proc + ') with Defender RT disabled. Blocked ' + ip + ' on HQ-DC01, killed process, enabled RT, full scan removed threat, unlocked ' + victims.join(', ') + '. Recommend rebuild of ' + pc + '.',
    solve: ['Get-EventLog -LogName Security -Newest 10', 'Search-ADAccount -LockedOut', 'New-NetFirewallRule -DisplayName "Block ' + pc + '" -Direction Inbound -RemoteAddress ' + ip + ' -Action Block', 'Enter-PSSession ' + pc, 'tasklist', 'Get-MpComputerStatus',
      'taskkill /im ' + v.proc + ' /f', 'Set-MpPreference -DisableRealtimeMonitoring $false', 'Start-MpScan -ScanType FullScan', 'Get-MpThreatDetection', 'Remove-MpThreat', 'exit', ...victims.map(s => 'Unlock-ADAccount ' + s), '?']
  };
}, [{ code: 'F7', who: 'Sana Raza', at: '10:05', proc: 'winsvcupd.exe', threat: 'HackTool:Win32/Spraykatz', victims: ['sraza', 'zali', 'mijaz'], story: 'A staff member installed a "free POS report tool" from a USB yesterday.' },
  { code: 'CLF', who: 'Zainab Malik', at: '09:40', proc: 'chromeupdater.exe', threat: 'Trojan:Win32/CredSpray.B', victims: ['zmalik', 'hbaig', 'akhan'], story: 'Someone clicked a "Chrome update required" popup on that PC this morning.' },
  { code: 'SDR', who: 'Tariq Mehmood', at: '11:20', proc: 'adobe_patch.exe', threat: 'HackTool:Win32/LdapBrute', victims: ['tmehmood', 'jakhtar', 'utariq'], story: 'The PC was used to open a "cracked Excel" file from WhatsApp.' }]);

/* ---- 7. Ransomware on a back office PC ---- */
T(3, 'Cybersecurity', v => {
  const pc = v.code + '-BOH-01';
  return {
    title: 'Files renamed to .locked on the back office PC', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: v.role }, start: pc,
    banner: 'Console session to ' + pc + ' (out-of-band management card, so it still works when the network cable is pulled).',
    body: H.first(v.who) + ' says the stock sheets on ' + pc + ' now end in ".locked" and a note "README_RESTORE.txt" demands Bitcoin. More files are changing as we speak.',
    setup(env) {
      const m = H.boh(env, v.code, 1, { user: v.sam }); H.srv(env, v.code);
      m.procs.push({ name: 'svch0st.exe', pid: 6660, mem: '44,120 K', status: 'Running' });
      m.av = { rt: false, threats: [{ name: v.threat, path: 'C:\\ProgramData\\svch0st.exe', proc: 'svch0st.exe', status: 'Active', deep: true }], scanned: false, sig: '05/12/2026 06:00' };
      ['Stock-Dec.xlsx', 'Wastage-Nov.xlsx', 'Supplier-rates.xlsx'].forEach(f => { m.files['C:\\Users\\Public\\Documents\\' + f + '.locked'] = '(encrypted data)'; });
      m.files['C:\\Users\\Public\\Documents\\README_RESTORE.txt'] = 'Your files are encrypted. Send 0.05 BTC to ... to get the key.';
      env.flags.encrypted = 3;
      S.ev(m, 'Application', { time: '05/12/2026 ' + v.at + ':02', type: 'Warning', source: 'Windows Defender', id: 5001, msg: 'Real-time protection is disabled.' });
      S.ev(m, 'Application', { time: '05/12/2026 ' + v.at + ':01', type: 'Information', source: 'Application', id: 1, msg: 'Process C:\\ProgramData\\svch0st.exe started from ' + v.vector + '.' });
    },
    tick(env) { const m = env.machines[pc]; if (m.procs.some(p => p.name === 'svch0st.exe') && m.link) { env.flags.encrypted++; m.files['\\\\HQ-FS01\\' + H.city(v.code) + '\\file' + env.flags.encrypted + '.xlsx.locked'] = '(encrypted data)'; } },
    evidence: [{ re: /dir|ls|get-childitem/i, note: 'Documents end in .locked and README_RESTORE.txt is a ransom note.' }, { re: /tasklist|get-process/i, note: 'svch0st.exe (note the zero) is running from C:\\ProgramData: fake system process.' },
      { re: /get-mpcomputerstatus/i, note: 'Real-time protection was turned OFF.' }, { re: /get-(eventlog|winevent).*application/i, note: 'svch0st.exe started from ' + v.vector + ' at ' + v.at + '.' }],
    chat: { open: 'My files have strange names and there is a note asking for money! What do I do?', topics: [
      { q: 'Pull the network cable out of the PC now, but leave the PC switched ON.', a: env => { const m = env.machines[pc]; m.link = false; env.flags.isolated = true; S.act(env, 'isolate', pc); return 'Cable pulled. PC still on.'; }, k: /cable|unplug|pull|isolate|disconnect/i },
      { q: 'What did you open just before this started?', a: v.story, k: /open|before|click|email|usb/i },
      { q: 'Please plug the network cable back in.', a: env => { const m = env.machines[pc]; if (m.av.threats.some(t => t.status === 'Active') || m.procs.some(p => p.name === 'svch0st.exe')) return 'Are you sure? Is the PC clean now? (I will wait until you have cleaned it.)'; m.link = true; S.act(env, 'reconnect', pc); return 'Plugged back in.'; }, k: /plug.*back|reconnect|back in/i }],
      verify: { ok: 'Nothing new is being renamed and the PC is back on the network. I will tell the manager about the files for restore from backup.', no: env => env.machines[pc].link ? 'Are we sure it is clean?' : 'The PC is still unplugged.' } },
    solved: env => { const m = env.machines[pc]; return !m.procs.some(p => p.name === 'svch0st.exe') && m.av.rt && m.av.threats.every(t => t.status !== 'Active') && m.link && !!env.flags.isolated; },
    penalties: [{ test: env => !env.flags.isolated || S.actIndex(env, 'kill') < 0 || env.actions.findIndex(a => a.type === 'isolate') > env.actions.findIndex(a => a.type === 'kill'), pts: 25, msg: 'Did not isolate the PC from the network before working on it. Ransomware spreads to shared drives.' },
      { test: env => env.flags.encrypted > 6, pts: 10, msg: 'Too slow to contain: more files on the shared drive were encrypted.' }],
    causes: ['Disk corruption', 'Ransomware (fake svch0st.exe) launched from ' + v.vector + ' with Defender turned off', 'Excel update failed', 'User renamed files'], cause: 1,
    keywords: ['ransomware', 'isolate', 'svch0st', 'full scan', 'real-time', 'backup', 'restore'],
    hints: ['Contain first: in Chat, ask the user to pull the network cable (leave the PC ON for evidence).', g('Task Manager: find the fake system process and end it.', 'tasklist; taskkill /im svch0st.exe /f'),
      g('Windows Security: turn Real-time protection on, run a FULL scan, remove the threat.', 'Set-MpPreference -DisableRealtimeMonitoring $false; Start-MpScan -ScanType FullScan; Remove-MpThreat'),
      'When clean, ask the user to plug the cable back in. Report the encrypted files for restore from backup, and never pay the ransom.'],
    lesson: 'Ransomware: isolate the machine first (cable out, power on), stop the process, clean it, and restore files from backup. Look for fake names like svch0st.exe in odd folders, and treat "Defender turned off" as a red flag.',
    model: 'Ransomware ' + v.threat + ' (svch0st.exe) from ' + v.vector + ' on ' + pc + '. Isolated (cable pulled), killed process, enabled RT, full scan removed threat, reconnected. Encrypted files to be restored from backup; ransom not paid.',
    solve: ['#0', 'dir C:\\Users\\Public\\Documents', 'tasklist', 'taskkill /im svch0st.exe /f', 'Get-MpComputerStatus', 'Set-MpPreference -DisableRealtimeMonitoring $false', 'Start-MpScan -ScanType FullScan', 'Get-MpThreatDetection', 'Remove-MpThreat', '#2', '?']
  };
}, [{ code: 'DHA', who: 'Mehwish Akram', role: 'Branch Accountant', sam: 'makram', at: '11:02', threat: 'Ransom:Win32/LockKhan.A', vector: 'an email attachment "Invoice_Dec.zip"', story: 'I opened a zip file from an email called Invoice_Dec. It asked me to "enable content".' },
  { code: 'F7', who: 'Zeeshan Ali', role: 'Store Keeper', sam: 'zali', at: '14:20', threat: 'Ransom:Win32/Cryptor.Q', vector: 'a USB drive (E:\\Payroll.exe)', story: 'A delivery driver gave me a USB with "payroll". I opened Payroll.exe.' },
  { code: 'GUL', who: 'Faisal Qureshi', role: 'Branch Accountant', sam: 'fqureshi', at: '16:45', threat: 'Ransom:Win32/Paradise.K', vector: 'a fake "WhatsApp Desktop" installer', story: 'I downloaded WhatsApp Desktop from a website that was not Microsoft Store.' }]);

/* ---- 8. DHCP scope exhausted by a rogue AP ---- */
T(3, 'Networking', v => {
  const net = H.net(v.code), srv = v.code + '-SRV01', pc = v.code + '-POS-04';
  const rogue = n => ({ ip: net + '.' + n, host: (n % 2 ? 'android-' : 'iPhone-') + (n * 977 % 4096).toString(16), mac: 'DA-' + n.toString(16).padStart(2, '0') + '-7C-11-' + (n * 7 % 99) + '-0A', exp: '13/12/2026 08:00', kind: 'Active', rogue: true });
  const fill = sc => { for (let n = 40; n <= 80 && S.scopeFree(sc) > 0; n++) if (!sc.leases.some(l => l.ip === net + '.' + n)) sc.leases.push(rogue(n)); };
  return {
    title: 'New till cannot get an IP address', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.',
    body: 'A fourth till (' + pc + ') was delivered today. It shows "No network / 169.254". Staff also say the guest Wi-Fi feels "very fast since last week".',
    setup(env) {
      const s = H.srv(env, v.code, 1, { services: { MSSQLSERVER: {}, LanmanServer: {}, DHCPServer: {} } }); env.dhcpScopes[net] = [srv];
      s.scope = { id: net + '.0', name: H.BR[v.code].n + ' LAN', start: net + '.21', end: net + '.80', lease: '8.00:00:00', leases: [
        { ip: net + '.21', host: v.code + '-POS-01', mac: S.macFor(v.code + '-POS-01'), exp: '12/12/2026 09:00', kind: 'Active' }, { ip: net + '.22', host: v.code + '-POS-02', mac: S.macFor(v.code + '-POS-02'), exp: '12/12/2026 09:00', kind: 'Active' },
        { ip: net + '.23', host: v.code + '-POS-03', mac: S.macFor(v.code + '-POS-03'), exp: '12/12/2026 09:00', kind: 'Active' }, { ip: net + '.31', host: v.code + '-BOH-01', mac: S.macFor(v.code + '-BOH-01'), exp: '12/12/2026 09:00', kind: 'Active' }] };
      for (let n = 24; n <= 30; n++) s.scope.leases.push(rogue(n)); for (let n = 32; n <= 39; n++) s.scope.leases.push(rogue(n)); fill(s.scope);
      const p = H.pos(env, v.code, 4, { m: { ip: '', leaseIp: net + '.24' } }); S.dhcpRenew(env, p);
      S.ev(s, 'System', { time: '05/12/2026 09:30:00', type: 'Warning', source: 'Microsoft-Windows-DHCP-Server', id: 1020, msg: 'Scope, ' + net + '.0, is 100 percent full with only 0 IP addresses remaining.' });
      S.ev(s, 'System', { time: '05/12/2026 09:31:00', type: 'Error', source: 'Microsoft-Windows-DHCP-Server', id: 1063, msg: 'There are no IP addresses available for lease in the scope or superscope "' + net + '.0".' });
    },
    tick(env) { if (!env.flags.rogueGone) fill(env.machines[srv].scope); },
    evidence: [{ re: /get-dhcpserverv4scopestatistics/i, on: srv, note: 'Scope is 100% in use, 0 free.' }, { re: /get-dhcpserverv4lease/i, on: srv, note: 'Most leases are phones (android-*, iPhone-*): guest devices are getting addresses from the POS network.' },
      { re: /get-(eventlog|winevent).*system/i, on: srv, note: 'DHCP 1020/1063: scope full, no addresses for new devices.' }],
    chat: { open: 'The new till has no network. The other 3 are fine.', topics: [
      { q: 'Has anyone plugged in a new Wi-Fi router or box near the counter?', a: env => { env.flags.rogueGone = true; S.act(env, 'rogueremoved', v.code); return v.found; }, k: /router|wifi|wi-fi|box|access point|ap/i },
      { q: 'Please restart the new till.', a: env => { const m = env.machines[pc]; const ok = S.dhcpRenew(env, m); return ok ? 'Restarted. It shows an IP ' + m.ip + ' and POS ONLINE!' : 'Restarted. Still 169.254.'; }, k: /restart|reboot/i }],
      verify: { ok: 'All four tills are online. Thank you!', no: 'The new till still has no network.' } },
    solved: env => env.machines[pc].ip === net + '.24' && !!env.flags.rogueGone,
    penalties: [{ test: env => env.actions.some(a => a.type === 'dhcpremove' && a.legit > 0), pts: 20, msg: 'Deleted leases of real company devices (tills/PCs).' }, { test: env => S.did(env, 'dhcpend'), pts: 10, msg: 'Enlarged the scope instead of removing the cause.' }],
    causes: ['New till faulty', 'A rogue Wi-Fi router bridged guest phones onto the POS network and used up the DHCP scope', 'DHCP service stopped', 'Wrong VLAN'], cause: 1,
    keywords: ['dhcp', 'scope', 'exhausted', 'rogue', 'lease', 'android', '1020'],
    hints: [g('Remote Desktop to ' + srv + '. DHCP console > Scope > Statistics.', 'Enter-PSSession ' + srv + '; Get-DhcpServerv4ScopeStatistics'), g('Look at Address Leases. Who holds them?', 'Get-DhcpServerv4Lease'),
      'Phones should never be on the POS network. Ask the manager (Chat) about any new Wi-Fi box. Remove the cause first, or the leases refill.',
      g('Delete only the phone leases (android-*, iPhone-*).', 'Remove-DhcpServerv4Lease -HostName android*; Remove-DhcpServerv4Lease -HostName iPhone*'), 'Ask the manager to restart the new till and test.'],
    lesson: 'A full DHCP scope stops new devices joining. Find who holds the leases. Unknown phones on a POS network mean a rogue bridge or AP: remove it first, then clear its leases. Enlarging the scope only hides the problem.',
    model: srv + ' scope 100% full (1020/1063). Leases held by phones via a rogue Wi-Fi router (' + v.dev + '). Router removed; deleted android*/iPhone* leases only; ' + pc + ' got ' + net + '.24 and is online.',
    solve: ['Enter-PSSession ' + srv, 'Get-DhcpServerv4ScopeStatistics', 'Get-DhcpServerv4Lease', 'Get-EventLog -LogName System -Newest 5', '#0', 'Remove-DhcpServerv4Lease -HostName android*', 'Remove-DhcpServerv4Lease -HostName iPhone*', 'exit', '#1', '?']
  };
}, [{ code: 'GUL', who: 'Usman Tariq', dev: 'TP-Link travel router', found: 'Oh... a waiter plugged a small TP-Link router into the wall behind the counter so customers get "better Wi-Fi". I unplugged it.' },
  { code: 'DHA', who: 'Omar Farooq', dev: 'home Wi-Fi router', found: 'Yes, the cashier brought his old home router and plugged it into the till network port last week. Removed now.' },
  { code: 'SDR', who: 'Tariq Mehmood', dev: 'Wi-Fi extender', found: 'There is a Wi-Fi extender with a cable going to the network socket by the stairs. Unplugged it now.' }]);

/* ---- 9. DNS service stopped on DC01 while DC02 is down ---- */
T(3, 'Active Directory', v => ({
  title: 'Nothing can find any server by name', branch: 'All branches', priority: 'Critical', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.', docs: [{ kind: 'change', title: 'Today', text: v.note }],
  body: 'Since ' + v.at + ' ERP, the S: drives and email clients across the company say "server not found". Internet browsing by IP address still works.',
  setup(env) {
    env.machines['HQ-DC02'].up = false;
    const dns = H.DC(env).services.DNS; dns.status = 'Stopped'; dns.start = v.start;
    S.ev(H.DC(env), 'System', { time: '05/12/2026 ' + v.at + ':10', type: v.evType, source: v.evSrc, id: v.evId, msg: v.evMsg });
  },
  evidence: [{ re: /nslookup/i, note: 'DNS request timed out: no DNS server answers.' }, { re: /ping\s+10\.0\.0\.1[01]/i, note: 'HQ-DC01 answers ping by IP; HQ-DC02 is down.' },
    { re: /enter-pssession\s+10\.0\.0\.10/i, note: 'Connected to HQ-DC01 by IP (its name cannot be resolved right now).' }, { re: /get-service.*dns|sc\s+query\s+dns/i, on: 'HQ-DC01', note: 'DNS Server service on HQ-DC01 is Stopped (start type ' + v.start + ').' },
    { re: /get-(eventlog|winevent).*system/i, on: 'HQ-DC01', note: v.evNote }],
  chat: { open: 'Nothing works! ERP, S: drive, Outlook all say server not found.', topics: [{ q: 'Is anything happening with the servers today?', a: v.story, k: /server|today|happening|maintenance/i }],
    verify: { ok: 'Everything is back: ERP, S: and Outlook. Phew!', no: 'Still "server not found".' } },
  works: env => H.DC(env).services.DNS.status === 'Running' && S.resolve(env, env.machines['HQ-IT-01'], 'erpdb').ok,
  lasting: [{ ok: env => H.DC(env).services.DNS.start === 'Automatic', msg: 'The DNS Server service is not set to Automatic, so it will not start after the next reboot.' }],
  penalties: [{ test: env => S.did(env, 'edit', S.HOSTS), pts: 15, msg: 'Patched a hosts file. That hides the outage on one PC and leaves everyone else down.' }, { test: env => S.did(env, 'dns'), pts: 15, msg: 'Pointed a PC at public DNS. Public DNS cannot resolve internal names.' }],
  causes: ['Internet outage', 'The only reachable DNS server (HQ-DC01) has its DNS service stopped while HQ-DC02 is down', 'ERP server crashed', 'Expired certificates'], cause: 1,
  keywords: ['dns', 'hq-dc01', '10.0.0.10', 'service', 'automatic', 'nslookup'],
  hints: ['Prove it is name resolution: nslookup erpdb fails, but ping 10.0.0.45 works.', 'Which DNS servers do clients use? 10.0.0.10 and 10.0.0.11. Ping both.',
    g('Remote Desktop to the DC by IP address (10.0.0.10), since names do not resolve.', 'Enter-PSSession 10.0.0.10'), g('Services > DNS Server: Startup type Automatic, Start. (Or the DNS Manager console.)', 'Set-Service DNS -StartupType Automatic; Start-Service DNS'),
    'Disconnect and test nslookup erpdb. Then chase why HQ-DC02 is down: with only one DNS server there is no redundancy.'],
  lesson: '"Nothing works by name, but IPs work" is DNS. When names fail, connect by IP. With two DNS servers, one down is fine; both unavailable is an outage. Check both, restore one fast, then fix redundancy.',
  model: 'Company-wide name resolution failure: HQ-DC02 down (' + v.dc2 + ') and DNS service on HQ-DC01 stopped (' + v.why + '). Connected by IP, set DNS Automatic and started. Names resolve; follow up on HQ-DC02.',
  solve: ['nslookup erpdb', 'ping 10.0.0.45', 'ping 10.0.0.10', 'ping 10.0.0.11', 'Enter-PSSession 10.0.0.10', 'Get-Service DNS', 'Get-EventLog -LogName System -Newest 5', 'Set-Service DNS -StartupType Automatic', 'Start-Service DNS', 'exit', 'nslookup erpdb', '?']
}), [
  { who: 'Nadia Iqbal', role: 'Finance Officer', at: '09:12', start: 'Manual', note: 'HQ-DC02 was taken down this morning for disk replacement (CHG-401).', dc2: 'planned disk replacement', why: 'stopped after a failed update and set to Manual', evType: 'Error', evSrc: 'Service Control Manager', evId: 7023, evMsg: 'The DNS Server service terminated with the following error: The update did not complete. Start type was changed to demand start.', evNote: 'Event 7023: the DNS Server service stopped after an update, start type changed to Manual.', story: 'IT changed a disk on one server this morning, I think.' },
  { who: 'Usman Tariq', role: 'Branch Manager, Gulberg', at: '11:40', start: 'Disabled', note: 'HQ-DC02 has been off since a power cut in the server room at 06:00.', dc2: 'power cut', why: 'disabled by a contractor "testing" the DNS role', evType: 'Information', evSrc: 'Service Control Manager', evId: 7040, evMsg: 'The start type of the DNS Server service was changed from auto start to disabled. User: KARAKHOUSE\\contractor1', evNote: 'Event 7040: a contractor account changed the DNS Server service to Disabled.', story: 'A contractor was working in the server room this morning.' },
  { who: 'Mehwish Akram', role: 'Branch Accountant, DHA', at: '14:05', start: 'Manual', note: 'HQ-DC02 is stuck at "Configuring Windows updates" since 13:00.', dc2: 'stuck on Windows updates', why: 'crashed (out of memory) with recovery set to "take no action"', evType: 'Error', evSrc: 'Service Control Manager', evId: 7031, evMsg: 'The DNS Server service terminated unexpectedly. It has done this 1 time(s). The following corrective action will be taken in 0 milliseconds: No action.', evNote: 'Event 7031: DNS Server crashed and recovery is "No action".', story: 'One of the servers is updating, the IT guy said.' }
]);

/* ---- 10. New branch PC: three problems at once ---- */
T(3, 'Active Directory', v => {
  const net = H.net(v.code), pc = v.code + '-BOH-03', gpo = { Lahore: 'Branch-Lahore-Drives', Karachi: 'Branch-Karachi-Drives', Islamabad: 'Branch-North-Drives', Rawalpindi: 'Branch-North-Drives' }[H.city(v.code)];
  const target = S.ou('Workstations', v.code);
  return {
    title: 'New accountant\'s PC: no network, no S: drive, no ERP', branch: H.where(v.code), priority: 'High', reporter: { name: v.name, role: 'Branch Accountant' }, start: pc,
    banner: 'Console session to ' + pc + '. A contractor set it up yesterday for the new accountant ' + v.name + ' (' + v.sam + ', starting today, HR-' + v.hr + ').',
    body: 'The new accountant cannot do anything: "no internet", no S: drive, and ERP says access denied. The contractor "set a fixed IP to make it faster" and joined it to the domain.',
    setup(env) {
      H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: 'Branch Accountant - ' + H.BR[v.code].n, groups: [] });
      H.boh(env, v.code, 1); H.srv(env, v.code);
      const m = H.boh(env, v.code, 3, { user: v.sam, ou: 'CN=Computers,' + S.BASEDN, leaseIp: net + '.33' });
      m.dhcp = false; S.setIp(env, m, net + '.' + v.badIp); m.gw = net + '.254';
      env.flags.token = { [v.sam]: S.groupsOf(env, v.sam) };
      S.ev(m, 'System', { time: '05/12/2026 08:40:57', type: 'Error', source: 'NETLOGON', id: 5719, msg: 'This computer was not able to set up a secure session with a domain controller in domain KARAKHOUSE.' });
    },
    evidence: [{ re: /ipconfig|get-netipconfiguration/i, note: 'Static IP ' + net + '.' + v.badIp + ' with gateway ' + net + '.254, which does not exist. The branch gateway is ' + net + '.1.' },
      { re: new RegExp('get-adcomputer\\s+.*' + pc, 'i'), note: pc + ' is in CN=Computers, so ' + gpo + ' (S: drive) does not apply.' },
      { re: new RegExp('erpadmin\\s+user\\s+' + v.sam + '|get-adprincipalgroupmembership\\s+.*' + v.sam, 'i'), note: v.sam + ' is only in Domain Users: no ERP groups.' }],
    chat: { open: 'Nothing works on my new PC. No internet, no S: drive, ERP says access denied.', topics: [
      { q: 'What does your job need in ERP?', a: 'Sales & Inventory, and the Daily Cash-Up like the previous accountant. My manager approved it in HR-' + v.hr + '.', k: /erp|need|module|job/i },
      { q: 'Please restart the PC and sign in again.', a: env => { const m = env.machines[pc]; if (m.dhcp) S.dhcpRenew(env, m); m.gpoApplied = S.gposFor(env, env.ad.computers[pc.toLowerCase()].ou); env.flags.token[v.sam] = S.groupsOf(env, v.sam); return 'Restarted and signed in again.'; }, k: /restart|reboot|sign/i }],
      verify: { ok: 'Internet works, S: drive is there, and ERP Cash-Up opens. Perfect!', no: env => { const m = env.machines[pc]; return !S.reach(env, m, '10.0.0.10').ok ? 'Still no network.' : !m.gpoApplied.includes(gpo) ? 'Network works but no S: drive.' : 'ERP still says access denied.'; } } },
    solved: env => { const m = env.machines[pc], tk = env.flags.token[v.sam] || []; return m.dhcp && m.ip === net + '.33' && m.gpoApplied.includes(gpo) && tk.includes('GG-ERP-Users') && tk.includes('GG-ERP-CashUp'); },
    penalties: [{ test: env => env.actions.some(a => a.type === 'groupadd' && a.target === v.sam && /admin|manager|finance/i.test(a.group)), pts: 30, msg: 'Gave more access than the role needs.' }],
    causes: ['Faulty network card', 'Three setup mistakes: a static IP with a wrong gateway, the computer left in CN=Computers, and the user not in the ERP groups', 'ERP outage', 'Expired password'], cause: 1,
    keywords: ['dhcp', 'gateway', 'ou', 'gpo', 'group', 'GG-ERP-CashUp', 'restart'],
    hints: [g('Network Connections > Ethernet > IPv4: what is set? Compare with the branch gateway ' + net + '.1.', 'ipconfig /all'),
      g('Set IPv4 back to "Obtain an IP address automatically".', 'netsh interface ip set address "Ethernet" dhcp'),
      g('In ' + ADUC + ' move ' + pc + ' to Branches > ' + H.city(v.code) + ' > Workstations.', 'Move-ADObject ' + pc + ' -TargetPath "' + target + '"'),
      g('Add ' + v.sam + ' to GG-ERP-Users and GG-ERP-CashUp (approved in HR-' + v.hr + ').', 'Add-ADGroupMember GG-ERP-Users -Members ' + v.sam + '; Add-ADGroupMember GG-ERP-CashUp -Members ' + v.sam),
      'Ask the user to restart and sign in (Chat) so the PC gets policy and the new groups, then test.'],
    lesson: 'Work bottom-up: network first (a wrong static gateway breaks everything else), then computer policy (OU placement), then user access (groups, with a fresh sign-in). One ticket can hide several faults.',
    model: pc + ': contractor set static ' + net + '.' + v.badIp + ' with gateway .254, left the computer in CN=Computers, and ' + v.sam + ' had no ERP groups. Set DHCP, moved to ' + H.city(v.code) + ' Workstations, added GG-ERP-Users and GG-ERP-CashUp (HR-' + v.hr + '), restart. All working.',
    solve: ['ipconfig /all', 'ping 10.0.0.10', 'netsh interface ip set address "Ethernet" dhcp', 'ping 10.0.0.10', 'Get-ADComputer ' + pc, 'Move-ADObject ' + pc + ' -TargetPath "' + target + '"', 'erpadmin user ' + v.sam,
      'Add-ADGroupMember GG-ERP-Users -Members ' + v.sam, 'Add-ADGroupMember GG-ERP-CashUp -Members ' + v.sam, '#1', '?']
  };
}, [{ code: 'JT', sam: 'bnaveed', name: 'Bilal Naveed', hr: 944, badIp: 150 }, { code: 'CLF', sam: 'sahmed', name: 'Sara Ahmed', hr: 951, badIp: 200 }, { code: 'F7', sam: 'aqureshi', name: 'Ali Qureshi', hr: 957, badIp: 99 }]);

/* ---- 11. Router ACL blocks ERP SQL ---- */
T(3, 'Router & Switch', v => {
  const net = H.net(v.code), rtr = v.code + '-RTR01', pc = v.code + '-BOH-01';
  return {
    title: 'ERP cannot reach the database from one branch after a "security hardening"', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Accountant' }, start: pc,
    banner: 'Remote session to ' + pc + '.', docs: [{ kind: 'change', title: 'CHG-' + v.chg + ' (yesterday)', text: 'Security contractor hardening of ' + rtr + ' (access lists). Closed as successful.' }],
    body: 'Since this morning ERP on every ' + H.BR[v.code].n + ' PC says "Cannot connect to database server erpdb". Email and internet work. Other branches are fine.',
    setup(env) {
      H.srv(env, v.code); H.boh(env, v.code, 1); const r = S.router(env, v.code);
      r.acls['110'] = [{ seq: 10, action: 'deny', src: '192.168.30.0', wild: '0.0.0.255', dst: 'any' }, { seq: 20, action: 'deny', src: 'any', wild: '', dst: '10.0.0.45', port: 1433 }, { seq: 30, action: 'deny', src: 'any', wild: '', dst: 'any', port: 23 }, { seq: 40, action: 'permit', src: 'any', wild: '', dst: 'any' }];
      r.aclOut['Gi0/0'] = '110';
      r.log.unshift('*Dec  4 18:22: %SYS-5-CONFIG_I: Configured from console by contractor (' + v.reason + ')');
    },
    evidence: [{ re: /test-netconnection.*1433|tnc.*1433/i, note: 'Port 1433 on erpdb (10.0.0.45) is blocked, but ping works: something is filtering that port.' }, { re: /^ssh/i, note: 'Logged in to ' + rtr + '.' },
      { re: /sh.*access-l/i, note: 'ACL 110 line 20 denies tcp to 10.0.0.45 port 1433: the ERP database. Line 10 (guest block) and 30 (telnet block) are fine.' }, { re: /sh.*log/i, note: 'Router log: configured by contractor yesterday evening.' }],
    chat: { open: 'ERP cannot connect to the database since this morning. Internet works.', topics: [{ q: 'Did anyone work on the network yesterday?', a: 'Yes, a security company person came to "harden" the router.', k: /network|yesterday|work|anyone/i }],
      verify: { ok: 'ERP opens again! Thank you.', no: 'Still cannot connect to the database.' } },
    works: env => S.portHook(env, env.machines[pc], '10.0.0.45', 1433),
    lasting: [{ ok: env => { const r = S.dev(env, rtr); return r.aclOut['Gi0/0'] === '110' && r.acls['110'] && r.acls['110'].some(l => l.seq === 10); }, msg: 'The whole security ACL was removed instead of only the bad line, so the branch lost its other protections.' }, { ok: env => S.dev(env, rtr).saved, msg: 'The router change was not saved (write memory) and will be lost on reload.' }],
    penalties: [{ test: env => S.did(env, 'acldelete') || S.did(env, 'aclunapply'), pts: 25, msg: 'Removed the whole ACL. That also dropped the guest-network and telnet protections.' }],
    causes: ['ERP server down', 'A new router ACL line denies TCP 1433 to the ERP database', 'DNS failure', 'ERP licence'], cause: 1,
    keywords: ['acl', '1433', 'access-list', 'erpdb', 'sequence', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'Test the path: ping 10.0.0.45 works? Then Test-NetConnection 10.0.0.45 -Port 1433.', 'ssh ' + net + '.1, enable, show access-lists, show logging.',
      'Remove only the bad line: configure terminal, ip access-list extended 110, no 20, end.', 'write memory, exit, re-test port 1433, ask the user. Tell the contractor which line broke ERP.'],
    lesson: 'Ping only proves ICMP. When an app fails but ping works, test the actual port. Fix ACLs with surgery (remove one sequence), not by deleting the whole list, which also removes the protections that were right.',
    model: 'CHG-' + v.chg + ' added ACL 110 seq 20 "deny tcp any host 10.0.0.45 eq 1433" on ' + rtr + ' Gi0/0 out (' + v.reason + '), blocking ERP. Removed seq 20 only, saved. Port 1433 open; ERP works. Guest and telnet rules kept.',
    solve: ['ping 10.0.0.45', 'Test-NetConnection 10.0.0.45 -Port 1433', 'ssh ' + net + '.1', 'enable', 'show access-lists', 'configure terminal', 'ip access-list extended 110', 'no 20', 'end', 'write memory', 'exit', 'Test-NetConnection 10.0.0.45 -Port 1433', '?']
  };
}, [{ code: 'DHA', who: 'Mehwish Akram', chg: 412, reason: 'block SQL worms' }, { code: 'F7', who: 'Zeeshan Ali', chg: 418, reason: 'CIS hardening template' }]);
})();
