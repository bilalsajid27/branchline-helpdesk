<div align="center">

# Branchline Help Desk

**Learn IT support by doing it. A free, browser-based help desk simulator with 216 realistic L1 to L3 tickets.**

[![Live demo](https://img.shields.io/badge/demo-play%20in%20browser-e5231b?style=for-the-badge)](https://bilalsajid27.github.io/branchline-helpdesk/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)
![Tickets](https://img.shields.io/badge/tickets-216-111?style=for-the-badge)
![No install](https://img.shields.io/badge/install-none-2ea44f?style=for-the-badge)

[**Play now**](https://bilalsajid27.github.io/branchline-helpdesk/) · [How it works](#how-a-ticket-works) · [Run locally](#run-it-locally) · [Contribute](#for-contributors)

<img src="docs/screenshots/welcome.png" alt="Branchline Help Desk welcome screen" width="860">

</div>

## About

Branchline Help Desk puts you on a real support shift at **Karak House**, a fictional food chain with a head office and 6 branches. Tickets arrive the way they do on the job: a user reports a symptom, and it is up to you to investigate, talk to them, find the root cause, fix it so it stays fixed, and write it up.

You work on simulated Windows servers and desktops, Active Directory consoles, PowerShell, routers and switches, Linux over SSH, firewalls and cloud admin portals, all running in the browser with no backend, no sign-up and no install.

It is built for IT students, help desk and sysadmin job seekers, and anyone preparing for roles or certifications that need hands-on troubleshooting practice.

## Highlights

- **216 tickets across 3 levels:** 76 L1, 88 L2 and 52 L3, from a locked-out cashier to a ransomware outbreak.
- **No scripted path:** tickets check the real state of the system, so any correct fix works, and a fix that does not survive a reboot or a save does not count.
- **Real tools, in the browser:** AD Users and Computers, DNS Manager, Group Policy, Event Viewer, Services, File Explorer, PowerShell, an IOS-style router and switch CLI, a Linux shell, firewall and VPN consoles, Grafana.
- **Find the facts yourself:** tickets never hand over IP addresses, device names or causes. You look them up in the intranet IT docs, DNS, AD, logs and device config, or ask the staff in chat.
- **Learn as you go:** step-by-step hints, an "Explain this step" breakdown for every command, and scoring for findings, root cause, user verification and notes.
- **Progress saved locally:** ranks, scores and completed tickets stay in your browser.

## Screenshots

| Shift queue | Active Directory Users and Computers |
|---|---|
| <img src="docs/screenshots/queue.png" alt="Shift queue" width="420"> | <img src="docs/screenshots/aduc.png" alt="AD Users and Computers" width="420"> |

| Investigating in PowerShell |
|---|
| <img src="docs/screenshots/powershell.png" alt="PowerShell investigation" width="860"> |

## What you practise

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
