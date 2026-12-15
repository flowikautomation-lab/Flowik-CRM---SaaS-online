#!/usr/bin/env bash
set -euo pipefail

# FLOWIK CRM — Ubuntu/Debian VPS Hardening Script (n8n + WAHA Host)
# Run as root after copying your SSH public key to /root/.ssh/authorized_keys or deploy user.

echo "[1/5] Enforcing SSH key-only authentication..."
cat <<'EOF' > /etc/ssh/sshd_config.d/99-flowik-hardening.conf
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PermitRootLogin prohibit-password
PubkeyAuthentication yes
AllowTcpForwarding no
X11Forwarding no
MaxAuthTries 3
EOF
systemctl reload ssh || systemctl reload sshd

echo "[2/5] Configuring UFW firewall (least privilege)..."
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH key-only'
ufw allow 80/tcp comment 'ACME HTTP challenge'
ufw allow 443/tcp comment 'Caddy TLS reverse proxy'
# WAHA (port 3001) MUST NEVER be public — restrict strictly to private VPN/App egress IPs
# Replace <VERCEL_OR_VPN_CIDR> before enabling:
# ufw allow from <VERCEL_OR_VPN_CIDR> to any port 3001 proto tcp
ufw deny 3001/tcp comment 'Block public access to WAHA'
ufw deny 5678/tcp comment 'Block direct access to n8n outside Caddy TLS'
ufw --force enable

echo "[3/5] Configuring fail2ban..."
apt-get update -y
apt-get install -y fail2ban unattended-upgrades apt-listchanges
cat <<'EOF' > /etc/fail2ban/jail.d/sshd.local
[sshd]
enabled = true
port = ssh
filter = sshd
maxretry = 4
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban

echo "[4/5] Enabling automatic security updates..."
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "[5/5] VPS hardening complete. Verify ufw status verbose & ss -tulpn."
