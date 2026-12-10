/* Branchline Help Desk: explains every command and GUI step in a hint.
   For each command: what it does, what each part means, why it is used in this step, and what you should see.
   For GUI steps: each click in the path, and what the settings mean. */
(function () {
'use strict';
const D = {}; // key (lower case, may be several words) -> entry {w what, s see, y why, p {param: meaning}, a [positional meanings], ctx regex}
const K = (names, o) => names.split('|').forEach(n => { D[n.toLowerCase()] = o; });
const PS = { identity: 'which object to act on (user, group, mailbox…)', name: 'the name of the object', computername: 'the remote computer to run against', force: 'do it without asking for confirmation', confirm: 'whether to ask "Are you sure?" ($false = do not ask)', whatif: 'only show what would happen, change nothing', newest: 'how many of the most recent entries to show', logname: 'which event log (System, Application, Security)', scopeid: 'the DHCP scope (network address, e.g. 10.20.1.0)', zonename: 'the DNS zone (karakhouse.local)', rrtype: 'the DNS record type (A = name to IPv4)', ipv4address: 'the IP address the name should point to', userid: 'the user, by UPN (name@karakhouse.example)', upn: 'the user principal name', printername: 'which printer', id: 'the job / item number', startuptype: 'how the service starts at boot (Automatic, Manual, Disabled)', members: 'who to add', member: 'who to add', group: 'which local group', path: 'the location (file path or registry key)', value: 'the new value to write', displaygroup: 'the group of firewall rules (e.g. all "Remote Desktop" rules)', remoteaddress: 'which source IPs may connect (the rule\'s Scope)', localport: 'the port on this computer', protocol: 'TCP or UDP', direction: 'Inbound (to this PC) or Outbound', action: 'Allow or Block', displayname: 'the rule name you see in the console', enabled: 'True = rule active', router: 'DHCP option 003: default gateway handed to clients', dnsserver: 'DHCP option 006: DNS servers handed to clients', clientid: 'the device\'s MAC address', ipaddress: 'the IP address to reserve', port: 'the TCP port to test', portname: 'the printer port to print through', printerhostaddress: 'the printer\'s IP address', drivername: 'the printer driver to use', papersize: 'the paper size', reset: 'set a new password without knowing the old one', newpassword: 'the new password', changepasswordatlogon: 'force the user to choose their own password at next logon', accessrights: 'the permission (FullAccess, SendAs…)', user: 'who gets the permission', trustee: 'who may send as the mailbox', automapping: '$true = the mailbox appears in their Outlook automatically', forwardingsmtpaddress: 'where mail is forwarded ($null = stop forwarding)', type: 'mailbox type (Shared)', mailbox: 'whose mailbox', addlicenses: 'licences to add (SKU)', removelicenses: 'licences to remove', usagelocation: 'the country where the user works (needed before a licence)', passwordprofile: 'the new password and whether to force a change', groupid: 'the team', phoneauthenticationmethodid: 'the Id of the phone method to delete', microsoftauthenticatorauthenticationmethodid: 'the Id of the Authenticator registration to delete', targetpath: 'the OU to move it to', datetime: 'the expiry date', searchbase: 'the OU to search in', filter: 'which objects to return', properties: 'extra attributes to show (* = all)', lockedout: 'only locked accounts', accountdisabled: 'only disabled accounts', scopes: 'the permissions to request', description: 'a note so others know why it exists', instanceids: 'the EC2 instance' };

/* ---------- Windows / network basics ---------- */
K('ipconfig', { w: 'Shows (and can reset) this PC\'s IP settings.', a: [], p: { '/all': 'full detail: MAC, DHCP server, lease, DNS servers', '/release': 'give the DHCP address back', '/renew': 'ask DHCP for an address (and its options) again', '/flushdns': 'empty the DNS cache so names are looked up fresh', '/displaydns': 'list the names this PC has cached' }, y: 'It is the first look at any network problem: do we have a valid IP, gateway and DNS?', s: 'IPv4 Address, Subnet Mask, Default Gateway, DNS Servers. 169.254.x.x means DHCP failed.' });
K('ping', { ctx: /^ping\s+(?!again|the\b|it\b|uses|from|works)\S/, w: 'Sends small test packets and waits for replies.', a: ['the host name or IP to test'], p: { '-n': 'how many packets', '-t': 'keep pinging until Ctrl+C', '-c': '(Linux) how many packets' }, y: 'Proves basic reachability layer by layer: own gateway, then the server.', s: '"Reply from …" = reachable. "Request timed out" or "Destination host unreachable" = something in between is wrong.' });
K('tracert|traceroute', { w: 'Lists every router (hop) on the path to a host.', a: ['the destination'], y: 'Shows WHERE the path stops.', s: 'Numbered hops; "* * *" where packets stop being answered.' });
K('nslookup', { w: 'Asks a DNS server directly what IP a name has.', a: ['the name to look up', '(optional) which DNS server to ask'], y: 'Checks the DNS record itself (it ignores the local cache and the hosts file).', s: 'Server: (who answered) and Address: (the IP the name points to). "Non-existent domain" = no record.' });
K('netsh', { w: 'Windows network configuration command line.', a: ['area (interface)', 'protocol (ip)', 'action (set address)', 'adapter name', 'dhcp = obtain address automatically'], y: 'Changes adapter settings from the command line.', s: 'No output means it worked; check with ipconfig /all.' });
K('test-netconnection|tnc', { w: 'Tests if a host answers on a specific TCP port.', a: ['the host'], y: 'Ping only proves the host is up; this proves the SERVICE port is reachable (e.g. SQL 1433, RDP 3389).', s: 'TcpTestSucceeded : True or False.' });
K('mstsc', { w: 'Opens Remote Desktop Connection.', p: { '/v:': 'the computer to connect to' }, a: ['/v:computer'], y: 'To work on a server or a user\'s PC as if you were sitting at it.', s: 'A desktop session on the remote machine (the title bar changes).' });
K('enter-pssession', { w: 'Opens a PowerShell session on a remote computer.', a: ['the remote computer'], y: 'Run admin commands on a server without a full Remote Desktop.', s: 'The prompt changes to [SERVER]: PS C:\\…> . Type exit to come back.' });
K('exit|logout', { w: 'Leaves the current remote session (or shell).', y: 'Return to your own computer when the remote work is done.', s: 'The prompt goes back to the previous machine.' });
K('gpupdate', { w: 'Applies Group Policy now instead of waiting up to 90 minutes.', p: { '/force': 're-apply every policy, not only changed ones' }, y: 'Pick up a GPO change immediately.', s: '"Computer Policy update has completed successfully."' });
K('gpresult', { w: 'Shows which Group Policies applied to this PC and user.', p: { '/r': 'summary report' }, y: 'Proves whether a GPO reached the machine (or was filtered out).', s: 'Applied Group Policy Objects, and ones filtered out with the reason.' });
K('w32tm', { w: 'Windows Time service tool.', p: { '/resync': 'sync the clock now', '/query': 'show time settings', '/status': 'show the time source and last sync', '/source': 'which server it syncs from' }, y: 'Clocks more than 5 minutes off break Kerberos logons.', s: 'Source: the DC, and "The command completed successfully."' });
K('tasklist', { w: 'Lists running processes.', y: 'Find a hung or unwanted program and its PID.', s: 'Image name, PID, memory.' });
K('taskkill', { w: 'Ends a process.', p: { '/im': 'by program name', '/pid': 'by process ID', '/f': 'force it to close' }, y: 'Close a frozen program that will not exit normally.', s: 'SUCCESS: The process … has been terminated.' });
K('sc', { w: 'Service Control: query or configure Windows services.', a: ['action (query, config, start, stop)', 'service name'], y: 'Same as the Services console, from the command line.', s: 'STATE, START_TYPE of the service.' });
K('shutdown', { w: 'Restarts or shuts down a computer.', p: { '/r': 'restart', '/s': 'shut down', '/t': 'delay in seconds (0 = now)', '/m': 'a remote computer' }, y: 'A restart applies changes that need a reboot.', s: 'The session disconnects; the machine comes back in a minute.' });
K('cmdkey', { w: 'Manages saved Windows credentials.', p: { '/list': 'show saved credentials', '/delete:': 'remove one' }, y: 'Old saved passwords keep locking accounts after a password change.', s: 'The list of targets with saved logins.' });
K('rundll32', { w: 'Runs a function inside a Windows DLL; here, the printer test page dialog.', y: 'Print a Windows test page from the command line.', s: 'The test page prints (see Printer output).' });
K('msiexec', { w: 'Windows Installer: installs or removes .msi packages.', p: { '/x': 'uninstall', '/i': 'install', '/qn': 'silently' }, y: 'Remove unauthorised software cleanly.', s: 'No output; the program disappears from Apps.' });
K('notepad', { w: 'Opens a text file in Notepad.', a: ['the file'], y: 'Edit a configuration file by hand.', s: 'The file in an editor; File > Save writes it.' });
K('hostname', { w: 'Prints the computer name.', y: 'Confirm which machine you are on.', s: 'The name, e.g. HQ-IT-01.' });
K('dir|ls', { w: 'Lists files in a folder.', a: ['the folder (default: current)'], p: { '-l': 'long format: permissions, owner, size, date', '-a': 'include hidden files', '-h': 'human-readable sizes' }, y: 'See what is there before changing anything.', s: 'The files with sizes and dates.' });
K('type|cat', { w: 'Prints a file\'s contents.', a: ['the file'], y: 'Read a config or log file.', s: 'The text of the file.', ctx: /^(type|cat)\s+\S*[\\/.]/i });
K('get-date', { w: 'Shows the current date and time.', y: 'Compare this machine\'s clock with the DC.', s: 'The date and time.' });

/* ---------- Active Directory ---------- */
K('get-aduser', { w: 'Shows an Active Directory user account.', a: ['the username (sAMAccountName)'], y: 'Check the account state before changing it.', s: 'Enabled, LockedOut, BadLogonCount, PasswordExpired, DistinguishedName (which OU).' });
K('set-aduser', { w: 'Changes attributes of an AD user.', a: ['the user'], y: 'Fix the attribute that causes the problem.', s: 'No output when it works.' });
K('unlock-adaccount', { w: 'Unlocks a locked-out AD account.', a: ['the user'], y: 'After too many bad passwords the account locks; this lets the user in again (find the cause too!).', s: 'No output; Get-ADUser then shows LockedOut : False.' });
K('enable-adaccount|disable-adaccount', { w: 'Enables or disables an AD account.', a: ['the user'], y: 'Disabled accounts cannot log on (used for leavers).', s: 'No output; Enabled changes.' });
K('set-adaccountpassword', { w: 'Sets a new password on an AD account.', a: ['the user'], y: 'Reset a forgotten or compromised password.', s: 'No output when the password meets the policy.' });
K('set-adaccountexpiration', { w: 'Sets (or clears) the date an account expires.', a: ['the user'], y: 'Expired accounts cannot log on.', s: 'No output.' });
K('add-adgroupmember', { w: 'Adds users to an AD group.', y: 'Access (VPN, shares, apps) is given through group membership.', s: 'No output; the user must sign out/in (or reconnect) to get the new group.' });
K('get-adprincipalgroupmembership', { w: 'Lists the groups a user or computer is in.', a: ['the user'], y: 'Find a missing group that blocks access.', s: 'A list of group names.' });
K('get-adcomputer', { w: 'Shows a computer account in AD, or with -Filter lists every computer that matches (e.g. -Filter \'Name -like "SDR-*"\').', a: ['the computer, or -Filter with a name pattern (* = anything)'], y: 'Check its OU, enabled state and last logon. With -Filter you discover what machines a branch really has (servers, tills, PCs) instead of guessing names.', s: 'DistinguishedName shows which OU (and so which GPOs) applies. Servers sit in the branch Servers OU.' });
K('resolve-dnsname', { w: 'PowerShell version of nslookup: asks DNS for the IP of a name (or the name of an IP).', a: ['the name or IP to look up'], y: 'You know a server\'s name (from AD, the IT docs or a sticker) and need its IP address.', s: 'Type A with the IPAddress column = the address the name points to. PTR = reverse lookup (IP to name). An error means there is no record.' });
K('move-adobject', { w: 'Moves an object to another OU.', y: 'GPOs apply by OU, so moving it changes which policies it gets.', s: 'No output; run gpupdate on the PC afterwards.' });
K('search-adaccount', { w: 'Finds accounts by state (locked, disabled, expired).', y: 'Quick overview of affected accounts.', s: 'A list of matching accounts.' });
K('get-gpo', { w: 'Shows a Group Policy Object.', y: 'Check its status and where it is linked.', s: 'DisplayName, GpoStatus, ModificationTime.' });
K('get-eventlog|get-winevent', { w: 'Reads a Windows event log.', y: 'Logs show what actually happened and when (errors, logons, crashes).', s: 'Time, EntryType (Error/Warning), Source, EventID, Message. Security 4625 = failed logon, 4740 = account locked.' });

/* ---------- Services, printers, Defender ---------- */
K('get-service', { w: 'Shows Windows services and their state.', a: ['the service name'], y: 'Is the service running? Is its startup type right?', s: 'Status (Running/Stopped) and Name.' });
K('set-service', { w: 'Changes a service\'s settings (startup type).', a: ['the service name'], y: 'Automatic = it starts by itself after every reboot (the lasting fix).', s: 'No output.' });
K('start-service|restart-service|stop-service', { w: 'Starts / restarts / stops a service.', a: ['the service name'], y: 'Bring the service back (restart reloads its configuration).', s: 'No output; Get-Service shows Running.' });
K('get-printer', { w: 'Lists installed printers.', y: 'See status, driver and which port each printer uses.', s: 'Name, PrinterStatus, DriverName, PortName.' });
K('get-printerport', { w: 'Lists printer ports (where print jobs are sent).', y: 'A TCP/IP port holds the printer\'s IP address.', s: 'Name and PrinterHostAddress.' });
K('add-printerport', { w: 'Creates a new TCP/IP printer port.', y: 'Point printing at the printer\'s correct IP.', s: 'No output.' });
K('set-printer', { w: 'Changes a printer\'s port or driver.', y: 'Make the printer use the right port/driver.', s: 'No output; queued jobs then print.' });
K('get-printjob|remove-printjob', { w: 'Lists / deletes jobs in a printer queue.', y: 'One bad job at the head of the queue blocks everything behind it.', s: 'Id, DocumentName, JobStatus.' });
K('get-printconfiguration|set-printconfiguration', { w: 'Shows / sets printing preferences (paper size, duplex, colour).', y: 'Wrong paper size cuts receipts.', s: 'PaperSize and other preferences.' });
K('add-printerdriver', { w: 'Installs a printer driver from the driver store.', y: 'A crashing driver must be replaced by a stable version.', s: 'No output.' });
K('remove-item|rm', { w: 'Deletes files or folders.', a: ['what to delete (* = everything in that folder)'], p: { '-r': 'recursively (folders too)', '-f': 'do not ask' }, y: 'Remove the stuck or unwanted files only.', s: 'No output. Be careful: PowerShell deletes permanently (no Recycle Bin). Deleting in File Explorer sends items to the Recycle Bin, where Ctrl+Z or Restore brings them back. A folder with files needs -Recurse.' });
K('get-package', { w: 'Lists installed software.', y: 'Spot unapproved programs.', s: 'Name, Version, Source.' });
K('get-mpcomputerstatus', { w: 'Shows Microsoft Defender status.', y: 'Is real-time protection on? Are signatures current?', s: 'RealTimeProtectionEnabled, AntivirusSignatureLastUpdated.' });
K('get-mpthreatdetection|remove-mpthreat', { w: 'Lists / removes threats Defender detected.', y: 'See what was found and clean it.', s: 'ThreatID, resources (file paths), action taken.' });
K('start-mpscan', { w: 'Runs a Defender scan.', p: { '-scantype': 'QuickScan or FullScan' }, y: 'Confirm the machine is clean.', s: 'Scan completes; check Get-MpThreatDetection.' });
K('set-mppreference', { w: 'Changes Defender settings.', p: { '-disablerealtimemonitoring': '$false = real-time protection ON' }, y: 'Turn protection back on if it was disabled.', s: 'No output.' });
K('posctl', { w: 'KH POS command-line tool (simulated, like a vendor tool).', a: ['what to do: status, testprint, fiscal, fiscal sync'], y: 'Check the till\'s connection and printing.', s: 'ONLINE/OFFLINE, database server, queued bills, FBR state.' });
K('erpadmin', { w: 'KH ERP admin tool (simulated).', a: ['what to do: sessions, licences, kill-idle, unlock, user'], y: 'Manage ERP sessions and users.', s: 'Sessions/licence counts or the result of the action.' });

/* ---------- DHCP / DNS ---------- */
K('get-dhcpserverv4lease', { w: 'Lists addresses the DHCP server has handed out.', y: 'Find which IP a device (by MAC) has now.', s: 'IPAddress, ClientId (MAC), HostName, LeaseExpiryTime.' });
K('get-dhcpserverv4reservation|add-dhcpserverv4reservation', { w: 'Lists / creates a DHCP reservation (MAC always gets the same IP).', y: 'Printers and devices others connect to by IP need a fixed address.', s: 'IPAddress, ClientId, Name. The device gets the address at its next renew/restart.' });
K('get-dhcpserverv4optionvalue|set-dhcpserverv4optionvalue', { w: 'Shows / sets the options a scope hands out (003 Router, 006 DNS, 015 Domain).', y: 'Wrong options break every client that renews.', s: 'OptionId, Name, Value.' });
K('get-dhcpserverv4scopestatistics', { w: 'Shows how full a DHCP scope is.', y: 'A full scope means new devices get no address.', s: 'Free, InUse, PercentageInUse.' });
K('remove-dhcpserverv4lease', { w: 'Deletes a lease so the address can be reused.', y: 'Clear stale leases.', s: 'No output.' });
K('get-dnsserverresourcerecord|add-dnsserverresourcerecorda|remove-dnsserverresourcerecord', { w: 'Lists / adds / removes DNS records on the DNS server.', y: 'Names must point at the right server IP.', s: 'HostName, RecordType, RecordData (the IP).' });

/* ---------- Remote Desktop and firewall (Windows) ---------- */
K('get-itemproperty|set-itemproperty', { w: 'Reads / writes a registry value.', y: 'RDP settings live under HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server: fDenyTSConnections (0 = RDP allowed), UserAuthentication (1 = NLA required).', s: 'The value names and numbers.' });
K('get-localgroupmember|add-localgroupmember', { w: 'Lists / adds members of a local group on this computer.', y: '"Remote Desktop Users" decides who may log on with RDP (Administrators always can).', s: 'Name, ObjectClass (User/Group), PrincipalSource.' });
K('get-netfirewallrule|set-netfirewallrule|enable-netfirewallrule|disable-netfirewallrule|new-netfirewallrule|remove-netfirewallrule', { w: 'Lists / changes / enables / creates Windows Defender Firewall rules.', y: 'Limit a service by port, protocol and source address.', s: 'DisplayName, Enabled, Direction, Action (and RemoteAddress with Get-NetFirewallAddressFilter).' });

/* ---------- Mail (KH Mail simulated) and Microsoft 365 ---------- */
K('get-mailmessage|get-mailheader|remove-mailmessage|new-blockedsender|get-messagetrace|revoke-usersession|get-signinlog', { w: 'KH Mail admin cmdlet (simulated): read messages, headers, traces, sign-ins, or remove/block.', y: 'Investigate a suspicious email and contain it.', s: 'Messages with From, Subject, SPF/DKIM/DMARC results, or the action result.' });
K('connect-mggraph', { w: 'Signs in to Microsoft Graph PowerShell (users, licences, MFA).', y: 'Graph cmdlets need a connection first.', s: '"Welcome to Microsoft Graph!"' });
K('connect-exchangeonline', { w: 'Signs in to Exchange Online PowerShell (mailboxes).', y: 'Mailbox cmdlets need it.', s: 'The EXO module banner.' });
K('connect-microsoftteams', { w: 'Signs in to Teams PowerShell.', y: 'Team membership cmdlets need it.', s: 'Account, Environment, Tenant.' });
K('get-mguser|update-mguser', { w: 'Shows / changes a Microsoft 365 (Entra ID) user.', y: 'Check licences, usage location, sign-in state; reset password or block sign-in.', s: 'DisplayName, UserPrincipalName, AccountEnabled, UsageLocation, AssignedLicenses.' });
K('get-mgsubscribedsku', { w: 'Lists the tenant\'s licences and how many are free.', y: 'You cannot assign a licence that is all used up.', s: 'SkuPartNumber, ConsumedUnits, Available.' });
K('set-mguserlicense', { w: 'Adds or removes licences on a user.', y: 'The licence creates the services (mailbox, Teams, Office apps).', s: 'Id and DisplayName of the user when it worked.' });
K('revoke-mgusersigninsession', { w: 'Signs the user out of every session and app.', y: 'Kick an attacker (or a stolen device) out immediately.', s: 'Value : True.' });
K('get-mguserauthenticationmethod|remove-mguserauthenticationphonemethod|remove-mguserauthenticationmicrosoftauthenticatormethod', { w: 'Lists / deletes a user\'s MFA methods.', y: 'Remove a lost phone or an attacker-added method.', s: 'Id, Type, Detail of each method.' });
K('get-mgauditlogsignin', { w: 'Reads Entra sign-in logs.', y: 'Where and how did the account sign in?', s: 'Time, app, IP, location, status, MFA detail.' });
K('get-mailbox|set-mailbox', { w: 'Shows / changes an Exchange Online mailbox.', y: 'Convert to shared, or set/clear forwarding.', s: 'RecipientTypeDetails (UserMailbox/SharedMailbox), ForwardingSmtpAddress.' });
K('get-mailboxpermission|add-mailboxpermission', { w: 'Shows / grants Full Access to a mailbox.', y: 'Full Access = open and read it in Outlook.', s: 'User and AccessRights {FullAccess}.' });
K('get-recipientpermission|add-recipientpermission', { w: 'Shows / grants Send As on a mailbox.', y: 'Send As = mail comes FROM the mailbox address.', s: 'Trustee and AccessRights {SendAs}.' });
K('get-inboxrule|remove-inboxrule', { w: 'Lists / deletes Outlook inbox rules on a mailbox.', y: 'Attackers hide replies and forward mail with rules.', s: 'Name, Enabled, Description (what the rule does).' });
K('add-teamuser|get-teamuser', { w: 'Adds / lists members of a Microsoft Team.', y: 'Team membership gives the Teams channel and edit rights on its SharePoint site.', s: 'User, Name, Role (member/owner).' });

/* ---------- AWS CLI ---------- */
K('aws', { w: 'AWS command line (simulated): aws <service> <action> --options.', y: 'Everything in the console can also be done here.', s: 'JSON output describing the result.', aws: true });
const AWSV = { 'describe-instances': 'list instances with state, IPs, security groups', 'describe-instance-status': 'show the two status checks (system and instance)', 'start-instances': 'start a stopped instance', 'stop-instances': 'stop an instance (public IP is released unless it has an Elastic IP)', 'reboot-instances': 'reboot an instance', 'describe-security-groups': 'show security group rules', 'authorize-security-group-ingress': 'add an inbound rule to a security group', 'revoke-security-group-ingress': 'remove an inbound rule', 'allocate-address': 'reserve a new Elastic IP', 'associate-address': 'attach an Elastic IP to an instance', 'describe-addresses': 'list Elastic IPs', 'describe-route-tables': 'show route tables and their routes', 'create-route': 'add a route', 'replace-route': 'change a route\'s target', 'describe-volumes': 'list EBS disks', 'create-snapshot': 'take a point-in-time backup of an EBS volume', 'describe-snapshots': 'list snapshots', 'get-console-output': 'read the instance\'s boot log', 'describe-key-pairs': 'list key pairs' };
const AWSP = { '--instance-ids': 'the instance ID (i-…)', '--instance-id': 'the instance ID', '--group-id': 'the security group (sg-…)', '--group-ids': 'the security group(s)', '--protocol': 'tcp/udp', '--port': 'the port to open', '--cidr': 'the source range; /32 = exactly one IP address', '--allocation-id': 'the Elastic IP (eipalloc-…)', '--route-table-id': 'the route table (rtb-…)', '--destination-cidr-block': 'where the traffic is going (0.0.0.0/0 = everywhere: the default route)', '--nat-gateway-id': 'send it through this NAT gateway', '--gateway-id': 'send it through this internet gateway', '--volume-id': 'the EBS volume (vol-…)', '--description': 'a note for the snapshot', '--domain': 'vpc (for Elastic IPs)', '--include-all-instances': 'include stopped instances' };

/* ---------- Linux ---------- */
K('ssh', { w: 'Opens a secure shell on a remote Linux machine (or router).', a: ['user@host to log in as (default: your own user)'], p: { '-i': 'the private key file to log in with', '-a': 'agent forwarding: lets you hop on to the next server with your key, without copying it', '-p': 'a different port' }, y: 'Work on the server\'s command line.', s: 'A welcome banner and a prompt like user@server:~$ .' });
K('sudo', { w: 'Runs the following command as root (administrator).', y: 'System files and services need root.', s: 'It may ask for your password; the command then runs.' });
K('cd', { w: 'Changes the current folder.', a: ['the folder'], y: 'Relative paths (like ./easyrsa or pki/…) work from here.', s: 'The prompt shows the new folder.', ctx: /^cd\s+\S/ });
K('grep', { w: 'Shows only lines that contain a pattern.', a: ['the pattern', 'the file'], p: { '-i': 'ignore case', '-r': 'search folders', '-n': 'show line numbers', '-v': 'show lines that do NOT match' }, y: 'Find the important lines in a long file.', s: 'Only the matching lines.' });
K('find', { ctx: /^find\s+[\/.~]/, w: 'Searches for files by name, age or size, and can act on them.', a: ['where to start'], p: { '-name': 'match this file name (wildcards allowed)', '-mtime': '+7 = modified more than 7 days ago', '-size': '+100M = bigger than 100 MB', '-delete': 'delete what was found (test without it first!)', '-type': 'f = files, d = folders' }, y: 'Select exactly the old/big files and nothing else.', s: 'The list of matching paths (or nothing after -delete).' });
K('du', { w: 'Shows how much disk space folders use.', p: { '-s': 'one total per argument', '-h': 'human-readable', '-x': 'stay on this file system' }, y: 'Find what fills the disk.', s: 'Sizes per folder, e.g. 31G /var/log/khreports.' });
K('df', { w: 'Shows free space per disk.', p: { '-h': 'human-readable (G, M)' }, y: 'Is a disk full?', s: 'Size, Used, Avail, Use% per mount; 100% = full.' });
K('chmod', { w: 'Changes file permissions.', a: ['the permission (e.g. 700, 600, +x)', 'the file'], y: 'Scripts need +x to run; SSH needs .ssh=700 and authorized_keys=600.', s: 'No output; ls -l shows the new rwx bits.' });
K('chown', { w: 'Changes who owns a file.', a: ['user:group', 'the file/folder'], p: { '-r': 'everything inside too' }, y: 'Services can only write to files their user owns.', s: 'No output; ls -l shows the new owner.' });
K('mkdir', { w: 'Creates a folder.', p: { '-p': 'create parent folders too, no error if it exists' }, y: 'Make the target folder first.', s: 'No output.' });
K('cp|mv', { w: 'Copies / moves a file.', a: ['source', 'destination'], y: 'Put the file where the service reads it.', s: 'No output.' });
K('nano', { w: 'A simple text editor in the terminal.', a: ['the file'], y: 'Edit a configuration file. Ctrl+O saves, Ctrl+X exits.', s: 'The file in an editor.' });
K('echo', { w: 'Prints text; with | tee or > it writes the text to a file.', y: 'Add a line to a file in one command.', s: 'The text (and it is appended to the file).' });
K('tee', { w: 'Writes what it receives to a file (and shows it).', p: { '-a': 'append instead of overwrite' }, y: 'With sudo, tee can write root-owned files (a plain > redirection cannot).', s: 'The text echoed back.' });
K('sed', { w: 'Edits text with a find-and-replace pattern.', p: { '-i': 'edit the file in place' }, a: ['s/old/new/ = replace old with new', 'the file'], y: 'Change one line without opening an editor.', s: 'No output; cat the file to check.' });
K('crontab', { w: 'Manages scheduled jobs (cron).', p: { '-l': 'list the jobs', '-e': 'edit the jobs', '-r': 'remove all jobs' }, y: 'Run a script automatically every day/hour.', s: 'Lines like "30 2 * * * /path/script.sh": minute hour day month weekday command.' });
K('logrotate', { w: 'Rotates, compresses and deletes old logs.', p: { '-d': 'dry run: show what would happen', '-f': 'force a rotation now' }, a: ['the config file'], y: 'Stops logs growing forever.', s: 'With -d: which files would rotate. With -f: .1/.gz files appear.' });
K('tar', { w: 'Packs files into one archive.', p: { '-czf': 'create, gzip-compress, to this file', '-tzf': 'list an archive' }, y: 'One compressed backup file per day.', s: 'No output; the .tar.gz file appears.' });
K('useradd|usermod|userdel|passwd|chage', { w: 'Creates / changes / deletes Linux users and their passwords.', p: { '-m': 'create the home folder', '-s': 'the login shell', '-g': 'the main group', '-ag': 'add to extra groups (keep the others)', '-c': 'full name' }, y: 'Each person gets their own account (no shared logins).', s: 'No output; check with id <user>.' });
K('id', { w: 'Shows a user\'s ID and groups.', a: ['the user'], y: 'Check group membership (e.g. sudo, ssh-users).', s: 'uid=…, gid=…, groups=…', ctx: /^id\s+[a-z]/ });
K('systemctl', { w: 'Controls Linux services (systemd).', a: ['action: status / start / stop / restart / enable / disable', 'the service'], y: 'restart reloads config; enable makes it start at boot (the lasting fix).', s: 'status shows "Active: active (running)" or "failed", and the last log lines.' });
K('journalctl', { w: 'Reads the system log.', p: { '-u': 'only this service', '-n': 'last N lines', '-xe': 'jump to the end with explanations' }, y: 'Find why a service failed.', s: 'Timestamped log lines.' });
K('apt|apt-get', { w: 'Ubuntu package manager.', a: ['update = refresh the package lists; upgrade = install available updates; list --upgradable = show pending'], p: { '-y': 'answer yes automatically' }, y: 'Install security patches.', s: '"N upgraded…"; "System restart required" if the kernel changed.' });
K('ufw', { w: 'Ubuntu\'s simple firewall.', a: ['status / allow / deny / delete'], y: 'Open only the ports a service needs.', s: 'Status: active and the rule list.' });
K('reboot', { w: 'Restarts the machine.', y: 'Load a new kernel or test that services start by themselves.', s: 'Your session closes; reconnect after a minute.' });
K('curl', { w: 'Makes an HTTP request from the command line.', a: ['the URL'], y: 'Test a web service or endpoint directly.', s: 'HTTP status and the response.' });
K('tail|head', { w: 'Shows the last / first lines of a file.', p: { '-n': 'how many lines', '-f': 'keep following new lines' }, y: 'Logs: the newest lines are at the end.', s: 'The lines.' });
K('easyrsa|./easyrsa', { w: 'Easy-RSA: manages the VPN certificate authority.', a: ['action: build-client-full NAME nopass = new certificate+key; revoke NAME = mark it revoked; gen-crl = publish the revocation list; show-cert NAME'], y: 'Each VPN user has their own certificate, so access can be revoked per person.', s: 'Paths of the new files (pki/issued/NAME.crt) or the updated CRL.' });
K('make-ovpn.sh', { w: 'Helper script on HQ-VPN01 that builds a user\'s .ovpn profile (server address + CA + their cert/key).', a: ['the user (certificate name)'], y: 'The profile is what the user imports in their VPN client.', s: '"Wrote ~/clients/NAME.ovpn".' });

/* ---------- Router / switch CLI ---------- */
K('enable', { w: 'Enters privileged mode on the router/switch (prompt # instead of >).', y: 'Show and configure commands need it.', s: 'The prompt ends with #.', ctx: /^enable\s*($|[,;)])/ });
K('show ip interface brief', { w: 'One line per interface: IP, Status and Protocol.', y: 'Quickly spot an interface that is down.', s: '"administratively down" = someone shut it; "down" = no link.' });
K('show interfaces status', { w: 'Switch port list: connected / notconnect / disabled, VLAN, speed.', y: 'Find the port of the device and its VLAN.', s: 'Port, Status, Vlan columns.' });
K('show vlan brief', { w: 'Lists VLANs and which ports are in each.', y: 'Check the device\'s port is in the right VLAN.', s: 'VLAN id, name, ports.' });
K('show ip route', { w: 'The routing table.', y: 'Where will traffic to each network go?', s: 'S* 0.0.0.0/0 via … is the default route.' });
K('show running-config|show run', { w: 'The live configuration.', y: 'See every setting in effect now.', s: 'The config text.' });
K('configure terminal|conf t', { w: 'Enters configuration mode.', y: 'Needed before changing settings.', s: 'Prompt (config)#.' });
K('interface', { w: 'Selects an interface/port to configure.', a: ['the port, e.g. Gi0/2'], y: 'Settings that follow apply to this port.', s: 'Prompt (config-if)#.', ctx: /^interface\s+(gi|fa|te|vlan|eth)/i });
K('no shutdown', { w: 'Turns the selected interface ON.', y: 'A port shut by an admin stays off until this.', s: 'A log line: changed state to up.' });
K('switchport access vlan', { w: 'Puts the port in a VLAN.', a: ['the VLAN number'], y: 'The device must be in its own network segment (POS, office, guest).', s: 'No output.' });
K('ip route', { w: 'Adds a static route.', a: ['destination network', 'mask', 'next-hop gateway', '(optional) distance: higher = backup route used only when the main one disappears'], y: 'A floating default route gives automatic failover.', s: 'No output; check with show ip route.', ctx: /^ip route\s+\d/ });
K('show', { w: 'Shows status information on the router/switch.', a: ['what to show (e.g. ip dhcp binding = DHCP leases, access-lists = ACL rules and hit counts, logging = recent log messages)'], y: 'Look before you change.', s: 'A table or list for that topic.', ctx: /^show\s+[a-z]/ });
K('shutdown', { w: 'Turns the selected interface OFF (administratively down).', y: 'shutdown then no shutdown bounces a port.', s: 'Log: changed state to administratively down.', ctx: /^shutdown\s*($|[,;)])/ });
K('no', { w: '"no" in front of a command removes that setting.', a: ['the setting to remove (e.g. "no 20" removes ACL line 20)'], y: 'Undo exactly one line of configuration.', s: 'No output; check with show.', ctx: /^no\s+(\d+\b(?!\.)|[a-z])/ });
K('ip access-list extended', { w: 'Opens (or creates) a numbered/named access list for editing.', a: ['the ACL number or name'], y: 'ACL lines are numbered; you can remove one with no <line>.', s: 'Prompt (config-ext-nacl)#.' });
K('ip dhcp pool', { w: 'Creates (or opens) a DHCP pool on the router. A pool with one host line is a manual binding: a reservation for one device.', a: ['the pool name, e.g. KOT-PRINTER'], y: 'Reserve a fixed IP for a printer so it never moves.', s: 'Prompt (dhcp-config)#.' });
K('host', { w: 'Inside a DHCP pool: the fixed IP address (and mask) to hand out.', a: ['the IP to reserve', 'the subnet mask'], y: 'This is the address the Windows printer port points to.', s: 'No output.', ctx: /^host\s+\d/ });
K('hardware-address', { w: 'Inside a DHCP pool: the MAC address of the device that gets the reserved IP (dotted format xxxx.xxxx.xxxx).', a: ['the printer\'s MAC address (from its self-test page or show ip dhcp binding)'], y: 'Binds the MAC to the IP, so the same printer always gets the same address.', s: 'No output; show ip dhcp binding then lists it as Manual.' });
K('switchport mode trunk', { w: 'Makes the port a trunk: it carries several VLANs, each frame tagged with its VLAN.', y: 'Access points and switches need a trunk to carry staff and guest VLANs.', s: 'No output.' });
K('switchport trunk allowed vlan', { w: 'Lists which VLANs may cross the trunk.', a: ['VLAN list, e.g. 1,20,30'], y: 'Only the VLANs the AP serves.', s: 'No output.' });
K('end', { w: 'Leaves configuration mode.', y: 'Back to # to run show/write.', s: 'Prompt back to #.', ctx: /^end\s*($|[,;)])/ });
K('write memory|copy running-config startup-config|copy run start', { w: 'Saves the running config to startup config.', y: 'Without it, every change is lost at the next reboot or power cut.', s: '"Building configuration... [OK]".' });

