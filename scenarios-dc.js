/* Branchline Help Desk: domain controller tickets (L1 to L3).
   Secure channel, replication latency between sites, DC health check, replication switched off, SRV records,
   SYSVOL (DFSR) dirty shutdown and stale member (4012), PDC time source, account lockout source on the PDC,
   retiring a DC (FSMO transfer + demotion), seizing roles after a DC died (metadata + DNS cleanup),
   and a USN rollback (forced demotion, metadata cleanup, promotion again).
   Nothing in a ticket hands over the cause, the DC names or IPs: they come from the tools, IT docs and staff. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g;
const lc = s => String(s || '').toLowerCase();
const CAT = 'Domain Controllers';
const IT = { name: 'Saad Mirza', role: 'IT Manager' };
const TIME_STD = { kind: 'std', title: 'Time standard (domain)', text: 'The domain controller that holds the PDC emulator role is the only reliable time source: it syncs from 0.pk.pool.ntp.org and 1.pk.pool.ntp.org (flag 0x8) and is marked reliable. Every other DC and every member uses the domain hierarchy (NT5DS) and is not marked reliable. When the PDC emulator role moves, reconfigure both the old and the new holder. Kerberos fails when a clock is more than 5 minutes off.' };
const SITES_STD = { kind: 'std', title: 'AD sites and replication', text: 'AD sites: Lahore-HQ (Head Office, Gulberg, Johar Town), Karachi (DHA Phase 6, Clifton), North (F-7 Markaz, Saddar). A branch site has its own domain controller in the branch server cupboard; PCs sign in at the DC of their own site and fall back to Head Office over the WAN. Site link DEFAULTIPSITELINK: cost 100, replication every 180 minutes. Inside a site, changes replicate within seconds.' };
const DCDNS_STD = { kind: 'std', title: 'DNS settings on domain controllers', text: 'Preferred DNS server: another DC (branch DCs use HQ-DC01). Alternate: 127.0.0.1 (itself). Never a public DNS server on a DC or a domain member: the DCs forward internet names themselves. A DC registers its locator (SRV) records through the Net Logon service.' };
const SUB = n => 'CN=SYSVOL Subscription,CN=Domain System Volume,CN=DFSR-LocalSettings,CN=' + n + ',OU=Domain Controllers,DC=karakhouse,DC=local';
const userPC = (env, sam, code) => S.userPC(env, sam, code);
const dcm = (env, n) => env.machines[n];

/* ======================= L1 ======================= */

/* ---- 1. Broken secure channel after an old image was restored ---- */
T(1, CAT, v => {
  const pc = v.code + '-BOH-0' + v.n;
  return {
    title: 'PC says "The trust relationship ... failed"', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: v.role }, start: pc,
    banner: 'Remote support session to ' + pc + '. ' + H.first(v.who) + ' signed in with the local administrator account so you can work.',
    body: 'Nobody can sign in on the back-office PC with their own account. Windows says: "The trust relationship between this workstation and the primary domain failed." The local admin login still works.',
    setup(env) {
      S.dcOn(env); const u = H.user(env, { sam: v.sam, name: v.who, code: v.code, city: H.city(v.code), title: v.role + ' - ' + H.BR[v.code].n, groups: ['GG-ERP-Users'] });
      const m = H.boh(env, v.code, v.n, { user: u.sam }); m.trustBroken = true; env.ad.computers[lc(pc)].pwdLastSet = v.pwdSet;
      S.ev(m, 'System', { time: '05/12/2026 09:12:40', type: 'Error', source: 'NETLOGON', id: 3210, msg: 'This computer could not authenticate with \\\\hq-dc01.karakhouse.local, a Windows domain controller for domain KARAKHOUSE, and therefore this computer might deny logon requests. This inability to authenticate might be caused by another computer on the same network using the same name or the password for this computer account is not recognized. If this message appears again, contact your system administrator.' });
      S.ev(m, 'System', { time: '05/12/2026 08:58:03', type: 'Error', source: 'NETLOGON', id: 3210, msg: 'This computer could not authenticate with \\\\hq-dc02.karakhouse.local, a Windows domain controller for domain KARAKHOUSE, and therefore this computer might deny logon requests. This inability to authenticate might be caused by another computer on the same network using the same name or the password for this computer account is not recognized.' });
      S.ev(m, 'System', { time: '04/12/2026 17:20:11', type: 'Information', source: 'Microsoft-Windows-Kernel-General', id: 12, msg: 'The operating system started at system time 2026-12-04T17:19:58. (First start after the system image restore.)' });
      S.ev(m, 'Security', { time: '05/12/2026 09:12:41', type: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4625, msg: 'An account failed to log on.\n  Account Name: ' + u.sam + '\n  Account Domain: KARAKHOUSE\n  Failure Reason: The trust relationship between this workstation and the primary domain failed.\n  Status: 0xC000018D' });
    },
    evidence: [
      { re: /get-(eventlog|winevent).*(system|security)/i, on: pc, note: 'NETLOGON 3210: this PC cannot authenticate with the domain controllers. Its computer account password is not recognised.', clue: 'Read the event logs on the PC (Event Viewer > System)' },
      { re: /nltest.*dsgetdc|ping\s+hq-dc|nslookup|resolve-dnsname|get-addomaincontroller.*discover/i, on: pc, note: 'The PC still finds and reaches a domain controller: network and DNS are fine.', clue: 'Rule out the network: can the PC find a DC? (nltest /dsgetdc:karakhouse.local)' },
      { re: /test-computersecurechannel(?!.*repair)|nltest.*\/sc_(query|verify)|netdom\s+verify/i, on: pc, note: 'The secure channel test fails (False / ERROR_ACCESS_DENIED): the trust between the PC and the domain is broken.', clue: 'Test the secure channel between the PC and the domain' },
      { re: /get-adcomputer.*propert/i, note: 'In AD the computer account password was last changed on ' + v.pwdSet + ', after the date of the restored image: the PC has an older password than AD.', clue: 'Look at the PC\'s computer account in AD (Get-ADComputer <pc> -Properties *)' }],
    chat: { open: 'Nobody can log in on the back-office PC! It says the trust relationship failed.', topics: [
      { q: 'Was anything done to this PC recently?', a: v.story, k: /recent|done|change|repair|restor|image|happen|shop|contractor/i },
      { q: 'Can anyone sign in with their own account on it?', a: 'No. Not me, not the others. Only that local admin account works.', k: /anyone|other|colleague|own account|sign in|log ?in/i },
      { q: 'Do the other PCs in the branch work?', a: 'Yes, the tills and the other PC are fine. Only this one.', k: /other pc|tills?|rest|others/i }],
      verify: { ok: 'I signed in with my own account. Desktop and S: drive are back. Thank you!', no: env => dcm(env, pc).needReboot ? 'Still the trust error. (Did the PC restart after the change?)' : 'Still: "The trust relationship between this workstation and the primary domain failed."' } },
    works: env => { const m = dcm(env, pc); return !m.trustBroken && !m.needReboot && !m.workgroup; },
    penalties: [{ test: env => S.did(env, 'pwreset'), pts: 10, msg: 'Reset a user\'s password. The user accounts were fine; the computer account was the problem.' }],
    causes: ['Network or DNS problem at the branch', 'The PC was restored from an old image, so its computer account password no longer matches AD (broken secure channel)', 'The user\'s password expired', 'A domain controller is down'], cause: 1,
    keywords: ['secure channel', 'trust', 'computer account', 'machine password', 'image', 'restore', '3210'],
    hints: [g('Read Event Viewer > System on this PC. Look for NETLOGON errors.', 'Get-EventLog -LogName System -Newest 10'),
      'Rule out the network first: can this PC find a domain controller? (PowerShell: nltest /dsgetdc:karakhouse.local)',
      'Test the secure channel between this PC and the domain. (PowerShell: Test-ComputerSecureChannel)',
      'Ask the user what was done to the PC recently, and compare with the computer account in AD: Active Directory Users and Computers > the PC > Attribute Editor > pwdLastSet (PowerShell: Get-ADComputer <pc> -Properties PasswordLastSet).',
      g('Repair the secure channel. No rejoin is needed. Use your IT admin account when it asks for credentials.', 'Test-ComputerSecureChannel -Repair -Credential KARAKHOUSE\\it.tech'),
      'Run Test-ComputerSecureChannel again (True), then ask the user to sign in.'],
    lesson: 'Every domain computer has its own account and password in AD, which the PC changes by itself every 30 days. Restoring an old image or VM snapshot puts the old password back, so the DCs stop trusting the PC. Repair the secure channel (Test-ComputerSecureChannel -Repair, Reset-ComputerMachinePassword or netdom resetpwd). Rejoining also works but is slower; resetting user passwords does nothing.',
    model: pc + ': NETLOGON 3210, Test-ComputerSecureChannel False. ' + v.storyShort + '; AD has a newer machine password (' + v.pwdSet + '). Repaired with Test-ComputerSecureChannel -Repair; test True, user signed in.',
    solve: ['Get-EventLog -LogName System -Newest 10', 'nltest /dsgetdc:karakhouse.local', 'Test-ComputerSecureChannel', '#0', 'Get-ADComputer ' + pc + ' -Properties *', 'Test-ComputerSecureChannel -Repair -Credential KARAKHOUSE\\it.tech', 'Test-ComputerSecureChannel', '?']
  };
}, [{ code: 'CLF', n: 1, who: 'Mariam Sheikh', sam: 'msheikh', role: 'Branch Accountant', pwdSet: '21/11/2026 08:14:02', story: 'Yes! The hard disk died last week. A contractor put in a new disk on Thursday and restored "the backup image" from August.', storyShort: 'Restored on Thursday from an August disk image after a disk failure' },
  { code: 'GUL', n: 2, who: 'Faisal Qureshi', sam: 'fqureshi', role: 'Branch Accountant', pwdSet: '26/11/2026 07:51:30', story: 'There was a virus scare on Tuesday. The computer shop "reset it to a backup" from September. Since then this message.', storyShort: 'Reset by a computer shop to a September backup after a virus scare' }]);

/* ---- 2. Password reset has not reached the branch site's DC yet ---- */
T(1, CAT, v => {
  const pcName = v.code + '-LT-' + v.sam.toUpperCase();
  const DC = v.dc;
  return {
    title: 'New password from the help desk "does not work"', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.', docs: [SITES_STD],
    body: 'The help desk reset my password about 20 minutes ago (' + v.prev + '). I am typing the new temporary password exactly as I was told, but Windows says "The user name or password is incorrect." I checked it with the help desk twice.',
    setup(env) {
      S.dcOn(env); S.dcBranch(env, 'DHA'); S.dcBranch(env, 'F7');
      const u = env.ad.users[v.sam]; const before = { pwd: u.pwd, pwdLast: u.pwdLast, mustChange: false };
      u.pwd = 'Karak#Temp4471'; u.pwdLast = '05/12/2026 10:12'; u.mustChange = true; u.bad = 3; u.lastBad = '05/12/2026 10:28';
      env.flags.pwChange = S.dcChange(env, 'HQ-DC01', 'user', u.sam, { before, after: { pwd: u.pwd, pwdLast: u.pwdLast } }, ['HQ-DC01', 'HQ-DC02']).id;
      ['DHA-DC01', 'F7-DC01'].forEach(b => { S.dcLink(env, b, 'HQ-DC01').last = '2026-12-05 08:02:41'; S.dcLink(env, 'HQ-DC01', b).last = '2026-12-05 08:02:44'; S.dcLink(env, 'HQ-DC02', b).last = '2026-12-05 08:02:47'; });
      userPC(env, u.sam, v.code);
      S.ev(dcm(env, DC), 'Security', { time: '05/12/2026 10:28:12', type: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4771, msg: 'Kerberos pre-authentication failed.\n  Account Name: ' + u.sam + '\n  Client Address: ::ffff:' + env.machines[pcName].ip + '\n  Failure Code: 0x18 (bad password)' });
    },
    evidence: [
      { re: /nltest.*dsgetdc|logonserver|^set\s+l|get-addomaincontroller.*discover/i, on: pcName, note: 'The laptop signs in at ' + DC + ', the DC of the ' + v.site + ' site, not at a head office DC.', clue: 'Find out which DC the user\'s laptop signs in at (on the laptop: nltest /dsgetdc:karakhouse.local)' },
      { re: new RegExp('get-aduser.*-server\\s+' + DC, 'i'), note: 'On ' + DC + ' the password was last set on ' + '14/10/2026: the reset has not arrived there.', clue: 'Compare the account on the user\'s DC with head office (Get-ADUser <user> -Server <DC> -Properties *)' },
      { re: /^get-aduser(?!.*-server)/i, note: 'On the head office DCs the password was reset at 10:12 today, as the help desk said.', clue: 'Check the account at head office (Get-ADUser <user> -Properties *)' },
      { re: /repadmin\s+\/(showrepl|replsummary)|get-adreplication/i, note: 'The last replication from head office to ' + v.site + ' was at 08:02. Between sites it runs every 180 minutes, so the next one is around 11:02.', clue: 'Check replication between head office and the branch site (repadmin /showrepl <DC>)' }],
    chat: { open: 'The new password the help desk gave me does not work!', topics: [
      { q: 'Which computer are you signing in on?', a: 'My laptop here at ' + H.BR[v.code].n + '. The sticker on it says ' + pcName + '.', k: /computer|laptop|pc|which|where|sticker/i },
      { q: 'Is Caps Lock on? Are you typing it exactly?', a: 'No Caps Lock. I typed it slowly, three times, exactly as the help desk spelled it.', k: /caps|typing|typed|exact|correct|spell/i }],
      verify: { ok: 'It accepted the temporary password and asked me to choose my own. I\'m in!', no: 'Still "The user name or password is incorrect."' } },
    works: env => { const c = S.dcLatest(env, 'user', v.sam); const l = S.dcLocate(env, env.machines[pcName]); return !!l.dc && S.dcHas(env, l.dc, c); },
    penalties: [{ test: env => env.dc.changes.filter(c => c.kind === 'user' && c.key === v.sam).length > 2, pts: 5, msg: 'Reset the password several times. Each new reset at head office has the same replication delay.' }],
    causes: ['The user is typing the password wrong', 'The reset was made on a head office DC and has not replicated yet to the ' + v.site + ' DC the laptop signs in at (replication between sites every 180 minutes)', 'The account is locked out', 'The password does not meet the policy'], cause: 1,
    keywords: ['replication', 'site', DC.toLowerCase(), '180', 'repadmin', 'syncall', 'logon server'],
    hints: ['Find out which DC the user\'s laptop signs in at. Remote Desktop to the laptop and check. (PowerShell: nltest /dsgetdc:karakhouse.local, or echo %logonserver%)',
      'Compare the account on that DC with head office: Active Directory Users and Computers > Change Domain Controller > their DC, open the account, then switch back. (PowerShell: Get-ADUser ' + v.sam + ' -Server <their DC> -Properties *, then the same without -Server)',
      'Check replication between head office and that site. How often do sites replicate? (PowerShell: repadmin /showrepl <DC>; Browser > Intranet > Network standards)',
      g('Push the change now: Active Directory Sites and Services › Sites › ' + v.site + ' › Servers › ' + DC + ' › NTDS Settings › right-click the connection from HQ-DC01 › Replicate Now.', 'repadmin /syncall HQ-DC01 /AdeP'),
      'Ask the user to try again.'],
    lesson: 'AD is multi-master: a change is written on one DC and replicates to the others. Inside a site that takes seconds; between sites it follows the site link schedule (here every 180 minutes). Users sign in at the DC of their own site, so a reset made at head office may not work at a branch for a while. Force replication (repadmin /syncall /AdeP, or Replicate Now), or make the reset on the user\'s DC (-Server).',
    model: v.who + ' signs in at ' + DC + ' (' + v.site + ' site). Password was reset on HQ-DC01 at 10:12; last HQ to ' + v.site + ' replication 08:02 (every 180 min), so ' + DC + ' still had the old password. Forced replication with repadmin /syncall HQ-DC01 /AdeP; user signed in with the temporary password.',
    solve: ['mstsc /v:' + pcName, 'nltest /dsgetdc:karakhouse.local', 'exit', 'Get-ADUser ' + v.sam + ' -Server ' + DC + ' -Properties *', 'Get-ADUser ' + v.sam + ' -Properties *', 'repadmin /showrepl ' + DC, 'repadmin /syncall HQ-DC01 /AdeP', '?']
  };
}, [{ code: 'CLF', who: 'Hina Baig', sam: 'hbaig', role: 'Shift Supervisor', dc: 'DHA-DC01', site: 'Karachi', prev: 'ticket INC-24093' },
  { code: 'SDR', who: 'Tariq Mehmood', sam: 'tmehmood', role: 'Branch Manager', dc: 'F7-DC01', site: 'North', prev: 'ticket INC-24095' }]);

