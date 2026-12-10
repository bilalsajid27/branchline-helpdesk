/* Branchline Help Desk: L2 (intermediate) tickets. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g, ADUC = H.ADUC;

/* ---- 1. Branch server down: move tills to the secondary (pos.ini) ---- */
T(2, 'POS & FBR', v => {
  const net = H.net(v.code), pc = v.code + '-POS-02';
  return {
    title: 'All tills offline, card payments not working', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Branch Manager' }, start: pc,
    banner: 'Remote session to ' + pc + ' (till 2).',
    body: 'All tills at ' + H.BR[v.code].n + ' show OFFLINE since ' + v.at + '. Bills save locally but card payments and loyalty do not work. Customers are queuing.',
    setup(env) {
      H.srv(env, v.code, 1).up = false; H.srv(env, v.code, 2);
      const m = H.pos(env, v.code, 2); m.offlineQueue = 46;
      S.ev(m, 'Application', { time: '05/12/2026 ' + v.at + ':44', type: 'Error', source: 'KHPosAgent', id: 2201, msg: 'Lost connection to database server ' + net + '.10:1433. Switching to OFFLINE mode.' });
      H.noise(m);
    },
    evidence: [
      { re: /posctl\s+status/i, note: 'POS is OFFLINE, trying to reach ' + net + '.10:1433.' },
      { re: new RegExp('ping\\s+(' + net.replace(/\./g, '\\.') + '\\.10|' + v.code + '-srv01)', 'i'), note: v.code + '-SRV01 does not answer.' },
      { re: new RegExp('(ping|test-netconnection|tnc)\\s+(' + net.replace(/\./g, '\\.') + '\\.11|' + v.code + '-srv02)', 'i'), note: v.code + '-SRV02 answers. Test port 1433 to be sure SQL is listening.' },
      { re: /(type|cat|get-content|notepad).*pos\.ini/i, note: 'pos.ini has ServerIP=' + net + '.10. That is the setting to change.' },
      { re: new RegExp('(nslookup|resolve-dnsname)\\s+' + v.code + '-srv0|get-adcomputer.*' + v.code, 'i'), note: 'The branch has a second server, ' + v.code + '-SRV02 (' + net + '.11), the standby with a replica of the POS database.' }
    ],
    chat: { open: 'All tills are offline! Customers want to pay by card and we can\'t.', topics: [
      { q: 'Did you hear anything from the server cupboard?', a: 'The server was beeping and then went silent. No lights on it now.', k: /server|beep|cupboard/i },
      { q: 'Can you still take cash?', a: 'Yes, cash bills save on the till.', k: /cash/i },
      { q: 'Is there any other server or box in the cupboard?', a: 'Yes, there is a smaller box next to the big one. Its lights are green. The sticker on it says ' + v.code + '-SRV02.', k: /other|another|second|standby|backup|smaller|box/i }],
      verify: { ok: 'Till is ONLINE and card payment went through! I will do the other tills the same way with you.', no: env => S.ini(env.machines[pc].files[S.POSINI], 'ServerIP') === net + '.11' ? 'Still offline... does the POS program need a restart?' : 'Still offline.' } },
    works: env => S.posOnline(env, env.machines[pc]),
    causes: ['DNS failure', 'Primary branch server is down and tills still point to it', 'POS licence expired', 'Internet link down'], cause: 1,
    keywords: ['secondary', net + '.11', 'pos.ini', 'restart', 'failover'],
    hints: [g('Open the KH POS Console. What server is it trying to reach?', 'posctl status'), 'Ping the server the till uses. If it is dead, find out what other servers this branch has: Active Directory Users and Computers (Branches > the city > the branch > Servers), Get-ADComputer -Filter \'Name -like "' + v.code + '-SRV*"\', or Browser > Intranet > Servers & devices, or ask the manager what is in the server cupboard.',
      'Get the standby server\'s IP from DNS (nslookup ' + v.code + '-SRV02), then prove its database answers: Test-NetConnection <that IP> -Port 1433. A ping alone does not prove SQL is listening.',
      g('In the KH POS Console > Settings, change the database server to the standby\'s IP and save (or edit C:\\KH\\POS\\pos.ini in Notepad).', 'notepad C:\\KH\\POS\\pos.ini'),
      g('Restart the POS agent (POS Console button or Services).', 'Restart-Service KHPosAgent'), 'Ask the manager to test a card payment. Note the change must be reverted after SRV01 is repaired.'],
    lesson: 'Prove the secondary is really serving (port test, not just ping), change the client config, restart the service so it reloads, and record the change for the fail-back.',
    model: v.code + '-SRV01 down; tills offline. Confirmed SRV02 SQL on 1433. Changed ServerIP to ' + net + '.11 on ' + pc + ', restarted KHPosAgent; online, card payment tested. Repeat on other tills; revert after repair.',
    solve: ['posctl status', 'ping ' + net + '.10', '#2', 'nslookup ' + v.code + '-SRV02', 'Test-NetConnection ' + net + '.11 -Port 1433', '!' + S.POSINI + '|ServerIP=' + net + '.10|ServerIP=' + net + '.11', 'Restart-Service KHPosAgent', 'posctl status', '?']
  };
}, [{ code: 'SDR', who: 'Tariq Mehmood', at: '09:50', fault: 'failed power supply' }, { code: 'GUL', who: 'Usman Tariq', at: '12:10', fault: 'RAID controller failure' }, { code: 'CLF', who: 'Zainab Malik', at: '18:35', fault: 'water leak in the cupboard' }]);

/* ---- 2. Driver crash ---- */
T(2, 'Printers', v => {
  const pc = v.code + '-POS-01';
  return {
    title: 'Receipt printer driver keeps crashing the spooler', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: pc,
    banner: 'Remote session to ' + pc + '.',
    body: 'No receipts since opening. Restarting the till fixes it for one bill, then printing stops again.',
    setup(env) {
      const m = H.pos(env, v.code, 1); H.srv(env, v.code); env.badDrivers = ['ThermalPro TPX80 v2.1']; m.drivers = ['ThermalPro TPX80 v2.1', 'Microsoft Print To PDF'];
      m.printers[0].driver = 'ThermalPro TPX80 v2.1'; m.printers[0].jobs = [{ id: 14, doc: 'Receipt ' + v.code + '-01-55120', status: 'Spooling', size: '4.3 KB' }]; m.services.Spooler.status = 'Stopped';
      m.files[S.SPOOL + '\\FP00014.SPL'] = 'binary spool data'; m.files[S.SPOOL + '\\FP00014.SHD'] = 'shadow file'; m.crashes = 3;
      S.ev(m, 'System', { time: '05/12/2026 10:02:19', type: 'Error', source: 'Service Control Manager', id: 7031, msg: 'The Print Spooler service terminated unexpectedly. It has done this 3 time(s).' });
      S.ev(m, 'Application', { time: '05/12/2026 10:02:18', type: 'Error', source: 'Application Error', id: 1000, msg: 'Faulting application name: spoolsv.exe\nFaulting module name: TPX80UI.dll, version: 2.1.0.7\nException code: 0xc0000005' });
      S.ev(m, 'System', { time: '04/12/2026 21:14:40', type: 'Information', source: 'Microsoft-Windows-PrintService', id: 300, msg: 'Printer driver ThermalPro TPX80 v2.1 was added or updated. Files: TPX80UI.dll.' });
      H.noise(m);
    },
    evidence: [
      { re: /get-service|sc\s+query/i, note: 'The Print Spooler service is Stopped.' },
      { re: /get-(eventlog|winevent).*application/i, note: 'Event 1000: spoolsv.exe crashes in TPX80UI.dll 2.1.0.7 (the printer driver).' },
      { re: /get-(eventlog|winevent).*system/i, note: 'Event 300 last night: driver TPX80 v2.1 installed, right before the crashes.' },
      { re: /(dir|ls|get-childitem).*spool/i, note: 'A stuck job (FP00014) sits in the spool folder and crashes the spooler again on start.' }
    ],
    chat: { open: 'The receipt printer is not working since we opened. If I restart the till one bill prints, then it stops.', topics: [
      { q: 'Did anyone work on the till recently?', a: 'The printer company\'s technician came last night and installed an "update".', k: /anyone|recent|technician|update/i },
      { q: 'Can you print a bill now?', a: env => S.receipt(env, env.machines[pc], 'user').error ? 'Nothing. The screen says "Printer not available".' : 'It printed!', k: /print.*bill|print now/i }],
      verify: { ok: 'Printed three bills in a row. Stable!', no: 'Printer not available.' } },
    works: env => { const m = env.machines[pc]; return m.services.Spooler.status === 'Running' && m.printers[0].driver === 'ThermalPro TPX80 v3.4'; },
    lasting: [{ ok: env => env.machines[pc].services.Spooler.start === 'Automatic', msg: 'Print Spooler is not set to Automatic, so it will not come back after a restart.' }],
    penalties: [{ test: env => env.actions.filter(a => a.type === 'spoolercrash').length > 3, pts: 10, msg: 'Kept restarting a crashing service without finding the cause first.' }],
    causes: ['Out of paper', 'Faulty driver update (TPX80 v2.1) crashes the spooler; a stuck job re-triggers it', 'Printer IP changed', 'Windows Update removed the printer'], cause: 1,
    keywords: ['driver', 'spooler', 'v3.4', 'spool', 'crash'],
    hints: [g('Open Event Viewer > Application and System. What crashed, and in which module?', 'Get-EventLog -LogName Application -Newest 5'), g('Open File Explorer at C:\\Windows\\System32\\spool\\PRINTERS. With the spooler stopped, delete the stuck job files.', 'Remove-Item C:\\Windows\\System32\\spool\\PRINTERS\\*'),
      g('Start the Print Spooler in Services.', 'Start-Service Spooler'), g('Printer properties > Advanced: add/select driver "ThermalPro TPX80 v3.4".', 'Add-PrinterDriver -Name "ThermalPro TPX80 v3.4" then Set-Printer -Name Receipt-Front -DriverName "ThermalPro TPX80 v3.4"'), 'Test print, then ask the manager.'],
    lesson: 'When a service keeps crashing, read the Application log for the faulting module before restarting again. Spooler crashes are nearly always a printer driver. Clear stuck jobs while the spooler is stopped.',
    model: 'Spooler crashing in TPX80UI.dll v2.1 after vendor update. Cleared stuck job from spool folder, started spooler, switched Receipt-Front to TPX80 v3.4. Test prints OK.',
    solve: ['Get-EventLog -LogName Application -Newest 2', 'Remove-Item C:\\Windows\\System32\\spool\\PRINTERS\\*', 'Start-Service Spooler', 'Add-PrinterDriver -Name "ThermalPro TPX80 v3.4"', 'Set-Printer -Name Receipt-Front -DriverName "ThermalPro TPX80 v3.4"', 'posctl testprint', '?']
  };
}, [{ code: 'CLF', who: 'Zainab Malik' }, { code: 'DHA', who: 'Omar Farooq' }]);

