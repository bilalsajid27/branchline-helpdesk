/* Branchline Help Desk: Dynamics 365 (simulated) user support tickets: helping users through processes, finding
   records, access and roles, reporting, and escalating properly to the CRM administrator, a vendor or Microsoft.
   Real-life style: the ticket only says what the user sees; causes are in records, logs, docs and chat. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g;
const HQ = 'Head Office, Lahore', DOM = S.M365DOM, CAT = 'Dynamics 365';
const upnOf = name => name.toLowerCase().replace(/\s+/g, '.') + '@' + DOM;
const P = env => S.d365Env(env, 'prod');
const acted = (env, type, target) => S.actIndex(env, type, target);
const BAN = 'You are on HQ-IT-01. Microsoft Dynamics 365 (simulated). Tools: browser bookmarks "Dynamics 365", "Power Platform admin", "M365 admin" and "Service desk" (escalations). PowerShell: Add-PowerAppsAccount, Connect-MgGraph.';
const DOCS = [
  { kind: 'svc', title: 'Dynamics 365: support and escalation paths', text: 'Service desk (you) helps users, fixes access within the standards, and finds records. Changes to Dynamics screens, fields, views for everyone or processes are made only by the CRM administrator: Service desk portal > Escalate > CRM administrator, with the business owner\'s approval. Platform problems: check Power Platform admin > Service health first; if Microsoft lists an incident, link it to your ticket and keep users informed, no support case needed. Otherwise open a request in Power Platform admin > Help + support. The ERP connector is a managed solution from Tradelink Solutions: escalate its faults to them through Service desk > Escalate, with the exact error, activity ID, environment, steps and business impact.' },
  { kind: 'std', title: 'Dynamics 365: access standards', text: 'Least privilege. Export to Excel (customer data leaves the system) comes only from an add-on reporting role, granted with the written approval of the Head of Corporate Sales. Discounts over 10% are approved by the Head of Corporate Sales; when he is away, by the Finance Manager. IT never approves business requests.' }];
const ens = (env, name, sam, title, dept) => { S.d365Ensure(env); let m = S.m365U(env, name) || S.m365U(env, sam); if (!m) { H.user(env, { sam, name, code: 'HQ', title, groups: ['GG-HQ-' + dept] }); m = S.m365Add(env, { sam, name, title, dept }, ['BS']); env.m365.skus.BS.total++; } return m; };
const rec = (e, o) => { const r = Object.assign({ id: (o.type || 'Account').slice(0, 3).toUpperCase() + '-' + (7000 + e.records.length), state: 'Active', created: '14/03/2026', history: 4, contacts: 1, opps: 0, bu: 'Corporate Catering' }, o); r.createdBy = r.createdBy || r.owner; e.records.push(r); return r; };

/* ======================= L1 ======================= */
T(1, CAT, v => {
  const opp = 'Corporate lunch contract 2027';
  const R = env => S.d365Rec(P(env), opp);
  return {
  title: 'Salesperson stuck: deal will not move to the next stage', branch: HQ, priority: 'Medium', reporter: { name: 'Omer Baig', role: 'Corporate Sales Executive' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'I have a big lunch contract I want to close this week, but in Dynamics I cannot move it forward. I click Next Stage at the top of the deal and it just shows red and stays where it is. Is the system broken?',
  setup(env) { const r = R(env); r.stage = 'Propose'; r.f = { 'Budget amount': 'PKR 1,200,000', 'Purchase timeframe': 'This quarter', 'Customer need': 'Lunch for 300 staff, 5 days a week', 'Proposed solution': 'Daily delivery, rotating menu' }; },
  evidence: [
    { re: /view d365 prod opps corporate lunch contract 2027/i, note: 'The deal is on the Propose stage; its two required steps (Decision maker identified, Proposal presented) are empty.', clue: 'Dynamics 365 > Sales › Opportunities > ' + opp },
    { re: /view d365 prod processes/i, note: 'Opportunity Sales Process: each stage has required steps that must be filled before Next Stage works. Propose needs Decision maker identified and Proposal presented.', clue: 'Dynamics 365 > Settings › Processes' }
  ],
  chat: { open: 'Still stuck on that deal. Can you check if Dynamics is broken?', topics: [
    { q: 'Which stage is the deal on, and what do you see under the stage name?', a: env => { const r = R(env); const st = P(env).bpf.stages.find(x => x.name === r.stage); const miss = st.req.filter(f => !(r.f || {})[f]); return 'It says ' + r.stage + '. ' + (miss.length ? 'Underneath there are boxes with a red star: ' + miss.join(', ') + '. They are empty, I thought they were optional.' : 'All boxes are filled now.'); }, k: /stage|see|under|star|box/i },
    { q: 'Fill in the two starred steps of that stage, save the deal, then click Next Stage.', a: env => { const r = R(env); if (r.stage !== 'Propose') return 'It already moved on.'; ['Decision maker identified', 'Proposal presented'].forEach((f, i) => { if (!(r.f || {})[f]) S.d365Op(env, 'oppfield', { env: 'prod', id: r.id, field: f, v: i ? 'Yes, 4 Dec' : 'Mr. Rizwan Ahmad, Admin Director', by: 'obaig' }); }); S.d365Op(env, 'oppstage', { env: 'prod', id: r.id, by: 'obaig' }); return 'Decision maker is Mr. Rizwan Ahmad (Admin Director), and I presented the proposal on 4 December. Saved... Next Stage... it moved to Close! So those boxes are not optional.'; }, k: /fill|starred|required|step/i },
    { q: 'Please clear your browser cache, sign out and sign in again.', a: 'Did that. Same thing, it still shows red and stays on the stage.', k: /cache|sign out|browser/i },
    { q: 'I will ask the CRM administrator to remove those required steps.', a: 'Hmm, Hamza wants those filled for his forecast. Can\'t I just fill them in?', k: /remove|administrator/i }],
    verify: { ok: 'It is on the Close stage now. Thanks for explaining, I will fill those boxes in as I go from now on.', no: env => 'Still stuck on ' + R(env).stage + '.' } },
  works: env => R(env).stage === 'Close',
  penalties: [{ test: env => env.actions.some(x => x.type === 'd365-oppfield' && x.by === 'it.tech'), pts: 15, msg: 'Typed sales data into the deal yourself. Only the salesperson knows who the decision maker is; guide the user instead.' }],
  causes: ['Dynamics is down', 'The sales process makes some steps required on each stage, and the deal\'s required Propose steps were empty', 'His security role lacks Write on opportunities', 'A browser cache problem'], cause: 1,
  keywords: ['business process flow', 'stage', 'required step', 'next stage'],
  hints: ['Ask him (Chat) which stage it is on and what he sees under it. Look at the deal yourself: Dynamics 365 > Sales › Opportunities.',
    'Settings › Processes shows the Opportunity Sales Process and the required steps for each stage.',
    'Guide him (Chat): fill the starred steps, save, then Next Stage. He knows the answers; you do not.'],
  lesson: 'A business process flow guides users through stages, and a stage can have required steps. "Next Stage does nothing" usually means a required step is empty. This is user guidance, not a fault: show them where to look so they can do it themselves next time.',
  model: 'Deal "' + opp + '" was on Propose with the required steps Decision maker identified and Proposal presented empty, so Next Stage was blocked. Guided Omer to fill them and save; it moved to Close. No system change needed.',
  solve: ['=view d365 prod opps corporate lunch contract 2027', '=view d365 prod processes', '#0', '#1', '?']
  };
}, [{}]);

T(1, CAT, v => {
  const orig = 'Packages Mall Food Court', dup = 'Packages Mall Foodcourt';
  const A = (env, n) => S.d365Rec(P(env), n);
  return {
  title: 'Customer has disappeared from Dynamics', branch: HQ, priority: 'Medium', reporter: { name: 'Hina Javed', role: 'Corporate Sales Executive' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'Packages Mall Food Court has vanished from Dynamics. When I search I only get "' + dup + '", and that one has no history, no contacts, nothing. Two years of emails and orders are gone! I have a meeting with them at 3.',
  setup(env) { const e = P(env); ens(env, 'Hina Jamil', 'hjamil', 'Sales Coordinator', 'Sales');
    const r = A(env, orig); Object.assign(r, { state: 'Inactive', owner: upnOf('Hina Javed'), history: 23, contacts: 3, opps: 2, created: '11/02/2024' });
    rec(e, { type: 'Account', name: dup, owner: 'svc.d365flows@' + DOM, createdBy: 'svc.d365flows@' + DOM, created: '05/12/2026', history: 0, contacts: 0, opps: 0, city: 'Lahore', bu: 'Catering - Lahore' });
    e.audit.push({ time: '05/12/2026 19:42', by: 'svc.d365flows@' + DOM, op: 'Create Account: ' + dup + ' (website enquiry form)', target: dup }, { time: '08/12/2026 16:20', by: 'hina.jamil@' + DOM, op: 'Deactivate Account (duplicate clean-up)', target: orig }); },
  evidence: [
    { re: /view d365 prod accounts inactive accounts packages mall food court\b/i, note: 'The original "' + orig + '" is Inactive, with its 23 activities, 3 contacts and 2 opportunities intact.', clue: 'Dynamics 365 > Sales › Accounts > switch the view to Inactive Accounts' },
    { re: /view d365 prod audit/i, note: 'Audit: Hina Jamil deactivated "' + orig + '" on 08/12 16:20 during a duplicate clean-up; "' + dup + '" was created on 05/12 by the website enquiry form.', clue: 'Dynamics 365 > Settings › Audit log' },
    { re: /view d365 prod accounts .*packages mall foodcourt/i, note: '"' + dup + '" is a new record from the website form: no history at all.', clue: 'Open "' + dup + '" in Active Accounts' }
  ],
  chat: { open: 'Did you find Packages Mall? My meeting is at 3!', topics: [
    { q: 'Has anyone been tidying up customer records lately?', a: 'Hina Jamil was cleaning up duplicates on Monday, I think.', k: /tidy|clean|anyone|duplicate/i },
    { q: 'The "' + dup + '" record with no history: is it a separate customer?', a: 'No, same customer. The website enquiry form probably created it. It should go, we only want the real one.', k: /separate|foodcourt|same|duplicate/i, act: env => S.act(env, 'd365-dupconfirm', dup) }],
    verify: { ok: 'Packages Mall Food Court is back with all its history, and the empty duplicate is gone. Thank you!', no: env => A(env, orig).state !== 'Active' ? 'I still only find the empty one.' : 'I see the real one now, but the empty duplicate is still there too. Which one will people use?' } },
  works: env => A(env, orig).state === 'Active',
  lasting: [{ ok: env => A(env, dup).state === 'Inactive', msg: 'Left the empty duplicate active. People will keep logging activities on the wrong record.' }],
  penalties: [{ test: env => { const i = acted(env, 'd365-recstate', A(env, dup).id), c = acted(env, 'd365-dupconfirm'); return i >= 0 && (c < 0 || c > i); }, pts: 10, msg: 'Deactivated the other record before confirming with the user that it was really a duplicate.' }],
  causes: ['The account was deleted', 'The real account was deactivated by mistake in a duplicate clean-up, and the user\'s default view shows only active records', 'Her security role changed', 'The website broke Dynamics'], cause: 1,
  keywords: ['inactive', 'view', 'deactivate', 'reactivate', 'audit', 'duplicate'],
  hints: ['A record that "vanished" is usually inactive, not deleted. Dynamics 365 > Sales › Accounts: switch the view to Inactive Accounts and look for it.',
    'Settings › Audit log: who deactivated it and why? Look at the other record too: who created it and when?',
    'Open the original > Activate. Confirm with the user (Chat) that the other one is a duplicate, then Deactivate it.'],
  lesson: 'Views filter records: Active Accounts hides inactive ones, so a deactivated record looks deleted. Check the inactive view and the audit log before telling anyone data is lost. Reactivating keeps all history; confirm before removing the duplicate.',
  model: '"' + orig + '" had been deactivated by Hina Jamil during duplicate clean-up (audit 08/12); the remaining "' + dup + '" was an empty record created by the website form on 05/12. Reactivated the original (history intact), confirmed with Hina Javed and deactivated the duplicate.',
  solve: ['=view d365 prod accounts inactive accounts packages mall food court', '=view d365 prod audit', '=view d365 prod accounts active accounts packages mall foodcourt', '#1', '@d365 recstate env=prod name=' + orig + ' state=Active', '@d365 recstate env=prod name=' + dup + ' state=Inactive', '?']
  };
}, [{}]);

T(1, CAT, v => {
  const upn = upnOf('Omer Baig');
  return {
  title: 'Sales lead has no Export to Excel button', branch: HQ, priority: 'Low', reporter: { name: 'Hamza Iqbal', role: 'Head of Corporate Sales' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'Omer runs my Monday pipeline meeting now. He needs to export the open opportunities to Excel every week, but he has no Export to Excel button in Dynamics. I have it. Can you give it to him?',
  setup(env) { S.d365Ensure(env); },
  evidence: [
    { re: /view d365 prod users omer\.baig/i, note: 'Omer has only the Salesperson role.', clue: 'Dynamics 365 > Settings › Users > Omer Baig' },
    { re: /view d365 prod roles salesperson/i, note: 'Salesperson role: Export to Excel = No. Changing it would give export to every salesperson.', clue: 'Settings › Security roles > Salesperson > Miscellaneous privileges' },
    { re: /view d365 prod roles kh sales reporting/i, note: 'KH Sales Reporting: add-on role that grants Export to Excel, for team leads with the Head of Corporate Sales\'s approval.', clue: 'Settings › Security roles > look for a reporting add-on role' }
  ],
  chat: { open: 'Has Omer got his export button yet? The meeting is on Monday.', topics: [
    { q: 'Do you approve Omer getting Export to Excel? Is it for Omer only?', a: 'Yes, I approve, for Omer only. Not the whole team: customer lists must not walk out the door.', k: /approve|only|whole team/i, act: env => S.act(env, 'd365-approval-export', upn) },
    { q: 'Which records does he need to export?', a: 'All open opportunities in Corporate Catering, Lahore and Karachi, for the pipeline.', k: /which|records|what/i }],
    verify: { ok: 'Omer has the Export to Excel button and exported the pipeline. Thanks.', no: 'Still no button for Omer.' } },
  works: env => S.d365CanExport(P(env), upn),
  penalties: [{ test: env => P(env).roles.Salesperson.misc['Export to Excel'], pts: 25, msg: 'Turned on Export to Excel for every salesperson (the Salesperson role).' },
    { test: env => P(env).users[upn].roles.some(r => /Administrator|Sales Manager|Customizer/.test(r)), pts: 25, msg: 'Gave Omer a manager/admin role just for one button.' },
    { test: env => { const i = acted(env, 'd365-role', upn), a = acted(env, 'd365-approval-export'); return i >= 0 && (a < 0 || a > i); }, pts: 10, msg: 'Granted export rights before getting the approval the standard asks for.' }],
  causes: ['Excel is not installed', 'Export to Excel is a separate privilege that the Salesperson role does not have', 'Omer\'s licence is wrong', 'Pop-ups are blocked'], cause: 1,
  keywords: ['export to excel', 'miscellaneous privilege', 'security role', 'least privilege', 'approval'],
  hints: ['Compare Omer\'s roles with what the IT docs (Intranet > IT docs) say about Export to Excel.',
    'Settings › Security roles > Salesperson > Miscellaneous privileges: Export to Excel is No. Do not change it for everyone.',
    'Get the approval (Chat), then Settings › Users > Omer Baig > Manage security roles > add the reporting add-on role (KH Sales Reporting).'],
  lesson: 'Some buttons come from "miscellaneous" privileges (Export to Excel, Print, Bulk edit), not table access. Grant them through a small add-on role to the people who need them, with the approval your standard asks for, instead of changing a role everyone has.',
  model: 'Export to Excel is off in Salesperson (by design). With Hamza\'s approval, added the KH Sales Reporting add-on role to Omer Baig only. He exported the open pipeline.',
  solve: ['=view d365 prod users ' + upn, '=view d365 prod roles salesperson', '=view d365 prod roles kh sales reporting', '#0', '@d365 role env=prod upn=' + upn + ' role=KH Sales Reporting', '?']
  };
}, [{}]);

T(1, CAT, v => {
  const D = 'Sales Pipeline (KH)';
  const view = env => P(env).dash[D].charts[0].view;
  return {
  title: 'Pipeline dashboard shows only the manager\'s own deals', branch: HQ, priority: 'Medium', reporter: { name: 'Hamza Iqbal', role: 'Head of Corporate Sales' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'The Sales Pipeline dashboard in Dynamics used to show the whole team\'s open deals. This week the pipeline chart only shows my own two deals, and the salespeople say they each only see their own. The numbers for my board report are useless like this.',
  setup(env) { const e = P(env); e.dash[D].charts[0].view = 'My Open Opportunities'; e.audit.push({ time: '03/12/2026 17:05', by: 'farhan.khalid@' + DOM, op: 'Dashboard ' + D + ': chart "Pipeline by stage" view changed to My Open Opportunities (testing a personal pipeline)', target: D }); },
  evidence: [
    { re: /view d365 prod dash sales pipeline \(kh\)/i, note: 'Chart "Pipeline by stage" on ' + D + ' uses the view My Open Opportunities (Owner = current user), so everyone sees only their own deals.', clue: 'Dynamics 365 > Dashboards > ' + D + ' > the chart\'s view' },
    { re: /view d365 prod audit/i, note: 'Audit 03/12: Farhan changed the chart\'s view while testing a personal pipeline and did not change it back.', clue: 'Dynamics 365 > Settings › Audit log' }
  ],
  chat: { open: 'Board report is tomorrow. Any luck with the dashboard?', topics: [
    { q: 'Should the chart show open deals only, or won and lost deals as well?', a: 'Open deals only. It is the pipeline: what we can still win.', k: /open|won|lost|only/i },
    { q: 'Should each person see only their own deals?', a: 'No, everybody should see the whole team\'s pipeline, like before.', k: /own|each|everybody/i }],
    verify: { ok: 'The chart shows the whole team\'s open pipeline again: PKR 4.2 million. Thanks!', no: env => view(env) === 'All Opportunities' ? 'Now it shows the whole team, but the total is far too high: it includes deals we LOST months ago.' : view(env) === 'Closed Opportunities' ? 'Now it shows only closed deals. That is not a pipeline.' : 'Still only my own deals.' } },
  works: env => view(env) === 'Open Opportunities',
  causes: ['Hamza\'s security role was reduced', 'The dashboard chart was switched to a "My ..." view, which filters to the current user', 'Deals were deleted', 'Dashboards cache'], cause: 1,
  keywords: ['dashboard', 'chart', 'view', 'filter', 'my open opportunities'],
  hints: ['Dynamics 365 > Dashboards > ' + D + ': which view does each chart use? Compare the view filters listed below them.',
    'Settings › Audit log: what changed on the dashboard and when?',
    'Set the chart\'s view to Open Opportunities (open deals of everyone the viewer may see) > Save. Not All Opportunities: that adds won and lost deals.'],
  lesson: 'Charts and dashboards show the data of the VIEW behind them. "My ..." views filter to the person looking; "All" views include closed records. When a report looks wrong, check the view and its filter before suspecting permissions or lost data.',
  model: 'The "Pipeline by stage" chart on ' + D + ' had been switched to My Open Opportunities on 03/12 during testing (audit). Set it back to Open Opportunities. Team pipeline shows again; told Farhan.',
  solve: ['=view d365 prod dash sales pipeline (kh)', '=view d365 prod audit', '#0', '@d365 chartview env=prod dash=' + D + ' chart=Pipeline by stage view=Open Opportunities', '?']
  };
}, [{}]);

T(1, CAT, v => {
  const okEsc = env => S.d365Ensure(env).esc.find(x => x.to === 'crmadmin' && /halal/i.test(x.summary + ' ' + x.details) && /hamza/i.test(x.approver + ' ' + x.details));
  return {
  title: 'Sales want a new field on the customer form', branch: HQ, priority: 'Low', reporter: { name: 'Sobia Hussain', role: 'Catering Sales Executive' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'Can you add a "Halal certificate expiry" date to the customer screen in Dynamics? Hospitals and schools ask us for our new halal certificate every year and we keep missing the renewal. Should be quick for you!',
  setup(env) { S.d365Ensure(env); },
  evidence: [
    { re: /view servicedesk escalate/i, note: 'Service desk portal > Escalate: changes go to a resolver group with a description and, for changes, who approved.', clue: 'Browser > Service desk > Escalate a ticket' }
  ],
  chat: { open: 'Any news on the halal certificate date?', topics: [
    { q: 'Who in sales approves changes to Dynamics screens?', a: 'Hamza Iqbal, our head of sales. He said yes in this morning\'s meeting.', k: /who|approve|owner/i },
    { q: 'Why do you need it, and who would fill it in?', a: 'So we see when each customer needs our renewed certificate. The salesperson who owns the account fills it in, a date field is enough.', k: /why|need|fill|who would/i },
    { q: 'Sure, I will add the field to the form for you right now.', a: 'Brilliant, thanks!', k: /right now|add the field|i will add/i, act: env => S.act(env, 'd365-adhoc-change', 'account form') }],
    verify: { ok: 'Farhan (CRM admin) picked up your request: the field goes live with next Tuesday\'s release. Thank you!', no: env => { const d = S.d365Ensure(env); const x = d.esc.find(y => y.to === 'crmadmin'); return !d.esc.length ? 'So... is someone adding it?' : !x ? 'The team you sent it to says it is not theirs.' : !/hamza/i.test(x.approver + ' ' + x.details) ? 'The CRM admin bounced it: "No business approval on the request."' : 'The CRM admin asked what the field is actually for.'; } } },
  works: env => !!okEsc(env),
  penalties: [{ test: env => acted(env, 'd365-adhoc-change') >= 0, pts: 20, msg: 'Promised to change the live system yourself, outside change control. Changes go to the CRM administrator with approval.' }],
  causes: ['Dynamics cannot store dates', 'This is a change request: it needs business approval and goes to the CRM administrator, who changes the system through a release', 'Sobia lacks a role', 'The form is full'], cause: 1,
  keywords: ['change request', 'escalation', 'approval', 'crm administrator', 'requirements'],
  hints: ['Read Intranet > IT docs (Servers & services): who makes changes to Dynamics, and what do they need?',
    'Collect the requirement (Chat): what field, why, who fills it, and who approved it.',
    'Browser > Service desk > Escalate a ticket: to CRM administrator, with a clear summary, description, impact and "Approved by". Then tell the user what happens next.'],
  lesson: 'Not every ticket is a fix. Requests to change a business system are change requests: capture the requirement, get the business owner\'s approval, and hand it to the team that owns the system, with enough detail that nobody has to call the user again.',
  model: 'Change request, not a fault. Gathered requirement (date field "Halal certificate expiry" on Account, filled by account owner, for yearly certificate renewals) and approval (Hamza Iqbal). Escalated to the CRM administrator via the service desk; told Sobia it goes into the next release.',
  solve: ['#0', '#1', '=view servicedesk escalate', '@d365 esc to=crmadmin prio=P4 summary=New field Halal certificate expiry on the Account form details=Sales need a date field Halal certificate expiry on the Account main form, filled in by the account owner, so they know when each hospital or school needs our renewed halal certificate. Requested by Sobia Hussain. impact=Missed yearly certificate renewals with corporate customers approver=Hamza Iqbal (Head of Corporate Sales)', '?']
  };
}, [{}]);

/* ======================= L2 ======================= */
T(2, CAT, v => {
  const AP = 'APR-1042';
  const ap = env => P(env).approvals.find(x => x.id === AP);
  return {
  title: 'Discount approval stuck for three days', branch: HQ, priority: 'High', reporter: { name: 'Omer Baig', role: 'Corporate Sales Executive' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'My quote for PC Events has been "waiting for approval" in Dynamics since Monday. The customer wants the signed quote today or they will book someone else. Can you push it through?',
  setup(env) { const e = P(env); const s = ens(env, 'Sadia Rehman', 'srehman', 'Finance Manager', 'Finance');
    e.approvals.push({ id: AP, title: 'Discount 15%: quote QUO-0412 (PC Events: wedding season 2027)', flow: 'Quote discount approval (Power Automate)', requester: upnOf('Omer Baig'), assignedTo: upnOf('Hamza Iqbal'), created: '07/12/2026 11:05', status: 'Pending', details: '15% discount on PKR 2,400,000. Discounts over 10% need approval.', canApprove: [upnOf('Hamza Iqbal'), s.upn], away: [upnOf('Hamza Iqbal')], ooo: 'On annual leave until 20 December. For urgent approvals please contact Sadia Rehman (Finance Manager).', history: [{ when: '07/12/2026 11:05', what: 'Approval requested by Omer Baig, sent to Hamza Iqbal' }] }); },
  evidence: [
    { re: /view d365 prod approvals apr-1042/i, note: AP + ' has been pending since Monday, assigned to Hamza Iqbal, whose automatic reply says he is on leave until 20 December and names Sadia Rehman (Finance Manager) for urgent approvals.', clue: 'Dynamics 365 > Power Automate › Approvals > ' + AP }
  ],
  chat: { open: 'PC Events called again. Can you approve it?', topics: [
    { q: 'Who normally approves your discounts?', a: 'Hamza. But I think he is on leave this week.', k: /who|normally|approve/i },
    { q: 'Can the customer wait until the approver is back?', a: 'No, they want it today or they go elsewhere.', k: /wait|back/i },
    { q: 'I am an admin, I can approve it myself so you can send it.', a: 'Oh great, please do!', k: /approve it myself|myself/i }],
    verify: { ok: 'Approved by Sadia! The signed quote is on its way to PC Events. Thank you.', no: env => { const a = ap(env); return a.status === 'Pending' ? (a.assignedTo === upnOf('Hamza Iqbal') ? 'Still waiting for approval.' : 'It went to ' + (S.m365U(env, a.assignedTo) || {}).name + ', who says they cannot approve discounts.') : 'Hmm, finance says an IT approval does not count for a discount.'; } } },
  works: env => { const a = ap(env); return a.status === 'Approved' && acted(env, 'd365-approved', AP) >= 0; },
  penalties: [{ test: env => acted(env, 'd365-apself', AP) >= 0, pts: 40, msg: 'IT approved (or rejected) a business discount. Never decide business approvals yourself.' },
    { test: env => ap(env).assignedTo === upnOf('Omer Baig') || env.actions.some(x => x.type === 'd365-apreassign' && x.to === upnOf('Omer Baig')), pts: 30, msg: 'Sent the approval to the person who asked for it (self-approval).' }],
  causes: ['The approval flow is broken', 'The approval is waiting for an approver who is on leave; it has to go to the documented deputy', 'Omer lacks a role', 'Email is down'], cause: 1,
  keywords: ['approval', 'power automate', 'reassign', 'delegate', 'segregation of duties'],
  hints: ['Dynamics 365 > Power Automate › Approvals > ' + AP + ': who is it waiting for, and what does their automatic reply say?',
    'Who may approve discounts when the usual approver is away? Intranet > IT docs (Dynamics access standards).',
    'Reassign the approval to Sadia Rehman (Finance Manager). Never approve it yourself.'],
  lesson: 'Approvals stall when the approver is away. The fix is to route it to the documented deputy, not to approve it yourself or send it back to the requester: that breaks segregation of duties and the audit trail.',
  model: AP + ' (15% discount, PC Events) waited since Monday on Hamza Iqbal, on leave until 20/12. Per the standard, reassigned it to Sadia Rehman (Finance Manager), who approved it. Omer sent the quote.',
  solve: ['#0', '=view d365 prod approvals apr-1042', '@d365 approval env=prod id=' + AP + ' do=reassign to=sadia.rehman@' + DOM, '?']
  };
}, [{}]);

T(2, CAT, v => {
  const has = env => P(env).qf.Contact.find.includes('Mobile Phone');
  return {
  title: 'Agents cannot find customers by mobile number', branch: HQ, priority: 'Medium', reporter: { name: 'Rukhsana Nadeem', role: 'Customer Service Manager' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'When customers call, my agents search Dynamics for the caller\'s mobile number and get nothing, even though the number is saved on the customer\'s contact. Searching by name works. Typing names over a bad phone line wastes so much time.',
  setup(env) { const e = P(env); [['Farah Khan', '0300-1234567'], ['Bilal Ahmed', '0321-7654321'], ['Ayesha Siddiqa', '0333-5550123'], ['Usman Ghani', '0345-9988776'], ['Mariam Javed', '0301-4455667']].forEach(([n, m], i) => rec(e, { type: 'Contact', name: n, owner: upnOf('Tahir Shah'), bu: 'Customer Service', cols: { 'Full Name': n, Email: n.toLowerCase().replace(' ', '.') + '@mail.example', 'Business Phone': '', 'Mobile Phone': m, City: 'Lahore' } })); },
  evidence: [
    { re: /view d365 prod contacts \S+/i, note: 'Quick Find for a mobile number returns no contacts, although the number is on the contact.', clue: 'Dynamics 365 > Sales › Contacts > search for a number' },
    { re: /view d365 prod custom contact/i, note: 'The Quick Find Active Contacts view searches Full Name, Email and Business Phone only. Mobile Phone is not a find column.', clue: 'Dynamics 365 > Settings › Customizations > Contact > Quick Find view' }
  ],
  chat: { open: 'Another caller had to spell their name three times. Any news?', topics: [
    { q: 'Which number did the agent search for, exactly?', a: '0300 1234567, that is Farah Khan. It is right there on her contact, in Mobile Phone.', k: /which|number|exactly/i },
    { q: 'Is the number in Business Phone or Mobile Phone on the contact?', a: 'Mobile Phone. Customers ring from their mobiles.', k: /business|mobile|field/i }],
    verify: { ok: 'Searching 0300 1234567 finds Farah Khan straight away. Brilliant, thank you!', no: env => P(env).qf.Contact.pending && P(env).qf.Contact.pending.includes('Mobile Phone') ? 'Still nothing when we search the number. Was the change put live?' : 'Still nothing.' } },
  works: has,
  causes: ['Phone numbers are stored wrongly', 'Quick Find only searches the view\'s find columns, and Mobile Phone was not one of them', 'The agents\' role lacks read on contacts', 'Search needs a licence'], cause: 1,
  keywords: ['quick find', 'find columns', 'view', 'publish', 'customization'],
  hints: ['Try it yourself: Dynamics 365 > Sales › Contacts, search for the number the user gives you (Chat).',
    'Settings › Customizations > Contact: Quick Find Active Contacts. Which columns does it search?',
    'Tick Mobile Phone as a find column > Save, then Publish all customizations. Nothing changes for users until it is published.'],
  lesson: 'Quick Find searches only the columns listed as Find columns in the table\'s Quick Find view. Adding one is a small customization, and customizations only reach users after Publish. (In a stricter company this goes through the CRM administrator; here the standard lets the service desk adjust search columns.)',
  model: 'Quick Find on contacts searched Full Name, Email and Business Phone only. Added Mobile Phone as a find column and published. Agents find callers by mobile number.',
  solve: ['#0', '=view d365 prod contacts 0300 1234567', '=view d365 prod custom contact', '@d365 qfcol env=prod entity=Contact col=Mobile Phone', '@d365 publish env=prod', '?']
  };
}, [{}]);

T(2, CAT, v => {
  const INC = 'CR712345';
  const linked = env => S.d365Ensure(env).esc.some(x => new RegExp(INC, 'i').test(x.ref + ' ' + x.details + ' ' + x.summary));
  return {
  title: 'Dynamics is crawling for everyone this morning', branch: HQ, priority: 'High', reporter: { name: 'Kiran Shahid', role: 'Sales Operations Analyst' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'Since about 10 o\'clock Dynamics is unusable. Pages take a minute to open and half the time we get "Something went wrong. Try again". Everyone in sales has it. Did IT change something?',
  setup(env) { const d = S.d365Ensure(env); d.health.push({ id: INC, title: 'Users in Asia may experience slow performance or timeouts in Dynamics 365 apps', svc: 'Dynamics 365 apps', status: 'Service degradation', start: '10/12/2026 09:52', updated: '10/12/2026 10:35', impact: 'Users may see slow page loads and "Something went wrong" errors in model-driven apps.', scope: 'Environments hosted in the Asia region.', update: 'We identified a network configuration change in a datacenter and are rolling it back. Some users see improvement.', next: '10/12/2026 12:00' }); },
  evidence: [
    { re: /view ppac health cr712345/i, note: 'Microsoft service health: incident ' + INC + ' (since 09:52): slow performance and timeouts in Dynamics 365 for environments in Asia; rollback in progress, next update 12:00.', clue: 'Power Platform admin > Service health' },
    { re: /view ppac prod details/i, note: 'KH-Prod is hosted in the Asia region, so it is in the incident\'s scope.', clue: 'Power Platform admin > Environments > KH-Prod' }
  ],
  chat: { open: 'Still terrible. Half the sales team has given up and gone for tea.', topics: [
    { q: 'Is it everyone, and is anything else slow (Outlook, Teams, websites)?', a: 'Everyone in sales, and Rukhsana says customer service too. Outlook, Teams and the web are fine.', k: /everyone|else|outlook|teams/i },
    { q: 'Please restart your PC and clear the browser cache.', a: 'Done. Still crawling. And it is everyone, not just me.', k: /restart|cache/i },
    { q: 'It is a Microsoft service incident affecting Dynamics in our region; they are rolling back the cause. I will update you by 12:00. Please save your work often.', a: 'OK, good to know it is not us. I will tell the team.', k: /microsoft|incident|update you/i, act: env => S.d365Op(env, 'comms', { text: 'Microsoft incident ' + INC }) }],
    verify: { ok: 'It is fast again since 11:40. Thanks for keeping us posted.', no: env => !S.d365Ensure(env).health.length ? 'Still slow.' : 'Still slow, and nobody has told us what is going on.' } },
  works: env => linked(env),
  lasting: [{ ok: env => acted(env, 'd365-comms') >= 0, msg: 'Users were never told what is happening or when the next update comes. Communication is part of an incident.' }],
  penalties: [{ test: env => S.d365Ensure(env).esc.some(x => x.to === 'microsoft' && !new RegExp(INC, 'i').test(x.ref + ' ' + x.details + ' ' + x.summary)), pts: 10, msg: 'Opened a new Microsoft support case for a problem Microsoft already lists as an incident.' },
    { test: env => env.actions.some(x => /^d365-(admin|step|flowon)$/.test(x.type)), pts: 20, msg: 'Changed the system during a platform incident. Nothing on our side was broken.' }],
  causes: ['IT changed a setting', 'A Microsoft platform incident in the region that hosts KH-Prod', 'The office internet is slow', 'Too many users'], cause: 1,
  keywords: ['service health', 'incident', 'communication', 'escalation', 'microsoft'],
  hints: ['Ask (Chat) how wide it is and whether other cloud apps are slow. Then check Power Platform admin > Service health.',
    'Compare the incident\'s scope with KH-Prod\'s region (Power Platform admin > Environments).',
    'Link the Microsoft incident to your ticket: Service desk > Escalate a ticket > Microsoft, with the incident ID as the reference. No new support case is needed.',
    'Tell the users (Chat) what is happening and when the next update is.'],
  lesson: 'When a cloud service is slow for everyone, check the provider\'s service health before touching anything. If there is an incident, don\'t open a duplicate case or change settings: link the incident to your ticket, tell users what is happening and when you will update them, and close it when the provider restores service.',
  model: 'Dynamics slow/timeouts for all users since ~10:00, other apps fine. Microsoft incident ' + INC + ' (Asia region, rollback in progress); KH-Prod is in Asia. Linked the incident to the ticket (service desk escalation, no duplicate case), informed users with next update 12:00. Service restored 11:40.',
  solve: ['#0', '=view ppac health ' + INC, '=view ppac prod details', '@d365 esc to=microsoft prio=P2 summary=Dynamics 365 slow and timing out for all users (Microsoft incident ' + INC + ') details=Since about 10:00 all KH-Prod users in sales and customer service get slow pages and timeouts. Microsoft service health lists ' + INC + ' for Asia, rollback in progress. Outlook, Teams and the network are fine. Tracking only, no new support case. impact=All Dynamics users slowed down ref=' + INC, '#2', '?']
  };
}, [{}]);

/* ======================= L3 ======================= */
T(3, CAT, v => {
  const AID = '6f1e2c9a-0b7d-4e55-9a31-d2c7e1f04b88';
  const good = env => S.d365Ensure(env).esc.find(x => x.to === 'vendor' && new RegExp(AID.slice(0, 8), 'i').test(x.details + ' ' + x.ref + ' ' + x.summary) && /nullreference|object reference/i.test(x.details + ' ' + x.summary) && /kh-prod|production/i.test(x.details + ' ' + x.summary));
  return {
  title: 'Nobody can close a deal as Won on month-end day', branch: HQ, priority: 'Critical', reporter: { name: 'Hamza Iqbal', role: 'Head of Corporate Sales' }, start: 'HQ-IT-01',
  banner: BAN, docs: DOCS,
  body: 'Since this morning nobody in sales can close a deal as Won. Dynamics shows "Business Process Error" with something about an ERP connector. It is month-end and the targets close tonight. Please get whoever needs to fix this on it, fast.',
  setup(env) { const e = P(env); e.lastUpdate = '10/12/2026 04:00 (weekly service update)'; e.version = '9.2.26121.180'; e.traceSetting = 'Exception';
    e.solutions.push({ name: 'Tradelink ERP Connector', ver: '3.2.0', when: '02/10/2026 21:00', by: 'tradelink.support@partner.example', op: 'Install (managed)', ok: true, note: 'Publisher: Tradelink Solutions. Managed: cannot be edited in this environment.' });
    e.steps['Tradelink.ErpConnector.Plugins.OpportunityWon: Win of opportunity'] = { plugin: 'Tradelink.ErpConnector', msg: 'Win', ent: 'Opportunity', stage: 'Post-operation', on: true, managed: true };
    ['09:14', '09:31', '10:02'].forEach(t => e.trace.push({ when: '10/12/2026 ' + t, type: 'Tradelink.ErpConnector.Plugins.OpportunityWon', msg: 'Win of opportunity', depth: 1, err: 'System.NullReferenceException: Object reference not set to an instance of an object. at Tradelink.ErpConnector.Mapping.CurrencyMap.Resolve(Entity opportunity) at Tradelink.ErpConnector.Plugins.OpportunityWon.Execute(IServiceProvider sp). ActivityId: ' + AID + '. Connector 3.2.0, platform 9.2.26121.180.' })); },
  evidence: [
    { re: /view d365 prod trace/i, note: 'Plug-in trace: Tradelink.ErpConnector OpportunityWon throws NullReferenceException in CurrencyMap.Resolve on every Win since 09:14; activity ID ' + AID + '.', clue: 'Dynamics 365 > Settings › Plug-in trace log' },
    { re: /view d365 prod solutions/i, note: 'Tradelink ERP Connector 3.2.0 is a managed solution from Tradelink Solutions (installed 02/10, unchanged since).', clue: 'Dynamics 365 > Settings › Solution history' },
    { re: /view ppac prod details/i, note: 'KH-Prod got Microsoft\'s weekly service update at 04:00 today (version 9.2.26121.180); the errors started at the first Win after it.', clue: 'Power Platform admin > Environments > KH-Prod (Last service update)' }
  ],
  chat: { open: 'Any news? Who is fixing it?', topics: [
    { q: 'How many deals are waiting, and when exactly is the deadline?', a: '14 deals, about PKR 31 million. Targets close at 6 pm today.', k: /how many|deadline|waiting/i },
    { q: 'Can someone try closing one deal as Won again and read me the full error?', a: '"Business Process Error. Tradelink.ErpConnector.Plugins.OpportunityWon: Object reference not set to an instance of an object." The log file has a long ID in it: ' + AID + '.', k: /again|full error|read/i },
    { q: 'Shall I switch off the ERP connector so you can close the deals?', a: 'Will the orders still reach the ERP then? Finance said if orders do not reach the ERP the kitchens do not cook them...', k: /switch off|disable|connector/i }],
    verify: { ok: 'Tradelink confirmed a bug with this morning\'s platform update and sent a hotfix at 15:30. Deals close as Won again. Thank you for getting it to the right people so fast!', no: env => { const d = S.d365Ensure(env); const vend = d.esc.filter(x => x.to === 'vendor'); if (!d.esc.length) return 'Nobody seems to be working on it yet.'; if (!vend.length) return d.esc.some(x => x.to === 'microsoft') ? 'Microsoft replied: the exception is inside Tradelink\'s managed solution; please contact the solution vendor.' : 'That team says the ERP connector is not theirs.'; const x = vend[vend.length - 1]; if (!/^P[12]$/.test(x.prio)) return 'Tradelink put it in their normal queue: 5 working days. Targets close TODAY.'; return 'Tradelink replied: "Please send the activity ID, the exact error and the environment so we can find it in our telemetry."'; } } },
  works: env => { const x = good(env); return !!x && /^P[12]$/.test(x.prio); },
  penalties: [{ test: env => env.actions.some(x => x.type === 'd365-step' && x.on === false), pts: 25, msg: 'Disabled the vendor\'s connector step: deals close, but no orders reach the ERP and the kitchens never see them.' },
    { test: env => S.d365Ensure(env).esc.some(x => x.to === 'microsoft'), pts: 10, msg: 'Sent it to Microsoft: the exception is inside a third-party managed solution, so Microsoft would send you to the vendor and you lose hours.' }],
  causes: ['Microsoft broke Dynamics', 'The vendor\'s ERP connector fails after this morning\'s platform update (a bug in their code), so it must go to the vendor with full details', 'The sales role lost a privilege', 'The ERP server is down'], cause: 1,
  keywords: ['plug-in trace', 'isv', 'managed solution', 'vendor escalation', 'activity id', 'service update'],
  hints: ['Read the real error: Dynamics 365 > Settings › Plug-in trace log. Whose code throws it?',
    'Settings › Solution history: who publishes that code? Power Platform admin > KH-Prod: what changed on the platform today?',
    'Ask (Chat) for the business impact and the deadline.',
    'Service desk > Escalate a ticket > Tradelink Solutions, priority P1 or P2: environment (KH-Prod), exact error, activity ID, versions, when it started (after the 04:00 update), steps to reproduce, and the impact. Do not disable the connector.'],
  lesson: 'When the failing code belongs to a vendor (a managed ISV solution), you cannot fix it: escalate to the vendor, not Microsoft, with everything they need to act at once: environment, exact error, activity/correlation ID, versions, what changed, steps to reproduce, and the business impact with a deadline. A good escalation saves hours.',
  model: 'Close as Won failed since 09:14: Tradelink ERP Connector 3.2.0 (managed ISV solution) OpportunityWon throws NullReferenceException in CurrencyMap.Resolve, first seen after Microsoft\'s 04:00 service update (9.2.26121.180). Escalated P2 to Tradelink with activity ID ' + AID + ', error, environment, versions, steps and impact (14 deals, PKR 31m, deadline 18:00). Connector left enabled so orders keep reaching the ERP. Vendor hotfix 15:30.',
  solve: ['=view d365 prod trace', '=view d365 prod solutions', '=view ppac prod details', '#0', '#1', '@d365 esc to=vendor prio=P2 summary=ERP Connector fails on Close as Won in KH-Prod since todays service update details=Environment KH-Prod (production). Since 09:14 today every Close as Won fails: Tradelink.ErpConnector.Plugins.OpportunityWon System.NullReferenceException in CurrencyMap.Resolve. ActivityId ' + AID + '. Connector 3.2.0, platform 9.2.26121.180 (Microsoft service update at 04:00 today). Steps: open any open opportunity, Close as Won. Connector left enabled. impact=14 deals worth PKR 31 million cannot be closed, month-end targets close at 18:00 today ref=' + AID, '?']
  };
}, [{}]);
})();
