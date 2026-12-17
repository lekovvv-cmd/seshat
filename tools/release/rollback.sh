#!/bin/sh
set -eu
prefix=${1:?Usage: rollback.sh /absolute/private/prefix}
case "$prefix" in /*) ;; *) exit 2 ;; esac
cd "$prefix"
old=$(readlink previous)
active=$(readlink current)
(cd "$old" && sha256sum -c SHA256SUMS && ./seshat config doctor ./seshat.yaml)
ln -s "$old" ".current.$$"
ln -s "$active" ".previous.$$"
mv -Tf ".current.$$" current
mv -Tf ".previous.$$" previous
echo "Restored $old"