/* ---- 3. Weekly DC health check ---- */
T(1, CAT, v => ({
  title: 'Weekly domain controller health check', branch: 'Head Office, Lahore', priority: 'Medium', reporter: IT, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.',
  body: 'Please run the weekly DC health check (dcdiag and replication) before the 11:00 IT meeting, fix anything that fails, and tell me what you found. Nobody has complained.',
  setup(env) {
    S.dcOn(env); const m = dcm(env, v.dc); const s = m.services[v.svc]; s.status = 'Stopped'; s.start = v.start;
    S.ev(m, 'System', { time: '04/12/2026 17:41:02', type: 'Information', source: 'Service Control Manager', id: 7040, msg: 'The start type of the ' + s.display + ' service was changed from auto start to ' + (v.start === 'Disabled' ? 'disabled' : 'demand start') + '.\nUser: KARAKHOUSE\\' + v.by });
    S.ev(m, 'System', { time: '04/12/2026 17:41:05', type: 'Information', source: 'Service Control Manager', id: 7036, msg: 'The ' + s.display + ' service entered the stopped state.' });
    if (v.svc === 'DFSR') S.ev(m, 'DFS Replication', { time: '04/12/2026 17:41:04', type: 'Warning', source: 'DFSR', id: 1006, msg: 'The DFS Replication service is stopping. SYSVOL changes made on this DC will not replicate until it is started again.' });
  },
  evidence: [
    { re: /dcdiag/i, note: v.dc + ' fails dcdiag: ' + v.fails + '.', clue: 'Run dcdiag against all DCs (dcdiag /e /q)' },
    { re: /repadmin\s+\/(replsummary|showrepl)|get-adreplicationfailure/i, note: 'AD replication itself is healthy: 0 failures.', clue: 'Check AD replication (repadmin /replsummary)' },
    { re: new RegExp('(get-service|sc\\s+query).*' + v.svc, 'i'), on: v.dc, note: 'On ' + v.dc + ' the ' + v.svc + ' service is Stopped with start type ' + v.start + '.', clue: 'Check the failing service on the DC (Services console / Get-Service)' },
    { re: /get-(eventlog|winevent).*system/i, on: v.dc, note: 'Event 7040: ' + v.by + ' changed the start type on 04/12 at 17:41 (' + v.why + ').', clue: 'Find who changed it: Event Viewer > System on the DC' }],
  chat: { open: 'Thanks. Just the usual weekly check please, and fix what you find.', topics: [
    { q: 'Has anyone worked on the DCs recently?', a: v.story, k: /anyone|work|recent|change|contractor|who/i },
    { q: 'Should I fix what fails, or only report it?', a: 'Fix it if it is safe and quick, and write down what you changed.', k: /fix|report|should/i }],
    verify: { ok: 'Thanks, dcdiag is clean now. I\'ll mention it in the meeting.', no: 'dcdiag still shows a failure on my side.' } },
  works: env => dcm(env, v.dc).services[v.svc].status === 'Running',
  lasting: [{ ok: env => dcm(env, v.dc).services[v.svc].start === 'Automatic', msg: 'The ' + v.svc + ' service is not set back to Automatic: it will stay stopped after the next reboot.' }],
  penalties: [{ test: env => S.did(env, 'reboot', v.dc), pts: 10, msg: 'Restarted a domain controller during office hours. Starting one service was enough.' }],
  causes: ['Replication between the DCs is broken', v.cause, 'The DC is out of disk space', 'DNS records are missing'], cause: 1,
  keywords: [v.svc.toLowerCase(), 'dcdiag', 'service', 'automatic', v.dc.toLowerCase()],
  hints: ['Run the health check against every DC and show only problems. (PowerShell: dcdiag /e /q)', 'Check AD replication too. (PowerShell: repadmin /replsummary)',
    g('Connect to the failing DC and look at the service dcdiag complains about (Services console).', 'Enter-PSSession ' + v.dc + ' then Get-Service ' + v.svc),
    g('Who stopped it? Event Viewer > System, event 7040 / 7036.', 'Get-EventLog -LogName System -Newest 10'),
    g('Services › ' + v.svcName + ' › Startup type: Automatic › Apply › Start.', 'Set-Service ' + v.svc + ' -StartupType Automatic; Start-Service ' + v.svc), 'Run dcdiag /e /q again: no failures. Tell the IT manager what you found.'],
  lesson: 'dcdiag runs the standard DC health tests (connectivity, advertising, Netlogon shares, services, replication, SYSVOL, FSMO). /e tests every DC, /q shows only failures. A DC with Net Logon stopped does not advertise itself, and a DC with DFSR stopped stops replicating SYSVOL (Group Policy). Users may not notice because the other DC covers, which is exactly why the weekly check matters.',
  model: 'dcdiag /e /q: ' + v.dc + ' failed ' + v.fails + '. ' + v.svc + ' Stopped/' + v.start + ' since 04/12 17:41 (' + v.by + ', ' + v.why + '). Set Automatic and started; dcdiag clean, repadmin 0 failures.',
  solve: ['dcdiag /e /q', 'repadmin /replsummary', 'Enter-PSSession ' + v.dc, 'Get-Service ' + v.svc, 'Get-EventLog -LogName System -Newest 10', 'Set-Service ' + v.svc + ' -StartupType Automatic', 'Start-Service ' + v.svc, 'exit', 'dcdiag /e /q', '?']
}), [{ dc: 'HQ-DC02', svc: 'Netlogon', svcName: 'Netlogon', start: 'Manual', by: 'contractor2', why: 'during "logon troubleshooting" yesterday', fails: 'Advertising, NetLogons and Services (Netlogon stopped)', cause: 'The Net Logon service on HQ-DC02 was stopped and set to Manual, so it does not advertise itself or share NETLOGON/SYSVOL', story: 'A contractor was looking at slow logons on the 2nd floor yesterday evening. Not sure what he did.' },
  { dc: 'HQ-DC01', svc: 'DFSR', svcName: 'DFS Replication', start: 'Disabled', by: 'administrator', why: 'a "disk clean-up" script run with the built-in administrator account', fails: 'Services (DFSR stopped) and DFSREvent', cause: 'The DFS Replication service on HQ-DC01 was stopped and disabled, so SYSVOL (Group Policy) stopped replicating', story: 'Someone ran a disk clean-up script on the DCs yesterday with the administrator account. I asked them to stop using that account.' }]);

/* ======================= L2 ======================= */

/* ---- 4a. Inbound replication left disabled on a DC ---- */
T(2, CAT, v => ({
  title: 'New starter can sign in on some PCs but not others', branch: 'Head Office, Lahore', priority: 'High', reporter: { name: 'Mehreen Akhtar', role: 'HR Officer' }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.', docs: [{ kind: 'change', title: 'CHG-412 (02/12, 22:00)', text: 'Backup agent upgrade on HQ-DC02 by the backup vendor, including a system-state backup test. Status: completed.' }],
  body: 'Our new marketing executive Usama Sheikh started today; IT created his account yesterday afternoon. On some 2nd floor PCs he can sign in, on others Windows says "The user name or password is incorrect". Same password.',
  setup(env) {
    S.dcOn(env); const u = H.user(env, { sam: 'usheikh', name: 'Usama Sheikh', city: 'HQ', title: 'Marketing Executive', groups: ['GG-ERP-Users'] }); u.pwd = 'Karak#Start2026'; u.lastLogon = '';
    env.flags.newUser = S.dcChange(env, 'HQ-DC01', 'create', 'usheikh', {}, ['HQ-DC01']).id;
    const D2 = env.dc.dcs['HQ-DC02']; D2.inDis = true; S.dcLinkFail(env, 'HQ-DC02', 'HQ-DC01', 8457, '2026-12-02 21:58:40', 412);
    ['HQ-F2-PC07', 'HQ-F2-PC11'].forEach((n, i) => { const m = S.addMachine(env, { name: n, ip: '10.0.0.' + (157 + i), ou: S.ou('Computers', 'HQ') }); m.pinDc = i ? 'HQ-DC02' : 'HQ-DC01'; });
  },
  evidence: [
    { re: /repadmin\s+\/replsummary|get-adreplicationfailure|dcdiag/i, note: 'HQ-DC02 fails every inbound replication with error 8457 since 02/12 22:00.', clue: 'Check replication health (repadmin /replsummary)' },
    { re: /repadmin\s+\/(options|showrepl)\s+hq-dc02/i, note: 'HQ-DC02 has the DSA option DISABLE_INBOUND_REPL: it rejects all incoming changes.', clue: 'Look at the failing DC in detail (repadmin /showrepl <DC>, repadmin /options <DC>)' },
    { re: /get-aduser.*usheikh.*-server\s+hq-dc02|get-aduser.*-server\s+hq-dc02.*usheikh/i, note: 'HQ-DC02 does not know the new account at all.', clue: 'Compare the new account on each DC (Get-ADUser <user> -Server <DC>)' },
    { re: /nltest.*dsgetdc|logonserver/i, on: 'HQ-F2-PC11', note: 'The PC where sign-in fails authenticates against HQ-DC02.', clue: 'On a PC where it fails, check which DC it uses' }],
  chat: { open: 'Usama can\'t sign in on half the PCs. It\'s his first day!', topics: [
    { q: 'Which PCs work and which do not?', a: 'HQ-F2-PC07 by the window works. HQ-F2-PC11 next to the printer says the password is wrong.', k: /which|pcs?|computer|work/i },
    { q: 'Was anything done on the servers this week?', a: 'I don\'t know, I\'m HR! IT would know. There is a change calendar on the intranet.', k: /server|week|change|done/i }],
    verify: { ok: 'He signed in on the PC by the printer too. Thank you!', no: 'Still "user name or password is incorrect" on HQ-F2-PC11.' } },
  works: env => S.dcHas(env, 'HQ-DC02', { id: env.flags.newUser }),
  lasting: [{ ok: env => !env.dc.dcs['HQ-DC02'].inDis, msg: 'HQ-DC02 still has DISABLE_INBOUND_REPL set: no future change will reach it.' }],
  penalties: [{ test: env => S.did(env, 'pwreset', 'usheikh'), pts: 10, msg: 'Reset the new starter\'s password. The password was fine; one DC never received the account.' }],
  causes: ['He types the password wrong on some PCs', 'Inbound replication was left disabled on HQ-DC02 after the backup work (DISABLE_INBOUND_REPL), so the new account never reached it', 'The account is locked out', 'The PCs are in the wrong OU'], cause: 1,
  keywords: ['8457', 'disable_inbound_repl', 'repadmin', 'options', 'hq-dc02', 'replication'],
  hints: ['Check replication health for all DCs. (PowerShell: repadmin /replsummary)', 'Look at the failing DC in detail: its inbound neighbors and DSA options. (PowerShell: repadmin /showrepl <DC>, repadmin /options <DC>)',
    'Error 8457 means the destination is rejecting replication on purpose. Who switched it off? Browser > Intranet > Change calendar.',
    g('Re-enable inbound replication on that DC.', 'repadmin /options HQ-DC02 -DISABLE_INBOUND_REPL'), g('Pull the missing changes, then check the account on that DC (Active Directory Users and Computers > Change Domain Controller > HQ-DC02).', 'repadmin /syncall HQ-DC02 /Ade then Get-ADUser usheikh -Server HQ-DC02'), 'Ask HR to try the PC by the printer again.'],
  lesson: 'Backup and restore tools sometimes switch off replication (repadmin /options +DISABLE_INBOUND_REPL) during a test and forget to switch it back. The DC keeps answering logons with an ever older copy of AD: new accounts and password changes "work on some PCs". repadmin /replsummary shows it in one line (error 8457).',
  model: 'HQ-DC02 had DISABLE_INBOUND_REPL since CHG-412 (backup vendor, 02/12); 8457 on all inbound. New account usheikh existed only on HQ-DC01. Cleared the option, synced; account present on HQ-DC02, user signed in on HQ-F2-PC11.',
  solve: ['repadmin /replsummary', 'repadmin /showrepl HQ-DC02', 'repadmin /options HQ-DC02 -DISABLE_INBOUND_REPL', 'repadmin /syncall HQ-DC02 /Ade', 'Get-ADUser usheikh -Server HQ-DC02', '?']
}), [{}]);

