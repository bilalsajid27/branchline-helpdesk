/* Branchline Help Desk: L1 (beginner) tickets. */
(function () {
'use strict';
const PMAC = v => '00-1B-82-4C-' + v.old.toString(16).toUpperCase().padStart(2, '0') + '-' + v.nu.toString(16).toUpperCase().padStart(2, '0');
const S = window.SIM, H = window.H, T = H.T, g = H.g, ADUC = H.ADUC;

/* ---- 1. Account locked out ---- */
T(1, 'Active Directory', v => ({
  title: v.title, branch: H.where(v.code), priority: 'High', reporter: { name: v.name, role: v.role }, start: 'HQ-DC01',
  banner: 'Remote Desktop session to domain controller HQ-DC01. Server Manager and the AD tools are on the desktop and Start menu.',
  body: v.name + ' cannot sign in to ' + v.pc + '. Windows says "The referenced account is currently locked out and may not be logged on to." ' + v.extra,
  setup(env) {
    H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: v.role + ' - ' + H.BR[v.code].n, groups: ['GG-Branch-Cashiers'] });
    H.pos(env, v.code, 1); H.srv(env, v.code);
    const u = env.ad.users[v.sam]; u.locked = true; u.bad = 5; u.lastBad = '05/12/2026 ' + v.at;
    H.lockEvents(env, v.sam, v.pc, 5, '05/12/2026 ' + v.at); H.noise(H.DC(env));
  },
  evidence: [
    { re: new RegExp('get-aduser\\s+.*' + v.sam + '|search-adaccount\\s+.*locked', 'i'), note: v.sam + ' is locked out: LockedOut True, BadLogonCount 5 at ' + v.at + '.' },
    { re: /get-(eventlog|winevent).*security/i, on: 'HQ-DC01', note: 'DC event 4740: the lockout came from ' + v.pc + ' after five bad-password (4625) events.' }
  ],
  chat: {
    open: v.open,
    topics: [
      { q: 'What exactly does the error say?', a: '"The referenced account is currently locked out and may not be logged on to."', k: /error|message|say/i },
      { q: 'Do you still know your password?', a: v.knows, k: /password|remember|know|caps/i },
      { q: 'Is anyone else having trouble?', a: 'No, everyone else is working.', k: /else|other|anyone/i }
    ],
    verify: { ok: 'Yes, I am in! Thank you so much.', no: 'It still says the account is locked out.' }
  },
  solved: env => !env.ad.users[v.sam].locked && env.ad.users[v.sam].enabled,
  penalties: [{ test: env => S.did(env, 'pwreset', v.sam), pts: 25, msg: 'Reset a password the user still knew. Unlocking was enough.' }],
  causes: ['Password expired after 90 days', 'Account locked after repeated bad password attempts', 'Account disabled by HR', 'POS terminal lost its trust with the domain'], cause: 1,
  keywords: ['unlock', 'locked', 'bad password', '4740'],
  hints: [g('Open ' + ADUC + ', use Find (or browse Branches > ' + H.city(v.code) + ' > Users), open ' + v.name + ' and look at the Account tab.', 'Get-ADUser ' + v.sam + ' -Properties *'),
    'The account is locked out and the user still knows the password, so do not reset it.',
    g('On the Account tab tick "Unlock account" and click Apply.', 'Unlock-ADAccount ' + v.sam),
    'Ask the user to try again from the Chat tab ("Ask user to test now"), then write your notes in Resolve.'],
  lesson: 'A lockout and a forgotten password are different problems. If the user knows the password, unlock only. On the DC, Security event 4740 names the computer the lockout came from.',
  model: v.sam + ' locked out at ' + v.at + ' after 5 bad password attempts from ' + v.pc + ' (' + v.why + '). Confirmed in ADUC (locked) and DC event 4740. Unlocked the account; no reset needed. User confirmed sign-in.',
  solve: ['Get-ADUser ' + v.sam + ' -Properties *', 'Get-EventLog -LogName Security -Newest 3', 'Unlock-ADAccount ' + v.sam, '?']
}), [
  { sam: 'akhan', name: 'Ayesha Khan', role: 'Cashier', code: 'GUL', pc: 'GUL-POS-01', at: '10:12', title: 'Cashier locked out before the lunch rush', extra: 'Lunch rush starts in 30 minutes.', why: 'Caps Lock on',
    open: "Hi, I can't log in to the till. It says my account is locked! I think I typed my password wrong a few times.", knows: 'Yes! I just noticed Caps Lock was on. My password is the same as last week.' },
  { sam: 'mijaz', name: 'Mahnoor Ijaz', role: 'Cashier', code: 'DHA', pc: 'DHA-POS-01', at: '09:41', title: 'Morning cashier locked out at DHA', extra: 'The branch opened 10 minutes ago and has one till running.', why: 'keyboard layout switched to Urdu',
    open: 'Salam, my account got locked. The keyboard was typing strange letters, I think it was in Urdu mode.', knows: 'Yes I know it. The keyboard was in Urdu so it typed wrong letters. Fixed it now with Alt+Shift.' },
  { sam: 'wbutt', name: 'Waqas Butt', role: 'Kitchen Lead', code: 'CLF', pc: 'CLF-POS-01', at: '11:05', title: 'Kitchen lead locked out of the counter till', extra: 'He needs to approve a refund for a waiting customer.', why: 'a colleague tried to guess it',
    open: 'My account is locked. A new trainee was trying to log in with my name, I think, while I was in the kitchen.', knows: 'Yes, I know my password. The trainee didn\'t, that\'s the problem! I\'ll tell him to use his own login.' }
]);

/* ---- 2. Wrong person disabled by HR leaver process ---- */
T(1, 'Active Directory', v => ({
  title: 'Account disabled by mistake: two people named ' + v.good.name, branch: H.where(v.good.code), priority: 'High', reporter: { name: v.good.name, role: v.good.role }, start: 'HQ-DC01',
  banner: 'Remote Desktop session to HQ-DC01. HR ticket ' + v.hr + ' (yesterday): "Please disable ' + v.good.name + ', ' + v.leaver.role + ' at ' + H.BR[v.leaver.code].n + ', last working day 04/12/2026."',
  body: v.good.name + ' (' + v.good.role + ', ' + H.BR[v.good.code].n + ') cannot sign in: "Your account has been disabled. Please see your system administrator." They have not left the company.',
  setup(env) {
    const a = H.user(env, { sam: v.good.sam, name: v.good.name, city: H.city(v.good.code), title: v.good.role + ' - ' + H.BR[v.good.code].n, groups: v.good.groups });
    H.user(env, { sam: v.leaver.sam, name: v.leaver.name, city: H.city(v.leaver.code), title: v.leaver.role + ' - ' + H.BR[v.leaver.code].n, groups: v.leaver.groups });
    a.enabled = false;
    S.ev(H.DC(env), 'Security', { time: '04/12/2026 18:02:11', type: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4725, msg: 'A user account was disabled.\n  Subject: KARAKHOUSE\\it.nightshift\n  Target Account: KARAKHOUSE\\' + v.good.sam });
    H.noise(H.DC(env));
  },
  evidence: [
    { re: new RegExp('get-aduser\\s+.*' + v.good.sam + '\\b(?!\\d)', 'i'), note: v.good.sam + ' is disabled (Enabled False), but this person still works at ' + H.BR[v.good.code].n + '.' },
    { re: /get-aduser\s+-filter|search-adaccount.*disabled/i, note: 'There are two people called ' + v.good.name + ': ' + v.good.sam + ' and ' + v.leaver.sam + '. The leaver is ' + v.leaver.sam + ' (still enabled).' },
    { re: /get-(eventlog|winevent).*security/i, on: 'HQ-DC01', note: 'Event 4725 at 18:02 yesterday: the night shift disabled ' + v.good.sam + ' instead of the leaver.' }
  ],
  chat: {
    open: 'Hello? My login says my account is disabled! I haven\'t resigned, I\'m at work right now!',
    topics: [
      { q: 'Can you confirm your employee ID and your branch?', a: 'Employee ID ' + v.good.emp + ', I work at ' + H.BR[v.good.code].n + ' as ' + v.good.role + '.', k: /id|employee|branch|verify/i },
      { q: 'Do you know anyone else with the same name?', a: 'Yes, there is another ' + v.good.name + ' at ' + H.BR[v.leaver.code].n + '. I heard they left this week.', k: /same name|another|someone/i },
      { q: 'When did it stop working?', a: 'It worked yesterday afternoon. This morning, disabled.', k: /when|since/i }
    ],
    verify: { ok: 'I\'m logged in. That was scary, thank you!', no: env => env.ad.users[v.good.sam].enabled ? 'I can log in now. (But did you finish the HR request too?)' : 'Still says disabled.' }
  },
  solved: env => env.ad.users[v.good.sam].enabled && !env.ad.users[v.leaver.sam].enabled,
  causes: ['Password expired', 'The leaver process disabled the wrong account because two staff share the same name', 'Account locked out', 'Account expired at contract end'], cause: 1,
  keywords: ['disabled', 'same name', v.hr.toLowerCase(), v.leaver.sam, 'enabled'],
  hints: [g('In ' + ADUC + ' use Find and search for "' + v.good.name + '". Notice there are two accounts.', 'Get-ADUser -Filter "Name -like \'*' + v.good.name + '*\'"'),
    'Check which account belongs to the caller (Chat: employee ID and branch). ' + v.good.sam + ' works at ' + H.BR[v.good.code].n + '; ' + v.leaver.sam + ' is the leaver at ' + H.BR[v.leaver.code].n + '.',
    g('Enable the caller\'s account: right-click > Enable Account, or Properties > Account > untick "Account is disabled".', 'Enable-ADAccount ' + v.good.sam),
    g('Finish the HR request properly: disable the leaver\'s account.', 'Disable-ADAccount ' + v.leaver.sam), 'Ask the user to sign in, then document both changes and the HR ticket number.'],
  lesson: 'Always match people by a unique attribute (username, employee ID, branch), never by display name. When you fix a mistake like this, complete the original request too, or a leaver keeps access.',
  model: 'HR ' + v.hr + ' asked to disable leaver ' + v.good.name + ' (' + H.BR[v.leaver.code].n + '). Night shift disabled ' + v.good.sam + ' (same name, still employed) per event 4725. Re-enabled ' + v.good.sam + ' after ID check, disabled the actual leaver ' + v.leaver.sam + '. User confirmed sign-in.',
  solve: ['Get-ADUser -Filter "Name -like \'*' + v.good.name + '*\'"', 'Get-ADUser ' + v.good.sam + ' -Properties *', '#0', 'Enable-ADAccount ' + v.good.sam, 'Disable-ADAccount ' + v.leaver.sam, '?']
}), [
  { hr: 'HR-902', good: { sam: 'alraza', name: 'Ali Raza', code: 'GUL', role: 'Cashier', emp: 'KH-LHR-2290', groups: ['GG-Branch-Cashiers'] }, leaver: { sam: 'alraza2', name: 'Ali Raza', code: 'DHA', role: 'Kitchen Helper', groups: [] } },
  { hr: 'HR-911', good: { sam: 'fnoor', name: 'Fatima Noor', code: 'CLF', role: 'Shift Supervisor', emp: 'KH-KHI-0733', groups: ['GG-Branch-Cashiers', 'GG-ERP-Users'] }, leaver: { sam: 'fnoor2', name: 'Fatima Noor', code: 'SDR', role: 'Cashier', groups: ['GG-Branch-Cashiers'] } },
  { hr: 'HR-917', good: { sam: 'sahmed', name: 'Saad Ahmed', code: 'HQ', role: 'Finance Officer', emp: 'KH-HQ-0150', groups: ['GG-HQ-Finance', 'GG-ERP-Users'] }, leaver: { sam: 'sahmed1', name: 'Saad Ahmed', code: 'JT', role: 'Cashier', groups: ['GG-Branch-Cashiers'] } }
]);

