/* Branchline Help Desk: UI. Data comes from scenarios.js, the world from engine.js. */
{
const S = window.SIM, SC = window.SCENARIOS;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), modal = $('#modal');
const KEY = 'branchline-helpdesk-v1';
const RANKS = [[0, 'Trainee'], [400, 'L1 Support Technician'], [1200, 'L2 Support Specialist'], [2600, 'L3 Systems Engineer'], [4200, 'Shift Lead']];
const TIERS = { 1: 'L1', 2: 'L2', 3: 'L3' };
const STEPS = ['Claim', 'Investigate', 'Talk to user', 'Fix', 'Verify', 'Document'];

let store = load();
function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.done ? v : { done: {} }; } catch (e) { return { done: {} }; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* storage unavailable: progress lasts for this visit only */ } }
const sessions = {};
let filt = { tier: 0, cat: 'All', hideDone: false };
let ss = null; // active session

function total() { return Object.values(store.done).reduce((a, d) => a + (d.best || 0), 0); }
function rank(p) {
  let i = 0; RANKS.forEach((r, j) => { if (p >= r[0]) i = j; });
  const next = RANKS[i + 1];
  return { name: RANKS[i][1], next: next ? next[1] : null, need: next ? next[0] - p : 0, pct: next ? Math.round((p - RANKS[i][0]) / (next[0] - RANKS[i][0]) * 100) : 100 };
}
function stats() {
  const p = total(), r = rank(p), n = Object.keys(store.done).length;
  const pc = SC.length ? Math.round(n / SC.length * 100) : 0;
  $('#stats').innerHTML = `<span>Rank <b>${esc(r.name)}</b></span><span>Score <b>${p}</b></span><span>Completed <b>${n}/${SC.length} (${pc}%)</b></span><span>Remaining <b>${SC.length - n}</b></span>`;
}
function toast(t) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d);
  setTimeout(() => d.remove(), 3200);
}

/* ---------------- queue ---------------- */
const ICONS = [
  '<path d="M5 4h14v16H5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12l2 2 4-4" stroke="#e8251a" stroke-width="2.4" fill="none"/>',
  '<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5 5" stroke="#e8251a" stroke-width="2.6"/>',
  '<path d="M3 5h14v9H8l-4 4v-4H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M19 9h2v9h-2v3l-3-3h-5" fill="none" stroke="#e8251a" stroke-width="2"/>',
  '<path d="M14 4a5 5 0 0 0-5 6L3 16l3 3 6-6a5 5 0 0 0 6-5l-3 2-3-3z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="6" r="1.6" fill="#e8251a"/>',
  '<path d="M4 13l5 5L20 6" fill="none" stroke="#e8251a" stroke-width="2.8"/>',
  '<path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12h7M9 16h5" stroke="#e8251a" stroke-width="2"/>'
];
const FLOWTXT = ['Pick a ticket from the queue', 'Use the desktop tools or PowerShell', 'Ask questions, guide them', 'Change what is broken', 'User confirms it works', 'Root cause and notes'];