/* ---- 4b. Outbound replication left disabled on the Karachi DC ---- */
T(2, CAT, v => ({
  title: 'Accounts created in Karachi do not exist at head office', branch: 'DHA Phase 6, Karachi', priority: 'High', reporter: { name: 'Maryam Hussain', role: 'Area Manager, Karachi' }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.', docs: [SITES_STD, { kind: 'change', title: 'CHG-415 (03/12, 21:00)', text: 'Karachi DC: restore test of the backup software by the Karachi IT contractor. Status: completed.' }],
  body: 'Yesterday I created accounts for three seasonal cashiers for Clifton, as usual from the Karachi office. Head office HR says they do not exist, and ERP user setup cannot find them either.',
  setup(env) {
    S.dcOn(env); S.dcBranch(env, 'DHA');
    env.flags.created = ['kahmed', 'nbano', 'sabbasi'].map((s, i) => { H.user(env, { sam: s, name: ['Kashif Ahmed', 'Nida Bano', 'Saad Abbasi'][i], code: 'CLF', city: 'Karachi', title: 'Cashier - Clifton', groups: ['GG-Branch-Cashiers'] }); return S.dcChange(env, 'DHA-DC01', 'create', s, {}, ['DHA-DC01']).id; });
    env.dc.dcs['DHA-DC01'].outDis = true; S.dcLinkFail(env, 'HQ-DC01', 'DHA-DC01', 8456, '2026-12-03 20:58:02', 14); S.dcLinkFail(env, 'HQ-DC02', 'DHA-DC01', 8456, '2026-12-03 20:58:05', 14);
  },
  evidence: [
    { re: /repadmin\s+\/replsummary|get-adreplicationfailure|dcdiag/i, note: 'Both head office DCs fail to pull from DHA-DC01 with error 8456 since 03/12 21:00.', clue: 'Check replication health (repadmin /replsummary)' },
    { re: /repadmin\s+\/(options|showrepl)\s+dha-dc01/i, note: 'DHA-DC01 has DSA option DISABLE_OUTBOUND_REPL: nothing created there leaves Karachi.', clue: 'Look at the Karachi DC in detail (repadmin /showrepl, /options)' },
    { re: /get-aduser.*(kahmed|nbano|sabbasi)/i, note: 'The seasonal accounts exist on DHA-DC01 but not on the head office DCs.', clue: 'Look for the new accounts on each DC (Get-ADUser <user> -Server <DC>)' }],
  chat: { open: 'HR says my three new cashiers don\'t exist. I created them yesterday!', topics: [
    { q: 'How did you create the accounts?', a: 'Same as always: Active Directory Users and Computers on the Karachi office PC. It connects to our Karachi server.', k: /how|create|tool|made/i },
    { q: 'What are their usernames?', a: 'kahmed, nbano and sabbasi.', k: /user ?name|name|login|sam/i }],
    verify: { ok: 'HR can see all three now and ERP found them. Thanks!', no: 'HR still says they do not exist.' } },
  works: env => env.flags.created.every(id => S.dcHas(env, 'HQ-DC01', { id }) && S.dcHas(env, 'HQ-DC02', { id })),
  lasting: [{ ok: env => !env.dc.dcs['DHA-DC01'].outDis, msg: 'DHA-DC01 still has DISABLE_OUTBOUND_REPL set: future changes made in Karachi will not leave it.' }],
  penalties: [{ test: env => S.did(env, 'pwreset'), pts: 10, msg: 'Reset passwords. The accounts were fine; they never replicated.' }],
  causes: ['The area manager created them in the wrong OU', 'Outbound replication was left disabled on DHA-DC01 after the restore test (DISABLE_OUTBOUND_REPL), so changes made there never reach head office', 'ERP is down', 'The accounts are disabled'], cause: 1,
  keywords: ['8456', 'disable_outbound_repl', 'repadmin', 'dha-dc01', 'options', 'syncall'],
  hints: ['Check replication health for all DCs. (PowerShell: repadmin /replsummary)', 'Find where the accounts are: in Active Directory Users and Computers use Change Domain Controller to look at each DC in turn (PowerShell: Get-ADUser <user> -Server <DC>; Get-ADDomainController -Filter * lists the DCs).',
    'Look at the Karachi DC: repadmin /showrepl and repadmin /options. What does error 8456 mean? Check the change calendar.',
    g('Re-enable outbound replication on that DC.', 'repadmin /options DHA-DC01 -DISABLE_OUTBOUND_REPL'),
    g('Between sites nothing happens until the next schedule: push now, across sites.', 'repadmin /syncall DHA-DC01 /AdeP'), 'Check the accounts on HQ-DC01 and ask the area manager to confirm with HR.'],
  lesson: '8456 = the SOURCE refuses to send (DISABLE_OUTBOUND_REPL); 8457 = the DESTINATION refuses to receive. A restore test that forgets to switch replication back on silently isolates a DC. After clearing it, inter-site replication still waits for the schedule unless you push it (repadmin /syncall /AdeP).',
  model: 'DHA-DC01 had DISABLE_OUTBOUND_REPL since CHG-415 (03/12). HQ DCs failed with 8456. Accounts kahmed/nbano/sabbasi existed only on DHA-DC01. Cleared the option, pushed with repadmin /syncall DHA-DC01 /AdeP; accounts visible at HQ.',
  solve: ['repadmin /replsummary', 'Get-ADUser kahmed -Server HQ-DC01', 'repadmin /showrepl DHA-DC01', 'repadmin /options DHA-DC01', 'repadmin /options DHA-DC01 -DISABLE_OUTBOUND_REPL', 'repadmin /syncall DHA-DC01 /AdeP', 'Get-ADUser kahmed -Server HQ-DC01', '?']
}), [{}]);

/* ---- 5. Branch DC not advertised: SRV records missing ---- */
T(2, CAT, v => {
  const pcName = v.code + '-LT-' + v.sam.toUpperCase(); const DC = v.dc;
  return {
    title: 'Slow logons at the branch, and no logons when the HQ link drops', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.', docs: [SITES_STD, DCDNS_STD].concat(v.kind === 'deleted' ? [{ kind: 'change', title: 'CHG-410 (02/12)', text: 'DNS clean-up: delete stale records left by old servers (contractor). Status: completed.' }] : []),
    body: 'Since ' + v.since + ', signing in to the PCs here takes 2 to 3 minutes and the S: drive is slow to open. Yesterday the head office link dropped for 10 minutes and nobody could sign in at all, although our ' + v.city + ' server cupboard was fine.',
    setup(env) {
      S.dcOn(env); S.dcBranch(env, v.br); const D = env.dc.dcs[DC], m = dcm(env, DC); D.reg = false;
      if (v.kind === 'deleted') {
        ['_ldap._tcp.' + v.site + '._sites.dc._msdcs', '_kerberos._tcp.' + v.site + '._sites.dc._msdcs', '_ldap._tcp.dc._msdcs', '_ldap._tcp.' + v.site + '._sites'].forEach((r, i) => S.ev(dcm(env, 'HQ-DC01'), 'DNS Server', { time: '02/12/2026 15:4' + i + ':10', type: 'Information', source: 'Microsoft-Windows-DNSServer', id: 516, msg: 'Audit: a resource record of type SRV, name ' + r + '.karakhouse.local, data [0][100][389][' + DC.toLowerCase() + '.karakhouse.local.] was deleted from zone karakhouse.local by KARAKHOUSE\\contractor1.' }));
      } else {
        m.dns = ['8.8.8.8']; m.dnsManual = true; m.leaseDns = ['8.8.8.8'];
        S.ev(m, 'System', { time: '03/12/2026 21:14:02', type: 'Information', source: 'Microsoft-Windows-Tcpip', id: 4201, msg: 'The DNS server list of adapter Ethernet was changed to 8.8.8.8 by KARAKHOUSE\\' + v.by + '.' });
        S.dcRegister(env, DC);
        S.dcLinkFail(env, DC, 'HQ-DC01', 8524, '2026-12-03 21:10:44', 27);
      }
      userPC(env, v.sam, v.code);
    },
    evidence: [
      { re: /nltest.*dsgetdc|logonserver|^set\s+l/i, on: pcName, note: 'The ' + H.BR[v.code].n + ' laptop signs in at a head office DC across the WAN (no CLOSE_SITE), not at ' + DC + '.', clue: 'On a branch PC, check which DC it signs in at (nltest /dsgetdc:karakhouse.local)' },
      { re: /nslookup.*srv|resolve-dnsname.*srv|get-dnsserverresourcerecord.*(srv|_msdcs)/i, note: 'DNS has no SRV (locator) records for ' + DC + ': PCs cannot find the ' + v.site + ' DC.', clue: 'Ask DNS for the site\'s DCs (nslookup -type=srv _ldap._tcp.<site>._sites.dc._msdcs.karakhouse.local)' },
      { re: new RegExp('dcdiag.*' + DC + '.*dns|dcdiag.*dns.*' + DC + '|dcdiag.*/e', 'i'), note: 'dcdiag DNS test on ' + DC + ': RReg FAIL (missing SRV records)' + (v.kind === 'dns' ? ', Basc FAIL (its DNS client points at 8.8.8.8).' : '.'), clue: 'Test the DC\'s DNS registration (dcdiag /s:<DC> /test:dns)' },
      v.kind === 'deleted' ? { re: /get-winevent.*dns server|get-eventlog.*dns server/i, on: 'HQ-DC01', note: 'DNS audit log: contractor1 deleted the ' + v.site + ' DC\'s SRV records during the CHG-410 clean-up.', clue: 'Find who deleted the records: Event Viewer > DNS Server on a head office DC' }
        : { re: /get-(eventlog|winevent).*system|get-dnsclientserveraddress|ipconfig/i, on: DC, note: DC + ' uses 8.8.8.8 as its only DNS server (since 03/12, ' + v.by + '); NETLOGON 5774: registration failed.', clue: 'Check the DC\'s own DNS client settings and System log' }],
    chat: { open: 'Logons take forever here, and yesterday nobody could log in at all!', topics: [
      { q: 'When did the slow logons start?', a: v.when, k: /when|start|since|begin/i },
      { q: 'Is the server cupboard OK?', a: 'Lights are green, the ' + DC + ' sticker server is on and the switch blinks.', k: /server|cupboard|cabinet|room|ok/i }],
      verify: { ok: 'Logons take a few seconds again and the S: drive opens straight away. Great!', no: 'Still slow: about two minutes to get to the desktop.' } },
    works: env => env.dc.dcs[DC].reg && S.dcLocate(env, env.machines[pcName]).dc === DC,
    lasting: v.kind === 'dns' ? [{ ok: env => dcm(env, DC).dns.every(d => d === '127.0.0.1' || (env.hosts[d] || {}).dnsInternal), msg: DC + ' still has a public DNS server in its settings: it cannot register or find AD records reliably.' },
      { ok: env => !S.dcLink(env, DC, 'HQ-DC01').err, msg: 'Replication from head office to ' + DC + ' still shows the DNS lookup failure (8524). Force a sync (repadmin /syncall) and confirm it is clean.' }] : [],
    penalties: [{ test: env => S.did(env, 'srvremove'), pts: 5, msg: 'Tried to edit SRV records by hand. A DC registers its own locator records through Net Logon.' }],
    causes: ['The WAN link is too slow', v.cause, 'The branch server is overloaded', 'The PCs have a wrong gateway'], cause: 1,
    keywords: ['srv', 'locator', 'netlogon', 'dsregdns', 'site', DC.toLowerCase(), v.kind === 'dns' ? '8.8.8.8' : 'deleted'],
    hints: ['On a branch PC: which DC does it sign in at, and is it in the same site? (PowerShell: nltest /dsgetdc:karakhouse.local)',
      'Ask DNS for that site\'s DCs. (PowerShell: nslookup -type=srv _ldap._tcp.' + v.site + '._sites.dc._msdcs.karakhouse.local)',
      'Test the site DC\'s DNS registration. (PowerShell: dcdiag /s:' + DC + ' /test:dns)',
      v.kind === 'deleted' ? 'Who removed the records? Event Viewer > DNS Server log on a head office DC, and the change calendar.' : g('Check the DC\'s own DNS settings and System log (NETLOGON 5774).', 'Enter-PSSession ' + DC + ' then Get-DnsClientServerAddress and Get-EventLog -LogName System -Newest 5'),
      v.kind === 'deleted' ? g('Make the DC register its locator records again: restart Net Logon on it.', 'Enter-PSSession ' + DC + ' then Restart-Service Netlogon  (or nltest /dsregdns)') : g('Fix its DNS per the standard (another DC first, itself second), then re-register.', 'Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.0.0.10,127.0.0.1; nltest /dsregdns'),
      v.kind === 'deleted' ? 'Check again from the branch PC (nltest /dsgetdc) and ask the manager to sign in.' : 'Force replication from head office (repadmin /syncall ' + DC + ' /Ade), check nltest /dsgetdc on the branch PC, and ask the manager to sign in.'],
    lesson: 'PCs find DCs through SRV records in DNS (_ldap._tcp.<site>._sites.dc._msdcs...). If the site\'s DC is not registered, PCs fall back to any DC: logons cross the WAN (slow) and stop when the WAN drops. A DC registers its own records via Net Logon, so the fix is to make that work (restart Net Logon / nltest /dsregdns), not to type records by hand.' + (v.kind === 'dns' ? ' A DC must use internal DNS: with 8.8.8.8 it can neither register nor find its partners (replication error 8524).' : ''),
    model: v.model,
    solve: ['mstsc /v:' + pcName, 'nltest /dsgetdc:karakhouse.local', 'nslookup -type=srv _ldap._tcp.' + v.site + '._sites.dc._msdcs.karakhouse.local', 'exit', 'dcdiag /s:' + DC + ' /test:dns'].concat(v.kind === 'deleted'
      ? ['Enter-PSSession HQ-DC01', 'Get-WinEvent -LogName "DNS Server"', 'exit', 'Enter-PSSession ' + DC, 'Restart-Service Netlogon', 'exit', 'mstsc /v:' + pcName, 'nltest /dsgetdc:karakhouse.local', 'exit', '?']
      : ['Enter-PSSession ' + DC, 'Get-EventLog -LogName System -Newest 5', 'Get-DnsClientServerAddress', 'Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.0.0.10,127.0.0.1', 'nltest /dsregdns', 'exit', 'repadmin /syncall ' + DC + ' /Ade', '?'])
  };
}, [{ kind: 'deleted', code: 'CLF', br: 'DHA', dc: 'DHA-DC01', site: 'Karachi', city: 'Karachi', who: 'Zainab Malik', sam: 'zmalik', since: 'Wednesday', when: 'Wednesday morning, I think. Before that it was quick.', cause: 'The Karachi DC\'s SRV (locator) records were deleted from DNS during a clean-up, so Karachi PCs cannot find their own DC', model: 'Karachi PCs authenticated at HQ over the WAN. DHA-DC01 SRV records missing (dcdiag RReg FAIL); DNS audit: contractor1 deleted them in CHG-410 (02/12). Restarted Netlogon on DHA-DC01 (re-registered); Clifton PC now uses DHA-DC01, logons fast.' },
  { kind: 'dns', code: 'SDR', br: 'F7', dc: 'F7-DC01', site: 'North', city: 'North', who: 'Tariq Mehmood', sam: 'tmehmood', by: 'it.contractor', since: 'Thursday', when: 'Thursday. The North IT contractor was at F-7 on Wednesday evening; he said he "fixed Windows updates on the server".', cause: 'The North DC was pointed at a public DNS server (8.8.8.8), so it could not register its SRV records (or find its partners)', model: 'North PCs authenticated at HQ. F7-DC01 DNS client set to 8.8.8.8 on 03/12 by it.contractor: NETLOGON 5774, SRV not registered, replication 8524. Set DNS to 10.0.0.10,127.0.0.1, nltest /dsregdns, synced. Saddar PC uses F7-DC01 again.' }]);