/* ---- 3. FBR slip missing (generic driver + 58mm) ---- */
T(2, 'POS & FBR', v => {
  const pc = v.code + '-POS-01';
  return {
    title: 'Bills print half, FBR invoice slip missing', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: pc,
    banner: 'Remote session to ' + pc + '.',
    body: 'Bills come out cut off: the right side of prices is missing and the bottom part with the FBR invoice number and QR code does not print. A customer said the bill is not valid without the FBR slip.',
    setup(env) { const m = H.pos(env, v.code, 1); H.srv(env, v.code); m.drivers = ['Generic / Text Only', 'ThermalPro TPX80 v3.4', 'Microsoft Print To PDF']; m.printers[0].driver = 'Generic / Text Only'; m.printers[0].paper = '58mm Roll'; H.noise(m); },
    evidence: [{ re: /posctl\s+testprint/i, note: 'Test receipt is narrow and stops before the FBR section. No QR code.' }, { re: /get-printer\b(?!port|driver)/i, note: 'Receipt-Front uses "Generic / Text Only", which cannot print graphics like the QR code.' },
      { re: /get-printconfiguration/i, note: 'Paper size is 58mm Roll, but the printer has 80mm paper.' }, { re: /posctl\s+fiscal/i, note: 'The FBR bridge is issuing numbers, so this is a printing problem.' }],
    chat: { open: 'Bills come out half. Prices cut off and no FBR part with the QR at the bottom.', topics: [{ q: 'Since when?', a: 'Since the vendor reset the till last Friday.', k: /since|when/i }, { q: 'What width is the paper?', a: '80 mm rolls.', k: /paper|width/i }],
      verify: { ok: 'Full bill with FBR number and QR. Perfect.', no: env => env.machines[pc].printers[0].driver === 'Generic / Text Only' ? 'Still no QR and cut off.' : 'QR prints now but the right side is still cut.' } },
    solved: env => { const p = env.machines[pc].printers[0]; return p.driver === 'ThermalPro TPX80 v3.4' && p.paper === '80mm Roll'; },
    penalties: [{ test: env => S.did(env, 'stop', 'FbrFiscalBridge') || S.did(env, 'restart', 'FbrFiscalBridge'), pts: 10, msg: 'Restarted the FBR bridge even though it was working.' }],
    causes: ['FBR bridge not issuing numbers', 'Printer reinstalled with Generic / Text Only driver and 58mm paper, so the QR and full width cannot print', 'Paper running out', 'POS database offline'], cause: 1,
    keywords: ['driver', 'generic', '80mm', 'qr', 'paper'],
    hints: [g('Print a test from the KH POS Console and look at Printer output.', 'posctl testprint'), g('Check the FBR tab in the POS Console: are numbers issued?', 'posctl fiscal'),
      g('Printer properties > Advanced: change driver to ThermalPro TPX80 v3.4. Then Printing preferences: 80mm Roll.', 'Set-Printer -Name Receipt-Front -DriverName "ThermalPro TPX80 v3.4" and Set-PrintConfiguration -PrinterName Receipt-Front -PaperSize "80mm Roll"'), 'Test again and ask the manager.'],
    lesson: 'When a receipt lacks the FBR QR, check whether the number was issued (fiscal side) or just not printed (printer side). A text-only driver drops graphics; a wrong paper width cuts columns.',
    model: 'Receipt-Front reinstalled with Generic / Text Only and 58mm. FBR bridge OK. Set TPX80 v3.4 driver and 80mm paper; bills complete with FBR number and QR.',
    solve: ['posctl testprint', 'posctl fiscal', 'Set-Printer -Name Receipt-Front -DriverName "ThermalPro TPX80 v3.4"', 'Set-PrintConfiguration -PrinterName Receipt-Front -PaperSize "80mm Roll"', 'posctl testprint', '?']
  };
}, [{ code: 'F7', who: 'Sana Raza' }, { code: 'SDR', who: 'Tariq Mehmood' }]);

/* ---- 4. Computer in wrong container: GPO not applied ---- */
T(2, 'Active Directory', v => {
  const gpo = { Lahore: 'Branch-Lahore-Drives', Karachi: 'Branch-Karachi-Drives', Islamabad: 'Branch-North-Drives' }[H.city(v.code)];
  const target = S.ou('Workstations', v.code);
  return {
    title: 'New back office PC has no S: drive', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: v.role }, start: 'HQ-DC01',
    banner: 'Remote Desktop session to HQ-DC01.',
    body: 'The new back office PC ' + v.pc + ' does not get the S: shared drive that every other ' + H.city(v.code) + ' back office PC gets automatically.',
    setup(env) { H.boh(env, v.code, 1); const m = H.boh(env, v.code, 3, { name: v.pc, ou: 'CN=Computers,' + S.BASEDN }); env.ad.computers[v.pc.toLowerCase()].created = '04/12/2026 15:41:09'; H.noise(m); },
    evidence: [{ re: new RegExp('get-adcomputer\\s+.*' + v.pc, 'i'), note: v.pc + ' sits in the default Computers container, not in an OU.' }, { re: /get-gpo/i, note: gpo + ' is linked to the Workstations OU of each ' + H.city(v.code) + ' branch (Karak House > Branches > ' + H.city(v.code) + ' > ' + H.BR[v.code].n + ' > Workstations).' },
      { re: new RegExp('get-adcomputer\\s+.*' + v.code + '-BOH-01', 'i'), note: 'The working PC ' + v.code + '-BOH-01 is in the ' + H.city(v.code) + ' Workstations OU.' }, { re: /gpresult/i, on: v.pc, note: 'gpresult on the PC: ' + gpo + ' not applied.' }],
    chat: { open: 'The new PC is fast, but there is no S: drive. My old PC had it automatically.', topics: [{ q: 'Who set up this PC?', a: 'A contractor joined it to the domain yesterday.', k: /who|setup|contractor/i },
      { q: 'Please restart the PC now.', a: env => { const m = env.machines[v.pc]; const k = env.ad.computers[v.pc.toLowerCase()]; m.gpoApplied = S.gposFor(env, k.ou); return 'Restarted and logged in again.'; }, k: /restart|reboot/i }],
      verify: { ok: 'S: drive is there now. Thanks!', no: 'Still no S: drive.' } },
    solved: env => env.machines[v.pc].gpoApplied.includes(gpo),
    penalties: [{ test: env => env.actions.some(a => a.type === 'move' && a.target !== v.pc), pts: 20, msg: 'Moved a computer that was not part of this ticket.' }],
    causes: ['File server down', 'Computer object left in the default Computers container, so the branch GPO does not apply', 'User not in a group', 'Printer driver missing'], cause: 1,
    keywords: ['ou', 'computers', 'gpo', 'gpupdate', 'move', 'restart'],
    hints: [g('Open Group Policy Management: where is ' + gpo + ' linked?', 'Get-GPO -All'), g('In ' + ADUC + ' find ' + v.pc + '. Which container is it in? Compare with ' + v.code + '-BOH-01.', 'Get-ADComputer ' + v.pc),
      g('Right-click ' + v.pc + ' > Move... and choose Branches > ' + H.city(v.code) + ' > Workstations.', 'Move-ADObject ' + v.pc + ' -TargetPath "' + target + '"'), 'Ask the user to restart the PC (Chat) so it picks up the policy, or Enter-PSSession ' + v.pc + ' and run gpupdate /force.'],
    lesson: 'GPOs apply through the OU a computer sits in. New computers land in CN=Computers, where branch GPOs are not linked. Move the object, then refresh policy.',
    model: v.pc + ' joined into CN=Computers so ' + gpo + ' did not apply. Moved it to ' + H.city(v.code) + ' Workstations OU and restarted; GPO applied, S: mapped.',
    solve: ['Get-GPO -All', 'Get-ADComputer ' + v.pc, 'Move-ADObject ' + v.pc + ' -TargetPath "' + target + '"', '#1', '?']
  };
}, [{ code: 'GUL', pc: 'GUL-BOH-03', who: 'Faisal Qureshi', role: 'Branch Accountant' }, { code: 'DHA', pc: 'DHA-BOH-04', who: 'Mehwish Akram', role: 'Branch Accountant' }, { code: 'F7', pc: 'F7-BOH-03', who: 'Zeeshan Ali', role: 'Branch Accountant' }]);

