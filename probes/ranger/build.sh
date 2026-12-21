#!/bin/sh
# builds the Ranger spike's trial binaries (docs/research/ranger-in-mega.md)
# from committed revisions and this directory's patches, into scratch:
#
#   probes/ranger/build.sh
#
# it clones mega and Ranger at the revisions below into
# $RANGER_SPIKE_DIR/src (default $TMPDIR/mega-ranger-spike), applies the
# patches, and builds into $RANGER_SPIKE_DIR/bin:
#
#   mega       mega at MEGA_REV with mega-spike.patch: the machine's trial
#              route, central's read route and the trial pane
#   ranger-a   Ranger at RANGER_REV with ranger-embed.patch: the module and
#              frame entries beside the standalone one
#   ranger-b   ranger-a with ranger-build-b.patch: a visibly different build
#
# the clones are made from the local repositories (MEGA_REPO, default this
# checkout; RANGER_REPO, default ../ranger beside it) and read only what is
# committed, so neither working tree is touched. it needs git, go and npm,
# and npm's registry for the UI dependencies.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
mega_repo=${MEGA_REPO:-$(cd "$here/../.." && pwd)}
ranger_repo=${RANGER_REPO:-$(cd "$mega_repo/../ranger" && pwd)}
mega_rev=${MEGA_REV:-52cd4c3}
ranger_rev=${RANGER_REV:-5675cf5}
scratch=${RANGER_SPIKE_DIR:-${TMPDIR:-/tmp}/mega-ranger-spike}
src=$scratch/src
bin=$scratch/bin

rm -rf "$src"
mkdir -p "$src" "$bin"

clone() {
	git clone -q --no-checkout "$1" "$2"
	git -C "$2" -c advice.detachedHead=false checkout -q "$3"
	echo "$(basename "$2") at $(git -C "$2" rev-parse --short HEAD): $(git -C "$2" log -1 --format=%s)"
}

clone "$ranger_repo" "$src/ranger" "$ranger_rev"
git -C "$src/ranger" apply "$here/ranger-embed.patch"
(cd "$src/ranger/ui" && npm ci --no-audit --no-fund --silent && npm run build --silent)
(cd "$src/ranger" && go build -o "$bin/ranger-a" ./cmd/ranger)
git -C "$src/ranger" apply "$here/ranger-build-b.patch"
(cd "$src/ranger/ui" && npm run build --silent)
(cd "$src/ranger" && go build -o "$bin/ranger-b" ./cmd/ranger)

clone "$mega_repo" "$src/mega" "$mega_rev"
git -C "$src/mega" apply "$here/mega-spike.patch"
(cd "$src/mega/ui" && npm ci --no-audit --no-fund --silent && npm run build --silent)
(cd "$src/mega" && go build -o "$bin/mega" ./cmd/mega)

echo "built into $bin: $(ls "$bin" | tr '\n' ' ')"