/* ---- 3. Password expired + forgotten (verify identity) ---- */
T(1, 'Active Directory', v => ({
  title: v.title, branch: H.where(v.code), priority: 'Medium', reporter: { name: v.name, role: v.role }, start: 'HQ-DC01',
  banner: 'Remote Desktop session to HQ-DC01. Reminder: verify identity before any password reset.',
  body: v.body,
  setup(env) {
    H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: v.role + ' - ' + H.BR[v.code].n, groups: ['GG-Branch-Managers', 'GG-ERP-Users'] });
    const u = env.ad.users[v.sam]; u.pwdExpired = true; u.pwdLast = v.last; u.lastLogon = v.lastLogon; u.bad = 2; u.lastBad = '05/12/2026 09:51';
    H.noise(H.DC(env));
  },
  evidence: [
    { re: new RegExp('get-aduser\\s+.*' + v.sam + '|search-adaccount\\s+.*expired|net user ' + v.sam, 'i'), note: v.sam + ': PasswordExpired True, last set ' + v.last + ' (over 90 days). Not locked out.' },
    { re: /get-gpo|group policy/i, note: 'Default Domain Policy: 90 day maximum password age, lockout after 5 bad attempts.' }
  ],
  chat: {
    open: v.open,
    topics: [
      { q: 'When did you last sign in?', a: 'Before my leave, around ' + v.lastLogon.slice(0, 5) + '.', k: /last|when/i },
      { q: 'Before I reset anything, please confirm your employee ID and your line manager.', a: 'Of course. Employee ID ' + v.emp + ', and I report to ' + v.boss + '. You can call me back on the branch landline.', act: env => { if (env.flags.idTick === undefined) env.flags.idTick = env.tick; }, k: /id|verify|identity|employee|manager/i },
      { q: 'I will give you a temporary password. You will be asked to change it at sign-in.', a: 'Perfect, go ahead.', k: /temporary|temp|reset/i }
    ],
    verify: { ok: 'It asked me to choose my own password and now I am in. Thank you!', no: env => env.ad.users[v.sam].pwdExpired ? 'Still says my password has expired.' : 'It let me in with the temporary one... but shouldn\'t I set my own? Now IT knows it.' }
  },
  works: env => S.did(env, 'pwreset', v.sam) && !env.ad.users[v.sam].locked && env.ad.users[v.sam].enabled,
  lasting: [{ ok: env => env.ad.users[v.sam].mustChange, msg: 'The temporary password was not set to "must change at next logon", so IT still knows the user\'s password.' }],
  penalties: [{ test: env => { const i = S.actIndex(env, 'pwreset', v.sam); return i >= 0 && (env.flags.idTick === undefined || env.actions[i].tick <= env.flags.idTick); }, pts: 40, msg: 'Reset the password before verifying the caller\'s identity. That is how social engineering works.' }],
  causes: ['Account locked out', 'Password expired after 90 days and the user forgot the old one', 'Account disabled during leave', 'Wrong domain selected on the sign-in screen'], cause: 1,
  keywords: ['expired', 'reset', 'verified', 'identity', 'change', 'temporary'],
  hints: [g('In ' + ADUC + ' open ' + v.name + ' > Account tab. Is the account locked, or is the password expired?', 'Get-ADUser ' + v.sam + ' -Properties *'),
    'Before any reset, verify who you are talking to: Chat tab, ask for the employee ID and line manager.',
    g('Right-click the user > Reset Password. Type a temporary password (8+ characters, upper, lower, number) and tick "User must change password at next logon".', 'Set-ADAccountPassword ' + v.sam + ' -Reset -NewPassword "Karak#Temp2026" then Set-ADUser ' + v.sam + ' -ChangePasswordAtLogon $true'),
    'Ask the user to sign in and set their own password, then document.'],
  lesson: 'Help desk password resets are a favourite target for attackers. Verify identity first, give a temporary password and force a change at next sign-in so only the user knows the final password.',
  model: v.sam + ' password expired (last set ' + v.last + ') after leave; user forgot old password. Verified identity (' + v.emp + ', manager ' + v.boss + '). Reset to temporary password with change-at-next-logon. User signed in and set a new password.',
  solve: ['Get-ADUser ' + v.sam + ' -Properties *', '#1', 'Set-ADAccountPassword ' + v.sam + ' -Reset -NewPassword "Karak#Temp2026"', 'Set-ADUser ' + v.sam + ' -ChangePasswordAtLogon $true', '?']
}), [
  { sam: 'ofarooq', name: 'Omar Farooq', role: 'Branch Manager', code: 'DHA', emp: 'KH-KHI-0412', boss: 'Maryam Hussain', last: '04/09/2026 09:10', lastLogon: '13/11/2026 21:40', title: 'Manager back from leave, password expired and forgotten',
    body: 'Omar is back after 3 weeks of leave. Windows asks him to change an expired password but he does not remember the old one. He needs to approve the weekly stock order today.',
    open: "Hello, I'm back from leave and Windows says my password has expired and I must change it. But it wants the old password and I can't remember it." },
  { sam: 'kshahid', name: 'Komal Shahid', role: 'Shift Supervisor', code: 'F7', emp: 'KH-ISB-0388', boss: 'Sana Raza', last: '20/07/2026 10:02', lastLogon: '01/08/2026 18:20', title: 'Supervisor returns from maternity leave, cannot sign in',
    body: 'Komal is back after four months of maternity leave. Her password expired long ago and she has forgotten it. She is rostered for the evening shift today.',
    open: 'Hi, I just came back after a long leave. Windows says my password expired, and honestly I don\'t remember it at all.' }
]);

