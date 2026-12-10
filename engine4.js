/* Branchline Help Desk: realism layer. Full Windows service lists, background event noise, RDP to any machine (mstsc),
   users' own laptops, Windows test pages, and the simulated web (search, intranet, vendor docs). */
(function () {
'use strict';
const S = window.SIM, reg = S.reg, E = S.E, lc = S.lc, act = S.act;

/* ---------- every Windows machine gets the normal crowd of services ---------- */
const COMMON = [
  ['Appinfo', 'Application Information', 'Running', 'Manual'], ['AudioSrv', 'Windows Audio', 'Running', 'Automatic'], ['BFE', 'Base Filtering Engine', 'Running', 'Automatic'],
  ['BITS', 'Background Intelligent Transfer Service', 'Stopped', 'Manual'], ['BrokerInfrastructure', 'Background Tasks Infrastructure Service', 'Running', 'Automatic'],
  ['CertPropSvc', 'Certificate Propagation', 'Stopped', 'Manual'], ['CryptSvc', 'Cryptographic Services', 'Running', 'Automatic'], ['DcomLaunch', 'DCOM Server Process Launcher', 'Running', 'Automatic'],
  ['DiagTrack', 'Connected User Experiences and Telemetry', 'Running', 'Automatic'], ['DPS', 'Diagnostic Policy Service', 'Running', 'Automatic'], ['EventSystem', 'COM+ Event System', 'Running', 'Automatic'],
  ['FontCache', 'Windows Font Cache Service', 'Running', 'Automatic'], ['gpsvc', 'Group Policy Client', 'Running', 'Automatic'], ['iphlpsvc', 'IP Helper', 'Running', 'Automatic'],
  ['KeyIso', 'CNG Key Isolation', 'Running', 'Manual'], ['LanmanServer', 'Server', 'Running', 'Automatic'], ['lmhosts', 'TCP/IP NetBIOS Helper', 'Running', 'Manual'],
  ['mpssvc', 'Windows Defender Firewall', 'Running', 'Automatic'], ['MSDTC', 'Distributed Transaction Coordinator', 'Stopped', 'Manual'], ['Netlogon', 'Netlogon', 'Running', 'Automatic'],
  ['netprofm', 'Network List Service', 'Running', 'Manual'], ['NlaSvc', 'Network Location Awareness', 'Running', 'Automatic'], ['nsi', 'Network Store Interface Service', 'Running', 'Automatic'],
  ['PlugPlay', 'Plug and Play', 'Running', 'Manual'], ['PolicyAgent', 'IPsec Policy Agent', 'Stopped', 'Manual'], ['Power', 'Power', 'Running', 'Automatic'],
  ['ProfSvc', 'User Profile Service', 'Running', 'Automatic'], ['RemoteRegistry', 'Remote Registry', 'Stopped', 'Disabled'], ['RpcEptMapper', 'RPC Endpoint Mapper', 'Running', 'Automatic'],
  ['RpcSs', 'Remote Procedure Call (RPC)', 'Running', 'Automatic'], ['SamSs', 'Security Accounts Manager', 'Running', 'Automatic'], ['Schedule', 'Task Scheduler', 'Running', 'Automatic'],
  ['SENS', 'System Event Notification Service', 'Running', 'Automatic'], ['SessionEnv', 'Remote Desktop Configuration', 'Running', 'Manual'], ['ShellHWDetection', 'Shell Hardware Detection', 'Running', 'Automatic'],
  ['Themes', 'Themes', 'Running', 'Automatic'], ['TermService', 'Remote Desktop Services', 'Running', 'Manual'], ['UmRdpService', 'Remote Desktop Services UserMode Port Redirector', 'Running', 'Manual'],
  ['UsoSvc', 'Update Orchestrator Service', 'Running', 'Automatic'], ['VSS', 'Volume Shadow Copy', 'Stopped', 'Manual'], ['WinDefend', 'Microsoft Defender Antivirus Service', 'Running', 'Automatic'],
  ['Winmgmt', 'Windows Management Instrumentation', 'Running', 'Automatic'], ['wuauserv', 'Windows Update', 'Running', 'Manual'], ['WSearch', 'Windows Search', 'Running', 'Automatic'],
  ['WdiServiceHost', 'Diagnostic Service Host', 'Running', 'Manual'], ['TrkWks', 'Distributed Link Tracking Client', 'Running', 'Automatic'], ['SSDPSRV', 'SSDP Discovery', 'Stopped', 'Manual'],
  ['stisvc', 'Windows Image Acquisition (WIA)', 'Stopped', 'Manual'], ['upnphost', 'UPnP Device Host', 'Stopped', 'Manual'], ['Wcmsvc', 'Windows Connection Manager', 'Running', 'Automatic']];
const SERVER = [['ADWS', 'Active Directory Web Services', 'Running', 'Automatic', 'NTDS'], ['Kdc', 'Kerberos Key Distribution Center', 'Running', 'Automatic', 'NTDS'], ['DFSR', 'DFS Replication', 'Running', 'Automatic', 'NTDS'],
  ['IsmServ', 'Intersite Messaging', 'Running', 'Automatic', 'NTDS'], ['SQLSERVERAGENT', 'SQL Server Agent (MSSQLSERVER)', 'Running', 'Automatic', 'MSSQLSERVER'], ['SQLBrowser', 'SQL Server Browser', 'Stopped', 'Disabled', 'MSSQLSERVER'],
  ['ServerManager', 'Server Manager', 'Stopped', 'Manual'], ['WinHttpAutoProxySvc', 'WinHTTP Web Proxy Auto-Discovery Service', 'Running', 'Manual']];
const DESKTOP = [['WlanSvc', 'WLAN AutoConfig', 'Running', 'Automatic'], ['bthserv', 'Bluetooth Support Service', 'Running', 'Manual'], ['TabletInputService', 'Touch Keyboard and Handwriting Panel Service', 'Running', 'Manual'],
  ['WbioSrvc', 'Windows Biometric Service', 'Stopped', 'Manual'], ['wlidsvc', 'Microsoft Account Sign-in Assistant', 'Stopped', 'Manual'], ['XboxGipSvc', 'Xbox Accessory Management Service', 'Stopped', 'Manual']];
const NOISE = [['System', 'Information', 'Microsoft-Windows-Kernel-General', 12, 'The operating system started at system time 2026-12-05T02:57:58.'], ['System', 'Information', 'Microsoft-Windows-Winlogon', 7001, 'User Logon Notification for Customer Experience Improvement Program.'],
  ['System', 'Warning', 'Microsoft-Windows-Time-Service', 36, 'The time service has not synchronized the system time for 86400 seconds because none of the time service providers provided a usable time stamp. (Resolved at next poll.)'],
  ['System', 'Information', 'Microsoft-Windows-WindowsUpdateClient', 19, 'Installation Successful: Windows successfully installed the following update: Security Intelligence Update for Microsoft Defender Antivirus - KB2267602 (Version 1.421.1820.0).'],
  ['System', 'Information', 'Service Control Manager', 7036, 'The Windows Modules Installer service entered the stopped state.'], ['System', 'Warning', 'Microsoft-Windows-DistributedCOM', 10016, 'The application-specific permission settings do not grant Local Activation permission for the COM Server application. (Commonly harmless.)'],
  ['Application', 'Information', 'Microsoft-Windows-Security-SPP', 16384, 'Successfully scheduled Software Protection service for re-start.'], ['Application', 'Information', 'Microsoft-Windows-RestartManager', 10000, 'Starting session 0 - 2026-12-05T03:01:44.'],
  ['Application', 'Warning', 'Microsoft-Windows-User Profiles Service', 1530, 'Windows detected your registry file is still in use by other applications or services. The file will be unloaded now.'], ['Application', 'Information', 'edgeupdate', 0, 'Service stopped.'],
  ['Security', 'Audit Success', 'Microsoft-Windows-Security-Auditing', 4624, 'An account was successfully logged on.\n  Account Name: SYSTEM\n  Logon Type: 5'], ['Security', 'Audit Success', 'Microsoft-Windows-Security-Auditing', 4672, 'Special privileges assigned to new logon.\n  Account Name: SYSTEM']];
const origAdd = S.addMachine;
S.addMachine = function (env, o) {
  const m = origAdd(env, o);
  const extra = COMMON.concat(m.role === 'server' ? SERVER.filter(x => !x[4] || m.services[x[4]]) : DESKTOP);
  extra.forEach(([n, d, s, t]) => { if (!m.services[n]) m.services[n] = { name: n, display: d, status: s, start: t, decoy: true }; });
  if (!m.ports.includes(3389)) m.ports.push(3389);
  ['LPT1:', 'LPT2:', 'COM1:', 'FILE:'].forEach(k => { if (!m.pports[k]) m.pports[k] = { addr: '', local: true }; });
  NOISE.forEach(([log, type, source, id, msg], i) => m.events[log].push({ time: '05/12/2026 0' + (3 + (i % 5)) + ':' + String(10 + i * 4).padStart(2, '0') + ':' + String(i * 7 % 60).padStart(2, '0'), type, source, id, msg }));
  return m;
};

/* ---------- internal web sites ---------- */
const origNew = S.newEnv;
S.newEnv = function () {
  const env = origNew();
  const app = env.machines['HQ-APP01']; if (app && !app.ports.includes(80)) app.ports.push(80);
  ['intranet', 'erp', 'helpdesk'].forEach(n => { env.dns[n + '.' + S.DOMAIN] = '10.0.0.30'; });
  return env;
};

/* ---------- Remote Desktop (mstsc): works from any machine, including from inside another RDP session ---------- */
S.rdp = function (env, target) {
  const from = env.machines[env.cur]; const r = S.resolve(env, from, target);
  const err = 'Remote Desktop can\'t connect to the remote computer "' + target + '" for one of these reasons:\n  1) Remote access to the server is not enabled\n  2) The remote computer is turned off\n  3) The remote computer is not available on the network';
  if (!r.ok) return E('Remote Desktop can\'t find the computer "' + target + '". This might mean that "' + target + '" does not belong to the specified network.');
  const tm = S.connectable(env, from, r.ip, 'RDP'); if (!tm || !tm.up) return E(err);
  if (tm.name === env.cur) return E('You are already on ' + tm.name + '.');
  env.rdpStack = (env.rdpStack || []).concat(env.cur); env.cur = tm.name; act(env, 'rdp', tm.name); act(env, 'pssession', tm.name);
  return 'Connected to ' + tm.name + ' (' + tm.ip + ') with Remote Desktop.';
};
S.rdpBack = function (env) { const st = env.rdpStack || []; env.cur = st.length ? st.pop() : env.home; env.rdpStack = st; if (env.cur === env.home) env.rdpStack = []; };
reg('mstsc mstsc.exe', c => { const v = (/\/v:(\S+)/i.exec(c.raw) || [])[1] || c.a.pos[0]; if (!v) return E('Usage: mstsc /v:<computer>'); return S.rdp(c.env, v); });
const origExit = S.C.exit;
reg('exit Exit-PSSession logout', c => { if (c.env.rdpStack && c.env.rdpStack.length) { S.rdpBack(c.env); return ''; } return origExit(c); });

/* ---------- Windows test page (Printer properties > Print Test Page) ---------- */
S.testPage = function (env, m, name) {
  const p = S.printer(m, name); const r = { testpage: true, printer: name, pc: m.name, seq: ++env.receiptSeq, by: 'test' };
  if (!p) r.error = 'Printer ' + name + ' not found.';
  else if (!S.spoolerOk(m)) r.error = 'The print spooler service is not running.';
  else if (p.jobs.some(j => j.status === 'Error')) r.error = 'The test page is stuck behind an errored job in the queue.';
  else if (!S.printerReach(env, m, p)) { r.error = 'Printer is offline: no reply from ' + ((m.pports[p.port] || {}).addr || p.port) + ' on port 9100. The test page is waiting in the queue.'; p.jobs.push({ id: 60 + r.seq, doc: 'Test Page', status: 'Spooling', size: '120 KB' }); }
  r.driver = p ? p.driver : ''; r.port = p ? p.port : ''; r.ip = p ? (m.pports[p.port] || {}).addr : '';
  env.lastReceipt = r; act(env, 'testpage', m.name, { printer: name, ok: !r.error });
  return r;
};
reg('rundll32', c => {
  const n = (/\/n\s+"([^"]+)"/i.exec(c.raw) || /\/n\s+(\S+)/i.exec(c.raw) || [])[1];
  if (!/printui/i.test(c.raw) || !/\/k/i.test(c.raw) || !n) return E('Supported here: rundll32 printui.dll,PrintUIEntry /k /n "<printer>"   (prints a Windows test page)');
  const r = S.testPage(c.env, c.m, n); return r.error ? { e: 'Test page: ' + r.error, receipt: r } : { out: 'Windows test page sent to ' + n + '. See the Printer output tab.', receipt: r };
});

/* ---------- users' own laptops ---------- */
S.userPC = function (env, sam, code) {
  const u = env.ad.users[lc(sam)]; if (!u) return null;
  const have = Object.values(env.machines).find(m => lc(m.user || '') === lc(sam)); if (have) return have;
  const net = S.NETS[code] || S.NETS.HQ; let h = 0; for (const ch of sam) h = (h * 7 + ch.charCodeAt(0)) % 17;
  const name = (code || 'HQ') + '-LT-' + sam.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  let last = 70 + h; while (env.hosts[net + '.' + last]) last++;
  const city = code === 'HQ' ? null : { DHA: 'Karachi', CLF: 'Karachi', GUL: 'Lahore', JT: 'Lahore', F7: 'Islamabad', SDR: 'Rawalpindi' }[code];
  const m = S.addMachine(env, { name, ip: net + '.' + last, user: sam, os: 'Windows 11 Pro 23H2', ou: city ? S.ou('Workstations', code) : S.ou('Computers', 'HQ'), laptop: true });
  S.officePrinter(env, m, code);
  return m;
};
S.officePrinter = function (env, m, code, ip) {
  const net = S.NETS[code] || S.NETS.HQ; ip = ip || net + '.61';
  if (!env.hosts[ip]) S.addHost(env, { ip, name: (code || 'HQ') + '-PRN-OFFICE', ports: [9100, 80, 443] });
  if (!m.drivers.includes('HP Universal Printing PCL 6')) m.drivers.push('HP Universal Printing PCL 6');
  if (!m.drivers.includes('Microsoft Print To PDF')) m.drivers.push('Microsoft Print To PDF');
  m.pports['IP_' + ip] = { addr: ip };
  if (!m.printers.some(p => p.name === 'Office-Printer')) m.printers.push({ name: 'Office-Printer', port: 'IP_' + ip, driver: 'HP Universal Printing PCL 6', paper: 'A4', jobs: [] });
  if (!m.printers.some(p => p.name === 'Microsoft Print to PDF')) { m.pports['PORTPROMPT:'] = { addr: '' }; m.printers.push({ name: 'Microsoft Print to PDF', port: 'PORTPROMPT:', driver: 'Microsoft Print To PDF', paper: 'A4', jobs: [] }); }
};

S.commandNames.push('mstsc', 'rundll32');
const origHelp = S.C.help;
reg('help ? Get-Help man', c => origHelp(c) + '\nREMOTE        mstsc /v:<computer>   (Remote Desktop; exit or Disconnect returns)\nPRINT         rundll32 printui.dll,PrintUIEntry /k /n "<printer>"   (Windows test page)');
})();