/* ---- 5. Group membership + token refresh ---- */
T(2, 'Active Directory', v => ({
  title: v.title, branch: H.where(v.code), priority: 'Medium', reporter: { name: v.name, role: v.role }, start: 'HQ-DC01',
  banner: 'Remote Desktop session to HQ-DC01. ' + v.hr + ': ' + v.name + ' ' + v.change + ', approved by ' + v.boss + '.',
  body: v.name + ' ' + v.change + '. ERP module "' + v.module + '" says "Access denied: your role does not allow this module".',
  setup(env) { H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: v.role + ' - ' + H.BR[v.code].n, groups: v.start }); H.boh(env, v.code, 1, { user: v.sam }); env.flags.token = { [v.sam]: S.groupsOf(env, v.sam) }; },
  evidence: [{ re: new RegExp('erpadmin\\s+user\\s+' + v.sam, 'i'), note: 'ERP: "' + v.module + '" comes from AD group ' + v.group + '. Access DENIED.' },
    { re: new RegExp('get-adprincipalgroupmembership\\s+.*' + v.sam + '|get-aduser\\s+.*' + v.sam, 'i'), note: v.sam + ' is not a member of ' + v.group + '.' }, { re: new RegExp('get-adgroupmember\\s+.*' + v.group, 'i'), note: 'Others in the same role are in ' + v.group + '.' }],
  chat: { open: 'Hi! I need to use ' + v.module + ' in ERP but it says access denied.', topics: [{ q: 'Who approved your new role?', a: v.boss + '. HR sent it as ' + v.hr + '.', k: /approv|who|hr/i },
    { q: 'Please sign out of Windows completely and sign back in.', a: env => { env.flags.token[v.sam] = S.groupsOf(env, v.sam); return 'Signed out and back in. Opening ERP...'; }, k: /sign out|log ?off|relog|sign in|log out/i }],
    verify: { ok: v.module + ' opens now. Thank you!', no: env => S.groupsOf(env, v.sam).includes(v.group) ? 'Still access denied... do I need to sign out?' : 'Still access denied.' } },
  solved: env => (env.flags.token[v.sam] || []).includes(v.group),
  penalties: [{ test: env => env.actions.some(a => a.type === 'groupadd' && a.target === v.sam && /admin/i.test(a.group)), pts: 40, msg: 'Gave admin rights. Least privilege: only ' + v.group + ' was needed.' }],
  causes: ['ERP licence limit', 'User missing from the AD group that grants the module (and the sign-in token was old)', 'ERP account locked', 'Module disabled'], cause: 1,
  keywords: ['group', v.group.toLowerCase(), 'sign out', 'token', v.hr.toLowerCase()],
  hints: [g('Open KH ERP Admin > Users > ' + v.sam + ' to see which AD group the module needs.', 'erpadmin user ' + v.sam), g('In ' + ADUC + ' open ' + v.name + ' > Member Of.', 'Get-ADPrincipalGroupMembership ' + v.sam),
    g('Member Of > Add... > ' + v.group + ' (only this group).', 'Add-ADGroupMember ' + v.group + ' -Members ' + v.sam), 'Group changes need a new sign-in token: ask the user to sign out and in (Chat), then test.'],
  lesson: 'Access needs an approval on record and the smallest group that does the job. Windows builds groups into the sign-in token, so the user must sign out and in after a change.',
  model: v.hr + ' approved by ' + v.boss + '. Added ' + v.sam + ' to ' + v.group + ' only; user signed out/in; ' + v.module + ' works.',
  solve: ['erpadmin user ' + v.sam, 'Get-ADPrincipalGroupMembership ' + v.sam, 'Add-ADGroupMember ' + v.group + ' -Members ' + v.sam, '#1', '?']
}), [
  { sam: 'hbaig', name: 'Hina Baig', code: 'CLF', role: 'Shift Supervisor', change: 'was promoted from cashier to shift supervisor', boss: 'Zainab Malik', hr: 'HR-881', module: 'Daily Cash-Up', group: 'GG-ERP-CashUp', start: ['GG-Branch-Cashiers', 'GG-ERP-Users'], title: 'New shift supervisor cannot open Daily Cash-Up' },
  { sam: 'haslam', name: 'Hira Aslam', code: 'HQ', role: 'Finance Officer', change: 'joined head office finance this week', boss: 'Nadia Iqbal', hr: 'HR-925', module: 'Finance / GL', group: 'GG-HQ-Finance', start: ['GG-ERP-Users'], title: 'New finance officer cannot open the general ledger' },
  { sam: 'jakhtar', name: 'Junaid Akhtar', code: 'SDR', role: 'Acting Branch Manager', change: 'is acting branch manager while the manager is on Umrah leave', boss: 'Maryam Hussain', hr: 'HR-930', module: 'Purchase approvals', group: 'GG-Branch-Managers', start: ['GG-Branch-Cashiers', 'GG-ERP-Users'], title: 'Acting manager cannot approve purchase orders' }
]);

/* ---- 6. Stale hosts file entry ---- */
T(2, 'ERP', v => ({
  cat: v.cat, title: v.title, branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Accountant' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + '.', docs: [{ kind: 'change', title: v.chg + ' (last weekend)', text: v.host + ' moved from ' + v.old + ' to ' + v.nu + '. DNS record updated. Completed, no issues reported by other sites.' }],
  body: v.body,
  setup(env) {
    const m = H.boh(env, v.code, 1, { name: v.pc }); H.srv(env, v.code);
    if (v.host === 'hq-fs01') { S.setIp(env, env.machines['HQ-FS01'], v.nu); env.dns['hq-fs01.' + S.DOMAIN] = v.nu; }
    m.files[S.HOSTS] += '\n# added by vendor during 2024 install\n' + v.old + '    ' + v.host + '.karakhouse.local    ' + v.host + '\n';
    S.ev(m, 'Application', { time: '05/12/2026 09:12:40', type: 'Error', source: v.src, id: 501, msg: 'Connection to ' + v.host + '.karakhouse.local (' + v.old + ') failed: the server was not found or was not accessible.' });
    H.noise(m);
  },
  evidence: [{ re: new RegExp('ping\\s+' + v.host, 'i'), note: 'ping ' + v.host + ' goes to the OLD address ' + v.old + ' and times out.' }, { re: new RegExp('nslookup\\s+' + v.host, 'i'), note: 'DNS says ' + v.host + ' is ' + v.nu + '. Ping and DNS disagree, so something local overrides DNS.' },
    { re: /(type|cat|get-content|notepad).*hosts/i, note: 'The hosts file has an old entry: ' + v.old + ' ' + v.host + '.' }],
  chat: { open: v.open, topics: [{ q: 'Has anything been installed specially on this PC?', a: 'This is the original PC; the vendor set it up first in 2024.', k: /install|special|vendor/i }, { q: 'Do email and internet work?', a: 'Yes, fine.', k: /email|internet/i }],
    verify: { ok: 'Working again! Thank you.', no: 'Same error.' } },
  solved: env => { const r = S.resolve(env, env.machines[v.pc], v.host); return r.ok && r.ip === v.nu; },
  penalties: [{ test: env => env.actions.some(a => a.type === 'dns' && a.target === v.pc), pts: 10, msg: 'Changed DNS server settings. DNS was right; the hosts file was the problem.' }],
  causes: ['Server down', 'A stale hosts file entry pins the name to the old IP, overriding DNS', 'Wrong DNS server', 'Firewall'], cause: 1,
  keywords: ['hosts', v.old, v.nu, 'nslookup', 'flushdns'],
  hints: ['In PowerShell compare: ping ' + v.host + ' and nslookup ' + v.host + '. Do they give the same IP?', 'ping uses the hosts file first; nslookup asks DNS directly. Look at C:\\Windows\\System32\\drivers\\etc\\hosts (File Explorer or type).',
    g('Open the hosts file in Notepad, delete the ' + v.host + ' line, save.', 'notepad C:\\Windows\\System32\\drivers\\etc\\hosts'), 'Run ipconfig /flushdns, ping again, and ask the user.'],
  lesson: 'If ping and nslookup disagree, check the hosts file. Windows reads it before DNS; nslookup ignores it. Old entries cause "only this PC" problems after migrations.',
  model: 'After ' + v.chg + ' only ' + v.pc + ' failed. nslookup gave ' + v.nu + ' but ping used ' + v.old + ' from an old hosts entry. Removed it, flushed DNS. Working.',
  solve: ['ping ' + v.host, 'nslookup ' + v.host, 'type C:\\Windows\\System32\\drivers\\etc\\hosts', '!' + S.HOSTS + '|' + v.old + '    ' + v.host + '.karakhouse.local    ' + v.host + '|', 'ipconfig /flushdns', '?']
}), [
  { cat: 'ERP', code: 'GUL', pc: 'GUL-BOH-01', who: 'Faisal Qureshi', host: 'erpdb', old: '10.0.0.40', nu: '10.0.0.45', chg: 'CHG-310', src: 'KHErp', title: 'ERP cannot connect after the database migration',
    body: 'Since Monday the ERP client says "Cannot connect to database server erpdb.karakhouse.local". Other branches work. Only this PC has the problem.', open: 'ERP says it can\'t connect to the database server since Monday.' },
  { cat: 'Networking', code: 'DHA', pc: 'DHA-BOH-02', who: 'Mehwish Akram', host: 'hq-fs01', old: '10.0.0.19', nu: '10.0.0.20', chg: 'CHG-322', src: 'Microsoft-Windows-SMBClient', title: 'S: drive red X after file server move',
    body: 'After the file server move, the S: drive on DHA-BOH-02 shows a red X. Other PCs at DHA are fine.', open: 'My S: drive has a red cross since the weekend. The other PC is fine.' }
]);