/* ---- 6. GPO not applying at a site: DFSR dirty shutdown on the site DC ---- */
T(2, CAT, v => {
  const pcName = v.code + '-LT-' + v.sam.toUpperCase(); const DC = v.dc; const GPO = v.gpo; const VOL = S.dcVol(DC);
  return {
    title: 'New M: drive never appears on branch PCs', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Manager' }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.', docs: [SITES_STD, { kind: 'change', title: 'CHG-418 (04/12, 18:00)', text: 'New GPO ' + GPO + ': maps M: to \\\\HQ-FS01\\Menus on back-office PCs at ' + v.branches + '. Created and linked by IT at head office.' }],
    body: 'Marketing said a new M: drive with the menu artwork would appear on our back-office PCs from this morning. It is not there, even after restarting my PC twice.',
    setup(env) {
      S.dcOn(env); S.dcBranch(env, v.br); const pc = userPC(env, v.sam, v.code);
      env.ad.gpos.push({ name: GPO, links: v.codes.map(c => S.ou('Workstations', c)), scope: 'Computer', desc: 'Maps M: to \\\\HQ-FS01\\Menus (menu artwork)', drive: 'M:  \\\\HQ-FS01\\Menus' });
      pc.gpoApplied = pc.gpoApplied.filter(x => x !== GPO);
      const D = env.dc.dcs[DC], m = dcm(env, DC); D.sysvol = 'DirtyShutdown'; D.gptMissing[GPO] = true;
      S.ev(m, 'System', { time: '03/12/2026 02:16:40', type: 'Error', source: 'EventLog', id: 6008, msg: 'The previous system shutdown at 02:14:11 on 03/12/2026 was unexpected.' });
      S.ev(m, 'DFS Replication', { time: '03/12/2026 02:18:02', type: 'Error', source: 'DFSR', id: 2213, msg: 'The DFS Replication service stopped replication on volume C:. This occurs when a DFSR JET database is not shut down cleanly and Auto Recovery is disabled. To resolve this issue, back up the files in the affected replicated folders, and then use the ResumeReplication WMI method to resume replication.\n\nAdditional Information:\nVolume: C:\nGUID: ' + VOL + '\n\nRecovery Steps\n1. Back up the files in all replicated folders on the volume. Failure to do so may result in data loss due to unexpected conflict resolution during the recovery of the replicated folders.\n2. To resume the replication for this volume, use the WMI method ResumeReplication of the DfsrVolumeConfig class. For example, from an elevated command prompt, type the following command:\nwmic /namespace:\\\\root\\microsoftdfs path dfsrVolumeConfig where volumeGuid="' + VOL + '" call ResumeReplication' });
      S.ev(pc, 'System', { time: '05/12/2026 09:02:11', type: 'Error', source: 'Microsoft-Windows-GroupPolicy', id: 1058, msg: 'The processing of Group Policy failed. Windows attempted to read the file \\\\karakhouse.local\\SysVol\\karakhouse.local\\Policies\\' + S.gpoGuid(GPO) + '\\gpt.ini from a domain controller and was not successful.\nDomain controller: ' + DC.toLowerCase() + '.karakhouse.local' });
    },
    evidence: [
      { re: /gpupdate|gpresult/i, on: pcName, note: 'gpupdate on the branch PC fails: it cannot read gpt.ini of the new GPO from ' + DC + ' (event 1058).', clue: 'On a branch PC run gpupdate /force and read the error' },
      { re: /get-(eventlog|winevent).*system/i, on: pcName, note: 'Event 1058 on the PC names ' + DC + ' and the GPO folder ' + S.gpoGuid(GPO) + '.', clue: 'Event Viewer > System on the branch PC' },
      { re: /get-winevent.*dfs replication|get-eventlog.*dfs replication|dcdiag|dfsrreplicatedfolderinfo|dfsrdiag\s+backlog/i, note: 'DFS Replication event 2213 on ' + DC + ': SYSVOL replication has been stopped since the unexpected shutdown on 03/12 at 02:14.', clue: 'On the site DC: Event Viewer > DFS Replication' },
      { re: /get-(eventlog|winevent).*system/i, on: DC, note: DC + ' System log: unexpected shutdown (6008) on 03/12 at 02:14.', clue: 'Event Viewer > System on the DC' }],
    chat: { open: 'Where is the M: drive? Marketing says everyone has it!', topics: [
      { q: 'Did anything happen in the branch this week, like a power cut?', a: v.power, k: /power|cut|electric|outage|ups|week|happen/i },
      { q: 'Please restart your PC.', a: 'I restarted it twice already. Still no M: drive.', k: /restart|reboot/i }],
      verify: { ok: 'M: Menus is there now, with all the artwork folders. Thanks!', no: 'Still no M: drive.' } },
    works: env => env.machines[pcName].gpoApplied.includes(GPO),
    lasting: [{ ok: env => env.dc.dcs[DC].sysvol === 'Normal', msg: 'SYSVOL replication on ' + DC + ' is still stopped (dirty shutdown): every future GPO change will miss this site.' }],
    penalties: [{ test: env => S.did(env, 'reboot', DC), pts: 5, msg: 'Restarted the DC. DFSR stays stopped after a dirty shutdown until ResumeReplication is run.' }],
    causes: ['The GPO is linked to the wrong OU', 'After a power cut the site DC\'s DFS Replication database shut down uncleanly (event 2213) and SYSVOL stopped replicating, so the new GPO never reached it', 'The file server HQ-FS01 is down', 'The PCs need a new image'], cause: 1,
    keywords: ['sysvol', 'dfsr', '2213', 'resumereplication', 'dirty shutdown', '1058', DC.toLowerCase()],
    hints: [g('On the manager\'s PC, apply policy and read the error. Which DC and which file?', 'gpupdate /force, then Get-EventLog -LogName System -Newest 5'), 'Which DC does that PC use? (nltest /dsgetdc:karakhouse.local). Connect to that DC.',
      g('On the DC: Event Viewer > Applications and Services Logs > DFS Replication.', 'Get-WinEvent -LogName "DFS Replication"'),
      g('The event gives the exact recovery command. SYSVOL only holds policies and scripts that also exist on the head office DCs, so resume replication.', 'wmic /namespace:\\\\root\\microsoftdfs path dfsrVolumeConfig where volumeGuid="<GUID from the event>" call ResumeReplication'),
      'When SYSVOL has synced (DFS Replication events 2214 / 4602), run gpupdate /force on the PC (or ask the manager to restart) and check net use for M:.'],
    lesson: 'A GPO lives in two places: AD (replicated by AD replication) and SYSVOL on every DC (replicated by DFSR). After a power cut DFSR can stop with event 2213 and waits for an admin to run ResumeReplication. Until then that DC serves old SYSVOL content, and PCs in its site fail Group Policy with event 1058 while AD itself looks healthy.',
    model: 'Branch PCs in ' + v.site + ' authenticate at ' + DC + '. gpupdate failed (1058, gpt.ini of ' + GPO + ' missing). ' + DC + ' DFSR 2213 since the power cut on 03/12 02:14. Ran ResumeReplication for volume ' + VOL + '; SYSVOL synced from HQ (2214/4602); gpupdate OK, M: mapped.',
    solve: ['mstsc /v:' + pcName, 'gpupdate /force', 'Get-EventLog -LogName System -Newest 5', 'nltest /dsgetdc:karakhouse.local', 'exit', 'Enter-PSSession ' + DC, 'Get-WinEvent -LogName "DFS Replication"', 'wmic /namespace:\\\\root\\microsoftdfs path dfsrVolumeConfig where volumeGuid="' + VOL + '" call ResumeReplication', 'exit', 'mstsc /v:' + pcName, 'gpupdate /force', 'net use', 'exit', '?']
  };
}, [{ code: 'DHA', br: 'DHA', codes: ['DHA', 'CLF'], dc: 'DHA-DC01', site: 'Karachi', who: 'Omar Farooq', sam: 'ofarooq', gpo: 'Karachi-Menu-Drive', branches: 'DHA Phase 6 and Clifton', power: 'Yes, on Wednesday night there was a long power cut. The UPS beeped and then everything went off for an hour.' },
  { code: 'F7', br: 'F7', codes: ['F7', 'SDR'], dc: 'F7-DC01', site: 'North', who: 'Sana Raza', sam: 'sraza', gpo: 'North-Menu-Drive', branches: 'F-7 Markaz and Saddar', power: 'Load shedding on Wednesday night went longer than the UPS battery. Everything switched off around 2 am.' }]);

