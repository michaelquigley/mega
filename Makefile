.DEFAULT_GOAL := build
GOBIN ?= $(or $(shell go env GOBIN),$(shell go env GOPATH)/bin)

ifeq ($(filter-out /,$(abspath $(GOBIN))),)
$(error GOBIN is '$(GOBIN)'; it must name a real directory)
endif

# the installed binary says its version, stamped as ci stamps one with push's
# ci/version.sh: the v* tag on HEAD, or else the patch after the latest v* tag
# (v0.0.0 with none) as -dev.DATE.SHORT, with the commit beside it. a tree
# with anything uncommitted, untracked files included, never takes the tag:
# it is stamped as the patch after, with +dirty, which ci never builds. outside
# a git checkout nothing is stamped, and the build says it is a developer build.
# go build alone, as the checks and the e2e use, is a developer build too.
BUILD_PKG := github.com/michaelquigley/push/build
BUILD_HASH := $(shell git rev-parse HEAD 2>/dev/null)
LDFLAGS :=
ifneq ($(BUILD_HASH),)
BUILD_DIRTY := $(shell git status --porcelain --untracked-files=normal | head -1)
BUILD_TAG := $(if $(BUILD_DIRTY),,$(shell git tag --points-at HEAD | grep -E '^v[0-9]' | head -1))
BUILD_LATEST := $(shell git describe --tags --match 'v[0-9]*' --abbrev=0 2>/dev/null)
BUILD_NEXT := $(if $(BUILD_LATEST),$(shell echo '$(BUILD_LATEST)' | sed 's/^v//' | awk -F. '{printf "v%s.%s.%s", $$1, $$2, $$3+1}'),v0.0.0)
BUILD_VERSION := $(or $(BUILD_TAG),$(BUILD_NEXT)-dev.$(shell date -u +%Y%m%d).$(shell echo '$(BUILD_HASH)' | cut -c1-8)$(if $(BUILD_DIRTY),+dirty))
LDFLAGS += -X $(BUILD_PKG).Version=$(BUILD_VERSION) -X $(BUILD_PKG).Hash=$(BUILD_HASH)
endif

.PHONY: build push test e2e checks checks-deps checks-browser clean frontend frontend-test shim readme-image

# browser checks keep their binary, data, logs and screenshots here.
CHECKS_DIR ?= $(or $(TMPDIR),/tmp)/mega-checks

# build the embedded single-page UI into ui/dist.
frontend:
	npm --prefix ui install
	npm --prefix ui run build

frontend-test: frontend
	npm --prefix ui run lint

# install the shim's pinned agent sdk exactly as locked, as `mega setup
# claude` does for an installed mega. only the tests and the checks' fakes use
# this one: the binary carries the shim, and runs none from the checkout.
shim:
	npm --prefix shim/claude ci --omit=optional --ignore-scripts --no-audit --no-fund

# depends on frontend so go:embed all:dist always has content.
build: frontend
	go install -ldflags "$(LDFLAGS)" ./...

# push labels the build with the host platform. An explicit GOBIN makes
# go install refuse a cross-build instead of leaving an older mega here.
push: export GOBIN := $(GOBIN)
push: build
	push vendor "$(GOBIN)/mega" mega --version "$(BUILD_VERSION)"

# the full gate includes the frontend because the shipped Go build embeds it.
test: frontend-test shim
	npm --prefix shim/claude test
	go test ./... -count=1
	go vet ./...

# harness round trips against the disposable fixtures. these drive the real
# claude code with the operator's login and cost model turns; run by hand. the
# claude ones share one scratch `mega setup claude`, which runs npm.
# the fixtures, and any other setting internal/e2e/doc.go names, come from
# the environment or from e2e.local.mk, an optional, git-ignored file of make
# assignments beside this one (MEGA_E2E_CLAUDE_FIXTURE ?= /path, so a value in
# the environment still wins). only those set are passed on; a round trip
# whose fixture is unset is skipped.
-include e2e.local.mk
E2E_VARS := MEGA_E2E_CLAUDE_FIXTURE MEGA_E2E_CODEX_FIXTURE MEGA_E2E_PI_FIXTURE MEGA_E2E_NODE MEGA_E2E_CLAUDE MEGA_E2E_CODEX MEGA_E2E_PI MEGA_E2E_CLAUDE_MODEL MEGA_E2E_CODEX_MODEL MEGA_E2E_PI_MODEL
E2E_ENV = $(foreach v,$(E2E_VARS),$(if $($(v)),$(v)='$($(v))'))

e2e:
	$(E2E_ENV) go test -tags e2e -count=1 -v -timeout 30m ./internal/e2e/

# the browser checks: every suite in checks/, or SUITE=name (or a list), each
# against its own scratch mega on a scratch port with the committed fakes.
# its own target, not part of test: it needs a browser and takes minutes.
checks: frontend shim checks-deps
	mkdir -p "$(CHECKS_DIR)"
	go build -o "$(CHECKS_DIR)/mega" ./cmd/mega
	MEGA_CHECKS_DIR="$(CHECKS_DIR)" MEGA_CHECK_BIN="$(CHECKS_DIR)/mega" node checks/run.mjs $(SUITE)

# the README and getting-started guide use a real Ranger on a scratch project.
readme-image: RANGER_BIN ?= $(shell command -v ranger)
readme-image:
	@test -x "$(RANGER_BIN)" || { echo 'install Ranger or set RANGER_BIN to its path' >&2; exit 1; }
	$(MAKE) checks SUITE=readme RANGER_BIN="$(abspath $(RANGER_BIN))"
	mkdir -p docs/images
	cd "$(CHECKS_DIR)/readme/shots" && cp workspace.png ranger-item.png ranger-board.png "$(CURDIR)/docs/images/"

# the checks' pinned playwright, exactly as locked.
checks-deps:
	npm --prefix checks ci

# the chromium build the pinned playwright drives, into playwright's own
# cache (~/.cache/ms-playwright); run once, and again when playwright moves.
checks-browser: checks-deps
	npm --prefix checks exec -- playwright install chromium

clean:
	go clean ./...
	rm -f "$(GOBIN)/mega"
	rm -rf ui/dist ui/node_modules shim/claude/node_modules checks/node_modules