/* ---------- Router / switch CLI: the full command set (ios.js) ---------- */
K('disable', { w: 'Leaves privileged mode (back to the > prompt).', y: 'Drop admin rights when you only need to look.', s: 'Prompt ends with >.', ctx: /^disable\s*($|[,;)])/ });
K('do', { w: 'Runs a privileged (#) command without leaving configuration mode.', a: ['the command, e.g. show ip interface brief or write memory'], y: 'Check the result of a change while you are still in config mode.', s: 'The normal output of that command.', ctx: /^do\s+(show|sh|wr|write|ping|copy)/ });
K('exit', { w: 'Leaves the current mode: interface/line/router mode back to (config)#, config back to #, and from # it closes the SSH session.', y: 'Step back one level (or log out of the device).', s: 'The prompt changes, or "Connection closed".', ctx: /^exit\s*($|[,;)])/ });
K('show version', { w: 'Shows the model, software version, uptime and why the device last restarted.', y: 'A short uptime or "power-on" reveals a reboot (and lost unsaved changes).', s: 'uptime is …, System returned to ROM by …' });
K('show startup-config', { w: 'Shows the saved configuration: what the device loads when it boots.', y: 'Compare it with the running config: what is missing here is lost at the next reboot.', s: 'The saved config text.' });
K('show running-config interface', { w: 'Shows the live configuration of one interface only.', a: ['the interface, e.g. Gi0/7 or Vlan120'], y: 'See exactly what is set on that port.', s: 'A short block starting with interface …' });
K('show interfaces', { w: 'Detailed status and counters of an interface: speed/duplex, input errors, CRC, collisions, broadcasts.', a: ['the interface (or switchport for its layer 2 settings)'], y: 'Errors and collisions point to cabling or speed/duplex problems; huge broadcast counts point to a loop.', s: 'is up, line protocol is up … Full-duplex, 1000Mb/s … 0 input errors.', ctx: /^show interfaces\s+(gi|fa|te|vlan|tu|lo|counters)/i });
K('show interfaces counters errors', { w: 'Error counters for every port in one table.', y: 'Spot the one port with CRC errors or late collisions.', s: 'FCS-Err, Rcv-Err, Late-Col per port.' });
K('show interfaces trunk', { w: 'Lists trunk ports and which VLANs each one carries.', y: 'A VLAN missing from "Vlans allowed on trunk" on either end cannot cross that link.', s: 'Port, Status trunking, Native vlan, Vlans allowed on trunk.' });
K('show ip interface', { w: 'Layer 3 detail of one interface: IP, helper address, access lists, NAT.', a: ['the interface, e.g. Vlan120'], y: 'Check the DHCP relay (Helper address) and ACLs on a gateway.', s: 'Internet address is …, Helper address is …', ctx: /^show ip interface\s+(?!brief)/ });
K('show ip protocols', { w: 'Shows the routing protocols running: OSPF router ID, networks, passive interfaces, neighbors.', y: 'Find a passive interface or a missing network statement.', s: 'Routing Protocol is "ospf 1" … Passive Interface(s) …' });
K('show ip ospf neighbor', { w: 'Lists OSPF neighbors and their state.', y: 'No neighbor = no routes learned from it.', s: 'Neighbor ID, State FULL/DR (healthy). Empty = adjacency down.' });
K('show ip ospf interface', { w: 'OSPF settings per interface: area, cost, hello/dead timers, passive.', a: ['(optional) one interface, or brief'], y: 'Both ends of a link must have the same area and timers, and must not be passive.', s: 'Area 0 … Hello 10, Dead 40 … or No Hellos (Passive interface).' });
K('show ip ospf database', { w: 'The OSPF link-state database: routers and external routes known in the area.', y: 'Confirms which routers and redistributed routes OSPF knows.', s: 'Router Link States and Type-5 AS External Link States.' });
K('show ip nat translations', { w: 'Current NAT translations: inside address to outside (public) address and port.', y: 'Empty while users browse = NAT is not working.', s: 'Pro, Inside global, Inside local, Outside …' });
K('show ip nat statistics', { w: 'NAT summary: inside and outside interfaces, hits/misses, the dynamic rules.', y: 'Quickly shows a missing ip nat inside/outside.', s: 'Outside interfaces: …  Inside interfaces: …' });
K('show ip dhcp pool', { w: 'DHCP pools on the router: size, leased, excluded and free addresses, gateway and DNS handed out.', y: 'Find an exhausted pool or a wrong default-router.', s: 'Total addresses, Leased addresses, Excluded addresses.' });
K('show ip dhcp binding', { w: 'The leases the router has handed out (IP to MAC).', y: 'See which devices got an address.', s: 'IP address, Hardware address, Lease expiration, Type.' });
K('show access-lists|show ip access-lists', { w: 'Shows every access list with its lines and match counters.', y: 'A line with 0 matches never hits; check what the list really permits.', s: 'Standard/Extended IP access list NAME, numbered lines, (N matches).' });
K('show mac address-table', { w: 'The switch\'s table of MAC addresses: which VLAN and port each device was seen on.', y: 'Find which port a device is on, and in which VLAN.', s: 'Vlan, Mac Address, Type, Ports.' });
K('show cdp neighbors', { w: 'Devices directly connected that announce themselves (switches, routers, IP phones).', a: ['(optional) detail: IP, platform, voice VLAN advertised'], y: 'See what is really plugged into each port.', s: 'Device ID, Local Intrfce, Platform, Port ID.' });
K('show lldp neighbors', { w: 'Like CDP but the vendor-neutral standard (LLDP).', y: 'Identify neighbors from other vendors.', s: 'Device ID, Local Intf, Capability, Port ID.' });
K('show spanning-tree', { w: 'Spanning tree state per VLAN or per port: root, role, forwarding or blocking, edge, BPDU filter.', a: ['(optional) vlan N, interface X or summary'], y: 'A loop is prevented only if spanning tree can see it; BPDU-Filter blinds it.', s: 'Role Desg/Root/Altn, Sts FWD/BLK, Type P2p Edge.' });
K('show port-security', { w: 'Port security status: allowed MACs, maximum, violation mode and count.', a: ['(optional) interface X or address'], y: 'Explains why a port went err-disabled.', s: 'Port Status Secure-up / Secure-shutdown, Maximum MAC Addresses, Last Source Address.' });
K('show errdisable recovery', { w: 'Which err-disable causes recover automatically and after how long.', y: 'Decide between waiting for recovery or bouncing the port.', s: 'ErrDisable Reason / Timer Status table.' });
K('show logging', { w: 'The device\'s log buffer (oldest first).', y: 'Shows what changed and when: config changes, link flaps, violations, OSPF neighbors.', s: 'Timestamped %FACILITY-SEVERITY-MNEMONIC messages.' });
K('show ip ssh', { w: 'Whether SSH is enabled and which version.', y: 'Before you disable telnet, make sure SSH works.', s: 'SSH Enabled - version 2.0.' });
K('show ip arp|show arp', { w: 'The ARP table: IP to MAC for neighbors on connected networks.', y: 'Confirms a device answered on that subnet.', s: 'Protocol, Address, Hardware Addr, Interface.' });
K('show clock|show history|show users|show line', { w: 'Shows the time, your recent commands, or who is connected to which line.', y: 'Context while troubleshooting.', s: 'A short status line or table.' });
K('show vlan', { w: 'Lists VLANs (brief: name and access ports).', y: 'Check that a VLAN exists and which ports use it.', s: 'VLAN, Name, Status, Ports.' });
K('section|include|begin|exclude', { w: 'Output filter after a pipe (|): section = whole config blocks that match, include = only matching lines, begin = from the first match on, exclude = drop matching lines.', a: ['the text or pattern to match'], y: 'Find one part of a long show output.', s: 'Only the matching part of the output.', ctx: /^(section|include|begin|exclude)\s+\S/ });
K('copy startup-config running-config', { w: 'Merges the saved config back into the running config.', y: 'Undo unsaved changes without a reboot.', s: '"… bytes copied".' });
K('reload', { w: 'Restarts the device. It boots with the startup config; unsaved changes are lost.', y: 'Only when needed, and after write memory.', s: 'Save? [yes/no], then Proceed with reload? [confirm]; the session closes.' });
K('terminal length', { w: 'Sets how many lines are shown per page (0 = no paging).', a: ['number of lines'], y: 'Read long output in one go.', s: 'No output.' });
K('interface range', { w: 'Selects several interfaces at once; every command that follows applies to all of them.', a: ['the ports, e.g. Gi0/1 - 6 or Gi0/1 - 4, Gi0/9'], y: 'Same change on many ports in one step, without typos.', s: 'Prompt (config-if-range)#.' });
K('interface vlan', { w: 'Creates or selects an SVI: the VLAN\'s layer 3 interface (its gateway on a layer 3 switch, or the management IP).', a: ['the VLAN number'], y: 'Gateway settings (IP, helper address, shutdown) live here.', s: 'Prompt (config-if)#.' });
K('description', { w: 'A free-text label for the interface.', a: ['the label text'], y: 'The next person knows what the port is for.', s: 'No output; it shows in show interfaces status.', ctx: /^description\s+\S/ });
K('speed', { w: 'Sets the port speed (auto = negotiate).', a: ['10, 100, 1000 or auto'], y: 'Both ends must agree: leave auto unless both sides are forced the same.', s: 'No output; show interfaces status shows a-1000 when negotiated.', ctx: /^speed\s+(10|100|1000|auto)\b/ });
K('duplex', { w: 'Sets half, full or auto duplex.', a: ['half, full or auto'], y: 'A forced side against an auto side ends in a duplex mismatch.', s: 'No output; show interfaces status shows a-full when negotiated.', ctx: /^duplex\s+(half|full|auto)\b/ });
K('switchport mode access|switchport mode trunk', { w: 'Makes the port an access port (one VLAN, for a device) or a trunk (many tagged VLANs, between switches/APs).', y: 'Devices go on access ports; switch uplinks are trunks.', s: 'No output.' });
K('switchport voice vlan', { w: 'A second VLAN on an access port for an IP phone: the phone tags its traffic with it, the PC behind it stays in the access VLAN.', a: ['the voice VLAN number'], y: 'Without it, the phone lands in the data VLAN and cannot register.', s: 'No output; show vlan brief lists the port under the voice VLAN too.' });
K('switchport trunk native vlan', { w: 'The VLAN whose frames cross the trunk untagged.', a: ['the VLAN number'], y: 'Must match on both ends of the trunk.', s: 'No output; CDP warns on a mismatch.' });
K('switchport nonegotiate', { w: 'Stops the port sending trunk negotiation (DTP) frames.', y: 'Security: a PC cannot talk the port into becoming a trunk.', s: 'No output.' });
K('switchport port-security', { w: 'Turns on port security: only a limited number of (known) MAC addresses may use the port.', y: 'Stops rogue devices and extra switches on desk ports.', s: 'No output; show port-security interface shows Enabled.', ctx: /^switchport port-security\s*($|[,;)])/ });
K('switchport port-security maximum', { w: 'How many MAC addresses the port may learn.', a: ['the number, e.g. 2 for a phone plus a PC'], y: 'A phone with a PC behind it needs 2.', s: 'No output.' });
K('switchport port-security violation', { w: 'What happens on a violation: shutdown (err-disable the port), restrict (drop and log), protect (drop silently).', a: ['shutdown, restrict or protect'], y: 'Shutdown is safest; restrict keeps the legitimate device working.', s: 'No output.' });
K('switchport port-security mac-address sticky', { w: 'Learns the allowed MAC addresses automatically and writes them into the running config.', a: ['(optional) one MAC to add as sticky'], y: 'Ties the port to the device that is really there; remember to save.', s: 'Sticky MACs appear in show running-config.' });
K('no switchport port-security mac-address sticky', { w: 'Removes one learned (sticky) MAC address from the port.', a: ['the MAC address to forget (xxxx.xxxx.xxxx)'], y: 'The old device is gone; free the slot for the new one.', s: 'No output; the line disappears from the config.' });
K('clear port-security sticky', { w: 'Forgets the sticky MAC addresses (all, or on one interface).', a: ['interface', 'the port, e.g. Gi0/7'], y: 'Hardware was replaced: let the port learn the new device.', s: 'No output.' });
K('clear mac address-table dynamic|clear counters|clear logging', { w: 'Clears learned MAC addresses, interface counters or the log buffer.', y: 'Start fresh, then watch what comes back.', s: 'No output (or [confirm]).' });
K('clear ip nat translation', { w: 'Clears the dynamic NAT translations.', a: ['* = all'], y: 'Force new translations after a NAT change.', s: 'No output.' });
K('clear errdisable interface', { w: 'Re-enables an err-disabled port.', a: ['the port'], y: 'After you removed the cause.', s: 'No output; the port comes back up.' });
K('errdisable recovery cause', { w: 'Lets ports err-disabled for this reason come back by themselves after the recovery interval.', a: ['the cause, e.g. psecure-violation or bpduguard'], y: 'Fewer calls for ports that shut once; the cause must still be fixed.', s: 'No output; show errdisable recovery lists it Enabled.' });
K('errdisable recovery interval', { w: 'How long (seconds) before an err-disabled port is retried.', a: ['seconds'], y: 'Shorter = faster recovery.', s: 'No output.' });
K('spanning-tree portfast', { w: 'Marks an access port as an edge port: it starts forwarding immediately instead of waiting ~30 s.', y: 'PCs and phones get the network (and DHCP) without delay.', s: 'A warning that portfast is only for single hosts.', ctx: /^spanning-tree portfast\s*($|[,;)])/ });
K('spanning-tree portfast bpduguard default', { w: 'Turns on BPDU guard for every portfast (edge) port at once.', y: 'Any access port that hears a switch shuts itself down.', s: 'No output.' });
K('spanning-tree bpduguard enable', { w: 'BPDU guard: if a switch (a BPDU) appears on this port, err-disable it.', y: 'Stops loops and rogue switches on desk ports.', s: 'No output.' });
K('spanning-tree bpdufilter enable', { w: 'BPDU filter: the port neither sends nor processes BPDUs: spanning tree cannot see loops through it.', y: 'Almost never wanted on access ports.', s: 'No output.' });
K('no spanning-tree bpdufilter enable', { w: 'Removes BPDU filter so spanning tree sees the port again.', y: 'Lets STP detect (and block) loops.', s: 'No output.' });
K('spanning-tree mode|spanning-tree vlan', { w: 'Spanning tree settings: mode (rapid-pvst), or per-VLAN priority (lower wins root).', a: ['mode / VLAN list', 'priority value (multiples of 4096)'], y: 'The core should be the root bridge.', s: 'No output.' });
K('vlan', { w: 'Creates a VLAN (and enters VLAN mode to name it).', a: ['the VLAN number(s)'], y: 'A VLAN must exist on every switch it crosses.', s: 'Prompt (config-vlan)#.', ctx: /^vlan\s+\d/ });
K('name', { w: 'In VLAN mode: the VLAN name.', a: ['the name'], y: 'Readable output.', s: 'No output.', ctx: /^name\s+\S/ });
K('ip address', { w: 'Sets the interface IP address and subnet mask.', a: ['the IP', 'the subnet mask'], y: 'A gateway or routed link needs an address.', s: 'No output.', ctx: /^ip address\s+\d/ });
K('ip helper-address', { w: 'DHCP relay: forwards DHCP broadcasts arriving on this VLAN/interface to the DHCP server.', a: ['the DHCP server IP'], y: 'Clients in a VLAN without its own DHCP server need it, or they get 169.254 addresses.', s: 'No output; show ip interface shows Helper address is …' });
K('ip routing', { w: 'Turns on routing between VLANs on a layer 3 switch.', y: 'Without it the SVIs are only management addresses.', s: 'No output.', ctx: /^ip routing\s*($|[,;)])/ });
K('ip default-gateway', { w: 'The gateway a layer 2 switch uses for its own management traffic.', a: ['the gateway IP'], y: 'So you can reach the switch from other subnets.', s: 'No output.' });
K('ip nat', { w: 'Marks the interface as NAT inside (LAN) or outside (internet).', a: ['inside or outside'], y: 'NAT only translates traffic going from an inside to an outside interface.', s: 'No output; show ip nat statistics lists it.', ctx: /^ip nat\s+(inside|outside)\s*($|[,;)])/ });
K('ip nat inside source list', { w: 'The PAT rule: addresses matched by the access list are translated to the outside interface\'s address.', a: ['the access list', 'interface', 'the outside interface', 'overload = many hosts share one address (PAT)'], y: 'The rule that makes a whole LAN use one public IP.', s: 'No output; show ip nat translations fills up.' });
K('ip access-group', { w: 'Applies an access list to traffic entering (in) or leaving (out) the interface.', a: ['the ACL name/number', 'in or out'], y: 'Filters traffic through that interface.', s: 'No output.' });
K('ip access-list standard', { w: 'Creates (or opens) a standard access list: it matches source addresses only.', a: ['the ACL name, e.g. MGMT-ONLY'], y: 'Used for NAT, VTY access-class and similar "who may" lists.', s: 'Prompt (config-std-nacl)#.' });
K('access-list', { w: 'Adds a line to a numbered access list (1-99 standard, 100-199 extended).', a: ['the list number', 'permit or deny', 'the source', 'wildcard mask'], y: 'Quick one-line ACL.', s: 'No output.', ctx: /^access-list\s+\d/ });
K('permit|deny', { w: 'An access list line: permit or deny matching traffic. The list is read top-down; first match wins; an invisible "deny any" ends every list.', a: ['source address (or any / host X)', 'wildcard mask: 0 = must match, 255 = any value (0.0.0.255 = the whole /24)'], y: 'Describe exactly which addresses are allowed.', s: 'No output; show access-lists shows the numbered line.', ctx: /^(permit|deny)\s+(\d|any|host|ip|tcp|udp|icmp)/ });
K('no ip dhcp excluded-address', { w: 'Removes an excluded range from the router\'s DHCP.', a: ['first address', 'last address (exactly as configured)'], y: 'The wrong range blocks addresses the pool should hand out.', s: 'No output.' });
K('ip dhcp excluded-address', { w: 'Addresses the router\'s DHCP must never hand out (gateway, servers, printers, tills).', a: ['first address', 'last address'], y: 'Keeps static devices out of the pool. Too wide a range empties the pool.', s: 'No output; show ip dhcp pool shows Excluded addresses.' });
K('default-router', { w: 'In a DHCP pool: the default gateway handed to clients (option 3).', a: ['the gateway IP'], y: 'A wrong value gives clients an address that cannot leave the subnet.', s: 'No output; clients pick it up when they renew.' });
K('dns-server', { w: 'In a DHCP pool: the DNS servers handed to clients (option 6).', a: ['DNS server IPs'], y: 'Clients resolve names with these.', s: 'No output.' });
K('network', { w: 'In router ospf: enables OSPF on interfaces whose IP falls in this range, in the given area. In a DHCP pool: the subnet the pool serves.', a: ['network address', 'wildcard (OSPF) or subnet mask (DHCP)', 'area', 'area number'], y: 'Interfaces not covered by a network statement do not run OSPF.', s: 'No output.', ctx: /^network\s+\d/ });
K('no network', { w: 'Removes an OSPF network statement (type it exactly as configured).', a: ['network', 'wildcard', 'area', 'area number'], y: 'Take a link out of the wrong area before adding it to the right one.', s: 'No output.' });
K('router ospf', { w: 'Enters OSPF configuration for a process.', a: ['the process ID (local number, e.g. 1)'], y: 'Network statements, passive interfaces and redistribution live here.', s: 'Prompt (config-router)#.' });
K('router-id', { w: 'Sets the OSPF router ID (a unique name in dotted form).', a: ['the ID'], y: 'Every router needs a unique ID.', s: 'A note to clear the process.' });
K('passive-interface', { w: 'Stops OSPF hellos on an interface (it still advertises its network). "default" makes every interface passive.', a: ['the interface or default'], y: 'Good on user VLANs; fatal on a link to another router.', s: 'No output.' });
K('no passive-interface', { w: 'Lets OSPF send hellos and form neighbors on this interface again.', a: ['the interface'], y: 'Needed on router-to-router links when passive-interface default is used.', s: 'An OSPF ADJCHG log: … LOADING to FULL.' });
K('ip ospf hello-interval|ip ospf dead-interval', { w: 'OSPF timers on an interface: hello every N seconds; neighbor declared dead after M seconds.', a: ['seconds'], y: 'Must be identical on both ends or the neighbor never forms.', s: 'No output.' });
K('no ip ospf hello-interval|no ip ospf dead-interval', { w: 'Returns the OSPF timers to the defaults (hello 10, dead 40).', y: 'Make both ends match again.', s: 'No output.' });
K('ip ospf cost', { w: 'The OSPF cost of the interface (lower = preferred).', a: ['the cost'], y: 'Steer traffic between equal paths.', s: 'No output.' });
K('redistribute static subnets|redistribute connected subnets', { w: 'Advertises static (or connected) routes into OSPF as external (E2) routes.', y: 'The hub\'s static branch routes reach the core this way.', s: 'No output; neighbors show O E2 routes.' });
K('default-information originate', { w: 'Advertises this router\'s default route into OSPF.', y: 'Other routers learn the way out.', s: 'No output; neighbors show O*E2 0.0.0.0/0.' });
K('no ip route', { w: 'Deletes a static route (type it with the same next hop).', a: ['destination network', 'mask', 'the next hop of the route to delete'], y: 'Remove a wrong route before adding the right one.', s: 'No output; the route leaves show ip route.' });
K('line vty', { w: 'Configures the virtual terminal lines (SSH/telnet sessions).', a: ['first line', 'last line (0 4 = five sessions)'], y: 'Management access rules live here.', s: 'Prompt (config-line)#.' });
K('line console', { w: 'Configures the physical console port.', a: ['line number (0)'], y: 'Password/timeout for local access.', s: 'Prompt (config-line)#.' });
K('transport input', { w: 'Which protocols may open a session on these lines.', a: ['ssh (encrypted), telnet (clear text), all or none'], y: 'ssh only: no passwords in clear text.', s: 'No output; telnet is refused afterwards.' });
K('access-class', { w: 'Applies an access list to the VTY lines: only permitted source addresses may connect.', a: ['the ACL', 'in'], y: 'Only admin networks may manage the device. Make sure YOUR address is permitted.', s: 'No output; others get "Connection refused".' });
K('login local|login', { w: 'Asks for a username/password from the local user list (login local) or the line password (login).', y: 'Every session must authenticate.', s: 'No output.', ctx: /^login(\s+local)?\s*($|[,;)])/ });
K('exec-timeout', { w: 'Idle time before a session is logged out.', a: ['minutes', 'seconds'], y: 'Forgotten sessions close themselves.', s: 'No output.' });
K('enable secret', { w: 'Sets the privileged-mode password, stored as a strong hash.', a: ['the new password'], y: 'Replaces the weak "enable password".', s: 'No output; show run shows enable secret 9 …' });
K('enable password|no enable password', { w: '"enable password" is the old, weakly stored privileged password; "no enable password" removes it.', y: 'Use enable secret instead and remove enable password.', s: 'No output.' });
K('service password-encryption', { w: 'Obscures clear-text passwords in the config (weak type 7 encoding).', y: 'Stops shoulder-surfing of show run, not real security.', s: 'Passwords show as 7 …' });
K('username', { w: 'Creates a local user for login local.', a: ['user name', 'privilege', 'level 15 = full admin', 'secret', 'password'], y: 'Personal admin accounts instead of a shared password.', s: 'No output.' });
K('snmp-server community', { w: 'Creates an SNMP community string (a password for monitoring tools): RO read-only, RW read-write.', a: ['the community string', 'RO or RW'], y: 'Never use public/private, never RW unless required.', s: 'No output.' });
K('no snmp-server community', { w: 'Deletes an SNMP community.', a: ['the community to remove'], y: 'Close a weak or write-capable community.', s: 'No output.' });
K('crypto key generate rsa', { w: 'Creates the RSA keys SSH needs.', a: ['modulus', 'key size, e.g. 2048'], y: 'No keys, no SSH.', s: '[OK] and SSH 2.0 enabled.' });
K('ip ssh version|ip domain-name|hostname|banner motd|ntp server|logging host|cdp run|lldp run', { w: 'Global device settings: SSH version, DNS domain, device name, login banner, time source, syslog server, neighbor discovery.', a: ['the value'], y: 'Standard settings every device should have.', s: 'No output.' });
K('encapsulation dot1q', { w: 'On a router sub-interface: which VLAN tag it handles (router-on-a-stick).', a: ['the VLAN number'], y: 'One physical link routes many VLANs.', s: 'No output.' });
K('ip ospf', { w: 'Enables OSPF directly on the interface.', a: ['process ID', 'area', 'area number'], y: 'Alternative to network statements.', s: 'No output.', ctx: /^ip ospf\s+\d/ });
K('telnet', { w: 'Opens a clear-text remote session (port 23).', a: ['the host'], y: 'Here only to TEST whether a device still accepts telnet; manage with ssh.', s: '"Connected" (bad) or "Could not open connection" (good after hardening).' });

