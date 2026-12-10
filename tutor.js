/* Branchline Help Desk: the AI tutor.
   A side panel on every ticket. It explains WHY each hint is the right step (the concept, the logic, what the output means)
   and answers the learner's own questions, using the ticket, the hints shown, the findings, the chat and the terminal/GUI log.
   Live answers come from Claude through the page's `sample` capability. Without it, the panel falls back to explain.js.
   It reads the open ticket through window.HD (app.js) and never changes the simulation. */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cut = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + ' …[cut]' : s; };

let samplePromise = null, sample, ready = false, busy = null, open = false;
function getSample() {
  if (!samplePromise) {
    samplePromise = (window.claude && window.claude.use ? window.claude.use('sample') : Promise.resolve(null))
      .then(x => { sample = x || null; ready = true; drawStatus(); return sample; })
      .catch(() => { sample = null; ready = true; drawStatus(); return null; });
  }
  return samplePromise;
}

/* ---------- what the tutor knows about the ticket ---------- */
const TIER = { 1: 'L1', 2: 'L2', 3: 'L3' };
function context(ss) {
  const sc = ss.sc, L = [];
  L.push('TICKET ' + sc.id + ' (' + TIER[sc.tier] + ', ' + sc.cat + ', priority ' + sc.priority + '): ' + sc.title);
  L.push('Reported by ' + sc.reporter.name + ' (' + sc.reporter.role + '), branch ' + sc.branch + '. Session starts on ' + sc.start + '.');
  L.push('Ticket text: ' + sc.body);
  L.push('Status: ' + (ss.claimed ? 'claimed' : 'not claimed yet') + '; user confirmed fix: ' + (ss.verified ? 'yes' : 'no') + '; closed: ' + (ss.closed ? 'yes' : 'no') + '.');
  if (ss.claimed) {
    const cli = ss.env.cli;
    L.push('Student is currently on: ' + ss.env.cur + (cli ? ' and inside an SSH session to ' + cli.dev + ' (router/switch CLI, mode ' + cli.mode + ')' : '') + (ss.env.lsh ? ' (in a Linux SSH shell)' : '') + '. Current prompt: ' + window.HD.prompt());
  }
  const ev = sc.evidence || [];
  L.push('\nFINDINGS the student has logged (' + ss.found.length + '/' + ev.length + '):' + (ss.found.length ? '\n- ' + ss.found.map(i => ev[i].note).join('\n- ') : ' none yet'));
  const shown = sc.hints.slice(0, ss.hints);
  L.push('\nHINTS the student has opened (' + ss.hints + '/' + sc.hints.length + '):' + (shown.length ? '\n' + shown.map((h, i) => (i + 1) + '. ' + h).join('\n') : ' none yet'));
  const ppl = ss.people || [], nm = id => { const p = ppl.find(x => x.id === (id || 'u')); return p ? p.name + ' (' + p.role + ')' : sc.reporter.name; };
  const chat = ss.chat.slice(-16).map(m => (m.who === 'me' ? 'Student to ' + nm(m.to) : m.who === 'sys' ? 'System' : nm(m.to)) + ': ' + cut(m.t, 300));
  if (chat.length) L.push('\nCHAT with the user/staff (latest):\n' + chat.join('\n'));
  /* terminal + GUI log: lines starting "# " are GUI actions logged as the equivalent command */
  let term = [], size = 0;
  for (let i = ss.term.length - 1; i >= 0 && size < 7000; i--) { const t = cut(ss.term[i].t, 900); term.unshift(t); size += t.length; }
  if (term.length > 1) L.push('\nTERMINAL AND GUI LOG (latest, oldest first; "# ..." lines are desktop-tool actions):\n' + term.join('\n'));
  if (ss.notes && /\S/.test(ss.notes.replace(/Symptom:|Root cause:|Action taken:|Verified by user:/g, ''))) L.push('\nSTUDENT\'S RESOLUTION NOTES DRAFT:\n' + cut(ss.notes, 1200));
  L.push('\nINSTRUCTOR NOTES (hidden from the student; use them to be accurate, do not quote or hand them over):');
  L.push('All hint steps:\n' + sc.hints.map((h, i) => (i + 1) + '. ' + h + (i >= ss.hints ? '  [NOT yet opened]' : '')).join('\n'));
  if (sc.causes) L.push('Root cause choices: ' + sc.causes.map((c, i) => (i + 1) + ') ' + c).join(' | ') + '. Correct: ' + (sc.cause + 1) + '.');
  if (sc.lesson) L.push('Lesson: ' + sc.lesson);
  if (sc.model) L.push('Model resolution: ' + cut(sc.model, 1200));
  return L.join('\n');
}
const RULES = `You are the tutor inside "Branchline Help Desk", a practice simulator where a student learns IT support (L1 to L3) by working realistic tickets for a fictional food chain, Karak House (domain karakhouse.local, branches in Lahore, Karachi, Islamabad and Rawalpindi). Everything is simulated; the student works on simulated Windows desktops, PowerShell, Linux over ssh, router/switch CLIs, firewalls, Microsoft 365 and AWS consoles.

Your job is to TEACH. The hints already tell the student WHAT to do; you explain WHY:
- The reasoning: why this step comes now, what question it answers, what it rules in or out.
- The concept underneath (how DNS, DHCP, AD, VLANs, OSPF, NAT, permissions, services... actually work), in plain words, with a small concrete example from this ticket.
- What each part of a command or click does, what output to expect, and what different results would mean.
- How a real technician would think: symptom, then hypothesis, then test, then fix, then verify, then document. Note real-world good practice and safety (least privilege, saving config, change control, telling the user).

Rules:
- Use the ticket context below. Refer to the student's actual output and commands when they help ("your ping to 10.20.1.1 timed out, which means...").
- Do not spoil steps the student has not opened yet, and do not reveal the root cause before they have the evidence. When they ask "what next" or for the answer, give a nudge: the question to ask, where to look, which tool shows it. If they insist, give a slightly bigger nudge and remind them the Hint button is there. Once the ticket is closed, you can discuss everything.
- Like a real service desk, tickets do not hand the student IP addresses, device names, passwords, standards or recent changes. When the student needs one, teach the real way to find it: the IT docs on the intranet (Browser > Intranet: Servers & devices, Network standards, Change calendar, Password vault), DNS (nslookup / Resolve-DnsName), Active Directory (Get-ADComputer -Filter 'Name -like "SDR-*"'), ipconfig (default gateway, DNS servers), the device itself (show ip dhcp binding, show mac address-table, show cdp neighbors), or asking the user or on-site staff (stickers, labels, what changed). Explain why a real tech checks these sources, and that the docs can be wrong, so confirm on the device.
- If the student is wrong or guessing, say so kindly and show how to check.
- Commands you show must be ones that work in a real tool; keep them short.
- If a question is unrelated to IT or the ticket, answer briefly and steer back.
- Be concise: short paragraphs and bullets, under about 250 words unless asked for more. Markdown allowed: **bold**, \`code\`, fenced code blocks, "- " bullets.
- When it fits, end with ONE short question that checks understanding.
- Simple English: the student is learning, and English may be their second language.`;

