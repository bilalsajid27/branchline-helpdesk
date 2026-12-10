/* Branchline Help Desk: Remote Server Administration Tools (load after dcgui.js, before explorer.js).
   A technician has the AD consoles on every Windows computer they sign in to, like a real IT build with RSAT:
   - Active Directory Users and Computers, DNS Manager, Group Policy Management, AD Sites and Services, ADSI Edit
   - Active Directory Domains and Trusts (domain naming master)
   - typing dsa.msc, dnsmgmt.msc, gpmc.msc, dssite.msc, adsiedit.msc, domain.msc (and the other .msc consoles) in PowerShell opens the console
   Every console action runs the same PowerShell as the terminal, so findings and fixes count either way. */
(function () {
'use strict';
const S = window.SIM, GUI = window.GUI; if (!S || !GUI) return;
const APPS = GUI.apps, h = GUI.h; const { esc, st, act, kvs, table, on, redraw, cur, quiet } = h;
const X = () => h.X();
const RSAT = m => m.role === 'server' || m.role === 'workstation';
['aduc', 'gpmc', 'dns', 'dssite', 'adsiedit'].forEach(k => { if (APPS[k]) APPS[k].when = RSAT; });

/* ---------------- Active Directory Domains and Trusts ---------------- */
APPS.adtrusts = { n: 'Active Directory Domains and Trusts', s: 'AD Domains & Trusts', t: 'DT', c: '#5a4a8a', when: RSAT };
const online = n => { const env = X().env, m = env.machines[n]; if (!m || m.up === false) return false; if (env.dc && env.dc.active && !S.dcUp(env, n)) return false; if (!(env.dc && env.dc.active) && !m.services.NTDS) return false; return !!S.reach(env, cur(), m.ip).ok; };
const dcList = () => { const env = X().env; return env.dc && env.dc.active ? Object.keys(env.dc.dcs) : ['HQ-DC01', 'HQ-DC02'].filter(n => env.machines[n]); };
APPS.adtrusts.view = () => {
  const s = st('adtrusts'), env = X().env; const f = (env.dc && env.dc.fsmo) || {}; const holder = f.naming || 'HQ-DC01';
  const conn = s.dc && online(s.dc) ? s.dc : (dcList().find(online) || null);
  let main = `${table(['Name', 'Type'], [`<tr class="sel ${s.dom ? 'on' : ''}" data-dtdom="1"><td>🌐 ${esc(S.DOMAIN)}</td><td>domainDNS</td></tr>`])}`;
  if (s.dom) main += `<fieldset class="wfs"><legend>${esc(S.DOMAIN)} Properties</legend><div class="wtabs"><button aria-selected="true">Trusts</button></div>${kvs([['Domains trusted by this domain (outgoing trusts)', '(none)'], ['Domains that trust this domain (incoming trusts)', '(none)'], ['Domain functional level', 'Windows Server 2016'], ['Forest functional level', 'Windows Server 2016']])}</fieldset>`;
  if (s.ops) main += `<fieldset class="wfs"><legend>Operations Master</legend><p class="small">The domain naming operations master ensures that domain names are unique. Only one Active Directory Domain Controller in the enterprise performs this role.</p>
    ${kvs([['Domain naming operations master', esc(holder + '.' + S.DOMAIN)]])}
    <div class="wrow"><label>Connected Domain Controller: <select id="dtdc">${dcList().map(n => `<option value="${esc(n)}" ${n === conn ? 'selected' : ''}>${esc(n)}${online(n) ? '' : ' (unavailable)'}</option>`).join('')}</select></label><button class="wb" id="dtchg" ${conn && conn !== holder ? '' : 'disabled'}>Change…</button><button class="wb" id="dtclose">Close</button></div>
    <p class="small">Change transfers the role to the connected DC. The current holder must be online; seizing needs ntdsutil or Move-ADDirectoryServerOperationMasterRole -Force. The Schema master is moved with the Active Directory Schema console or PowerShell.</p></fieldset>`;
  return `<div class="smbar"><span><button class="mb" data-na="File">File</button><button class="mb" id="dtact">Action</button><button class="mb" data-na="View">View</button><button class="mb" data-na="Help">Help</button></span><span class="tb"><button class="wb sm" id="dtopsb">Operations Master…</button></span></div>
    ${s.menu ? `<div class="mdrop"><button id="dtopsm">Operations Master…</button><button data-na="Raise Forest Functional Level…">Raise Forest Functional Level…</button><button data-na="Properties">Properties</button></div>` : ''}
    <div class="split"><nav class="wtree">Active Directory Domains and Trusts [${esc(conn ? conn + '.' + S.DOMAIN : 'not connected')}]<button class="${s.dom ? 'on' : ''}" data-dtdom="1">🌐 ${esc(S.DOMAIN)}</button></nav><div class="wmain">${main}</div></div>`;
};
APPS.adtrusts.bind = root => {
  const s = st('adtrusts'); const e = x => root.querySelector(x);
  on(root, '[data-dtdom]', 'onclick', () => { s.dom = !s.dom; redraw(); });
  on(root, '[data-na]', 'onclick', b => { s.menu = false; X().toast(b.dataset.na + ' is not needed for these tickets.'); redraw(); });
  if (e('#dtact')) e('#dtact').onclick = () => { s.menu = !s.menu; redraw(); };
  const ops = () => { s.menu = false; s.ops = true; quiet('Get-ADForest'); redraw(); };
  if (e('#dtopsb')) e('#dtopsb').onclick = ops; if (e('#dtopsm')) e('#dtopsm').onclick = ops;
  if (e('#dtclose')) e('#dtclose').onclick = () => { s.ops = false; redraw(); };
  if (e('#dtdc')) e('#dtdc').onchange = () => { s.dc = e('#dtdc').value; redraw(); };
  if (e('#dtchg')) e('#dtchg').onclick = () => { const n = e('#dtdc').value; if (!online(n)) { X().toast('The server ' + n + ' is unavailable.'); return; } const r = act('Move-ADDirectoryServerOperationMasterRole -Identity ' + n + ' -OperationMasterRole DomainNamingMaster', 'Active Directory Domains and Trusts'); if (!(r && r.e)) X().toast('The operations master role was successfully transferred to ' + n + '.'); };
};

/* ---------------- Active Directory Schema (hidden until schmmgmt.dll is registered, as on real Windows) ---------------- */
APPS.schema = { n: 'Active Directory Schema', s: 'AD Schema', t: 'SC', c: '#4a3a6a', when: m => RSAT(m) && !!m.schmmgmt };
APPS.schema.view = () => {
  const s = st('schema'), env = X().env; const f = (env.dc && env.dc.fsmo) || {}; const holder = f.schema || 'HQ-DC01';
  const conn = s.dc && online(s.dc) ? s.dc : (dcList().find(online) || null);
  return `<div class="split"><nav class="wtree">Active Directory Schema [${esc(conn ? conn + '.' + S.DOMAIN : 'not connected')}]<button>📁 Classes</button><button>📁 Attributes</button></nav><div class="wmain">
    <fieldset class="wfs"><legend>Change Schema Master</legend><p class="small">The schema master manages modifications to the schema. Only one server in the enterprise performs this role.</p>
    ${kvs([['Current schema master (online)', esc(holder + '.' + S.DOMAIN)]])}
    <div class="wrow"><label>Connected Domain Controller: <select id="scdc">${dcList().map(n => `<option value="${esc(n)}" ${n === conn ? 'selected' : ''}>${esc(n)}${online(n) ? '' : ' (unavailable)'}</option>`).join('')}</select></label><button class="wb" id="scchg" ${conn && conn !== holder ? '' : 'disabled'}>Change</button></div>
    <p class="small">Right-click Active Directory Schema › Operations Master. The role moves to the connected DC; its current holder must be online.</p></fieldset></div></div>`;
};
APPS.schema.onopen = () => quiet('Get-ADForest');
APPS.schema.bind = root => {
  const s = st('schema'); const e = x => root.querySelector(x);
  if (e('#scdc')) e('#scdc').onchange = () => { s.dc = e('#scdc').value; redraw(); };
  if (e('#scchg')) e('#scchg').onclick = () => { const n = e('#scdc').value; if (!online(n)) { X().toast('The server ' + n + ' is unavailable.'); return; } const r = act('Move-ADDirectoryServerOperationMasterRole -Identity ' + n + ' -OperationMasterRole SchemaMaster', 'Active Directory Schema'); if (!(r && r.e)) X().toast('The schema master role was successfully transferred to ' + n + '.'); };
};
S.reg('regsvr32 regsvr32.exe', c => {
  const f = String(c.t.slice(1).find(x => !/^[\/-]/.test(x)) || '').toLowerCase();
  if (!f) return S.E('RegSvr32: Usage: regsvr32 [/u] [/s] <dllname>');
  if (/^schmmgmt(\.dll)?$/.test(f)) { c.m.schmmgmt = !/\s[\/-]u\b/i.test(c.raw); return c.m.schmmgmt ? 'DllRegisterServer in schmmgmt.dll succeeded. (Active Directory Schema is now in Start › Windows Administrative Tools.)' : 'DllUnregisterServer in schmmgmt.dll succeeded.'; }
  return S.E('RegSvr32: The module "' + f + '" failed to load. Make sure the binary is stored at the specified path.');
});

/* ---------------- .msc shortcuts typed in PowerShell or Run ---------------- */
const MSC = { 'dsa.msc': 'aduc', 'dnsmgmt.msc': 'dns', 'gpmc.msc': 'gpmc', 'dssite.msc': 'dssite', 'adsiedit.msc': 'adsiedit', 'domain.msc': 'adtrusts', 'dhcpmgmt.msc': 'dhcp', 'eventvwr.msc': 'events', 'services.msc': 'services', 'compmgmt.msc': 'compmgmt', 'taskschd.msc': 'taskschd', 'servermanager': 'srvmgr', 'servermanager.exe': 'srvmgr', 'wf.msc': 'firewall', 'ncpa.cpl': 'netconn', 'timedate.cpl': 'datetime', 'sysdm.cpl': 'sysprops', 'taskmgr': 'taskmgr', 'printmanagement.msc': 'printers' };
S.reg(Object.keys(MSC).filter(k => !/\s/.test(k)).join(' ') + ' mmc mmc.exe', c => {
  let k = String(c.t[0] || '').toLowerCase(); if (/^mmc(\.exe)?$/.test(k)) k = String(c.t[1] || '').toLowerCase();
  const a = MSC[k]; if (!a) return S.E(c.t[0] + ' : The snap-in or console could not be found. Try dsa.msc, dnsmgmt.msc, gpmc.msc, dssite.msc, adsiedit.msc, domain.msc, services.msc, eventvwr.msc.');
  if (!APPS[a] || !APPS[a].when(c.m)) return S.E(c.t[0] + ' : ' + ((APPS[a] || {}).n || a) + ' is not available on ' + c.m.name + '.');
  return { out: '', gui: a };
});
if (S.commandNames) S.commandNames.push('regsvr32', 'dsa.msc', 'dnsmgmt.msc', 'gpmc.msc', 'dssite.msc', 'adsiedit.msc', 'domain.msc', 'services.msc', 'eventvwr.msc', 'compmgmt.msc', 'taskschd.msc', 'dhcpmgmt.msc');

/* ---------------- Explain this step ---------------- */
const EX = window.EXPLAIN && window.EXPLAIN.D;
if (EX) {
  const K = (names, o) => names.split('|').forEach(n => { EX[n.toLowerCase()] = o; });
  K('dsa.msc', { w: 'Opens Active Directory Users and Computers, the main console for user, group and computer accounts.', y: 'Most account work (unlock, reset password, enable/disable, group membership, moving a PC to the right OU) is done here by help desk staff. Action › Change Domain Controller lets you look at the directory as one particular DC sees it.', s: 'The console window with the domain tree on the left.' });
  K('dnsmgmt.msc', { w: 'Opens DNS Manager, the console for the DNS server and its zones and records.', y: 'Check or fix a Host (A) record, look at the DC locator (SRV) records under _msdcs, or remove a stale Name Server record.', s: 'The DNS console with Forward Lookup Zones.' });
  K('gpmc.msc', { w: 'Opens Group Policy Management.', y: 'See which GPOs exist and which OUs they are linked to.', s: 'GPOs and their links.' });
  K('dssite.msc', { w: 'Opens Active Directory Sites and Services.', y: 'Sites, DCs, their replication connections (NTDS Settings), Replicate Now, and deleting a dead DC.', s: 'Sites › Servers › NTDS Settings.' });
  K('adsiedit.msc', { w: 'Opens ADSI Edit, a low-level editor for any attribute of any AD object.', y: 'Used for things the normal consoles do not show, such as msDFSR-Enabled on a DC\'s SYSVOL subscription. Change only what you mean to change.', s: 'The naming contexts and object attributes.' });
  K('domain.msc', { w: 'Opens Active Directory Domains and Trusts.', y: 'Shows trusts and the domain naming operations master (one of the two forest-wide FSMO roles).', s: 'The domain and its Operations Master dialog.' });
  K('regsvr32', { w: 'Registers a DLL with Windows.', a: ['the DLL to register (here schmmgmt.dll, the Active Directory Schema snap-in)'], p: { '/u': 'unregister instead', '/s': 'silent, no message box' }, y: 'The Active Directory Schema console is hidden by default; registering schmmgmt.dll makes it available so you can see or move the Schema master.', s: '"DllRegisterServer in schmmgmt.dll succeeded."' });
  K('services.msc|eventvwr.msc|compmgmt.msc|taskschd.msc|dhcpmgmt.msc', { w: 'Opens the matching Windows management console.', y: 'The graphical version of the same checks you can do with PowerShell.', s: 'The console window.' });
}
})();
