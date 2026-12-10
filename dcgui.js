/* Branchline Help Desk: domain controller GUI tools (load after explain.js, before tutor.js).
   - Active Directory Sites and Services (sites, servers, NTDS Settings connections, Replicate Now, delete a dead DC = metadata cleanup)
   - ADSI Edit (SYSVOL Subscription > msDFSR-Enabled, for a non-authoritative SYSVOL sync)
   - Task Scheduler shows the machine's real tasks (Disable, Enable, Delete, Change User or Group)
   - IT password vault shows ticket vault records; "Explain this step" entries for every DC command.
   Every button runs the same PowerShell / command line as the terminal, so the self-test and the GUI agree. */
(function () {
'use strict';
const S = window.SIM, GUI = window.GUI; if (!S || !GUI) return;
const APPS = GUI.apps, h = GUI.h; const { esc, st, act, table, kvs, on, val, redraw, cur } = h;
const X = () => h.X();
const lc = s => String(s || '').toLowerCase();
const see = t => { const x = X(); if (x && x.note) x.note('view ' + t); };
const DCAPP = m => !!m.services.NTDS || m.name === 'HQ-IT-01';
const dcs = env => (env.dc && env.dc.dcs) || {};
const SITES = ['Lahore-HQ', 'Karachi', 'North'];
const SUB = n => 'CN=SYSVOL Subscription,CN=Domain System Volume,CN=DFSR-LocalSettings,CN=' + n + ',OU=Domain Controllers,DC=karakhouse,DC=local';

/* ---------------- Active Directory Sites and Services ---------------- */
APPS.dssite = { n: 'Active Directory Sites and Services', s: 'AD Sites & Services', t: 'SS', c: '#5d3f8a', when: DCAPP };
APPS.dssite.view = () => {
  const env = X().env, s = st('dssite'); const all = dcs(env); const names = Object.keys(all);
  const tree = SITES.map(site => `<div class="small"><b>${esc(site)}</b> › Servers</div>` + names.filter(n => all[n].site === site).map(n => `<button class="${s.dc === n ? 'on' : ''}" data-ssdc="${esc(n)}">&nbsp;&nbsp;${esc(n)} › NTDS Settings</button>`).join('')).join('')
    + `<button class="${s.dc === '#links' ? 'on' : ''}" data-ssdc="#links">Inter-Site Transports › IP</button>`;
  let main = '<p class="small">Select a server to see its NTDS Settings (inbound connections), or the site links.</p>';
  if (s.dc === '#links') main = `<h3>IP › Site links</h3>${table(['Name', 'Sites', 'Cost', 'Replicate every'], [['DEFAULTIPSITELINK', SITES.join(', '), '100', '180 minutes']].map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`))}<p class="small">Changes between sites wait for this schedule unless you replicate them by hand.</p>`;
  else if (s.dc && all[s.dc]) {
    const n = s.dc, D = all[n]; const parts = S.dcPartners(env, n);
    main = `<h3>${esc(D.site)} › Servers › ${esc(n)} › NTDS Settings</h3>${kvs([['Global catalog', D.gc === false ? 'No' : 'Yes'], ['Server', esc(n + '.karakhouse.local')]])}
      ${table(['Name', 'From server', 'From site', 'Type', 'Last result'], parts.map(p => { const L = S.dcLink(env, n, p); return `<tr class="sel ${s.cn === p ? 'on' : ''}" data-sscn="${esc(p)}"><td>&lt;automatically generated&gt;</td><td>${esc(p)}</td><td>${esc((all[p] || {}).site || '')}</td><td>Connection</td><td>${L.err ? 'Error ' + L.err + ' (last success ' + esc(L.last || '') + ')' : 'Success'}</td></tr>`; }), { empty: 'No inbound connections.' })}
      <div class="wrow"><button class="wb" id="ssrep" ${s.cn ? '' : 'disabled'}>Replicate Now${s.cn ? ' (from ' + esc(s.cn) + ')' : ''}</button><button class="wb" id="ssdel">Delete server ${esc(n)}…</button></div>
      ${s.del ? `<fieldset class="wfs"><legend>Deleting Domain Controller</legend><p>You are attempting to delete the domain controller ${esc(n)} without running the Active Directory Domain Services Installation Wizard (dcpromo).</p><label class="chk"><input type="checkbox" id="ssperm"> This Domain Controller is permanently offline and can no longer be demoted using the Active Directory Domain Services Installation Wizard (DCPROMO).</label><div class="wrow"><button class="wb" id="ssdelok">Delete</button><button class="wb" id="ssdelno">Cancel</button></div></fieldset>` : ''}`;
  }
  return `<div class="split"><nav class="wtree">Active Directory Sites and Services › Sites${tree}</nav><div class="wmain">${main}</div></div>`;
};
APPS.dssite.bind = root => {
  const s = st('dssite'); if (s.dc) see('sites ' + s.dc);
  on(root, '[data-ssdc]', 'onclick', b => { s.dc = b.dataset.ssdc; s.cn = null; s.del = false; redraw(); });
  on(root, '[data-sscn]', 'onclick', b => { s.cn = b.dataset.sscn; redraw(); });
  const e = id => root.querySelector(id);
  if (e('#ssrep')) e('#ssrep').onclick = () => { act('repadmin /replicate ' + s.dc + ' ' + s.cn + ' DC=karakhouse,DC=local'); X().toast('Active Directory Domain Services has replicated the connections.'); };
  if (e('#ssdel')) e('#ssdel').onclick = () => { s.del = true; redraw(); };
  if (e('#ssdelno')) e('#ssdelno').onclick = () => { s.del = false; redraw(); };
  if (e('#ssdelok')) e('#ssdelok').onclick = () => {
    if (!e('#ssperm').checked) { X().toast('Tick "permanently offline" first, or demote the DC normally.'); return; }
    const env = X().env; const conn = Object.keys(dcs(env)).find(n => n !== s.dc && S.dcUp(env, n)) || 'HQ-DC02';
    act('ntdsutil "metadata cleanup" connections "connect to server ' + conn + '" q "remove selected server ' + s.dc + '" q q'); s.dc = null; s.del = false; redraw();
  };
};

/* ---------------- ADSI Edit ---------------- */
APPS.adsiedit = { n: 'ADSI Edit', t: 'AE', c: '#4d4d7a', when: DCAPP };
APPS.adsiedit.view = () => {
  const env = X().env, s = st('adsiedit'); const names = Object.keys(dcs(env));
  const tree = '<div class="small">Default naming context › DC=karakhouse,DC=local › OU=Domain Controllers</div>' + names.map(n => `<button class="${s.dc === n ? 'on' : ''}" data-aedc="${esc(n)}">CN=${esc(n)} › CN=DFSR-LocalSettings › CN=Domain System Volume › CN=SYSVOL Subscription</button>`).join('');
  let main = '<p class="small">Connect to: Default naming context. Expand a domain controller to its SYSVOL Subscription.</p>';
  if (s.dc && dcs(env)[s.dc]) {
    const srv = s.srv || s.dc; const v = S.dcView(env, srv, 'dfsrsub', s.dc); const en = v ? v.val : true;
    main = `<h3>CN=SYSVOL Subscription Properties</h3><p class="small">${esc(SUB(s.dc))}</p>
      <div class="wrow"><span class="small">Connected to (Server):</span><select id="aesrv">${names.map(n => `<option ${n === srv ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      ${table(['Attribute', 'Value'], [['msDFSR-Enabled', en ? 'TRUE' : 'FALSE'], ['msDFSR-Options', String((v && v.opt) || 0)], ['msDFSR-RootPath', 'C:\\Windows\\SYSVOL\\domain'], ['msDFSR-ReplicationGroupGuid', '(Domain System Volume)']].map(r => `<tr><td>${r[0]}</td><td>${esc(r[1])}</td></tr>`))}
      <div class="wrow"><span class="small">Edit msDFSR-Enabled:</span><select id="aeval"><option ${en ? 'selected' : ''}>TRUE</option><option ${en ? '' : 'selected'}>FALSE</option></select><button class="wb" id="aeok">OK</button></div>
      <p class="small">A change here is made on the server you are connected to and reaches the other DCs by AD replication. The DC's DFS Replication service notices it at its next AD poll (or run dfsrdiag pollad on it).</p>`;
  }
  return `<div class="split"><nav class="wtree">ADSI Edit${tree}</nav><div class="wmain">${main}</div></div>`;
};
APPS.adsiedit.bind = root => {
  const s = st('adsiedit'); if (s.dc) see('adsi ' + s.dc);
  on(root, '[data-aedc]', 'onclick', b => { s.dc = b.dataset.aedc; s.srv = null; redraw(); });
  const e = id => root.querySelector(id);
  if (e('#aesrv')) e('#aesrv').onchange = () => { s.srv = val(root, '#aesrv'); redraw(); };
  if (e('#aeok')) e('#aeok').onclick = () => act('Set-ADObject "' + SUB(s.dc) + '" -Replace @{"msDFSR-Enabled"=$' + lc(val(root, '#aeval')) + '} -Server ' + (s.srv || s.dc));
};