/* ---------- GUI glossary: words in click paths ---------- */
const GL = [
  [/Network Level Authentication|\bNLA\b/i, 'NLA', 'the user must authenticate BEFORE a Remote Desktop session (and logon screen) is created. Stops attackers reaching the logon screen.'],
  [/\bScope\b(?! Options)/, 'Scope (firewall rule)', 'which remote IP addresses the rule applies to. "Any" = everyone; listing subnets limits who can connect.'],
  [/Scope Options|option 003|003 Router/i, 'Scope Options', 'settings DHCP hands to clients with the address: 003 = default gateway, 006 = DNS servers, 015 = DNS domain.'],
  [/Reservation/i, 'Reservation', 'a MAC address always gets the same IP from DHCP: stable like a static IP, but still managed centrally.'],
  [/Apply changes/i, 'Apply changes', 'firewall edits are only pending until applied; then they are live.'],
  [/Save configuration|Save config/i, 'Save configuration', 'stores the current config as a restore point; unsaved changes are lost on restore/reboot.'],
  [/\bApply\b(?! changes)/, 'Apply', 'saves the dialog\'s changes but keeps it open. OK = apply and close; Cancel = throw changes away.'],
  [/Port forward|\bNAT\b/i, 'NAT / port forward', 'sends traffic arriving on the public IP and port to an internal server. It publishes that server to the internet.'],
  [/\bWAN\b/, 'WAN', 'the internet side of the firewall. WAN rules control what may come IN from the internet.'],
  [/\bLAN\b/, 'LAN', 'the internal side. LAN rules control traffic between internal networks (e.g. branches to HQ).'],
  [/Usage location/i, 'Usage location', 'the country the user works in. Required before Microsoft 365 licences can be assigned.'],
  [/Full Access|Read and manage/i, 'Full Access', 'open and read the mailbox (it appears in Outlook with automapping).'],
  [/Send as/i, 'Send As', 'mail sent appears to come from the mailbox itself.'],
  [/Convert to shared/i, 'Shared mailbox', 'a mailbox without its own login or licence (up to 50 GB); people get access through permissions.'],
  [/Block sign-in/i, 'Block sign-in', 'the account cannot sign in to anything; existing sessions continue until revoked.'],
  [/Sign out of all sessions|Revoke/i, 'Revoke sessions', 'forces every app and device to sign in again.'],
  [/re-register MFA|Authentication methods/i, 'Authentication methods', 'the phones/apps that prove it is really the user (MFA). Remove lost or unknown ones.'],
  [/Elastic IP/i, 'Elastic IP', 'a static public IPv4 you own; it stays the same across stop/start.'],
  [/Security group/i, 'Security group', 'the instance\'s firewall: inbound rules allow port + source. Anything not allowed is silently dropped.'],
  [/Route table/i, 'Route table', 'decides where a subnet\'s traffic goes: local, internet gateway (igw-) or NAT gateway (nat-).'],
  [/Snapshot/i, 'Snapshot', 'a point-in-time backup of a disk (EBS volume) that you can restore from.'],
  [/Instance state/i, 'Instance state', 'running / stopped / terminated. Stop keeps the disk; terminate deletes the instance.'],
  [/status check|checks passed/i, 'Status checks', 'System = AWS hardware/network, Instance = the OS is reachable. Both must pass.'],
  [/Data source|Prometheus/i, 'Data source', 'where Grafana gets numbers from (Prometheus collects them from exporters on each server).'],
  [/Contact point/i, 'Contact point', 'where Grafana sends alert notifications (email address, chat).'],
  [/Alert rule/i, 'Alert rule', 'a query + condition (e.g. disk > 90% for 5m) that fires a notification.'],
  [/Startup type/i, 'Startup type', 'Automatic = starts at every boot; Manual = only when asked; Disabled = never.'],
  [/Member Of/i, 'Member Of', 'the groups this account is in. Access is granted through groups.'],
  [/Remote Desktop Users/i, 'Remote Desktop Users', 'local group whose members may log on with RDP.'],
  [/\bOU\b|Organizational Unit/i, 'OU', 'a folder in Active Directory; Group Policies are linked to OUs.'],
  [/Passphrase/i, 'Passphrase', 'the Wi-Fi password (WPA2/WPA3 key).'],
  [/channel/i, 'Wi-Fi channel', 'the radio frequency; in 2.4 GHz only 1, 6 and 11 do not overlap.'],
  [/Printing preferences/i, 'Printing preferences', 'per-printer defaults such as paper size.'],
  [/Ports tab|TCP\/IP port/i, 'Printer port', 'where Windows sends the print data: for network printers, the printer\'s IP.'],
  [/Routes pushed|push "route|pushed/i, 'Pushed routes', 'networks the VPN server tells the client to send through the tunnel.'],
  [/CRL|revocation list/i, 'CRL', 'Certificate Revocation List: certificates the VPN server must refuse.'],
  [/\bVLAN\b/, 'VLAN', 'a separate layer 2 network on the same switches. Each VLAN is its own subnet; devices only talk to other VLANs through a router or layer 3 switch.'],
  [/\btrunk\b/i, 'Trunk', 'a link that carries many VLANs, each frame tagged with its VLAN (802.1Q). Only VLANs in the allowed list cross it.'],
  [/\bSVI\b|interface vlan/i, 'SVI (interface vlan)', 'the layer 3 interface of a VLAN on a switch: the VLAN\'s gateway on the core, or the switch\'s management address.'],
  [/default route|default gateway|0\.0\.0\.0 0\.0\.0\.0/i, 'Default route', 'where traffic goes when no more specific route matches (0.0.0.0/0). A higher distance makes a floating backup route.'],
  [/err-disabled|port security|port-security/i, 'err-disabled / port security', 'the switch shut the port itself after a violation (too many or unknown MACs, BPDU on an edge port). Fix the cause, then shutdown / no shutdown.'],
  [/\bduplex\b/i, 'Speed / duplex', 'both ends of a link must agree. Forced on one side + auto on the other = the auto side falls back to half duplex: errors and slowness.'],
  [/\bOSPF\b|passive-interface/, 'OSPF', 'a routing protocol: routers form neighbors (same subnet, area and timers, not passive) and exchange routes. No neighbor = no learned routes.'],
  [/overload|\bPAT\b|ip nat/i, 'NAT overload (PAT)', 'many inside (private) addresses share the outside interface\'s public address, told apart by port numbers.'],
  [/spanning tree|spanning-tree|BPDU|broadcast storm/i, 'Spanning tree / BPDU', 'switches exchange BPDUs to find loops and block a port. BPDU guard shuts an edge port that hears a switch; BPDU filter makes STP blind.'],
  [/voice vlan/i, 'Voice VLAN', 'the VLAN an IP phone uses on a shared desk port; the PC behind the phone stays in the access (data) VLAN.'],
  [/helper-address|DHCP relay/i, 'DHCP relay', 'DHCP requests are broadcasts that stay inside the VLAN. ip helper-address on the VLAN\'s gateway forwards them to the DHCP server. No answer = 169.254.x.x.'],
  [/write memory|startup-config|running-config/i, 'Running vs startup config', 'changes go live in the running config; write memory copies them to the startup config, which is what the device loads after a reboot.'],
  [/access-class|\bvty\b/i, 'VTY lines', 'the remote management sessions (SSH/telnet). transport input chooses the protocols, access-class limits who may connect.'],
  [/wildcard|0\.0\.0\.255/i, 'Wildcard mask', 'the inverse of a subnet mask used in ACLs and OSPF: 0 bits must match, 1 bits can be anything (0.0.0.255 = a whole /24).'],
  [/excluded-address|dhcp pool|default-router/i, 'Router DHCP pool', 'the router hands out addresses from the pool network, skipping excluded ranges, with default-router and dns-server as options.'],
  [/static route|ip route|next hop/i, 'Static route', 'a fixed instruction: to reach network X, send to next hop Y. A wrong next hop silently misdelivers the traffic.']
];

function keyAt(s) { // longest dictionary key at the start of s
  const low = s.toLowerCase(); let best = null;
  for (const k of Object.keys(D)) if (low.startsWith(k) && /^($|[\s,;).])/.test(low.slice(k.length)) && (!best || k.length > best.length)) {
    if (D[k].ctx && !D[k].ctx.test(s)) continue;
    if (!k.includes('-') || /^[a-z]/.test(k) && !/^[a-z]+-[a-z]+$/.test(k)) { if (s.slice(0, k.length) !== s.slice(0, k.length).toLowerCase()) continue; } // linux/cli commands are written in lower case
    best = k;
  }
  if (!best && /^sudo\s+/.test(s) && keyAt(s.replace(/^sudo\s+/, ''))) return 'sudo';
  return best;
}
/* split a code fragment into separate commands at ' then ', ';', ', ' or ' and ' when a command follows (not inside quotes, @{ } or ( )) */
const TAIL = /(\s+(and|then)\s+(ask|test|check|add|change|generate|look|find|note|confirm|tell|watch|see)\b|,\s+(then\s+)?(ask|check|test|exit,)\b|\s+(to reach|on them|in PowerShell|from the PC|fails\b|works\b|with:|with these lines|uses the|asks DNS|on HQ-|to find|shows|gives|should|and check)\b|\s+or\s+net use|\s+with$).*$/;
function clean(x) { x = x.split('\n')[0].replace(TAIL, '').trim().replace(/[.,:]+$/, '').trim(); while (/\)$/.test(x) && (x.match(/\(/g) || []).length < (x.match(/\)/g) || []).length) x = x.slice(0, -1).trim(); return x; }
function splitCmds(code) { code = code.split('\n')[0];
  const out = []; let cur = '', depth = 0, q = null;
  const at = i => code.slice(i);
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '{' || ch === '(') depth++; if ((ch === '}' || ch === ')') && depth > 0) depth--;
    if (!depth) {
      const m = /^(,?\s+then\s+|;\s*|,\s+|\s+and\s+|\s+or\s+)/.exec(at(i));
      if (m) { const nxt = at(i + m[0].length); if (keyAt(nxt) || /then|;/.test(m[0]) && keyAt(nxt)) { out.push(cur); cur = ''; i += m[0].length - 1; continue; } }
    }
    cur += ch;
  }
  out.push(cur);
  return out.map(clean).filter(x => keyAt(x));
}
function psBlock(h) { // text inside "(PowerShell: ...)" with balanced brackets
  const i = h.search(/\(PowerShell[^:]{0,30}:\s*/i); if (i < 0) return null;
  const start = h.indexOf(':', i) + 1; let d = 1, q = null, j = start;
  for (; j < h.length; j++) { const ch = h[j]; if (q) { if (ch === q) q = null; continue; } if (ch === '"' || ch === "'") q = ch; else if (ch === '(') d++; else if (ch === ')') { d--; if (!d) break; } }
  return { all: h.slice(i, j + 1), code: h.slice(start, j).trim() };
}
function extract(h) {
  const cmds = [];
  const ps = psBlock(h); let gui = h;
  if (ps) { cmds.push(...splitCmds(ps.code)); gui = h.replace(ps.all, ''); }
  /* commands written in the sentence itself */
  const re = /(^|[:(;,]\s*|\b(?:then|run|type|with|and|or|use|PowerShell:?)\s+)(?=\S)/g; let m;
  while ((m = re.exec(gui))) {
    const tail = gui.slice(m.index + m[0].length); const k = keyAt(tail);
    if (!k) { if (m[0] === '') re.lastIndex++; continue; }
    let seg = tail; const stop = /(\.\s+(?=[A-Z])|\s\((?!["'])|\.$|\?\s|\?$|:\s|\s+—\s|\s+(?:to|on|in) (?:the|a|check|see)\b)/.exec(seg); if (stop) seg = seg.slice(0, stop.index);
    const base = m.index + m[0].length; let far = base;
    splitCmds(seg).forEach(c => { const at = gui.indexOf(c, base); if (at >= 0) far = Math.max(far, at + c.length); if (!cmds.includes(c)) cmds.push(c); });
    re.lastIndex = Math.max(far, base + 1);
  }
  return { cmds: cmds.slice(0, 14), gui };
}
function words(c) { const out = []; let cur = '', q = null; for (const ch of c) { if (q) { cur += ch; if (ch === q) q = null; } else if (ch === '"' || ch === "'") { q = ch; cur += ch; } else if (/\s/.test(ch)) { if (cur) out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; }
function explainCmd(c) {
  let sudo = false; let cmd = c; if (/^sudo\s+/i.test(cmd)) { sudo = true; cmd = cmd.replace(/^sudo\s+/i, ''); }
  const k = keyAt(cmd) || 'sudo'; const e = D[k] || {}; const w = words(cmd); const kw = k.split(' ').length;
  const parts = [];
  if (sudo) parts.push(['sudo', 'run as root (administrator)']);
  parts.push([w.slice(0, kw).join(' '), e.w || '']);
  let pos = 0; const rest = w.slice(kw);
  if (e.aws) { // aws <service> <verb> --flags
    if (rest[0]) parts.push([rest[0], 'the AWS service (ec2 = virtual servers and networking)']);
    if (rest[1]) parts.push([rest[1], AWSV[rest[1]] || 'the action to perform']);
    for (let i = 2; i < rest.length; i++) { const f = rest[i]; if (/^--/.test(f)) { const v = rest[i + 1] && !/^--/.test(rest[i + 1]) ? rest[++i] : ''; parts.push([f + (v ? ' ' + v : ''), (AWSP[f] || 'option') + (v ? '' : '')]); } }
  } else for (let i = 0; i < rest.length; i++) {
    const t = rest[i];
    if (rest[i - 1] === '|' && keyAt(rest.slice(i).join(' '))) { const k2 = keyAt(rest.slice(i).join(' ')); const n2 = k2.split(' ').length; parts.push([rest.slice(i, i + n2).join(' '), D[k2].w]); i += n2 - 1; pos = 0; continue; }
    if (/^[|>]{1,2}$/.test(t)) { parts.push([t, t === '|' ? 'pipe: send the output of the left command into the next one' : t === '>>' ? 'append the output to a file' : 'write the output to a file (overwrites)']); continue; }
    if (/^-{1,2}[A-Za-z]/.test(t) && !/^-\d/.test(t)) {
      const fl = t.replace(/:.*$/, '').toLowerCase(); const name = fl.replace(/^-+/, '');
      const inline = /:/.test(t) ? t.split(':').slice(1).join(':') : '';
      const takes = !inline && rest[i + 1] !== undefined && !/^-{1,2}[A-Za-z]/.test(rest[i + 1]) && !(e.p && e.p[fl] && /^(-[a-z]+|\/[a-z]+)$/.test(fl) && fl.length <= 3 && !/^-(n|i|c|p|s|g|u|m|ag)$/.test(fl));
      const v = takes ? rest[++i] : inline;
      parts.push([t.replace(/:.*$/, '') + (v ? ' ' + v : inline ? ':' + inline : ''), (e.p && (e.p[fl] || e.p[fl.replace(/^-+/, '-')])) || PS[name] || (v ? 'parameter ' + t + ' set to ' + v : 'switch ' + t)]);
      continue;
    }
    if (/^\/[a-z?]+:?/i.test(t) && e.p) { const f = Object.keys(e.p).find(x => t.toLowerCase().startsWith(x)); parts.push([t, f ? e.p[f] : 'option']); continue; }
    parts.push([t, (e.a && e.a[pos]) || (pos === 0 ? 'the target / argument' : 'argument')]); pos++;
  }
  return { k, e, parts };
}
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
function why(h, c) { const i = h.indexOf(c.split(' ')[0]); let pre = (i > 0 ? h.slice(0, i) : '').replace(/\(PowerShell[^]*$/i, ''); pre = pre.split(/:\s|\s>\s|\s›\s|\s\(/)[0].replace(/[:(,]\s*$/, '').trim(); return pre.length > 8 && !/^(then|and|or|run)$/i.test(pre) ? pre : ''; }
function guiSteps(g) {
  const sent = g.split(/(?<=[.?!])\s+(?=[A-Z])/).find(x => /\s(>|›)\s/.test(x)); if (!sent) return [];
  const parts = sent.split(/\s(?:>|›)\s/);
  let first = parts[0].split(/[,(:;]\s*|\b(?:open|Open|go to|browse|in|In|then)\s+/).pop().trim();
  const words = first.split(/\s+/); if (words.length > 6) first = words.slice(-6).join(' ');
  const last = parts[parts.length - 1].split(/[,.;()]|\s(?:and|then|to|so|for|if)\s|:\s/)[0].trim();
  const out = [first].concat(parts.slice(1, -1).map(x => x.trim()), parts.length > 1 ? [last] : []).map(x => x.replace(/[.:]$/, '')).filter(Boolean);
  return out.length > 1 ? out.slice(0, 9) : [];
}
/* HTML for one hint: the explanation block */
function html(h) {
  const { cmds, gui } = extract(h);
  const steps = guiSteps(gui);
  const terms = GL.filter(([re]) => re.test(h)).slice(0, 4);
  if (!cmds.length && !steps.length && !terms.length) return '';
  let o = '<details class="explain"><summary>Explain this step</summary>';
  if (steps.length > 1) o += '<div class="xgui"><b>In the window</b><ol>' + steps.map((s, i) => '<li>' + (i === 0 ? 'Open <b>' + esc(s) + '</b>' : 'then <b>' + esc(s) + '</b>') + '</li>').join('') + '</ol></div>';
  cmds.forEach(c => {
    const x = explainCmd(c); const y = why(h, c);
    o += '<div class="xcmd"><code>' + esc(c) + '</code>' +
      '<p><b>What it does:</b> ' + esc(x.e.w || '') + '</p>' +
      '<table class="xparts">' + x.parts.map(([p, m]) => '<tr><td><code>' + esc(p) + '</code></td><td>' + esc(m) + '</td></tr>').join('') + '</table>' +
      '<p><b>Why here:</b> ' + esc(y || x.e.y || '') + (y && x.e.y ? ' <span class="small">(' + esc(x.e.y) + ')</span>' : '') + '</p>' +
      (x.e.s ? '<p><b>What you should see:</b> ' + esc(x.e.s) + '</p>' : '') + '</div>';
  });
  if (terms.length) o += '<div class="xterms"><b>Settings in this step</b><ul>' + terms.map(([, n, m]) => '<li><b>' + esc(n) + '</b>: ' + esc(m) + '</li>').join('') + '</ul></div>';
  return o + '</details>';
}
window.EXPLAIN = { html, extract, explainCmd, D };
})();