/* ---- 7. Phishing report ---- */
T(2, 'Cybersecurity', v => ({
  title: 'Phishing email: ' + v.lure, branch: 'All branches', priority: 'High', reporter: { name: v.rep, role: 'Branch Manager' }, start: 'HQ-IT-01',
  banner: 'Your workstation HQ-IT-01. KH Mail Admin is on the desktop.',
  body: v.rep + ' forwarded a suspicious email: "' + v.subject + '". They did not click. Others probably received it too.',
  setup(env) {
    const all = ['zmalik', 'ofarooq', 'sraza', 'tmehmood', 'kjaved', 'mhussain', 'niqbal', 'fqureshi', 'ranwar', 'hbaig', 'akhan', 'utariq', 'hsiddiqui', 'it.tech'];
    env.mail.messages = [
      { id: 20, time: '05/12/2026 08:02', from: 'hr@karakhouse.example', subject: 'December duty roster', to: all.slice(0, 7), spf: 'pass', dkim: 'pass', dmarc: 'pass', origin: 'mail.karakhouse.example', body: 'Please find attached the December roster...', links: [] },
      { id: 21, time: '05/12/2026 09:41', from: v.from, replyTo: v.reply, returnPath: 'bounce@mailer-x77.ru', subject: v.subject, to: all, spf: 'fail', dkim: 'none', dmarc: 'fail', origin: v.origin, body: v.text, links: [v.link], clicks: [] },
      { id: 22, time: '05/12/2026 10:05', from: 'it-helpdesk@karakhouse.example', subject: 'Reminder: never share passwords by email', to: all, spf: 'pass', dkim: 'pass', dmarc: 'pass', origin: 'mail.karakhouse.example', body: 'A reminder from IT...', links: [] }];
  },
  evidence: [{ re: /get-mailmessage/i, note: 'Message 21 from ' + v.domain + ' is in the mailbox.' }, { re: /get-mailheader\s+.*21/i, note: 'Headers of 21: SPF fail, DMARC fail, Reply-To mismatch. Phishing.' }, { re: /get-messagetrace\s+.*21/i, note: 'Message 21 reached 14 mailboxes; no link clicks recorded.' }],
  chat: { open: 'Hi IT, I got a strange email: "' + v.subject + '". I did NOT click.', topics: [{ q: 'Thank you. Did you reply or open any attachment?', a: 'No, nothing. I only forwarded it.', k: /reply|attach|click/i }, { q: 'What made it look suspicious?', a: v.why, k: /suspicious|why/i }],
    verify: { ok: 'It\'s gone from my inbox and others\' too. Thanks for acting fast!', no: 'It is still in my inbox.' } },
  solved: env => !env.mail.messages.some(m => m.id === 21) && env.mail.blocked.includes(v.domain),
  penalties: [{ test: env => S.did(env, 'purge', '20') || S.did(env, 'purge', '22'), pts: 20, msg: 'Purged a legitimate company email.' }],
  causes: ['Real message sent to the wrong address', 'Phishing from a lookalike domain (SPF/DMARC fail) delivered to 14 mailboxes', 'Malware on the reporter\'s PC', 'Internal mail misconfigured'], cause: 1,
  keywords: ['phishing', 'spf', 'dmarc', 'purge', 'block', v.domain],
  hints: [g('Open KH Mail Admin > Messages and look at ' + H.first(v.rep) + '\'s mailbox.', 'Get-MailMessage -Mailbox ' + v.repSam), g('Open message 21 > Headers. Check SPF/DMARC and Reply-To.', 'Get-MailHeader -Id 21'),
    g('Message trace: who else got it, did anyone click?', 'Get-MessageTrace -Id 21'), g('Purge from all mailboxes, then add ' + v.domain + ' to Blocked senders.', 'Remove-MailMessage -Id 21 -AllMailboxes and New-BlockedSender -Domain ' + v.domain)],
  lesson: 'For a reported phish: confirm with headers, find every recipient, check for clicks, purge all copies, block the sender and thank the reporter.',
  model: 'Reported phish "' + v.subject + '" from ' + v.domain + ' (SPF/DMARC fail). Delivered to 14 mailboxes, no clicks. Purged all copies, blocked ' + v.domain + '. Thanked reporter.',
  solve: ['Get-MailMessage -Mailbox ' + v.repSam, 'Get-MailHeader -Id 21', 'Get-MessageTrace -Id 21', 'Remove-MailMessage -Id 21 -AllMailboxes', 'New-BlockedSender -Domain ' + v.domain, '?']
}), [
  { rep: 'Zainab Malik', repSam: 'zmalik', lure: 'fake FBR tax refund', subject: 'FBR Notice: Income tax refund of Rs 48,750 pending - verify NTN within 24 hours', from: '"FBR Refunds" <refunds@fbr-gov-pk.info>', reply: 'support.fbr.refund@gmail-secure.net', domain: 'fbr-gov-pk.info', origin: '45.137.21.9', link: 'http://fbr-gov-pk.info/refund/verify', text: 'Dear taxpayer, verify your NTN and company login to release your refund...', why: 'FBR doesn\'t email like that, and the address is fbr-gov-pk.info, not fbr.gov.pk.' },
  { rep: 'Tariq Mehmood', repSam: 'tmehmood', lure: 'fake JazzCash staff bonus', subject: 'Karak House Eid bonus Rs 25,000 - claim in JazzCash today', from: '"KH Rewards" <bonus@jazzcash-rewards.info>', reply: 'kh.bonus.desk@outlook-mail.net', domain: 'jazzcash-rewards.info', origin: '185.81.157.22', link: 'http://jazzcash-rewards.info/claim', text: 'Enter your mobile number, CNIC and MPIN to receive your bonus...', why: 'It asked for my MPIN. JazzCash never asks for that, and HR pays bonuses in salary.' },
  { rep: 'Kamran Javed', repSam: 'kjaved', lure: 'fake "mailbox full" warning', subject: 'Microsoft 365: Your mailbox is 99% full - verify to avoid deletion', from: '"Microsoft 365" <no-reply@m365-support-alerts.com>', reply: 'helpdesk@m365-support-alerts.com', domain: 'm365-support-alerts.com', origin: '102.165.48.71', link: 'https://m365-support-alerts.com/verify', text: 'Your mailbox will be deleted in 12 hours. Sign in to keep your messages...', why: 'Our IT never sends those, and the link went to a strange site when I hovered.' }
]);

/* ---- 8. DNS manually set to public ---- */
T(2, 'Networking', v => ({
  title: 'Internet works but ERP and shared drive do not', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Manager' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + '.', body: H.first(v.who) + ' can browse websites but ERP says server not found and S: shows a red X. ' + v.story,
  setup(env) {
    const m = H.boh(env, v.code, 1, { name: v.pc }); H.srv(env, v.code); m.dns = v.dns.slice(); m.dnsManual = true;
    S.ev(m, 'System', { time: '05/12/2026 08:41:12', type: 'Warning', source: 'Microsoft-Windows-DNS-Client', id: 1014, msg: 'Name resolution for the name hq-fs01.karakhouse.local timed out after none of the configured DNS servers responded.' });
    S.ev(m, 'System', { time: '05/12/2026 08:40:57', type: 'Error', source: 'NETLOGON', id: 5719, msg: 'This computer was not able to set up a secure session with a domain controller in domain KARAKHOUSE.' });
    H.noise(m);
  },
  evidence: [{ re: /ipconfig\s+\/all|get-dnsclientserveraddress|netsh.*show/i, note: 'DNS servers are ' + v.dns.join(', ') + ' (public DNS), set manually.' }, { re: /nslookup\s+(hq-|erpdb)/i, note: 'Public DNS cannot find internal karakhouse.local names.' }, { re: /ping\s+10\.0\.0\./i, note: 'Internal servers answer by IP, so the network path is fine. Only names fail.' }],
  chat: { open: 'Internet is fine but ERP can\'t find the server and my S: drive has a red cross.', topics: [{ q: 'Did anyone change settings on this PC?', a: v.who2, k: /change|anyone|settings/i }],
    verify: { ok: 'ERP and S: are back. Thanks!', no: 'ERP still says server not found.' } },
  works: env => S.resolve(env, env.machines[v.pc], 'hq-fs01').ok && S.resolve(env, env.machines[v.pc], 'erpdb').ok,
  lasting: [{ ok: env => env.machines[v.pc].dns.every(d => !v.dns.includes(d)), msg: 'The wrong DNS server is still configured on the adapter, so name lookups can fail again.' }],
  penalties: [{ test: env => S.did(env, 'edit', S.HOSTS), pts: 10, msg: 'Patched the hosts file instead of fixing DNS.' }],
  causes: ['WAN link down', 'DNS servers manually set to public DNS, which cannot resolve internal names', 'ERP server down', 'Stale hosts entry'], cause: 1,
  keywords: ['dns', v.dns[0], 'automatic', 'internal', '10.0.0.10'],
  hints: [g('Open Network Connections > Ethernet > Details. Which DNS servers are listed?', 'ipconfig /all'), 'Prove it: nslookup hq-fs01 fails but ping 10.0.0.20 works.',
    g('Ethernet > Properties > IPv4 > "Obtain DNS server address automatically".', 'netsh interface ip set dns "Ethernet" dhcp'), 'Test nslookup hq-fs01 again and ask the user.'],
  lesson: 'Domain PCs must use the domain\'s DNS servers. Public DNS knows nothing about internal names. "Internet works but internal does not" usually means DNS.',
  model: 'DNS on ' + v.pc + ' manually set to ' + v.dns.join('/') + '; internal names failed (1014, 5719). Reset DNS to automatic (10.0.0.10/11). ERP and S: restored.',
  solve: ['ipconfig /all', 'nslookup hq-fs01', 'ping 10.0.0.20', 'netsh interface ip set dns "Ethernet" dhcp', '?']
}), [
  { code: 'DHA', pc: 'DHA-BOH-01', who: 'Omar Farooq', dns: ['8.8.8.8', '8.8.4.4'], story: 'A relative "helped speed up the internet" on this PC over the weekend.', who2: 'My cousin changed "the DNS" to Google to make it faster.' },
  { code: 'JT', pc: 'JT-BOH-01', who: 'Kamran Javed', dns: ['1.1.1.1'], story: 'A YouTube video on "faster internet" was followed yesterday.', who2: 'I followed a video that said to put 1.1.1.1 in the network settings.' }
]);