/* ---------- Restart a computer (Start > Power > Restart, Restart-Computer, shutdown /r, or asking the user) ----------
   A restart behaves like Windows: Automatic services start (if they can), Manual ones stay stopped, hung programs are gone,
   malware with an active persistence comes back, DHCP renews, Group Policy and the user's group token refresh. */
(function () {
  const S = window.SIM, reg = S.reg, E = S.E, lc = S.lc;
  S.reboot = function (env, m, by) {
    if (!m) return 'Computer not found.';
    const persist = new Set(((m.av && m.av.threats) || []).filter(t => t.status === 'Active' && t.proc).map(t => lc(t.proc)));
    const keepProcs = m.procs.filter(p => persist.has(lc(p.name)) || (p.name === 'KHPos.exe' && m.services.KHPosAgent));
    m.procs = keepProcs.map(p => Object.assign({}, p, { status: 'Running', pid: p.pid + 4 }));
    const c = { env, m };
    for (const s of Object.values(m.services)) {
      if (s.start === 'Automatic') { s.status = 'Stopped'; S.startSvc(c, s); }
      else s.status = 'Stopped';
    }
    if (m.dhcp && m.link) S.dhcpRenew(env, m);
    const dcUp = S.reach(env, m, '10.0.0.10').ok || S.reach(env, m, '10.0.0.11').ok;
    if (dcUp) {
      const k = env.ad.computers[lc(m.name)]; m.gpoApplied = S.gposFor(env, k ? k.ou : S.BASEDN);
      if (m.user && env.flags.token) env.flags.token[lc(m.user)] = S.groupsOf(env, m.user);
      if (m.clockSkew && m.services.W32Time && m.services.W32Time.status === 'Running') m.clockSkew = 0;
    }
    S.ev(m, 'System', { time: '05/12/2026 10:3' + (env.tick % 10) + ':00', type: 'Information', source: 'User32', id: 1074, msg: 'The process C:\\Windows\\system32\\shutdown.exe has initiated the restart of computer ' + m.name + ' on behalf of user ' + (by || S.NB + '\\it.tech') + '.' });
    S.ev(m, 'System', { time: '05/12/2026 10:3' + (env.tick % 10) + ':40', type: 'Information', source: 'EventLog', id: 6005, msg: 'The Event log service was started.' });
    S.act(env, 'reboot', m.name, { by: by || 'it.tech' });
    S.tickWorld(env, null);
    return '';
  };
  const restart = c => {
    const t = (/-computername\s+(\S+)/i.exec(c.raw) || /\/m\s+\\\\(\S+)/i.exec(c.raw) || [])[1];
    let m = c.m;
    if (t && lc(t) !== lc(m.name)) {
      const r = S.resolve(c.env, m, t); const name = Object.keys(c.env.machines).find(n => lc(n) === lc(t) || (r.ok && c.env.machines[n].ip === r.ip));
      if (!name) return E('Restart-Computer : Computer ' + t + ' was not found.');
      m = c.env.machines[name];
      if (!S.connectable(c.env, c.m, m.ip, 'WinRM')) return E('Restart-Computer : Failed to restart the computer ' + t + ' with the following error message: The RPC server is unavailable.');
    }
    const wasCur = m.name === c.env.cur && c.env.cur !== c.env.home;
    S.reboot(c.env, m);
    if (wasCur) { while (c.env.cur === m.name && c.env.cur !== c.env.home) S.rdpBack(c.env); return 'Restarting ' + m.name + '... Your remote session was disconnected. Connect again (mstsc /v:' + m.name + ') once it is back up.'; }
    return m.name + ' restarted.' + (m === c.m ? ' (Out-of-band console: you are back at the desktop.)' : '');
  };
  reg('Restart-Computer', restart);
  reg('shutdown shutdown.exe', c => /\/r\b/i.test(c.raw) ? restart(c) : /\/s\b/i.test(c.raw) ? E('Shutting down would leave this machine off until someone on site presses the power button. Use shutdown /r to restart.') : E('Usage: shutdown /r [/m \\\\computer] [/t 0]'));
  S.commandNames.push('Restart-Computer', 'shutdown');
})();