/* ---- 4. Printer IP changed ---- */
T(1, 'Printers', v => ({
  title: v.title, branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-POS-01',
  banner: 'Remote session to ' + v.code + '-POS-01 (front counter POS). Printers & scanners and Print Management are in the Start menu.',
  body: v.body,
  setup(env) {
    const net = H.net(v.code); const m = H.pos(env, v.code, 1); H.srv(env, v.code);
    m.pports['IP_' + net + '.' + v.old] = { addr: net + '.' + v.old };
    m.printers.splice(1, 0, { name: v.p, port: 'IP_' + net + '.' + v.old, driver: 'ThermalPro TPX80 v3.4', paper: '80mm Roll', jobs: [
      { id: 7, doc: v.doc + ' #142', status: 'Printing', size: '2.2 KB' }, { id: 8, doc: v.doc + ' #143', status: 'Spooling', size: '1.9 KB' }, { id: 9, doc: v.doc + ' #144', status: 'Spooling', size: '2.0 KB' }] });
    S.addHost(env, { ip: net + '.' + v.nu, name: v.code + '-PRN-' + v.short, ports: [9100, 80], mac: PMAC(v) });
    const rt = S.dev(env, v.code + '-RTR01') || S.router(env, v.code); if (rt) rt.dhcp.push({ ip: net + '.' + v.nu, mac: PMAC(v), host: v.code + '-PRN-' + v.short });
    S.ev(m, 'System', { time: '05/12/2026 09:47:12', type: 'Warning', source: 'Microsoft-Windows-PrintService', id: 372, msg: 'The document ' + v.doc + ' #142 could not be printed on ' + v.p + '. Port IP_' + net + '.' + v.old + ': no response from ' + net + '.' + v.old + ':9100.' });
    H.noise(m);
  },
  evidence: [
    { re: /get-printer\b(?!port|driver)/i, note: v.p + ' shows Offline with 3 jobs queued. It uses port IP_' + H.net(v.code) + '.' + v.old + '.' },
    { re: new RegExp('(ping|test-netconnection|tnc)\\s+' + H.net(v.code).replace(/\./g, '\\.') + '\\.' + v.old + '\\b', 'i'), note: 'Nothing answers at ' + H.net(v.code) + '.' + v.old + ' any more.' },
    { re: new RegExp('(ping|test-netconnection|tnc)\\s+' + H.net(v.code).replace(/\./g, '\\.') + '\\.' + v.nu + '\\b', 'i'), note: 'The printer answers at ' + H.net(v.code) + '.' + v.nu + ' (its new DHCP address).' }
  ],
  chat: {
    open: v.open,
    topics: [
      { q: 'Is the printer powered on with paper loaded?', a: 'Yes, green light, full roll. I even switched it off and on.', k: /power|paper|light/i },
      { q: 'Can you print a self-test page? Hold the FEED button while switching it on.', a: 'OK... it printed a page. It says: IP Address ' + H.net(v.code) + '.' + v.nu + ', Subnet 255.255.255.0, DHCP: Enabled, MAC Address ' + PMAC(v) + '.', k: /self.?test|config|feed|test page|mac/i },
      { q: 'What changed recently?', a: v.change, k: /change|isp|router|recent/i }
    ],
    verify: { ok: 'It just printed all the waiting orders!', no: 'Nothing printing yet.' }
  },
  works: env => S.printerOk(env, env.machines[v.code + '-POS-01'], v.p),
  lasting: [{ ok: env => { const m = env.machines[v.code + '-POS-01'], pr = m.printers.find(x => x.name === v.p), r = S.reservedIp(env, v.code, PMAC(v)); return !!r && !!pr && (m.pports[pr.port] || {}).addr === r; }, msg: 'Not permanent: the printer still gets a dynamic DHCP address, so it moves again after the next lease change or router swap. Bind its MAC to the IP on the branch router (ip dhcp pool, host, hardware-address, then write memory).' }],
  penalties: [{ test: env => env.actions.some(a => a.type === 'removejob' && a.target === v.p), pts: 15, msg: 'Deleted real orders from the queue. They would have printed once the port was fixed.' }],
  causes: ['Printer driver crashed', 'The printer got a new IP address from DHCP and the Windows port still points to the old one', 'Print spooler stopped', 'Printer out of paper'], cause: 1,
  keywords: ['ip', 'port', 'dhcp', 'reservation', H.net(v.code) + '.' + v.nu],
  hints: [g('Open Printers (Print Management). Which printer is Offline, and which port does it use?', 'Get-Printer and Get-PrinterPort'),
    'Ping the port\'s IP in PowerShell. If nothing answers, ask the manager (Chat) to print a self-test page to learn the printer\'s real IP.',
    g('In the printer\'s Ports tab, add a new TCP/IP port for ' + H.net(v.code) + '.' + v.nu + ' and select it.', 'Add-PrinterPort -Name "IP_' + H.net(v.code) + '.' + v.nu + '" -PrinterHostAddress "' + H.net(v.code) + '.' + v.nu + '" then Set-Printer -Name "' + v.p + '" -PortName "IP_' + H.net(v.code) + '.' + v.nu + '"'),
    'Queued jobs print by themselves. Now make it permanent: bind the printer\'s MAC (from the self-test page, or show ip dhcp binding on the router) to its IP on the branch router: ssh ' + H.net(v.code) + '.1, enable, configure terminal, ip dhcp pool ' + v.short + '-PRINTER, host ' + H.net(v.code) + '.' + v.nu + ' 255.255.255.0, hardware-address ' + S.macDot(PMAC(v)) + ', end, write memory.',
    'Check with show ip dhcp binding (Type: Manual), exit, and confirm with the user that the orders printed.'],
  lesson: 'Network printers on DHCP can move when a router is replaced or a lease expires. The Windows TCP/IP port still points at the old IP. Fixing the port gets printing back; binding the printer\'s MAC address to that IP on the DHCP server (here the branch router) makes it permanent, and write memory makes the binding survive a reboot.',
  model: v.p + ' offline: port IP_' + H.net(v.code) + '.' + v.old + ' no longer answers; self-test shows new DHCP IP ' + H.net(v.code) + '.' + v.nu + '. Created a new port and assigned it; queued jobs printed. Made it permanent: DHCP manual binding on ' + v.code + '-RTR01 (ip dhcp pool ' + v.short + '-PRINTER, host .' + v.nu + ', hardware-address ' + S.macDot(PMAC(v)) + '), write memory.',
  solve: ['Get-Printer', 'ping ' + H.net(v.code) + '.' + v.old, '#1', 'ping ' + H.net(v.code) + '.' + v.nu, 'Add-PrinterPort -Name "IP_' + H.net(v.code) + '.' + v.nu + '" -PrinterHostAddress "' + H.net(v.code) + '.' + v.nu + '"', 'Set-Printer -Name "' + v.p + '" -PortName "IP_' + H.net(v.code) + '.' + v.nu + '"', 'ssh ' + H.net(v.code) + '.1', 'enable', 'show ip dhcp binding', 'configure terminal', 'ip dhcp pool ' + v.short + '-PRINTER', 'host ' + H.net(v.code) + '.' + v.nu + ' 255.255.255.0', 'hardware-address ' + S.macDot(PMAC(v)), 'end', 'write memory', 'show ip dhcp binding', 'exit', '?']
}), [
  { code: 'DHA', p: 'Kitchen-KOT', short: 'KOT', old: 50, nu: 57, doc: 'KOT', who: 'Omar Farooq', title: 'Kitchen order printer stopped after router swap',
    body: 'Since the ISP replaced the branch router this morning, kitchen order tickets (KOTs) are not printing in the kitchen. Counter receipts still print.', open: 'Salam! Kitchen printer is dead since the internet guys changed the router. Light is green though.', change: 'The ISP swapped the router box this morning.' },
  { code: 'CLF', p: 'Bar-Drinks', short: 'BAR', old: 52, nu: 64, doc: 'Drinks order', who: 'Zainab Malik', title: 'Drinks bar printer offline after power cut',
    body: 'After last night\'s power cut, drink orders stopped printing at the juice bar. The receipt printer at the counter is fine.', open: 'Hi, the juice bar printer isn\'t getting any orders since the power cut last night.', change: 'Only the power cut. Everything restarted on its own when the generator kicked in.' },
  { code: 'JT', p: 'Kitchen-KOT', short: 'KOT', old: 50, nu: 71, doc: 'KOT', who: 'Kamran Javed', title: 'Kitchen printer silent after it was moved',
    body: 'The kitchen printer was moved to the new tandoor station yesterday and plugged into a different wall socket. No orders print since.', open: 'Kitchen printer is not printing since we moved it to the new tandoor area.', change: 'We moved it and plugged it into the network point near the tandoor.' }
]);

/* ---- 5. Corrupt job blocking the queue ---- */
T(1, 'Printers', v => ({
  title: 'Receipts stuck in the print queue', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-POS-01',
  banner: 'Remote session to ' + v.code + '-POS-01 (front counter POS).',
  body: 'Customer receipts stopped printing at ' + v.at + '. The POS says "Printed", but nothing comes out. The printer is online and has paper.',
  setup(env) {
    const m = H.pos(env, v.code, 1); H.srv(env, v.code); const c = v.code;
    m.printers[0].jobs = [{ id: v.id, doc: 'Receipt ' + c + '-01-77812', status: 'Error', size: '0 B' }, { id: v.id + 1, doc: 'Receipt ' + c + '-01-77813', status: 'Spooling', size: '4.1 KB' }, { id: v.id + 2, doc: 'Receipt ' + c + '-01-77814', status: 'Spooling', size: '4.0 KB' }];
    S.ev(m, 'System', { time: '05/12/2026 ' + v.at + ':31', type: 'Error', source: 'Microsoft-Windows-PrintService', id: 6161, msg: 'The document Receipt ' + c + '-01-77812 failed to print on printer Receipt-Front. Size of the spool file in bytes: 0. Win32 error code: 0x80070057.' });
    H.noise(m);
  },
  evidence: [
    { re: /get-printjob/i, note: 'Job ' + v.id + ' (0 bytes) is in Error at the head of the queue, blocking the jobs behind it.' },
    { re: /get-(eventlog|winevent).*system/i, note: 'PrintService event 6161: the receipt job failed with a 0-byte spool file.' },
    { re: /get-printer\b(?!port|driver)/i, note: 'Receipt-Front shows status Error with jobs waiting.' }
  ],
  chat: {
    open: 'No bills coming out of the receipt printer since about ' + v.at + '. The POS says printed. Printer has paper.',
    topics: [
      { q: 'Did anything unusual happen at that time?', a: v.why, k: /happen|unusual|before/i },
      { q: 'Is the printer showing any error light?', a: 'Green light, no blinking.', k: /light|error|blink/i }
    ],
    verify: { ok: 'The waiting bills just printed. Receipts are working again!', no: 'Still nothing from the printer.' }
  },
  solved: env => S.printerOk(env, env.machines[v.code + '-POS-01'], 'Receipt-Front'),
  penalties: [{ test: env => env.actions.some(a => a.type === 'removejob' && a.status !== 'Error'), pts: 10, msg: 'Deleted good receipts that were only waiting behind the broken job.' }],
  causes: ['Printer IP changed', 'A corrupted (0 byte) job in Error state was blocking the queue', 'Wrong printer driver', 'Paper roll empty'], cause: 1,
  keywords: ['job', 'queue', 'error', 'cancel', String(v.id)],
  hints: [g('Open Printers > Receipt-Front > Open queue.', 'Get-PrintJob -PrinterName Receipt-Front'), 'Job ' + v.id + ' is in Error at the head of the queue. The jobs behind it are fine.',
    g('Cancel only that job.', 'Remove-PrintJob -PrinterName Receipt-Front -ID ' + v.id), 'Ask the manager whether the waiting bills printed, then document.'],
  lesson: 'One broken job at the head of a queue blocks every job behind it. Remove only that job; the good jobs print by themselves. Restarting the spooler does not remove an already corrupted job.',
  model: 'Job ' + v.id + ' corrupted (0 bytes, Error) blocked Receipt-Front. Cancelled only that job; the queued receipts printed. Manager confirmed.',
  solve: ['Get-PrintJob -PrinterName Receipt-Front', 'Remove-PrintJob -PrinterName Receipt-Front -ID ' + v.id, '?']
}), [
  { code: 'SDR', who: 'Tariq Mehmood', at: '10:14', id: 31, why: 'The power flickered for a second while a bill was printing. After that, nothing.' },
  { code: 'GUL', who: 'Usman Tariq', at: '13:02', id: 58, why: 'A customer bumped the printer cable while a bill was printing.' }
]);