/* ---------- panel ---------- */
let root;
function build() {
  if (root) return;
  root = document.createElement('div');
  root.innerHTML = `<button class="tutorfab" id="tutorfab" type="button" hidden aria-controls="tutorp" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 9h8M8 12h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Ask the tutor</button>
  <aside class="tutorp" id="tutorp" hidden aria-label="AI tutor">
    <div class="tuhead"><div><h2>Tutor</h2><p class="small" id="tusub"></p></div><button class="tux" id="tuclose" type="button" aria-label="Close tutor">✕</button></div>
    <div class="tulog" id="tulog" aria-live="polite"></div>
    <div class="tuquick" id="tuquick"></div>
    <form class="tuform" id="tuform"><label for="tuin" class="sr">Your question</label><textarea id="tuin" rows="2" placeholder="Ask anything about this ticket: why, how, what this output means…"></textarea><div class="tubtns"><button class="btn ghost sm" type="button" id="tustop" hidden>Stop</button><button class="btn red sm" type="submit" id="tusend">Ask</button></div></form>
    <p class="small tunote" id="tustatus"></p>
  </aside>`;
  document.body.appendChild(root);
  $('#tutorfab').onclick = () => toggle(true);
  $('#tuclose').onclick = () => toggle(false);
  $('#tuform').onsubmit = e => { e.preventDefault(); const v = $('#tuin').value.trim(); if (v) { $('#tuin').value = ''; ask(v, v); } };
  $('#tuin').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#tuform').requestSubmit(); } };
  $('#tustop').onclick = () => { if (busy) busy.abort(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !document.querySelector('.modal:not([hidden])')) toggle(false); });
  /* "Ask the tutor why" buttons under each hint */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.tutorwhy'); if (!b) return;
    const ss = window.HD.cur(); if (!ss) return;
    const i = +b.dataset.hint, h = ss.sc.hints[i]; if (h == null) return;
    toggle(true);
    ask('Explain hint ' + (i + 1) + ' to me: "' + h + '"\n\nWhy is this the right step at this point in the ticket, and what is the logic behind it? What concept is underneath it? What does each part of the command or click do, what should I expect to see, and what would different results tell me?', 'Why hint ' + (i + 1) + '?', { hint: h });
  });
}
function quick() {
  const ss = window.HD.cur(); if (!ss) return [];
  const Q = [];
  if (ss.hints) Q.push(['Why this step?', 'Explain the latest hint I opened (hint ' + ss.hints + '): why this step, the logic and concept behind it, and what I should look for in the result.', { hint: ss.sc.hints[ss.hints - 1] }]);
  Q.push(['Concept behind this ticket', 'Before I dig in: what IT concepts and systems does this ticket involve? Explain how they work normally, so I can understand what might be broken. Do not tell me the cause.']);
  if (ss.term.length > 1) Q.push(['Explain my last output', 'Look at the last command or action in my terminal/GUI log and its output. Explain what it means line by line where it matters, and what it tells me about this problem.']);
  Q.push(['Nudge me (no spoilers)', 'I am not sure what to do next. Based on what I have done so far, give me a small nudge: what question should I be asking and where could I look? Do not give me the exact answer.']);
  Q.push(['Check my thinking', 'Here is my current theory, tell me if the evidence supports it and how I could prove or disprove it: ']);
  return Q;
}
function toggle(v) {
  build(); open = v; const p = $('#tutorp'), f = $('#tutorfab');
  p.hidden = !v; f.setAttribute('aria-expanded', String(v)); document.body.classList.toggle('tutoron', v);
  if (v) { getSample(); draw(); setTimeout(() => $('#tuin').focus(), 30); } else f.focus();
}
function sync() {
  build();
  const ss = window.HD && window.HD.cur();
  $('#tutorfab').hidden = !ss;
  if (!ss && open) { open = false; $('#tutorp').hidden = true; document.body.classList.remove('tutoron'); }
  if (ss && open) draw();
}
function drawStatus() {
  const st = $('#tustatus'); if (!st) return;
  st.textContent = !ready ? 'Connecting the tutor…' : sample ? 'Answers come from Claude and can be wrong: check them against the real output. Asking the tutor is free; it does not use up hints.' : 'Live tutor is not available in this view, so it answers from the built-in step explanations only.';
}
function draw() {
  const ss = window.HD.cur(); if (!ss || !root) return;
  ss.tutor = ss.tutor || [];
  $('#tusub').textContent = ss.sc.id + ' · ' + ss.sc.title;
  const log = $('#tulog');
  log.innerHTML = ss.tutor.length ? ss.tutor.map(m => bubble(m)).join('') :
    `<div class="tuintro"><p><b>The hints tell you what to do. Ask me why.</b></p><p>I can see this ticket, the hints you opened, your findings, the chat and your terminal and desktop-tool log. Ask about the logic behind a step, a concept you do not get, what some output means, or check your theory. I will not spoil steps you have not reached.</p></div>`;
  log.scrollTop = log.scrollHeight;
  const q = quick();
  $('#tuquick').innerHTML = q.map((x, i) => `<button type="button" class="tuchip" data-q="${i}">${esc(x[0])}</button>`).join('');
  $('#tuquick').querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
    const x = q[+b.dataset.q];
    if (/: $/.test(x[1])) { const t = $('#tuin'); t.value = x[1]; t.focus(); t.setSelectionRange(t.value.length, t.value.length); return; }
    ask(x[1], x[0], x[2]);
  });
  drawStatus(); busyUi();
}
function bubble(m) {
  return `<div class="tum ${m.role === 'user' ? 'me' : 'ai'}${m.err ? ' err' : ''}">${m.role === 'user' ? esc(m.label || m.content) : md(m.content || (m.pending ? 'Thinking…' : ''))}</div>`;
}
function busyUi() { const s = $('#tusend'), t = $('#tustop'); if (!s) return; s.disabled = !!busy; t.hidden = !busy; $('#tuquick').querySelectorAll('button').forEach(b => { b.disabled = !!busy; }); }