/* ---------- POS: ring up a bill and sync the offline queue (used by the POS app's Sale and Sync screens) ---------- */
(function () {
  const S = window.SIM, reg = S.reg, E = S.E, lc = S.lc;
  const base = S.C.posctl;
  reg('posctl', c => {
    const sub = lc(c.t[1] || ''), m = c.m;
    if (sub === 'bill' && m.services.KHPosAgent) {
      if (m.services.KHPosAgent.status !== 'Running') return E('KH POS: cannot reach the POS agent. The bill was not saved.');
      const on = S.posOnline(c.env, m); if (!on) m.offlineQueue = (m.offlineQueue || 0) + 1;
      const r = S.receipt(c.env, m, 'user'); S.act(c.env, 'bill', m.name, { online: on });
      return r.error ? { e: 'Bill saved' + (on ? '' : ' offline') + ', but the receipt did not print: ' + r.error, receipt: r } : { out: 'Bill saved' + (on ? ' and sent to the branch server.' : ' locally (OFFLINE). It will upload when the till is back online.') + ' Receipt printed on ' + r.printer + '.', receipt: r };
    }
    if (sub === 'sync' && m.services.KHPosAgent) {
      if (!S.posOnline(c.env, m)) return E('Sync failed: the till cannot reach the branch database server. ' + (m.offlineQueue || 0) + ' bills still waiting.');
      const n = m.offlineQueue || 0; m.offlineQueue = 0; S.act(c.env, 'possync', m.name, { n }); return 'Uploaded ' + n + ' offline bills to the branch server.';
    }
    return base(c);
  });
})();

