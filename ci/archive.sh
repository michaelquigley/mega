#!/usr/bin/env bash
#
# check the stamp a built mega gives itself and pack it, with its build
# record, as mega-linux-amd64.tar.gz in the current directory.
# usage: ci/archive.sh MEGA
# reads GITHUB_REF and GITHUB_REF_NAME, as push's ci/version.sh does.
#
# the archive holds mega, README.md, LICENSE, CHANGELOG.md and build.json at
# its root. push's feed reads mega and build.json from it, so a change to
# either name or to the record's four fields is a change there too.
#
set -euo pipefail
umask 022

die() { printf 'archive: %s\n' "$*" >&2; exit 1; }

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
mega=$(realpath "$1")
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir "$scratch"/{home,empty,archive}

# nothing of the checkout or the operator's is in reach of the binary.
said=$(cd "$scratch/empty" && env -i PATH=/usr/bin:/bin HOME="$scratch/home" "$mega" version)
field() { sed -n "s/^$1: *//p" <<<"$said"; }
version=$(field version) commit=$(field commit) target=$(field target)
printf 'version %s, commit %s, target %s, ref %s\n' "$version" "$commit" "$target" "$GITHUB_REF"

head=$(git -C "$repo" rev-parse HEAD)
[[ $version == v* && $version != *'[developer build]'* ]] || die "the version '$version' is not a stamp"
[[ $GITHUB_REF != refs/tags/* || $version == "$GITHUB_REF_NAME" ]] || die "the version '$version' is not the tag '$GITHUB_REF_NAME'"
[[ $commit == "$head" ]] || die "the commit '$commit' is not HEAD, '$head'"
[[ $target == linux/amd64 ]] || die "the target '$target' is not linux/amd64"

install -m 755 "$mega" "$scratch/archive/mega"
install -m 644 "$repo"/{LICENSE,CHANGELOG.md} "$scratch/archive/"
# docs/ stays in the repository. link to this build's sources from the archive.
project=${GITHUB_REPOSITORY:-michaelquigley/mega}
sed -e "s|](docs/images/|](https://raw.githubusercontent.com/$project/$commit/docs/images/|g" \
    -e "s|](docs/|](https://github.com/$project/blob/$commit/docs/|g" \
    "$repo/README.md" > "$scratch/archive/README.md"
jq -cn --arg version "$version" --arg commit "$commit" --arg ref "$GITHUB_REF" --arg target "$target" \
  '{version: $version, commit: $commit, ref: $ref, target: $target}' >"$scratch/archive/build.json"
tar -czf mega-linux-amd64.tar.gz --owner=0 --group=0 --numeric-owner -C "$scratch/archive" \
  mega README.md LICENSE CHANGELOG.md build.json
tar -tvzf mega-linux-amd64.tar.gz