/* ---- 9. Repeated lockout from saved credentials ---- */
T(2, 'Active Directory', v => ({
  title: 'Manager keeps getting locked out every few minutes', branch: H.where(v.code), priority: 'High', reporter: { name: v.name, role: 'Branch Manager' }, start: 'HQ-DC01',
  banner: 'Remote Desktop session to HQ-DC01. Previous ticket: ' + v.sam + ' unlocked twice yesterday.',
  body: H.first(v.name) + ' changed their password yesterday. Since then the account locks every 15 to 20 minutes, even when not typing anything.',
  setup(env) {
    const u = env.ad.users[v.sam]; u.locked = true; u.bad = 5; u.lastBad = '05/12/2026 10:21'; u.pwdLast = '04/12/2026 17:02'; u.pwd = 'Margalla#2026';
    H.lockEvents(env, v.sam, v.src, 3, '05/12/2026 10:03'); H.lockEvents(env, v.sam, v.src, 5, '05/12/2026 10:21');
    H.boh(env, v.code, 1, { user: v.sam }); const m = H.boh(env, v.code, 2, { name: v.src }); H.srv(env, v.code);
    m.creds = [{ target: 'Domain:target=' + v.code + '-SRV01', type: 'Domain Password', user: 'KARAKHOUSE\\' + v.sam, note: 'Saved for the ' + v.share + ' drive mapping (old password)' }];
    S.ev(m, 'System', { time: '05/12/2026 10:21:40', type: 'Warning', source: 'Microsoft-Windows-SMBClient', id: 31010, msg: 'The SMB client failed to connect to \\\\' + v.code + '-SRV01\\' + v.share + ' using stored credentials for KARAKHOUSE\\' + v.sam + '. Logon failure: bad password. Retrying in 15 minutes.' });
    env.flags.relockCount = 0;
  },
  tick(env) {
    const u = env.ad.users[v.sam], m = env.machines[v.src];
    if (!u.locked && m.creds.length) { env.flags.relockCount++; if (env.flags.relockCount >= 3) { u.locked = true; u.bad = 5; env.flags.relockCount = 0; H.lockEvents(env, v.sam, v.src, 2, '05/12/2026 10:4' + (env.tick % 10)); env.flags.relocked = (env.flags.relocked || 0) + 1; } }
  },
  evidence: [{ re: /get-(eventlog|winevent).*security/i, on: 'HQ-DC01', note: 'DC event 4740 every 15-20 min: Caller Computer Name ' + v.src + ', not the user\'s own PC.' },
    { re: new RegExp('(enter-pssession|mstsc|rdp).*' + v.src, 'i'), note: 'Connected to ' + v.src + ', the source of the bad passwords.' }, { re: /cmdkey\s+\/list/i, on: v.src, note: v.src + ' has a saved credential with the OLD password.' }],
  chat: { open: 'I\'m locked out again! I changed my password yesterday and now it keeps locking.', topics: [{ q: 'Do you use any other computer in the branch?', a: 'Sometimes ' + v.src + '. I mapped the ' + v.share + ' folder there with my login so the store keeper could use it.', k: /other|computer|pc|device/i },
    { q: 'Are you typing the new password correctly?', a: 'Yes! And it locks even when I\'m not at my desk.', k: /typing|correct/i }],
    verify: { ok: 'Logged in for a while now, no lockout. Fixed!', no: env => env.ad.users[v.sam].locked ? 'Locked out again!' : 'Works now, but last time it locked again after a few minutes...' } },
  solved: env => !env.ad.users[v.sam].locked && env.machines[v.src].creds.length === 0,
  penalties: [{ test: env => S.did(env, 'pwreset', v.sam), pts: 15, msg: 'Reset the password again. The source was an old saved credential.' }, { test: env => (env.flags.relocked || 0) >= 2, pts: 10, msg: 'Unlocked repeatedly without finding the source.' }],
  causes: ['Brute-force attack', 'A saved credential with the old password on another PC keeps retrying and locking the account', 'User typing wrong', 'Password policy misconfigured'], cause: 1,
  keywords: ['4740', v.src.toLowerCase(), 'credential', 'old password', 'caller'],
  hints: [g('Event Viewer > Security on this DC: look at event 4740. Which Caller Computer Name?', 'Get-EventLog -LogName Security -Newest 10'),
    g('Connect to ' + v.src + ' (Remote Desktop Connection) and open Credential Manager.', 'Enter-PSSession ' + v.src + ' then cmdkey /list'),
    g('Remove the saved credential for ' + v.code + '-SRV01.', 'cmdkey /delete:' + v.code + '-SRV01'), g('Back on the DC, unlock the account and confirm it stays unlocked.', 'Unlock-ADAccount ' + v.sam)],
  lesson: 'Repeated lockouts after a password change come from something still using the old password. Event 4740 names the caller computer. Remove the source first, then unlock.',
  model: v.sam + ' locking every 15-20 min. 4740 caller = ' + v.src + '; saved credential with old password for ' + v.share + '. Deleted it, unlocked, no further lockouts.',
  solve: ['Get-EventLog -LogName Security -Newest 2', 'Enter-PSSession ' + v.src, 'cmdkey /list', 'cmdkey /delete:' + v.code + '-SRV01', 'exit', 'Unlock-ADAccount ' + v.sam, 'hostname', 'hostname', 'hostname', '?']
}), [{ code: 'F7', sam: 'sraza', name: 'Sana Raza', src: 'F7-BOH-02', share: 'Stock' }, { code: 'JT', sam: 'kjaved', name: 'Kamran Javed', src: 'JT-BOH-02', share: 'Invoices' }, { code: 'CLF', sam: 'zmalik', name: 'Zainab Malik', src: 'CLF-BOH-02', share: 'Rosters' }]);

/* ---- 10. Wrong default gateway on static IP ---- */
T(2, 'Networking', v => {
  const net = H.net(v.code);
  return {
    title: 'New PC reaches the branch but not head office', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: v.role }, start: v.pc,
    banner: 'Remote session to ' + v.pc + ' (via the branch console box).',
    body: v.pc + ' can print to the branch printer and open the branch server, but ERP, email, internet and the S: drive (head office) all fail.',
    setup(env) { const m = H.boh(env, v.code, 4, { name: v.pc, ip: net + '.' + v.ip, dhcp: false }); m.gw = net + '.254'; m.dns = ['10.0.0.10', '10.0.0.11']; H.srv(env, v.code); S.addHost(env, { ip: net + '.60', name: v.code + '-PRN-RCPT', ports: [9100] }); H.noise(m); },
    evidence: [{ re: /ipconfig/i, note: 'Static IP ' + net + '.' + v.ip + ' with default gateway ' + net + '.254, but the branch router is ' + net + '.1.' }, { re: new RegExp('ping\\s+' + net.replace(/\./g, '\\.') + '\\.(10|1)\\b', 'i'), note: 'Local devices answer. Only traffic leaving the branch fails.' },
      { re: /tracert|ping\s+10\.0\.0\./i, note: 'Traffic to head office dies at the first hop: the gateway is wrong.' }],
    chat: { open: 'The new PC prints fine but nothing from head office works.', topics: [{ q: 'Who set up the network on this PC?', a: 'The vendor typed the settings from a sheet. It might be the old router\'s sheet.', k: /who|vendor|setup/i }],
      verify: { ok: 'ERP, email and S: all work now!', no: 'Still nothing from head office.' } },
    solved: env => { const m = env.machines[v.pc]; return S.reach(env, m, '10.0.0.10').ok; },
    penalties: [{ test: env => S.did(env, 'ipconflict'), pts: 20, msg: 'Assigned an IP that another device already uses (address conflict).' }],
    causes: ['DNS wrong', 'Static IP configured with the wrong default gateway (' + net + '.254 instead of ' + net + '.1)', 'WAN down', 'Firewall'], cause: 1,
    keywords: ['gateway', net + '.1', 'static', '.254'],
    hints: [g('Network Connections > Ethernet > Details. Note the IP and default gateway.', 'ipconfig'), 'ping ' + net + '.1 (the router) and tracert 10.0.0.10. Which gateway should it use?',
      g('Ethernet > Properties > IPv4: keep IP ' + net + '.' + v.ip + ', mask 255.255.255.0, set gateway ' + net + '.1.', 'netsh interface ip set address "Ethernet" static ' + net + '.' + v.ip + ' 255.255.255.0 ' + net + '.1'), 'Ping 10.0.0.10 and ask the user to test.'],
    lesson: 'Devices on the same subnet talk directly; everything else goes through the default gateway. A wrong gateway breaks only off-site traffic, which makes it look like a WAN or server problem.',
    model: v.pc + ' static IP had gateway ' + net + '.254 (nonexistent). Set gateway ' + net + '.1; head office services reachable.',
    solve: ['ipconfig', 'ping ' + net + '.1', 'tracert 10.0.0.10', 'netsh interface ip set address "Ethernet" static ' + net + '.' + v.ip + ' 255.255.255.0 ' + net + '.1', 'ping 10.0.0.10', '?']
  };
}, [{ code: 'DHA', pc: 'DHA-BOH-03', ip: 40, who: 'Mehwish Akram', role: 'Branch Accountant' }, { code: 'SDR', pc: 'SDR-BOH-02', ip: 41, who: 'Tariq Mehmood', role: 'Branch Manager' }, { code: 'GUL', pc: 'GUL-BOH-04', ip: 44, who: 'Hamza Siddiqui', role: 'Kitchen Lead' }]);

/* ---- 11. Stale DNS record on the DC ---- */
T(2, 'Networking', v => ({
  title: v.title, branch: 'All branches', priority: 'Critical', reporter: { name: v.who, role: v.role }, start: 'HQ-DC01',
  banner: 'Remote Desktop session to HQ-DC01.', docs: [{ kind: 'change', title: v.chg + ' (last night)', text: v.host + ' moved to a new server at ' + v.nu + '.' }],
  body: 'Every branch reports ' + v.sym + ' since this morning. The server team says the new server is up at ' + v.nu + '.',
  setup(env) { if (v.make) v.make(env); env.dns[v.host + '.' + S.DOMAIN] = v.old; },
  evidence: [{ re: new RegExp('nslookup\\s+' + v.host + '|get-dnsserverresourcerecord', 'i'), note: 'DNS still has ' + v.host + ' -> ' + v.old + ' (the old server).' }, { re: new RegExp('ping\\s+' + v.nu.replace(/\./g, '\\.'), 'i'), note: 'The new server ' + v.nu + ' answers.' }],
  chat: { open: v.open, topics: [{ q: 'Is it all users or only some?', a: 'All branches, everyone.', k: /all|some|who/i }], verify: { ok: 'It works now everywhere I checked.', no: 'Still failing.' } },
  solved: env => env.dns[v.host + '.' + S.DOMAIN] === v.nu,
  causes: ['Server down', 'The DNS A record still points to the old server after the migration', 'Hosts files', 'Firewall'], cause: 1,
  keywords: ['dns', 'record', v.host, v.nu],
  hints: [g('In PowerShell: nslookup ' + v.host + '. Which IP does DNS return?', 'nslookup ' + v.host), g('Open DNS Manager > Forward Lookup Zones > karakhouse.local and find ' + v.host + '.', 'Get-DnsServerResourceRecord -ZoneName karakhouse.local -Name ' + v.host),
    g('Edit the record (Properties) and set IP ' + v.nu + '.', 'Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name ' + v.host + ' -RRType A -Force then Add-DnsServerResourceRecordA -ZoneName karakhouse.local -Name ' + v.host + ' -IPv4Address ' + v.nu), 'Clients may need ipconfig /flushdns. Ask the user to test.'],
  lesson: 'Migrations often forget DNS. One wrong A record breaks every client at once. Check what DNS returns before blaming the server.',
  model: v.chg + ' moved ' + v.host + ' to ' + v.nu + ' but the A record still pointed to ' + v.old + '. Updated the record on HQ-DC01; clients resolve correctly.',
  solve: ['nslookup ' + v.host, 'Get-DnsServerResourceRecord -ZoneName karakhouse.local -Name ' + v.host, 'Remove-DnsServerResourceRecord -ZoneName karakhouse.local -Name ' + v.host + ' -RRType A -Force', 'Add-DnsServerResourceRecordA -ZoneName karakhouse.local -Name ' + v.host + ' -IPv4Address ' + v.nu, '?']
}), [
  { host: 'erpdb', old: '10.0.0.40', nu: '10.0.0.45', chg: 'CHG-340', who: 'Nadia Iqbal', role: 'Finance Officer', title: 'ERP down at every branch after migration', sym: '"Cannot connect to database server erpdb"', open: 'ERP is down for everyone! It says it can\'t find the database server.' },
  { host: 'reports', old: '10.0.0.30', nu: '10.0.0.31', chg: 'CHG-344', who: 'Maryam Hussain', role: 'Area Manager', title: 'Sales reports portal not loading anywhere', sym: 'the reports portal times out', open: 'The reports website just spins for everyone.', make: env => S.addMachine(env, { name: 'HQ-APP02', ip: '10.0.0.31', role: 'server', os: 'Windows Server 2022 Standard', dhcp: false, ou: S.ou('Servers', 'HQ'), ports: [80, 443, 445, 3389, 5985] }) }
]);