/* ---------- Set the clock by hand (Set-Date / Date & Time > Change date and time) ---------- */
(function () {
  const S = window.SIM, reg = S.reg, E = S.E;
  reg('Set-Date', c => {
    const d = c.a.named.date || c.a.pos.join(' ');
    if (!d) return E('Usage: Set-Date -Date "05/12/2026 10:31"');
    const good = /(2026-12-0?5|0?5[/.-]12[/.-]2026|5 dec(ember)? 2026|dec(ember)? 0?5,? 2026|get-date)/i.test(d);
    if (good) { c.m.clockSkew = 0; c.m.clockBad = false; S.act(c.env, 'settime', c.m.name, { manual: true }); return '\nSaturday, 5 December 2026 10:31:00\n'; }
    c.m.clockBad = true; S.act(c.env, 'settime', c.m.name, { manual: true, wrong: true });
    return '\n' + d + '\n(Warning: that is not today\'s date. Kerberos, FBR and HTTPS will fail with a wrong clock.)';
  });
  S.commandNames.push('Set-Date');
})();

/* An online till uploads its offline queue by itself, like the real agent does. */
(function () {
  const S = window.SIM, base = S.tickWorld;
  S.tickWorld = function (env, scn) {
    base(env, scn);
    for (const m of Object.values(env.machines)) if (m.offlineQueue && m.services.KHPosAgent && S.posOnline(env, m)) { S.act(env, 'possync', m.name, { n: m.offlineQueue, auto: true }); m.offlineQueue = 0; }
  };
})();