/* ---------------- Task Scheduler: the machine's real tasks ---------------- */
const tsView = APPS.taskschd.view;
APPS.taskschd.view = () => {
  const m = cur(); const list = (m.schedTasks || []).filter(t => !t.deleted); if (!list.length) return tsView();
  const s = st('taskschd2'); const t = list.find(x => x.name === s.t);
  const base = tsView().replace(/(<\/tbody><\/table>)/, list.map(x => `<tr class="sel ${s.t === x.name ? 'on' : ''}" data-tst="${esc(x.name)}"><td>${esc(x.path + x.name)}</td><td>${esc(x.state)}</td><td>${esc(x.trigger || '')}</td><td>05/12/2026 10:30</td><td>${esc(x.result === '0x8007052E' && x.state !== 'Disabled' ? 'The user name or password is incorrect. (0x8007052E)' : 'The operation completed successfully. (0x0)')}</td></tr>`).join('') + '$1');
  if (!t) return base.replace('</div></div>', '<p class="small">Select a task to see its properties.</p></div></div>');
  const pane = `<fieldset class="wfs"><legend>${esc(t.name)} Properties (Local Computer)</legend>${kvs([['Location', esc(t.path)], ['Author', esc(t.author || '')], ['Description', esc(t.desc || '')], ['When running the task, use the following user account', esc(/\\/.test(t.user) ? t.user : S.NB + '\\' + t.user)], ['Run whether user is logged on or not', 'Yes (password stored)'], ['Triggers', esc(t.trigger || '')], ['Actions', esc(t.action || '')]])}
    <div class="wrow"><button class="wb" id="tsdis">${t.state === 'Disabled' ? 'Enable' : 'Disable'}</button><button class="wb" id="tsdel">Delete</button></div>
    <fieldset class="wfs"><legend>Change User or Group…</legend><div class="wrow"><input id="tsuser" placeholder="KARAKHOUSE\\account" aria-label="User"><input id="tspw" type="password" placeholder="Password" aria-label="Password"><button class="wb" id="tsok">OK</button></div></fieldset></fieldset>`;
  return base.replace(/<\/div><\/div>$/, pane + '</div></div>');
};
const tsBind = APPS.taskschd.bind;
APPS.taskschd.bind = root => {
  tsBind && tsBind(root); const s = st('taskschd2'); const m = cur(); if ((m.schedTasks || []).length) see('tasks ' + m.name);
  on(root, '[data-tst]', 'onclick', b => { s.t = b.dataset.tst; redraw(); });
  const e = id => root.querySelector(id); const t = (m.schedTasks || []).find(x => x.name === s.t && !x.deleted); if (!t) return;
  if (e('#tsdis')) e('#tsdis').onclick = () => act((t.state === 'Disabled' ? 'Enable' : 'Disable') + '-ScheduledTask -TaskName "' + t.name + '"');
  if (e('#tsdel')) e('#tsdel').onclick = () => { act('Unregister-ScheduledTask -TaskName "' + t.name + '" -Confirm:$false'); s.t = null; redraw(); };
  if (e('#tsok')) e('#tsok').onclick = () => { const u = val(root, '#tsuser'), p = val(root, '#tspw'); if (!u) { X().toast('Type the account to run the task as.'); return; } act('Set-ScheduledTask -TaskName "' + t.name + '" -User ' + u + ' -Password "' + p.replace(/"/g, '`"') + '"'); };
};

/* ---------------- IT password vault: ticket records ---------------- */
if (window.ITDOCS) {
  const page0 = window.ITDOCS.page;
  window.ITDOCS.page = function (path, env, x) {
    const out = page0.call(this, path, env, x);
    if (!(path || '').startsWith('/vault') || !(env.docs && env.docs.vault && env.docs.vault.length)) return out;
    const rows = env.docs.vault.map(d => { const m = /^(.*?)\s*\/\s*(.*)$/.exec(d.text) || [0, d.text, '']; return `<tr><td>${x.esc(d.title)}</td><td>${x.esc(m[1])}</td><td><code>${x.esc(m[2])}</code></td></tr>`; }).join('');
    const i = String(out).lastIndexOf('</tbody></table>'); return i < 0 ? out : out.slice(0, i) + rows + out.slice(i);
  };
}

/* ---------------- start menu and server desktop ---------------- */
// gui.js lists its own start menu groups; add the new tools next to the AD tools there (see gui.js startHtml).

/* ---------------- Explain this step ---------------- */
const EX = window.EXPLAIN && window.EXPLAIN.D;
if (EX) {
  const K = (names, o) => names.split('|').forEach(n => { EX[n.toLowerCase()] = o; });
  K('repadmin', { w: 'Replication admin tool: shows and controls Active Directory replication between domain controllers.', a: ['the sub-command (/replsummary, /showrepl, /syncall, /options, /replicate)', 'the domain controller to act on'], p: { '/replsummary': 'one line per DC: largest delta since the last success and failures', '/showrepl': 'every inbound partner of a DC with the last result and last success', '/syncall': 'replicate now with all partners', '/a': 'all naming contexts (partitions)', '/d': 'show full DC names', '/e': 'across all sites (enterprise), not only the local site', '/p': 'push changes FROM this DC outwards (default is pull)', '/options': 'show or change DSA options; -DISABLE_INBOUND_REPL switches inbound replication back on', '/replicate': 'replicate one partition from one source to one destination' }, y: 'Replication problems make AD look different depending on which DC answers: a reset or new account works on some PCs only.', s: 'Errors such as 8456/8457 (replication disabled), 1722 (DC unreachable), 8524 (DNS lookup failure), 8606/2095 (lingering objects / USN rollback), or "0 failures".' });
  K('dcdiag', { w: 'Domain controller diagnostics: runs the standard health tests on DCs.', p: { '/s:': 'which DC to test', '/e': 'test every DC in the forest', '/q': 'quiet: show only errors', '/test:dns': 'the detailed DNS test (Basc = DNS client settings, RReg = record registration)' }, y: 'One command checks connectivity, advertising, NETLOGON/SYSVOL shares, services, replication, FSMO holders and SYSVOL events.', s: 'Lines like "......................... HQ-DC02 failed test Services" with the reason above them, or nothing with /q when all is well.' });
  K('netdom', { w: 'Domain management tool: query FSMO roles and DCs, verify or reset a computer\'s secure channel.', a: ['the action (query, verify, resetpwd)', 'what to query (fsmo, dc, pdc)'], p: { '/server:': 'the DC to use', '/userd:': 'the domain account to use', '/passwordd:*': 'ask for that account\'s password' }, y: 'netdom query fsmo is the fastest way to see which DC holds which of the five roles.', s: 'Schema master, Domain naming master, PDC, RID pool manager, Infrastructure master and their holders.' });
  K('nltest', { w: 'Net Logon test tool: which DC a computer uses, its secure channel, and DC locator records.', p: { '/dsgetdc:': 'find a DC for the domain the way Windows does (shows the DC and the client site)', '/dclist:': 'list the domain\'s DCs', '/sc_query:': 'show the secure channel state', '/sc_verify:': 'test the secure channel', '/sc_reset:': 'rebuild the secure channel', '/dsregdns': 'register this DC\'s DNS locator (SRV) records again', '/server:': 'run it against another computer' }, y: 'Shows if a PC signs in at the DC of its own site, and whether its trust with the domain works.', s: 'DC: \\\\name, Dc Site Name vs Our Site Name, and Flags (CLOSE_SITE when it is in the same site).' });
  K('ntdsutil', { w: 'Low-level AD DS maintenance tool (interactive; here typed as one line).', a: ['the menu path, each part in quotes', '"q" leaves a menu'], p: { roles: 'FSMO maintenance: transfer or seize roles', 'metadata cleanup': 'remove a dead DC from AD', connections: 'choose the DC to work on', 'connect to server': 'bind to that DC', 'remove selected server': 'delete the dead DC\'s NTDS Settings, computer object and DFSR membership' }, y: 'Used when a DC is gone for good: seize its roles and clean up its leftovers.', s: '"Connected to …", "Removing …" lines, and the server removed.' });
  K('test-computersecurechannel', { w: 'Tests (and with -Repair, fixes) the trust between this computer and the domain.', p: { '-repair': 'reset the computer account password on both sides', '-credential': 'a domain account allowed to reset the computer account' }, y: 'A restored image or snapshot brings back an old machine password: "the trust relationship failed".', s: 'True / False; after -Repair, True.' });
  K('reset-computermachinepassword', { w: 'Resets this computer\'s account password with a DC.', p: { '-server': 'the DC to use', '-credential': 'a domain account that may reset it' }, y: 'Fixes a broken secure channel without leaving and rejoining the domain.', s: 'No output when it works.' });
  K('move-addirectoryserveroperationmasterrole', { w: 'Moves FSMO roles to another domain controller.', p: { '-identity': 'the DC that will get the roles', '-operationmasterrole': 'which roles: SchemaMaster, DomainNamingMaster, PDCEmulator, RIDMaster, InfrastructureMaster', '-force': 'SEIZE: take the roles without the old holder (only when it is dead for good)' }, y: 'Transfer while the holder is online; seize only when it will never come back.', s: 'No output for a transfer; seize warnings with -Force.' });
  K('get-addomaincontroller', { w: 'Lists domain controllers or finds one the way a client would.', p: { '-filter': '* = every DC', '-discover': 'locate a DC like Windows does', '-server': 'a specific DC' }, y: 'Shows each DC with its site, IP, OS, GC and FSMO roles.', s: 'Name, Site, IPv4Address, IsGlobalCatalog, OperationMasterRoles.' });
  K('get-addomain|get-adforest', { w: 'Shows domain (or forest) settings, including who holds the FSMO roles.', y: 'PDCEmulator, RIDMaster and InfrastructureMaster are domain roles; SchemaMaster and DomainNamingMaster are forest roles.', s: 'The role holders and the list of DCs / sites.' });
  K('get-adreplicationfailure|get-adreplicationpartnermetadata', { w: 'PowerShell view of replication failures / partner status.', a: ['the DC (or * for all)'], y: 'Same data as repadmin, as objects.', s: 'Partner, FailureCount, LastError, FirstFailureTime / LastReplicationSuccess.' });
  K('install-addsdomaincontroller', { w: 'Promotes this server to a domain controller in an existing domain.', p: { '-domainname': 'the domain to join as a DC', '-sitename': 'the AD site it belongs to', '-installdns': 'also install the DNS server role', '-credential': 'a Domain Admin account' }, y: 'Rebuild a DC (after a forced demotion) or add a new one.', s: 'Success, then a restart; the DC replicates AD and SYSVOL from a partner.' });
  K('uninstall-addsdomaincontroller', { w: 'Demotes a domain controller.', p: { '-forceremoval': 'demote without contacting other DCs (leaves metadata to clean up)', '-demoteoperationmasterrole': 'allow demotion even if it holds FSMO roles' }, y: 'Normal demotion removes its own metadata and DNS records; forced is only for a broken DC (e.g. USN rollback).', s: 'Status Success and a restart.' });
  K('dfsrdiag', { w: 'DFS Replication diagnostics.', p: { pollad: 'make DFSR read its configuration from AD now', '/member:': 'which server', backlog: 'files waiting to replicate', replicationstate: 'what is replicating now' }, y: 'After changing the SYSVOL subscription in AD, the DC must notice it (pollad).', s: '"Operation Succeeded"; then DFS Replication events 4114 / 4614 / 4604.' });
  K('dfsrmig', { w: 'Shows or changes the SYSVOL migration state (FRS to DFSR).', p: { '/getglobalstate': 'current state (Eliminated = DFSR only)' }, y: 'Confirms SYSVOL uses DFSR.', s: '"Current DFSR global state: \'Eliminated\'".' });
  K('wmic', { w: 'Command line for WMI; here the DFSR classes.', p: { '/namespace:\\\\root\\microsoftdfs': 'the DFS Replication WMI namespace', dfsrreplicatedfolderinfo: 'state of each replicated folder (4 = Normal, 2 = Initial sync, 5 = In error)', dfsrvolumeconfig: 'per-volume settings', resumereplication: 'restart replication after a dirty shutdown (event 2213)' }, y: 'Event 2213 gives this exact command with the volume GUID.', s: '"Method execution successful", then event 2214.' });
  K('get-adobject|set-adobject', { w: 'Reads / changes any AD object, here the DC\'s SYSVOL Subscription.', p: { '-replace': 'set an attribute: @{"msDFSR-Enabled"=$false}', '-server': 'make the change directly on that DC (no waiting for replication)', '-properties': 'which attributes to show' }, y: 'Setting msDFSR-Enabled FALSE then TRUE on a DC is the non-authoritative SYSVOL sync.', s: 'No output for Set; Get shows msDFSR-Enabled.' });
  K('get-scheduledtask|get-scheduledtaskinfo|set-scheduledtask|disable-scheduledtask|enable-scheduledtask|unregister-scheduledtask', { w: 'Lists, changes, disables or deletes scheduled tasks.', p: { '-taskname': 'the task', '-user': 'the account the task runs as', '-password': 'that account\'s password' }, y: 'A task that runs as a person with an old password locks the account every time it runs (logon type 4).', s: 'TaskName / State; LastTaskResult 0x8007052E = bad user name or password.' });
  K('schtasks', { w: 'Scheduled tasks from the classic command line.', p: { '/query': 'list tasks', '/fo list /v': 'full detail incl. "Run As User"', '/change': 'change a task', '/ru': 'run as this account', '/rp': 'its password', '/disable': 'disable the task', '/delete': 'delete it', '/tn': 'the task name' }, y: 'Find what runs as the locked-out user.', s: 'TaskName, Status, Run As User, Last Result.' });
  K('add-computer|remove-computer', { w: 'Joins / removes this computer to / from the domain.', p: { '-domainname': 'the domain', '-credential': 'an account allowed to join computers', '-restart': 'restart afterwards' }, y: 'Rejoining also fixes a broken trust, but it is slower and needs a restart; Test-ComputerSecureChannel -Repair is usually enough.', s: 'A warning that a restart is needed.' });
  K('net share|get-smbshare', { w: 'Lists the shared folders on this computer.', y: 'A healthy DC shares SYSVOL and NETLOGON; if they are missing, Group Policy and logon scripts fail.', s: 'Share name, resource path and remark.' });
  K('w32tm', { w: 'Windows Time service tool.', p: { '/query /status': 'source, stratum and last sync', '/query /source': 'which server it syncs from', '/query /configuration': 'type (NTP / NT5DS), peers, AnnounceFlags', '/query /peers': 'peer state (Pending = not reachable)', '/monitor': 'offset of every DC', '/stripchart /computer:': 'compare with a server', '/config /manualpeerlist:': 'NTP servers (",0x8" = client mode)', '/syncfromflags:manual': 'use the manual peer list', '/syncfromflags:domhier': 'use the domain hierarchy', '/reliable:yes': 'announce as a reliable source (PDC only)', '/update': 'apply the new configuration', '/resync /rediscover': 'sync now, looking up the peers again' }, y: 'Only the PDC emulator takes time from outside; everyone else follows the domain. Kerberos fails beyond 5 minutes.', s: 'Source: the pool (not "Local CMOS Clock"), offsets near 0.' });
}
})();