/* ---- 6. Cable unplugged ---- */
T(1, 'Networking', v => ({
  title: 'POS till offline: ' + v.short, branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Cashier' }, start: v.code + '-POS-02',
  banner: 'Out-of-band console to ' + v.code + '-POS-02 (the branch remote-console box). Commands work even with the network down.',
  body: 'Till 2 shows "OFFLINE MODE - sales saved locally". The other till works. ' + v.body,
  setup(env) {
    const m = H.pos(env, v.code, 2, { m: { ip: '', leaseIp: H.net(v.code) + '.22', link: false } }); H.srv(env, v.code); m.offlineQueue = 17;
    S.ev(m, 'System', { time: '05/12/2026 08:32:10', type: 'Warning', source: 'e1iexpress', id: 27, msg: 'Intel(R) Ethernet Connection I219-LM\n Network link is disconnected.' });
    H.noise(m);
  },
  evidence: [
    { re: /^ipconfig/i, note: 'Ethernet adapter shows "Media disconnected": no cable link at all.' },
    { re: /get-(eventlog|winevent).*system/i, note: 'System event 27 at 08:32: network link is disconnected.' },
    { re: /^ping/i, note: 'Ping fails with "General failure": the PC cannot send anything.' }
  ],
  chat: {
    open: v.open,
    topics: [
      { q: 'Can you look at the network cable at the back of the till? Is it clicked in, and is the light next to it on?', a: env => { const m = env.machines[v.code + '-POS-02']; if (!m.link) { m.link = true; S.dhcpRenew(env, m); } return v.found; }, k: /cable|plug|light|back|lan/i },
      { q: 'When did it go offline?', a: 'From the moment we opened.', k: /when|time/i }
    ],
    verify: { ok: 'Offline banner is gone and the saved bills are uploading. Great!', no: 'Still shows offline mode.' }
  },
  solved: env => { const m = env.machines[v.code + '-POS-02']; return m.link && m.ip === H.net(v.code) + '.22' && S.posOnline(env, m); },
  causes: ['Branch server down', 'Network cable unplugged (no link)', 'DHCP scope full', 'Wrong DNS server'], cause: 1,
  keywords: ['cable', 'media disconnected', 'link', 'plugged'],
  hints: [g('Open Network Connections and look at the Ethernet adapter status.', 'ipconfig'), '"Media disconnected" means no physical link. No setting can fix that; someone has to check the cable.',
    'Ask the user in the Chat tab to check the cable at the back of the till.', g('Check the adapter again (it should get ' + H.net(v.code) + '.22) and open the KH POS Console to confirm ONLINE.', 'ipconfig and posctl status')],
  lesson: 'Work from the bottom of the network stack up: link, IP, gateway, DNS, then the application. "Media disconnected" means a physical problem. Guide the user calmly instead of changing settings.',
  model: v.code + '-POS-02 offline; adapter showed Media disconnected (event 27). Guided cashier to reseat the LAN cable. Link up, DHCP gave ' + H.net(v.code) + '.22, POS back online.',
  solve: ['ipconfig', '#0', 'ipconfig', 'posctl status', '?']
}), [
  { code: 'GUL', who: 'Usman Tariq', short: 'after cleaning', body: 'The cleaner moved the counter this morning.', open: "Till 2 says offline mode. Till 1 is fine. The sweeper moved the counter early today.", found: 'Oh! The blue cable was hanging loose. I pushed it in until it clicked. Green light now.' },
  { code: 'CLF', who: 'Fatima Noor', short: 'after new cash drawer', body: 'A new cash drawer was installed under the till this morning.', open: 'Till 2 is in offline mode since the new cash drawer was fitted.', found: 'The drawer was pressing on the cable and it came out. I plugged it back. Light is blinking.' }
]);

/* ---- 7. ERP frozen + stale session ---- */
T(1, 'ERP', v => ({
  title: 'ERP frozen and will not reopen', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.name, role: 'Branch Accountant' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + ' (back office PC). Task Manager and the KH ERP Admin console are available.',
  body: 'The ERP client froze while ' + H.first(v.name) + ' was running ' + v.report + '. The window is white and "Not Responding". Reopening ERP says "You already have an active session".',
  setup(env) {
    H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: 'Branch Accountant - ' + H.BR[v.code].n, groups: ['GG-ERP-Users'] });
    const m = H.boh(env, v.code, 1, { name: v.pc, user: v.sam }); H.srv(env, v.code);
    m.procs.push({ name: 'KHErp.exe', pid: 4412, mem: '1,812,404 K', status: 'Not Responding' }, { name: 'OUTLOOK.EXE', pid: 6120, mem: '212,000 K', status: 'Running' });
    env.erp.sessions = [{ id: v.sid, user: v.sam, host: v.pc, start: '05/12/2026 09:02', last: '05/12/2026 09:38', state: 'Active (no heartbeat 52 min)' }, { id: 'S-4480', user: v.other, host: v.code + '-BOH-02', start: '05/12/2026 09:40', last: '05/12/2026 10:29', state: 'Active' }];
    S.ev(m, 'Application', { time: '05/12/2026 09:39:02', type: 'Error', source: 'Application Hang', id: 1002, msg: 'The program KHErp.exe version 7.4.2.0 stopped interacting with Windows and was closed.' });
    H.noise(m);
  },
  evidence: [
    { re: /tasklist|get-process/i, note: 'KHErp.exe (PID 4412) is Not Responding and using 1.8 GB of memory.' },
    { re: /erpadmin\s+sessions/i, note: 'ERP session ' + v.sid + ' for ' + v.sam + ' is still marked Active with no heartbeat.' },
    { re: /get-(eventlog|winevent).*application/i, note: 'Application Hang event 1002 for KHErp.exe at 09:39.' }
  ],
  chat: {
    open: 'Hi, ERP hung while I ran ' + v.report + '. It has been white for ages. When I reopen it, it says I already have a session.',
    topics: [
      { q: 'Did you have any unsaved work in ERP?', a: 'No, I only ran the report.', k: /unsaved|save|work/i },
      { q: 'I am going to close ERP forcefully. OK?', a: 'Yes please.', k: /close|kill|force/i }
    ],
    verify: { ok: 'ERP opened and logged me in. Thanks!', no: env => env.machines[v.pc].procs.some(p => p.name === 'KHErp.exe') ? 'The window is still frozen.' : 'It opened but says "You already have an active session (' + v.sid + ')".' }
  },
  solved: env => !env.machines[v.pc].procs.some(p => p.name === 'KHErp.exe') && !env.erp.sessions.some(s => s.user === v.sam),
  penalties: [{ test: env => S.did(env, 'erpkill', v.other), pts: 20, msg: 'Ended another user\'s live ERP session. They may have lost work.' }, { test: env => S.did(env, 'kill', 'OUTLOOK.EXE'), pts: 5, msg: 'Closed Outlook, which had nothing to do with the problem.' }],
  causes: ['ERP database server down', 'ERP client hung on a large report and left a stale server session', 'ERP account locked', 'Network outage'], cause: 1,
  keywords: ['not responding', 'end task', 'session', 'stale', 'report'],
  hints: [g('Open Task Manager. Which process is Not Responding?', 'tasklist /v'), g('End task on KHErp.exe.', 'taskkill /im KHErp.exe /f'),
    g('The server still thinks the user is logged in. In KH ERP Admin > Sessions, end only session ' + v.sid + '.', 'erpadmin sessions then erpadmin kill-session ' + v.sid), 'Ask the user to reopen ERP, then document.'],
  lesson: 'A frozen client often leaves a session open on the server. Fix both sides: end the local process, then clear the stale server session, and make sure it is the right user\'s session.',
  model: 'KHErp.exe hung (event 1002) on a large report. Ended the process and stale ERP session ' + v.sid + ' for ' + v.sam + '. User reopened ERP successfully.',
  solve: ['tasklist /v', 'taskkill /im KHErp.exe /f', 'erpadmin sessions', 'erpadmin kill-session ' + v.sid, '?']
}), [
  { code: 'JT', sam: 'ranwar', name: 'Rabia Anwar', pc: 'JT-BOH-01', sid: 'S-4471', other: 'kjaved', report: 'the November stock valuation for all branches' },
  { code: 'DHA', sam: 'makram', name: 'Mehwish Akram', pc: 'DHA-BOH-01', sid: 'S-5120', other: 'ofarooq', report: 'a full-year sales export' }
]);

/* ---- 8. Spooler stopped and set to Manual ---- */
T(1, 'Printers', v => ({
  title: 'Printing dead on every printer at ' + H.BR[v.code].n, branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Shift Supervisor' }, start: v.code + '-POS-01',
  banner: 'Remote session to ' + v.code + '-POS-01.',
  body: 'No receipt and no kitchen ticket prints from till 1. The POS says "Printer not available". It started after someone ran a "speed up your PC" program.',
  setup(env) {
    const m = H.pos(env, v.code, 1); H.srv(env, v.code); m.services.Spooler.status = 'Stopped'; m.services.Spooler.start = 'Manual';
    S.ev(m, 'System', { time: '04/12/2026 23:12:40', type: 'Information', source: 'Service Control Manager', id: 7040, msg: 'The start type of the Print Spooler service was changed from auto start to demand start. (changed by PCCleanerPro.exe)' });
    S.ev(m, 'System', { time: '04/12/2026 23:12:41', type: 'Information', source: 'Service Control Manager', id: 7036, msg: 'The Print Spooler service entered the stopped state.' });
    H.noise(m);
  },
  evidence: [
    { re: /get-service|sc\s+query|services/i, note: 'Print Spooler is Stopped and its startup type is Manual.' },
    { re: /get-(eventlog|winevent).*system/i, note: 'Event 7040: PCCleanerPro changed the Print Spooler from Automatic to Manual last night.' },
    { re: /get-printer|posctl\s+testprint/i, note: 'Printing fails because the spooler service is not running.' }
  ],
  chat: { open: 'Nothing prints from till 1! Receipts and kitchen both. Someone ran a cleaning program on it last night.',
    topics: [{ q: 'Who ran the cleaning program and why?', a: 'The night cashier said the till was slow so he downloaded a cleaner. Sorry!', k: /who|clean|program/i }, { q: 'Please do not install programs on the tills.', a: 'Understood, I will tell the team.', k: /don.?t|install|policy/i }],
    verify: { ok: 'Printing again, both receipt and kitchen. Thanks!', no: 'Still "Printer not available".' } },
  works: env => S.printerOk(env, env.machines[v.code + '-POS-01'], 'Receipt-Front'),
  lasting: [{ ok: env => env.machines[v.code + '-POS-01'].services.Spooler.start === 'Automatic', msg: 'Print Spooler is still set to Manual. It will be stopped again after the next restart and printing will fail tomorrow morning.' }],
  causes: ['Printer IP changed', 'Print Spooler service stopped and set to Manual by a cleanup tool', 'Driver crash', 'Paper jam'], cause: 1,
  keywords: ['spooler', 'automatic', 'manual', 'service', 'cleaner'],
  hints: [g('Open Services and find Print Spooler. What is its status and startup type?', 'Get-Service Spooler'), g('Set Startup type to Automatic, Apply, then click Start.', 'Set-Service Spooler -StartupType Automatic then Start-Service Spooler'),
    g('Print a test receipt from the KH POS Console.', 'posctl testprint'), 'Ask the user to test, and mention the unauthorised software in your notes.'],
  lesson: 'Starting a stopped service fixes today; setting the startup type back to Automatic fixes tomorrow morning too. Check event 7040 to learn who changed it.',
  model: 'PCCleanerPro changed Print Spooler to Manual and stopped it (events 7040/7036). Set startup to Automatic and started the service. Test receipt OK, user confirmed. Advised staff not to install software on tills.',
  solve: ['Get-Service Spooler', 'Set-Service Spooler -StartupType Automatic', 'Start-Service Spooler', 'posctl testprint', '?']
}), [{ code: 'DHA', who: 'Mahnoor Ijaz' }, { code: 'F7', who: 'Komal Shahid' }]);