/* ---- 7a. Time: the new PDC emulator has no time source ---- */
T(2, CAT, v => ({
  title: 'Some office PCs are 7 minutes ahead', branch: 'Head Office, Lahore', priority: 'Medium', reporter: { name: 'Sadia Rehman', role: 'Office Manager' }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.', docs: [TIME_STD, { kind: 'change', title: 'CHG-405 (02/12)', text: 'PDC emulator role moved from HQ-DC01 to HQ-DC02 ahead of the HQ-DC01 firmware upgrade. Status: completed.' }],
  body: 'Since Wednesday some office PCs show a time about 7 minutes ahead of our mobile phones and the attendance machine. People who check the time on those PCs are arriving "late" by the attendance report.',
  setup(env) {
    S.dcOn(env); env.dc.fsmo.pdc = 'HQ-DC02'; const D2 = env.dc.dcs['HQ-DC02']; D2.time = { type: 'NT5DS', peers: '', reliable: false }; dcm(env, 'HQ-DC02').clockSkew = 7;
    S.ev(dcm(env, 'HQ-DC02'), 'System', { time: '02/12/2026 19:05:12', type: 'Warning', source: 'Microsoft-Windows-Time-Service', id: 12, msg: 'Time Provider NtpClient: This machine is configured to use the domain hierarchy to determine its time source, but it is the AD PDC emulator for the domain at the root of the forest, so there is no machine above it in the domain hierarchy to use as a time source. It is recommended that you either configure a reliable time service in the root domain, or manually configure the AD PDC to synchronize with an external time source. Otherwise, this machine will function as the authoritative time source in the domain hierarchy.' });
    H.user(env, { sam: 'srehman', name: 'Sadia Rehman', city: 'HQ', title: 'Office Manager', groups: ['GG-ERP-Users'] });
    const pc = userPC(env, 'srehman', 'HQ'); pc.pinDc = 'HQ-DC02'; pc.followDc = true; pc.clockSkew = 7;
  },
  evidence: [
    { re: /netdom\s+query\s+fsmo|get-addomain\b|nltest.*dclist/i, note: 'The PDC emulator is HQ-DC02 (moved there by CHG-405 on 02/12).', clue: 'Find the domain\'s time source: the PDC emulator (netdom query fsmo)' },
    { re: /w32tm\s+\/query\s+\/(status|source)/i, on: 'HQ-DC02', note: 'HQ-DC02 (the PDC) takes its time from "Local CMOS Clock": it syncs from nothing and has drifted 7 minutes.', clue: 'Check the PDC\'s time source (w32tm /query /status on it)' },
    { re: /w32tm\s+\/query\s+\/configuration/i, on: 'HQ-DC01', note: 'HQ-DC01 is still an NTP client of the pool and announced as reliable (AnnounceFlags 5), although it is no longer the PDC.', clue: 'Check the old PDC\'s time configuration' },
    { re: /w32tm\s+\/(stripchart|monitor)/i, note: 'w32tm shows HQ-DC02 about 7 minutes (420 s) ahead of the real time and of HQ-DC01.', clue: 'Compare clocks (w32tm /monitor, w32tm /stripchart /computer:0.pk.pool.ntp.org)' }],
  chat: { open: 'Half the office PCs show the wrong time. The attendance report is a mess!', topics: [
    { q: 'Which PCs are wrong?', a: 'Mine is 7 minutes fast. The PC at reception is correct. It seems random.', k: /which|pcs?|computer|wrong/i },
    { q: 'Since when exactly?', a: 'Wednesday evening or Thursday morning. On Wednesday everything was fine.', k: /when|since|start/i }],
    verify: { ok: 'My PC clock matches my phone now. Thanks!', no: 'My PC is still 7 minutes ahead.' } },
  works: env => { const D = env.dc.dcs['HQ-DC02'], m = dcm(env, 'HQ-DC02'); return D.time.type === 'NTP' && /pool\.ntp\.org/.test(D.time.peers) && !/orq/.test(D.time.peers) && !m.clockSkew && !(env.machines['HQ-LT-SREHMAN'] || {}).clockSkew; },
  lasting: [{ ok: env => env.dc.dcs['HQ-DC02'].time.reliable, msg: 'The new PDC (HQ-DC02) is not marked as a reliable time source (/reliable:yes).' },
    { ok: env => env.dc.dcs['HQ-DC01'].time.type === 'NT5DS' && !env.dc.dcs['HQ-DC01'].time.reliable, msg: 'HQ-DC01 still syncs from the internet and claims to be reliable. Only the PDC should: set it back to /syncfromflags:domhier /reliable:no.' }],
  penalties: [{ test: env => env.actions.some(a => a.type === 'settime' && /DC0/.test(a.target)), pts: 10, msg: 'Set a DC clock by hand. It drifts again within days; fix the time source instead.' }],
  causes: ['The attendance machine has the wrong time', 'After the PDC role moved to HQ-DC02 nobody configured it as the time source: it free-runs on its own clock, and PCs that sync from it drift', 'Daylight saving time setting', 'A faulty CMOS battery in some PCs'], cause: 1,
  keywords: ['pdc', 'w32tm', 'ntp', 'reliable', 'domhier', 'manualpeerlist', 'hq-dc02'],
  hints: ['Which DC is the time source of the domain? It is the PDC emulator. (Active Directory Users and Computers > Action > Operations Masters > PDC tab, or PowerShell: netdom query fsmo)', 'Check that DC\'s time source and configuration. (PowerShell: w32tm /query /status and w32tm /query /configuration, on it)',
    'Compare with real time (w32tm /stripchart /computer:0.pk.pool.ntp.org /samples:3 /dataonly) and read the time standard (Browser > Intranet > Network standards).',
    g('On the PDC: sync from the pool, mark it reliable, resync.', 'w32tm /config /manualpeerlist:"0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8" /syncfromflags:manual /reliable:yes /update; w32tm /resync /rediscover'),
    g('On the old PDC: back to the domain hierarchy, not reliable.', 'w32tm /config /syncfromflags:domhier /reliable:no /update; w32tm /resync'), 'Check w32tm /monitor (every DC within a second of the PDC) and ask the office manager to look at her PC clock.'],
  lesson: 'In a domain, time flows from the PDC emulator of the forest root: DCs sync from it, members sync from DCs. Only the PDC should take time from outside (NTP) and be "reliable". Moving the PDC role does not move the time configuration, so both the new and the old holder must be reconfigured.',
  model: 'PDC moved to HQ-DC02 (CHG-405) without time config: source Local CMOS Clock, +7 min (W32Time 12). HQ-DC01 still NTP/reliable. Configured HQ-DC02 with pk.pool.ntp.org peers /reliable:yes, resync; HQ-DC01 /syncfromflags:domhier /reliable:no. w32tm /monitor clean, PC clocks correct.',
  solve: ['netdom query fsmo', 'Enter-PSSession HQ-DC02', 'w32tm /query /status', 'w32tm /config /manualpeerlist:"0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8" /syncfromflags:manual /reliable:yes /update', 'w32tm /resync /rediscover', 'exit', 'Enter-PSSession HQ-DC01', 'w32tm /query /configuration', 'w32tm /config /syncfromflags:domhier /reliable:no /update', 'w32tm /resync', 'exit', 'w32tm /monitor', '?']
}), [{}]);

/* ---- 7b. Time: typo in the PDC's NTP peers ---- */
T(2, CAT, v => ({
  title: 'Bank rejects payment files: "future timestamp"', branch: 'Head Office, Lahore', priority: 'High', reporter: { name: 'Nadia Iqbal', role: 'Finance Officer' }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.', docs: [TIME_STD, { kind: 'change', title: 'CHG-409 (03/12)', text: 'Domain time source changed to the Pakistan NTP pool (pk.pool.ntp.org) for better accuracy. Status: completed.' }],
  body: 'Since Thursday the bank portal rejects our salary and supplier payment files with "file timestamp is in the future". All our PCs and the ERP server seem about 6 minutes fast compared to my phone.',
  setup(env) {
    S.dcOn(env); const D = env.dc.dcs['HQ-DC01']; D.time = { type: 'NTP', peers: '0.pk.pool.ntp.orq,0x8 1.pk.pool.ntp.orq,0x8', reliable: true };
    Object.keys(env.dc.dcs).forEach(n => { dcm(env, n).clockSkew = 6; });
    S.ev(dcm(env, 'HQ-DC01'), 'System', { time: '04/12/2026 09:14:00', type: 'Warning', source: 'Microsoft-Windows-Time-Service', id: 36, msg: 'The time service has not synchronized the system time for 86400 seconds because none of the time service providers provided a usable time stamp. The time service will not update the local system time until it is able to synchronize with a time source.' });
    S.ev(dcm(env, 'HQ-DC01'), 'System', { time: '03/12/2026 18:31:44', type: 'Warning', source: 'Microsoft-Windows-Time-Service', id: 134, msg: 'NtpClient was unable to set a manual peer to use as a time source because of DNS resolution error on \'0.pk.pool.ntp.orq,0x8\'. NtpClient will try again in 15 minutes and double the reattempt interval thereafter. The error was: No such host is known. (0x80072AF9)' });
  },
  evidence: [
    { re: /netdom\s+query\s+fsmo|get-addomain\b/i, note: 'HQ-DC01 holds the PDC emulator role: it is the domain\'s time source.', clue: 'Find the domain\'s time source: the PDC emulator (netdom query fsmo)' },
    { re: /w32tm\s+\/query\s+\/(status|source)/i, on: 'HQ-DC01', note: 'HQ-DC01 uses "Local CMOS Clock": its NTP peers never answered, so it free-runs.', clue: 'Check the PDC\'s time source (w32tm /query /status on it)' },
    { re: /w32tm\s+\/query\s+\/(peers|configuration)|get-(eventlog|winevent).*system/i, on: 'HQ-DC01', note: 'The manual peer list says pk.pool.ntp.ORQ (typo in CHG-409): the names do not exist (event 134).', clue: 'Look at the PDC\'s NTP peers and the Time-Service events' },
    { re: /w32tm\s+\/stripchart.*pool\.ntp\.org/i, note: 'Compared with the real pool, the domain is about 6 minutes (360 s) fast.', clue: 'Compare with real time (w32tm /stripchart /computer:0.pk.pool.ntp.org)' }],
  chat: { open: 'Payments are stuck: the bank says our files come from the future!', topics: [
    { q: 'Since when does the bank reject the files?', a: 'Thursday afternoon. Wednesday\'s files went through.', k: /when|since|start/i },
    { q: 'Do all PCs show the same wrong time?', a: 'Yes, all of ours are about 6 minutes ahead of my phone.', k: /all|same|every/i }],
    verify: { ok: 'Clocks match my phone and the bank accepted the payment file. Thank you!', no: 'The clock is still 6 minutes fast; the bank still rejects the file.' } },
  works: env => { const D = env.dc.dcs['HQ-DC01']; return D.time.type === 'NTP' && /pool\.ntp\.org/.test(D.time.peers) && !/\.orq/.test(D.time.peers) && Object.keys(env.dc.dcs).every(n => !dcm(env, n).clockSkew); },
  lasting: [{ ok: env => env.dc.dcs['HQ-DC01'].time.reliable, msg: 'HQ-DC01 (the PDC) is no longer marked reliable (/reliable:yes).' }],
  penalties: [{ test: env => env.actions.some(a => a.type === 'settime' && /DC0/.test(a.target)), pts: 10, msg: 'Set a DC clock by hand. It drifts again; fix the NTP peers instead.' }],
  causes: ['The bank\'s server has the wrong time', 'A typo in the PDC\'s NTP peer names (pk.pool.ntp.orq) after CHG-409: the PDC free-runs and the whole domain drifts with it', 'Wrong time zone on the PCs', 'ERP server CMOS battery'], cause: 1,
  keywords: ['w32tm', 'ntp', 'peer', 'typo', 'orq', 'pdc', 'manualpeerlist'],
  hints: ['Which DC is the domain\'s time source? (Active Directory Users and Computers > Action > Operations Masters > PDC, or PowerShell: netdom query fsmo: the PDC emulator)', 'On it: w32tm /query /status, w32tm /query /peers, and Event Viewer > System (Time-Service events).',
    'Compare with the real time: w32tm /stripchart /computer:0.pk.pool.ntp.org /samples:3 /dataonly. Read CHG-409 and the time standard.',
    g('Fix the peer names on the PDC and resync.', 'w32tm /config /manualpeerlist:"0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8" /syncfromflags:manual /reliable:yes /update; w32tm /resync /rediscover'),
    'w32tm /monitor: the other DCs follow within minutes. Ask finance to send the payment file again.'],
  lesson: 'If the PDC emulator cannot reach its NTP peers it keeps serving its own drifting clock, and every DC and PC follows it, so nothing inside the domain looks wrong. Only outside systems (banks, cloud, FBR) notice. w32tm /query /peers shows peers stuck in "Pending" with a DNS error.',
  model: 'PDC HQ-DC01 manual peers "pk.pool.ntp.orq" (typo, CHG-409): event 134, source Local CMOS Clock, domain +6 min. Corrected peers to 0/1.pk.pool.ntp.org,0x8, /reliable:yes, resync. All DCs back in sync; bank accepted the file.',
  solve: ['netdom query fsmo', 'Enter-PSSession HQ-DC01', 'w32tm /query /status', 'w32tm /query /peers', 'Get-EventLog -LogName System -Newest 5', 'w32tm /config /manualpeerlist:"0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8" /syncfromflags:manual /reliable:yes /update', 'w32tm /resync /rediscover', 'exit', 'w32tm /monitor', '?']
}), [{}]);

