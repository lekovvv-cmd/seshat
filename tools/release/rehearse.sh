#!/bin/sh
# Run in a clean Alpine container with the two artifact trees mounted read-only.
set -eu
prefix=/opt/seshat
for version in "$@"; do
  (cd "/packages/$version" && sha256sum -c SHA256SUMS)
  tar -xzf "/packages/$version/seshat-$version-linux-amd64.tar.gz" -C /tmp
  sh "/tmp/seshat-$version-linux-amd64/install.sh" "$prefix"
  (cd "$prefix/current" && ./seshat version | grep -Fx "seshat version $version" && ./seshat schema validate events.yaml)
done
sh "$prefix/current/rollback.sh" "$prefix"
cd "$prefix/current"
./seshat version | grep -Fx "seshat version $1"
./seshat serve > /tmp/server.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 1
wget -qO- http://127.0.0.1:8080/health | grep -F "$1"
wget -qO- http://127.0.0.1:8080/api/runtime/config | grep -q '"read_only":true'
kill -TERM "$pid"
wait "$pid"
trap - EXIT
echo "PASS installation and rollback"
