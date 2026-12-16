#!/bin/bash
# Sets up (or re-checks) the Wordhoard server. Google Compute Engine runs this as
# root every time the machine boots; create-server.sh installs it. Safe to re-run.
#
# What it sets up:
#   - Node.js 22 and the Wordhoard server (a single file from the repo's "latest" release)
#   - Caddy in front of it for HTTPS, at https://<ip-with-dashes>.sslip.io
#     (or at your own domain if the machine has a "wordlace-domain" metadata value)
#   - auto-update: checks the latest release every 5 minutes, rolls back if a new one won't start
#   - daily database backups (last 14 kept) in /var/lib/wordlace/backups
#   - 1 GB of swap, since the free machine only has 1 GB of memory
set -euo pipefail
exec >>/var/log/wordlace-setup.log 2>&1
echo "=== $(date -Is) Wordhoard setup starting"

md() { curl -fsS -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/$1"; }
REPO="$(md instance/attributes/wordlace-repo)"
DOMAIN="$(md instance/attributes/wordlace-domain 2>/dev/null || true)"
if [ -z "$DOMAIN" ]; then
  IP="$(md instance/network-interfaces/0/access-configs/0/external-ip)"
  DOMAIN="${IP//./-}.sslip.io"
fi

# --- Swap -------------------------------------------------------------------
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi
swapon -a || true

# --- Packages -----------------------------------------------------------------
if ! command -v caddy >/dev/null || ! command -v sqlite3 >/dev/null; then
  apt-get update -y
  DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates xz-utils sqlite3 gnupg
  if ! DEBIAN_FRONTEND=noninteractive apt-get install -y caddy; then
    # Not in this Debian's own repository: use Caddy's official one.
    curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt >/etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y
    DEBIAN_FRONTEND=noninteractive apt-get install -y caddy
  fi
fi

# --- Node.js 22 -------------------------------------------------------------
if ! /usr/local/bin/node --version 2>/dev/null | grep -q '^v22\.'; then
  FILE="$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -o 'node-v22[^ ]*-linux-x64\.tar\.xz' | head -1)"
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$FILE" | tar -xJ -C /usr/local --strip-components=1
fi
echo "Node $(/usr/local/bin/node --version)"

# --- User and folders ---------------------------------------------------------
id wordlace >/dev/null 2>&1 || useradd --system --home-dir /var/lib/wordlace --shell /usr/sbin/nologin wordlace
mkdir -p /opt/wordlace/releases /var/lib/wordlace/backups /etc/wordlace
chown wordlace:wordlace /var/lib/wordlace
echo "$REPO" >/etc/wordlace/repo

# --- Helper scripts -----------------------------------------------------------
cat >/usr/local/bin/wordlace-backup <<'SCRIPT'
#!/bin/bash
# Copies the database safely while the server runs. Keeps the 14 newest copies.
set -euo pipefail
db=/var/lib/wordlace/wordlace.sqlite
[ -f "$db" ] || exit 0
out="/var/lib/wordlace/backups/wordlace-$(date +%F-%H%M)-${1:-daily}.sqlite"
sqlite3 "$db" ".backup '$out'"
gzip -f "$out"
ls -1t /var/lib/wordlace/backups/*.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
SCRIPT

cat >/usr/local/bin/wordlace-update <<'SCRIPT'
#!/bin/bash
# Installs the newest server from the repo's "latest" GitHub release, if it changed.
set -euo pipefail
BASE="${WORDLACE_RELEASE_URL:-https://github.com/$(cat /etc/wordlace/repo)/releases/latest/download}"
ROOT="${WORDLACE_ROOT:-/opt/wordlace}"
STATE="${WORDLACE_STATE:-/var/lib/wordlace}"
PORT="${PORT:-8787}"

latest="$(curl -fsSL --retry 3 "$BASE/version.txt" 2>/dev/null | tr -d '[:space:]')" || { echo "No release to install yet"; exit 0; }
[ -n "$latest" ] || exit 0
current="$(tr -d '[:space:]' 2>/dev/null <"$ROOT/current/VERSION" || true)"
[ "$latest" = "$current" ] && exit 0
if [ "$latest" = "$(cat "$STATE/failed-version" 2>/dev/null || true)" ]; then exit 0; fi
echo "$(date -Is) updating ${current:-nothing} -> $latest"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl -fsSL --retry 3 "$BASE/wordlace-server.tar.gz" -o "$tmp/server.tgz"
mkdir "$tmp/x"
tar -xzf "$tmp/server.tgz" -C "$tmp/x"
if [ "$(tr -d '[:space:]' <"$tmp/x/VERSION")" != "$latest" ]; then
  echo "The release changed while downloading; trying again next time"
  exit 0
fi
dir="$ROOT/releases/$latest"
rm -rf "$dir"
mv "$tmp/x" "$dir"
previous="$(readlink -f "$ROOT/current" 2>/dev/null || true)"

command -v wordlace-backup >/dev/null && wordlace-backup before-update || true
ln -sfn "$dir" "$ROOT/current"
systemctl restart wordlace

healthy() { curl -fsS --max-time 3 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; }
for _ in $(seq 1 30); do healthy && break; sleep 1; done
if ! healthy; then
  echo "$latest didn't start; going back to the previous version"
  echo "$latest" >"$STATE/failed-version"
  if [ -n "$previous" ] && [ -d "$previous" ]; then
    ln -sfn "$previous" "$ROOT/current"
    systemctl restart wordlace
  fi
  exit 1
fi
rm -f "$STATE/failed-version"
echo "Now running $latest"
# Keep the three newest versions for rollbacks.
ls -1dt "$ROOT"/releases/* | tail -n +4 | xargs -r rm -rf
SCRIPT
chmod +x /usr/local/bin/wordlace-backup /usr/local/bin/wordlace-update

# --- Services ---------------------------------------------------------------
cat >/etc/systemd/system/wordlace.service <<'UNIT'
[Unit]
Description=Wordhoard game server
After=network-online.target
Wants=network-online.target

[Service]
User=wordlace
Environment=NODE_ENV=production PORT=8787 DB_PATH=/var/lib/wordlace/wordlace.sqlite TRUST_PROXY=1
WorkingDirectory=/var/lib/wordlace
ExecStart=/usr/local/bin/node --disable-warning=ExperimentalWarning /opt/wordlace/current/server.js
Restart=always
RestartSec=3
MemoryMax=750M

[Install]
WantedBy=multi-user.target
UNIT

cat >/etc/systemd/system/wordlace-update.service <<'UNIT'
[Unit]
Description=Install the newest Wordhoard server release
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/wordlace-update
UNIT

cat >/etc/systemd/system/wordlace-update.timer <<'UNIT'
[Unit]
Description=Check for Wordhoard updates every 5 minutes

[Timer]
OnBootSec=1min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
UNIT

cat >/etc/systemd/system/wordlace-backup.service <<'UNIT'
[Unit]
Description=Back up the Wordhoard database

[Service]
Type=oneshot
ExecStart=/usr/local/bin/wordlace-backup daily
UNIT

cat >/etc/systemd/system/wordlace-backup.timer <<'UNIT'
[Unit]
Description=Daily Wordhoard database backup

[Timer]
OnCalendar=daily
Persistent=true

[Install]
WantedBy=timers.target
UNIT

cat >/etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	reverse_proxy 127.0.0.1:8787
}
CADDY

systemctl daemon-reload
systemctl enable wordlace.service wordlace-update.timer wordlace-backup.timer
systemctl start wordlace-update.timer wordlace-backup.timer
# Install the server now on first boot (and pick up any newer release on later boots).
/usr/local/bin/wordlace-update || true
[ -e /opt/wordlace/current ] && systemctl start wordlace.service
systemctl enable caddy
systemctl reload caddy 2>/dev/null || systemctl restart caddy
echo "=== $(date -Is) Wordhoard is set up at https://$DOMAIN"
