#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
prefix=${1:?Usage: install.sh /absolute/private/prefix}
case "$prefix" in /*) ;; *) exit 2 ;; esac
sha256sum -c SHA256SUMS
tag=$(cat TAG)
case "$tag" in v[0-9]*) ;; *) exit 2 ;; esac
case "$tag" in *[!A-Za-z0-9.-]*) exit 2 ;; esac
mkdir -p "$prefix/releases"
target="$prefix/releases/$tag"
test ! -e "$target" || { echo "Already installed $tag" >&2; exit 1; }
stage=$(mktemp -d "$prefix/releases/.install.XXXXXX")
cp seshat seshat.yaml events.yaml QUICKSTART.md TAG SHA256SUMS LICENSE sbom.json install.sh rollback.sh "$stage/"
chmod 700 "$stage/seshat" "$stage/install.sh" "$stage/rollback.sh"
(cd "$stage" && sha256sum -c SHA256SUMS && ./seshat config doctor ./seshat.yaml)
mv -T "$stage" "$target"
if test -L "$prefix/current"; then
  ln -s "$(readlink "$prefix/current")" "$prefix/.previous.$$"
  mv -Tf "$prefix/.previous.$$" "$prefix/previous"
fi
ln -s "releases/$tag" "$prefix/.current.$$"
mv -Tf "$prefix/.current.$$" "$prefix/current"
echo "Installed $tag under $prefix/current"
