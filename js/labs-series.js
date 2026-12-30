/* ============================================================================
   rackroom — the lab series
   Sixteen labs that complete each career track, and the order of all labs.
   Tools live in js/ops.js and js/net.js; copy lives in js/i18n-series.js.
   evidence(shown,line,reads) runs after every command with the text that really
   reached the screen, so "look at it" objectives cannot be ticked blind.
============================================================================ */
"use strict";
const LAB_KIT={};                                   // builders that js/exams.js uses as well
{
const F=(c,o,m)=>({t:'f',c,...(o?{o}:{}),...(m?{m,x:/[1357]/.test(m)}:{})}), DIR=(o,m)=>({t:'d',...(o?{o}:{}),...(m?{m}:{})});
const fileText=p=>(fsGet(p)||{c:''}).c;
const lab=l=>MISSIONS.push(l);
const SYS={role:'SysAdmin',roleCls:'role-sys'}, NET={role:'NetEng',roleCls:'role-net'}, SEC={role:'Security',roleCls:'role-sec'}, DEV={role:'DevOps',roleCls:'role-dev'};
const host1=d=>{ world.devices={'web-01':d}; world.activeId='web-01'; };
function seedShop(d){ Object.assign(d.fs,{ '/srv':DIR(), '/srv/shop':DIR(), '/srv/shop/.env':F('DB_USER=shop\nDB_PASSWORD=river-otter-42\n'), '/srv/shop/backup.sh':F('#!/bin/sh\ntar -czf /backup/shop.tar.gz /srv/shop\n'), '/srv/shop/uploads':DIR(), '/srv/shop/uploads/logo.png':F('(png image data)\n'), '/srv/shop/data':DIR(), '/srv/shop/data/orders.csv':F('id,customer,total\n1001,Sari,250000\n1002,Bagus,99000\n1003,Wulan,410000\n') }); }

/* -------------------------------- SysAdmin ------------------------------- */
lab({ id:'permissions', ...SYS, title:'Who can read this file?',
  brief:[ "The shop application in <code>/srv/shop</code> was copied over by hand, and its permissions are a mess.",
    "Three problems: every account can read the database password in <code>.env</code>, <code>backup.sh</code> cannot be executed, and the web server (<code>www-data</code>) cannot write to <code>uploads/</code>.",
    "Fix each one with the least access that works. <code>chmod 777</code> would silence the errors and fail this lab." ],
  setup(){ const d=linuxOnline(); seedShop(d); host1(d); },
  evidence(shown,line,reads){ const e=world.events; if(/-rw-r--r--.*\.env/.test(shown)) e.saw_modes=true; if(reads.has('/srv/shop/.env')&&/sudo\s+-u\s+www-data/.test(line)&&/DB_PASSWORD=/.test(shown)&&!canReadAs('/srv/shop/.env',D().user)) e.proved=true; },
  objectives:[
    {id:'look', text:'List owners and modes in /srv/shop, hidden files included', hint:'ls -la /srv/shop', check:()=>!!world.events.saw_modes },
    {id:'secret', text:'Let only root and the group www-data read .env', hint:'sudo chown root:www-data /srv/shop/.env\nsudo chmod 640 /srv/shop/.env', check:()=>{ const n=fsGet('/srv/shop/.env'); return !!n&&ownerOf('/srv/shop/.env',n).join(':')==='root:www-data'&&modeOf(n)==='640'; } },
    {id:'exec', text:'Make backup.sh executable, but writable only by its owner', hint:'sudo chmod 755 /srv/shop/backup.sh', check:()=>{ const n=fsGet('/srv/shop/backup.sh'), m=n&&modeOf(n).slice(-3); return !!m&&!!(m[0]&1)&&!(m[1]&2)&&!(m[2]&2); } },
    {id:'uploads', text:'Give uploads/ and everything in it to www-data', hint:'sudo chown -R www-data:www-data /srv/shop/uploads', check:()=>['/srv/shop/uploads','/srv/shop/uploads/logo.png'].every(p=>{ const n=fsGet(p); return n&&ownerOf(p,n)[0]==='www-data'&&!(modeOf(n).slice(-1)&2); }) },
    {id:'prove', text:'Prove it: read .env as www-data while your own account cannot', hint:'sudo -u www-data cat /srv/shop/.env', check:()=>!!world.events.proved },
  ]});
const canReadAs=(p,u)=>{ const n=fsGet(p); return !!n&&mayAccess(p,n,4,u); };

lab({ id:'users', ...SYS, title:'One joins, one leaves',
  brief:[ "Dina starts today as a web operator, and Budi left the company last Friday. Both changes are yours.",
    "Dina needs an account with a home folder, membership of a new group <code>webteam</code>, and the right to restart nginx with sudo. Nothing more than that.",
    "Budi's account must stop working and lose its admin rights, but keep the account itself: his files still have to be handed over." ],
  setup(){ const d=linuxOnline(); d.services.nginx={installed:true,running:true,enabled:true}; d.fs['/etc/passwd'].c+='budi:x:1001:1001:Budi:/home/budi:/bin/bash\n'; d.fs['/etc/group'].c='root:x:0:\nadm:x:4:ops\nsudo:x:27:ops,budi\nwww-data:x:33:\nops:x:1000:\nbudi:x:1001:\n'; Object.assign(d.fs,{'/home/budi':DIR('budi:budi','750'),'/home/budi/handover.txt':F('Server passwords are in the vault. Coffee machine: ask Rina.\n','budi:budi','640'),'/etc/sudoers.d':DIR()}); host1(d); },
  evidence(shown){ if(/uid=\d+\(dina\).*\(webteam\)/.test(shown)) world.events.saw_dina=true; },
  objectives:[
    {id:'group', text:'Create the group webteam', hint:'sudo groupadd webteam', check:()=>groupRows().some(g=>g[0]==='webteam') },
    {id:'user', text:'Create dina with a home folder and bash as her shell', hint:'sudo useradd -m -s /bin/bash dina', check:()=>{ const r=passwdRows().find(x=>x[0]==='dina'); return !!r&&r[6]==='/bin/bash'&&!!fsGet('/home/dina'); } },
    {id:'member', text:'Add dina to webteam and confirm it', hint:'sudo usermod -aG webteam dina\nid dina', check:()=>!!world.events.saw_dina&&groupsOf('dina').some(g=>g[0]==='webteam') },
    {id:'sudo', text:'Allow dina one sudo command, restarting nginx, and check the syntax', hint:"echo 'dina ALL=(root) /usr/bin/systemctl restart nginx' | sudo tee /etc/sudoers.d/dina\nsudo visudo -cf /etc/sudoers.d/dina", check:()=>Object.entries(world.events.sudoers_ok||{}).some(([p,c])=>p.startsWith('/etc/sudoers.d/')&&fileText(p)===c&&(R=>R.length>0&&R.every(r=>r.who==='dina'&&r.cmds.every(x=>/^(\/usr)?\/bin\/systemctl restart nginx(\.service)?$/.test(x))))(sudoersRules(c).rules))&&!groupsOf('dina').some(g=>g[0]==='sudo') },
    {id:'leaver', text:'Lock the account budi and remove it from the sudo group', hint:'sudo usermod -L budi\nsudo gpasswd -d budi sudo', check:()=>!!D().locked.budi&&passwdRows().some(r=>r[0]==='budi')&&!groupsOf('budi').some(g=>g[0]==='sudo') },
  ]});

const UNIT_BAD=`[Unit]
Description=Queue worker

[Service]
ExecStart=/opt/queue/worker.py

[Install]
WantedBy=multi-user.target
`;
const UNIT_GOOD=UNIT_BAD.replace('worker.py\n','worker.sh\nUser=queue\nRestart=on-failure\n');
lab({ id:'service', ...SYS, title:'A service that survives',
  brief:[ "Orders are piling up: the worker that processes them, <code>queue-worker</code>, does not start. Someone wrote its systemd unit in a hurry.",
    "Read why it fails, then repair <code>/etc/systemd/system/queue-worker.service</code>. It should run <code>/opt/queue/worker.sh</code> as the user <code>queue</code> and come back by itself after a crash.",
    "systemd keeps its own copy of every unit file. After an edit you have to tell it to read them again." ],
  setup(){ const d=linuxOnline(); d.fs['/etc/passwd'].c+='queue:x:998:998:Queue worker:/opt/queue:/usr/sbin/nologin\n'; d.fs['/etc/group'].c+='queue:x:998:\n'; Object.assign(d.fs,{'/opt':DIR(),'/opt/queue':DIR(),'/opt/queue/worker.sh':F('#!/bin/sh\n# take orders from the queue, forever\nwhile true; do process-next-order; done\n','root:root','755'),'/etc/systemd':DIR(),'/etc/systemd/system':DIR(),'/etc/systemd/system/queue-worker.service':F(UNIT_BAD)}); host1(d); loadUnit('queue-worker'); const S=d.services['queue-worker']; S.failed=true; S.chip='queue'; const e=m=>logJournal(d,'queue-worker',m); e("queue-worker.service: Unable to locate executable '/opt/queue/worker.py': No such file or directory"); e('queue-worker.service: Main process exited, code=exited, status=203/EXEC'); e("queue-worker.service: Failed with result 'exit-code'."); },
  evidence(shown){ if(/Unable to locate executable/.test(shown)) world.events.saw_why=true; },
  objectives:[
    {id:'why', text:'Find out why queue-worker does not start', hint:'systemctl status queue-worker      (or: journalctl -u queue-worker)', check:()=>!!world.events.saw_why },
    {id:'unit', text:'Fix the unit: right program, user queue, restart on failure', hint:'sudo nano /etc/systemd/system/queue-worker.service\n(make the [Service] section read:)\nExecStart=/opt/queue/worker.sh\nUser=queue\nRestart=on-failure', check:()=>{ const u=parseUnit(fileText(unitPath('queue-worker'))); return /^\/opt\/queue\/worker\.sh\b/.test(u.ExecStart||'')&&u.User==='queue'&&/^(on-failure|always)$/.test(u.Restart||''); } },
    {id:'reload', text:'Make systemd read the changed unit file', hint:'sudo systemctl daemon-reload', check:()=>{ const S=D().services['queue-worker']; return !!world.events.daemon_reload&&!!S&&S.unit.User==='queue'&&!unitStale('queue-worker'); } },
    {id:'up', text:'Start the worker now and at every boot', hint:'sudo systemctl enable --now queue-worker', check:()=>{ const S=D().services['queue-worker']; return !!S&&S.running&&S.enabled&&S.unit.User==='queue'; } },
    {id:'crash', text:'Simulate a crash and see systemd bring it back', hint:'sudo systemctl kill -s SIGKILL queue-worker\nsystemctl status queue-worker', check:()=>!!world.events['revived_queue-worker']&&D().services['queue-worker'].running },
  ]});

const CRON_GOOD='0 2 * * * root tar -czf /backup/shop.tar.gz /srv/shop\n';
lab({ id:'backup', ...SYS, title:'A backup you have restored',
  brief:[ "Nobody has ever backed up <code>/srv/shop</code>. The orders in it cannot be recreated.",
    "Make an archive in <code>/backup</code>, look inside it, and schedule it for every night at 02:00 with a file in <code>/etc/cron.d/</code>.",
    "Then do the part most teams skip: restore the archive into <code>/tmp/restore</code> and compare it with the original. A backup you have never restored is only a hope." ],
  setup(){ const d=linuxOnline(); seedShop(d); d.fs['/backup']=DIR('root:root','755'); d.fs['/srv/shop/.env'].m='640'; host1(d); },
  objectives:[
    {id:'make', text:'Archive /srv/shop as /backup/shop.tar.gz', hint:'sudo tar -czf /backup/shop.tar.gz /srv/shop', check:()=>{ const n=fsGet('/backup/shop.tar.gz'); return !!n&&!!n.tar&&['srv/shop/.env','srv/shop/data/orders.csv'].every(p=>n.tar.some(([k])=>k===p)); } },
    {id:'list', text:'List what is inside the archive', hint:'tar -tzf /backup/shop.tar.gz', check:()=>!!(world.events.tar_listed||{})['/backup/shop.tar.gz'] },
    {id:'cron', text:'Schedule the backup every night at 02:00', hint:`echo '${CRON_GOOD.trim()}' | sudo tee /etc/cron.d/shop-backup`, check:()=>childrenOf('/etc/cron.d').some(f=>cronJobs(fileText('/etc/cron.d/'+f)).some(j=>j&&j.min==='0'&&/^0?2$/.test(j.hour)&&j.dom==='*'&&j.mon==='*'&&j.dow==='*'&&j.user==='root'&&/\btar\b.*\/backup\/.*\/srv\/shop|\/srv\/shop\/backup\.sh/.test(j.cmd))) },
    {id:'restore', text:'Restore the archive into /tmp/restore', hint:'mkdir /tmp/restore\nsudo tar -xzf /backup/shop.tar.gz -C /tmp/restore', check:()=>!!fsGet('/tmp/restore/srv/shop/data/orders.csv') },
    {id:'compare', text:'Prove the restored copy is identical to the original', hint:'sudo diff -r /srv/shop /tmp/restore/srv/shop', check:()=>{ const s=(world.events.same||[]).slice().sort().join(); return s==='/srv/shop,/tmp/restore/srv/shop'; } },
  ]});

lab({ id:'slow', ...SYS, title:'Why is it so slow?',
  brief:[ "Users say <code>web-01</code> has been crawling since this morning. Nothing is down, so no alarm went off.",
    "Read the load average, find the process behind it, and stop it. The machine has 4 CPU cores, so a load above 4 means work is waiting in line.",
    "Then look at what keeps starting it. If you only kill the process, the server will be slow again in five minutes." ],
  setup(){ const d=linuxOnline(); d.services.nginx={installed:true,running:true,enabled:true}; const p=(pid,cpu)=>({pid,user:'root',cpu,mem:8.4,cmd:'/opt/report/report-gen --full',hog:true}); d.procs=[p(4127,99.2),p(4391,98.7),p(4655,97.9)]; Object.assign(d.fs,{'/opt':DIR(),'/opt/report':DIR(),'/opt/report/report-gen':F('#!/bin/sh\n# rebuilds the full sales report; takes about 20 minutes\n','root:root','755'),'/etc/cron.d/report-gen':F('# full sales report\n*/5 * * * * root /opt/report/report-gen --full\n')}); d.fs['/var/log/syslog'].c+=[['03:00','4127'],['03:05','4391'],['03:10','4655']].map(([t,p])=>`Oct  4 ${t}:01 web-01 CRON[${p}]: (root) CMD (/opt/report/report-gen --full)\n`).join(''); host1(d); },
  evidence(shown,line){ const e=world.events, hog=(D().procs||[]).some(p=>p.hog); if(/load average: [5-9]/.test(shown)) e.load_high=true; if(/9\d\.\d.*report-gen/.test(shown)) e.saw_hog=true; if(/\*\/5 \* \* \* \* root \/opt\/report/.test(shown)) e.saw_cron=true; if(!hog&&e.load_high&&/load average: 0/.test(shown)) e.load_ok=true; },
  objectives:[
    {id:'load', text:'Check the load average', hint:'uptime', check:()=>!!world.events.load_high },
    {id:'find', text:'Find the processes using the CPU', hint:'ps aux --sort=-%cpu | head -n 5      (or: top)', check:()=>!!world.events.saw_hog },
    {id:'stop', text:'Stop every copy of the runaway process', hint:'sudo pkill report-gen', check:()=>!(D().procs||[]).some(p=>p.hog) },
    {id:'cause', text:'Find the schedule that starts it every five minutes', hint:'cat /etc/cron.d/report-gen', check:()=>!!world.events.saw_cron },
    {id:'fix', text:'Run the report once a day at most', hint:"sudo sed -i 's|^\\*/5 \\* |0 1 |' /etc/cron.d/report-gen", check:()=>{ const J=childrenOf('/etc/cron.d').flatMap(f=>cronJobs(fileText('/etc/cron.d/'+f))).filter(j=>j&&/report-gen/.test(j.cmd)); return !!world.events.saw_cron&&J.length>0&&J.every(j=>/^\d+$/.test(j.min)&&/^\d+$/.test(j.hour)); } },
    {id:'verify', text:'Confirm the load is falling', hint:'uptime', check:()=>!!world.events.load_ok },
  ]});

/* --------------------------------- NetEng -------------------------------- */
const pcDev=(name,ip,gw,o)=>{ const d=freshLinux(name); d.pc=true; d.interfaces.eth0={name:'eth0',mac:'52:54:00:'+hex(2)+':'+hex(2)+':'+hex(2),up:true,ip:ip||null,cidr:ip?24:null}; if(gw) d.routes=[{default:true,via:gw}]; return Object.assign(d,o); };
const srvDev=(name,ip,gw)=>{ const d=pcDev(name,ip,gw); d.pc=false; d.services.nginx={installed:true,running:true,enabled:true}; return d; };
const rtr=(name,ifs)=>{ const d=freshCisco(name); d.mode='priv'; d.saved=true; d.interfaces={}; Object.entries(ifs).forEach(([k,v])=>{ d.interfaces[k]={name:k.replace('Gi','GigabitEthernet').replace('Lo','Loopback'),short:k,ip:v?v[0]:null,mask:v?v[1]||'255.255.255.0':null,shutdown:!v,desc:null}; }); return d; };
const swt=(name,vlans,access,trunk)=>{ const d=freshCiscoSwitch(name); d.mode='priv'; d.saved=true; Object.entries(vlans).forEach(([v,n])=>{ d.vlans[v]={id:+v,name:n}; }); Object.entries(access).forEach(([k,v])=>{ Object.assign(d.interfaces[k].switchport,{mode:'access',access:v}); }); if(trunk) Object.assign(d.interfaces['Gi0/1'].switchport,{mode:'trunk',encap:'dot1q',trunkAllowed:trunk}); return d; };
const V=k=>world.devices[k], pinged=k=>!!(world.events.pings||{})[k], M24='255.255.255.0';
const subOk=(v,ip)=>{ const r=V('r1'); return Object.keys(r.interfaces).some(k=>{ const i=r.interfaces[k]; return i.encap===v&&i.ip===ip&&i.mask===M24&&ifUp(r,k); }); };

lab({ id:'intervlan', ...NET, title:'Routing between VLANs',
  brief:[ "Sales (<code>PC1</code>, VLAN 10) and Engineering (<code>PC2</code>, VLAN 20) are separated on <code>SW1</code>. Now they need to reach each other, and a switch at layer 2 cannot do that.",
    "Build a router-on-a-stick: a trunk from <code>SW1</code> to <code>R1</code>, and one subinterface per VLAN on <code>R1</code> that acts as the gateway: <code>192.168.10.1</code> and <code>192.168.20.1</code>, both <code>/24</code>.",
    "The PCs are already configured. Move between consoles with <code>connect SW1</code>, <code>connect R1</code>, <code>connect PC1</code>, or click a device in the rack." ],
  setup(){ world.devices={ sw1:swt('SW1',{10:'SALES',20:'ENG'},{'Fa0/1':10,'Fa0/2':20}), r1:rtr('R1',{'Gi0/0':null,'Gi0/1':null}), pc1:pcDev('PC1','192.168.10.11','192.168.10.1'), pc2:pcDev('PC2','192.168.20.12','192.168.20.1') }; world.activeId='sw1'; world.net={links:[['r1/Gi0/0','sw1/Gi0/1'],['sw1/Fa0/1','pc1/eth0'],['sw1/Fa0/2','pc2/eth0']],pos:{r1:[135,0],sw1:[135,1],pc1:[68,2],pc2:[202,2]}}; },
  objectives:[
    {id:'trunk', text:'On SW1, turn Gi0/1 into an 802.1Q trunk', hint:'connect SW1\nconfigure terminal\ninterface gi0/1\nswitchport trunk encapsulation dot1q\nswitchport mode trunk\nend', check:()=>{ const s=V('sw1').interfaces['Gi0/1'].switchport; return s.mode==='trunk'&&s.encap==='dot1q'&&vlanAllowed(s,10)&&vlanAllowed(s,20); } },
    {id:'sub10', text:'On R1, bring up Gi0/0 and create the gateway for VLAN 10', hint:'connect R1\nconfigure terminal\ninterface gi0/0\nno shutdown\ninterface gi0/0.10\nencapsulation dot1q 10\nip address 192.168.10.1 255.255.255.0\nend', check:()=>subOk(10,'192.168.10.1') },
    {id:'sub20', text:'On R1, create the gateway for VLAN 20', hint:'connect R1\nconfigure terminal\ninterface gi0/0.20\nencapsulation dot1q 20\nip address 192.168.20.1 255.255.255.0\nend', check:()=>subOk(20,'192.168.20.1') },
    {id:'ping', text:'From PC1, ping PC2 (192.168.20.12)', hint:'connect PC1\nping 192.168.20.12', check:()=>pinged('pc1>192.168.20.12') },
    {id:'save', text:'Save the configuration on SW1 and R1', hint:'connect SW1\nwrite memory\nconnect R1\nwrite memory', check:()=>V('sw1').saved&&V('r1').saved&&subOk(10,'192.168.10.1')&&subOk(20,'192.168.20.1') },
  ]});

const GUEST={src:'192.168.30.11',dst:'192.168.20.10'};
const guestAcl=()=>Object.entries(V('r1').acls||{}).filter(([n,L])=>L.rules.length&&aclAllows(V('r1'),n,{...GUEST,proto:'tcp',port:80})&&!aclAllows(V('r1'),n,{...GUEST,proto:'tcp',port:22})&&!aclAllows(V('r1'),n,{...GUEST,proto:'icmp'})&&aclAllows(V('r1'),n,{src:GUEST.src,dst:'8.8.8.8',proto:'tcp',port:443})).map(x=>x[0]);
const guestLive=()=>guestAcl().includes(V('r1').interfaces['Gi0/0'].aclIn);
lab({ id:'acl', ...NET, title:'Guests see the website, nothing else',
  brief:[ "The guest network behind <code>Gi0/0</code> can reach every port on the server <code>WEB</code>, SSH included. That was never the plan.",
    "Write an extended access list on <code>R1</code>: guests (<code>192.168.30.0/24</code>) may open port 80 on <code>192.168.20.10</code>, may not reach anything else in <code>192.168.20.0/24</code>, and may still go everywhere else.",
    "Rules are read from top to bottom, the first match decides, and an invisible <code>deny ip any any</code> stands at the end. Wildcard masks are inverted: <code>/24</code> is <code>0.0.0.255</code>." ],
  setup(){ world.devices={ r1:rtr('R1',{'Gi0/0':['192.168.30.1'],'Gi0/1':['192.168.20.1']}), guest:pcDev('GUEST','192.168.30.11','192.168.30.1'), web:srvDev('WEB','192.168.20.10','192.168.20.1') }; world.activeId='r1'; world.net={links:[['guest/eth0','r1/Gi0/0'],['r1/Gi0/1','web/eth0']],pos:{guest:[135,0],r1:[135,1],web:[135,2]},names:{'guest/eth0':'Gi0/0','r1/Gi0/1':'Gi0/1'}}; },
  evidence(shown){ if(world.activeId!=='guest'||!guestLive()) return; if(/<html>/i.test(shown)) world.events.web_ok=true; if(/192\.168\.20\.10 port 22 \(tcp\) failed/.test(shown)) world.events.ssh_no=true; },
  objectives:[
    {id:'rules', text:'On R1, write the access list for the guest network', hint:'connect R1\nconfigure terminal\nip access-list extended GUEST-IN\npermit tcp 192.168.30.0 0.0.0.255 host 192.168.20.10 eq 80\ndeny ip 192.168.30.0 0.0.0.255 192.168.20.0 0.0.0.255\npermit ip any any\nend', check:()=>guestAcl().length>0 },
    {id:'apply', text:'Apply it to traffic coming in on Gi0/0', hint:'connect R1\nconfigure terminal\ninterface gi0/0\nip access-group GUEST-IN in\nend', check:guestLive },
    {id:'web', text:'From GUEST, confirm the website still opens', hint:'connect GUEST\ncurl http://192.168.20.10', check:()=>!!world.events.web_ok },
    {id:'ssh', text:'From GUEST, confirm SSH is blocked', hint:'connect GUEST\nnc -zv 192.168.20.10 22', check:()=>!!world.events.ssh_no },
    {id:'save', text:'Save the configuration', hint:'connect R1\nwrite memory', check:()=>V('r1').saved&&guestLive() },
  ]});

const wanPing=()=>pinged('pc1>8.8.8.8'), natOk=()=>{ const r=V('r1'), n=r.nat; return !!n&&n.over&&n.k==='Gi0/1'&&r.interfaces['Gi0/0'].nat==='inside'&&r.interfaces['Gi0/1'].nat==='outside'&&!!(r.acls&&r.acls[n.list])&&aclAllows(r,n.list,{proto:'ip',src:'192.168.10.50',dst:'8.8.8.8'}); };
lab({ id:'dhcpnat', ...NET, title:'Addresses in, internet out',
  brief:[ "A new branch office: <code>PC1</code> is plugged in but has no address, and private addresses cannot travel on the internet.",
    "Make <code>R1</code> hand out addresses in <code>192.168.10.0/24</code> with itself (<code>192.168.10.1</code>) as the gateway. Keep <code>.1</code> to <code>.10</code> out of the pool for equipment.",
    "Then translate everything leaving through <code>Gi0/1</code> to the one public address on that interface. This is NAT overload, the same trick your router at home uses." ],
  setup(){ const r1=rtr('R1',{'Gi0/0':['192.168.10.1'],'Gi0/1':['203.0.113.2','255.255.255.252']}), isp=rtr('ISP',{'Gi0/0':['203.0.113.1','255.255.255.252'],Lo0:['8.8.8.8','255.255.255.255']}); r1.staticRoutes=[{net:'0.0.0.0',mask:'0.0.0.0',via:'203.0.113.1'}]; isp.hidden=true; isp.sub='8.8.8.8'; world.devices={ r1, isp, pc1:pcDev('PC1') }; world.activeId='r1'; world.net={links:[['isp/Gi0/0','r1/Gi0/1'],['r1/Gi0/0','pc1/eth0']],pos:{isp:[135,0],r1:[135,1],pc1:[135,2]},names:{'isp/Gi0/0':'203.0.113.0/30','r1/Gi0/0':'192.168.10.0/24'}}; },
  evidence(shown){ if(/192\.168\.10\.\d+:\d+/.test(shown)&&/Inside global/.test(shown)) world.events.saw_xlate=true; },
  objectives:[
    {id:'pool', text:'On R1, create the DHCP pool and reserve .1 to .10', hint:'connect R1\nconfigure terminal\nip dhcp excluded-address 192.168.10.1 192.168.10.10\nip dhcp pool OFFICE\nnetwork 192.168.10.0 255.255.255.0\ndefault-router 192.168.10.1\ndns-server 1.1.1.1\nend', check:()=>{ const h=V('r1').dhcp; return !!h&&Object.values(h.pools).some(p=>p.net==='192.168.10.0'&&p.len===24&&p.gw==='192.168.10.1')&&[1,10].every(n=>h.excluded.some(([a,b])=>ipToInt('192.168.10.'+n)>=ipToInt(a)&&ipToInt('192.168.10.'+n)<=ipToInt(b))); } },
    {id:'lease', text:'On PC1, request an address', hint:'connect PC1\nsudo dhclient -v eth0', check:()=>{ const e=V('pc1').interfaces.eth0; return !!e.ip&&((V('r1').dhcp||{}).leases||[]).some(l=>l.ip===e.ip)&&(ipToInt(e.ip)&255)>10&&V('pc1').routes.length>0; } },
    {id:'nat', text:'On R1, translate the office network to the address of Gi0/1', hint:'connect R1\nconfigure terminal\naccess-list 1 permit 192.168.10.0 0.0.0.255\ninterface gi0/0\nip nat inside\ninterface gi0/1\nip nat outside\nexit\nip nat inside source list 1 interface gi0/1 overload\nend', check:natOk },
    {id:'ping', text:'From PC1, ping 8.8.8.8', hint:'connect PC1\nping 8.8.8.8', check:wanPing },
    {id:'xlate', text:'On R1, look at the translation table', hint:'connect R1\nshow ip nat translations', check:()=>!!world.events.saw_xlate },
    {id:'save', text:'Save the configuration', hint:'connect R1\nwrite memory', check:()=>V('r1').saved&&natOk() },
  ]});

const OSPF_HINT=n=>`connect R${n}\nconfigure terminal\nrouter ospf 1\nnetwork 10.0.0.0 0.0.255.255 area 0\nnetwork 192.168.${n}.0 0.0.0.255 area 0\npassive-interface gi0/2\nend`;
const ospfOn=n=>{ const o=V('r'+n).ospf, I=o?ospfIfs('r'+n):[]; return !!o&&I.length===3&&I.every(i=>i.area===0)&&o.passive.includes('Gi0/2')&&o.passive.length===1; };
lab({ id:'ospf', ...NET, title:'Let the routers talk: OSPF',
  brief:[ "Three offices, three routers, connected in a triangle. With static routes you would have to edit every router each time a link fails.",
    "Run OSPF in area 0 on <code>R1</code>, <code>R2</code> and <code>R3</code>. Links use <code>10.0.x.x</code>, each office LAN is <code>192.168.N.0/24</code> on <code>Gi0/2</code>. Make the LAN port passive: no router lives there, so no one there should be able to join.",
    "Then prove it was worth it: shut down the direct link from <code>R1</code> to <code>R3</code> (<code>Gi0/1</code> on <code>R1</code>) and see traffic take the way around." ],
  setup(){ const m='255.255.255.252'; world.devices={ r1:rtr('R1',{'Gi0/0':['10.0.12.1',m],'Gi0/1':['10.0.13.1',m],'Gi0/2':['192.168.1.1']}), r2:rtr('R2',{'Gi0/0':['10.0.12.2',m],'Gi0/1':['10.0.23.1',m],'Gi0/2':['192.168.2.1']}), r3:rtr('R3',{'Gi0/0':['10.0.23.2',m],'Gi0/1':['10.0.13.2',m],'Gi0/2':['192.168.3.1']}) }; world.activeId='r1'; world.net={links:[['r1/Gi0/0','r2/Gi0/0'],['r2/Gi0/1','r3/Gi0/0'],['r1/Gi0/1','r3/Gi0/1']],pos:{r1:[135,0],r2:[62,2],r3:[208,2]},names:{'r1/Gi0/0':'10.0.12.0/30','r1/Gi0/1':'10.0.13.0/30'}}; },
  evidence(shown){ const e=world.events; if(world.activeId==='r1'&&(shown.match(/FULL\//g)||[]).length>=2) e.saw_full=true; if(V('r1').interfaces['Gi0/1'].shutdown&&!V('r1').staticRoutes.length&&world.activeId==='r1'&&/100 percent/.test(shown)&&/Echos to 192\.168\.3\.1/.test(shown)) e.detour=true; },
  objectives:[
    {id:'r1', text:'Run OSPF on R1 (links, LAN, passive Gi0/2)', hint:OSPF_HINT(1), check:()=>ospfOn(1)||(!!world.events.saw_full&&!!V('r1').ospf) },
    {id:'r2', text:'Run OSPF on R2 the same way', hint:OSPF_HINT(2), check:()=>ospfOn(2) },
    {id:'r3', text:'Run OSPF on R3 the same way', hint:OSPF_HINT(3), check:()=>ospfOn(3)||(!!world.events.detour&&!!V('r3').ospf) },
    {id:'nbr', text:'On R1, confirm both neighbors are FULL', hint:'connect R1\nshow ip ospf neighbor', check:()=>!!world.events.saw_full },
    {id:'fail', text:'Shut Gi0/1 on R1 and still reach 192.168.3.1', hint:'connect R1\nconfigure terminal\ninterface gi0/1\nshutdown\nend\nping 192.168.3.1', check:()=>!!world.events.detour },
    {id:'save', text:'Bring Gi0/1 back and save all three routers', hint:'connect R1\nconfigure terminal\ninterface gi0/1\nno shutdown\nend\nwrite memory\nconnect R2\nwrite memory\nconnect R3\nwrite memory', check:()=>!!world.events.detour&&[1,2,3].every(n=>V('r'+n).saved&&ospfOn(n)) },
  ]});

lab({ id:'netdebug', ...NET, title:'Three faults, one ping',
  brief:[ "After last night's maintenance, <code>PC1</code> in Sales can no longer open the server <code>WEB</code> at <code>192.168.20.10</code>. Nobody wrote down what was changed.",
    "The design has not changed: <code>PC1</code> on <code>Fa0/1</code> in VLAN 10, <code>WEB</code> on <code>Fa0/2</code> in VLAN 20, <code>Gi0/1</code> as a trunk for both, and <code>R1</code> as the gateway at <code>.1</code> in each network.",
    "There are three faults. Work from the cable upwards: access port, trunk, gateway. <code>show vlan brief</code>, <code>show interfaces trunk</code> and <code>show ip interface brief</code> show everything you need." ],
  setup(){ const r1=rtr('R1',{'Gi0/0':['0.0.0.0'],'Gi0/1':null}); r1.interfaces['Gi0/0'].ip=null; r1.interfaces['Gi0/0'].mask=null; [[10,'192.168.10.1'],[20,'192.168.2.1']].forEach(([v,ip])=>{ r1.interfaces['Gi0/0.'+v]={name:'GigabitEthernet0/0.'+v,short:'Gi0/0.'+v,ip,mask:M24,shutdown:false,desc:null,sub:true,encap:v}; });
    world.devices={ sw1:swt('SW1',{10:'SALES',20:'SERVERS'},{'Fa0/1':1,'Fa0/2':20},'10'), r1, pc1:pcDev('PC1','192.168.10.11','192.168.10.1'), web:srvDev('WEB','192.168.20.10','192.168.20.1') }; world.activeId='pc1'; world.net={links:[['r1/Gi0/0','sw1/Gi0/1'],['sw1/Fa0/1','pc1/eth0'],['sw1/Fa0/2','web/eth0']],pos:{r1:[135,0],sw1:[135,1],pc1:[68,2],web:[202,2]}}; },
  objectives:[
    {id:'symptom', text:'See the problem: ping 192.168.20.10 from PC1', hint:'connect PC1\nping 192.168.20.10', check:()=>!!(world.events.lost||{})['pc1>192.168.20.10']||pinged('pc1>192.168.20.10') },
    {id:'port', text:'On SW1, repair the access port of PC1', hint:'connect SW1\nshow vlan brief\nconfigure terminal\ninterface fa0/1\nswitchport access vlan 10\nend', check:()=>{ const s=V('sw1').interfaces['Fa0/1'].switchport; return s.mode==='access'&&s.access===10; } },
    {id:'trunk', text:'On SW1, repair the trunk', hint:'connect SW1\nshow interfaces trunk\nconfigure terminal\ninterface gi0/1\nswitchport trunk allowed vlan 10,20\nend', check:()=>{ const s=V('sw1').interfaces['Gi0/1'].switchport; return s.mode==='trunk'&&vlanAllowed(s,10)&&vlanAllowed(s,20); } },
    {id:'gw', text:'On R1, repair the gateway of the server network', hint:'connect R1\nshow ip interface brief\nconfigure terminal\ninterface gi0/0.20\nip address 192.168.20.1 255.255.255.0\nend', check:()=>subOk(20,'192.168.20.1')&&subOk(10,'192.168.10.1') },
    {id:'ping', text:'From PC1, reach the server', hint:'connect PC1\nping 192.168.20.10', check:()=>pinged('pc1>192.168.20.10') },
    {id:'save', text:'Save the repairs on SW1 and R1', hint:'connect SW1\nwrite memory\nconnect R1\nwrite memory', check:()=>V('sw1').saved&&V('r1').saved&&pinged('pc1>192.168.20.10') },
  ]});

/* -------------------------------- Security ------------------------------- */
lab({ id:'sshkeys', ...SEC, title:'Keys instead of passwords',
  brief:[ "You log in to <code>web-01</code> (<code>10.10.20.10</code>) from your laptop with a password. So can anyone who guesses it.",
    "Create a key pair on <code>laptop</code>, install the public half on <code>web-01</code>, and check that the key works. Only then switch password logins off.",
    "The order protects you: turn passwords off before the key works and you have locked yourself out. <code>exit</code> brings you back from an SSH session." ],
  setup(){ const w=linuxOnline(), l=pcDev('laptop','10.10.20.50',GATEWAY); world.devices={laptop:l,'web-01':w}; world.activeId='laptop'; },
  objectives:[
    {id:'keygen', text:'On laptop, create an ed25519 key pair', hint:'connect laptop\nssh-keygen -t ed25519', check:()=>{ const l=world.devices.laptop; return !!l.fs[KEYF]&&!!l.fs[KEYF+'.pub']; } },
    {id:'copy', text:'Install the public key on web-01', hint:'connect laptop\nssh-copy-id ops@10.10.20.10', check:()=>{ const p=world.devices.laptop.fs[KEYF+'.pub'], a=world.devices['web-01'].fs['/home/ops/.ssh/authorized_keys']; return !!p&&!!a&&a.c.includes(p.c.split(' ')[1]); } },
    {id:'login', text:'Log in to web-01 with the key', hint:'connect laptop\nssh ops@10.10.20.10', check:()=>!!world.events.key_login },
    {id:'nopass', text:'On web-01, turn password logins off and apply it', hint:"connect web-01\nsudo sed -i 's/^PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config\nsudo systemctl restart ssh", check:()=>world.devices['web-01'].services.ssh.config.PasswordAuthentication==='no'&&!!world.events.sshd_restarted },
    {id:'prove', text:'From laptop, prove that a login without the key is refused', hint:'connect laptop\nssh -o PubkeyAuthentication=no ops@10.10.20.10', check:()=>!!world.events.pw_refused },
  ]});

const TLS_CONF=`server {
    listen 80 default_server;
    server_name web-01.rackroom.local;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name web-01.rackroom.local;
    ssl_certificate /etc/ssl/certs/web-01.crt;
    ssl_certificate_key /etc/ssl/private/web-01.key;
    root /var/www/html;
    index index.html;
}
`;
lab({ id:'tls', ...SEC, title:'Encrypt it: HTTPS for nginx',
  brief:[ "The site on <code>web-01</code> still speaks plain HTTP. Anyone on the path can read it, or change it.",
    "Create a certificate for <code>web-01.rackroom.local</code>, teach nginx to use it on port 443, and send visitors on port 80 there with a permanent redirect.",
    "This certificate is self-signed, so browsers will not trust it. In production a certificate authority such as Let's Encrypt signs it; the nginx part stays the same. Always run <code>nginx -t</code> before a reload." ],
  setup(){ const d=linuxOnline(); d.services.nginx={installed:true,running:true,enabled:true}; seedNginx(d); host1(d); },
  objectives:[
    {id:'cert', text:'Create a certificate and key for web-01.rackroom.local', hint:'sudo openssl req -x509 -newkey rsa:2048 -nodes -days 365 -keyout /etc/ssl/private/web-01.key -out /etc/ssl/certs/web-01.crt -subj "/CN=web-01.rackroom.local"', check:()=>Object.values(D().fs).some(n=>n.cn==='web-01.rackroom.local') },
    {id:'conf', text:'Configure nginx for HTTPS on 443 and a redirect from 80', hint:`sudo nano ${NGX}\n(replace the whole file with:)\n${TLS_CONF.trimEnd()}`, check:()=>{ const r=nginxParse(); return !r.err&&r.sites.some(s=>s.listen.some(l=>l[0]===443&&l[1]))&&r.sites.some(s=>s.listen.some(l=>l[0]===80)&&s.ret&&s.ret[0]==='301'&&/^https:/.test(s.ret[1]||'')); } },
    {id:'test', text:'Test the configuration before using it', hint:'sudo nginx -t', check:()=>!!world.events.nginx_tested&&/443/.test(world.events.nginx_tested) },
    {id:'live', text:'Reload nginx', hint:'sudo systemctl reload nginx', check:()=>!!D().nginxTls&&!!D().nginxRet&&D().services.nginx.running },
    {id:'https', text:'Confirm the site answers over HTTPS', hint:'curl -kI https://localhost', check:()=>!!world.events.https_ok },
    {id:'redirect', text:'Confirm plain HTTP is redirected', hint:'curl -I http://localhost', check:()=>!!world.events.redirect_ok },
  ]});

const COLLEAGUE='10.10.20.77';
const JAIL='[DEFAULT]\nignoreip = 127.0.0.1/8 10.10.20.0/24\n\n[sshd]\nenabled = true\nmaxretry = 4\nfindtime = 10m\nbantime = 1h\n';
const f2bOn=()=>{ const s=D().services.fail2ban, f=D().f2b; return !!s&&s.running&&!!f&&f.conf.enabled; };
lab({ id:'fail2ban', ...SEC, title:'Ban the bots automatically', threat:ATTACKER,
  brief:[ "Bots try passwords on <code>web-01</code> around the clock. You could block each address by hand, but by the time you read the log they have moved on.",
    "Install <code>fail2ban</code> and give it a jail for <code>sshd</code> in <code>/etc/fail2ban/jail.local</code>: at most 5 failures, and a ban of at least one hour.",
    "Watch out: Rina from the office network (<code>10.10.20.77</code>) mistyped her password a few times this morning. Your rule must not lock out the office, <code>10.10.20.0/24</code>." ],
  setup(){ const d=linuxOnline(); const L=[]; for(let i=0;i<14;i++) L.push(`Oct  4 02:${String(10+i)}:07 web-01 sshd[${1500+i}]: Failed password for invalid user ${['admin','oracle','test','git'][i%4]} from ${ATTACKER} port ${40100+i} ssh2`); for(let i=0;i<5;i++) L.push(`Oct  4 08:0${i}:41 web-01 sshd[${1700+i}]: Failed password for rina from ${COLLEAGUE} port ${51200+i} ssh2`); L.push(`Oct  4 08:06:02 web-01 sshd[1706]: Accepted password for rina from ${COLLEAGUE} port 51206 ssh2`); d.fs['/var/log/auth.log']=F(L.join('\n')+'\n'); host1(d); },
  evidence(shown){ if(/Banned IP list:.*203\.0\.113\.66/.test(shown)) world.events.saw_ban=true; },
  objectives:[
    {id:'install', text:'Install fail2ban', hint:'sudo apt install fail2ban', check:()=>!!D().services.fail2ban },
    {id:'jail', text:'Write the sshd jail, with the office network ignored', hint:`sudo nano /etc/fail2ban/jail.local\n(write this file:)\n${JAIL.trimEnd()}`, check:()=>{ const c=iniParse(fileText('/etc/fail2ban/jail.local')), j={...(c.DEFAULT||{}),...(c.sshd||{})}; return !c.err&&/^(true|yes|1)$/i.test(j.enabled||'')&&+j.maxretry>0&&+j.maxretry<=5&&(secs(j.bantime||'')>=3600||secs(j.bantime||'')===-1)&&(j.ignoreip||'').split(/[\s,]+/).some(s=>isIP(s.split('/')[0])&&inNet(COLLEAGUE,s)&&!inNet(ATTACKER,s)); } },
    {id:'run', text:'Start fail2ban now and at boot', hint:'sudo systemctl enable --now fail2ban', check:()=>f2bOn()&&D().services.fail2ban.enabled },
    {id:'see', text:'Confirm the attacker is banned', hint:'sudo fail2ban-client status sshd', check:()=>!!world.events.saw_ban&&f2bOn() },
    {id:'office', text:'Make sure the office address 10.10.20.77 is not banned', hint:'sudo systemctl restart fail2ban\nsudo fail2ban-client status sshd', check:()=>f2bOn()&&!!world.events.saw_ban&&D().f2b.banned.includes(ATTACKER)&&!D().f2b.banned.includes(COLLEAGUE)&&D().f2b.conf.ignore.some(s=>isIP(s.split('/')[0])&&inNet(COLLEAGUE,s)) },
  ]});

/* --------------------------------- DevOps -------------------------------- */
const COMPOSE_BAD=`services:
  web:
    image: registry.local/shop-web:2.1
    ports:
      - "8080:80"
    environment:
      DB_HOST: localhost
      DB_PASSWORD: river-otter-42
    depends_on:
      - db

  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: river-otter-42
`;
const COMPOSE_GOOD=COMPOSE_BAD.replace('DB_HOST: localhost','DB_HOST: db'), COMPOSE_VOL=COMPOSE_GOOD+'    volumes:\n      - db-data:/var/lib/postgresql/data\n\nvolumes:\n  db-data:\n';
const shopC=s=>(D().docker.containers||[]).find(c=>c.project==='shop'&&c.svc===s);
lab({ id:'compose', ...DEV, title:'Two containers, one file',
  brief:[ "The shop needs a web container and a database. <code>~/shop/compose.yaml</code> describes both, but the web container stops right after it starts.",
    "Start the stack, read the logs, and fix the connection. Inside a container, <code>localhost</code> means that container itself. Other services are reached by their service name.",
    "One more trap: the database writes inside its own container, so the data disappears with it. Give it a named volume on <code>/var/lib/postgresql/data</code>." ],
  setup(){ const d=linuxOnline(); d.fs['/home/ops/shop']=DIR(); d.fs['/home/ops/shop/compose.yaml']=F(COMPOSE_BAD); host1(d); },
  evidence(shown){ if(/connection to server at .*failed|could not translate host/.test(shown)) world.events.saw_dberr=true; if(/"database":"connected"/.test(shown)) world.events.shop_ok=true; },
  objectives:[
    {id:'up', text:'Start the stack in the background', hint:'cd shop\ndocker compose up -d', check:()=>!!world.events.compose_up },
    {id:'logs', text:'Read why the web container stopped', hint:'docker compose logs web', check:()=>!!world.events.saw_dberr },
    {id:'fix', text:'Point web at the database service and start again', hint:'nano compose.yaml\n(change  DB_HOST: localhost  to  DB_HOST: db)\ndocker compose up -d', check:()=>{ const c=shopC('web'); return !!c&&c.running; } },
    {id:'volume', text:'Keep the database files in a named volume', hint:'nano compose.yaml\n(under the db service, at the same depth as "image", add:)\n    volumes:\n      - db-data:/var/lib/postgresql/data\n(and at the very end, without indentation:)\nvolumes:\n  db-data:\ndocker compose up -d', check:()=>{ const c=shopC('db'); return !!c&&c.running&&c.vols.some(v=>/^[A-Za-z][\w.-]*:\/var\/lib\/postgresql\/data\/?$/.test(v)); } },
    {id:'verify', text:'Confirm the shop answers on port 8080', hint:'curl http://localhost:8080', check:()=>!!world.events.shop_ok&&!!shopC('web')&&shopC('web').running },
  ]});

function monPair(){ const w=linuxOnline(), m=freshLinux('mon-01'); w.services.nginx={installed:true,running:true,enabled:true}; w.firewall={enabled:true,rules:[{to:'22/tcp',action:'ALLOW',from:'Anywhere',port:22,proto:'tcp'},{to:'80/tcp',action:'ALLOW',from:'Anywhere',port:80,proto:'tcp'}]}; Object.assign(m.interfaces.eth0,{up:true,ip:'10.10.20.30',cidr:24,mac:'52:54:00:9a:7c:30'}); m.routes=[{default:true,via:GATEWAY}]; seedProm(m); world.devices={'web-01':w,'mon-01':m}; world.activeId='web-01'; return {w,m}; }
const EXPORTER='prometheus-node-exporter', NODE_JOB="  - job_name: node\n    static_configs:\n      - targets: ['10.10.20.10:9100']\n";
const webTarget=()=>((world.devices['mon-01'].prom||{}).jobs||[]).some(j=>j.targets.includes('10.10.20.10:9100'));
lab({ id:'monitoring', ...DEV, title:'See it before your users do',
  brief:[ "Last month the disk on <code>web-01</code> filled up and customers noticed first. This time the server gets monitoring: Prometheus already runs on <code>mon-01</code> (<code>10.10.20.30</code>), but it only watches itself.",
    "Install the node exporter on <code>web-01</code>, which publishes the machine's numbers on port 9100. Then add <code>10.10.20.10:9100</code> as a target in <code>/etc/prometheus/prometheus.yml</code> on <code>mon-01</code>.",
    "The firewall on <code>web-01</code> only lets SSH and HTTP in. Open 9100 for <code>mon-01</code> alone: metrics tell an attacker a lot about a server. You are done when the query <code>up</code> returns 1." ],
  setup(){ monPair(); },
  evidence(shown){ if(/^node_\w+(\{[^}]*\})? \S+/m.test(shown)) world.events.saw_metrics=true; if(/up\{instance="10\.10\.20\.10:9100"[^}]*\} => 1\b/.test(shown)||/"instance":"10\.10\.20\.10:9100"[^}]*\},"value":\[[\d.]+,"1"\]/.test(shown)&&/"__name__":"up"/.test(shown)) world.events.saw_up=true; },
  objectives:[
    {id:'exporter', text:'On web-01, install and start the node exporter', hint:'connect web-01\nsudo apt install prometheus-node-exporter\nsudo systemctl enable --now prometheus-node-exporter', check:()=>{ const s=world.devices['web-01'].services[EXPORTER]; return !!s&&s.running&&s.enabled; } },
    {id:'metrics', text:'Look at the metrics it publishes', hint:'connect web-01\ncurl -s http://localhost:9100/metrics | grep node_filesystem', check:()=>!!world.events.saw_metrics },
    {id:'firewall', text:'Allow port 9100 from mon-01 only', hint:'connect web-01\nsudo ufw allow from 10.10.20.30 to any port 9100 proto tcp', check:()=>{ const w=world.devices['web-01']; return w.firewall.enabled&&fwAllows(w,'10.10.20.30',9100)&&!fwAllows(w,'10.10.20.99',9100); } },
    {id:'scrape', text:'On mon-01, add web-01 as a target, check the file, and reload', hint:`connect mon-01\nsudo nano /etc/prometheus/prometheus.yml\n(add at the end of scrape_configs, with the same indentation:)\n${NODE_JOB.trimEnd()}\npromtool check config /etc/prometheus/prometheus.yml\nsudo systemctl reload prometheus`, check:()=>webTarget()&&/10\.10\.20\.10:9100/.test(world.events.prom_checked||'')&&world.devices['mon-01'].services.prometheus.running },
    {id:'up', text:'Ask Prometheus whether web-01 is up', hint:'connect mon-01\npromtool query instant http://localhost:9090 up', check:()=>!!world.events.saw_up },
  ]});

const RULES=`groups:
  - name: web
    rules:
      - alert: InstanceDown
        expr: up == 0
        for: 1m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} does not answer"
`;
const downRule=()=>((world.devices['mon-01'].prom||{}).rules||[]).find(r=>/^up(\{[^}]*\})?\s*(==\s*0|!=\s*1|<\s*1)$/.test(r.expr.trim())&&r.wait>=60&&r.wait<=600);
lab({ id:'alerting', ...DEV, title:'An alert worth waking up for',
  brief:[ "The graphs are fine, but nobody looks at graphs at 3 a.m. Prometheus on <code>mon-01</code> has to raise its hand when a server disappears.",
    "Write a rule in <code>/etc/prometheus/rules/web.yml</code>: an alert when <code>up == 0</code> for at least one minute, with the label <code>severity: page</code>. The <code>for:</code> keeps one lost packet from waking anyone.",
    "Then test it like a fire drill: stop the exporter on <code>web-01</code>, watch the alert go from <i>pending</i> to <i>firing</i>, and bring the exporter back. <code>sleep 60</code> moves the lab clock without the wait." ],
  setup(){ const {w,m}=monPair(); APT[EXPORTER].setup(w); w.packages.push(EXPORTER); Object.assign(w.services[EXPORTER],{running:true,enabled:true}); w.firewall.rules.push({to:'9100/tcp',action:'ALLOW',from:'10.10.20.30',port:9100,proto:'tcp'}); m.fs['/etc/prometheus/prometheus.yml'].c=PROM_YML+NODE_JOB; m.prom.jobs=promConfig(m,'/etc/prometheus/prometheus.yml').jobs; world.activeId='mon-01'; },
  evidence(shown){ const e=world.events; if(world.activeId!=='mon-01'||!downRule()) return; if(/alertstate="firing"/.test(shown)&&/10\.10\.20\.10:9100/.test(shown)||/"state":"firing"/.test(shown)) e.saw_firing=true; },
  objectives:[
    {id:'rule', text:'Write the alert rule and check it', hint:`connect mon-01\nsudo nano /etc/prometheus/rules/web.yml\n(write this file:)\n${RULES.trimEnd()}\npromtool check rules /etc/prometheus/rules/web.yml`, check:()=>!!world.events.rules_ok&&/severity:\s*["']?page/.test(world.events.rules_ok)&&/\bup\b/.test(world.events.rules_ok) },
    {id:'load', text:'Load the rule into Prometheus', hint:'connect mon-01\nsudo systemctl reload prometheus', check:()=>{ const r=downRule(); return !!r&&r.labels.severity==='page'; } },
    {id:'break', text:'Fire drill: stop the exporter on web-01', hint:'connect web-01\nsudo systemctl stop prometheus-node-exporter', check:()=>!!world.events.drill||(!!downRule()&&!world.devices['web-01'].services[EXPORTER].running&&(world.events.drill=true)) },
    {id:'fire', text:'On mon-01, see the alert reach the state firing', hint:'connect mon-01\npromtool query instant http://localhost:9090 ALERTS\nsleep 60\npromtool query instant http://localhost:9090 ALERTS', check:()=>!!world.events.saw_firing },
    {id:'clear', text:'Bring the exporter back and see the alert clear', hint:'connect web-01\nsudo systemctl start prometheus-node-exporter\nconnect mon-01\npromtool query instant http://localhost:9090 ALERTS', check:()=>!!world.events.saw_firing&&/^ALERTS/.test(world.events.empty_query||'')&&world.devices['web-01'].services[EXPORTER].running },
  ]});

Object.assign(LAB_KIT,{RULES,F,DIR,V,rtr,swt,pcDev,srvDev,monPair,seedShop,host1,UNIT_BAD,NODE_JOB,EXPORTER,shopC,downRule});

/* --------------------------------- order --------------------------------- */
/* Each track is a series: later labs build on earlier ones, and "Next lab" follows this list. */
const SERIES=[ 'orientation','netbringup','permissions','users','service','diskfull','backup','slow',
  'router','staticroute','vlans','intervlan','acl','dhcpnat','ospf','netdebug',
  'harden','iptables','sshkeys','tls','fail2ban','incident','forensics','eradicate',
  'deploy','docker','compose','gitci','k8s','terraform','monitoring','alerting' ];
MISSIONS.sort((a,b)=>SERIES.indexOf(a.id)-SERIES.indexOf(b.id));
}
