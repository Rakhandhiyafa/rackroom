/* The exact commands that complete every lab. A step is a command string, or
   {nano, from, to} for an edit made in the editor (from:null replaces the whole buffer). */
"use strict";
module.exports = {
  orientation: ['pwd', 'ls', 'whoami', 'ip a'],
  netbringup: ['sudo ip addr add 10.10.20.10/24 dev eth0', 'sudo ip link set eth0 up', 'sudo ip route add default via 10.10.20.1', 'ping 10.10.20.1'],
  deploy: ['sudo apt install nginx', 'sudo systemctl start nginx', 'sudo systemctl enable nginx', 'curl http://localhost'],
  harden: ['sudo ufw allow 22/tcp', 'sudo ufw allow 80/tcp', 'sudo ufw enable', { nano: 'sudo nano /etc/ssh/sshd_config', from: 'PermitRootLogin prohibit-password', to: 'PermitRootLogin no' }, 'sudo systemctl restart ssh'],
  iptables: ['sudo iptables -A INPUT -i lo -j ACCEPT', 'sudo iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT', 'sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT', 'sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT', 'sudo iptables -P INPUT DROP', 'sudo iptables -L -n'],
  router: ['enable', 'configure terminal', 'hostname CORE', 'interface gig0/0', 'ip address 10.10.20.1 255.255.255.0', 'no shutdown', 'end', 'write memory'],
  staticroute: ['configure terminal', 'ip route 192.168.2.0 255.255.255.0 10.0.12.2', 'end', 'ping 192.168.2.1', 'write memory', 'connect R2', 'configure terminal', 'ip route 192.168.1.0 255.255.255.0 10.0.12.1', 'end', 'ping 192.168.1.1', 'write memory'],
  vlans: ['configure terminal', 'vlan 10', ' name SALES', 'vlan 20', ' name ENG', 'exit', 'interface fa0/1', ' switchport mode access', ' switchport access vlan 10', 'interface fa0/2', ' switchport mode access', ' switchport access vlan 20', 'interface gi0/1', ' switchport trunk encapsulation dot1q', ' switchport mode trunk', 'end', 'write memory'],
  docker: ['cd app', './run-ci.sh', 'docker build -t company-web:1.0 .', 'docker run -d -p 8080:80 --name web company-web:1.0', 'curl http://localhost:8080', 'docker tag company-web:1.0 registry.local/company-web:1.0', 'docker push registry.local/company-web:1.0'],
  incident: ['grep Failed /var/log/auth.log', 'sudo ufw deny from 203.0.113.66', 'sudo ufw status'],
  forensics: ['grep Accepted /var/log/auth.log', 'grep -i sqlmap /var/log/nginx/access.log', 'cat /etc/cron.d/apache-backup', 'grep :0: /etc/passwd', 'sudo ufw deny from 198.51.100.23'],
  diskfull: ['df -h', 'sudo du -ah /var/log | sort -rh | head -n 5', 'sudo truncate -s 0 /var/log/reporting/debug.log', 'sudo systemctl restart nginx', 'curl http://localhost', { nano: 'sudo nano /etc/logrotate.d/reporting', from: null, to: '/var/log/reporting/*.log {\n  size 100M\n  rotate 5\n  compress\n}\n' }],
  eradicate: ['sudo rm /etc/cron.d/apache-backup', 'sudo userdel -f support', 'sudo passwd -l webadmin', { nano: 'sudo nano /etc/ssh/sshd_config', from: 'PasswordAuthentication yes', to: 'PasswordAuthentication no' }, 'sudo systemctl restart ssh', "awk -F: '$3 == 0' /etc/passwd"],
  gitci: ['cd shop-api', './run-ci.sh', 'git checkout -b fix/tax-rate', { nano: 'nano pricing.py', from: 'TAX_RATE = 0.011', to: 'TAX_RATE = 0.11' }, './run-ci.sh', 'git add pricing.py', 'git commit -m "Fix tax rate"', 'git push -u origin fix/tax-rate'],
  k8s: ['cd deploy', 'kubectl get nodes', 'kubectl apply -f web.yaml', 'kubectl scale deployment web --replicas=3', 'kubectl set image deployment/web web=registry.local/company-web:1.1', 'kubectl get pods', 'kubectl rollout undo deployment/web', 'kubectl rollout status deployment/web'],
  terraform: ['cd infra', 'terraform init', 'terraform plan', 'terraform apply', 'yes', { nano: 'nano variables.tf', from: 'default = 2', to: 'default = 3' }, 'terraform apply', 'yes', 'terraform plan'],
  ...require('./solutions-series')
};