/* small, safe markdown: escape first, then code blocks, inline code, bold, bullets, paragraphs */
function md(src) {
  const blocks = [];
  let s = esc(src).replace(/```[a-z]*\n?([\s\S]*?)(```|$)/g, (_, c) => { blocks.push('<pre class="tucode">' + c.replace(/\n$/, '') + '</pre>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s+(.+)$/gm, '<b>$1</b>');
  const out = []; let list = null;
  s.split('\n').forEach(line => {
    const li = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (li) { if (!list) { list = []; } list.push('<li>' + li[1] + '</li>'); return; }
    if (list) { out.push('<ul>' + list.join('') + '</ul>'); list = null; }
    if (line.trim()) out.push('<p>' + line + '</p>');
  });
  if (list) out.push('<ul>' + list.join('') + '</ul>');
  return out.join('').replace(/<p>\u0000(\d+)\u0000<\/p>|\u0000(\d+)\u0000/g, (_, a, b) => blocks[+(a || b)]);
}

/* ---------- asking ---------- */
async function ask(content, label, opt) {
  const ss = window.HD.cur(); if (!ss || busy) return;
  ss.tutor = ss.tutor || [];
  const me = { role: 'user', content, label }, ai = { role: 'assistant', content: '', pending: true };
  ss.tutor.push(me, ai); draw();
  const s = await getSample();
  const upd = () => { if (window.HD.cur() !== ss || !open) return; const els = $('#tulog').querySelectorAll('.tum'); const el = els[els.length - 1]; if (el) { el.className = 'tum ai' + (ai.err ? ' err' : ''); el.innerHTML = md(ai.content || 'Thinking…'); const lg = $('#tulog'); if (lg.scrollHeight - lg.scrollTop - lg.clientHeight < 160) lg.scrollTop = lg.scrollHeight; } };
  if (!s) { ai.pending = false; ai.content = offline(ss, opt); draw(); return; }
  /* history: earlier turns as they were, the new question gets the fresh ticket context */
  const hist = ss.tutor.slice(0, -2).filter(m => m.content && !m.err).slice(-12).map(m => ({ role: m.role, content: m.content }));
  while (hist.length && hist[0].role !== 'user') hist.shift();
  const msgs = hist.concat([{ role: 'user', content: RULES + '\n\n=== CURRENT TICKET STATE ===\n' + context(ss) + '\n=== END ===\n\nStudent asks: ' + content }]);
  if (hist.length) msgs[0] = { role: 'user', content: '(Earlier question in this tutoring session.) ' + msgs[0].content };
  busy = new AbortController(); busyUi();
  try {
    const r = await s(msgs, { signal: busy.signal, cache: false, modelTier: 'default', onText: ({ text }) => { ai.content = text; upd(); } });
    ai.content = (r && r.text) || ai.content || '(No answer.)';
    if (r && r.truncated) ai.content += '\n\n*(Answer was cut short. Ask me to continue.)*';
  } catch (e) {
    ai.err = true;
    const code = e && e.code;
    ai.content = (e && e.text ? e.text + '\n\n' : '') + (code === 'not_granted' ? 'The tutor was not allowed to ask Claude. Here is the built-in explanation instead.\n\n' + offline(ss, opt)
      : code === 'rate_limited' ? 'The tutor is busy right now. Wait a minute and ask again.'
      : /abort/i.test((e && (e.name || e.message)) || '') || code === 'aborted' ? '(Stopped.)' : 'Something went wrong reaching the tutor' + (e && e.message ? ': ' + e.message : '') + '. Try again.');
    if (code === 'not_granted') { sample = null; }
  } finally {
    ai.pending = false; busy = null;
    if (window.HD.cur() === ss && open) draw();
  }
}
/* fallback when live answers are not available: the explain.js block for the hint, as plain text */
function offline(ss, opt) {
  const h = opt && opt.hint;
  if (h && window.EXPLAIN) {
    const d = document.createElement('div'); d.innerHTML = window.EXPLAIN.html(h);
    const parts = [];
    d.querySelectorAll('.xgui li, .xcmd > code, .xcmd p, .xparts tr, .xterms li').forEach(x => {
      if (x.matches('.xcmd > code')) parts.push('\n**`' + x.textContent + '`**');
      else if (x.matches('tr')) { const td = x.querySelectorAll('td'); parts.push('- `' + td[0].textContent + '`: ' + td[1].textContent); }
      else if (x.matches('p')) parts.push(x.innerHTML.replace(/<b>(.*?)<\/b>/g, '**$1**').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
      else parts.push('- ' + x.textContent);
    });
    if (parts.length) return parts.join('\n');
  }
  return 'Live answers are not available in this view. Open the "Explain this step" block under each hint for what each command and setting does.';
}

window.TUTOR = { sync, open: () => toggle(true) };
})();