/* ---- 8. Lockout source: a scheduled task, found on the PDC ---- */
T(2, CAT, v => {
  const TASK = 'Bank statement import';
  return {
    title: 'Finance officer locked out again and again, even overnight', branch: 'Head Office, Lahore', priority: 'High', reporter: { name: 'Nadia Iqbal', role: 'Finance Officer' }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.', docs: [{ kind: 'change', title: 'CHG-405 (02/12)', text: 'PDC emulator role moved from HQ-DC01 to HQ-DC02 ahead of the HQ-DC01 firmware upgrade. Status: completed.' }].concat(v.keep ? [{ kind: 'vault', title: 'svc_bankimport (service account for the bank statement import)', text: 'KARAKHOUSE\\svc_bankimport / Bnk#Imp-2026!x' }] : []),
    body: 'My account has locked out four times since this morning. I changed my password on Thursday. It even locks at night when my PC is switched off. I have payments to release today.',
    setup(env) {
      S.dcOn(env); env.dc.fsmo.pdc = 'HQ-DC02';
      const u = env.ad.users.niqbal; u.pwd = 'Ravi#River2026'; u.pwdLast = '03/12/2026 16:20'; u.locked = true; u.bad = 5; u.lastBad = '05/12/2026 10:30';
      if (v.keep) { const s = H.user(env, { sam: 'svc_bankimport', name: 'svc_bankimport', city: 'SVC', title: 'Service account - bank statement import', groups: ['GG-ERP-Users'], extra: { dept: 'IT' } }); s.pwd = 'Bnk#Imp-2026!x'; }
      ['05/12/2026 07:30', '05/12/2026 08:30', '05/12/2026 09:30', '05/12/2026 10:30'].forEach(t => S.dcLockEvent(env, 'niqbal', 'HQ-APP01', t));
      const app = dcm(env, 'HQ-APP01');
      app.schedTasks = [{ path: '\\Finance\\', name: TASK, user: 'niqbal', pwd: 'Kite#Lahore2026', state: 'Ready', trigger: 'Daily, repeat every 30 minutes', action: 'powershell.exe -File C:\\KH\\Scripts\\Import-BankStatements.ps1', author: 'KARAKHOUSE\\niqbal', desc: 'Imports bank statements into ERP (set up by the bank integration vendor, 2025)', lockout: true, result: '0x8007052E' }];
      for (let i = 0; i < 3; i++) S.ev(app, 'Security', { time: '05/12/2026 10:' + (30 - i * 10) + ':01', type: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4625, msg: 'An account failed to log on.\n  Logon Type: 4\n  Account Name: niqbal\n  Account Domain: KARAKHOUSE\n  Failure Reason: Unknown user name or bad password.\n  Process Name: C:\\Windows\\System32\\svchost.exe\n  Caller Process: Task Scheduler' });
    },
    evidence: [
      { re: /netdom\s+query\s+fsmo|get-addomain\b/i, note: 'HQ-DC02 is the PDC emulator: account lockouts are processed and logged there.', clue: 'Lockouts are logged on the PDC emulator. Find it (netdom query fsmo)' },
      { re: /get-(eventlog|winevent).*security/i, on: 'HQ-DC02', note: 'Event 4740 on the PDC every hour: Caller Computer Name HQ-APP01, a server, not Nadia\'s PC.', clue: 'Event Viewer > Security on the PDC emulator, event 4740' },
      { re: /get-(eventlog|winevent).*security/i, on: 'HQ-APP01', note: 'HQ-APP01: failed logons for niqbal with Logon Type 4 (batch) from Task Scheduler.', clue: 'Event Viewer > Security on the computer named in event 4740' },
      { re: /get-scheduledtask|schtasks/i, on: 'HQ-APP01', note: 'Task "\\Finance\\' + TASK + '" runs every 30 minutes as KARAKHOUSE\\niqbal with her old password (last result 0x8007052E).', clue: 'Look for a scheduled task that runs as the user (Task Scheduler, Get-ScheduledTask)' }],
    chat: { open: 'Locked out AGAIN. I have payments to release!', topics: [
      { q: 'Does anything run automatically with your account?', a: v.story, k: /automatic|script|task|schedul|run|import|vendor|server/i },
      { q: 'Did you sign in on a phone or another PC with your account?', a: 'No, only my own PC. I don\'t have work email on my phone.', k: /phone|mobile|other pc|another|device/i }],
      verify: { ok: 'No lockout for a while now and I released the payments. Thank you!', no: env => env.ad.users.niqbal.locked ? 'Locked out again!' : 'I can sign in now, but last time it locked again after a while...' } },
    works: env => { const u = env.ad.users.niqbal; const t = dcm(env, 'HQ-APP01').schedTasks[0]; return !u.locked && (t.deleted || t.state === 'Disabled' || lc(t.user) !== 'niqbal'); },
    lasting: v.keep ? [{ ok: env => { const t = dcm(env, 'HQ-APP01').schedTasks[0]; return !t.deleted && t.state !== 'Disabled' && t.user === 'svc_bankimport' && t.pwd === env.ad.users.svc_bankimport.pwd; }, msg: 'Finance still needs the bank import every 30 minutes: it must keep running, under the service account svc_bankimport (not disabled, not under a person).' }] : [],
    penalties: [{ test: env => S.did(env, 'pwreset', 'niqbal'), pts: 15, msg: 'Reset the user\'s password. The source was a scheduled task with her old password.' },
      { test: env => env.actions.some(a => a.type === 'taskuser' && /^(it\.tech|administrator)$/i.test(a.extra || a.user || '')) || dcm(env, 'HQ-APP01').schedTasks.some(t => /^(it\.tech|administrator)$/i.test(t.user)), pts: 15, msg: 'Ran the task under your own or the administrator account. Use a dedicated service account (least privilege).' },
      { test: env => (env.flags.relocked || 0) >= 2, pts: 10, msg: 'Unlocked the account repeatedly without removing the source.' }],
    causes: ['A brute-force attack', 'A scheduled task on HQ-APP01 still runs as the user with her old password and locks the account every time it runs', 'She types her new password wrong', 'The lockout policy is too strict'], cause: 1,
    keywords: ['4740', 'pdc', 'hq-app01', 'scheduled task', 'logon type 4', 'task scheduler', v.keep ? 'service account' : 'disable'],
    hints: ['Lockouts are processed by the PDC emulator. Which DC is that now? (Active Directory Users and Computers > Action > Operations Masters > PDC, or PowerShell: netdom query fsmo)', g('On that DC: Event Viewer > Security, event 4740. Which computer sent the bad passwords?', 'Get-EventLog -LogName Security -InstanceId 4740'),
      'Connect to that computer and read its Security log: which logon type and which process failed?', g('Logon type 4 = batch = Task Scheduler. Look for a task that runs as the user.', 'Get-ScheduledTask; schtasks /query /fo LIST /v'),
      v.keep ? g('Finance still needs the import. Task Scheduler › the task › Properties › Change User or Group › the service account from the password vault.', 'Set-ScheduledTask -TaskName "' + TASK + '" -User KARAKHOUSE\\svc_bankimport -Password "<from the vault>"') : g('Nobody needs it any more: disable it (delete it once the owner confirms).', 'Disable-ScheduledTask -TaskName "' + TASK + '"'),
      'Unlock the account and ask the user to confirm it stays unlocked.'],
    lesson: 'Bad passwords are forwarded to the PDC emulator, so event 4740 there names the computer that caused a lockout. From that computer, the logon type tells you what to look for: 2 = interactive, 3 = network (drive, app), 4 = batch (scheduled task), 5 = service. Automated jobs should never run as a person: use a service account, and remove jobs nobody needs.',
    model: 'PDC is HQ-DC02 (CHG-405). 4740 there: caller HQ-APP01. HQ-APP01 Security: logon type 4 by Task Scheduler. Task \\Finance\\' + TASK + ' ran as niqbal with her pre-Thursday password every 30 min. ' + (v.keep ? 'Changed it to KARAKHOUSE\\svc_bankimport (vault).' : 'Obsolete since ERP imports statements: disabled it.') + ' Unlocked niqbal; no further lockouts.',
    solve: ['netdom query fsmo', 'Enter-PSSession HQ-DC02', 'Get-EventLog -LogName Security -InstanceId 4740', 'exit', 'Enter-PSSession HQ-APP01', 'Get-EventLog -LogName Security -Newest 5', 'Get-ScheduledTask', 'Get-ScheduledTask -TaskName "' + TASK + '"', '#0',
      v.keep ? 'Set-ScheduledTask -TaskName "' + TASK + '" -User KARAKHOUSE\\svc_bankimport -Password "Bnk#Imp-2026!x"' : 'Disable-ScheduledTask -TaskName "' + TASK + '"', 'exit', 'Unlock-ADAccount niqbal', '?']
  };
}, [{ keep: true, story: 'Not that I know... Oh, the bank statement import? The vendor set it up on a server last year, I think with my login because they were in a hurry. Finance needs it every half hour, please don\'t break it.' },
  { keep: false, story: 'Last year a vendor set up a bank import thing with my login on some server. We stopped using it last month: ERP imports the statements itself now. Nobody needs it.' }]);

/* ---- 9. Retire an old DC: transfer FSMO roles, find dependants, demote ---- */
T(2, CAT, v => ({
  title: 'Retire the old domain controller (CHG-420)', branch: 'Head Office, Lahore', priority: 'Medium', reporter: IT, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.',
  docs: [{ kind: 'change', title: 'CHG-420 (today)', text: 'Retire HQ-DC03 (Windows Server 2016, out of support). Approved by the IT manager. Follow the runbook "Retire a domain controller".' },
    { kind: 'std', title: 'Runbook: retire a domain controller', text: '1) Check replication is healthy first. 2) Find out what the DC holds (FSMO roles, global catalog) and transfer the roles to HQ-DC01; never seize from a DC that is online. 3) Find anything that still uses it, for example servers with its IP as their DNS server (its DNS Server log shows who queries it), and repoint them. 4) Demote it cleanly (Server Manager > Remove Roles and Features, or Uninstall-ADDSDomainController). 5) Confirm it is gone from AD and DNS (netdom query dc, dcdiag /e).' }],
  body: 'CHG-420 is approved for today: retire our last Windows Server 2016 domain controller. Details are in the change calendar. Please do it properly and make sure nothing breaks afterwards.',
  setup(env) {
    S.dcOn(env); S.dcAdd(env, 'HQ-DC03', '10.0.0.13', 'Lahore-HQ', { os: 'Windows Server 2016 Standard' });
    env.dc.fsmo.schema = 'HQ-DC03'; env.dc.fsmo.naming = 'HQ-DC03';
    const app = dcm(env, 'HQ-APP01'); app.dns = ['10.0.0.13', '10.0.0.10']; app.dnsManual = true;
    const d3 = dcm(env, 'HQ-DC03');
    [['erpdb', 'A'], ['hq-fs01', 'A'], ['_ldap._tcp.dc._msdcs', 'SRV'], ['erpdb', 'A'], ['intranet', 'A']].forEach(([q, t], i) => S.ev(d3, 'DNS Server', { time: '05/12/2026 10:2' + i + ':1' + i, type: 'Information', source: 'Microsoft-Windows-DNSServer', id: 256, msg: 'QUERY_RECEIVED: TCP=0; Source=10.0.0.30; InterfaceIP=10.0.0.13; RD=1; QNAME=' + q + '.karakhouse.local.; QTYPE=' + (t === 'A' ? 1 : 33) + ' (analytical log, enabled for the retirement check)' }));
  },
  evidence: [
    { re: /netdom\s+query\s+fsmo|get-adforest|get-addomaincontroller/i, note: 'HQ-DC03 holds the Schema master and Domain naming master roles (forest-wide).', clue: 'Find what the DC holds (netdom query fsmo)' },
    { re: /repadmin\s+\/replsummary|dcdiag/i, note: 'Replication is healthy before the change: 0 failures.', clue: 'Check replication health before you start' },
    { re: /get-winevent.*dns server|get-eventlog.*dns server/i, on: 'HQ-DC03', note: 'HQ-DC03 still answers DNS queries from 10.0.0.30 (HQ-APP01, the ERP application server).', clue: 'Who still uses it? Its DNS Server log' },
    { re: /get-dnsclientserveraddress|ipconfig\s+\/all/i, on: 'HQ-APP01', note: 'HQ-APP01 has a static DNS list with 10.0.0.13 (HQ-DC03) first.', clue: 'Check the DNS settings of the server that queries it' }],
  chat: { open: 'CHG-420 is yours today. Shout if anything looks risky.', topics: [
    { q: 'Is there anything special about this DC I should know?', a: 'It was our first DC, from 2017. Back then some servers were set up by hand, with fixed settings. That\'s why the runbook says to check who still uses it.', k: /special|know|history|old|depend|first/i },
    { q: 'Can I start now?', a: 'Yes, CHG-420 is approved for today. Users should not notice anything if it is done right.', k: /start|now|go|approved/i }],
    verify: { ok: 'netdom shows two DCs, roles are on HQ-DC01, and ERP is fine. Nice work.', no: 'Not done yet: HQ-DC03 is still listed as a domain controller.' } },
  works: env => !env.dc.dcs['HQ-DC03'] && Object.values(env.dc.fsmo).every(n => S.dcUp(env, n)),
  lasting: [{ ok: env => !dcm(env, 'HQ-APP01').dns.includes('10.0.0.13'), msg: 'HQ-APP01 still uses the retired DC (10.0.0.13) as its preferred DNS server: every lookup waits for a timeout first, and ERP slows down.' }],
  penalties: [{ test: env => env.actions.some(a => (a.type === 'fsmoseize' || a.type === 'ntdsseize') && a.holderUp), pts: 15, msg: 'Seized roles from a DC that was online. Transfer them: a seize skips the hand-over.' },
    { test: env => S.did(env, 'forcedemote', 'HQ-DC03'), pts: 20, msg: 'Forced the removal of a healthy DC. A forced demotion leaves metadata behind; demote it normally.' }],
  causes: ['Nothing, it can simply be switched off', 'HQ-DC03 holds the two forest FSMO roles and is still the DNS server of HQ-APP01: transfer the roles, repoint the server, then demote cleanly', 'It is the only global catalog', 'Its replication is broken'], cause: 1,
  keywords: ['fsmo', 'schema', 'naming', 'transfer', 'demote', 'uninstall-addsdomaincontroller', 'hq-app01', 'dns'],
  hints: ['Read CHG-420 and the runbook (Browser > Intranet > Change calendar and Network standards).', 'What does the DC hold? Is replication healthy? (PowerShell: netdom query fsmo, repadmin /replsummary)',
    g('Transfer its roles to HQ-DC01 (transfer, not seize: it is online). By GUI: Active Directory Domains and Trusts > Operations Master for the Domain naming master; for the Schema master run regsvr32 schmmgmt.dll, then Active Directory Schema > Change.', 'Move-ADDirectoryServerOperationMasterRole -Identity HQ-DC01 -OperationMasterRole SchemaMaster,DomainNamingMaster'),
    g('Who still uses it for DNS? On it: Event Viewer > DNS Server. Fix that server\'s DNS settings.', 'Get-WinEvent -LogName "DNS Server"; then on that server Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.0.0.10,10.0.0.11'),
    g('Demote it: Server Manager > Manage > Remove Roles and Features > Active Directory Domain Services > Demote this domain controller.', 'Uninstall-ADDSDomainController  (run on the old DC)'), 'Confirm: netdom query dc, netdom query fsmo and dcdiag /e /q.'],
  lesson: 'Retiring a DC: check health, transfer (never seize) its FSMO roles while it is online, find what still depends on it (DNS clients with static settings are the classic), then demote it cleanly so it removes its own metadata and DNS records. Seizing or forcing is only for a DC that is dead for good.',
  model: 'HQ-DC03 held Schema and Domain naming. Replication healthy. Transferred both to HQ-DC01. DNS Server log showed HQ-APP01 (static DNS 10.0.0.13 first): repointed to 10.0.0.10/10.0.0.11. Demoted HQ-DC03 with Uninstall-ADDSDomainController. netdom shows HQ-DC01/HQ-DC02 only.',
  solve: ['netdom query fsmo', 'repadmin /replsummary', 'Move-ADDirectoryServerOperationMasterRole -Identity HQ-DC01 -OperationMasterRole SchemaMaster,DomainNamingMaster', 'Enter-PSSession HQ-DC03', 'Get-WinEvent -LogName "DNS Server"', 'exit', 'Enter-PSSession HQ-APP01', 'Get-DnsClientServerAddress', 'Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.0.0.10,10.0.0.11', 'exit', 'Enter-PSSession HQ-DC03', 'Uninstall-ADDSDomainController', 'exit', 'netdom query dc', '?']
}), [{}]);

