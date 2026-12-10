/* Branchline Help Desk: more of Dynamics 365 (simulated), for the user-assist, lookup, reporting and escalation tickets.
   Adds to each environment: the opportunity business process flow (stages and required steps), record state
   (active / inactive) with created-by history, Quick Find views and publishing of customizations, miscellaneous
   privileges (Export to Excel) and the KH Sales Reporting role, dashboards and the views their charts use,
   approvals (Power Automate), plus tenant-wide service health and escalations (service desk, vendor, Microsoft). */
(function () {
'use strict';
const S = window.SIM, lc = S.lc, act = S.act;
const DOM = S.M365DOM;
const baseEnsure = S.d365Ensure;
S.d365Ensure = function (env) {
  const fresh = !env.d365; const d = baseEnsure(env);
  if (!fresh && d.v2) return d;
  d.v2 = true; d.health = d.health || []; d.esc = d.esc || [];
  Object.values(d.envs).forEach(e => {
    e.bpf = { name: 'Opportunity Sales Process', stages: [{ name: 'Qualify', req: ['Budget amount', 'Purchase timeframe'] }, { name: 'Develop', req: ['Customer need', 'Proposed solution'] }, { name: 'Propose', req: ['Decision maker identified', 'Proposal presented'] }, { name: 'Close', req: ['Final proposal ready'] }] };
    e.records.forEach(r => { r.created = r.created || '14/03/2026'; r.createdBy = r.createdBy || r.owner; r.history = r.history == null ? 6 + (r.name.length % 9) : r.history; if (r.type === 'Opportunity' && !r.stage) { r.stage = 'Develop'; r.f = { 'Budget amount': 'PKR ' + (r.value || 900000), 'Purchase timeframe': 'This quarter', 'Customer need': 'Staff meals', 'Proposed solution': 'Daily delivery' }; } });
    e.qf = { Contact: { name: 'Quick Find Active Contacts', find: ['Full Name', 'Email', 'Business Phone'], pending: null, cols: ['Full Name', 'Email', 'Business Phone', 'Mobile Phone', 'Company Name', 'City'] }, Account: { name: 'Quick Find Active Accounts', find: ['Account Name', 'Account Number', 'Main Phone'], pending: null, cols: ['Account Name', 'Account Number', 'Main Phone', 'City', 'Email'] } };
    e.unpublished = [];
    Object.keys(e.roles).forEach(n => { e.roles[n].misc = e.roles[n].misc || { 'Export to Excel': /System Administrator|Sales Manager|Customer Service Manager/.test(n), Print: true, 'Go Mobile': true, 'Bulk edit': /Administrator|Manager/.test(n) }; });
    e.roles['KH Sales Reporting'] = { custom: true, desc: 'Add-on for sales team leads: Export to Excel and read all opportunities in Corporate Catering. Granted on approval of the Head of Corporate Sales.', p: JSON.parse(JSON.stringify(e.roles.Salesperson.p)), misc: { 'Export to Excel': true, Print: true, 'Go Mobile': true, 'Bulk edit': false } };
    e.roles['KH Sales Reporting'].p.Opportunity.Read = 'Parent: Child Business Units';
    e.views = { Opportunity: { 'My Open Opportunities': 'Owner equals current user AND Status equals Open', 'Open Opportunities': 'Status equals Open', 'All Opportunities': '(no filter: open, won and lost)', 'Closed Opportunities': 'Status equals Won or Lost' }, Account: { 'Active Accounts': 'Status equals Active', 'My Active Accounts': 'Owner equals current user AND Status equals Active', 'Inactive Accounts': 'Status equals Inactive' } };
    e.dash = { 'Sales Pipeline (KH)': { type: 'System dashboard', owner: 'Organization', charts: [{ name: 'Pipeline by stage', ent: 'Opportunity', view: 'Open Opportunities' }, { name: 'Won this quarter by owner', ent: 'Opportunity', view: 'Closed Opportunities' }] }, 'Complaints overview': { type: 'System dashboard', owner: 'Organization', charts: [{ name: 'Open cases by agent', ent: 'Case', view: 'Active Cases' }] } };
    e.approvals = [];
  });
  return d;
};
const DEP = () => S.D365.DEPTHS;
S.d365Rec = (e, id) => { const s = lc(String(id || '')); return e.records.find(r => lc(r.id) === s) || e.records.find(r => lc(r.name) === s); };
S.d365CanExport = (e, upn) => { const u = e.users[upn]; return !!u && u.roles.some(r => e.roles[r] && e.roles[r].misc && e.roles[r].misc['Export to Excel']); };
S.d365Search = (e, ent, q) => { const v = e.qf[ent]; const s = lc(q); return e.records.filter(r => r.type === ent && r.state === 'Active' && v.find.some(c => lc((r.cols || {})[c] || (c === 'Full Name' || c === 'Account Name' ? r.name : '')).replace(/[\s-]/g, '').includes(s.replace(/[\s-]/g, '')))); };
const now = env => '10/12/2026 ' + String(10 + Math.floor((env.tick % 300) / 60)).padStart(2, '0') + ':' + String(env.tick % 60).padStart(2, '0');

const baseOp = S.d365Op;
S.d365Op = function (env, op, a) {
  const d = S.d365Ensure(env); const e = S.d365Env(env, a.env); const by = 'it.tech@' + DOM;
  const log = (what, target) => e.audit.push({ time: now(env), by, op: what, target: target || '' });
  const bool = v => !(v === false || v === 'false' || v === '$false' || v === 'off' || v === '0' || v === 'no');
  if (op === 'recstate') {
    const r = S.d365Rec(e, a.id || a.name); if (!r) return 'Record not found: ' + (a.id || a.name);
    const want = /^(active|activate)$/i.test(a.state) ? 'Active' : 'Inactive'; if (r.state === want) return 'The record is already ' + want + '.';
    r.state = want; act(env, 'd365-recstate', r.id, { env: e.key, state: want }); log((want === 'Active' ? 'Activate' : 'Deactivate') + ' ' + r.type, r.name); return '';
  }
  if (op === 'oppfield') {
    const r = S.d365Rec(e, a.id || a.name); if (!r || r.type !== 'Opportunity') return 'Opportunity not found';
    r.f = r.f || {}; r.f[a.field] = a.v || 'Yes'; act(env, 'd365-oppfield', r.id, { env: e.key, field: a.field, by: a.by || 'it.tech' }); log('Updated ' + a.field, r.name); return '';
  }
  if (op === 'oppstage') {
    const r = S.d365Rec(e, a.id || a.name); if (!r || r.type !== 'Opportunity') return 'Opportunity not found';
    const st = e.bpf.stages; const i = st.findIndex(x => x.name === r.stage); const miss = st[i].req.filter(f => !(r.f || {})[f]);
    if (miss.length) return 'You must provide a value for ' + miss.join(' and ') + ' before you can move to the next stage.';
    if (i >= st.length - 1) return 'This is the last stage.'; r.stage = st[i + 1].name; act(env, 'd365-oppstage', r.id, { env: e.key, stage: r.stage, by: a.by || 'it.tech' }); log('Moved to stage ' + r.stage, r.name); return '';
  }
  if (op === 'qfcol') {
    const v = e.qf[a.entity || 'Contact']; if (!v) return 'View not found'; if (!v.cols.includes(a.col)) return 'Column not found: ' + a.col;
    const p = v.pending || v.find.slice(); if (a.remove === true || a.remove === 'true') { const i = p.indexOf(a.col); if (i >= 0) p.splice(i, 1); } else if (!p.includes(a.col)) p.push(a.col);
    v.pending = p; if (!e.unpublished.includes(v.name)) e.unpublished.push(v.name); act(env, 'd365-qfcol', v.name, { env: e.key, col: a.col }); log('Saved view ' + v.name + ' (not published)'); return '';
  }
  if (op === 'publish') {
    if (!e.unpublished.length) return 'There are no unpublished customizations.';
    Object.values(e.qf).forEach(v => { if (v.pending) { v.find = v.pending; v.pending = null; } }); const n = e.unpublished.splice(0); act(env, 'd365-publish', e.key, { what: n }); log('Publish all customizations: ' + n.join(', ')); return '';
  }
  if (op === 'misc') {
    const rn = Object.keys(e.roles).find(r => lc(r) === lc(a.role)); if (!rn) return 'Security role not found: ' + a.role; if (rn === 'System Administrator') return 'The System Administrator role cannot be edited.';
    e.roles[rn].misc[a.priv || 'Export to Excel'] = bool(a.on); act(env, 'd365-misc', rn, { env: e.key, priv: a.priv || 'Export to Excel', on: bool(a.on) }); log('Security role ' + rn + ': ' + (a.priv || 'Export to Excel') + ' = ' + (bool(a.on) ? 'Yes' : 'No')); return '';
  }
  if (op === 'chartview') {
    const ds = e.dash[Object.keys(e.dash).find(k => lc(k) === lc(a.dash))]; if (!ds) return 'Dashboard not found'; const c = ds.charts.find(x => lc(x.name) === lc(a.chart)) || ds.charts[0];
    if (!e.views[c.ent] || !e.views[c.ent][a.view]) return 'View not found: ' + a.view; c.view = a.view; act(env, 'd365-chartview', a.dash, { env: e.key, chart: c.name, view: a.view }); log('Dashboard ' + a.dash + ': chart ' + c.name + ' now uses view ' + a.view); return '';
  }
  if (op === 'approval') {
    const ap = e.approvals.find(x => lc(x.id) === lc(a.id)) || e.approvals[0]; if (!ap) return 'Approval not found'; if (ap.status !== 'Pending') return 'This approval is already ' + ap.status + '.';
    if (a.do === 'reassign') { const to = S.m365U(env, a.to); if (!to) return 'User not found: ' + a.to; ap.history.push({ when: now(env), what: 'Reassigned from ' + ap.assignedTo + ' to ' + to.upn + ' by ' + by }); ap.assignedTo = to.upn; act(env, 'd365-apreassign', ap.id, { env: e.key, to: to.upn }); log('Approval reassigned to ' + to.upn, ap.title); if (ap.canApprove.includes(to.upn) && !ap.away.includes(to.upn)) { ap.status = 'Approved'; ap.outcome = 'Approved by ' + to.name + ' at ' + now(env) + ': "OK, within policy for this customer."'; ap.history.push({ when: now(env), what: ap.outcome }); act(env, 'd365-approved', ap.id, { env: e.key, by: to.upn }); } else ap.history.push({ when: now(env), what: to.name + ' replied: "I do not have authority to approve discounts. Please send it to the right approver."' }); return ''; }
    if (a.do === 'approve' || a.do === 'reject') { ap.status = a.do === 'approve' ? 'Approved' : 'Rejected'; ap.outcome = ap.status + ' by ' + by; ap.history.push({ when: now(env), what: ap.outcome }); act(env, 'd365-apself', ap.id, { env: e.key, v: a.do }); log('Approval ' + ap.status + ' by IT', ap.title); return ''; }
    return 'Unknown approval action';
  }
  if (op === 'esc') {
    const to = lc(a.to || ''); const k = /vendor|tradelink/.test(to) ? 'vendor' : /microsoft|ms\b/.test(to) ? 'microsoft' : /crm|admin|farhan/.test(to) ? 'crmadmin' : /network/.test(to) ? 'network' : /erp/.test(to) ? 'erp' : '';
    if (!k) return 'Choose who to escalate to.'; if (!a.summary || String(a.summary).length < 8) return 'Write a short summary.'; if (!a.details || String(a.details).length < 30) return 'Describe the problem in more detail (what happens, where, since when, what you checked).';
    const id = (k === 'microsoft' ? 'MS-2612100' : k === 'vendor' ? 'TL-' : 'REQ-') + String(4400 + d.esc.length + 17);
    d.esc.push({ id, to: k, prio: a.prio || 'P3', summary: a.summary, details: a.details, impact: a.impact || '', approver: a.approver || '', ref: a.ref || '', when: now(env), status: 'Submitted' });
    act(env, 'd365-esc', k, { id, prio: a.prio || 'P3' }); return '';
  }
  if (op === 'comms') { d.comms = (d.comms || []).concat([{ when: now(env), text: a.text || '' }]); act(env, 'd365-comms', 'users', { text: a.text || '' }); return ''; }
  return baseOp(env, op, a);
};
})();
