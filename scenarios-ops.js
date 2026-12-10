/* Branchline Help Desk: Linux server automation, monitoring (Grafana/Prometheus), backups and patching.
   Ubuntu servers: HQ-WEB01 (reports site), HQ-MON01 (Grafana + Prometheus), HQ-VPN01 (OpenVPN). Connect from PowerShell with ssh. */
(function () {
'use strict';
const S = window.SIM, H = window.H, T = H.T, g = H.g;
const G = 1024 * 1024 * 1024, M = 1024 * 1024;
const LX = (env, n) => env.linux[n];
const day = n => { const d = new Date(Date.UTC(2026, 11, 5 - n)); return d.toISOString().slice(0, 10); };
const HQ = 'Head Office, Lahore';
/* the reports app writes a dated log every day */
function reportLogs(L, days, each) {
  for (let i = 1; i <= days; i++) S.lxFile(L, '/var/log/khreports/app-' + day(i) + '.log', '', { size: each, owner: 'www-data', age: i });
  S.lxFile(L, '/var/log/khreports/app.log', '2026-12-05 10:2' + '1:07 INFO GET /reports/daily 200\n', { size: 0.6 * G, owner: 'www-data', age: 0 });
}
const kept = (L, maxAge) => Object.keys(L.fs).filter(p => /\/var\/log\/khreports\/app-.*\.log$/.test(p)).map(p => L.fs[p].age);
const svcUp = (env, h, s) => LX(env, h).services[s].active;
const diskPct = (env, h) => S.linuxDisk(LX(env, h)).pct;

/* ---- L1: disk full on HQ-WEB01 takes the reports site down ---- */
T(1, 'Linux & Automation', v => ({
  title: 'Daily reports site down: server disk is full', branch: HQ, priority: 'High', reporter: { name: v.who, role: v.role }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. Linux servers: ssh it.tech@<server> (your key is already set up), sudo for admin commands.',
  body: 'The daily sales report page shows "502 Bad Gateway" since early morning. Grafana sent "Disk usage high: HQ-WEB01 (100%)". Area managers need the report before their 11:00 call.',
  setup(env) {
    const L = LX(env, 'HQ-WEB01'); reportLogs(L, 24, 1.25 * G);
    L.services.khreports.active = false; L.journal.khreports = ['Dec 05 06:12:03 hq-web01 gunicorn[2211]: OSError: [Errno 28] No space left on device: \'/var/log/khreports/app.log\'', 'Dec 05 06:12:03 hq-web01 systemd[1]: khreports.service: Main process exited, code=exited, status=1/FAILURE', 'Dec 05 06:12:03 hq-web01 systemd[1]: khreports.service: Failed with result \'exit-code\'.'];
    env.graf.rules.push({ name: 'Disk usage high', metric: 'disk', op: '>', value: 90, for: '5m', hosts: 'linux', contact: 'IT Support email', severity: 'critical', paused: false });
  },
  evidence: [
    { re: /\bdf\b/i, note: 'df -h on HQ-WEB01: / is 100% full (40G of 40G).', clue: 'ssh to HQ-WEB01 and check free space with df -h' },
    { re: /\bdu\b|ls\s+-l.*khreports|ncdu/i, note: 'du: /var/log/khreports holds about 30 GB: one log per day for 24 days, never cleaned up.', clue: 'Find what is using the space: sudo du -sh /var/log/*' },
    { re: /(systemctl\s+status|journalctl).*khreports/i, note: 'khreports.service failed at 06:12: "No space left on device" writing app.log.', clue: 'Check the app service: systemctl status khreports (or journalctl -u khreports)' }
  ],
  chat: { open: 'The reports page just says 502 Bad Gateway. I have a call with the area managers at 11. Can you help?', topics: [
    { q: 'When did it last work?', a: 'Yesterday evening at about 9 it was fine. This morning, nothing.', k: /when|last|work/i },
    { q: 'Do we need to keep old report logs?', a: 'Audit only needs the last 7 days of logs. Older than that we never look at.', k: /keep|old|log|delete|audit/i }],
    verify: { ok: 'The daily report opens again and the numbers are there. Thank you!', no: env => svcUp(env, 'HQ-WEB01', 'khreports') ? 'Still 502.' : 'Still 502 Bad Gateway.' } },
  works: env => svcUp(env, 'HQ-WEB01', 'khreports') && diskPct(env, 'HQ-WEB01') < 90,
  penalties: [
    { test: env => !LX(env, 'HQ-WEB01').fs['/var/log/khreports/app.log'], pts: 15, msg: 'Deleted app.log, the file the running app writes to. Delete old rotated logs, not the live one.' },
    { test: env => kept(LX(env, 'HQ-WEB01')).filter(a => a <= 7).length < 7, pts: 15, msg: 'Deleted logs from the last 7 days, which audit still needs.' }],
  causes: ['The web server is under attack', 'The disk filled up with old application logs, so the app crashed', 'The database is down', 'An expired TLS certificate'], cause: 1,
  keywords: ['disk', 'full', 'df', 'du', 'log', 'find', '-mtime', 'restart'],
  hints: [
    'In PowerShell run ssh it.tech@hq-web01, then df -h to see which filesystem is full.',
    'Find the big folder: sudo du -sh /var/log/* then sudo du -sh /var/log/khreports/* (or ls -lh /var/log/khreports).',
    'Delete only the logs older than 7 days: sudo find /var/log/khreports -name "app-*.log" -mtime +7 -delete. Check again with df -h.',
    'Start the app again: sudo systemctl restart khreports, then systemctl status khreports. Ask the user to reload the page.'],
  lesson: 'When a Linux service dies, read its journal first. "No space left on device" means check df -h, then du to find the folder. Free space safely (old rotated logs with find -mtime), keep what audit needs, never delete the live log. Then plan log rotation so it does not happen again.',
  model: 'HQ-WEB01 / at 100% (df). du: /var/log/khreports ~30 GB of daily logs never cleaned. khreports.service failed: ENOSPC. Deleted app-*.log older than 7 days with find -mtime +7 -delete (kept last 7 days and live app.log); disk now ~' + 'under 50%. Restarted khreports, active. User confirmed report loads. Follow-up: logrotate/cron cleanup.',
  solve: ['ssh hq-web01', 'df -h', 'sudo du -sh /var/log/*', 'systemctl status khreports', 'sudo find /var/log/khreports -name "app-*.log" -mtime +7 -delete', 'df -h', 'sudo systemctl restart khreports', 'exit', '?']
}), [{ who: 'Maryam Hussain', role: 'Area Manager' }]);

/* ---- L2: bash cleanup script + cron ---- */
T(2, 'Linux & Automation', v => ({
  title: 'Automate log cleanup on the reports server (bash + cron)', branch: HQ, priority: 'Medium', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. HQ-WEB01 (Ubuntu) runs KH Reports. Connect with ssh it.tech@hq-web01. Edit files with sudo nano <file>; edit root\'s crontab with sudo crontab -e.',
  body: 'Last month the reports server filled its disk with old logs. Kashif wants it automated: a bash script that deletes report logs (/var/log/khreports/app-*.log) older than ' + v.days + ' days, run by cron every night. Never touch the live app.log.',
  setup(env) { const L = LX(env, 'HQ-WEB01'); reportLogs(L, 40, 0.5 * G); },
  evidence: [
    { re: /\bdf\b|\bdu\b/i, note: 'Disk is at about 60% and growing about 0.5 GB a day from report logs.', clue: 'Check how full the disk is (df -h) and what is using it (du)' },
    { re: /crontab\s+-l/i, note: 'crontab -l: root has no cleanup job yet.', clue: 'Check what is already scheduled: sudo crontab -l' },
    { re: /ls.*khreports|find\s+\/var\/log\/khreports/i, note: 'There are 40 dated logs (app-YYYY-MM-DD.log) and the live app.log.', clue: 'List the log folder: ls -lh /var/log/khreports' }
  ],
  chat: { open: 'Can you set up the nightly cleanup we talked about? Keep ' + v.days + ' days of logs, delete older. I want it in a script, not a one-liner in cron, so we can add more later.', topics: [
    { q: 'What time should it run?', a: 'Any time at night, the reports are not used after 23:00. 02:30 is good.', k: /time|when|night|schedule/i },
    { q: 'Where should the script live?', a: '/usr/local/bin is our standard for admin scripts. Call it log-cleanup.sh.', k: /where|path|name|script/i },
    { q: 'Should it log what it did?', a: 'Nice to have: append to /var/log/log-cleanup.log.', k: /log what|output|record/i }],
    verify: { ok: 'I ran the job by hand with you and checked tomorrow\'s plan. Old logs go, recent ones stay. Perfect.', no: env => { const r = env.__cronOut || ''; return 'Not yet. ' + r; } } },
  works: env => {
    const L = LX(env, 'HQ-WEB01'); const after = S.lxCronDryRun(env, L); const left = kept(after);
    const ok = !after.fs['/var/log/khreports/app.log'] ? false : left.every(a => a <= v.days) && left.filter(a => a <= v.days).length === v.days;
    env.__cronOut = !S.cronJobs(L, 'root').length && !Object.keys(L.cron).some(u => S.cronJobs(L, u).length) ? 'There is no cron job yet (sudo crontab -l is empty).' : !after.fs['/var/log/khreports/app.log'] ? 'The job deleted the live app.log!' : left.some(a => a > v.days) ? 'When the job runs, old logs are still there. Check the script path, that it is executable, and the find command.' : 'When the job runs it deletes logs we need to keep.';
    return ok;
  },
  lasting: [{ ok: env => { const x = LX(env, 'HQ-WEB01').fs['/usr/local/bin/log-cleanup.sh']; return !!x && /^#!\/bin\/(ba)?sh/.test(x.c || ''); }, msg: 'There is no /usr/local/bin/log-cleanup.sh script starting with #!/bin/bash, so the job cannot grow into the maintenance script Kashif asked for.' }],
  penalties: [{ test: env => S.did(env, 'lx-useradd') || S.did(env, 'lx-userdel'), pts: 10, msg: 'Changed user accounts, which this ticket did not ask for.' }],
  causes: ['Log files are never cleaned up automatically', 'The disk is too small', 'The app has a memory leak', 'Cron is broken'], cause: 0,
  keywords: ['bash', 'script', 'cron', 'crontab', 'find', '-mtime', 'chmod', 'shebang'],
  hints: [
    'ssh it.tech@hq-web01, then ls -lh /var/log/khreports and df -h to see the problem.',
    'Create the script: sudo nano /usr/local/bin/log-cleanup.sh with these lines:\n#!/bin/bash\nfind /var/log/khreports -name "app-*.log" -mtime +' + v.days + ' -delete\necho "$(date +%F) cleanup done" >> /var/log/log-cleanup.log',
    'Make it executable and test it once: sudo chmod +x /usr/local/bin/log-cleanup.sh then sudo /usr/local/bin/log-cleanup.sh and ls /var/log/khreports.',
    'Schedule it for root: sudo crontab -e and add 30 2 * * * /usr/local/bin/log-cleanup.sh (minute 30, hour 2, every day). Check with sudo crontab -l.'],
  lesson: 'Automation pattern: script in /usr/local/bin with a shebang, chmod +x, test by hand, then schedule with cron (5 time fields: minute hour day-of-month month day-of-week). Use root\'s crontab for jobs that need root. find -mtime +N -delete removes files older than N days; match by name so the live log is never touched.',
  model: 'Wrote /usr/local/bin/log-cleanup.sh (#!/bin/bash; find /var/log/khreports -name "app-*.log" -mtime +' + v.days + ' -delete; logs to /var/log/log-cleanup.log). chmod +x, ran once: logs older than ' + v.days + ' days removed, app.log kept. Root crontab: 30 2 * * * /usr/local/bin/log-cleanup.sh. Verified with crontab -l.',
  solve: ['ssh hq-web01', 'ls -lh /var/log/khreports', 'df -h', 'sudo crontab -l', '@lxwrite HQ-WEB01 /usr/local/bin/log-cleanup.sh ::: #!/bin/bash\\nfind /var/log/khreports -name "app-*.log" -mtime +' + v.days + ' -delete\\necho "$(date +%F) cleanup done" >> /var/log/log-cleanup.log', 'sudo chmod +x /usr/local/bin/log-cleanup.sh', 'echo "30 2 * * * /usr/local/bin/log-cleanup.sh" | sudo crontab -', 'sudo crontab -l', 'exit', '?']
}), [{ days: 14 }]);

/* ---- L2: logrotate for the reports app ---- */
T(2, 'Linux & Automation', v => ({
  title: 'Reports app log grows forever: set up logrotate', branch: HQ, priority: 'Medium', reporter: { name: 'Usama Tahir', role: 'Systems Administrator' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ssh it.tech@hq-web01.', docs: [{ kind: 'svc', title: 'KH Reports app (khreports) on HQ-WEB01', text: 'Vendor note: the app keeps /var/log/khreports/app.log open all the time and does not reopen it on a signal.' }],
  body: 'On HQ-WEB01 the file /var/log/khreports/app.log is now ' + v.size + ' GB and the disk is at 80%. Usama wants standard log rotation: rotate daily, keep 7, compress, and do not break the running app.',
  setup(env) { const L = LX(env, 'HQ-WEB01'); S.lxFile(L, '/var/log/khreports/app.log', '2026-12-05 10:22:11 INFO GET /reports/daily 200\n', { size: v.size * G, owner: 'www-data', age: 0 }); L.disks[0].base = 14 * G; },
  evidence: [
    { re: /ls.*khreports|du.*khreports|\bdu\b/i, note: 'app.log is ' + v.size + ' GB: one file, never rotated.', clue: 'Look at the size of the log: ls -lh /var/log/khreports' },
    { re: /ls.*logrotate\.d|cat.*logrotate/i, note: '/etc/logrotate.d has configs for nginx, rsyslog and apt, but nothing for khreports.', clue: 'See what log rotation exists: ls /etc/logrotate.d' },
    { re: /logrotate\s+-d/i, note: 'logrotate -d (dry run) shows what your config would do without touching anything.', clue: 'Test a logrotate config safely with sudo logrotate -d /etc/logrotate.d/khreports' }
  ],
  chat: { open: 'app.log on HQ-WEB01 is huge. Set up logrotate for it please: daily, keep a week, compressed.', topics: [
    { q: 'Can we restart the app to reopen the log?', a: 'No, it does not reopen the log on HUP and I do not want nightly restarts. Use copytruncate.', k: /restart|reopen|hup|copytruncate|signal/i },
    { q: 'Should rotation run now?', a: 'Yes, force one rotation now so we get the space back today.', k: /now|force|today/i }],
    verify: { ok: 'app.log is small again, there is a compressed copy, and the config is in place for tonight. Great.', no: 'app.log is still huge. Did the rotation actually run?' } },
  works: env => { const L = LX(env, 'HQ-WEB01'); const x = L.fs['/var/log/khreports/app.log']; return !!x && x.size < 1 * G && S.linuxDisk(L).pct < 70; },
  lasting: [
    { ok: env => { const c = (LX(env, 'HQ-WEB01').fs['/etc/logrotate.d/khreports'] || {}).c || ''; return /\/var\/log\/khreports\/(app\.log|\*\.log)/.test(c) && /\bdaily\b/.test(c) && /rotate\s+[1-9]\d?\b/.test(c) && /\bcompress\b/.test(c); }, msg: 'There is no /etc/logrotate.d/khreports with daily, rotate N and compress for the app log, so the log will grow again after tonight.' },
    { ok: env => /\bcopytruncate\b/.test((LX(env, 'HQ-WEB01').fs['/etc/logrotate.d/khreports'] || {}).c || ''), msg: 'The config has no copytruncate. The app keeps writing to the renamed file, so the new app.log stays empty and the old one keeps growing.' }],
  causes: ['No log rotation is configured for the app', 'The disk is failing', 'Debug logging was left on', 'Cron is not running'], cause: 0,
  keywords: ['logrotate', 'copytruncate', 'rotate', 'compress', 'daily', 'logrotate.d'],
  hints: [
    'ssh it.tech@hq-web01, then ls -lh /var/log/khreports and ls /etc/logrotate.d (look at cat /etc/logrotate.d/nginx as an example).',
    'Create the config: sudo nano /etc/logrotate.d/khreports with:\n/var/log/khreports/app.log {\n    daily\n    rotate 7\n    compress\n    missingok\n    notifempty\n    copytruncate\n}',
    'Dry run first: sudo logrotate -d /etc/logrotate.d/khreports (shows what would happen).',
    'Force one rotation now: sudo logrotate -f /etc/logrotate.d/khreports, then ls -lh /var/log/khreports and df -h.'],
  lesson: 'logrotate runs daily from cron/systemd timer and reads /etc/logrotate.d/*. Key options: daily/weekly, rotate N (how many to keep), compress, missingok, notifempty. If the app keeps the file open and cannot reopen it, use copytruncate (copy then empty the live file); otherwise use create + postrotate to signal the app. Always test with -d before forcing with -f.',
  model: 'app.log ' + v.size + ' GB, no rotation config. Created /etc/logrotate.d/khreports (daily, rotate 7, compress, missingok, notifempty, copytruncate). Tested with logrotate -d, forced with -f: app.log emptied, app.log.1.gz created, disk back under 70%. Rotation will run nightly.',
  solve: ['ssh hq-web01', 'ls -lh /var/log/khreports', 'ls /etc/logrotate.d', '@lxwrite HQ-WEB01 /etc/logrotate.d/khreports ::: /var/log/khreports/app.log {\\n    daily\\n    rotate 7\\n    compress\\n    missingok\\n    notifempty\\n    copytruncate\\n}', 'sudo logrotate -d /etc/logrotate.d/khreports', 'sudo logrotate -f /etc/logrotate.d/khreports', 'ls -lh /var/log/khreports', 'exit', '?']
}), [{ size: 11 }]);

/* ---- L1: SSH account for a new web developer ---- */
T(1, 'Linux & Automation', v => { return {
  title: 'New web developer needs SSH access to the reports server', branch: HQ, priority: 'Low', reporter: { name: 'Usama Tahir', role: 'Systems Administrator' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ssh it.tech@hq-web01. ' + v.name + '\'s public key was copied to /home/it.tech/' + v.user + '.pub on HQ-WEB01.', docs: [{ kind: 'svc', title: 'SSH access standard (Linux servers)', text: 'sshd only allows members of the ssh-users group, with keys (no passwords).' }],
  body: v.name + ' joins the web team today. Create the Linux account "' + v.user + '" on HQ-WEB01 so they can SSH in and deploy files under /var/www (group www-data). They must NOT get sudo.',
  setup(env) { const L = LX(env, 'HQ-WEB01'); S.lxFile(L, '/home/it.tech/' + v.user + '.pub', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKh' + v.user + 'Q2x7mJ ' + v.user + '@laptop\n', { owner: 'it.tech' }); },
  evidence: [
    { re: /cat.*sshd_config|grep.*allow/i, note: 'sshd_config: PasswordAuthentication no, AllowGroups ssh-users sudo. The account needs a key and the ssh-users group.', clue: 'Read the SSH server rules: cat /etc/ssh/sshd_config' },
    { re: /getent|id\s+\w|cat.*passwd/i, note: 'There is no account for ' + v.user + ' yet.', clue: 'Check whether the account exists: id ' + v.user },
    { re: /cat.*\.pub/i, note: 'The public key file is a valid ssh-ed25519 key.', clue: 'Look at the key you were given: cat ~/' + v.user + '.pub' }
  ],
  chat: { open: 'Can you create the account for ' + H.first(v.name) + ' on HQ-WEB01? Key-based SSH, www-data group, no sudo please.', topics: [
    { q: 'Which groups does the developer need?', a: 'www-data for the web files, and ssh-users so sshd lets them in. Nothing else.', k: /group|www|ssh-users/i },
    { q: 'Should I set a password?', a: 'Not needed, we only allow keys. Set the authorized_keys file with the right permissions or sshd will ignore it.', k: /password|key|authorized/i }],
    verify: { ok: H.first(v.name) + ' says the SSH login works and they can write to /var/www. Thanks.', no: env => { const r = why(env); return 'Not working yet: ' + r; } } },
  works: env => !why(env),
  penalties: [{ test: env => (LX(env, 'HQ-WEB01').groups.sudo.members || []).includes(v.user), pts: 25, msg: 'Added the developer to sudo. They only needed www-data and ssh-users (least privilege).' }],
  causes: ['The developer has no Linux account, group membership or authorized key', 'The firewall blocks port 22', 'The server is down', 'The key is the wrong type'], cause: 0,
  keywords: ['useradd', 'usermod', 'authorized_keys', 'chmod 700', 'chmod 600', 'chown', 'ssh-users', 'www-data'],
  hints: [
    'ssh it.tech@hq-web01, then cat /etc/ssh/sshd_config to see who may log in (AllowGroups) and that only keys are allowed.',
    'Create the user with a home folder, bash, and the two groups: sudo useradd -m -s /bin/bash -G www-data,ssh-users ' + v.user + ' (check with id ' + v.user + ').',
    'Install the key: sudo mkdir -p /home/' + v.user + '/.ssh then sudo cp ~/' + v.user + '.pub /home/' + v.user + '/.ssh/authorized_keys',
    'Fix ownership and permissions (sshd refuses keys that others can write): sudo chown -R ' + v.user + ':' + v.user + ' /home/' + v.user + '/.ssh, sudo chmod 700 /home/' + v.user + '/.ssh, sudo chmod 600 /home/' + v.user + '/.ssh/authorized_keys'],
  lesson: 'Linux onboarding: useradd -m (home) -s (shell) -G (extra groups), least privilege (no sudo unless needed). Key-based SSH: ~/.ssh 700 and authorized_keys 600, owned by the user, otherwise sshd StrictModes silently ignores the key. AllowGroups in sshd_config decides who may log in at all.',
  model: 'Created ' + v.user + ' on HQ-WEB01: useradd -m -s /bin/bash -G www-data,ssh-users. Installed their public key in ~/.ssh/authorized_keys, chown ' + v.user + ', .ssh 700, authorized_keys 600. No sudo. Developer confirmed SSH login.',
  solve: ['ssh hq-web01', 'cat /etc/ssh/sshd_config', 'id ' + v.user, 'sudo useradd -m -s /bin/bash -G www-data,ssh-users ' + v.user, 'sudo mkdir -p /home/' + v.user + '/.ssh', 'sudo cp ~/' + v.user + '.pub /home/' + v.user + '/.ssh/authorized_keys', 'sudo chown -R ' + v.user + ':' + v.user + ' /home/' + v.user + '/.ssh', 'sudo chmod 700 /home/' + v.user + '/.ssh', 'sudo chmod 600 /home/' + v.user + '/.ssh/authorized_keys', 'exit', '?']
  };
  function why(env) {
    const L = LX(env, 'HQ-WEB01'), u = L.users[v.user]; if (!u) return 'there is no account ' + v.user + ' (Permission denied (publickey)).';
    if (!L.groups['ssh-users'].members.includes(v.user)) return 'sshd refuses them: they are not in ssh-users (AllowGroups).';
    const d = '/home/' + v.user + '/.ssh', k = d + '/authorized_keys';
    if (!L.fs[k] || !/ssh-ed25519/.test(L.fs[k].c || '')) return 'Permission denied (publickey): their key is not in ~/.ssh/authorized_keys.';
    if (L.fs[k].owner !== v.user || L.fs[d].owner !== v.user) return 'Permission denied (publickey): the .ssh files are owned by root, so sshd ignores them.';
    if (!/^[67]00$/.test(L.fs[d].mode) || !/^[46]00$/.test(L.fs[k].mode)) return 'Permission denied (publickey): "bad ownership or modes" on .ssh (needs 700 and 600).';
    if (!L.groups['www-data'].members.includes(v.user)) return 'they can log in but cannot write to /var/www (not in www-data).';
    return '';
  }
}, [{ name: 'Faraz Saleem', user: 'fsaleem' }]);
/* (the why() helper above is hoisted per ticket) */

/* ---- L3: nightly backup with retention ---- */
T(3, 'Linux & Automation', v => ({
  title: 'No backups of the reports server: build a nightly backup with retention', branch: HQ, priority: 'High', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ssh it.tech@hq-web01. Backups go to /var/backups on HQ-WEB01 (the backup server copies that folder off-site every morning at 05:00).',
  body: 'An audit found HQ-WEB01 has no backups. Kashif wants a nightly compressed backup of the site (/var/www/reports), the app (/opt/khreports) and nginx config (/etc/nginx) into /var/backups, named with the date, keeping ' + v.keep + ' days. Old manual backups in /var/backups are filling the disk.',
  setup(env) { const L = LX(env, 'HQ-WEB01'); S.lxFile(L, '/etc/nginx/nginx.conf', 'user www-data;\nworker_processes auto;\nhttp { include /etc/nginx/sites-enabled/*; }\n'); S.lxFile(L, '/etc/nginx/sites-enabled/reports', 'server {\n  listen 80;\n  location / { proxy_pass http://127.0.0.1:8080; }\n}\n'); for (let i = 9; i <= 30; i += 3) S.lxFile(L, '/var/backups/khreports-' + day(i) + '.tar.gz', '', { size: 1.4 * G, age: i, srcs: ['/var/www/reports', '/opt/khreports', '/etc/nginx'] }); },
  evidence: [
    { re: /ls.*\/var\/backups|du.*backups/i, note: '/var/backups has 8 manual backups from 9 to 30 days ago (about 11 GB). Nothing recent.', clue: 'Look at what is in the backup folder: ls -lh /var/backups' },
    { re: /crontab\s+-l/i, note: 'No backup job in any crontab.', clue: 'Check scheduled jobs: sudo crontab -l' },
    { re: /\bdf\b/i, note: 'Disk is filling with the old manual backups.', clue: 'Check free space: df -h' }
  ],
  chat: { open: 'I need proper nightly backups on HQ-WEB01, with automatic cleanup. Write it as a script and schedule it.', topics: [
    { q: 'What should be in the backup?', a: '/var/www/reports, /opt/khreports and /etc/nginx. One .tar.gz per night, name it khreports-YYYY-MM-DD.tar.gz.', k: /what|include|folder|content/i },
    { q: 'How long do we keep them?', a: v.keep + ' days on the server. The backup server keeps the long-term copies.', k: /keep|retention|how long|days/i },
    { q: 'When should it run?', a: 'After midnight and before 05:00, when the off-site copy runs. 01:15 is fine.', k: /time|when|schedule/i }],
    verify: { ok: 'Tonight\'s backup will be there and the old ones get cleaned up. That passes the audit.', no: env => 'Not yet: ' + (env.__bkWhy || 'when the job runs I do not see the expected result.') } },
  works: env => {
    const L = LX(env, 'HQ-WEB01'); const after = S.lxCronDryRun(env, L);
    const files = Object.keys(after.fs).filter(p => /^\/var\/backups\/.*\.tar\.gz$/.test(p));
    const fresh = files.filter(p => !after.fs[p].age);
    const hasAll = fresh.some(p => { const s = after.fs[p].srcs || []; return ['/var/www', '/opt/khreports', '/etc/nginx'].every(x => s.some(y => y === x || y.startsWith(x) || x.startsWith(y))); });
    const old = files.filter(p => (after.fs[p].age || 0) > v.keep);
    env.__bkWhy = !Object.keys(L.cron).some(u => S.cronJobs(L, u).length) ? 'there is no cron job.' : !fresh.length ? 'the job does not create a new .tar.gz in /var/backups.' : !hasAll ? 'the new backup does not contain all three folders.' : old.length ? 'backups older than ' + v.keep + ' days are not removed.' : '';
    return fresh.length > 0 && hasAll && !old.length;
  },
  lasting: [{ ok: env => /\$\(date/.test(((LX(env, 'HQ-WEB01').fs['/usr/local/bin/backup-reports.sh'] || {}).c) || '') || Object.keys(LX(env, 'HQ-WEB01').fs).some(p => /^\/usr\/local\/bin\/.*\.sh$/.test(p) && /\$\(date/.test(LX(env, 'HQ-WEB01').fs[p].c || '')), msg: 'The backup file name has no date in it, so each night overwrites the last backup and you never have ' + v.keep + ' days of history.' }],
  causes: ['Nobody scheduled backups, and manual copies were never cleaned', 'The backup server is down', 'Disk failure', 'Cron is disabled'], cause: 0,
  keywords: ['tar', 'czf', 'cron', 'retention', 'find', '-mtime', 'date +%F', 'backup'],
  hints: [
    'ssh it.tech@hq-web01, then ls -lh /var/backups, df -h and sudo crontab -l.',
    'Write sudo nano /usr/local/bin/backup-reports.sh:\n#!/bin/bash\nset -e\nDEST=/var/backups\ntar -czf $DEST/khreports-$(date +%F).tar.gz /var/www/reports /opt/khreports /etc/nginx\nfind $DEST -name "khreports-*.tar.gz" -mtime +' + v.keep + ' -delete',
    'sudo chmod +x /usr/local/bin/backup-reports.sh and test it once: sudo /usr/local/bin/backup-reports.sh then ls -lh /var/backups.',
    'Schedule it: sudo crontab -e and add 15 1 * * * /usr/local/bin/backup-reports.sh >> /var/log/backup-reports.log 2>&1'],
  lesson: 'A backup job = what (tar -czf of the right paths), where (dated file names so each night is kept), retention (find -mtime +N -delete), when (cron), and proof (run it once, list the result, log output). set -e stops the script at the first error so you never delete old backups after a failed new one. Test restores regularly.',
  model: 'Wrote /usr/local/bin/backup-reports.sh: tar -czf /var/backups/khreports-$(date +%F).tar.gz /var/www/reports /opt/khreports /etc/nginx; find /var/backups -name "khreports-*.tar.gz" -mtime +' + v.keep + ' -delete; set -e. chmod +x, ran once (new archive created, 8 old manual backups removed). Root cron 15 1 * * * with output to /var/log/backup-reports.log.',
  solve: ['ssh hq-web01', 'ls -lh /var/backups', 'sudo crontab -l', 'df -h', '@lxwrite HQ-WEB01 /usr/local/bin/backup-reports.sh ::: #!/bin/bash\\nset -e\\nDEST=/var/backups\\ntar -czf $DEST/khreports-$(date +%F).tar.gz /var/www/reports /opt/khreports /etc/nginx\\nfind $DEST -name "khreports-*.tar.gz" -mtime +' + v.keep + ' -delete', 'sudo chmod +x /usr/local/bin/backup-reports.sh', 'sudo /usr/local/bin/backup-reports.sh', 'echo "15 1 * * * /usr/local/bin/backup-reports.sh >> /var/log/backup-reports.log 2>&1" | sudo crontab -', 'exit', '?']
}), [{ keep: 7 }]);

/* ---- L2: patch HQ-VPN01 ---- */
T(2, 'Linux & Automation', v => ({
  title: 'Security updates pending on the VPN server: patch it safely', branch: HQ, priority: 'High', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. Maintenance window approved for now (nobody is connected to the VPN). ssh it.tech@hq-vpn01.',
  body: 'The monthly report shows ' + v.n + ' pending updates on HQ-VPN01 including OpenSSL and OpenSSH security fixes. Patch it, reboot if needed, and make sure VPN works afterwards.',
  setup(env) { const L = LX(env, 'HQ-VPN01'); L.pkgs.upgradable = v.n; L.services['openvpn-server@server'].enabled = false; L.journal['openvpn-server@server'].push('Dec 01 22:40:12 hq-vpn01 systemd[1]: Started OpenVPN service for server. (started by hand by a contractor)'); },
  evidence: [
    { re: /apt\s+list\s+--upgradable|apt\s+update/i, note: v.n + ' packages can be upgraded, including openssl and openssh-server security fixes.', clue: 'Refresh and list updates: sudo apt update, then apt list --upgradable' },
    { re: /systemctl\s+(is-enabled|status).*openvpn|systemctl\s+list-unit/i, note: 'openvpn-server@server is running but DISABLED: it will not start again after a reboot.', clue: 'Before rebooting, check the VPN service will come back: systemctl is-enabled openvpn-server@server' }
  ],
  chat: { open: 'Please patch HQ-VPN01 now while nobody is on the VPN. Make sure it comes back up properly.', topics: [
    { q: 'Is anyone using the VPN right now?', a: 'No, I checked: zero connected users. You are clear to reboot.', k: /anyone|connected|users|reboot/i },
    { q: 'Do we take a snapshot first?', a: 'It is a physical box. The config is in Git, so just make sure you note what was patched.', k: /snapshot|backup/i }],
    verify: { ok: 'Patched, rebooted, and I connected to the VPN from my phone hotspot fine. Thanks.', no: env => { const L = LX(env, 'HQ-VPN01'); return L.pkgs.upgradable ? 'apt still shows pending updates.' : L.rebootNeeded ? 'It still says *** System restart required ***.' : !L.services['openvpn-server@server'].active ? 'After the reboot, the VPN is down! I cannot connect.' : 'Something is not right.'; } } },
  works: env => { const L = LX(env, 'HQ-VPN01'); return !L.pkgs.upgradable && !L.rebootNeeded && L.services['openvpn-server@server'].active; },
  lasting: [{ ok: env => LX(env, 'HQ-VPN01').services['openvpn-server@server'].enabled, msg: 'openvpn-server@server is still disabled. It only runs because you started it by hand; after the next reboot the VPN will be down.' }],
  causes: ['Patching was skipped, and the VPN service was never enabled at boot', 'The VPN certificate expired', 'The disk is full', 'The firewall blocks updates'], cause: 0,
  keywords: ['apt update', 'apt upgrade', 'reboot', 'systemctl enable', 'is-enabled'],
  hints: [
    'ssh it.tech@hq-vpn01, then sudo apt update and apt list --upgradable.',
    'Before rebooting, check the important service starts at boot: systemctl is-enabled openvpn-server@server. If it says disabled: sudo systemctl enable openvpn-server@server.',
    'Install the updates: sudo apt upgrade -y. If it prints *** System restart required ***, reboot: sudo reboot.',
    'Reconnect after a minute (ssh it.tech@hq-vpn01) and check: systemctl status openvpn-server@server and apt list --upgradable.'],
  lesson: 'Patching: apt update (refresh the list), apt upgrade (install), reboot when /var/run/reboot-required exists (kernel or libc updates). Before any reboot, check services are enabled (start at boot) not just active (running now): a manually started service disappears after reboot. Verify after the reboot.',
  model: 'HQ-VPN01: ' + v.n + ' updates incl. openssl/openssh. Found openvpn-server@server active but disabled; enabled it. apt update && apt upgrade, reboot (kernel). After reboot: VPN service active, 0 pending updates. Manager tested a VPN connection.',
  solve: ['ssh hq-vpn01', 'sudo apt update', 'apt list --upgradable', 'systemctl is-enabled openvpn-server@server', 'sudo systemctl enable openvpn-server@server', 'sudo apt upgrade -y', 'sudo reboot', 'ssh hq-vpn01', 'systemctl status openvpn-server@server', 'exit', '?']
}), [{ n: 23 }]);

/* ---- L1: Grafana shows No data for a server ---- */
T(1, 'Monitoring (Grafana)', v => ({
  title: 'Grafana alert: ' + v.host + ' shows "No data"', branch: HQ, priority: 'Medium', reporter: { name: 'Usama Tahir', role: 'Systems Administrator' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. Grafana: http://hq-mon01:3000 (bookmark). Prometheus targets: http://hq-mon01:9090/targets. Servers are Ubuntu: ssh it.tech@' + v.host.toLowerCase() + '.',
  body: 'Since ' + v.when + ' the "Linux servers overview" dashboard shows No data for ' + v.host + ' and the "Target down" alert is firing. The server itself seems fine. Get monitoring back.',
  setup(env) { const L = LX(env, v.host); if (v.cause === 'stopped') { L.services['prometheus-node-exporter'].active = false; L.services['prometheus-node-exporter'].enabled = false; L.journal['prometheus-node-exporter'] = ['Dec 05 ' + v.when + ':02 ' + v.host.toLowerCase() + ' systemd[1]: Stopping Prometheus exporter for machine metrics...', 'Dec 05 ' + v.when + ':02 ' + v.host.toLowerCase() + ' systemd[1]: prometheus-node-exporter.service: Deactivated successfully.']; } else { L.ufw.on = true; L.ufw.rules = [{ to: '22/tcp', action: 'allow', from: '10.0.0.0/24' }, { to: '80/tcp', action: 'allow', from: 'Anywhere' }, { to: '443/tcp', action: 'allow', from: 'Anywhere' }]; } },
  evidence: [
    { re: /9090|targets|browse.*hq-mon01/i, note: 'Prometheus targets: ' + v.host + ':9100 is DOWN (' + (v.cause === 'stopped' ? 'connection refused' : 'timeout') + ').', clue: 'Open http://hq-mon01:9090/targets in the browser: which target is down and what is the error?' },
    { re: /systemctl.*(node|exporter)|ss\s+-tl|netstat/i, note: v.cause === 'stopped' ? 'prometheus-node-exporter is inactive and disabled on ' + v.host + '.' : 'node exporter is running and listening on :9100 on ' + v.host + '.', clue: 'On the server, check the exporter: systemctl status prometheus-node-exporter' },
    { re: /ufw\s+status/i, note: v.cause === 'ufw' ? 'ufw was enabled yesterday and only allows 22, 80 and 443: 9100 from HQ-MON01 is dropped.' : 'ufw is inactive on ' + v.host + '.', clue: 'Check the server firewall: sudo ufw status' }
  ],
  chat: { open: 'Can you look at monitoring for ' + v.host + '? We are blind on it right now.', topics: [
    { q: 'Did anything change on the server?', a: v.cause === 'stopped' ? 'A contractor was "cleaning up services" this morning.' : 'Yes, the hardening checklist was done yesterday: ufw was switched on.', k: /change|anything|who|yesterday/i }],
    verify: { ok: 'Dashboard shows ' + v.host + ' again and the alert cleared. Thanks!', no: 'Still No data for ' + v.host + '.' } },
  works: env => S.scrape(env, LX(env, v.host).ip, 9100).up === 1,
  lasting: v.cause === 'stopped' ? [{ ok: env => LX(env, v.host).services['prometheus-node-exporter'].enabled, msg: 'The exporter is running but still disabled, so monitoring goes blind again after the next reboot.' }] : [{ ok: env => LX(env, v.host).ufw.on, msg: 'You switched ufw off. The hardening requires it on: allow 9100 from HQ-MON01 instead.' }],
  penalties: v.cause === 'ufw' ? [{ test: env => LX(env, v.host).ufw.rules.some(r => /9100/.test(r.to) && r.from === 'Anywhere'), pts: 15, msg: 'Opened 9100 to everyone. Allow it only from the monitoring server 10.0.0.61.' }] : [],
  causes: ['The server is down', v.cause === 'stopped' ? 'The node exporter service was stopped and disabled' : 'The server firewall blocks Prometheus from scraping port 9100', 'Grafana is broken', 'The dashboard was deleted'], cause: 1,
  keywords: ['exporter', '9100', 'targets', 'systemctl', 'ufw', 'scrape'],
  hints: [
    'Open http://hq-mon01:9090/targets in the browser: the error for ' + v.host + ':9100 tells you whether it was refused (service) or timed out (firewall).',
    'ssh it.tech@' + v.host.toLowerCase() + ', then systemctl status prometheus-node-exporter and sudo ufw status.',
    v.cause === 'stopped' ? 'Start it and make it start at boot: sudo systemctl enable --now prometheus-node-exporter' : 'Allow only the monitoring server: sudo ufw allow from 10.0.0.61 to any port 9100 proto tcp',
    'Refresh the targets page and the Grafana dashboard: the target should be UP and the alert should clear.'],
  lesson: 'Grafana "No data" is usually the scrape, not the server. The Prometheus targets page shows the exact error: "connection refused" = nothing listening (exporter stopped), "context deadline exceeded" = a firewall dropping packets. Fix at the source, keep the change durable (enable, or a narrow firewall rule).',
  model: v.host + ': Prometheus target :9100 down (' + (v.cause === 'stopped' ? 'refused' : 'timeout') + '). ' + (v.cause === 'stopped' ? 'node exporter had been stopped and disabled; systemctl enable --now prometheus-node-exporter.' : 'ufw enabled yesterday without a rule for 9100; added ufw allow from 10.0.0.61 to any port 9100 proto tcp.') + ' Target UP, alert cleared.',
  solve: ['ssh ' + v.host.toLowerCase(), 'systemctl status prometheus-node-exporter', 'sudo ufw status', v.cause === 'stopped' ? 'sudo systemctl enable --now prometheus-node-exporter' : 'sudo ufw allow from 10.0.0.61 to any port 9100 proto tcp', 'exit', '?']
}), [{ host: 'HQ-VPN01', cause: 'stopped', when: '09:40' }, { host: 'HQ-WEB01', cause: 'ufw', when: '18:05 yesterday' }]);

/* ---- L2: build a server health dashboard with alerts ---- */
T(2, 'Monitoring (Grafana)', v => { return {
  title: 'Build a server health dashboard with CPU, RAM and disk alerts', branch: HQ, priority: 'Medium', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. Grafana: http://hq-mon01:3000 (bookmark "Grafana"). The Prometheus data source already scrapes the Linux servers (node exporter) and the Windows servers (windows exporter).',
  body: 'Kashif wants one "Server Health" dashboard showing CPU, memory and disk for all servers, with warning at 80% and critical at 90%. Plus alert rules that email IT: disk over ' + v.disk + '% for 5 minutes, and CPU over 90% for 10 minutes.',
  setup(env) { env.machines['HQ-APP01'] && (env.machines['HQ-APP01'].metrics = { cpu: 22, mem: 71, disk: 83 }); },
  evidence: [
    { re: /graf/i, note: 'Grafana has one dashboard (Linux servers overview) and one alert rule (Target down). Nothing for CPU/RAM/disk on Windows.', clue: 'Open Grafana and look at Dashboards and Alerting > Alert rules' }
  ],
  chat: { open: 'I want a proper Server Health dashboard on the TV in the IT room, and alerts before disks fill up.', topics: [
    { q: 'Which servers?', a: 'All of them, Linux and Windows. One panel per metric is fine.', k: /which|servers|all/i },
    { q: 'Who gets the alerts?', a: 'The IT Support email contact point that already exists.', k: /who|email|contact|notify/i }],
    verify: { ok: 'I can see CPU, memory and disk for every server, and the alert rules are in. Great job.', no: env => 'Not quite: ' + gap(env) } },
  works: env => !gap(env),
  causes: ['There is no dashboard or alerting for CPU, memory and disk', 'Prometheus is down', 'Grafana needs a licence', 'The servers have no exporters'], cause: 0,
  keywords: ['dashboard', 'panel', 'threshold', 'alert rule', 'contact point', 'pending period'],
  hints: [
    'Open Grafana (bookmark) > Dashboards > New dashboard, title "Server Health", folder Infrastructure.',
    'Add › Visualization three times: CPU busy %, Memory used %, Disk used %, each for All servers, thresholds 80 and 90. Then Save dashboard.',
    'Alerting › Alert rules › New alert rule: query Disk used %, IS > ' + v.disk + ', pending period 5m, contact point IT Support email.',
    'Second rule: CPU busy % IS > 90, pending 10m, same contact point. Check the rule list shows both as Normal or Firing.'],
  lesson: 'Monitoring has two halves: dashboards (for humans looking) and alerts (for when nobody is looking). Thresholds colour panels; alert rules need a query, a condition, a pending period (so a short spike does not page you) and a contact point. Alert on symptoms you can act on, e.g. disk filling before it is full.',
  model: 'Created Grafana dashboard Server Health (Infrastructure): CPU busy %, Memory used %, Disk used % for all servers, thresholds 80/90. Alert rules: Disk used > ' + v.disk + '% for 5m and CPU > 90% for 10m to IT Support email. HQ-APP01 disk at 83% noted.',
  solve: ['@graf dash title=Server Health folder=Infrastructure', '@graf panel dash=Server Health title=CPU metric=cpu hosts=all warn=80 crit=90', '@graf panel dash=Server Health title=Memory metric=mem hosts=all warn=80 crit=90', '@graf panel dash=Server Health title=Disk metric=disk hosts=all warn=80 crit=90', '@graf rule name=Disk_high metric=disk op=> value=' + v.disk + ' for=5m hosts=all contact=IT Support email', '@graf rule name=CPU_high metric=cpu op=> value=90 for=10m hosts=all contact=IT Support email', '?']
  };
  function gap(env) {
    const gr = env.graf; const d = gr.dashboards.find(x => /health/i.test(x.title));
    if (!d) return 'there is no Server Health dashboard yet.';
    const has = mtr => d.panels.some(p => p.metric === mtr && p.hosts === 'all');
    const miss = [['cpu', 'CPU'], ['mem', 'memory'], ['disk', 'disk']].filter(([k]) => !has(k)).map(x => x[1]);
    if (miss.length) return 'the dashboard has no ' + miss.join(', ') + ' panel for all servers.';
    if (d.panels.some(p => /cpu|mem|disk/.test(p.metric) && (p.warn !== 80 || p.crit !== 90))) return 'the thresholds should be 80 (warning) and 90 (critical).';
    const r = m2 => gr.rules.find(x => x.metric === m2 && /^>/.test(x.op) && !x.paused);
    const rd = r('disk'), rc = r('cpu');
    if (!rd || Math.abs(rd.value - v.disk) > 2) return 'there is no alert rule for disk over ' + v.disk + '%.';
    if (!rc || rc.value < 85 || rc.value > 95) return 'there is no alert rule for CPU over 90%.';
    if (rd.contact !== 'IT Support email' || rc.contact !== 'IT Support email') return 'the alert rules do not notify the IT Support email contact point.';
    return '';
  }
}, [{ disk: 85 }]);

/* ---- L3: Grafana down after maintenance + alert emails never arrive ---- */
T(3, 'Monitoring (Grafana)', v => ({
  title: 'Grafana is down after maintenance, and alert emails never arrived', branch: HQ, priority: 'High', reporter: { name: 'Kashif Mirza', role: 'IT Manager' }, start: 'HQ-IT-01',
  banner: 'You are on HQ-IT-01. ssh it.tech@hq-mon01.', docs: [{ kind: 'change', title: 'Last night', text: 'Contractor maintenance on HQ-MON01: /var/lib/grafana restored from a backup.' }],
  body: 'http://hq-mon01:3000 does not load this morning. Also, last week HQ-APP01\'s disk nearly filled and nobody got an alert email even though the rule fired. Fix both.',
  setup(env) { const L = LX(env, 'HQ-MON01'); L.fs['/var/lib/grafana'].owner = 'root'; L.fs['/var/lib/grafana/grafana.db'].owner = 'root'; L.services['grafana-server'].active = false; L.journal['grafana-server'] = ['Dec 05 02:14:51 hq-mon01 grafana[1702]: logger=sqlstore level=error msg="failed to open database" error="unable to open database file: permission denied"', 'Dec 05 02:14:51 hq-mon01 systemd[1]: grafana-server.service: Main process exited, code=exited, status=1/FAILURE']; env.graf.contacts[0].to = 'itsupport@karakhouse.exmaple'; },
  evidence: [
    { re: /(systemctl\s+status|journalctl).*grafana/i, note: 'grafana-server failed at 02:14: "unable to open database file: permission denied" on /var/lib/grafana/grafana.db.', clue: 'Read why the service failed: sudo journalctl -u grafana-server' },
    { re: /ls\s+-l.*grafana|stat.*grafana/i, note: '/var/lib/grafana and grafana.db are owned by root (restored as root). Grafana runs as user grafana.', clue: 'Check who owns Grafana\'s data: ls -la /var/lib/grafana' },
    { re: /graf/i, note: 'Contact point "IT Support email" is itsupport@karakhouse.exmaple: a typo in the domain, so emails bounce.', clue: 'In Grafana, check Alerting > Contact points (look closely at the address)' }
  ],
  chat: { open: 'Grafana is dead this morning. And I want to know why nobody got last week\'s disk alert.', topics: [
    { q: 'What did the contractor do?', a: 'Restored the Grafana data folder from backup with sudo cp, as far as I know.', k: /contractor|restore|what|did/i },
    { q: 'Was the email address checked when Grafana was set up?', a: 'Not by me. Somebody typed it in during the install. Use Test on the contact point to be sure.', k: /email|address|contact|test/i }],
    verify: { ok: 'Grafana is back with all dashboards, and the test alert email reached our inbox. Excellent.', no: env => !S.grafUp(env) ? 'Grafana still does not load.' : 'Grafana loads, but a test alert still does not reach our mailbox.' } },
  works: env => S.grafUp(env) && env.graf.contacts.find(c => c.name === 'IT Support email').to === 'itsupport@karakhouse.example',
  penalties: [{ test: env => { const L = LX(env, 'HQ-MON01'); return (L.fs['/var/lib/grafana'] || {}).mode === '777' || (L.fs['/var/lib/grafana/grafana.db'] || {}).mode === '777'; }, pts: 20, msg: 'Used chmod 777. Fix the owner (chown grafana:grafana) instead of giving everyone write access.' },
    { test: env => !LX(env, 'HQ-MON01').fs['/var/lib/grafana/grafana.db'], pts: 30, msg: 'Deleted grafana.db: all dashboards and alert rules are gone.' }],
  causes: ['Grafana\'s data files are owned by root after the restore, and the contact point email has a typo', 'Prometheus is down', 'Port 3000 is blocked', 'The Grafana licence expired'], cause: 0,
  keywords: ['journalctl', 'permission denied', 'chown', 'grafana:grafana', 'contact point', 'typo'],
  hints: [
    'ssh it.tech@hq-mon01, then systemctl status grafana-server and sudo journalctl -u grafana-server.',
    'Check ownership: ls -la /var/lib/grafana. Grafana runs as the grafana user, so it must own its data.',
    'Fix and start: sudo chown -R grafana:grafana /var/lib/grafana, then sudo systemctl restart grafana-server and systemctl status grafana-server.',
    'In Grafana: Alerting › Contact points › IT Support email › Edit: correct the address to itsupport@karakhouse.example, Test, then Save contact point.'],
  lesson: 'Restores done as root often leave files owned by root; services that run as their own user (grafana, postgres, www-data) then fail with "permission denied". Read the journal, fix ownership with chown -R user:group, never chmod 777. Alerts are only as good as the notification path: test contact points after setup.',
  model: 'grafana-server failed: permission denied on /var/lib/grafana/grafana.db (owned by root after contractor restore). chown -R grafana:grafana /var/lib/grafana; restarted, active, dashboards intact. Contact point address had typo (exmaple); corrected to itsupport@karakhouse.example, test email received.',
  solve: ['ssh hq-mon01', 'systemctl status grafana-server', 'sudo journalctl -u grafana-server', 'ls -la /var/lib/grafana', 'sudo chown -R grafana:grafana /var/lib/grafana', 'sudo systemctl restart grafana-server', 'exit', '@graf contact name=IT Support email to=itsupport@karakhouse.example', '?']
}), [{}]);
})();
