# rackroom — datacenter operations simulator

**[Play it in your browser](https://rakhandhiyafa.github.io/rackroom/)**. Free, no account needed, nothing to install.

[![The RackRoom landing page, with a server you can repair right there](docs/screenshots/landing.png)](https://rakhandhiyafa.github.io/rackroom/)

A browser game where you play the night-shift **SysAdmin / Network Engineer / Security Engineer / DevOps** in a server room. You get a real-feeling terminal, a rack of devices that react to what you configure, and thirty-four labs whose objectives can only be completed by typing the commands you'd actually use on production gear.

Nothing is point-and-click. If you want nginx up, you type `sudo systemctl start nginx`. If you want a trunk port, you climb into `config-if` mode and type `switchport mode trunk` — and it will reject you until you've set the encapsulation, exactly like IOS does.

- **Zero build, zero dependencies.** Plain static files. Open `index.html` (landing page) or `play.html` (the game), or drop the folder on any static host.
- **Two command interpreters**: a Linux shell (Ubuntu-flavoured) and a Cisco IOS-style CLI for routers *and* L2 switches.
- **Stateful world**: virtual filesystem, interfaces and routes, services, `ufw` and a full `iptables` chain model, Docker images/containers, VLAN databases, static routing across multiple routers.
- **Real failure modes**: privilege gating (`sudo`), operation ordering, lock-out warnings, config-not-applied-until-restart.
- **A shell that behaves like one**: pipes, redirects, globs, variables, `$(...)`, `if`/`for`/`while`, plus "did you mean" for typos.
- **Four series of labs**: SysAdmin, NetEng, Security and DevOps, each building up step by step and ending in a **final exam** with symptoms only and no hints.
- **Monitoring**: a node exporter, Prometheus targets, PromQL with `rate()`, a Grafana dashboard drawn from live results, alert rules, and Alertmanager routing and silences.
- **Git, Kubernetes and Terraform** labs on top of Docker, Compose and CI.
- **Live topology**: links change colour with device state, and a packet travels the path when you `ping`.
- **Pager duty** (timed random incidents) and a **sandbox** with nothing to grade.
- **English and Bahasa Indonesia**, switchable at any time.
- **Everything persists** in `localStorage`: progress, and the servers themselves. Reload in the middle of a lab and the files, services, routes and console are still there. XP, ranks, career tracks, a certificate, replayable labs, and a backup file to move progress to another device.
- **Works offline**: on an HTTPS site the game can be installed and starts without a connection after the first visit.

---

## Screenshots

**A lab.** The briefing and objectives on the left, a terminal that answers like the real tool, and the devices reacting on the right.

![A networking lab: an access list typed on a Cisco-style router, then tested from a guest PC](docs/screenshots/lab.png)

**Monitoring.** The dashboard is drawn from live PromQL results, so it is wrong until your queries are right.

![The dashboard lab, with three Grafana panels showing requests, failures and CPU](docs/screenshots/dashboard.png)

| The lab map | The certificate | On a phone |
|---|---|---|
| ![Four tracks of labs, each ending in a final exam](docs/screenshots/labs.png) | ![A certificate with one ring segment for every finished lab](docs/screenshots/certificate.png) | ![A lab on a narrow screen, with tabs for mission, terminal and rack](docs/screenshots/mobile.png) |

---

## Table of contents

- [The labs](#the-labs)
- [Quick start](#quick-start)
- [Deploying](#deploying)
- [How to play](#how-to-play)
- [Command reference](#command-reference)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Adding your own lab](#adding-your-own-lab)
- [Adding or extending commands](#adding-or-extending-commands)
- [Deliberate realism (things that will "break" on purpose)](#deliberate-realism)
- [Progress, XP and ranks](#progress-xp-and-ranks)
- [Limitations and roadmap](#limitations-and-roadmap)
- [Browser support](#browser-support)
- [Contributing](#contributing)
- [License](#license)

---

## The labs

Each track is a series, and *Next lab* follows it. The labs stay independent: each one starts from a known state, so you can also play them in any order or replay any of them.

| Track | Step | Lab | What you actually do |
|---|---|---|---|
| SysAdmin | 1 | First shift: orientation | `pwd`, `ls`, `whoami`, `ip a`: look around a box you do not know |
| SysAdmin | 2 | Bring the server onto the network | `ip addr add`, `ip link set up`, `ip route add default`, `ping` the gateway |
| SysAdmin | 3 | Who can read this file? | `ls -la`, `chown`, `chmod`, then prove it with `sudo -u www-data` |
| SysAdmin | 4 | One joins, one leaves | `groupadd`, `useradd`, a one-command sudo rule checked by `visudo`, lock a leaver |
| SysAdmin | 5 | A service that survives | Repair a systemd unit, `daemon-reload`, `enable --now`, crash it and see it return |
| SysAdmin | 6 | Disk full at 3 a.m. | `df`, `du` / `find`, free a log that a process still holds open, write a logrotate policy |
| SysAdmin | 7 | A backup you have restored | `tar`, a cron schedule, a restore drill, `diff -r` |
| SysAdmin | 8 | Why is it so slow? | `uptime`, `ps --sort`, `pkill`, and the cron job behind it |
| NetEng | 1 | Configure the core router | Cisco IOS from `enable` to `write memory` |
| NetEng | 2 | Static routes between two sites | Two routers, one `ip route` on each side |
| NetEng | 3 | VLANs & trunking on a switch | VLANs, access ports, an 802.1Q trunk |
| NetEng | 4 | Routing between VLANs | Router-on-a-stick: subinterfaces with `encapsulation dot1q` |
| NetEng | 5 | Guests see the website, nothing else | An extended ACL, tested for what must work and what must fail |
| NetEng | 6 | Addresses in, internet out | A DHCP pool, a lease, NAT overload, the translation table |
| NetEng | 7 | Let the routers talk: OSPF | Three routers in area 0, then shut a link and watch the detour |
| NetEng | 8 | Three faults, one ping | Troubleshoot an access port, a trunk and a gateway |
| Security | 1 | Lock it down | `ufw` 22 & 80, disable root login, restart sshd |
| Security | 2 | Firewall by hand: iptables | Build the INPUT chain in order, then `-P INPUT DROP` |
| Security | 3 | Keys instead of passwords | `ssh-keygen`, `ssh-copy-id`, then turn password logins off |
| Security | 4 | Encrypt it: HTTPS for nginx | `openssl req -x509`, two server blocks, `nginx -t`, a 301 redirect |
| Security | 5 | Ban the bots automatically | A fail2ban jail that spares the office network |
| Security | 6 | Incident: SSH brute force | Read `auth.log`, block the attacker, verify |
| Security | 7 | Breach forensics | Follow the evidence through four sources, then contain |
| Security | 8 | Eradicate the breach | Remove the backdoor and rogue account, lock the stolen one, prove it |
| DevOps | 1 | Deploy the web service | `apt install nginx`, `systemctl`, verify with `curl` |
| DevOps | 2 | Containerize & ship with CI | Test, `docker build`, `run`, `curl`, `tag` + `push` |
| DevOps | 3 | Two containers, one file | `docker compose`: read the logs, fix the service name, add a volume |
| DevOps | 4 | Fix a red pipeline | Reproduce the failing test, branch, fix, push, go green |
| DevOps | 5 | Roll out, break, roll back | `kubectl apply`, `scale`, a bad image, `rollout undo` |
| DevOps | 6 | Infrastructure as code | `terraform init`, `plan`, `apply`, prove there is no drift |
| DevOps | 7 | See it before your users do | Node exporter, a Prometheus target, a firewall rule for one source, `up` |
| DevOps | 8 | A dashboard that tells the truth | Connect Grafana, turn counters into `rate()`, find the failing page |
| DevOps | 9 | An alert worth waking up for | An alert rule, a fire drill, *pending* to *firing* and back |
| DevOps | 10 | Wake the right person | Alertmanager: route pages, `amtool`, a drill, a narrow silence |

Each track ends with a **final exam**: several faults at once, symptoms instead of a briefing, no hints and no XP, against the clock. The certificate needs every lab of a track and its exam.

Every objective has a three-step hint (`hint` in the terminal, or *Hint* in the panel): a nudge, then the command to use, then the full answer. Revealing the full answer drops that objective from 25 to 15 XP.

---

## Quick start

There is no build step.

```bash
git clone https://github.com/<you>/rackroom.git
cd rackroom
# any static server works; pick one:
python3 -m http.server 8080        # then open http://localhost:8080
# or
npx serve .
```

You can also just double-click `index.html`, or `play.html` to go straight to the game. (The Google Fonts `<link>` needs internet. From a double-clicked file without a connection, the page falls back to your system fonts and everything still works.)

---

## Deploying

The site is static files, so it runs on anything that serves files.

### GitHub Pages (recommended — one-time setup, then automatic)

Step by step in Indonesian, with fixes for common errors: [docs/DEPLOY.md](docs/DEPLOY.md).

A workflow is included at `.github/workflows/deploy-pages.yml`. It runs the tests first and stops if one fails. Then it publishes only `index.html`, `play.html`, `privacy.html`, `admin.html`, `sw.js`, `manifest.webmanifest`, `css/`, `js/` and `img/` (a new top-level folder has to be added to its *Collect the site* step), and adds the link preview with the address of your site.

1. Push this repo to GitHub with `main` as the default branch.
2. In the repo: **Settings → Pages → Build and deployment → Source: "GitHub Actions"**.
3. Push to `main` (or run the workflow manually from the **Actions** tab).

Your site will be live at `https://<you>.github.io/rackroom/`. Every subsequent push to `main` redeploys.

*Alternative without Actions:* **Settings → Pages → Source: "Deploy from a branch"**, branch `main`, folder `/ (root)`.

### Netlify / Vercel / Cloudflare Pages

Import the repo. Build command: *(none)*. Publish / output directory: `.` (the repo root). That's it.

### Anything else

Copy `index.html`, `play.html`, `sw.js`, `manifest.webmanifest`, `css/`, `js/`, and `img/` to the web root of any HTTP server (nginx, Apache, S3 + CloudFront, a Raspberry Pi…). All paths are relative, so it works from a sub-directory too.

---

## How to play

The screen has three columns:

| Left — Mission | Center — Terminal | Right — Rack |
|---|---|---|
| Briefing, objectives with progress bar and hints, *Restart lab* / *Next lab* | The console, and the summary at the end of a lab. | A live topology, then the devices in the lab, with status LEDs and chips (interface/IP, nginx, firewall, docker, VLANs, trunks, saved config…) that update as you configure things. In multi-device labs, click a device to switch console to it. |

**Labs** in the header opens the map: four career tracks (SysAdmin, NetEng, Security, DevOps) with a level each. Finishing a whole track unlocks the certificate. Leaving a lab parks it, and coming back resumes where you stopped, even after a reload.

**Pager duty** gives you three random incidents out of eleven, a 240-second SLA each, and a shift report at the end. It pays score, not XP. **Sandbox** is one Linux server, two routers and a switch with nothing graded.

On narrow screens (phones) the columns become tabs, and a row of keys (Tab, arrows, ^C, pipe and so on) sits under the terminal.

**Terminal controls**

| Key / command | Does |
|---|---|
| `Enter` | run the command |
| `↑` / `↓` | command history |
| `Tab` | complete commands, subcommands and paths. On an empty line, after `Esc`, or with `Shift` it moves focus instead |
| `Ctrl+L` or `clear` | clear the screen |
| `Ctrl+C` | cancel the current line |
| `help` | list available commands (context-aware on IOS: `?` also works) |
| `hint` | print the next hint step for the first open objective |
| `objectives` | reprint the objective checklist |
| `mission` | reprint the briefing |
| `connect <device>` | switch console in multi-device labs (e.g. `connect R2`) |

**The nano editor** opens as a real overlay when you run `nano <file>`. `Ctrl+O` writes, `Ctrl+X` exits (and asks first if there are unsaved changes), `Ctrl+K` cuts a line (there are also *save* / *exit* buttons in the bar for touch devices). Writing a file under `/etc` without `sudo nano` fails with *Permission denied*, like it should.

**Progress** — objectives tick off live as state changes. When all objectives in a lab are met you get a summary (time, commands, hints, XP, what you practised, a copyable transcript) and *Next lab* lights up. *Reset progress* at the bottom of the lab map wipes everything (it asks first).

---

## Command reference

Everything below is implemented and behaves (output format, error messages, privilege rules) as closely to the real tool as the lab scope needs. Unknown commands get `command not found`.

### Linux shell (`ops@web-01:~$`)

| Area | Commands |
|---|---|
| Chaining | `a \| b`, `a && b`, `a \|\| b`, `a ; b`, `>`, `>>`, `2>`, `2>&1`, `/dev/null`, `*` globs, `!!`, `$VAR`, `${VAR:-x}`, `$(cmd)`, `$((1+2))`, `{a,b}`, `if`, `for`, `while`, `&&` with `[ … ]`, `alias` |
| Text tools | `grep [-i -v -n -c -E -r]`, `awk`, `sed [-n] [-i]`, `sort`, `uniq -c`, `cut`, `tr`, `wc`, `head`, `tail`, `tee`, `xargs`, `seq`, `printf` (the common forms of each) |
| Navigation / files | `ls [-la] [path]`, `cd`, `pwd`, `cat` (`less`, `more`), `head`/`tail [-n N]`, `grep [-i] [-c] PATTERN FILE`, `nano`/`vi`/`vim`, `mkdir`, `touch`, `rm`, `cp`, `mv`, `stat`, `chmod` (octal and symbolic), `chown [-R] user:group`, `tar -c\|-t\|-x`, `diff [-r]` |
| System info | `whoami`, `id`, `hostname`, `uname [-a]`, `ps [aux]`, `df [-h]`, `du`, `find`, `journalctl [-u unit] [-n N]`, `free`, `date`, `uptime`, `top`, `ps aux --sort=-%cpu`, `kill`, `pkill`, `pgrep`, `sleep` (moves the lab clock), `history`, `man <cmd>` |
| Networking | `ip a` / `ip addr add <ip>/<cidr> dev <if>`, `ip link set <if> up\|down`, `ip route` / `ip route add default via <gw>`, `ifconfig`, `ping [-c N] <ip>`, `ss -tn` / `netstat`, `curl [-I] [-k] [-L] [--cacert f] <url>`, `wget`, `nc -zv host port`, `traceroute`, `dig`, `nslookup`, `host`, `lsof -i`, `tcpdump`, `dhclient`, `ssh`, `ssh-keygen`, `ssh-copy-id` |
| Services | `systemctl start\|stop\|restart\|enable\|disable\|status\|is-active <unit>`, `service <name> <action>`, unit files in `/etc/systemd/system`, `systemctl daemon-reload\|enable --now\|cat\|kill`, cron files in `/etc/cron.d`, `nginx -t` |
| Firewall | `ufw allow\|deny <port>[/proto]`, `ufw allow ssh\|http\|https`, `ufw deny from <ip>`, `ufw enable\|disable\|status\|reset\|delete`, **`iptables`** `-A\|-I <chain> … -j <target>`, `-D`, `-P <chain> ACCEPT\|DROP`, `-F`, `-L [-n] [-v]`, `-S` (matchers: `-i`, `-p`, `--dport`, `-s`, `-m conntrack --ctstate` / `-m state --state`) |
| Packages | `apt update`, `apt install <pkg>` (`apt-get` too) |
| Security | `openssl req -x509`, `openssl x509`, `fail2ban-client status\|set` |
| Monitoring | `promtool check config\|check rules\|query instant`, `amtool check-config\|config routes test\|alert query\|silence add\|query\|expire`, `curl :9100/metrics`, `curl :9090/api/v1/…` (PromQL: selectors, `rate` and other range functions, `offset`, arithmetic, `and`/`or`/`unless`, aggregation with `by`/`without`) |
| Containers / CI | `docker compose up\|ps\|logs\|down\|config\|restart`, `docker build -t name:tag <ctx>`, `docker run [-d] [-p host:cont] [--name n] <image>`, `docker ps [-a]`, `docker images`, `docker logs`, `docker tag`, `docker push`, `docker pull`, `docker stop\|start\|rm\|rmi\|exec\|version\|info`; `./run-ci.sh`, `bash <script>`, `make test` |
| Accounts | `useradd`, `userdel`, `usermod`, `passwd`, `groupadd`, `gpasswd`, `visudo -c`, `sudo -u <user>` |
| Git | `git status\|diff\|log\|show\|branch\|checkout\|switch\|add\|commit\|push`, `pytest` |
| Kubernetes | `kubectl get\|describe\|apply\|scale\|set image\|rollout\|logs` |
| Terraform | `terraform init\|plan\|apply\|validate\|show\|destroy` |
| Privilege | `sudo <command>` — required for anything that changes system state (interfaces, routes, services, firewall, packages, writing under `/etc`) |

### Cisco IOS — router (`R1>` → `R1#` → `R1(config)#` → `R1(config-if)#`)

| Mode | Commands |
|---|---|
| user EXEC | `enable`, `show …`, `ping <ip>` |
| privileged EXEC | `configure terminal` (`conf t`), `write memory` (`wr`), `copy running-config startup-config`, `disable`, `exit`, `reload`, `ping`, `connect <device>` |
| global config | `hostname <name>`, `interface <if>`, `ip route <net> <mask> <next-hop>`, `no ip route …`, `exit`, `end` |
| interface config | `ip address <ip> <mask>`, `no ip address`, `shutdown` / `no shutdown`, `description <text>`, `ip access-group <acl> in\|out`, `ip nat inside\|outside`, subinterfaces with `encapsulation dot1q <vlan>`, `exit`, `end` |
| services | `router ospf <id>` (`network … area`, `passive-interface`), `access-list`, `ip access-list extended\|standard`, `ip dhcp pool`, `ip dhcp excluded-address`, `ip nat inside source list … overload` |
| show | `show ip ospf neighbor`, `show access-lists`, `show ip nat translations`, `show ip dhcp binding`, `show cdp neighbors`, `show running-config`, `show startup-config`, `show ip interface brief`, `show ip route [static\|connected]`, `show interfaces`, `show version`, `show clock` |

### Cisco IOS — switch (`SW1(config-vlan)#`, L2 switchports)

| Mode | Commands |
|---|---|
| global config | `vlan <id>` (enters config-vlan; creates the VLAN), `interface <if>` |
| vlan config | `name <name>`, `vlan <id>`, `exit`, `end` |
| interface config | `switchport mode access\|trunk`, `switchport access vlan <id>`, `switchport trunk encapsulation dot1q`, `switchport trunk allowed vlan <list>`, `switchport trunk native vlan <id>`, `shutdown` / `no shutdown`, `description` |
| show | `show vlan brief`, `show interfaces trunk`, `show interfaces status`, `show running-config` |

IOS **abbreviations** work everywhere: `en`, `conf t`, `int gi0/0`, `int fa0/1`, `no shut`, `sh ip int br`, `sw mo acc`, `sw acc vl 10`, `wr`. Interface names accept `gi0/0`, `gig0/0`, `GigabitEthernet 0/0`, `fa0/1`, `FastEthernet0/1`, etc.

---

## Project structure

```
rackroom/
├── index.html              # landing page (English text; Indonesian in js/landing.js)
├── play.html               # the game: page shell and dialogs
├── sw.js                   # service worker: keeps the site working offline
├── manifest.webmanifest    # name and icons for "install app"
├── img/                    # landing page images, icons, link preview
├── css/tokens.css          # colours and fonts shared by both pages
├── css/landing.css         # landing page layout
├── css/landing-motion.css  # landing page movement, cable, server room
├── css/style.css           # game styling, responsive rules
├── css/motion.css          # game movement, tablet, short and wide screens
├── js/
│   ├── app.js              # world, devices, interpreters, first 11 labs, lab engine
│   ├── shell.js            # pipes, redirects, text tools, disk, accounts
│   ├── i18n.js             # all English and Indonesian copy
│   ├── labs-extra.js       # git, kubectl, terraform and five more labs
│   ├── ops.js              # permissions, processes, systemd, tar, TLS, ssh, fail2ban, compose, Prometheus
│   ├── net.js              # packet simulator: VLANs, subinterfaces, OSPF, ACL, NAT, DHCP
│   ├── labs-series.js      # sixteen more labs, and the order of all labs
│   ├── i18n-series.js      # their English and Indonesian copy
│   ├── promql.js           # metrics over time and PromQL
│   ├── monitor.js          # Grafana, Alertmanager and their two labs
│   ├── tools.js            # variables, test, xargs, dig, crontab and other small tools
│   ├── exams.js            # the four final exams
│   ├── persist.js          # saves and restores the servers
│   ├── backup.js           # export and import of progress, practice suggestions
│   ├── offline.js          # starts sw.js on the published site
│   ├── embed.js            # answers the landing page's terminal (play.html#embed)
│   ├── landing.js          # landing page: texts, language, progress lamps
│   ├── landing-console.js  # landing page: the terminal
│   ├── landing-motion.js   # landing page: scrolling, cable, server room
│   ├── landing-demo.js     # console scenes recorded from the game (generated)
│   ├── topology.js         # the live network map
│   ├── ui.js               # panels, lab map, summary, dialogs, on-screen keys
│   ├── motion.js           # in-game effects for what a command changed
│   ├── config.js           # accounts: address and publishable key (empty = no accounts)
│   ├── cloud.js            # sign-in (OAuth with PKCE) and calls to Supabase
│   ├── account.js          # account dialog, progress sync, lab counting
│   ├── profile.js          # profile circle on the landing page: stats, sign-in, admin link
│   ├── admin.js, privacy.js, page-lang.js  # admin.html and privacy.html
│   ├── certificate.js      # draws the certificate (game and landing page)
│   └── modes.js            # pager duty, sandbox, certificate dialog
├── tests/                  # node tests/run.js (no dependencies)
├── docs/                   # guides, proof of work, and the screenshots used above
├── .github/workflows/deploy-pages.yml
├── CLAUDE.md
├── LICENSE                 # MIT
└── README.md
```

The scripts are classic scripts that share one scope, so `play.html` still works by double-click. Keep `app.js` first.

There is intentionally no bundler, framework, or package manager. The code is plain ES2020 (template literals, optional chaining, `??`, spread) wrapped in `"use strict"`.

---

## Architecture

`js/app.js` is organised top-to-bottom in these sections. Search for the `/* ---- … ---- */` banners.

### 1. World state

One global `world` object holds everything that isn't DOM:

```js
world = {
  devices: { 'web-01': {...}, 'r1': {...}, ... },  // devices present in the current lab
  activeId: 'web-01',                                // which device the console is attached to
  events: {},        // one-shot facts like { ping_gw:true, fx_auth:true } that objectives can check
  mission, mode,     // current lab object; 'lab' | 'pager' | 'sandbox'
  met: Set,          // objectives met in this run
  missionDone: bool, // summary shown for this run
  awards: {}, completed: Set,   // persisted; XP is always derived from these two
  current: 0,        // index into MISSIONS
  history: [], histIdx: 0, // terminal history
  editor: { open, path, elevated }  // nano overlay state
}
```

`D()` returns the active device.

### 2. Device models

Three factories build a fresh device in a known state:

- `freshLinux(hostname)` — `interfaces.eth0` (`up`, `ip`, `cidr`), `routes[]`, `services.{nginx,ssh}`, `firewall` (ufw model: `enabled`, `rules[]`), `iptables` (`policy{}` + ordered `INPUT/FORWARD/OUTPUT[]` rule arrays), `docker` (`images[]`, `containers[]`, `pushed[]`), `packages[]`, and `fs` — a **flat virtual filesystem**: a map of absolute path → `{t:'f'|'d', c:<content>, x:<executable>}`. `baseFS()` seeds `/etc/ssh/sshd_config`, `/etc/passwd`, `/var/log/syslog`, the nginx index page, a README, etc.
- `freshCisco(hostname)` — a router: `variant:'router'`, `mode` (`user|priv|config|config-if`), `interfaces['Gi0/0'|'Gi0/1']` with `ip/mask/shutdown`, `staticRoutes[]`, `saved`.
- `freshCiscoSwitch(hostname)` — an L2 switch: `variant:'switch'`, `vlans{}`, interfaces `Fa0/1–4` and `Gi0/1` each carrying a `switchport{mode, access, encap, trunkAllowed, native}`.

`linuxOnline()` is a convenience that returns a Linux box already networked (used by labs that start past the networking step).

### 3. The interpreters

`runCommand(raw)` echoes the prompt + command, records history, handles the global meta-commands (`hint`, `objectives`, `mission`, `connect`), then dispatches on `D().kind`:

- **`execLinux(raw)`** — tokenises (quote-aware), strips a leading `sudo` into an `elevated` flag, handles `./script`, then `switch`es on the command name to a `cmd*` handler (`cmdIp`, `cmdSystemctl`, `cmdUfw`, `cmdIptables`, `cmdApt`, `cmdCurl`, `cmdDocker`, `cmdNano`, …). Handlers print with `printLine` / `printBlock` / `printHTML` and mutate device state. Anything that should need root checks `elevated` and prints the real error if it's missing.
- **`execCisco(raw)`** — mode-driven. `show` is handled first (available in every mode), then a block per `d.mode`. Switch-only (`vlan`, `switchport`) and router-only (`ip route`, `ip address`) commands are gated on `d.variant`. Command matching uses a tiny prefix helper so IOS abbreviations work. `ciscoRunning()`, `ciscoIntBrief()`, `ciscoRoutes()`, `ciscoVlanBrief()`, `ciscoTrunk()`, `ciscoIntStatus()` generate `show` output from state, so what you see always reflects what you configured.

Network reachability is simulated rather than canned:

- Linux `ping` checks the interface is up with an address, whether the target is on-subnet, and whether a default route exists — producing `Network is unreachable`, `Destination Host Unreachable`, 100 % loss, or replies accordingly.
- Cisco `ping` uses `ciscoReaches(dev, target)`, which walks connected subnets and **static routes across devices** (`ciscoNeighbor` finds the router that owns a next-hop). This is what makes the two-router lab honest: each side's ping only succeeds once *that* router has its route.

### 4. The lab (mission) engine

`MISSIONS` is an array of plain objects:

```js
{
  id:'vlans', role:'NetEng', roleCls:'role-net', title:'VLANs & trunking on a switch',
  brief:[ 'HTML paragraph…', '…' ],
  setup(){ world.devices={ sw1: freshCiscoSwitch('SW1') }; world.activeId='sw1'; },
  objectives:[
    { id:'trunk', text:'Configure the uplink Gi0/1 as an 802.1Q trunk',
      hint:'interface gi0/1\n switchport trunk encapsulation dot1q\n switchport mode trunk',
      check:()=> D().interfaces['Gi0/1'].switchport.mode==='trunk' },
    ...
  ]
}
```

- `loadMission(i)` starts a lab fresh. `openLab(i)` parks the current lab and resumes the target if it was parked. Both go through `enterMission(m)`, which pager and sandbox use too.
- Every state-changing handler ends with `check()`. `check()` re-evaluates each objective's `check()` function, pays 25 XP per newly-satisfied objective, once ever (15 if the full answer was revealed), re-renders the checklist, and fires `onMissionComplete()` when all are met (+100 XP, saved to `localStorage`).
- Objectives check **state** when they can (`D().firewall.enabled`), and **events** when the thing being verified is an action rather than a state (`world.events.ping_gw`, `world.events.ipt_listed`). Events are set by the handlers that perform the action.
- Evidence-based objectives (forensics) use `markViewed(path, shownText)`: every file-reading command (`cat`, `head`, `tail`, `grep`) calls it with what was actually displayed, so `grep Failed auth.log` does *not* count as "confirming the successful login" — the `Accepted` line has to be on screen.

### 5. Rendering

Plain DOM, no framework. `renderMap()`, `renderMission()`, `renderObjectives()`, `renderSummary()`, `renderTopology()`, `renderRack()` (device cards, LEDs, chips; clickable in multi-device labs), `refreshPrompt()`, `updateTermTop()`. Terminal output is appended as `div.line` nodes with semantic classes (`cmd`, `out`, `ok`, `err`, `warn`, `info`, `sys`, `complete`) — user text always goes through `textContent` or `escapeHTML()`, never raw `innerHTML`.

### 6. Persistence

`save()` / `load()` store `{ v:2, xp, completed, awards, exams, log, lang, pager }` under the `localStorage` key `rackroom.save.v1`, wrapped in `try/catch` so the game still runs where storage is blocked. XP is recomputed from `awards` and `completed` on load, so a v1 save with farmed XP is corrected. 

The servers are stored separately by `js/persist.js`, one key per lab: `rackroom.lab.v1.<lab id>` (and `…sandbox`). A snapshot is the JSON of `world.devices`, the objective evidence, the hints and the last 400 console lines. It is written after every command, when the editor is written or closed, and when the page is hidden. Console lines are stored as text and rebuilt with `textContent`. A snapshot that is damaged or from another version is dropped and the lab starts clean. If storage is full, it keeps the devices and shortens the console. Device state must therefore stay plain JSON: no functions, `Map` or `Set` inside a device. Finishing or restarting a lab removes its snapshot once you leave it; pager duty is never stored.

---

### 7. Monitoring over time

Prometheus keeps no samples. `promNote()` in `js/promql.js` adds an entry to `d.prom.log` only when something about a target changed, and every past value is calculated from that log. Counters follow `WAVE(t)`, which never runs backwards. So `rate()`, `offset` and the graphs work, and a snapshot stays small.

### 8. Offline

`sw.js` asks the network first and uses its stored copy when that fails or takes longer than five seconds, so a new version is never held back. A new file in `css/`, `js/` or `img/` that a page loads must be added to `FILES`; `tests/offline.js` fails until it is.

### 9. Landing page

The terminal on `index.html` is the real engine: `play.html#embed` runs in a hidden frame, answers through `postMessage`, and never reads or writes a save (`js/embed.js`). Until the frame is ready, the suggested commands are answered from scenes recorded with `node tests/landing-record.js`; run it again after a change in command output. All movement is switched off or reduced with `prefers-reduced-motion`. The page reads the save to light the lamps of finished labs and to offer *Continue*, and writes only the chosen language. `play.html#<lab id>`, `#sandbox` and `#pager` open the game at that place.

*What you'll learn* lists the 19 systems and tools the labs imitate. Each has a logo in `.shelf` and an example in `<article class="tech">`: a command and the game's real answer, `…` where lines are left out. `tests/landing.js` replays every example (`BEFORE` says how many solution steps run first). Each logo has its own movement in `css/landing-motion.css` (`.play.lg-<id>`).

The logos of Linux, Ubuntu, Bash, Cisco, nginx, OpenSSL, Git, pytest, Docker, Kubernetes, Terraform, Prometheus and Grafana come from [Simple Icons](https://simpleicons.org) 16.42.0 (CC0). They remain trademarks of their owners. The icons for systemd, OpenSSH, iptables, fail2ban and Alertmanager are drawn for this page and are not official logos.

---

## Adding your own lab

1. Open `js/labs-series.js` and copy the shape of a lab there (`lab({…})` adds it).
2. Put its id in `SERIES` at the bottom of that file: that list is the order of the labs. Give it a **unique `id`** — that's what completion tracking is keyed on.
3. `setup()` must build `world.devices` and set `world.activeId`. Use the factories and mutate them to create the starting scenario; put files in `d.fs['/absolute/path'] = {t:'f', c:'…'}`.
4. Write `objectives`. Each needs `id`, `text`, `hint`, and a `check()` that returns truthy when done. Prefer checking device state; use `world.events` for one-shot actions.

Example — a lab that asks the player to stop and disable nginx:

```js
{
  id:'decommission', role:'SysAdmin', roleCls:'role-sys', title:'Decommission the web tier',
  brief:[
    "The <code>web-01</code> site is being retired. Take nginx down cleanly and make sure it stays down after a reboot.",
    "Verify with <code>systemctl status nginx</code>."
  ],
  setup(){
    const d=linuxOnline();
    d.services.nginx={installed:true,running:true,enabled:true};
    world.devices={'web-01':d}; world.activeId='web-01';
  },
  objectives:[
    { id:'stop',    text:'Stop the nginx service',            hint:'sudo systemctl stop nginx',    check:()=>!D().services.nginx.running },
    { id:'disable', text:'Disable nginx from starting on boot', hint:'sudo systemctl disable nginx', check:()=>!D().services.nginx.enabled },
    { id:'verify',  text:'Confirm it is inactive',            hint:'systemctl status nginx',       check:()=>!!world.events.saw_nginx_status && !D().services.nginx.running },
  ]
}
```

For the `verify` objective above you'd add one line to `cmdSystemctl`'s `status` branch: `world.events.saw_nginx_status=true; check();`.

To accept only evidence that was really on screen, give the lab an `evidence(shown, line, reads)` function. It runs after every command with the text that was displayed.

5. Add its copy to `js/i18n-series.js`: `LAB_EN` (nudges, takeaways) and `LAB_ID` (the Indonesian version).
6. Add the command sequence that completes it to `tests/solutions-series.js` and run `node tests/run.js`. The suite fails if copy or a solution is missing.

7. Add the lab to the roadmap in `index.html` and `js/landing.js`. `node tests/run.js` fails while the two differ.

Role classes available for the badge: `role-sys`, `role-net`, `role-sec`, `role-dev` (colours in `css/style.css`).

If your lab has **more than one device**, the `connect <name>` command and click-to-switch in the rack are enabled automatically.

---

## Adding or extending commands

- **New Linux command**: register a function in `EXTRA_CMDS` (see `js/shell.js`) and add the name to `LINUX_CMDS` (autocomplete) and `cmdHelp()`. `a` is the argument array; `elevated` tells you whether `sudo` was used.
- **New IOS command**: add a branch to the appropriate mode block in `execCisco`. Use `is(tok, 'fullword', minChars)` so abbreviations work. Add the first word to `CISCO_CMDS`.
- **New `show` output**: write a `cisco*()` generator that builds its text from device state, and route to it from the `show` block at the top of `execCisco`.
- **New evidence file for a forensics-style lab**: seed it in `setup()`, then add a branch to `markViewed()` that sets an event when the relevant text has been shown.
- **New rack chip**: `renderRack()` — chips are small `<span class="chip on|sec|bad">` elements built from device state.

Keep printed output honest to the real tool where you can — the error messages are half the lesson.

---

## Deliberate realism

These behaviours are on purpose. They're the things people learn the hard way on real systems, so the sim reproduces them:

- **`sudo` is required** for interface/route changes, service control, firewall changes, package installs, and writing under `/etc`. Forgetting it gives the genuine error (`RTNETLINK answers: Operation not permitted`, `Access denied`, `Permission denied`…).
- **Ordering matters**: `ip route add default via …` fails with `Nexthop has invalid gateway` until `eth0` has an address *and* is up. `apt` fails to resolve mirrors with no network. `curl` is refused until the service is listening.
- **`apt install nginx` doesn't start the service** (it reports `policy-rc.d denied execution of start`, which is what you see in many container/cloud images). You have to `systemctl start` it yourself.
- **Editing `sshd_config` isn't enough** — the objective needs a restart *after* the edit. Restarting first and editing later doesn't count.
- **`iptables -P INPUT DROP` before allowing SSH** prints a lock-out warning. (It still applies — the sim won't stop you, just like the real thing.)
- **`switchport mode trunk` is rejected** with the real `Command rejected: An interface whose trunk encapsulation is "Auto"…` message until you set `switchport trunk encapsulation dot1q`.
- **Static routes are per-router**: pinging across the link from R1 only works once *R1* has its route; the reverse needs R2's. Neither side's success proves the other.
- **`docker push` fails** until the image carries the registry-qualified tag. `docker run` fails if the image doesn't exist locally.
- **Forensics needs the right evidence on screen**, not just the right file opened. Evidence sent to `/dev/null` or reduced to a count by `wc -l` does not qualify.
- **Deleting a log that a process holds open frees nothing** until that service restarts. Truncate it instead.
- **`sudo echo x > /etc/file` fails**, because the redirect is done by your own shell. Use `sudo tee`.
- **systemd keeps the old unit** until `daemon-reload`, and `Restart=on-failure` ignores a clean stop.
- **Turning off password logins before the key works** locks you out of the server.
- **An ACL ends with an invisible `deny`**, and without NAT a private address gets no answer from the internet.
- **A Prometheus target stays `up 0`** until the firewall lets the monitoring server in.
- **`main` is protected** in the git lab, and a bad Kubernetes rollout leaves the old pods serving.

---

## Progress, XP and ranks

- **25 XP** per objective and **+100 XP** per lab, each paid once. Restarting or replaying pays nothing again. An objective whose full answer you revealed pays 15.
- Maximum is **7,775 XP** across the 34 labs. Exams pay no XP.

| XP | Rank |
|---|---|
| 0 | Intern |
| 150 | Junior Operator |
| 600 | Operator |
| 1,500 | Senior Operator |
| 2,600 | Engineer |
| 3,900 | Senior Engineer |
| 5,400 | Principal SRE |
| 7,000 | NOC Legend |

Progress is stored per browser in `localStorage` (`rackroom.save.v1`). *Reset progress* in the lab map clears it. *Backup* in the same place downloads it as a file, including labs in progress, and restores it elsewhere; restoring never lowers what is already there. Because completion is keyed by lab **id**, you can reorder or add labs in `MISSIONS` without invalidating anyone's saved progress.

---

## Limitations and roadmap

This is a simulator, not an emulator. Things it doesn't do (yet):

- No real networking stack — reachability is modelled (connected subnets, default route, static routes across routers). The labs with `world.net` do trace each packet through VLANs, routes, ACLs and NAT, but there is no TCP state or timing.
- Only the commands listed above exist. Unknown flags are generally ignored rather than rejected.
- One active editor (`nano`); no `vim` modal behaviour (it opens the same editor).
- PromQL has no subqueries, `group_left` or histograms. Grafana shows one provisioned dashboard and has no web interface. Alertmanager prints its notifications in the terminal.
- git, kubectl, terraform, compose and fail2ban cover what their labs need, not the full tools. The shell has no functions, arrays, `case`, process substitution or background jobs, and says so.
- Indonesian covers the interface, briefings, hints and incidents. Tool output stays in English, as on a real server.
- `docker exec` and external HTTP (`curl example.com`) are stubbed.
- Single-player, and playable without an account; progress and servers are per browser, and clearing the site data removes them. Accounts are optional and off until `js/config.js` is filled in ([docs/ACCOUNTS.md](docs/ACCOUNTS.md)); they keep finished labs, XP and exams, not half-finished labs.

Ideas that fit the engine well:

- **Log search** on top of the monitoring labs (Loki).
- **DNS** zone files and **DHCP relay**.
- **Ansible** across several Linux hosts.

PRs for any of these are welcome.

---

## Browser support

Any evergreen browser (Chrome, Edge, Firefox, Safari — desktop or mobile). Uses ES2020 syntax (`??`, optional chaining, spread), CSS custom properties, `env(safe-area-inset-*)`, and `prefers-reduced-motion`. No polyfills are included; it will not run in IE11.

---

## Contributing

1. Fork, branch, make your change.
2. Run `node tests/run.js` (Node 18+, no install). A new lab needs its solution in `tests/solutions-series.js`.
3. Keep output and error messages faithful to the real tools; that's the whole point of the project.
4. Open a PR describing the lab or command and what it teaches.

---

## License

[MIT](./LICENSE). Build on it, teach with it, ship it.