/* ---- 12. Contractor account expired ---- */
T(2, 'Active Directory', v => ({
  title: 'Seasonal staff account expired, contract extended', branch: H.where(v.code), priority: 'Medium', reporter: { name: v.name, role: v.role }, start: 'HQ-DC01',
  banner: 'Remote Desktop session to HQ-DC01. ' + v.hr + ': contract for ' + v.name + ' extended to ' + v.until + '.',
  body: v.name + ' cannot sign in: "Your account has expired. Please contact your system administrator." HR has extended the contract.',
  setup(env) { const u = H.user(env, { sam: v.sam, name: v.name, city: H.city(v.code), title: v.role + ' (contract) - ' + H.BR[v.code].n, groups: ['GG-Branch-Cashiers'] }); u.expires = '30/11/2026'; u.expired = true; },
  evidence: [{ re: new RegExp('get-aduser\\s+.*' + v.sam, 'i'), note: v.sam + ': AccountExpirationDate 30/11/2026 (expired). Password and lockout are fine.' }],
  chat: { open: 'My login says my account has expired. HR said my contract was extended!', topics: [{ q: 'Do you have the HR reference?', a: v.hr + ', extended to ' + v.until + '.', k: /hr|reference/i }], verify: { ok: 'I\'m in, thanks!', no: 'Still says expired.' } },
  solved: env => !env.ad.users[v.sam].expired && env.ad.users[v.sam].expires !== '',
  penalties: [{ test: env => env.ad.users[v.sam].expires === '' && S.did(env, 'expiry', v.sam), pts: 15, msg: 'Removed the end date. Contract staff should keep an expiry that matches the contract.' }, { test: env => S.did(env, 'pwreset', v.sam), pts: 10, msg: 'Reset a password that was not the problem.' }],
  causes: ['Password expired', 'Account expiry date passed at contract end; HR has extended it', 'Account locked', 'Account disabled'], cause: 1,
  keywords: ['expir', v.until, v.hr.toLowerCase(), 'contract'],
  hints: [g('In ' + ADUC + ' open ' + v.name + ' > Account tab. Look at "Account expires".', 'Get-ADUser ' + v.sam + ' -Properties *'), 'Password expiry and account expiry are different. This is account expiry.',
    g('Set "Account expires: End of" ' + v.until + ' (not Never: contract staff keep an end date).', 'Set-ADAccountExpiration ' + v.sam + ' -DateTime "' + v.until + '"'), 'Ask the user to sign in.'],
  lesson: 'Account expiry ends access on a date regardless of the password. For contract staff, keep an end date that matches the contract rather than "Never".',
  model: v.sam + ' account expired 30/11/2026. Per ' + v.hr + ' set expiry to ' + v.until + '. User signed in.',
  solve: ['Get-ADUser ' + v.sam + ' -Properties *', 'Set-ADAccountExpiration ' + v.sam + ' -DateTime "' + v.until + '"', '?']
}), [{ sam: 'nanjum', name: 'Naveed Anjum', code: 'JT', role: 'Cashier', hr: 'HR-933', until: '31/03/2027' }, { sam: 'srafiq', name: 'Saima Rafiq', code: 'F7', role: 'Kitchen Helper', hr: 'HR-936', until: '28/02/2027' }]);

/* ---- 13. Router: primary WAN down, fail over to 4G ---- */
T(2, 'Router & Switch', v => {
  const net = H.net(v.code);
  return {
    title: 'Branch lost head office: fibre cut, switch to 4G backup', branch: H.where(v.code), priority: 'Critical', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01',
    banner: 'Remote session to ' + v.code + '-BOH-01 (branch PC, via console box).',
    body: 'Since ' + v.at + ' the branch cannot reach head office or the internet: card payments, ERP, email and FBR uploads all fail. The local tills still work offline. PTCL says a fibre was cut in the area.',
    setup(env) {
      const r = S.router(env, v.code); r.ifs['Gi0/0'].link = false;
      r.log.unshift('*Dec  5 ' + v.at + ':12: %LINK-3-UPDOWN: Interface Gi0/0, changed state to down', '*Dec  5 ' + v.at + ':12: %LINEPROTO-5-UPDOWN: Line protocol on Interface Gi0/0, changed state to down');
      H.boh(env, v.code, 1); H.srv(env, v.code); const p = H.pos(env, v.code, 1); p.fiscal.pending = 18;
    },
    evidence: [{ re: /ping\s+(10\.0\.0\.|8\.8)/i, note: 'From the branch, head office and internet do not answer.' }, { re: /^ssh/i, note: 'Logged in to ' + v.code + '-RTR01.' },
      { re: /sh.*ip\s+int/i, note: 'Gi0/0 (WAN1 PTCL) is up/down: no link. Gi0/1 (4G backup) is up.' }, { re: /sh.*ip\s+route/i, note: 'The only default route goes via the dead WAN1, so there is no usable route out.' }, { re: /sh.*log/i, note: 'Router log: Gi0/0 went down at ' + v.at + '.' }],
    chat: { open: 'Nothing works except cash sales. PTCL said there\'s a fibre cut.', topics: [{ q: 'Is the 4G backup box lit up?', a: 'Yes, the Jazz 4G box has 3 bars of signal.', k: /4g|backup|jazz/i }], verify: { ok: 'Card payments are going through and ERP opens! Bit slower but working.', no: 'Still nothing.' } },
    solved: env => S.wanOk(S.dev(env, v.code + '-RTR01')),
    penalties: [{ test: env => !S.dev(env, v.code + '-RTR01').saved, pts: 10, msg: 'Did not save the router config (write memory). A reboot would lose the fix.' },
      { test: env => !S.dev(env, v.code + '-RTR01').routes.some(r => r.nh === H.w1gw(v.code)), pts: 10, msg: 'Deleted the primary route. When PTCL is repaired, traffic will not move back. A floating backup route (higher distance) is better.' }],
    causes: ['Branch switch failure', 'Primary WAN (fibre) down and the router has no default route via the 4G backup', 'DNS failure', 'Head office firewall'], cause: 1,
    keywords: ['wan', 'gi0/0', '4g', 'default route', 'write memory', H.w2gw(v.code)],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'From PowerShell, ssh ' + net + '.1 to reach the router. Then: enable, show ip interface brief, show ip route.', 'Gi0/0 is down (fibre cut). The default route only points at WAN1.',
      'Add a floating default route via the 4G link: configure terminal, ip route 0.0.0.0 0.0.0.0 ' + H.w2gw(v.code) + ' 10, end.', 'Save it with write memory, exit, then ping 10.0.0.10 from the PC and ask the manager.'],
    lesson: 'A backup link is useless without a route that uses it. A floating static route (higher administrative distance) takes over only when the primary disappears, and traffic returns to the primary by itself.',
    model: 'Fibre cut: ' + v.code + '-RTR01 Gi0/0 down, only default route via WAN1. Added floating default via 4G (' + H.w2gw(v.code) + ' AD 10), saved config. Branch online via 4G; primary route kept for automatic fail-back.',
    solve: ['ping 10.0.0.10', 'ssh ' + net + '.1', 'enable', 'show ip interface brief', 'show ip route', 'configure terminal', 'ip route 0.0.0.0 0.0.0.0 ' + H.w2gw(v.code) + ' 10', 'end', 'write memory', 'exit', 'ping 10.0.0.10', '?']
  };
}, [{ code: 'GUL', who: 'Usman Tariq', at: '11:40' }, { code: 'F7', who: 'Sana Raza', at: '09:15' }, { code: 'CLF', who: 'Zainab Malik', at: '14:05' }]);