/* ======================= L3 ======================= */

/* ---- 10. FSMO holder died: seize roles, metadata cleanup, DNS clean-up, time ---- */
T(3, CAT, v => ({
  title: 'HR cannot create accounts: "unable to allocate a relative identifier"', branch: 'Head Office, Lahore', priority: 'Critical', reporter: IT, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01.', docs: [TIME_STD],
  body: 'HR cannot create accounts for the new cashiers: "Windows cannot create the object because the directory service was unable to allocate a relative identifier." Some branch staff also say password changes fail since early morning. The server room alarm went off at 02:10 last night.',
  setup(env) {
    S.dcOn(env); const d1 = dcm(env, 'HQ-DC01'); d1.up = false;
    env.dc.dcs['HQ-DC02'].ridLow = true; S.dcLinkFail(env, 'HQ-DC02', 'HQ-DC01', 1722, '2026-12-05 02:09:51', 34);
    const d2 = dcm(env, 'HQ-DC02');
    S.ev(d2, 'System', { time: '05/12/2026 09:41:12', type: 'Error', source: 'Microsoft-Windows-Directory-Services-SAM', id: 16651, msg: 'The request for a new account-identifier pool failed. The operation will be retried until the request succeeds. The error is:\n"The requested FSMO operation failed. The current FSMO holder could not be contacted."' });
    S.ev(d2, 'Directory Service', { time: '05/12/2026 02:25:03', type: 'Warning', source: 'NTDS KCC', id: 1865, msg: 'The Knowledge Consistency Checker (KCC) was unable to form a complete spanning tree network topology. As a result, the following list of sites cannot be reached from the local site: (HQ-DC01 not responding)' });
  },
  evidence: [
    { re: /netdom\s+query\s+fsmo|get-addomain\b|get-adforest/i, note: 'All five FSMO roles are on HQ-DC01.', clue: 'Who holds the FSMO roles? (netdom query fsmo)' },
    { re: /ping\s+(hq-dc01|10\.0\.0\.10)|test-netconnection\s+hq-dc01|dcdiag|repadmin/i, note: 'HQ-DC01 does not respond at all (1722 since 02:10); HQ-DC02 is healthy but cannot get a new RID pool.', clue: 'Check which DCs are alive (ping, dcdiag /e /q)' },
    { re: /get-(eventlog|winevent).*system/i, on: 'HQ-DC02', note: 'SAM 16651 on HQ-DC02: the RID pool request failed because the RID master cannot be contacted.', clue: 'Event Viewer > System on the surviving DC' },
    { re: /#0/, note: '' }].filter(e => e.note),
  chat: { open: 'HQ-DC01 died last night I think. HR is waiting, what do we do?', topics: [
    { q: 'Can HQ-DC01 be repaired or brought back?', a: 'The hardware vendor checked it at 08:00: motherboard and both disks are dead, and the last good backup is three weeks old. We will NOT restore it. Treat HQ-DC01 as gone for good; a new DC gets built next week.', k: /repair|back|fix|restore|dead|gone|vendor|hardware|dc01|return|come/i, act: env => { if (env.flags.dc01Gone == null) env.flags.dc01Gone = env.tick; } },
    { q: 'What should HR do meanwhile?', a: 'Ask them to wait for you. Tell me when they can try again.', k: /hr|meanwhile|wait/i }],
    verify: { ok: 'HR created the cashier accounts. And branch password changes work again. Great job.', no: 'HR still gets the relative identifier error.' } },
  works: env => S.dcUp(env, env.dc.fsmo.rid) && S.dcUp(env, env.dc.fsmo.pdc) && !env.dc.dcs['HQ-DC02'].ridLow,
  lasting: [{ ok: env => Object.values(env.dc.fsmo).every(n => S.dcUp(env, n)), msg: 'Some FSMO roles still belong to the dead DC (schema, domain naming or infrastructure): seize all five.' },
    { ok: env => !env.dc.dcs['HQ-DC01'], msg: 'HQ-DC01 still exists in AD (NTDS Settings): do a metadata cleanup, or replication and dcdiag keep failing against it.' },
    { ok: env => !env.dns['hq-dc01.karakhouse.local'], msg: 'DNS still has the A record of HQ-DC01: clients and tools keep trying the dead server.' },
    { ok: env => !env.dc.ns.includes('hq-dc01.karakhouse.local'), msg: 'DNS still lists HQ-DC01 as a name server (NS record) of karakhouse.local.' },
    { ok: env => { const D = env.dc.dcs['HQ-DC02']; return D.time.type === 'NTP' && /pool\.ntp\.org/.test(D.time.peers) && D.time.reliable; }, msg: 'HQ-DC02 is the PDC emulator now but has no time source: configure it per the time standard.' }],
  penalties: [{ test: env => env.actions.some(a => (a.type === 'fsmoseize' || a.type === 'ntdsseize') && (env.flags.dc01Gone == null || a.tick < env.flags.dc01Gone)), pts: 20, msg: 'Seized FSMO roles before confirming the old holder will never come back. If it returns, two DCs would hold the same roles.' }],
  causes: ['HQ-DC02 is out of disk space', 'HQ-DC01 died and held all FSMO roles: no RID master to hand out RID pools, no PDC for password changes', 'The new cashiers are created in the wrong OU', 'HR lacks permissions'], cause: 1,
  keywords: ['rid', 'fsmo', 'seize', 'metadata cleanup', 'ntdsutil', 'pdc', 'hq-dc01', 'hq-dc02'],
  hints: ['Which DCs are alive, and who holds the FSMO roles? (PowerShell: netdom query fsmo, ping each DC, dcdiag /e /q)',
    'The RID error means the RID master cannot be reached. Before seizing anything, confirm with the IT manager that the dead DC will never come back.',
    g('Seize all five roles on the surviving DC.', 'Move-ADDirectoryServerOperationMasterRole -Identity HQ-DC02 -OperationMasterRole SchemaMaster,DomainNamingMaster,PDCEmulator,RIDMaster,InfrastructureMaster -Force'),
    g('Remove the dead DC from AD (metadata cleanup): Active Directory Sites and Services › Sites › Lahore-HQ › Servers › HQ-DC01 › Delete › "This domain controller is permanently offline".', 'ntdsutil "metadata cleanup" connections "connect to server HQ-DC02" q "remove selected server HQ-DC01" q q'),
    g('Clean DNS: delete its A record and its NS record (DNS Manager › karakhouse.local › Properties › Name Servers).', 'Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name hq-dc01 -RRType A; Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name "@" -RRType NS -RecordData hq-dc01.karakhouse.local'),
    g('The survivor is now the PDC: make it the time source per the standard.', 'w32tm /config /manualpeerlist:"0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8" /syncfromflags:manual /reliable:yes /update (on HQ-DC02)'),
    'Ask HR to try again. Follow-up for later: the DHCP DNS option still lists 10.0.0.10, and a replacement DC must be built.'],
  lesson: 'Each DC gets a pool of RIDs from the RID master to create objects; when the pool runs out and the RID master is gone, nothing new can be created. Seize roles only when the holder is confirmed dead for good, then remove its metadata (ntdsutil or Sites and Services) and its DNS records, and give the new PDC the time configuration.',
  model: 'HQ-DC01 hardware dead (vendor confirmed, will not be restored). It held all roles; HQ-DC02 RID pool exhausted (SAM 16651). Seized all five roles to HQ-DC02, metadata cleanup of HQ-DC01, removed its A and NS records, configured HQ-DC02 time (pool, reliable). HR created the accounts. Follow-up: DHCP option 006, new DC.',
  solve: ['netdom query fsmo', 'ping HQ-DC01', 'dcdiag /e /q', '#0', 'Move-ADDirectoryServerOperationMasterRole -Identity HQ-DC02 -OperationMasterRole SchemaMaster,DomainNamingMaster,PDCEmulator,RIDMaster,InfrastructureMaster -Force',
    'ntdsutil "metadata cleanup" connections "connect to server HQ-DC02" q "remove selected server HQ-DC01" q q', 'Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name hq-dc01 -RRType A', 'Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name "@" -RRType NS -RecordData hq-dc01.karakhouse.local',
    'Enter-PSSession HQ-DC02', 'w32tm /config /manualpeerlist:"0.pk.pool.ntp.org,0x8 1.pk.pool.ntp.org,0x8" /syncfromflags:manual /reliable:yes /update', 'w32tm /resync /rediscover', 'exit', '?']
}), [{}]);

/* ---- 11. Stale SYSVOL (DFSR 4012): non-authoritative sync ---- */
T(3, CAT, v => {
  const DC = 'F7-DC01', GPO = 'KH-USB-Block', pcName = 'F7-LT-SRAZA';
  return {
    title: 'Audit: USB block policy missing at F-7 and Saddar', branch: 'F-7 Markaz, Islamabad', priority: 'High', reporter: IT, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.', docs: [SITES_STD, { kind: 'change', title: 'CHG-372 (16/11)', text: 'New GPO KH-USB-Block (block USB storage) linked to every workstation OU. Created at head office.' }],
    body: 'The security auditor tested a back-office laptop at F-7 Markaz this morning: a USB stick still works, although the USB block policy has been live everywhere since 16 November. Saddar seems the same. Lahore and Karachi PCs block USB correctly.',
    setup(env) {
      S.dcOn(env); S.dcBranch(env, 'F7'); const pc = userPC(env, 'sraza', 'F7');
      const base = env.ad.gpos.find(x => x.name === 'KH-Workstation-Baseline');
      env.ad.gpos.push({ name: GPO, links: base.links.slice(), scope: 'Computer', desc: 'Blocks USB mass storage on workstations' });
      pc.gpoApplied = pc.gpoApplied.filter(x => x !== GPO);
      const D = env.dc.dcs[DC], m = dcm(env, DC); D.sysvol = 'Stale'; D.offDays = 87; D.gptMissing[GPO] = true;
      S.ev(m, 'DFS Replication', { time: '16/11/2026 08:31:20', type: 'Error', source: 'DFSR', id: 4012, msg: 'The DFS Replication service stopped replication on the folder with the following local path: C:\\Windows\\SYSVOL\\domain. This server has been disconnected from other partners for 87 days, which is longer than the time allowed by the MaxOfflineTimeInDays parameter (60). DFS Replication considers the data in this folder to be stale, and this server will not replicate the folder until this error is corrected.\n\nTo resume replication of this folder, use the DFS Management snap-in to remove this server from the replication group, and then add it back to the group. This causes the server to perform an initial synchronization task, which replaces the stale data with fresh data from other members of the replication group.' });
      S.ev(m, 'System', { time: '16/11/2026 08:20:02', type: 'Information', source: 'EventLog', id: 6005, msg: 'The Event log service was started. (First boot since 21/08/2026.)' });
    },
    evidence: [
      { re: /gpupdate|gpresult/i, on: pcName, note: 'gpupdate on the F-7 laptop fails: gpt.ini of KH-USB-Block cannot be read from ' + DC + ' (1058).', clue: 'On a North PC run gpupdate /force and read the error' },
      { re: /get-winevent.*dfs replication|get-eventlog.*dfs replication|dcdiag|dfsrreplicatedfolderinfo|dfsrdiag\s+backlog/i, note: 'DFSR event 4012 on ' + DC + ': disconnected 87 days, more than MaxOfflineTimeInDays (60). Its SYSVOL is stale and replication is stopped.', clue: 'On the North DC: Event Viewer > DFS Replication' },
      { re: /repadmin\s+\/(replsummary|showrepl)/i, note: 'AD replication with ' + DC + ' is healthy: only SYSVOL (DFSR) is stuck.', clue: 'Check AD replication too (repadmin /replsummary)' },
      { re: /get-adobject.*sysvol subscription/i, note: 'The SYSVOL subscription of ' + DC + ' (msDFSR-Enabled) is the switch for a non-authoritative sync.', clue: 'Look at the DC\'s SYSVOL subscription object (ADSI Edit / Get-ADObject)' }],
    chat: { open: 'The auditor is not happy. Please sort out F-7 and Saddar today.', topics: [
      { q: 'Has anything unusual happened at F-7 in the last few months?', a: 'F-7 was closed for renovation from late August until mid-November. The server cupboard was switched off the whole time; we powered it on again on 16 November.', k: /unusual|happen|month|renovat|closed|off|f-?7/i },
      { q: 'Can I work on the F-7 domain controller during the day?', a: 'Yes. Head office DCs cover logons if it is busy for a while.', k: /work|during|day|touch|allowed/i }],
      verify: { ok: 'The auditor re-tested: USB storage is blocked at F-7 now. Thank you.', no: 'The auditor says USB still works on the F-7 laptop.' } },
    works: env => env.dc.dcs[DC].sysvol === 'Normal' && env.machines[pcName].gpoApplied.includes(GPO),
    lasting: [{ ok: env => { const x = S.dcView(env, DC, 'dfsrsub', DC); return !x || x.val; }, msg: 'The SYSVOL subscription of ' + DC + ' is still disabled (msDFSR-Enabled = FALSE): set it back to TRUE and poll AD.' }],
    penalties: [{ test: env => env.dc.dcs[DC].staleBack, pts: 25, msg: 'Raised MaxOfflineTimeInDays to restart replication. That pushes 87-day-old SYSVOL content back out: deleted policies and scripts can return on every DC. Do a non-authoritative sync instead.' }],
    causes: ['The GPO is not linked to the North OUs', 'The North DC was off for 87 days (renovation), longer than MaxOfflineTimeInDays: DFSR marked its SYSVOL stale (4012) and stopped replicating, so new GPOs never arrive', 'USB drivers on the laptops', 'The laptops are not in the domain'], cause: 1,
    keywords: ['4012', 'maxofflinetimeindays', 'non-authoritative', 'msdfsr-enabled', 'pollad', 'sysvol', DC.toLowerCase()],
    hints: [g('On a North PC: apply policy. Which DC, which file?', 'gpupdate /force'), g('On that DC: Event Viewer > DFS Replication.', 'Get-WinEvent -LogName "DFS Replication"'),
      'Event 4012: the member was offline longer than MaxOfflineTimeInDays and its SYSVOL is stale. Do NOT just raise MaxOfflineTimeInDays: that sends stale and deleted content back out. Do a non-authoritative sync of SYSVOL on that DC.',
      g('Step 1: ADSI Edit › Default naming context › OU=Domain Controllers › CN=' + DC + ' › CN=DFSR-LocalSettings › CN=Domain System Volume › CN=SYSVOL Subscription › msDFSR-Enabled = FALSE. Make sure the DC gets that change, then on it run dfsrdiag pollad (DFSR event 4114).', 'Set-ADObject "' + SUB(DC) + '" -Replace @{"msDFSR-Enabled"=$false} -Server ' + DC + '; dfsrdiag pollad /member:' + DC),
      g('Step 2: set msDFSR-Enabled = TRUE and poll again. Wait for events 4614 and then 4604 (initialised from a partner).', 'Set-ADObject "' + SUB(DC) + '" -Replace @{"msDFSR-Enabled"=$true} -Server ' + DC + '; dfsrdiag pollad /member:' + DC),
      'Check net share on the DC shows SYSVOL, then gpupdate /force and gpresult /r on the F-7 laptop, and ask the IT manager to have the auditor re-test.'],
    lesson: 'DFSR protects the domain from a member that was away too long: after MaxOfflineTimeInDays (60) it stops it with event 4012. The supported fix is a non-authoritative sync: disable that member\'s SYSVOL subscription, let DFSR see it (4114), enable it again, and it re-downloads SYSVOL from a healthy partner (4614, 4604). Making the change on the DC itself (-Server) avoids waiting for inter-site AD replication.',
    model: 'F7-DC01 off 21/08 to 16/11 (renovation): DFSR 4012 (87 > 60 days), SYSVOL stale, North PCs failed GPO KH-USB-Block (1058). Non-authoritative sync: msDFSR-Enabled FALSE on F7-DC01, pollad (4114), TRUE, pollad (4614/4604). SYSVOL shared; gpupdate on F7 laptop applied KH-USB-Block; USB blocked.',
    solve: ['mstsc /v:' + pcName, 'gpupdate /force', 'exit', 'Enter-PSSession ' + DC, 'Get-WinEvent -LogName "DFS Replication"', 'exit', '#0',
      'Set-ADObject "' + SUB(DC) + '" -Replace @{"msDFSR-Enabled"=$false} -Server ' + DC, 'dfsrdiag pollad /member:' + DC,
      'Set-ADObject "' + SUB(DC) + '" -Replace @{"msDFSR-Enabled"=$true} -Server ' + DC, 'dfsrdiag pollad /member:' + DC,
      'mstsc /v:' + pcName, 'gpupdate /force', 'gpresult /r', 'exit', '?']
  };
}, [{}]);

/* ---- 12. USN rollback after a VM snapshot restore: force demote, metadata cleanup, promote again ---- */
T(3, CAT, v => {
  const DC = 'DHA-DC01', pcName = 'DHA-LT-MHUSSAIN';
  return {
    title: 'Karachi logons slow again since Tuesday', branch: 'DHA Phase 6, Karachi', priority: 'Critical', reporter: { name: 'Maryam Hussain', role: 'Area Manager, Karachi' }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01.', docs: [SITES_STD, DCDNS_STD],
    body: 'Since Tuesday signing in at our Karachi branches (DHA and Clifton) takes minutes again, like before we had our own server here. Password changes made at Karachi sometimes "do not work" at head office. Internet and the head office link are fine.',
    setup(env) {
      S.dcOn(env); S.dcBranch(env, 'DHA'); userPC(env, 'mhussain', 'DHA');
      const D = env.dc.dcs[DC], m = dcm(env, DC); D.rollback = true; m.services.Netlogon.status = 'Paused';
      S.dcLinkFail(env, DC, 'HQ-DC01', 8457, '2026-12-01 14:20:05', 211); S.dcLinkFail(env, 'HQ-DC01', DC, 8456, '2026-12-01 14:20:09', 211); S.dcLinkFail(env, 'HQ-DC02', DC, 8456, '2026-12-01 14:20:12', 211);
      S.ev(m, 'Directory Service', { time: '01/12/2026 14:20:01', type: 'Error', source: 'NTDS Replication', id: 2095, msg: 'During an Active Directory Domain Services replication request, the local domain controller (DC) identified a remote DC which has received replication data from the local DC using already-acknowledged USN tracking numbers.\n\nBecause the remote DC believes it has a more up-to-date Active Directory Domain Services database than the local DC, the remote DC will not apply future changes to its copy of the Active Directory Domain Services database or replicate them to its direct and transitive replication partners that originate from this local DC.\n\nIf not resolved immediately, this scenario will result in inconsistencies in the Active Directory Domain Services databases of this source DC and one or more direct and transitive replication partners.\n\nThe most probable cause of this situation is the improper restore of Active Directory Domain Services on the local domain controller (for example a virtual machine snapshot).\n\nUser Actions:\nIf this situation occurred because of an improper or unintended restore, forcibly demote the DC, clean up its metadata on a healthy DC, and promote it again.\n\nRemote DC: HQ-DC01\nInbound and outbound replication have been disabled on this DC ("Dsa Not Writable" = 4).' });
      S.ev(m, 'Directory Service', { time: '01/12/2026 14:20:02', type: 'Error', source: 'NTDS General', id: 2103, msg: 'The Active Directory Domain Services database has been restored using an unsupported restoration procedure.\n\nActive Directory Domain Services will be unable to log on users while this condition persists. As a result, the Net Logon service has paused.' });
      S.ev(m, 'System', { time: '01/12/2026 14:05:40', type: 'Information', source: 'Microsoft-Windows-Kernel-General', id: 12, msg: 'The operating system started at system time 2026-12-01T14:05:31. (Virtual machine reverted to checkpoint "Before-Update 30-11" by the host administrator.)' });
    },
    evidence: [
      { re: /nltest.*dsgetdc|logonserver/i, on: pcName, note: 'Karachi PCs sign in at a head office DC over the WAN: DHA-DC01 is not offered.', clue: 'On a Karachi PC, check which DC it signs in at' },
      { re: /repadmin\s+\/(showrepl|replsummary|options)|dcdiag|get-adreplicationfailure/i, note: 'DHA-DC01 has DISABLE_INBOUND_REPL and DISABLE_OUTBOUND_REPL; partners fail with 8456/8457 since 01/12 14:20.', clue: 'Check replication of the Karachi DC (repadmin /showrepl DHA-DC01)' },
      { re: /get-winevent.*directory service|get-eventlog.*directory service/i, on: DC, note: 'Events 2095 and 2103 on DHA-DC01: USN rollback after an unsupported restore; Net Logon paused.', clue: 'Event Viewer > Directory Service on the Karachi DC' },
      { re: /get-service.*netlogon|get-(eventlog|winevent).*system/i, on: DC, note: 'Net Logon is Paused on DHA-DC01, and the VM was reverted to a checkpoint on 01/12 at 14:05.', clue: 'Check the Net Logon service and the System log on the DC' }],
    chat: { open: 'Our Karachi logons are slow again, like the old days. What happened?', topics: [
      { q: 'Was anything done to the Karachi server recently?', a: 'Yes, on Tuesday the server company "put the Karachi server back to Monday\'s snapshot" because a Windows update had failed. They said it was the quickest fix.', k: /recent|done|server|update|snapshot|restor|vendor|company/i },
      { q: 'Can I rebuild the Karachi DC during the day?', a: 'Yes, if head office covers logons meanwhile. Please make it quick.', k: /rebuild|during|day|allowed|downtime/i }],
      verify: { ok: 'Logons at DHA and Clifton are fast again. Thank you!', no: 'Still slow: almost two minutes to sign in.' } },
    works: env => { const D = env.dc.dcs[DC]; return !!D && D.rebuilt && !D.rollback && D.reg && S.dcLocate(env, env.machines[pcName]).dc === DC; },
    lasting: [{ ok: env => !Object.values(env.dc.dcs).some(D => D.orphan), msg: 'An orphaned DC object is still in AD: finish the metadata cleanup.' },
      { ok: env => !!env.dc.dcs[DC] && S.dcReplResult(env, 'HQ-DC01', DC) === 0 && S.dcReplResult(env, DC, 'HQ-DC01') === 0, msg: 'Replication between DHA-DC01 and head office is not working yet.' }],
    penalties: [{ test: env => S.did(env, 'rollbackunquarantine', DC), pts: 25, msg: 'Cleared the replication quarantine (DISABLE_*_REPL) on a USN-rolled-back DC. Its database is inconsistent: it must be rebuilt, not released.' }],
    causes: ['The WAN link is congested', 'The Karachi DC was reverted to a VM snapshot: USN rollback. It quarantined itself (replication disabled, Net Logon paused), so Karachi signs in at head office', 'The Karachi DC is out of disk space', 'A wrong DNS server on the Karachi PCs'], cause: 1,
    keywords: ['usn rollback', '2095', 'snapshot', 'forceremoval', 'metadata cleanup', 'install-addsdomaincontroller', 'promote', DC.toLowerCase()],
    hints: ['On a Karachi PC: which DC does it sign in at? (nltest /dsgetdc:karakhouse.local)', 'Check the Karachi DC: repadmin /showrepl DHA-DC01, then Event Viewer > Directory Service on it.',
      'Events 2095/2103 = USN rollback: the DC was restored from a VM snapshot. Its database cannot be trusted. Do not remove the replication quarantine. The supported fix: force-demote, clean up its metadata, promote again.',
      g('On DHA-DC01: Server Manager > Remove Roles > AD DS > Demote > "Force the removal of this domain controller".', 'Uninstall-ADDSDomainController -ForceRemoval -DemoteOperationMasterRole'),
      g('On a head office DC: remove DHA-DC01 from AD. Active Directory Sites and Services › Karachi › Servers › DHA-DC01 › Delete, or ntdsutil.', 'ntdsutil "metadata cleanup" connections "connect to server HQ-DC01" q "remove selected server DHA-DC01" q q'),
      g('Promote DHA-DC01 again into the Karachi site, with DNS. Server Manager > Promote this server to a domain controller.', 'Install-ADDSDomainController -DomainName karakhouse.local -SiteName Karachi -InstallDns -Credential KARAKHOUSE\\it.tech'),
      'Check: repadmin /replsummary is clean, nltest /dsgetdc on a Karachi PC shows DHA-DC01. Tell the area manager, and ask the server company never to revert a DC to a snapshot.'],
    lesson: 'Every DC numbers its changes with USNs and partners remember the highest one they have seen. Reverting a DC to an old snapshot reuses old numbers, so partners silently ignore its new changes (USN rollback). Modern DCs detect it, disable replication and pause Net Logon. The only clean fix is to rebuild that DC: forced demotion, metadata cleanup, promotion. Never remove the quarantine.',
    model: 'DHA-DC01 VM reverted to a checkpoint on 01/12 (server company). Events 2095/2103: USN rollback, replication disabled, Net Logon paused; Karachi authenticated at HQ. Force-demoted DHA-DC01, metadata cleanup from HQ-DC01, promoted again (site Karachi, DNS). Replication clean, Karachi PCs use DHA-DC01.',
    solve: ['mstsc /v:' + pcName, 'nltest /dsgetdc:karakhouse.local', 'exit', 'repadmin /showrepl ' + DC, 'Enter-PSSession ' + DC, 'Get-WinEvent -LogName "Directory Service"', '#0', 'Uninstall-ADDSDomainController -ForceRemoval -DemoteOperationMasterRole', 'exit',
      'ntdsutil "metadata cleanup" connections "connect to server HQ-DC01" q "remove selected server ' + DC + '" q q', 'Enter-PSSession ' + DC, 'Install-ADDSDomainController -DomainName karakhouse.local -SiteName Karachi -InstallDns', 'exit', 'repadmin /replsummary', '?']
  };
}, [{}]);
})();
