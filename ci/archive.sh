#!/usr/bin/env bash
#
# usage: ci/archive.sh ./mega _push/ci/archive.sh
# push keeps project-relative paths. stage a release copy of the README
# under this checkout so push sees mega's HEAD and packs it at the root.
#
set -euo pipefail
umask 022

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
mega=$(realpath "$1")
pack=$(realpath "$2")
stage=$(mktemp -d "$repo/.archive.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT

install -m 644 "$repo"/{LICENSE,CHANGELOG.md} "$stage/"
project=${GITHUB_REPOSITORY:-michaelquigley/mega}
commit=$(git -C "$repo" rev-parse HEAD)
sed -e "s|](docs/images/|](https://raw.githubusercontent.com/$project/$commit/docs/images/|g" \
    -e "s|](docs/|](https://github.com/$project/blob/$commit/docs/|g" \
    "$repo/README.md" > "$stage/README.md"

(cd "$stage" && "$pack" "$mega" README.md LICENSE CHANGELOG.md)
mv -T -- "$stage/mega-linux-amd64.tar.gz" mega-linux-amd64.tar.gz