/* ---- 14. Switch: POS port in the guest VLAN ---- */
T(2, 'Router & Switch', v => {
  const net = H.net(v.code), pc = v.code + '-POS-0' + v.n, port = 'Gi0/' + v.n;
  return {
    title: 'Till gets a 192.168 address after cabinet re-patching', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Cashier' }, start: v.code + '-BOH-01',
    banner: 'Remote session to ' + v.code + '-BOH-01.',
    body: 'A contractor tidied the network cabinet yesterday. Till ' + v.n + ' is now OFFLINE. The cashier says its screen shows IP 192.168.30.x, which is the guest Wi-Fi range.',
    setup(env) {
      H.srv(env, v.code); H.boh(env, v.code, 1); const sw = S.switch(env, v.code); S.router(env, v.code);
      const m = H.pos(env, v.code, v.n, { m: { ip: '', leaseIp: net + '.2' + v.n } }); H.plug(env, m, sw, port); sw.ports[port].vlan = 30; m.vlan = 30; S.dhcpRenew(env, m);
      sw.log.unshift('*Dec  4 17:20: %SYS-5-CONFIG_I: Configured from console by contractor');
    },
    evidence: [{ re: /^ssh/i, note: 'Logged in to the switch.' }, { re: /sh.*(int.*status|vlan)/i, note: port + ' (' + pc + ') is in VLAN 30 (GUEST) instead of VLAN 10 (POS).' }, { re: /sh.*mac/i, note: 'The till\'s MAC address is learned on ' + port + ' in VLAN 30.' }],
    chat: { open: 'Till ' + v.n + ' says offline. The IP on the screen is 192.168.30-something.', topics: [{ q: 'Please restart the till now.', a: env => { const m = env.machines[pc]; S.dhcpRenew(env, m); m.services.KHPosAgent.loadedIp = S.ini(m.files[S.findFile(m, S.POSINI)], 'ServerIP'); return 'Restarted. IP now shows ' + (m.ip || 'nothing') + '.'; }, k: /restart|reboot/i }],
      verify: { ok: 'Till is ONLINE again.', no: env => /^192\.168/.test(env.machines[pc].ip) ? 'Still the 192.168 address and offline.' : 'Still offline.' } },
    works: env => S.posOnline(env, env.machines[pc]),
    penalties: [{ test: env => !S.dev(env, v.code + '-SW01').saved, pts: 10, msg: 'Did not save the switch config (write memory).' }],
    causes: ['DHCP server down', 'The till\'s switch port was put in the guest VLAN 30 during re-patching', 'Cable unplugged', 'POS agent stopped'], cause: 1,
    keywords: ['vlan', '30', '10', port.toLowerCase(), 'switchport', 'write memory'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh ' + net + '.2, then enable and show interfaces status (or show vlan brief). Which VLAN is ' + port + ' in?', 'The till belongs in VLAN 10 (POS).',
      'configure terminal, interface ' + port + ', switchport access vlan 10, end, write memory.', 'exit, then ask the cashier to restart the till so it gets a POS address (' + net + '.2' + v.n + ').'],
    lesson: 'A device in the wrong VLAN gets an address from the wrong network and is isolated from the right one. "192.168.x on a till" is a VLAN clue, not a DHCP fault.',
    model: port + ' (' + pc + ') was moved to VLAN 30 (guest) during re-patching. Set access VLAN 10, saved config, till renewed to ' + net + '.2' + v.n + ' and is online.',
    solve: ['ssh ' + net + '.2', 'enable', 'show interfaces status', 'configure terminal', 'interface ' + port, 'switchport access vlan 10', 'end', 'write memory', 'exit', '#0', '?']
  };
}, [{ code: 'DHA', n: 2, who: 'Mahnoor Ijaz' }, { code: 'JT', n: 3, who: 'Nadia Iqbal' }]);

/* ---- 15. Switch: port-security err-disabled ---- */
T(2, 'Router & Switch', v => {
  const net = H.net(v.code), pc = v.code + '-POS-01', port = 'Gi0/1';
  return {
    title: 'Till 1 has no network after a "phone charger" was added', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Cashier' }, start: v.code + '-BOH-01',
    banner: 'Remote session to ' + v.code + '-BOH-01.',
    body: 'Till 1 lost its network at ' + v.at + '. The cable is plugged in but the light next to it is off.',
    setup(env) {
      H.srv(env, v.code); H.boh(env, v.code, 1); const sw = S.switch(env, v.code); S.router(env, v.code);
      const m = H.pos(env, v.code, 1); H.plug(env, m, sw, port); const p = sw.ports[port]; p.err = true; p.hub = v.mac; p.violations = 1; m.link = false; S.setIp(env, m, '');
      sw.log.unshift('*Dec  5 ' + v.at + ':03: %PM-4-ERR_DISABLE: psecure-violation error detected on Gi0/1, putting Gi0/1 in err-disable state', '*Dec  5 ' + v.at + ':03: %PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ' + v.mac + ' on port Gi0/1.');
    },
    evidence: [{ re: /sh.*(int.*status|port-sec)/i, note: 'Gi0/1 is err-disabled by port security: a second MAC (' + v.mac + ') appeared on the till port.' }, { re: /sh.*log/i, note: 'Switch log: PSECURE_VIOLATION on Gi0/1 at ' + v.at + '.' }],
    chat: { open: 'Till 1 has no network. Light next to the cable is off.', topics: [
      { q: 'Is anything extra plugged in between the till and the wall socket?', a: env => { S.dev(env, v.code + '-SW01').ports[port].hub = null; return v.found; }, k: /extra|between|plug|device|hub|switch/i }],
      verify: { ok: 'Till 1 is online!', no: 'Still no network.' } },
    works: env => { const m = env.machines[pc]; return m.link && S.posOnline(env, m); },
    lasting: [{ ok: env => S.dev(env, v.code + '-SW01').ports[port].sec, msg: 'Port security was removed from the till port instead of clearing the violation, so anyone can plug a device in there now.' }],
    penalties: [{ test: env => S.did(env, 'nosec'), pts: 25, msg: 'Turned off port security instead of removing the unauthorised device.' }],
    causes: ['Cable fault', 'An unauthorised mini switch on the till cable triggered port security, which err-disabled the port', 'Wrong VLAN', 'DHCP failure'], cause: 1,
    keywords: ['port-security', 'err-disabled', 'violation', 'shutdown', 'no shutdown', 'mac'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'ssh ' + net + '.2, enable, show interfaces status. What state is Gi0/1 in?', 'show port-security interface Gi0/1: a second MAC address appeared. Ask the cashier (Chat) what was plugged in.',
      'After the extra device is removed: configure terminal, interface Gi0/1, shutdown, no shutdown, end, then write memory so the running config is saved.', 'Check it: show interfaces status should say connected for Gi0/1. Then ask the cashier to test.'],
    lesson: 'Port security protects till ports from rogue devices. When it trips, remove the cause and then bounce the port (shutdown / no shutdown). Never "fix" it by disabling security.',
    model: 'Gi0/1 err-disabled by port-security after ' + v.dev + ' (MAC ' + v.mac + ') was added. Removed device, shut/no shut the port; till online.',
    solve: ['ssh ' + net + '.2', 'enable', 'show interfaces status', 'show port-security interface Gi0/1', '#0', 'configure terminal', 'interface Gi0/1', 'shutdown', 'no shutdown', 'end', 'write memory', 'exit', '?']
  };
}, [{ code: 'GUL', who: 'Ayesha Khan', at: '12:31', mac: 'a4b1.c2d3.e4f5', dev: 'a small 5-port switch', found: 'Oh. Somebody plugged a small white box with lights between the till and the wall so they could charge a tablet. I removed it.' },
  { code: 'SDR', who: 'Junaid Akhtar', at: '16:05', mac: '3c22.fb10.9a01', dev: 'a staff laptop dock', found: 'There was a laptop dock plugged in so the supervisor could use the till cable for his laptop. Removed.' }]);

/* ---- 16. Set up a new access point ---- */
T(2, 'Wi-Fi & AP', v => {
  const net = H.net(v.code), ap = v.code + '-AP02', port = 'Gi0/8', tmp = net + '.' + v.tmp;
  return {
    title: 'Set up a new access point in the ' + v.area, branch: H.where(v.code), priority: 'Medium', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01',
    banner: 'Remote session to ' + v.code + '-BOH-01. The installer cabled the new AP to ' + v.code + '-SW01 port ' + port + ' and powered it on.',
    body: 'A new ceiling AP (KW-AC1200) was installed in the ' + v.area + '. Configure it to the Karak House Wi-Fi standard:\n' +
      '1) Change the default admin password (12+ characters). 2) Management IP static ' + net + '.6, gateway ' + net + '.1. ' +
      '3) SSID "KH-Staff": WPA2/WPA3 or WPA3, passphrase 12+ characters, VLAN 20. 4) SSID "KH-Guest": WPA2, VLAN 30, client isolation ON. 5) No open SSIDs. ' +
      '6) 2.4 GHz on channel 1, 6 or 11, not the same as the existing dining-area AP. 7) Switch port ' + port + ' as a trunk allowing VLANs 1, 20 and 30. 8) Save both configs.',
    setup(env) {
      H.boh(env, v.code, 1); H.srv(env, v.code); const sw = S.switch(env, v.code); const r = S.router(env, v.code); S.ap(env, v.code, 1);
      const d = S.ap(env, v.code, 2, { mgmt: { mode: 'dhcp', ip: tmp, gw: net + '.1' }, admin: { user: 'admin', pw: 'admin', def: true }, ssids: [{ name: 'KW-Setup', sec: 'Open', key: '', vlan: 1, iso: false, hidden: false, on: true }], radio: { ch24: 'Auto', ch5: 'Auto', pw: 'High' }, saved: true });
      r.dhcp.push({ ip: tmp, mac: d.mac, host: 'KW-AC1200' }, { ip: net + '.131', mac: '00-1A-2B-11-22-33', host: 'Galaxy-A54' });
      sw.ports[port].desc = ''; sw.ports[port].peer = true;
    },
    evidence: [{ re: /sh.*dhcp\s+bind/i, note: 'The router lease table shows the new AP (KW-AC1200) at ' + tmp + '.' }, { re: /sh.*(int.*status|int.*trunk|run)/i, note: port + ' is still an access port in VLAN 1. The AP\'s staff and guest VLANs need a trunk.' }, { re: /browse/i, note: 'Opened the AP web page.' }],
    chat: { open: 'The electrician has mounted the AP in the ' + v.area + '. Can you set it up? We open it to customers this weekend.', topics: [
      { q: 'What is the default login printed on the AP label?', a: 'The sticker says: User admin, Password admin.', k: /label|login|password|sticker/i },
      { q: 'Which channel does the dining-area AP use?', a: 'Our old supplier wrote "2.4 GHz: channel 6" on the dining AP.', k: /channel|dining|old ap/i }],
      verify: { ok: 'My phone connects to KH-Staff in the ' + v.area + ', and guests get internet on KH-Guest. Strong signal!', no: 'Phones can\'t connect properly yet.' } },
    solved: env => {
      const d = S.dev(env, ap), sw = S.dev(env, v.code + '-SW01'), p = sw.ports[port];
      const st = d.ssids.find(s => s.name === 'KH-Staff' && s.on), gu = d.ssids.find(s => s.name === 'KH-Guest' && s.on);
      return !d.admin.def && d.admin.pw.length >= 12 && d.mgmt.ip === net + '.6' && d.mgmt.mode === 'static' && st && /WPA3/.test(st.sec) && st.key.length >= 12 && st.vlan === 20 &&
        gu && gu.sec !== 'Open' && gu.vlan === 30 && gu.iso && !d.ssids.some(s => s.on && s.sec === 'Open') && [1, 11].includes(d.radio.ch24) && S.trunkHas(p, 20) && S.trunkHas(p, 30) && S.trunkHas(p, 1) && d.saved && sw.saved;
    },
    penalties: [],
    causes: ['Faulty AP hardware', 'New AP still on factory defaults: open SSID, default password, no VLANs, and an access switch port', 'Weak signal', 'DHCP exhausted'], cause: 1,
    keywords: ['ssid', 'wpa', 'vlan 20', 'vlan 30', 'trunk', 'channel', 'isolation', 'admin password'],
    hints: ['Find the AP: ssh ' + net + '.1, enable, show ip dhcp binding (look for KW-AC1200). Then exit.', 'Open the desktop Browser and go to http://' + tmp + '. Log in with the label credentials (ask in Chat).',
      'In the AP: System > set a new admin password. Wireless > rename/delete KW-Setup, add KH-Staff (WPA2/WPA3, VLAN 20) and KH-Guest (WPA2, VLAN 30, isolation on). Radio > channel 1 or 11. Network > static ' + net + '.6. Save.',
      'Switch: ssh ' + net + '.2, enable, configure terminal, interface ' + port + ', switchport mode trunk, switchport trunk allowed vlan 1,20,30, end, write memory.', 'Ask the manager to test both SSIDs.'],
    lesson: 'A new AP ships insecure and flat. Change the default password first, give it a fixed management address, put each SSID on its VLAN with the right security, avoid overlapping channels (1/6/11), and make the switch port a trunk for those VLANs.',
    model: 'New AP ' + ap + ' (' + v.area + ') found at ' + tmp + ' via router DHCP bindings. Changed admin password, static mgmt ' + net + '.6, removed open KW-Setup SSID, created KH-Staff (WPA2/WPA3, VLAN 20) and KH-Guest (WPA2, VLAN 30, isolation), 2.4 GHz channel ' + (v.ch) + ' (dining AP on 6). Switch ' + port + ' trunk 1,20,30. Saved both. Manager tested.',
    solve: ['ssh ' + net + '.1', 'enable', 'show ip dhcp binding', 'exit', '#0', '#1', '@apset ' + ap + ' login admin', '@apset ' + ap + ' adminpw Kh-Wifi-Admin#2026', '@apset ' + ap + ' ssid0.name KH-Staff', '@apset ' + ap + ' ssid0.sec WPA2/WPA3-Personal',
      '@apset ' + ap + ' ssid0.key Staff#Secure-2026', '@apset ' + ap + ' ssid0.vlan 20', '@apset ' + ap + ' addssid KH-Guest', '@apset ' + ap + ' ssid1.key chai-guest-2026', '@apset ' + ap + ' ssid1.vlan 30', '@apset ' + ap + ' ssid1.iso true', '@apset ' + ap + ' ch24 ' + v.ch,
      '@apset ' + ap + ' mgmt ' + net + '.6 ' + net + '.1', '@apset ' + ap + ' save', 'ssh ' + net + '.2', 'enable', 'configure terminal', 'interface ' + port, 'switchport mode trunk', 'switchport trunk allowed vlan 1,20,30', 'end', 'write memory', 'exit', '?']
  };
}, [{ code: 'GUL', area: 'rooftop seating area', who: 'Usman Tariq', tmp: 143, ch: 11 }, { code: 'DHA', area: 'new party hall', who: 'Omar Farooq', tmp: 151, ch: 1 }, { code: 'F7', area: 'outdoor terrace', who: 'Sana Raza', tmp: 137, ch: 11 }]);

