#!/bin/bash
# Ubuntu 24.04. Run once as root in a fresh Lightsail instance.
set -euo pipefail
umask 077
cd /opt/noeulcl
export DEBIAN_FRONTEND=noninteractive
if ! /usr/bin/python3 -c 'from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey'; then
  apt-get -o Acquire::Retries=3 update
  apt-get -o Acquire::Retries=3 install -y --no-install-recommends python3-cryptography
fi
if ! id -u noeul-gateway >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin noeul-gateway
fi
if [ ! -f gateway.key ]; then
  openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -x509 -sha256 -days 730 \
    -subj '/CN=egress.noeulcl.internal' -addext 'subjectAltName=DNS:egress.noeulcl.internal' \
    -keyout gateway.key -out gateway.crt
fi
chown root:noeul-gateway /opt/noeulcl gateway.py gateway.key gateway.crt verifier
chmod 750 /opt/noeulcl
chmod 640 gateway.py gateway.key gateway.crt verifier
cat >/etc/systemd/system/noeulcl.service <<'UNIT'
[Unit]
Description=NoeulCL authenticated marketplace egress
Wants=network-online.target
After=network-online.target
[Service]
Type=simple
WorkingDirectory=/opt/noeulcl
ExecStart=/usr/bin/python3 -IB /opt/noeulcl/gateway.py
User=noeul-gateway
Group=noeul-gateway
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
PrivateTmp=true
PrivateDevices=true
ProtectSystem=strict
ProtectHome=true
ProtectKernelTunables=true
ProtectControlGroups=true
ProtectKernelModules=true
ProtectKernelLogs=true
ProtectClock=true
RestrictSUIDSGID=true
RestrictNamespaces=true
RestrictAddressFamilies=AF_INET AF_UNIX
LockPersonality=true
SystemCallArchitectures=native
MemoryMax=160M
TasksMax=40
Restart=on-failure
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
chmod 644 /etc/systemd/system/noeulcl.service
systemctl daemon-reload
systemctl enable --now noeulcl.service
openssl x509 -in gateway.crt -outform DER | sha256sum | cut -d' ' -f1 >/etc/noeulcl-fingerprint
chmod 644 /etc/noeulcl-fingerprint
systemctl is-active noeulcl.service
