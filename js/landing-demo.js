/* Recorded from the game engine by tests/landing-record.js. Do not edit by hand. */
const DEMO = [
 {
  "lab": "netbringup",
  "shown": 1,
  "topo": {
   "box": "0 0 270 154",
   "svg": "<line class=\"tl tl-up\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-down\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-down\" x=\"144\" y=\"107.5\" text-anchor=\"start\">eth0 down</text><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn off\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">no address</text></g>"
  },
  "steps": [
   {
    "p": "ops@web-01:~$ ",
    "c": "ping -c 2 10.10.20.1",
    "o": [
     [
      "err",
      "ping: connect: Network is unreachable"
     ]
    ]
   },
   {
    "p": "ops@web-01:~$ ",
    "c": "ip link set eth0 up",
    "o": [
     [
      "err",
      "RTNETLINK answers: Operation not permitted   (try: sudo ip link set eth0 up)"
     ]
    ]
   },
   {
    "p": "ops@web-01:~$ ",
    "c": "sudo ip addr add 10.10.20.10/24 dev eth0",
    "o": [],
    "topo": {
     "box": "0 0 270 154",
     "svg": "<line class=\"tl tl-up\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-down\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-down\" x=\"144\" y=\"107.5\" text-anchor=\"start\">eth0 down</text><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn off\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">10.10.20.10</text></g>"
    }
   },
   {
    "p": "ops@web-01:~$ ",
    "c": "sudo ip link set eth0 up",
    "o": [],
    "topo": {
     "box": "0 0 270 154",
     "svg": "<line class=\"tl tl-up\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-idle\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-idle\" x=\"144\" y=\"107.5\" text-anchor=\"start\">no default route</text><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn on\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">10.10.20.10</text></g>"
    }
   },
   {
    "p": "ops@web-01:~$ ",
    "c": "ping -c 2 10.10.20.1",
    "o": [
     [
      "out",
      "PING 10.10.20.1 (10.10.20.1) 56(84) bytes of data."
     ],
     [
      "out",
      "64 bytes from 10.10.20.1: icmp_seq=1 ttl=64 time=0.300 ms"
     ],
     [
      "out",
      "64 bytes from 10.10.20.1: icmp_seq=2 ttl=64 time=0.668 ms"
     ],
     [
      "out",
      ""
     ],
     [
      "out",
      "--- 10.10.20.1 ping statistics ---"
     ],
     [
      "ok",
      "2 packets transmitted, 2 received, 0% packet loss, time 1015ms"
     ],
     [
      "ok",
      "rtt min/avg/max/mdev = 0.312/0.401/0.498/0.052 ms"
     ]
    ]
   }
  ]
 },
 {
  "lab": "vlans",
  "shown": 3,
  "topo": {
   "box": "0 0 270 154",
   "svg": "<line class=\"tl tl-idle\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><text class=\"tt tt-idle\" x=\"144\" y=\"51.5\" text-anchor=\"start\">no trunk</text><line class=\"tl tl-idle\" x1=\"135\" y1=\"76\" x2=\"68\" y2=\"132\"/><text class=\"tt tt-idle\" x=\"92.5\" y=\"107.5\" text-anchor=\"end\">VLAN 1</text><line class=\"tl tl-idle\" x1=\"135\" y1=\"76\" x2=\"202\" y2=\"132\"/><text class=\"tt tt-idle\" x=\"177.5\" y=\"107.5\" text-anchor=\"start\">VLAN 1</text><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"18.5\" text-anchor=\"middle\">router</text><text class=\"ns\" x=\"135\" y=\"30\" text-anchor=\"middle\">uplink</text></g><g class=\"tn on\"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">SW1</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">L2 switch</text></g><g class=\"tn \"><rect x=\"16\" y=\"117\" width=\"104\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"68\" y=\"130.5\" text-anchor=\"middle\">PC 1</text><text class=\"ns\" x=\"68\" y=\"142\" text-anchor=\"middle\">Fa0/1</text></g><g class=\"tn \"><rect x=\"150\" y=\"117\" width=\"104\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"202\" y=\"130.5\" text-anchor=\"middle\">PC 2</text><text class=\"ns\" x=\"202\" y=\"142\" text-anchor=\"middle\">Fa0/2</text></g>"
  },
  "steps": [
   {
    "p": "SW1# ",
    "c": "configure terminal",
    "o": [
     [
      "sys",
      "Enter configuration commands, one per line.  End with CNTL/Z."
     ]
    ]
   },
   {
    "p": "SW1(config)# ",
    "c": "interface gi0/1",
    "o": []
   },
   {
    "p": "SW1(config-if)# ",
    "c": "switchport mode trunk",
    "o": [
     [
      "err",
      "Command rejected: An interface whose trunk encapsulation is \"Auto\" can not be configured to \"trunk\" mode."
     ],
     [
      "sys",
      "(set the encapsulation first:  switchport trunk encapsulation dot1q)"
     ]
    ]
   },
   {
    "p": "SW1(config-if)# ",
    "c": "switchport trunk encapsulation dot1q",
    "o": []
   },
   {
    "p": "SW1(config-if)# ",
    "c": "switchport mode trunk",
    "o": [
     [
      "ok",
      "%LINK-3-UPDOWN: Interface GigabitEthernet0/1, changed state to up"
     ]
    ],
    "topo": {
     "box": "0 0 270 154",
     "svg": "<line class=\"tl tl-up\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><text class=\"tt tt-up\" x=\"144\" y=\"51.5\" text-anchor=\"start\">trunk 802.1Q</text><line class=\"tl tl-idle\" x1=\"135\" y1=\"76\" x2=\"68\" y2=\"132\"/><text class=\"tt tt-idle\" x=\"92.5\" y=\"107.5\" text-anchor=\"end\">VLAN 1</text><line class=\"tl tl-idle\" x1=\"135\" y1=\"76\" x2=\"202\" y2=\"132\"/><text class=\"tt tt-idle\" x=\"177.5\" y=\"107.5\" text-anchor=\"start\">VLAN 1</text><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"18.5\" text-anchor=\"middle\">router</text><text class=\"ns\" x=\"135\" y=\"30\" text-anchor=\"middle\">uplink</text></g><g class=\"tn on\"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">SW1</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">L2 switch</text></g><g class=\"tn \"><rect x=\"16\" y=\"117\" width=\"104\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"68\" y=\"130.5\" text-anchor=\"middle\">PC 1</text><text class=\"ns\" x=\"68\" y=\"142\" text-anchor=\"middle\">Fa0/1</text></g><g class=\"tn \"><rect x=\"150\" y=\"117\" width=\"104\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"202\" y=\"130.5\" text-anchor=\"middle\">PC 2</text><text class=\"ns\" x=\"202\" y=\"142\" text-anchor=\"middle\">Fa0/2</text></g>"
    }
   },
   {
    "p": "SW1(config-if)# ",
    "c": "do show interfaces trunk",
    "o": [
     [
      "out",
      "Port        Mode             Encapsulation  Status        Native vlan"
     ],
     [
      "out",
      "Gi0/1       on               802.1q         trunking      1"
     ],
     [
      "out",
      ""
     ],
     [
      "out",
      "Port        Vlans allowed on trunk"
     ],
     [
      "out",
      "Gi0/1       1-4094"
     ]
    ]
   }
  ]
 },
 {
  "lab": "incident",
  "shown": 1,
  "topo": {
   "box": "0 0 270 154",
   "svg": "<line class=\"tl tl-up\" x1=\"72\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-up\" x=\"144\" y=\"107.5\" text-anchor=\"start\">eth0 up</text><line class=\"tl tl-attack\" x1=\"202\" y1=\"20\" x2=\"135\" y2=\"76\"/><g class=\"tn \"><rect x=\"18\" y=\"5\" width=\"108\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"72\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn on\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">10.10.20.10</text></g><g class=\"tn bad\"><rect x=\"144\" y=\"5\" width=\"116\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"202\" y=\"18.5\" text-anchor=\"middle\">attacker</text><text class=\"ns\" x=\"202\" y=\"30\" text-anchor=\"middle\">203.0.113.66</text></g>"
  },
  "steps": [
   {
    "p": "ops@web-01:~$ ",
    "c": "grep \"Failed password\" /var/log/auth.log | tail -n 3",
    "o": [
     [
      "out",
      "Oct  4 03:27:20 web-01 sshd[2120]: Failed password for admin from 203.0.113.66 port 40120 ssh2"
     ],
     [
      "out",
      "Oct  4 03:28:27 web-01 sshd[2121]: Failed password for invalid user root from 203.0.113.66 port 40121 ssh2"
     ],
     [
      "out",
      "Oct  4 03:29:40 web-01 sshd[2140]: message repeated 5 times: [ Failed password for root from 203.0.113.66 port 40122 ssh2]"
     ]
    ]
   },
   {
    "p": "ops@web-01:~$ ",
    "c": "grep \"Failed password\" /var/log/auth.log | grep -oE '([0-9]+\\.){3}[0-9]+' | sort | uniq -c",
    "o": [
     [
      "out",
      "     23 203.0.113.66"
     ]
    ]
   },
   {
    "p": "ops@web-01:~$ ",
    "c": "sudo ufw deny from 203.0.113.66",
    "o": [
     [
      "ok",
      "Rule added"
     ],
     [
      "sys",
      "(ufw matches top-down: on a real host, put this above your ALLOW rules with  sudo ufw insert 1 deny from 203.0.113.66)"
     ]
    ],
    "topo": {
     "box": "0 0 270 154",
     "svg": "<line class=\"tl tl-up\" x1=\"72\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-up\" x=\"144\" y=\"107.5\" text-anchor=\"start\">eth0 up</text><line class=\"tl tl-cut\" x1=\"202\" y1=\"20\" x2=\"135\" y2=\"76\"/><text class=\"tt tt-cut\" x=\"177.5\" y=\"51.5\" text-anchor=\"start\">blocked</text><g class=\"tn \"><rect x=\"18\" y=\"5\" width=\"108\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"72\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn on\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">10.10.20.10</text></g><g class=\"tn bad\"><rect x=\"144\" y=\"5\" width=\"116\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"202\" y=\"18.5\" text-anchor=\"middle\">attacker</text><text class=\"ns\" x=\"202\" y=\"30\" text-anchor=\"middle\">203.0.113.66</text></g>"
    }
   },
   {
    "p": "ops@web-01:~$ ",
    "c": "sudo ufw status",
    "o": [
     [
      "ok",
      "Status: active"
     ],
     [
      "ok",
      ""
     ],
     [
      "ok",
      "To                         Action      From"
     ],
     [
      "ok",
      "--                         ------      ----"
     ],
     [
      "ok",
      "22/tcp                     ALLOW       Anywhere"
     ],
     [
      "ok",
      "80/tcp                     ALLOW       Anywhere"
     ],
     [
      "ok",
      "Anywhere                   DENY        203.0.113.66"
     ]
    ]
   }
  ]
 },
 {
  "lab": "k8s",
  "shown": 1,
  "topo": {
   "box": "0 0 270 210",
   "svg": "<line class=\"tl tl-up\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-up\" x=\"144\" y=\"107.5\" text-anchor=\"start\">eth0 up</text><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"53\" y2=\"188\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"135\" y2=\"188\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"217\" y2=\"188\"/><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn on\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">10.10.20.10</text></g><g class=\"tn on\"><rect x=\"15\" y=\"173\" width=\"76\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"53\" y=\"192\" text-anchor=\"middle\">pod</text></g><g class=\"tn on\"><rect x=\"97\" y=\"173\" width=\"76\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"192\" text-anchor=\"middle\">pod</text></g><g class=\"tn on\"><rect x=\"179\" y=\"173\" width=\"76\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"217\" y=\"192\" text-anchor=\"middle\">pod</text></g>"
  },
  "steps": [
   {
    "p": "ops@web-01:~/deploy$ ",
    "c": "kubectl set image deployment/web web=registry.local/company-web:1.1",
    "o": [
     [
      "out",
      "deployment.apps/web image updated"
     ]
    ],
    "topo": {
     "box": "0 0 270 210",
     "svg": "<line class=\"tl tl-up\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-up\" x=\"144\" y=\"107.5\" text-anchor=\"start\">eth0 up</text><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"35.25\" y2=\"188\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"101.75\" y2=\"188\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"168.25\" y2=\"188\"/><line class=\"tl tl-down\" x1=\"135\" y1=\"132\" x2=\"234.75\" y2=\"188\"/><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn on\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">10.10.20.10</text></g><g class=\"tn on\"><rect x=\"5\" y=\"173\" width=\"60.5\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"35.25\" y=\"192\" text-anchor=\"middle\">pod</text></g><g class=\"tn on\"><rect x=\"71.5\" y=\"173\" width=\"60.5\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"101.75\" y=\"192\" text-anchor=\"middle\">pod</text></g><g class=\"tn on\"><rect x=\"138\" y=\"173\" width=\"60.5\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"168.25\" y=\"192\" text-anchor=\"middle\">pod</text></g><g class=\"tn off\"><rect x=\"204.5\" y=\"173\" width=\"60.5\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"234.75\" y=\"192\" text-anchor=\"middle\">pod</text></g>"
    }
   },
   {
    "p": "ops@web-01:~/deploy$ ",
    "c": "kubectl get pods",
    "o": [
     [
      "out",
      "NAME                  READY   STATUS             RESTARTS   AGE"
     ],
     [
      "out",
      "web-xsxh699v2-b7khz   1/1     Running            0          2m"
     ],
     [
      "out",
      "web-xsxh699v2-sl22s   1/1     Running            0          2m"
     ],
     [
      "out",
      "web-xsxh699v2-xw5jn   1/1     Running            0          2m"
     ],
     [
      "warn",
      "web-nbwhj29ps-zxcxq   0/1     ImagePullBackOff   0          40s"
     ]
    ]
   },
   {
    "p": "ops@web-01:~/deploy$ ",
    "c": "kubectl rollout undo deployment/web",
    "o": [
     [
      "out",
      "deployment.apps/web rolled back"
     ]
    ],
    "topo": {
     "box": "0 0 270 210",
     "svg": "<line class=\"tl tl-up\" x1=\"135\" y1=\"20\" x2=\"135\" y2=\"76\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"76\" x2=\"135\" y2=\"132\"/><text class=\"tt tt-up\" x=\"144\" y=\"107.5\" text-anchor=\"start\">eth0 up</text><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"53\" y2=\"188\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"135\" y2=\"188\"/><line class=\"tl tl-up\" x1=\"135\" y1=\"132\" x2=\"217\" y2=\"188\"/><g class=\"tn \"><rect x=\"73\" y=\"5\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"24\" text-anchor=\"middle\">internet</text></g><g class=\"tn \"><rect x=\"73\" y=\"61\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"74.5\" text-anchor=\"middle\">gateway</text><text class=\"ns\" x=\"135\" y=\"86\" text-anchor=\"middle\">10.10.20.1</text></g><g class=\"tn on\"><rect x=\"73\" y=\"117\" width=\"124\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"130.5\" text-anchor=\"middle\">web-01</text><text class=\"ns\" x=\"135\" y=\"142\" text-anchor=\"middle\">10.10.20.10</text></g><g class=\"tn on\"><rect x=\"15\" y=\"173\" width=\"76\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"53\" y=\"192\" text-anchor=\"middle\">pod</text></g><g class=\"tn on\"><rect x=\"97\" y=\"173\" width=\"76\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"135\" y=\"192\" text-anchor=\"middle\">pod</text></g><g class=\"tn on\"><rect x=\"179\" y=\"173\" width=\"76\" height=\"30\" rx=\"4\"/><text class=\"nl\" x=\"217\" y=\"192\" text-anchor=\"middle\">pod</text></g>"
    }
   },
   {
    "p": "ops@web-01:~/deploy$ ",
    "c": "kubectl get pods",
    "o": [
     [
      "out",
      "NAME                  READY   STATUS    RESTARTS   AGE"
     ],
     [
      "out",
      "web-xsxh699v2-b7khz   1/1     Running   0          2m"
     ],
     [
      "out",
      "web-xsxh699v2-sl22s   1/1     Running   0          2m"
     ],
     [
      "out",
      "web-xsxh699v2-xw5jn   1/1     Running   0          2m"
     ]
    ]
   }
  ]
 }
];