/* ---- 9. POS agent stopped after update ---- */
T(1, 'POS & FBR', v => ({
  title: 'Till stuck in offline mode after Windows update', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Cashier' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + '.',
  body: 'Till ' + v.pc.slice(-1) + ' restarted for Windows updates at night and now shows "POS agent not running - OFFLINE". Other tills are online.',
  setup(env) {
    const m = H.pos(env, v.code, +v.pc.slice(-1)); H.srv(env, v.code); m.services.KHPosAgent.status = 'Stopped'; m.services.KHPosAgent.start = 'Manual'; m.offlineQueue = 9;
    S.ev(m, 'System', { time: '05/12/2026 03:14:20', type: 'Information', source: 'Microsoft-Windows-WindowsUpdateClient', id: 19, msg: 'Installation Successful: Windows successfully installed the following update: 2026-12 Cumulative Update.' });
    S.ev(m, 'System', { time: '05/12/2026 03:20:02', type: 'Warning', source: 'Service Control Manager', id: 7040, msg: 'The start type of the KH POS Agent service was changed from auto start to demand start.' });
    H.noise(m);
  },
  evidence: [
    { re: /posctl\s+status/i, note: 'POS agent is Stopped, so the till is offline.' },
    { re: /get-service|sc\s+query/i, note: 'KHPosAgent is Stopped with startup type Manual.' },
    { re: /get-(eventlog|winevent).*system/i, note: 'After last night\'s update, event 7040 changed KH POS Agent to Manual start.' }
  ],
  chat: { open: 'My till says POS agent not running and it is offline. The others are fine.', topics: [{ q: 'Did the till restart overnight?', a: 'Yes, when I came in it was on the login screen, so it restarted.', k: /restart|night|update/i }],
    verify: { ok: 'Online now, bills are syncing!', no: 'Still offline.' } },
  works: env => S.posOnline(env, env.machines[v.pc]),
  lasting: [{ ok: env => env.machines[v.pc].services.KHPosAgent.start === 'Automatic', msg: 'KH POS Agent is still set to Manual start. The till will be offline again after the next restart or update.' }],
  causes: ['Branch server down', 'The KH POS Agent service was left stopped and set to Manual after the update', 'Network cable', 'POS licence expired'], cause: 1,
  keywords: ['khposagent', 'service', 'automatic', 'update'],
  hints: [g('Open the KH POS Console (or Services). Is the POS agent running?', 'posctl status'), g('In Services, set KH POS Agent to Automatic and Start it.', 'Set-Service KHPosAgent -StartupType Automatic then Start-Service KHPosAgent'), 'Check the POS Console shows ONLINE and ask the cashier.'],
  lesson: 'After updates, check that business services came back. Set the startup type right so the next reboot does not repeat the outage.',
  model: 'After overnight update the KH POS Agent was Manual/Stopped (event 7040). Set to Automatic and started; POS online, offline bills synced.',
  solve: ['posctl status', 'Set-Service KHPosAgent -StartupType Automatic', 'Start-Service KHPosAgent', 'posctl status', '?']
}), [{ code: 'GUL', pc: 'GUL-POS-03', who: 'Ayesha Khan' }, { code: 'CLF', pc: 'CLF-POS-02', who: 'Fatima Noor' }]);

/* ---- 10. ERP account locked (not AD) ---- */
T(1, 'ERP', v => ({
  title: 'Locked out of ERP, Windows works fine', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.name, role: 'Branch Accountant' }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01. KH ERP Admin console is in the Start menu.',
  body: H.first(v.name) + ' can sign in to Windows and email, but ERP says "Your ERP account is locked after 5 failed attempts. Contact IT."',
  setup(env) {
    H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: 'Branch Accountant - ' + H.BR[v.code].n, groups: ['GG-ERP-Users'] });
    env.erp.users[v.sam].status = 'Locked'; env.erp.users[v.sam].fails = 5;
  },
  evidence: [
    { re: new RegExp('erpadmin\\s+user\\s+' + v.sam, 'i'), note: 'ERP account ' + v.sam + ' is Locked (5 failed logins). This is separate from Windows.' },
    { re: new RegExp('get-aduser\\s+.*' + v.sam, 'i'), note: 'The Windows (AD) account is fine: not locked, password valid.' }
  ],
  chat: { open: 'Windows and email work, but ERP says my account is locked. I used my old ERP password by mistake.', topics: [{ q: 'Do you know your current ERP password?', a: 'Yes, I remember it now. I just tried the old one too many times.', k: /password|know/i }],
    verify: { ok: 'ERP lets me in now. Thanks!', no: 'ERP still says locked.' } },
  solved: env => env.erp.users[v.sam].status === 'Active',
  penalties: [{ test: env => S.did(env, 'pwreset', v.sam) || S.did(env, 'unlock', v.sam), pts: 15, msg: 'Changed the Windows account, which was not the problem. The lock was inside ERP.' }],
  causes: ['Windows account locked out', 'ERP application account locked after failed ERP logins', 'ERP server down', 'Missing AD group'], cause: 1,
  keywords: ['erp', 'locked', 'unlock', 'failed'],
  hints: [g('Open KH ERP Admin > Users and look up ' + v.sam + '.', 'erpadmin user ' + v.sam), 'The ERP account is locked, not the Windows one. Do not touch AD.', g('Click Unlock ERP account.', 'erpadmin unlock ' + v.sam), 'Ask the user to log in to ERP.'],
  lesson: 'Applications can have their own lockouts separate from Windows. Find which system is complaining before you change anything.',
  model: 'ERP account ' + v.sam + ' locked after 5 failed ERP logins (old password). AD account healthy. Unlocked in ERP admin; user logged in.',
  solve: ['erpadmin user ' + v.sam, 'erpadmin unlock ' + v.sam, '?']
}), [{ code: 'GUL', sam: 'fqureshi', name: 'Faisal Qureshi' }, { code: 'F7', sam: 'zali', name: 'Zeeshan Ali' }]);

