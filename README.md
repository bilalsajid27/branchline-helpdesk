# Branchline Help Desk

A free, browser-based IT support simulator. You work a full help desk shift at **Karak House**, a fictional food chain with a head office and 6 branches, and fix real-world style tickets from L1 to L3 on simulated Windows desktops, servers, routers, Linux boxes and cloud consoles.

**Play it now:** https://bilalsajid27.github.io/branchline-helpdesk/

No sign-up, no install, no backend. Your progress is saved in your own browser.

## What you practise

216 tickets (76 L1, 88 L2, 52 L3) across:

- Active Directory, Group Policy and domain controllers (replication, FSMO, DNS, SYSVOL)
- Windows desktops and servers: Server Manager, Event Viewer, Services, File Explorer, PowerShell, RSAT consoles
- Printers, POS tills and fiscal receipts, the company ERP
- Networking: TCP/IP, DNS, DHCP, Wi-Fi, VPN, firewall rules and NAT
- Routers and switches with an IOS-style CLI: VLANs, trunks, port security, spanning tree, OSPF, ACLs, `write memory`
- Linux over SSH: permissions, cron, logrotate, backups, systemd, apt, ufw
- Monitoring with Prometheus and Grafana, secure Remote Desktop
- Microsoft 365, Dynamics 365 and AWS EC2 (all clearly simulated)
- Security incidents, from phishing to ransomware

## How a ticket works

1. **Claim** a ticket from the queue.
2. **Investigate** with the desktop tools, the terminal and the intranet IT docs. Tickets only tell you what the user reported: IP addresses, device names and the cause are for you to find, just like on the job.
3. **Talk to the user** in the chat to ask questions or guide them.
4. **Fix** what is broken. There is no single scripted path: any real fix that leaves the system working counts. Remember to save device config.
5. **Verify** with the user, then **document** the root cause and your notes.

Stuck? Every ticket has step-by-step hints, and every hint has an "Explain this step" block that breaks down the command and why it is used. Hints cost points; explanations do not.

**About the AI tutor:** the "Ask the tutor" panel gives live answers only when the simulator runs inside Claude. On GitHub Pages or a local copy it falls back to the built-in step explanations, and everything else works the same.

## Run it locally

```bash
git clone https://github.com/bilalsajid27/branchline-helpdesk.git
cd branchline-helpdesk
# open index.html in your browser, or serve the folder:
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Self-test

Every ticket ships with a known solution path. This checks that all of them still end solved (needs Node.js):

```bash
node tests/walk.js            # all tickets
node tests/walk.js dns        # only tickets whose title or id matches "dns"
```

## For contributors

[docs/DEVELOPING.md](docs/DEVELOPING.md) explains each source file, the script load order and how tickets are written (state-based checks, docs, hints and explanations). New tickets and fixes are welcome as pull requests.

## Disclaimer

All companies, people, machines, domains and consoles are fictional (domains end in `.example` or `.local`). Product names such as Windows, Microsoft 365, Dynamics 365 and AWS are used only to describe the skills practised; this project is not affiliated with or endorsed by their owners.

## License

[MIT](LICENSE)