/* ---- 17. Guest Wi-Fi on the POS VLAN ---- */
T(2, 'Wi-Fi & AP', v => {
  const net = H.net(v.code), ap = v.code + '-AP01';
  return {
    title: 'Customers on guest Wi-Fi can see the tills', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Manager' }, start: v.code + '-BOH-01',
    banner: 'Remote session to ' + v.code + '-BOH-01.',
    body: 'A customer told staff that while on "KH-Guest" Wi-Fi his laptop showed devices called ' + v.code + '-POS-01 and ' + v.code + '-SRV01. Guest users must never share a network with the tills.',
    setup(env) { H.boh(env, v.code, 1); H.srv(env, v.code); S.switch(env, v.code); S.router(env, v.code); H.pos(env, v.code, 1); const d = S.ap(env, v.code, 1); d.ssids[1].vlan = 10; d.ssids[1].iso = false; },
    evidence: [{ re: /browse/i, note: 'On the AP, KH-Guest is mapped to VLAN 10 (POS) with client isolation off.' }],
    chat: { open: 'A customer said he could see our tills on the guest Wi-Fi! Is that dangerous?', topics: [{ q: 'When was the AP last changed?', a: 'A technician "fixed slow Wi-Fi" last week.', k: /when|changed|last/i }], verify: { ok: 'Guests still get internet, and the customer\'s laptop no longer sees the tills.', no: 'He can still see the tills.' } },
    works: env => { const d = S.dev(env, ap); const gu = d.ssids.find(s => s.name === 'KH-Guest'); return gu && gu.vlan === 30 && gu.iso; },
    lasting: [{ ok: env => S.dev(env, ap).saved, msg: 'The AP change was not saved and will be lost when the AP restarts.' }],
    penalties: [{ test: env => { const d = S.dev(env, ap); return !d.ssids.find(s => s.name === 'KH-Guest').on; }, pts: 10, msg: 'Switched off guest Wi-Fi entirely instead of fixing its VLAN.' }],
    causes: ['Rogue AP', 'Guest SSID mapped to the POS VLAN 10 with client isolation off', 'Weak passphrase', 'Router ACL missing'], cause: 1,
    keywords: ['guest', 'vlan 30', 'isolation', 'vlan 10', 'ssid'],
    hints: ['Find the device in the IT docs first (Browser > Intranet > Servers & devices) or from ipconfig (default gateway). Then: ' + 'Open the Browser on the desktop and go to http://' + net + '.5. Log in as admin.', 'Wireless: look at KH-Guest. Which VLAN is it on? Is client isolation on?', 'Set KH-Guest to VLAN 30 and turn client isolation ON, then Save.', 'Ask the manager to have the customer check again.'],
    lesson: 'Guest Wi-Fi must be on its own VLAN with client isolation, so guests reach the internet but never the tills, servers or each other. Card data networks must be separated from public networks.',
    model: 'KH-Guest on ' + ap + ' was mapped to VLAN 10 (POS), isolation off. Moved to VLAN 30, enabled isolation, saved. Guests isolated from POS.',
    solve: ['@apset ' + ap + ' login K@rak-Net-2026!', '@apset ' + ap + ' ssid1.vlan 30', '@apset ' + ap + ' ssid1.iso true', '@apset ' + ap + ' save', '?']
  };
}, [{ code: 'CLF', who: 'Zainab Malik' }, { code: 'JT', who: 'Kamran Javed' }]);

/* ---- 18. ERP client outdated after server upgrade ---- */
T(2, 'ERP', v => ({
  title: 'ERP says "client version not supported"', branch: H.where(v.code), priority: 'High', reporter: { name: v.who, role: 'Branch Accountant' }, start: v.pc,
  banner: 'Remote session to ' + v.pc + '.', docs: [{ kind: 'change', title: 'CHG-351 (last night)', text: 'ERP server upgraded to 7.5.0. Clients must be 7.5.0 or later. Installers are copied to C:\\KH\\Installers on every back office PC.' }],
  body: 'ERP shows "Client version 7.4.2 is not supported by this server. Please install 7.5.0 or later." Other branches have already updated.',
  setup(env) {
    const m = H.boh(env, v.code, 1, { name: v.pc }); m.erpVersion = '7.4.2'; m.procs.push({ name: 'KHErp.exe', pid: 5120, mem: '310,200 K', status: 'Running' });
    m.files['C:\\KH\\Installers\\KHErp-7.3.1.msi'] = 'msi'; m.files['C:\\KH\\Installers\\KHErp-7.5.0.msi'] = 'msi'; m.files['C:\\KH\\Installers\\readme.txt'] = 'ERP 7.5.0 is required from 05/12/2026 (CHG-351). Close ERP before installing.';
    S.ev(m, 'Application', { time: '05/12/2026 09:01:10', type: 'Error', source: 'KHErp', id: 610, msg: 'Server erpdb.karakhouse.local requires client 7.5.0 or later. This client is 7.4.2.' });
  },
  evidence: [{ re: /get-package/i, note: 'Installed ERP client is 7.4.2.' }, { re: /(dir|ls).*installers|get-content.*readme|type.*readme/i, note: 'Installers folder has 7.3.1 (old) and 7.5.0 (required).' }, { re: /get-(eventlog|winevent).*application/i, note: 'KHErp event 610: server requires 7.5.0.' }],
  chat: { open: 'ERP says my version is not supported and I need 7.5.0.', topics: [{ q: 'Can I close ERP while I update it?', a: 'Yes, it\'s not working anyway.', k: /close|update/i }], verify: { ok: 'ERP 7.5.0 opened fine. Thanks!', no: 'Still the version error.' } },
  solved: env => env.machines[v.pc].erpVersion === '7.5.0',
  penalties: [{ test: env => env.actions.some(a => a.type === 'install' && a.v === '7.3.1'), pts: 10, msg: 'Installed an older version first.' }],
  causes: ['ERP server down', 'ERP client 7.4.2 is older than the 7.5.0 the upgraded server requires', 'Licence full', 'DNS'], cause: 1,
  keywords: ['7.5.0', 'client', 'install', 'version', 'msi'],
  hints: [g('Check the installed version (Apps list) and the installers folder in File Explorer.', 'Get-Package and dir C:\\KH\\Installers'), g('Close ERP first (Task Manager > End task).', 'taskkill /im KHErp.exe /f'),
    g('Open KHErp-7.5.0.msi in File Explorer to install it.', 'msiexec /i "C:\\KH\\Installers\\KHErp-7.5.0.msi" /qn'), 'Ask the user to open ERP.'],
  lesson: 'After a server upgrade, clients must match. Read the readme, close the running app before installing, and pick the right installer, not just the first one in the folder.',
  model: 'ERP server upgraded to 7.5.0 (CHG-351); client 7.4.2 rejected. Closed ERP, installed KHErp-7.5.0.msi. ERP opens.',
  solve: ['Get-Package', 'dir C:\\KH\\Installers', 'taskkill /im KHErp.exe /f', 'msiexec /i "C:\\KH\\Installers\\KHErp-7.5.0.msi" /qn', '?']
}), [{ code: 'SDR', pc: 'SDR-BOH-01', who: 'Junaid Akhtar' }, { code: 'CLF', pc: 'CLF-BOH-01', who: 'Fatima Noor' }]);
})();