/* ---- 11. New GPO not applied yet ---- */
T(1, 'Active Directory', v => ({
  title: 'New ' + v.what + ' not showing on back office PC', branch: H.where(v.code), priority: 'Low', reporter: { name: v.who, role: 'Branch Manager' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + '.', docs: [{ kind: 'change', title: 'Yesterday 17:00', text: 'GPO "' + v.gpo + '" linked to the ' + H.city(v.code) + ' Workstations OU (new mapped drive for back offices).' }],
  body: 'IT announced a new ' + v.what + ' for ' + H.city(v.code) + ' back offices yesterday. Other PCs got it after restarting, but ' + v.pc + ' has been on all night and still does not have it.',
  setup(env) {
    env.ad.gpos.push({ name: v.gpo, links: [S.ou('Workstations', v.code)], scope: 'Computer', desc: v.desc, drive: v.drive });
    const m = H.boh(env, v.code, 2, { name: v.pc }); m.gpoApplied = m.gpoApplied.filter(x => x !== v.gpo); env.flags.gpTime = '04/12/2026 07:58:12';
  },
  evidence: [{ re: /gpresult/i, note: 'gpresult: "' + v.gpo + '" is not applied yet. Policy was last applied yesterday morning, before the GPO was linked.' }, { re: /get-gpo|get-adcomputer/i, note: 'The PC is already in the right OU, and the GPO is linked there. It just has not refreshed.' }],
  chat: { open: 'All the other PCs have the new ' + v.what + ', mine doesn\'t.', topics: [{ q: 'Has the PC been restarted since yesterday?', a: 'No, it stays on all the time for the CCTV viewer.', k: /restart|reboot|on/i }, { q: 'Could you restart the PC now?', a: env => { const m = env.machines[v.pc]; const k = env.ad.computers[v.pc.toLowerCase()]; m.gpoApplied = S.gposFor(env, k.ou); return 'OK, restarted. Logging back in...'; }, k: /restart now|please restart/i }],
    verify: { ok: 'There it is! Thanks.', no: 'Still not there.' } },
  solved: env => env.machines[v.pc].gpoApplied.includes(v.gpo),
  causes: ['The PC is in the wrong OU', 'Group Policy simply has not refreshed since the GPO was linked', 'File server down', 'User lacks permission'], cause: 1,
  keywords: ['gpupdate', 'group policy', 'refresh', v.gpo.toLowerCase()],
  hints: [g('Check applied policies.', 'gpresult /r'), 'The new GPO is missing because the PC has not refreshed policy since it was linked (background refresh takes up to 90 minutes, or a restart).',
    g('Ask the user to restart (Chat), or force the refresh.', 'gpupdate /force'), 'Confirm with gpresult /r or net use, then ask the user.'],
  lesson: 'Group Policy refreshes in the background every 90 minutes or so, and some settings only at restart. gpupdate /force speeds it up. Before deeper troubleshooting, make sure policy has actually refreshed.',
  model: v.gpo + ' linked yesterday 17:00; ' + v.pc + ' had not refreshed policy. Ran gpupdate /force; GPO applied and ' + v.what + ' appeared.',
  solve: ['gpresult /r', 'gpupdate /force', 'gpresult /r', '?']
}), [
  { code: 'GUL', pc: 'GUL-BOH-02', gpo: 'Lahore-Menu-Share', what: 'M: menu-design drive', desc: 'Maps M: to \\\\HQ-FS01\\Menus', drive: 'M:  \\\\HQ-FS01\\Menus', who: 'Usman Tariq' },
  { code: 'CLF', pc: 'CLF-BOH-02', gpo: 'Karachi-Training-Share', what: 'T: training-videos drive', desc: 'Maps T: to \\\\HQ-FS01\\Training', drive: 'T:  \\\\HQ-FS01\\Training', who: 'Zainab Malik' }
]);

/* ---- 12. Paper width wrong only ---- */
T(1, 'POS & FBR', v => ({
  title: 'Bills cut off on the right side', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-POS-01',
  banner: 'Remote session to ' + v.code + '-POS-01.',
  body: 'Since a technician replaced the printer\'s power supply, the right side of every bill is cut off (prices are missing). The FBR QR code still prints.',
  setup(env) { const m = H.pos(env, v.code, 1); H.srv(env, v.code); m.printers[0].paper = '58mm Roll'; H.noise(m); },
  evidence: [{ re: /posctl\s+testprint/i, note: 'Test receipt: everything is there but only 32 characters wide, so prices are cut off.' }, { re: /get-printconfiguration/i, note: 'Paper size is 58mm Roll, but the printer uses 80mm paper.' }],
  chat: { open: 'Bills are missing the prices on the right side. The QR is fine.', topics: [{ q: 'What width is the paper roll?', a: 'The normal 80 mm rolls.', k: /paper|width|roll/i }], verify: { ok: 'Full width again. Perfect!', no: 'Still cut on the right.' } },
  solved: env => env.machines[v.code + '-POS-01'].printers[0].paper === '80mm Roll',
  causes: ['Wrong driver', 'Printer paper size set to 58mm while 80mm paper is loaded', 'FBR bridge down', 'Font missing'], cause: 1,
  keywords: ['paper', '80mm', '58mm', 'printing preferences'],
  hints: [g('Print a test receipt from the KH POS Console and look at the Printer output tab.', 'posctl testprint'), g('Open the printer\'s Printing preferences. What paper size is set?', 'Get-PrintConfiguration -PrinterName Receipt-Front'),
    g('Set paper size to 80mm Roll.', 'Set-PrintConfiguration -PrinterName Receipt-Front -PaperSize "80mm Roll"'), 'Print another test and ask the user.'],
  lesson: 'Receipt printers come in 58mm and 80mm widths. If the driver thinks the paper is narrower, columns are cut. Check the paper size before blaming the template.',
  model: 'Receipt-Front paper size was 58mm (reset during repair); printer uses 80mm. Set paper to 80mm Roll; full-width receipts confirmed.',
  solve: ['posctl testprint', 'Get-PrintConfiguration -PrinterName Receipt-Front', 'Set-PrintConfiguration -PrinterName Receipt-Front -PaperSize "80mm Roll"', 'posctl testprint', '?']
}), [{ code: 'JT', who: 'Kamran Javed' }, { code: 'DHA', who: 'Omar Farooq' }]);

/* ---- 13. Clock drift breaks Kerberos ---- */
T(1, 'Networking', v => ({
  title: 'Shared drive says "time difference" error', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Accountant' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + '.',
  body: 'Opening the S: drive gives "There is a time difference between the client and server." The PC clock looks a few minutes fast.',
  setup(env) {
    const m = H.boh(env, v.code, 1, { name: v.pc }); m.clockSkew = 7;
    S.ev(m, 'System', { time: '05/12/2026 10:36:10', type: 'Error', source: 'Microsoft-Windows-Security-Kerberos', id: 4, msg: 'The Kerberos client received a KRB_AP_ERR_SKEW error: the time on this computer differs from the domain controller by more than 5 minutes.' });
    S.ev(m, 'System', { time: '05/12/2026 09:02:44', type: 'Warning', source: 'Microsoft-Windows-Time-Service', id: 129, msg: 'NtpClient was unable to set a domain peer to use as a time source because of discovery error. NtpClient will try again in 15 minutes.' });
  },
  evidence: [{ re: /get-date|^date|w32tm/i, note: 'The PC clock is about 7 minutes ahead of the domain controller.' }, { re: /get-(eventlog|winevent).*system/i, note: 'Kerberos event 4 (clock skew) and Time-Service 129: the PC lost its time source.' }],
  chat: { open: 'S: drive error about time difference. My clock shows 10:38 but my phone says 10:31.', topics: [{ q: 'Has anything happened to the PC recently?', a: 'The UPS beeped all morning, power was going on and off.', k: /recent|happen/i }], verify: { ok: 'S: opens now and the clock matches my phone.', no: 'Same time difference error.' } },
  solved: env => !env.machines[v.pc].clockSkew,
  causes: ['File server down', 'PC clock drifted more than 5 minutes from the domain, so Kerberos authentication fails', 'Wrong DNS', 'User lacks access'], cause: 1,
  keywords: ['time', 'clock', 'kerberos', 'w32tm', 'sync', '5 minutes'],
  hints: [g('Open Date & Time and compare with the domain time.', 'Get-Date and w32tm /query /status'), 'Kerberos allows at most 5 minutes difference. This PC is 7 minutes off.', g('Date & Time > Sync now.', 'w32tm /resync'), 'Ask the user to open S: again.'],
  lesson: 'Domain sign-in uses Kerberos, which refuses tickets when clocks differ by more than 5 minutes. Time is infrastructure: keep the Windows Time service syncing with the DC.',
  model: 'PC clock 7 minutes fast (Kerberos event 4, Time-Service 129). Resynced with w32tm /resync; S: drive opens.',
  solve: ['Get-Date', 'w32tm /query /status', 'w32tm /resync', '?']
}), [{ code: 'SDR', pc: 'SDR-BOH-01', who: 'Tariq Mehmood' }, { code: 'JT', pc: 'JT-BOH-02', who: 'Rabia Anwar' }]);

/* ---- 14. FBR fiscal bridge stopped (simple) ---- */
T(1, 'POS & FBR', v => ({
  title: 'Bills say "FBR invoice pending"', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Cashier' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + '.',
  body: 'Since this morning, bills from this till print "FBR Invoice No: NOT ISSUED" with no QR code. The till otherwise works.',
  setup(env) {
    const m = H.pos(env, v.code, +v.pc.slice(-1), { bridge: { status: 'Stopped', start: 'Manual' }, fiscal: { pending: v.n } }); H.srv(env, v.code);
    S.ev(m, 'System', { time: '05/12/2026 02:40:11', type: 'Warning', source: 'Service Control Manager', id: 7040, msg: 'The start type of the FBR Fiscal Bridge service was changed from auto start to demand start. (POS software update 7.4.3)' });
    H.noise(m);
  },
  evidence: [{ re: /posctl\s+fiscal/i, note: 'Fiscal bridge is Stopped and ' + v.n + ' invoices are waiting for FBR numbers.' }, { re: /get-service|sc\s+query/i, note: 'FbrFiscalBridge is Stopped with startup type Manual.' }],
  chat: { open: 'Bills say FBR invoice not issued. Customers are asking.', topics: [{ q: 'Since when?', a: 'Since we opened. The POS updated itself last night.', k: /since|when/i }], verify: { ok: 'FBR number and QR are back on the bill, and the old ones uploaded too.', no: env => S.fiscalOk(env, env.machines[v.pc]) ? 'New bills are fine but it says old invoices are still pending.' : 'Still NOT ISSUED.' } },
  works: env => S.fiscalOk(env, env.machines[v.pc]),
  lasting: [{ ok: env => env.machines[v.pc].fiscal.pending === 0, msg: 'Bills made while the bridge was down were never uploaded to FBR.' }, { ok: env => env.machines[v.pc].services.FbrFiscalBridge.start === 'Automatic', msg: 'FbrFiscalBridge is not set to Automatic, so it will not start after the next restart.' }],
  causes: ['FBR portal down', 'The FBR Fiscal Bridge service was left stopped (Manual) after a POS update', 'Printer driver', 'Clock wrong'], cause: 1,
  keywords: ['fiscal', 'bridge', 'automatic', 'pending', 'sync'],
  hints: [g('Open the KH POS Console > FBR tab.', 'posctl fiscal'), g('In Services set FBR Fiscal Bridge to Automatic and start it.', 'Set-Service FbrFiscalBridge -StartupType Automatic then Start-Service FbrFiscalBridge'),
    g('Upload the backlog with "Sync pending invoices" in the POS Console.', 'posctl fiscal sync'), 'Ask the cashier to check a new bill.'],
  lesson: 'Every bill needs its FBR invoice number. Fixing the service is half the job; uploading the queued invoices is the other half.',
  model: 'POS update set FbrFiscalBridge to Manual and left it stopped; ' + v.n + ' invoices pending. Set Automatic, started, synced backlog. Bills show FBR number and QR.',
  solve: ['posctl fiscal', 'Set-Service FbrFiscalBridge -StartupType Automatic', 'Start-Service FbrFiscalBridge', 'posctl fiscal sync', '?']
}), [{ code: 'DHA', pc: 'DHA-POS-02', who: 'Mahnoor Ijaz', n: 22 }, { code: 'F7', pc: 'F7-POS-02', who: 'Komal Shahid', n: 15 }]);

/* ---- ERP licence limit reached ---- */
T(1, 'ERP', v => ({
  title: 'ERP says "licence limit reached"', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01. KH ERP Admin is on the desktop.', docs: [{ kind: 'svc', title: 'KH ERP licensing', text: 'The company has ' + v.lic + ' concurrent ERP licences (named per session, managed in KH ERP Admin).' }],
  body: H.first(v.who) + ' cannot sign in to ERP: "All ' + v.lic + ' licences are in use. Try again later." It is month-end and people are waiting.',
  setup(env) {
    env.erp.lic = v.lic; const users = ['zmalik', 'ofarooq', 'sraza', 'tmehmood', 'kjaved', 'mhussain', 'niqbal', 'hbaig', 'utariq', 'akhan'];
    env.erp.sessions = [];
    for (let i = 0; i < v.lic; i++) { const idle = i % 3 === 1; env.erp.sessions.push({ id: 'S-' + (5100 + i), user: users[i % users.length], host: 'PC-' + (100 + i), start: '05/12/2026 0' + (7 + i % 3) + ':1' + i % 10, last: idle ? '04/12/2026 18:0' + i % 10 : '05/12/2026 10:2' + i % 10, state: idle ? 'Idle (16 h)' : 'Active' }); }
  },
  evidence: [{ re: /erpadmin\s+licen/i, note: 'All ' + v.lic + ' licences used, 0 free.' }, { re: /erpadmin\s+sessions/i, note: 'Many sessions have been idle since yesterday evening: people left ERP open overnight.' }],
  chat: { open: 'ERP says all licences are in use! I have month-end work.', topics: [{ q: 'Did people close ERP yesterday before going home?', a: 'Honestly, most people just lock the PC and go.', k: /close|yesterday|home|leave/i }],
    verify: { ok: 'I\'m in! Thanks.', no: 'Still "licence limit reached".' } },
  solved: env => env.erp.sessions.length < (env.erp.lic || 25) && env.erp.sessions.every(s => !/^idle/i.test(s.state)),
  penalties: [{ test: env => env.actions.some(a => a.type === 'erpkill' && !/^idle/i.test(a.state || 'Idle')), pts: 15, msg: 'Ended an active session: someone may have lost unsaved work.' }],
  causes: ['ERP server down', 'Idle sessions left open overnight are holding all the licences', 'User account locked', 'Network'], cause: 1,
  keywords: ['licence', 'idle', 'sessions', 'kill-idle'],
  hints: [g('KH ERP Admin > Licences: how many are free?', 'erpadmin licences'), g('KH ERP Admin > Sessions: look at the State column.', 'erpadmin sessions'), g('End only the idle sessions (button "End idle sessions").', 'erpadmin kill-idle'), 'Ask the user to sign in again. Suggest an idle timeout policy in ERP.'],
  lesson: 'Concurrent licences are freed only when sessions end. Clear sessions that are clearly idle, never active ones, and fix the cause with an idle-timeout policy.',
  model: 'All ' + v.lic + ' ERP licences held, many by sessions idle since yesterday. Ended idle sessions only; user signed in. Recommended an ERP idle timeout.',
  solve: ['erpadmin licences', 'erpadmin sessions', 'erpadmin kill-idle', 'erpadmin licences', '?']
}), [{ code: 'HQ', who: 'Nadia Iqbal', role: 'Finance Officer', lic: 25 }, { code: 'GUL', who: 'Faisal Qureshi', role: 'Branch Accountant', lic: 20 }]);

/* ---- Router WAN interface shut by mistake ---- */
T(1, 'Router & Switch', v => {
  const net = H.net(v.code), rtr = v.code + '-RTR01';
  return {
    title: 'Branch offline after a router visit', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01',
    banner: 'Console session to ' + v.code + '-BOH-01.',
    body: 'A technician checked the router cables this morning. Since then nothing reaches head office or the internet. PTCL says the line is fine.',
    setup(env) { const r = S.router(env, v.code); r.ifs['Gi0/0'].admin = false; r.ifs['Gi0/1'].admin = v.both ? false : true; if (!v.both) r.routes = [{ dst: '0.0.0.0', mask: '0.0.0.0', nh: r.w1gw, ad: 1 }];
      r.log.unshift('*Dec  5 08:4' + 1 + ': %LINK-5-CHANGED: Interface Gi0/0, changed state to administratively down', '*Dec  5 08:40: %SYS-5-CONFIG_I: Configured from console by technician'); H.boh(env, v.code, 1); H.srv(env, v.code); },
    evidence: [{ re: /ping\s+(10\.0\.0|8\.8)/i, note: 'Head office and the internet do not answer from the branch.' }, { re: /sh.*ip\s+int/i, note: 'Gi0/0 is "administratively down": someone typed shutdown on it.' }, { re: /sh.*log/i, note: 'Log: the technician changed the config at 08:40.' }],
    chat: { open: 'Nothing works since the technician came! Cards, ERP, email.', topics: [{ q: 'What exactly did the technician do?', a: 'He plugged a laptop into the router with a blue cable and typed for a while.', k: /technician|do|did/i }],
      verify: { ok: 'Everything is back. Thank you!', no: 'Still nothing.' } },
    solved: env => { const r = S.dev(env, rtr); return r.ifs['Gi0/0'].admin && S.wanOk(r); },
    penalties: [{ test: env => !S.dev(env, rtr).saved, pts: 10, msg: 'Did not save the config (write memory). A reboot would bring the problem back.' }],
    causes: ['PTCL line fault', 'The WAN interface Gi0/0 was administratively shut down', 'DNS failure', 'Switch failure'], cause: 1,
    keywords: ['gi0/0', 'shutdown', 'no shutdown', 'administratively down', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'From PowerShell: ping 10.0.0.10. Then ssh ' + net + '.1.', 'enable, then show ip interface brief. Look at the Status column.', 'configure terminal, interface Gi0/0, no shutdown, end.', 'write memory, exit, ping 10.0.0.10 and ask the manager.'],
    lesson: '"administratively down" means a person turned the interface off with shutdown. "down" means no signal. The fix for the first is no shutdown; always save with write memory.',
    model: rtr + ' Gi0/0 (WAN1) was administratively shut by the visiting technician. no shutdown, saved, branch online.',
    solve: ['ping 10.0.0.10', 'ssh ' + net + '.1', 'enable', 'show ip interface brief', 'configure terminal', 'interface Gi0/0', 'no shutdown', 'end', 'write memory', 'exit', 'ping 10.0.0.10', '?']
  };
}, [{ code: 'SDR', who: 'Tariq Mehmood' }, { code: 'JT', who: 'Kamran Javed' }]);

/* ---- Switch port shut ---- */
T(1, 'Router & Switch', v => {
  const net = H.net(v.code), pc = v.code + '-POS-0' + v.n, port = 'Gi0/' + v.n;
  return {
    title: 'Till ' + v.n + ' offline, cable is fine', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Cashier' }, start: v.code + '-BOH-01',
    banner: 'Console session to ' + v.code + '-BOH-01.',
    body: 'Till ' + v.n + ' says "network cable unplugged" but the cable is in. The light on the switch port is off. Yesterday IT "disabled unused ports" for security.',
    setup(env) { H.srv(env, v.code); H.boh(env, v.code, 1); const sw = S.switch(env, v.code); S.router(env, v.code); const m = H.pos(env, v.code, v.n); H.plug(env, m, sw, port); sw.ports[port].admin = false; S.syncDevices(env);
      sw.log.unshift('*Dec  4 19:10: %LINK-5-CHANGED: Interface ' + port + ', changed state to administratively down'); },
    evidence: [{ re: /sh.*int.*stat/i, note: port + ' (POS-0' + v.n + ') is "disabled": it was shut down with the unused ports by mistake.' }, { re: /sh.*log/i, note: 'Log: ' + port + ' shut down yesterday at 19:10.' }],
    chat: { open: 'Till ' + v.n + ' says network cable unplugged, but it is plugged in!', topics: [{ q: 'Is the cable firmly in at both ends?', a: 'Yes, I pushed it in at the till and at the wall. Still nothing.', k: /cable|firm|both/i }],
      verify: { ok: 'Till ' + v.n + ' is online again!', no: 'Still says cable unplugged.' } },
    solved: env => { const m = env.machines[pc]; return m.link && S.posOnline(env, m); },
    penalties: [{ test: env => !S.dev(env, v.code + '-SW01').saved, pts: 10, msg: 'Did not save the switch config (write memory).' }],
    causes: ['Broken cable', 'The till\'s switch port was shut down by mistake with the unused ports', 'DHCP down', 'POS agent stopped'], cause: 1,
    keywords: ['shutdown', 'no shutdown', port.toLowerCase(), 'disabled', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh ' + net + '.2, then enable.', 'show interfaces status: which ports are "disabled"? Which one is the till\'s?', 'configure terminal, interface ' + port + ', no shutdown, end, write memory.', 'Leave the switch with exit, then check from the PC: ping the till (' + net + '.2' + v.n + '), and ask the cashier to check.'],
    lesson: 'When hardening a switch, check the port descriptions before shutting ports. A "disabled" port looks exactly like a broken cable to the user.',
    model: port + ' (' + pc + ') was shut with the unused ports during hardening. no shutdown, saved. Till online.',
    solve: ['ssh ' + net + '.2', 'enable', 'show interfaces status', 'configure terminal', 'interface ' + port, 'no shutdown', 'end', 'write memory', 'exit', '?']
  };
}, [{ code: 'CLF', n: 2, who: 'Hina Baig' }, { code: 'F7', n: 3, who: 'Komal Shahid' }]);

/* ---- AP: change guest Wi-Fi password ---- */
T(1, 'Wi-Fi & AP', v => {
  const ap = v.code + '-AP01', ip = H.net(v.code) + '.5';
  return {
    title: 'Change the guest Wi-Fi password', branch: H.where(v.code), priority: 'Low', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01',
    banner: 'Console session to ' + v.code + '-BOH-01.',
    body: 'The guest Wi-Fi password was posted on social media and neighbours are using it. The manager wants it changed to "' + v.key + '" (printed on the new table cards).',
    setup(env) { H.boh(env, v.code, 1); S.router(env, v.code); S.ap(env, v.code, 1); },
    evidence: [{ re: new RegExp('browse.*' + ip.replace(/\./g, '\\.') + '|ping\\s+' + ip.replace(/\./g, '\\.'), 'i'), note: ap + ' web admin is reachable at ' + ip + '.' }],
    chat: { open: 'Please change the guest Wi-Fi password. The new cards say ' + v.key + '.', topics: [{ q: 'Should the staff Wi-Fi password change too?', a: 'No! Only the guest one. Staff devices must keep working.', k: /staff/i }],
      verify: { ok: 'My phone connects with the new password, and the old one stopped working. Staff Wi-Fi is fine.', no: 'The old password still works, or the new one does not.' } },
    works: env => { const d = S.dev(env, ap), gst = d.ssids.find(s => s.name === 'KH-Guest'); return gst && gst.key === v.key && gst.sec !== 'Open'; },
    lasting: [{ ok: env => S.dev(env, ap).saved, msg: 'The AP change was applied but not saved. It will be lost when the AP restarts.' }],
    penalties: [{ test: env => S.dev(env, ap).ssids[0].key !== 'Staff#' + v.code + '-2026!', pts: 20, msg: 'Changed the staff Wi-Fi password: every staff device lost Wi-Fi.' }, { test: env => S.dev(env, ap).ssids.some(s => s.sec === 'Open'), pts: 20, msg: 'Left an open (no password) network.' }],
    causes: ['AP fault', 'The guest password leaked and needs to be changed', 'Router fault', 'ISP problem'], cause: 1,
    keywords: ['guest', 'ssid', 'password', 'passphrase', 'save'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'Open the Browser on the desktop and go to http://' + ip + '.', 'Sign in with admin and the vault password.', 'Wireless > KH-Guest > Passphrase: ' + v.key + '. Leave KH-Staff alone.', 'Click Save & apply, then ask the manager to test.'],
    lesson: 'Change only what was asked: the guest SSID. Staff Wi-Fi keys are separate so a leak of one does not affect the other. Always save/apply on the AP.',
    model: 'Changed KH-Guest passphrase on ' + ap + ' to the new card password, saved. Staff SSID unchanged.',
    solve: ['ping ' + ip, '@apset ' + ap + ' login K@rak-Net-2026!', '@apset ' + ap + ' ssid1.key ' + v.key, '@apset ' + ap + ' save', '?']
  };
}, [{ code: 'GUL', who: 'Usman Tariq', key: 'KarakChai-Dec26' }, { code: 'CLF', who: 'Zainab Malik', key: 'Clifton#Guest77' }]);

/* ---- AP: channel overlap ---- */
T(1, 'Wi-Fi & AP', v => {
  const net = H.net(v.code), a1 = v.code + '-AP01', a2 = v.code + '-AP02';
  return {
    title: 'Wi-Fi very slow in the dining area', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01',
    banner: 'Console session to ' + v.code + '-BOH-01.',
    body: 'Since the second AP was added, the tablets used by waiters keep dropping orders and the guest Wi-Fi is slow. Signal shows full bars.',
    setup(env) { H.boh(env, v.code, 1); S.router(env, v.code); const d1 = S.ap(env, v.code, 1), d2 = S.ap(env, v.code, 2); d1.radio.ch24 = v.ch1; d2.radio.ch24 = v.ch2;
      const sv = [{ ssid: v.nb, ch: 6, sig: -52 }, { ssid: 'PTCL-BB', ch: 6, sig: -70 }, { ssid: 'Nayatel-5G', ch: 11, sig: -81 }]; d1.survey = sv; d2.survey = sv; },
    evidence: [{ re: /browse/i, note: 'AP status: both APs and the neighbour "' + v.nb + '" are crowded on or around channel 6.' }],
    chat: { open: 'Wi-Fi shows full bars but the waiters\' tablets keep dropping orders.', topics: [{ q: 'Is it worse when the restaurant is busy?', a: 'Yes, worst at lunch and dinner.', k: /busy|worse|time/i }],
      verify: { ok: 'Tablets are smooth now. No dropped orders in 10 minutes!', no: 'Still dropping.' } },
    works: env => { const d1 = S.dev(env, a1), d2 = S.dev(env, a2); const ok = c => [1, 6, 11].includes(c); return ok(d1.radio.ch24) && ok(d2.radio.ch24) && d1.radio.ch24 !== d2.radio.ch24 && d1.radio.ch24 !== 6 && d2.radio.ch24 !== 6; },
    lasting: [{ ok: env => S.dev(env, a1).saved && S.dev(env, a2).saved, msg: 'The channel change was not saved on both APs, so it will be lost when they restart.' }],
    penalties: [{ test: env => env.actions.some(a => a.type === 'apcfg' && a.key === 'ch24' && ![1, 6, 11, 'Auto'].includes(+a.val || a.val)), pts: 10, msg: 'Used an overlapping 2.4 GHz channel (only 1, 6 and 11 do not overlap).' }],
    causes: ['Internet too slow', 'Both APs share a 2.4 GHz channel with a strong neighbour, so they interfere', 'Tablets faulty', 'DHCP'], cause: 1,
    keywords: ['channel', '1', '6', '11', '2.4', 'interference', 'overlap'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'Open the Browser, go to http://' + net + '.5 and sign in. Look at Status > Nearby networks.', 'In 2.4 GHz only channels 1, 6 and 11 do not overlap. A neighbour is strong on 6.', 'Set ' + a1 + ' to channel 1 and ' + a2 + ' to channel 11 (Wireless > Radio). Save each.', 'Ask the manager to watch the tablets for a few minutes.'],
    lesson: 'Full bars do not mean a clean channel. In 2.4 GHz use 1, 6 or 11, give neighbouring APs different channels, and avoid the strongest neighbour.',
    model: a1 + ' ch' + v.ch1 + ', ' + a2 + ' ch' + v.ch2 + ', neighbour ' + v.nb + ' strong on 6. Set ' + a1 + '=1, ' + a2 + '=11, saved both. Tablets stable.',
    solve: ['@apset ' + a1 + ' login K@rak-Net-2026!', '@apset ' + a1 + ' ch24 1', '@apset ' + a1 + ' save', '@apset ' + a2 + ' login K@rak-Net-2026!', '@apset ' + a2 + ' ch24 11', '@apset ' + a2 + ' save', '?']
  };
}, [{ code: 'DHA', who: 'Omar Farooq', ch1: 6, ch2: 6, nb: 'Cafe-Aroma-WiFi' }, { code: 'JT', who: 'Kamran Javed', ch1: 6, ch2: 7, nb: 'Bakers-Inn' }]);

/* ---- Remote Desktop to the user's laptop: office printer moved ---- */
T(1, 'Printers', v => {
  const net = H.net(v.code), pc = v.code + '-LT-' + v.sam.toUpperCase(), oldIp = net + '.65', newIp = net + '.61';
  return {
    title: 'Laptop prints nothing after the office printer was moved', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01',
    banner: 'Your workstation HQ-IT-01. ' + H.first(v.who) + '\'s laptop is ' + pc + '. Use Remote Desktop to get onto it.', docs: [{ kind: 'change', title: 'Monday (Facilities)', text: 'Office printer at ' + H.BR[v.code].n + ' moved to the new back room. New DHCP reservation ' + newIp + '.' }],
    body: H.first(v.who) + ' sends documents to "Office-Printer" from the laptop and nothing comes out. Colleagues whose PCs were set up this week print fine.',
    setup(env) {
      const m = S.userPC(env, v.sam, v.code); S.addHost(env, { ip: newIp, name: v.code + '-PRN-OFFICE2', ports: [9100, 80, 443] });
      const h = env.hosts[oldIp]; if (h) delete env.hosts[oldIp];
      m.pports['IP_' + oldIp] = { addr: oldIp }; const p = m.printers.find(x => x.name === 'Office-Printer'); p.port = 'IP_' + oldIp; p.jobs = [{ id: 12, doc: v.doc, status: 'Spooling', size: '212 KB' }];
      S.ev(m, 'System', { time: '05/12/2026 09:58:41', type: 'Warning', source: 'Microsoft-Windows-PrintService', id: 372, msg: 'The document ' + v.doc + ' could not be printed on Office-Printer. No response from ' + oldIp + ':9100.' });
    },
    evidence: [{ re: new RegExp('(mstsc|enter-pssession).*' + pc, 'i'), note: 'Connected to ' + H.first(v.who) + '\'s laptop ' + pc + '.' },
      { re: /get-printer\b(?!port|driver)/i, on: pc, note: 'Office-Printer is Offline with a document waiting.' }, { re: /get-printerport/i, on: pc, note: 'The laptop still prints to the old address ' + oldIp + '.' },
      { re: new RegExp('ping\\s+' + newIp.replace(/\./g, '\\.'), 'i'), note: 'The printer answers at its new address ' + newIp + '.' }],
    chat: { open: 'My laptop will not print to the office printer. Other people can print.', topics: [{ q: 'Can you leave the laptop switched on and connected? I will connect remotely.', a: 'Yes, it is on my desk and on the network.', k: /remote|connect|laptop|on/i }],
      verify: { ok: 'The test page came out, and my document too. Thank you!', no: env => S.did(env, 'testpage') ? 'Still nothing from the printer.' : 'I still have nothing. Did you print a test page from my laptop?' } },
    works: env => S.printerOk(env, env.machines[pc], 'Office-Printer'),
    causes: ['Printer out of toner', 'The laptop still uses the printer\'s old IP address port', 'User account locked', 'Driver crash'], cause: 1,
    keywords: ['port', newIp, 'test page', 'remote desktop', pc.toLowerCase()],
    hints: [g('Open Remote Desktop Connection and connect to ' + pc + '.', 'mstsc /v:' + pc), g('On the laptop open Printers & Scanners > Office-Printer. What port does it use?', 'Get-Printer; Get-PrinterPort'),
      g('Ports tab: add a Standard TCP/IP port ' + newIp + ' (if missing) and select it.', 'Set-Printer -Name Office-Printer -PortName IP_' + newIp), g('Click "Print test page" on the laptop, then ask the user.', 'rundll32 printui.dll,PrintUIEntry /k /n "Office-Printer"')],
    lesson: 'When a printer moves to a new IP address, every PC with a TCP/IP port pointing at the old one breaks. Remote Desktop to the user\'s own machine, fix the port, and print a test page from that machine to prove it.',
    model: 'Office-Printer moved to ' + newIp + '; ' + pc + ' still used port IP_' + oldIp + '. RDP to the laptop, switched the port to IP_' + newIp + ', printed a test page from the laptop. User confirmed.',
    solve: ['mstsc /v:' + pc, 'Get-Printer', 'Get-PrinterPort', 'ping ' + newIp, 'Set-Printer -Name Office-Printer -PortName IP_' + newIp, 'rundll32 printui.dll,PrintUIEntry /k /n "Office-Printer"', 'exit', '?']
  };
}, [{ code: 'GUL', sam: 'akhan', who: 'Ayesha Khan', role: 'Cashier', doc: 'Staff rota December.xlsx' }, { code: 'HQ', sam: 'niqbal', who: 'Nadia Iqbal', role: 'Finance Officer', doc: 'Supplier payments.pdf' }, { code: 'DHA', sam: 'ofarooq', who: 'Omar Farooq', role: 'Branch Manager', doc: 'Stock count.xlsx' }]);
})();
