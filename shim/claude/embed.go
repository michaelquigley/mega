// Package shim is the Claude bridge as the mega binary carries it: the script
// node runs, and the two files npm installs its locked dependencies from. a
// machine that runs mega needs no checkout for them.
package shim

import _ "embed"

var (
	//go:embed shim.mjs
	Script []byte
	//go:embed package.json
	Manifest []byte
	//go:embed package-lock.json
	Lock []byte
)