function renderQueue() {
  ss = null; if (window.TUTOR) window.TUTOR.sync(); if (location.hash !== '#queue') history.replaceState(null, '', '#queue');
  stats();
  const p = total(), r = rank(p);
  const cats = ['All', ...new Set(SC.map(s => s.cat))];
  const match = s => (!filt.tier || s.tier === filt.tier) && (filt.cat === 'All' || s.cat === filt.cat);
  const list = SC.filter(s => match(s) && !store.done[s.id]), doneList = SC.filter(s => match(s) && store.done[s.id]);
  const count = t => SC.filter(s => !t || s.tier === t).length;
  app.innerHTML = `
  <section class="band hero">
    <div>
      <h1>Work a full support shift at a food chain with 6 branches</h1>
      <p>Karak House (a fictional chain) runs tills, kitchen printers, FBR fiscal receipts, an ERP, Active Directory, branch routers, switches and Wi-Fi across Lahore, Karachi, Islamabad and Rawalpindi. Claim a ticket, work on a simulated Windows desktop (Server Manager, AD Users and Computers, DNS, DHCP, Event Viewer, Services, PowerShell and more), talk to the user, fix the cause, have them confirm it and write it up. Stuck? Each ticket has step-by-step hints.</p>
    </div>
    <div class="rankbox">
      <div class="small">Your rank</div>
      <div class="r">${esc(r.name)}</div>
      <div class="bar" role="progressbar" aria-valuenow="${r.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${r.pct}%"></i></div>
      <div class="small">${r.next ? `${r.need} points to ${esc(r.next)}` : 'Top rank reached'} · ${p} points · ${Object.keys(store.done).length} of ${SC.length} tickets resolved</div>
    </div>
    ${progressHtml()}
    <div class="flow" aria-label="How a ticket works">${STEPS.map((s, i) => `<div><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">${ICONS[i]}</svg><b>${s}</b><span>${FLOWTXT[i]}</span></div>`).join('')}</div>
  </section>
  <section class="band">
    <div class="qhead"><h2>Shift queue</h2><span class="small">Saturday 5 December 2026 · ${list.length} open ticket${list.length === 1 ? '' : 's'} shown</span></div>
    <div class="filters">
      ${[0, 1, 2, 3].map(t => `<button class="chip" data-tier="${t}" aria-pressed="${filt.tier === t}">${t ? TIERS[t] + (t === 1 ? ' beginner' : t === 2 ? ' intermediate' : ' advanced') : 'All levels'} (${count(t)})</button>`).join('')}
      <select class="chip" id="cat" aria-label="Category">${cats.map(c => `<option ${c === filt.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    </div>
    <div class="list">${list.length ? list.map(rowHtml).join('') : '<div class="empty">' + (doneList.length ? 'Every ticket that matches these filters is completed. See Completed below.' : 'No tickets match these filters.') + '</div>'}</div>
  </section>
  <section class="band" id="completed">
    <div class="qhead"><h2>Completed</h2><span class="small">${doneList.length} ticket${doneList.length === 1 ? '' : 's'} · Redo starts the ticket again from a fresh machine; your best score is kept</span></div>
    <div class="list">${doneList.length ? doneList.map(doneHtml).join('') : '<div class="empty">Resolved tickets move here. You have not completed any ticket' + (filt.tier || filt.cat !== 'All' ? ' that matches these filters' : '') + ' yet.</div>'}</div>
  </section>
  <footer class="foot"><span>Progress is saved in this browser only. Everything here is simulated: names, machines, servers and commands are fictional practice material.</span><button class="linkbtn" id="reset">Reset all progress</button></footer>`;
  app.querySelectorAll('[data-tier]').forEach(b => b.onclick = () => { filt.tier = +b.dataset.tier; renderQueue(); });
  $('#cat').onchange = e => { filt.cat = e.target.value; renderQueue(); };
  app.querySelectorAll('[data-redo]').forEach(b => b.onclick = e => { e.stopPropagation(); redo(b.dataset.redo); });
  app.querySelectorAll('[data-pcat]').forEach(b => b.onclick = () => { filt.cat = b.dataset.pcat; filt.tier = 0; renderQueue(); });
  $('#reset').onclick = () => confirmBox('Reset all progress?', 'This clears every score and resolved ticket saved in this browser.', 'Reset', () => { store = { done: {} }; save(); Object.keys(sessions).forEach(k => delete sessions[k]); renderQueue(); });
  app.querySelectorAll('button.tk').forEach(b => b.onclick = () => openTicket(b.dataset.id));
  app.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openTicket(b.dataset.open));
  window.scrollTo(0, 0);
}
function progressHtml() {
  const n = Object.keys(store.done).length, all = SC.length, pc = all ? Math.round(n / all * 100) : 0;
  const bar = (d, t) => `<div class="pbar" role="progressbar" aria-valuenow="${t ? Math.round(d / t * 100) : 0}" aria-valuemin="0" aria-valuemax="100"><i style="width:${t ? Math.round(d / t * 100) : 0}%"></i></div>`;
  const lv = [1, 2, 3].map(t => { const a = SC.filter(s => s.tier === t), d = a.filter(s => store.done[s.id]).length; return `<div class="plv"><span class="tier t${t}">${TIERS[t]}</span><b>${a.length ? Math.round(d / a.length * 100) : 0}%</b>${bar(d, a.length)}<small>${d} done · ${a.length - d} remaining</small></div>`; }).join('');
  const cats = [...new Set(SC.map(s => s.cat))].map(c => { const a = SC.filter(s => s.cat === c), d = a.filter(s => store.done[s.id]).length; return { c, a: a.length, d }; });
  return `<div class="progbox" aria-label="Your progress"><div class="phead"><div><div class="small">Completed</div><div class="pbig">${pc}%</div></div><div class="small">${n} of ${all} tickets done<br><b>${all - n} remaining</b></div></div>${bar(n, all)}
    <div class="plvs">${lv}</div>
    <details class="pcats"><summary>Progress by topic (${cats.filter(x => x.d === x.a).length} of ${cats.length} topics complete)</summary><table>${cats.map(x => `<tr><td><button class="linkbtn" data-pcat="${esc(x.c)}">${esc(x.c)}</button></td><td>${x.d}/${x.a}</td><td class="pcell">${bar(x.d, x.a)}</td><td>${x.a - x.d ? (x.a - x.d) + ' left' : '✓ done'}</td></tr>`).join('')}</table></details></div>`;
}
function doneHtml(s) {
  const d = store.done[s.id];
  return `<div class="tk done" ><span class="id">${esc(s.id)}</span><span class="tier t${s.tier}">${TIERS[s.tier]}</span>
  <span><span class="t">${esc(s.title)}</span><br><span class="sub">${esc(s.cat)} · ${esc(s.branch)} · best ${d.best} · last ${d.last != null ? d.last : d.best} · ${d.attempts || 1} attempt${(d.attempts || 1) > 1 ? 's' : ''}</span></span>
  <span class="st done">Completed</span><span class="drow"><button class="btn ghost sm" data-open="${esc(s.id)}">Review</button><button class="btn red sm" data-redo="${esc(s.id)}">Redo</button></span></div>`;
}
function redo(id) { delete sessions[id]; openTicket(id); toast('Fresh start: the machines are back in their broken state. Your best score stays saved.'); }
function rowHtml(s) {
  const d = store.done[s.id], live = sessions[s.id];
  const st = d ? `<span class="st done">Resolved · best ${d.best}</span>` : live && live.claimed ? '<span class="st prog">In progress</span>' : '<span class="st">New</span>';
  return `<button class="tk" data-id="${esc(s.id)}"><span class="id">${esc(s.id)}</span><span class="tier t${s.tier}">${TIERS[s.tier]}</span>
  <span><span class="t">${esc(s.title)}</span><br><span class="sub">${esc(s.cat)} · ${esc(s.branch)} · ${esc(s.reporter.name)}</span></span>
  <span class="pri ${esc(s.priority)}">${esc(s.priority)}</span>${st}</button>`;
}

/* ---------------- session ---------------- */
function newSession(sc) {
  const env = S.newEnv(); sc.setup(env); env.cur = env.home = sc.start;
  return { sc, env, claimed: false, hints: 0, chat: [], found: [], asked: [], talked: false, verified: false, term: [], hist: [], hi: -1, tab: 'desk', receipt: null, receiptSeen: 0, cause: -1, notes: '', closed: false, start: Date.now() };
}
function openTicket(id) {
  const sc = SC.find(s => s.id === id); if (!sc) return renderQueue();
  ss = sessions[id] || (sessions[id] = newSession(sc));
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  renderTicket(); window.scrollTo(0, 0);
}
function claim() {
  ss.claimed = true;
  ss.term.push({ c: 'd', t: ss.sc.banner + '\nType help for the command list. Actions you take in the desktop tools are logged here as the equivalent PowerShell command. Like a real service desk, the ticket only tells you what the user reported: look up IP addresses, standards, recent changes and passwords yourself (Browser > Intranet: Servers & devices, Network standards, Change calendar, Password vault), or with DNS, Active Directory and the devices themselves.' + (ss.sc.start === 'HQ-IT-01' ? ' Use Remote Desktop (or Enter-PSSession <computer>) to work on another machine.' : '') });
  ss.chat.push({ who: 'sys', t: 'You claimed ' + ss.sc.id + '. ' + ss.sc.reporter.name + ' is on chat.' }, { who: 'u', t: ss.sc.chat.open });
  renderTicket();
}
function stepState() {
  return [ss.claimed, ss.found.length > 0, ss.talked, ss.verified || ss.closed, ss.verified, ss.closed];
}

/* ---------------- ticket view ---------------- */
function renderTicket() {
  stats();
  const sc = ss.sc, on = stepState();
  app.innerHTML = `
  <section class="tkhead">
    <div class="row"><button class="back" id="back">← Queue</button><span class="tier t${sc.tier}">${TIERS[sc.tier]}</span><span class="small">${esc(sc.id)} · ${esc(sc.cat)} · <span class="pri ${esc(sc.priority)}">${esc(sc.priority)}</span>${store.done[sc.id] ? ' · best score ' + store.done[sc.id].best : ''}</span></div>
    <h1>${esc(sc.title)}</h1>
    <div class="steps" aria-label="Progress">${STEPS.map((s, i) => `<span class="${on[i] ? 'on' : ''}">${on[i] ? '✓ ' : ''}${s}</span>`).join('')}</div>
  </section>
  <div class="ws">
    <aside class="rail">
      <div class="card"><h3>Ticket</h3><p>${esc(sc.body)}</p>
        <dl class="meta"><dt>Reported by</dt><dd>${esc(sc.reporter.name)}, ${esc(sc.reporter.role)}</dd><dt>Branch</dt><dd>${esc(sc.branch)}</dd><dt>Start on</dt><dd>${esc(sc.start)}</dd></dl></div>
      <div class="card"><h3>Findings <span class="small">${ss.found.length}/${sc.evidence.length}</span></h3><div id="finds"></div></div>
      <div class="card hints"><h3>Hints <span class="small" id="hintcount"></span></h3><div id="hints"></div></div>
    </aside>
    <section class="main" id="main"></section>
  </div>`;
  $('#back').onclick = renderQueue;
  const dn = store.done[sc.id]; if (dn) { const b = document.createElement('div'); b.className = 'donebar'; b.innerHTML = `<span>✓ You completed this ticket before (best score ${dn.best}).${ss.claimed ? ' This is a new attempt.' : ''}</span><button class="btn red sm" id="redo1">Redo from scratch</button>`; const r = app.querySelector('.row'); if (r) r.after(b); $('#redo1').onclick = () => redo(sc.id); }
  renderFinds(); renderHints(); renderMain();
  if (window.TUTOR) window.TUTOR.sync();
}
/* where to look for a finding you have not logged yet (GUI first, then the command) */
const CLUES = [
  [/eventlog|winevent/, src => { const log = /security/.test(src) ? 'Security' : /system/.test(src) ? 'System' : /application/.test(src) ? 'Application' : 'Windows'; return 'Check the ' + log + ' event log: Event Viewer > Windows Logs > ' + log + ' (PowerShell: Get-EventLog -LogName ' + (log === 'Windows' ? 'System' : log) + ' -Newest 20)'; }],
  [/search-adaccount|get-aduser|net user/, () => 'Look at the user account in Active Directory Users and Computers (Account tab), or Get-ADUser <user> -Properties *'],
  [/get-adprincipalgroupmembership|get-adgroupmember/, () => 'Check group membership: ADUC > the user > Member Of tab (Get-ADPrincipalGroupMembership <user>)'],
  [/get-adcomputer/, () => 'Find the computer object in ADUC and check its OU (Get-ADComputer <name>)'],
  [/get-gpo|gpresult|group policy/, () => 'Check which Group Policies apply: Group Policy Management, or gpresult /r on the PC'],
  [/get-service|sc\\s\+query|services/, () => 'Check the service: Services app (or Get-Service)'],
  [/get-printjob/, () => 'Look at the print queue: Printers & Scanners > Open queue (Get-PrintJob -PrinterName <printer>)'],
  [/get-printerport/, () => 'Check the printer port: Printers & Scanners > printer properties > Ports (Get-PrinterPort)'],
  [/get-printconfiguration/, () => 'Check the printer preferences (paper size): printer properties > Preferences (Get-PrintConfiguration)'],
  [/get-printer|testprint/, () => 'Check the printer status: Printers & Scanners (Get-Printer), or a test print'],
  [/posctl\\s\+fiscal/, () => 'Check the FBR fiscal tab in the KH POS Console (posctl fiscal)'],
  [/posctl/, () => 'Open the KH POS Console and read its status (posctl status)'],
  [/pos\\\.ini/, () => 'Read the till configuration file C:\\KH\\POS\\pos.ini (File Explorer, or type C:\\KH\\POS\\pos.ini)'],
  [/tasklist|get-process/, () => 'Look at running processes: Task Manager (tasklist)'],
  [/mpcomputerstatus|mpthreat/, () => 'Open Windows Security > Virus & threat protection (Get-MpComputerStatus / Get-MpThreatDetection)'],
  [/ipconfig|dnsclientserveraddress|netipconfiguration/, () => 'Check the PC\'s IP settings: Network Connections > adapter > Details (ipconfig /all)'],
  [/nslookup|dnsserverresourcerecord/, () => 'Check name resolution: nslookup <name>, or the record in DNS Manager'],
  [/1433/, () => 'Test the database port: Test-NetConnection <server> -Port 1433'],
  [/ping|tracert|test-netconnection|tnc/, () => 'Test reachability: ping (or Test-NetConnection) the device or server named in the ticket'],
  [/dhcpserverv4scopestatistics|dhcpserverv4lease/, () => 'Check the DHCP scope on the branch server: DHCP console > Scope > Address Leases / Statistics'],
  [/get-date|w32tm/, () => 'Compare the clock: Date & Time (Get-Date, w32tm /query /status)'],
  [/signinlog/, () => 'Check the sign-in log for the user in KH Mail Admin (Get-SignInLog <user>)'],
  [/inboxrule/, () => 'Check the mailbox\'s inbox rules (Get-InboxRule <user>)'],
  [/messagetrace|mailheader|mailmessage/, () => 'Inspect the suspicious email: KH Mail Admin > message headers and trace'],
  [/erpadmin/, () => 'Look it up in the KH ERP Admin tool (erpadmin ...)'],
  [/pssession|mstsc|rdp/, () => 'Connect to the computer named in the ticket (Remote Desktop) and look there'],
  [/browse/, () => 'Open the device\'s web page in the browser'],
  [/\^ssh|sh\.\*|show/, () => 'Connect to the router/switch with ssh and use show commands (show ip int brief, show run, show log)'],
  [/cmdkey/, () => 'Check saved credentials: Credential Manager (cmdkey /list)'],
  [/get-package/, () => 'Check installed software: Settings > Apps (Get-Package)'],
  [/dir|childitem/, () => 'Look at the files in the folder named in the ticket (File Explorer, dir)']
];
function clueFor(e) { if (e.clue) return e.clue; const src = e.re.source.toLowerCase(); const hit = CLUES.find(([re]) => re.test(src)); return (hit ? hit[1](src) : 'Investigate with the tools the hints mention') + (e.on ? ' on ' + e.on : ''); }
function renderFinds() {
  const el = $('#finds'); if (!el) return;
  const ev = ss.sc.evidence; const miss = ev.map((e, i) => i).filter(i => !ss.found.includes(i));
  el.innerHTML = (ss.found.length ? `<ul class="find">${ss.found.map(i => `<li>${esc(ev[i].note)}</li>`).join('')}</ul>` : '<p class="small">Investigate to collect evidence. Findings earn points (any tool that shows the fact counts: the console, Event Viewer, PowerShell, chat).</p>')
    + (miss.length ? `<details class="clues"><summary>Still to find (${miss.length}): where to look</summary><ul>${miss.map(i => `<li>${esc(clueFor(ev[i]))}</li>`).join('')}</ul></details>` : ev.length ? '<p class="small pos">All findings logged.</p>' : '');
}
function hintHtml(h, i) { return esc(h) + (window.EXPLAIN ? window.EXPLAIN.html(h) : '') + (window.TUTOR ? `<button class="tutorwhy" type="button" data-hint="${i}">Ask the tutor why</button>` : ''); }
function renderHints() {
  const el = $('#hints'); if (!el) return;
  const h = ss.sc.hints;
  const hc = $('#hintcount'); if (hc) hc.textContent = ss.hints + '/' + h.length + ' used · each costs 10%';
  el.innerHTML = (ss.hints ? `<ol>${h.slice(0, ss.hints).map((x, i) => `<li>${hintHtml(x, i)}</li>`).join('')}</ol>` : '<p class="small">Try first. If you are stuck, a hint tells you the next step.</p>') +
    `<p style="margin-top:12px"><button class="btn ghost" id="hintbtn" ${ss.hints >= h.length || !ss.claimed ? 'disabled' : ''}>${ss.hints >= h.length ? 'No more hints' : 'Show next hint'}</button></p>`;
  $('#hintbtn').onclick = () => { if (ss.hints < h.length) { ss.hints++; renderHints(); renderStepsOnly(); } };
}
function renderStepsOnly() {
  const on = stepState(); const el = app.querySelector('.steps'); if (!el) return;
  el.innerHTML = STEPS.map((s, i) => `<span class="${on[i] ? 'on' : ''}">${on[i] ? '✓ ' : ''}${s}</span>`).join('');
}
function renderMain() {
  const main = $('#main');
  if (!ss.claimed) {
    main.innerHTML = `<div class="lock"><svg width="56" height="56" viewBox="0 0 24 24" aria-hidden="true">${ICONS[0]}</svg><h2>Unassigned</h2><p>Claim this ticket to open a session on ${esc(ss.sc.start)} and start a chat with ${esc(ss.sc.reporter.name)}. Your time starts when you claim it.</p><button class="btn red" id="claim">Claim ticket</button></div>`;
    $('#claim').onclick = claim; return;
  }
  const newPrint = ss.receipt && ss.receipt.seq !== ss.receiptSeen;
  const T = [['desk', 'Desktop · ' + ss.env.cur], ['chat', 'Chat · ' + ss.sc.reporter.name.split(' ')[0] + ' & staff'], ['print', 'Printer output'], ['res', 'Resolve']];
  main.innerHTML = `<div class="tabs" role="tablist">${T.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${ss.tab === k}">${esc(n)}${k === 'print' && newPrint ? '<span class="dot" aria-label="new"></span>' : ''}</button>`).join('')}</div><div class="pane" id="pane"></div>`;
  main.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { ss.tab = b.dataset.tab; renderMain(); });
  ({ desk: paneDesk, chat: paneChat, print: panePrint, res: paneResolve })[ss.tab]();
}

/* ---------------- terminal ---------------- */
function paneDesk() {
  window.GUI.render($('#pane'), {
    ss, env: ss.env, sc: ss.sc, toast,
    run: (line, via) => (ss.env.cli || ss.env.lsh) ? (toast('You are inside an SSH session in PowerShell. Type exit there first.'), { e: '' }) : runCmd(line, via),
    peek: line => { if (ss.env.cli || ss.env.lsh) return { out: '' }; const before = ss.env.cur; const r = S.run(ss.env, line, ss.sc); checkEvidence(line, before); afterRun(r); return r; },
    note: line => checkEvidence(line, ss.env.cur),
    log: t => { push({ c: 'g', t: '# ' + t }); checkEvidence('gui ' + t, ss.env.cur); },
    term: el => paneTerm(el)
  });
}
function afterRun(r) {
  if (r && (r.receipt || (ss.env.lastReceipt && (!ss.receipt || ss.env.lastReceipt.seq !== ss.receipt.seq)))) { ss.receipt = ss.env.lastReceipt; markPrintTab(); }
  const t = app.querySelector('[data-tab=desk]'); if (t && !t.querySelector('.dot')) t.firstChild.textContent = 'Desktop · ' + ss.env.cur;
}
function paneTerm(host) {
  host.innerHTML = `<div class="term" id="term"><div id="tout"></div><form id="tform" autocomplete="off"><label for="tin" id="tprompt"></label><input id="tin" spellcheck="false" autocapitalize="off" autocorrect="off" aria-label="Command"></form></div>`;
  const out = $('#tout');
  out.innerHTML = ss.term.map(lineHtml).join('');
  $('#tprompt').textContent = S.prompt(ss.env);
  const term = $('#term'), inp = $('#tin');
  term.scrollTop = term.scrollHeight;
  term.onclick = e => { if (!window.getSelection().toString()) inp.focus(); };
  inp.focus({ preventScroll: true });
  $('#tform').onsubmit = e => { e.preventDefault(); runCmd(inp.value); inp.value = ''; };
  inp.onkeydown = e => {
    if (e.key === 'ArrowUp') { e.preventDefault(); if (!ss.hist.length) return; ss.hi = ss.hi < 0 ? ss.hist.length - 1 : Math.max(0, ss.hi - 1); inp.value = ss.hist[ss.hi]; }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (ss.hi < 0) return; ss.hi++; if (ss.hi >= ss.hist.length) { ss.hi = -1; inp.value = ''; } else inp.value = ss.hist[ss.hi]; }
    else if (e.key === 'Tab') {
      e.preventDefault(); const v = inp.value;
      if (ss.env.cli && S.cliComplete) { const r = S.cliComplete(ss.env, v); if (r && r.line) inp.value = r.line; else if (r && r.list) push({ c: 'd', t: r.list.join('   ') }); return; }
      if (v.includes(' ')) return;
      const m = S.commandNames.filter(n => n.toLowerCase().startsWith(v.toLowerCase()));
      if (m.length === 1) inp.value = m[0] + ' ';
      else if (m.length > 1) { push({ c: 'd', t: m.join('   ') }); }
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); ss.term = []; $('#tout').innerHTML = ''; }
  };
}
function lineHtml(l) { return `<pre class="${l.c}">${esc(l.t)}</pre>`; }
function push(l) { ss.term.push(l); if (ss.term.length > 600) ss.term.splice(0, ss.term.length - 600); const o = $('#tout'); if (o) { o.insertAdjacentHTML('beforeend', lineHtml(l)); const t = $('#term'); t.scrollTop = t.scrollHeight; } }
function runCmd(raw, via) {
  const line = raw.trim();
  push({ c: via ? 'g' : 'p', t: S.prompt(ss.env) + raw + (via ? '      # ' + via : '') });
  if (!line && !(ss.env.cli && ss.env.cli.pending)) return null;
  if (!via && line) { ss.hist.push(line); ss.hi = -1; }
  const before = ss.env.cur;
  const r = S.run(ss.env, line, ss.sc);
  if (r.clear) { ss.term = []; $('#tout').innerHTML = ''; }
  const txt = r.e !== undefined ? r.e : r.out;
  if (txt) push({ c: r.e !== undefined ? 'e' : 'c', t: txt });
  if (before !== ss.env.cur) push({ c: 'd', t: ss.env.cur === ss.env.home ? 'Session closed. Back on ' + ss.env.home + '.' : 'Connected to ' + ss.env.cur + '. Type exit to return.' });
  const tp = $('#tprompt'); if (tp) tp.textContent = S.prompt(ss.env);
  checkEvidence(line, before);
  afterRun(r);
  if (r.editor) openEditor(r.editor, r.io);
  if (r.gui && window.GUI && window.GUI.h.openApp) { if (ss.tab !== 'desk') { ss.tab = 'desk'; renderMain(); } window.GUI.h.openApp(r.gui); }
  if (before !== ss.env.cur && !via && ss.tab === 'desk') paneDesk();
  return r;
}
function checkEvidence(line, onMachine) {
  let added = 0;
  ss.sc.evidence.forEach((e, i) => {
    if (ss.found.includes(i)) return;
    if (e.re.test(line) && (!e.on || e.on === onMachine || e.on === ss.env.cur)) { ss.found.push(i); added++; toast('Finding logged: ' + e.note); }
  });
  if (added) { renderFinds(); const h = app.querySelector('.rail .card:nth-child(2) h3 .small'); if (h) h.textContent = ss.found.length + '/' + ss.sc.evidence.length; renderStepsOnly(); }
}
function markPrintTab() {
  const b = app.querySelector('[data-tab=print]'); if (b && ss.tab !== 'print' && !b.querySelector('.dot')) b.insertAdjacentHTML('beforeend', '<span class="dot" aria-label="new"></span>');
}
function openEditor(path, io) {
  const m = ss.env.machines[ss.env.cur];
  const title = io ? io.title : 'Notepad', where = io ? (ss.env.lsh ? ss.env.lsh.host : '') : path + ' on ' + m.name;
  modal.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="edt"><h2 id="edt">${esc(title)}</h2><p class="small">${esc(io ? path + (where ? ' on ' + where : '') : where)}${io ? ' · Save = Ctrl+O then Ctrl+X' : ''}</p><textarea id="edtext" spellcheck="false" class="${io ? 'mono' : ''}"></textarea>
  <div class="bar2"><button class="btn ghost" id="edc">${io ? 'Exit without saving' : 'Cancel'}</button><button class="btn red" id="eds">${io ? 'Save and exit' : 'Save'}</button></div></div>`;
  const orig = io ? io.read() : m.files[path];
  $('#edtext').value = orig;
  modal.hidden = false; $('#edtext').focus();
  const close = () => { modal.hidden = true; modal.innerHTML = ''; if (ss.tab === 'desk') paneDesk(); const i = $('#tin'); if (i) i.focus(); };
  $('#edc').onclick = () => { push({ c: 'd', t: (io ? 'Editor' : 'Notepad') + ' closed without saving.' }); close(); };
  $('#eds').onclick = () => {
    const t = $('#edtext').value;
    if (io) { if (t !== orig) { const msg = io.write(t); S.tickWorld(ss.env, ss.sc); push({ c: /error|can't|denied/i.test(msg) ? 'e' : 'd', t: msg }); } else push({ c: 'd', t: 'No changes made.' }); save(); close(); return; }
    if (t !== m.files[path]) { S.writeFile(ss.env, path, t); S.tickWorld(ss.env, ss.sc); push({ c: 'd', t: 'Saved ' + path + '.' }); } else push({ c: 'd', t: 'No changes made.' });
    close();
  };
  modal.onkeydown = e => { if (e.key === 'Escape') $('#edc').click(); if (io && e.ctrlKey && (e.key === 'o' || e.key === 's')) { e.preventDefault(); $('#eds').click(); } if (io && e.ctrlKey && e.key === 'x') { e.preventDefault(); $('#eds').click(); } };
}

/* ---------------- chat ---------------- */
function people() { return ss.people || (ss.people = PEOPLE.roster(ss.sc, ss.env)); }
function who() { return people().find(p => p.id === (ss.with || 'u')) || people()[0]; }
function paneChat() {
  const p = who();
  $('#pane').innerHTML = `<div class="chat"><div class="ppl" role="tablist" aria-label="People">${people().map(x => `<button role="tab" data-who="${x.id}" aria-selected="${x.id === p.id}"><b>${esc(x.name)}</b><span>${esc(x.role)}${x.reporter ? ' · reported this' : ''}</span></button>`).join('')}</div>
  <div class="msgs" id="msgs" aria-live="polite"></div>
  <div class="qs" id="qs"></div>
  <form class="say" id="say"><input id="sayin" placeholder="Type a message to ${esc(p.name.split(' ')[0])}…" aria-label="Message"><button class="btn">Send</button></form></div>`;
  $('.ppl').querySelectorAll('[data-who]').forEach(b => b.onclick = () => { ss.with = b.dataset.who; if (!ss.chat.some(m => (m.to || 'u') === ss.with)) ss.chat.push({ who: 'sys', to: ss.with, t: 'Chat with ' + who().name + ' (' + who().role + ').' }); paneChat(); });
  drawMsgs(); drawQs();
  $('#say').onsubmit = e => { e.preventDefault(); const v = $('#sayin').value.trim(); if (!v) return; $('#sayin').value = ''; freeText(v); };
}
function drawMsgs() {
  const el = $('#msgs'); if (!el) return;
  const p = who();
  el.innerHTML = ss.chat.filter(m => (m.to || 'u') === p.id).map(m => m.who === 'sys' ? `<div class="m sys">${esc(m.t)}</div>` : `<div class="m ${m.who}"><small>${m.who === 'me' ? 'You' : esc(p.name)}</small>${esc(m.t)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}
function drawQs() {
  const el = $('#qs'); if (!el) return;
  const p = who();
  if (p.reporter) el.innerHTML = ss.sc.chat.topics.map((t, i) => `<button data-q="${i}" class="${ss.asked.includes(i) ? 'asked' : ''}">${esc(t.q)}</button>`).join('') + PEOPLE.SUGGEST.onsite.slice(0, 4).map(q => `<button data-g="${esc(q)}">${esc(q)}</button>`).join('') + '<button class="verify" data-v="1">Ask user to test now</button>';
  else el.innerHTML = PEOPLE.SUGGEST[p.remote ? 'remote' : 'onsite'].map(q => `<button data-g="${esc(q)}">${esc(q)}</button>`).join('');
  el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => ask(+b.dataset.q));
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => general(b.dataset.g));
  const v = el.querySelector('[data-v]'); if (v) v.onclick = () => verify('Could you try it now and tell me if it works?');
}
function ask(i, typed) {
  const t = ss.sc.chat.topics[i];
  ss.chat.push({ who: 'me', t: typed || t.q });
  if (t.act) t.act(ss.env);
  const a = typeof t.a === 'function' ? t.a(ss.env) : t.a;
  ss.chat.push({ who: 'u', t: a });
  if (!ss.asked.includes(i)) ss.asked.push(i);
  afterChat();
}
function general(text) {
  const p = who();
  ss.chat.push({ who: 'me', to: p.id, t: text });
  if (p.reporter && /\b(test|try|check)\b.*\b(now|again|work)|\bdoes it work|\bworking now|\btry again\b|try it now/i.test(text)) { ss.chat.pop(); return verify(text); }
  const r = PEOPLE.reply(ss.sc, ss.env, p, text, ss.sc.works(ss.env));
  ss.chat.push({ who: 'u', to: p.id, t: r });
  afterChat();
}
function verify(text) {
  ss.chat.push({ who: 'me', t: text });
  const ok = ss.sc.works(ss.env); const v = ss.sc.chat.verify;
  const pick = x => typeof x === 'function' ? x(ss.env) : x;
  if (ok) { ss.verified = true; ss.chat.push({ who: 'u', t: pick(v.ok) }, { who: 'sys', t: 'User confirmed the fix. Write your notes in the Resolve tab.' }); }
  else { ss.verified = false; ss.chat.push({ who: 'u', t: pick(v.no) }); }
  afterChat();
}
function freeText(v) {
  const p = who();
  if (!p.reporter) return general(v);
  const topics = ss.sc.chat.topics;
  if (/\b(test|try|check)\b.*\b(now|again|work)|\bdoes it work|\bworking now|\btry again\b/i.test(v)) return verify(v);
  const i = topics.findIndex(t => t.k && t.k.test(v));
  if (i >= 0) return ask(i, v);
  general(v);
}
function afterChat() {
  ss.talked = true;
  S.tickWorld(ss.env, null);
  if (ss.env.lastReceipt && (!ss.receipt || ss.env.lastReceipt.seq !== ss.receipt.seq)) { ss.receipt = ss.env.lastReceipt; markPrintTab(); }
  drawMsgs(); drawQs(); renderStepsOnly();
}

/* ---------------- printer output ---------------- */
function qrSvg(seed) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const n = 25, s = 4, cells = [];
  const finder = (x, y) => `<rect x="${x * s}" y="${y * s}" width="${7 * s}" height="${7 * s}" fill="#111"/><rect x="${(x + 1) * s}" y="${(y + 1) * s}" width="${5 * s}" height="${5 * s}" fill="#fffdf8"/><rect x="${(x + 2) * s}" y="${(y + 2) * s}" width="${3 * s}" height="${3 * s}" fill="#111"/>`;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if ((x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)) continue;
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h >>>= 0;
    if (h % 100 < 47) cells.push(`<rect x="${x * s}" y="${y * s}" width="${s}" height="${s}"/>`);
  }
  return `<svg class="qr" width="${n * s}" height="${n * s}" viewBox="0 0 ${n * s} ${n * s}" role="img" aria-label="FBR QR code"><g fill="#111">${cells.join('')}</g>${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}</svg>`;
}
function receiptText(r) {
  const W = 48, c = s => { const p = Math.max(0, Math.floor((W - s.length) / 2)); return ' '.repeat(p) + s; };
  const row = (a, q, b) => a.padEnd(28) + String(q).padStart(4) + String(b).padStart(16);
  const tot = (a, b) => a.padEnd(32) + String(b).padStart(16);
  const items = [['Chicken Karahi (Half)', 1, '1,450.00'], ['Garlic Naan', 4, '320.00'], ['Karak Chai', 2, '360.00'], ['Mint Margarita', 2, '500.00']];
  const top = [c('KARAK HOUSE'), c(r.store), c('NTN 4417702-3   STRN 32-77-8761-543-21'), '-'.repeat(W),
    tot('Bill: ' + r.code + '-01-' + (118840 + r.seq), '05-12-2026 10:3' + (r.seq % 10)), tot('Cashier: Till 1', 'Table: 6'), '-'.repeat(W),
    'Item'.padEnd(28) + 'Qty'.padStart(4) + 'Amount (Rs)'.padStart(16), ...items.map(i => row(...i)), '-'.repeat(W),
    tot('Subtotal', '2,630.00'), tot('Sales Tax 16%', '420.80'), tot('TOTAL', 'Rs 3,050.80'), tot('Paid by', r.offline ? 'Cash (POS offline)' : 'Card'), '-'.repeat(W)];
  const fbr = [c('FBR POS Invoice No.'), c(r.fiscal ? r.fiscalNo : 'NOT ISSUED')];
  const tail = [c(r.fiscal ? 'Verify this invoice with the FBR app' : 'Invoice not reported to FBR'), '', c('Thank you! Please come again')];
  return { top, fbr, tail };
}
function panePrint() {
  ss.receiptSeen = ss.receipt ? ss.receipt.seq : 0;
  const pane = $('#pane'), r = ss.receipt;
  if (!r) { pane.innerHTML = `<div class="paper-wrap"><div class="perr"><h3>Nothing printed yet</h3><p class="small">Print a test receipt with <code>posctl testprint</code> on a POS terminal, or ask the user to print a bill. What comes out of the printer shows here.</p></div></div>`; return; }
  if (r.testpage) {
    if (r.error) { pane.innerHTML = `<div class="paper-wrap"><div class="perr"><h3>The test page did not print</h3><p>${esc(r.error)}</p><p class="small">${esc(r.printer)} on ${esc(r.pc)} · job #${r.seq}</p></div></div>`; }
    else pane.innerHTML = `<div class="paper-wrap"><div><p class="small" style="margin:0 0 10px">${esc(r.printer)} · Windows test page from ${esc(r.pc)} · job #${r.seq}</p><div class="paper a4"><h3 style="margin:0 0 4px">Windows Printer Test Page</h3><p class="small">Congratulations! If you can read this information, you have correctly installed your ${esc(r.printer)} on ${esc(r.pc)}.</p><hr><pre>${esc(['PRINTER PROPERTIES', '', 'Submitted Time: 10:3' + (r.seq % 10) + ' 05/12/2026', 'Computer name: ' + r.pc, 'Printer name: ' + r.printer, 'Printer model: ' + r.driver, 'Port name(s): ' + r.port + (r.ip ? '  (' + r.ip + ')' : ''), 'Data format: RAW', 'Share name:', 'Location:', 'Comment:', '', 'PRINTER DRIVER PROPERTIES', '', 'Driver name: ' + r.driver, 'Data type: RAW', 'Driver version: 61.310.1.25919', 'Environment: Windows x64'].join('\n'))}</pre></div></div></div>`;
    const dot = app.querySelector('[data-tab=print] .dot'); if (dot) dot.remove(); return;
  }
  if (r.error) { pane.innerHTML = `<div class="paper-wrap"><div class="perr"><h3>No paper came out</h3><p>${esc(r.error)}</p><p class="small">Printer: ${esc(r.printer)} · print #${r.seq}</p></div></div>`; return; }
  const t = receiptText(r), cut = s => r.narrow ? s.slice(0, 32) : s;
  const width = r.narrow ? '32ch' : '48ch';
  let body = t.top.map(cut).join('\n');
  let tailHtml = '';
  if (r.generic) body += '\n\n';
  else tailHtml = `<pre>${esc(t.fbr.map(cut).join('\n'))}</pre>${r.fiscal ? qrSvg(r.fiscalNo) : ''}<pre>${esc(t.tail.map(cut).join('\n'))}</pre>`;
  pane.innerHTML = `<div class="paper-wrap"><div><p class="small" style="margin:0 0 10px">${esc(r.printer)} · ${r.by === 'user' ? 'bill printed by the user' : 'test receipt'} #${r.seq}${r.narrow ? ' · 58mm paper setting' : ''}${r.generic ? ' · Generic / Text Only driver' : ''}</p>
  <div class="paper ${r.generic ? 'cut' : ''}" style="width:calc(${width} + 30px)"><pre>${esc(body)}</pre>${tailHtml}</div>
  ${r.generic ? '<p class="small" style="margin-top:18px;max-width:52ch">The printer stopped feeding here. Everything after the totals (the FBR invoice block and QR code) is missing.</p>' : ''}</div></div>`;
  const dot = app.querySelector('[data-tab=print] .dot'); if (dot) dot.remove();
}

/* ---------------- resolve & score ---------------- */
function paneResolve() {
  const sc = ss.sc;
  if (!ss.notes) ss.notes = 'Symptom:\n\nRoot cause:\n\nAction taken:\n\nVerified by user:\n';
  $('#pane').innerHTML = `<form class="resolve" id="resf">
    <h2>Resolve ${esc(sc.id)}</h2>
    <fieldset><legend>Root cause</legend>${sc.causes.map((c, i) => `<label class="opt"><input type="radio" name="cause" value="${i}" ${ss.cause === i ? 'checked' : ''}>${esc(c)}</label>`).join('')}</fieldset>
    <label for="notes"><b>Resolution notes</b> <span class="small">What was wrong, how you proved it, what you changed, and how it was confirmed.</span></label>
    <textarea id="notes">${esc(ss.notes)}</textarea>
    <p class="check">${ss.verified ? '<span class="pos">✓ User confirmed the fix.</span>' : '<span class="neg">User has not confirmed the fix yet.</span> <span class="small">Use "Ask user to test now" in the chat.</span>'}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn red" type="submit">Resolve and close ticket</button><button class="btn ghost" type="button" id="restart">Restart this ticket</button></div>
  </form>`;
  $('#notes').oninput = e => { ss.notes = e.target.value; };
  $('#resf').onchange = e => { if (e.target.name === 'cause') ss.cause = +e.target.value; };
  $('#restart').onclick = () => confirmBox('Restart this ticket?', 'The machine, chat and hints go back to the start.', 'Restart', () => { sessions[sc.id] = newSession(sc); openTicket(sc.id); });
  $('#resf').onsubmit = e => {
    e.preventDefault();
    if (ss.cause < 0) { toast('Pick a root cause first.'); return; }
    if (!sc.works(ss.env)) confirmBox('The problem is not fixed yet', 'The user still has the problem, so they would reopen this ticket. Closing now scores 0 points.', 'Close anyway', () => finish(false), 'Keep working');
    else finish(true);
  };
}
function finish(solved) {
  const sc = ss.sc, b = sc.tier * 100, rows = [];
  const notes = ss.notes.toLowerCase(), written = notes.replace(/symptom:|root cause:|action taken:|verified by user:/g, '').trim();
  let pts = 0;
  if (!solved) rows.push(['Closed without fixing the cause', 0]);
  else {
    const gaps = sc.lasting.filter(x => !x.ok(ss.env));
    rows.push([gaps.length ? 'Fixed what the user sees (' + TIERS[sc.tier] + ')' : 'Fixed the root cause (' + TIERS[sc.tier] + ')', b]);
    gaps.forEach(x => rows.push(['Will come back: ' + x.msg, -Math.round(b * 0.25)]));
    rows.push(['Investigation: ' + ss.found.length + ' of ' + sc.evidence.length + ' findings', Math.round(b * 0.2 * ss.found.length / sc.evidence.length)]);
    rows.push(ss.verified ? ['User confirmed the fix', Math.round(b * 0.15)] : ['Closed without the user confirming', -Math.round(b * 0.1)]);
    rows.push(ss.cause === sc.cause ? ['Correct root cause recorded', Math.round(b * 0.2)] : ['Wrong root cause recorded', 0]);
    const kw = sc.keywords.filter(k => notes.includes(k.toLowerCase())).length;
    rows.push(written.length < 60 ? ['Notes too short to help the next technician', 0] : kw >= 2 ? ['Clear notes with the key details', Math.round(b * 0.15)] : ['Notes written, but missing key details', Math.round(b * 0.05)]);
    if (ss.hints) rows.push(['Hints used: ' + ss.hints, -Math.round(b * 0.1) * ss.hints]);
    sc.penalties.filter(p => p.test(ss.env)).forEach(p => rows.push([p.msg, -p.pts]));
    pts = Math.max(0, rows.reduce((a, r) => a + r[1], 0));
  }
  ss.closed = true;
  const mins = Math.max(1, Math.round((Date.now() - ss.start) / 60000));
  const prev = store.done[sc.id];
  if (solved) { store.done[sc.id] = { best: Math.max(pts, prev ? prev.best : 0), last: pts, attempts: (prev ? prev.attempts : 0) + 1 }; save(); }
  stats();
  modal.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="rt">
    <p class="small">${esc(sc.id)} · ${mins} min</p><h2 id="rt">${!solved ? 'Closed unresolved' : sc.lasting.some(x => !x.ok(ss.env)) ? 'Fixed for now, but it will come back' : 'Ticket resolved'}</h2>
    <div class="big">${pts} <span class="small">points${prev && solved && pts <= prev.best ? ' · best ' + prev.best : ''}</span></div>
    <table class="score">${rows.map(r => `<tr><td>${esc(r[0])}</td><td class="${r[1] < 0 ? 'neg' : r[1] > 0 ? 'pos' : ''}">${r[1] > 0 ? '+' : ''}${r[1]}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td>${pts}</td></tr></table>
    <h3>What this ticket teaches</h3><p>${esc(sc.lesson)}</p>
    <h3>Example resolution notes</h3><p class="small" style="font-size:15px">${esc(sc.model)}</p>
    ${solved ? '' : '<p class="neg">The correct root cause was: ' + esc(sc.causes[sc.cause]) + '</p>'}
    <div class="bar2"><button class="btn ghost" id="again">Try this ticket again</button><button class="btn red" id="toq">Back to the queue</button></div></div>`;
  modal.hidden = false;
  $('#toq').focus();
  $('#again').onclick = () => { closeModal(); sessions[sc.id] = newSession(sc); openTicket(sc.id); };
  $('#toq').onclick = () => { closeModal(); delete sessions[sc.id]; renderQueue(); };
}
function closeModal() { modal.hidden = true; modal.innerHTML = ''; }
function confirmBox(title, text, yes, fn, no) {
  modal.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="ct" style="max-width:460px"><h2 id="ct">${esc(title)}</h2><p>${esc(text)}</p><div class="bar2"><button class="btn ghost" id="cn">${esc(no || 'Cancel')}</button><button class="btn red" id="cy">${esc(yes)}</button></div></div>`;
  modal.hidden = false; $('#cn').focus();
  $('#cn').onclick = closeModal; $('#cy').onclick = () => { closeModal(); fn(); };
  modal.onkeydown = e => { if (e.key === 'Escape') closeModal(); };
}

/* ---------------- landing ---------------- */
function renderLanding() {
  ss = null; if (window.TUTOR) window.TUTOR.sync(); if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  stats();
  const n = t => SC.filter(s => s.tier === t).length, cats = [...new Set(SC.map(s => s.cat))];
  app.innerHTML = `
  <section class="land solo">
    <div class="landtxt">
      <p class="eyebrow">Karak House IT · Service Desk Center</p>
      <h1>Welcome to the IT Help Desk Center.</h1>
      <p class="lead">You are on today's support shift for Karak House: ${SC.length} tickets from 6 branches and head office, from a locked-out cashier to a ransomware outbreak. Sign in to your workstation, pick a ticket from the queue, and fix it the way you would on the job.</p>
      <div class="landcta"><button class="btn red big2" id="enter">Enter Help Desk</button><span class="small">${Object.keys(store.done).length ? 'Welcome back: ' + Object.keys(store.done).length + ' tickets resolved, ' + total() + ' points.' : 'No sign-up. Progress stays in this browser.'}</span></div>
    </div>
    <div class="deskcard" aria-label="Shift overview">
      <div class="dch"><span class="dot2"></span> Shift board · Morning shift · 10:31 PKT</div>
      <div class="dcrow"><span>Technician</span><b>KARAKHOUSE\\it.tech (L1-L3 support)</b></div>
      <div class="dcrow"><span>Workstation</span><b>HQ-IT-01</b></div>
      <div class="dcrow"><span>Open tickets</span><b>${SC.filter(s => !store.done[s.id]).length} in queue · ${SC.filter(s => !store.done[s.id] && s.priority === 'Critical').length} critical</b></div>
      <div class="dcq">${[1, 2, 3].map(t => `<div><span class="tier t${t}">L${t}</span><b>${SC.filter(s => s.tier === t && !store.done[s.id]).length}</b><small>open</small></div>`).join('')}</div>
      <div class="dch2">Service status</div>
      ${[['ERP (HQ-APP01)', 'Operational'], ['POS sync, all branches', 'Degraded: see queue'], ['FBR fiscal gateway', 'Operational'], ['Email', 'Operational'], ['Branch WAN links', 'Degraded: see queue'], ['HQ core and floor switches', 'Degraded: see queue']].map(([n, st]) => `<div class="dcrow"><span>${n}</span><b class="${/Degraded/.test(st) ? 'amb' : 'okc'}">${st}</b></div>`).join('')}
    </div>
  </section>
`;
  $('#enter').onclick = renderQueue;
  window.scrollTo(0, 0);
}

$('#home').onclick = renderLanding;
/* read-only view of the open ticket for the AI tutor (tutor.js) */
window.HD = { cur: () => ss, prompt: () => (ss ? S.prompt(ss.env) : '') };
function route() { const id = location.hash.slice(1); if (id && SC.some(s => s.id === id)) { if (!ss || ss.sc.id !== id) openTicket(id); } else if (id === 'queue') { if (ss || !app.querySelector('.qhead')) renderQueue(); } else if (!app.querySelector('.land')) renderLanding(); }
window.addEventListener('hashchange', route);
renderLanding(); /* always open on the Help Desk Center welcome page */
}
